import {
  useRef,
  useState,
  type MouseEventHandler,
  type PointerEventHandler,
  type Ref,
} from "react";
import { Expand, Layers2, LoaderCircle, RotateCcw } from "lucide-react";
import type { SavedPhoto } from "../../shared/photos.js";
import {
  MIN_PHOTOS_FOR_REORDER,
  MIN_UPLOADS_FOR_BATCH_RETRY,
} from "../../shared/photos.js";
import { FilePreview } from "./FilePreview.js";
import { DeletePhotoButton } from "./DeletePhotoButton.js";
import { CollectionHeader } from "./CollectionHeader.js";
import { CollectionStatus } from "./CollectionStatus.js";
import { PhotoDate } from "./PhotoDate.js";
import { PhotoTitle } from "./PhotoTitle.js";
import { movePhotoInOrder } from "./photoOrder.js";
import { PhotoOrderEditor } from "./PhotoOrderEditor.js";
import { photoImageUrl, type SelectedFile } from "./api.js";
import type { UploadCard, usePhotoCollection } from "./usePhotoCollection.js";
import { useReorderPhotos } from "./queries.js";
import { usePhotoDrag } from "./usePhotoDrag.js";
import {
  ICON_SIZE_ACTION,
  ICON_SIZE_LARGE,
  ICON_SIZE_SMALL,
  ICON_SIZE_STANDARD,
  ICON_STROKE_WIDTH_ILLUSTRATION,
} from "../uiMetrics.js";

interface Props {
  collection: ReturnType<typeof usePhotoCollection>;
  headingRef: Ref<HTMLHeadingElement>;
  onView: (id: number) => void;
  onDelete: (photo: SavedPhoto) => void;
}

export function PhotoCollection({
  collection,
  headingRef,
  onView,
  onDelete,
}: Props) {
  const {
    cards,
    photos,
    retryable,
    provider,
    loadError,
    reload,
    retry,
    dismiss,
  } = collection;
  const [reordering, setReordering] = useState(false);
  const reorder = useReorderPhotos();
  const savingOrder = reorder.isPending;
  const reorderButton = useRef<HTMLButtonElement>(null);

  function movePhoto(from: number, to: number) {
    const expectedIds = photos.map((photo) => photo.id);
    const ids = movePhotoInOrder(expectedIds, from, to);
    if (ids) reorder.mutate({ ids, expectedIds });
  }

  const dragEnabled =
    photos.length >= MIN_PHOTOS_FOR_REORDER && !savingOrder && !reordering;
  const canReorder = photos.length >= MIN_PHOTOS_FOR_REORDER;
  const uploading = cards.some(
    (card) => !("photo" in card) && card.status !== "failed",
  );
  const drag = usePhotoDrag<HTMLDivElement>(!dragEnabled, movePhoto);

  function closeOrderEditor() {
    setReordering(false);
    requestAnimationFrame(() => reorderButton.current?.focus());
  }

  const gallery = (
    <div className="gallery" ref={drag.container} {...drag.pointerHandlers}>
      {cards.map((card) =>
        "photo" in card ? (
          <figure
            key={card.key}
            data-photo-id={card.photo.id}
            data-dragging={drag.draggedId === card.photo.id || undefined}
            data-drop-target={
              (drag.dropTarget === card.photo.id &&
                drag.draggedId !== card.photo.id) ||
              undefined
            }
          >
            <SavedPhotoDetails
              photo={card.photo}
              onView={onView}
              onDelete={onDelete}
              dragEnabled={dragEnabled}
              onDragStart={(event) => drag.startDrag(event, card.photo.id)}
              onDragClick={drag.preventDragClick}
            />
          </figure>
        ) : (
          <figure key={card.key} className="pending-photo">
            <UploadDetails card={card} onRetry={retry} onDismiss={dismiss} />
          </figure>
        ),
      )}
    </div>
  );

  return (
    <section className="collection" aria-labelledby="collection-title">
      <CollectionHeader
        headingRef={headingRef}
        savedCount={provider ? photos.length : undefined}
        showReorder={canReorder && !reordering}
        reorderDisabled={savingOrder || uploading}
        reorderButtonRef={reorderButton}
        onReorder={() => {
          reorder.reset();
          setReordering(true);
        }}
      />

      <CollectionStatus
        showOrderHint={canReorder && !reordering}
        savingOrder={savingOrder}
        reorderError={reorder.error ?? undefined}
        showBatchRetry={
          !reordering && retryable.length >= MIN_UPLOADS_FOR_BATCH_RETRY
        }
        retryableCount={retryable.length}
        loadError={loadError}
        loading={!loadError && !provider}
        onRetry={() => retry(retryable)}
        onReload={() => {
          void reload();
        }}
      />

      {reordering && (
        <PhotoOrderEditor photos={photos} onClose={closeOrderEditor} />
      )}

      {!reordering &&
        !loadError &&
        provider &&
        (cards.length ? (
          gallery
        ) : (
          <div className="empty">
            <Layers2
              size={ICON_SIZE_LARGE}
              strokeWidth={ICON_STROKE_WIDTH_ILLUSTRATION}
            />
            <span>No saved photos yet.</span>
          </div>
        ))}
    </section>
  );
}

function SavedPhotoDetails({
  photo,
  onView,
  onDelete,
  dragEnabled,
  onDragStart,
  onDragClick,
}: {
  photo: SavedPhoto;
  onView: Props["onView"];
  onDelete: Props["onDelete"];
  dragEnabled: boolean;
  onDragStart: PointerEventHandler<HTMLButtonElement>;
  onDragClick: MouseEventHandler<HTMLButtonElement>;
}) {
  return (
    <>
      <button
        className="open-photo"
        aria-label={`View ${photo.title} full screen`}
        aria-haspopup="dialog"
        data-draggable={dragEnabled || undefined}
        onPointerDown={onDragStart}
        onClickCapture={onDragClick}
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          onView(photo.id);
        }}
      >
        <img
          loading="lazy"
          src={photoImageUrl(photo.id)}
          alt=""
          draggable={false}
        />

        <span className="expand-icon" aria-hidden="true">
          <Expand size={ICON_SIZE_STANDARD} />
        </span>
      </button>
      <figcaption>
        <div className="entry-meta">
          <PhotoDate createdAt={photo.createdAt} />
          {photo.provider === "demo" && <span>Demo</span>}
          <DeletePhotoButton photo={photo} onDelete={onDelete} />
        </div>

        <PhotoTitle photo={photo} />

        <p>{photo.caption}</p>
      </figcaption>
    </>
  );
}

function UploadDetails({
  card,
  onRetry,
  onDismiss,
}: {
  card: UploadCard;
  onRetry: (files: SelectedFile[]) => void;
  onDismiss: (key: string) => void;
}) {
  return (
    <>
      <div className="pending-preview">
        <FilePreview file={card.file} />
      </div>

      <figcaption>
        <div className="photo-title">
          <h3>{card.file.name}</h3>
        </div>

        {card.status === "failed" ? (
          <>
            <p role="alert">{card.message}</p>
            <div className="pending-actions">
              {card.retryable && (
                <button className="browse" onClick={() => onRetry([card])}>
                  <RotateCcw size={ICON_SIZE_SMALL} />
                  Retry upload
                </button>
              )}
              <button className="browse" onClick={() => onDismiss(card.key)}>
                Dismiss
              </button>
            </div>
          </>
        ) : (
          <p role="status" className="upload-progress">
            <LoaderCircle
              size={ICON_SIZE_ACTION}
              className="spin"
              aria-hidden="true"
            />
            {card.status === "sending"
              ? "Describing photo…"
              : "Queued for description…"}
          </p>
        )}
      </figcaption>
    </>
  );
}
