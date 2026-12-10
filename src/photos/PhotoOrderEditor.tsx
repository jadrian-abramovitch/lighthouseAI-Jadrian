import { samePhotoOrder } from "../../shared/photoApi.js";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import type { SavedPhoto } from "../../shared/photos.js";
import { photoImageUrl } from "./api.js";
import { useReorderPhotos } from "./queries.js";
import { movePhotoInOrder } from "./photoOrder.js";
import { usePhotoDrag } from "./usePhotoDrag.js";
import { ICON_SIZE_MEDIUM, PROGRAMMATIC_TAB_INDEX } from "../uiMetrics.js";

const FIRST_PHOTO_INDEX = 0;
const PHOTO_POSITION_OFFSET = 1;
const PHOTO_INDEX_STEP = 1;
const LAST_INDEX_OFFSET = 1;

interface Props {
  photos: SavedPhoto[];
  onClose: () => void;
}

export function PhotoOrderEditor({ photos, onClose }: Props) {
  const [expectedIds] = useState(() => photos.map((photo) => photo.id));
  const [draft, setDraft] = useState(expectedIds);
  const reorder = useReorderPhotos();
  const saving = reorder.isPending;
  const [announcement, setAnnouncement] = useState("");
  const instructions = useRef<HTMLParagraphElement>(null);
  const photosById = new Map(photos.map((photo) => [photo.id, photo]));
  const stale = !samePhotoOrder(
    expectedIds,
    photos.map((photo) => photo.id),
  );
  const showStaleWarning = stale && !saving;
  const movedControl = useRef<{ id: number; direction: "up" | "down" } | null>(
    null,
  );

  useEffect(() => {
    instructions.current?.focus({ preventScroll: true });
  }, []);

  useLayoutEffect(() => {
    const control = movedControl.current;
    if (!control) return;
    const row = container.current?.querySelector<HTMLElement>(
      `[data-photo-id="${control.id}"]`,
    );
    const button = row?.querySelector<HTMLButtonElement>(
      `[data-move-direction="${control.direction}"]`,
    );
    button?.focus({ preventScroll: true });
    movedControl.current = null;
  }, [draft]);

  function move(index: number, destination: number) {
    if (saving || stale) return;
    const id = draft[index];
    const next = movePhotoInOrder(draft, id, draft[destination]);
    if (!next) return;
    movedControl.current = {
      id,
      direction: destination < index ? "up" : "down",
    };
    setDraft(next);
    setAnnouncement(
      `${photosById.get(id)?.title} moved to position ${destination + PHOTO_POSITION_OFFSET} of ${draft.length}.`,
    );
  }

  const { container, draggedId, dropTarget, startDrag, pointerHandlers } =
    usePhotoDrag<HTMLOListElement>(saving || stale, (from, to) =>
      move(draft.indexOf(from), draft.indexOf(to)),
    );

  async function save() {
    if (saving || stale) return;
    try {
      await reorder.mutateAsync({ ids: draft, expectedIds });
      onClose();
    } catch {
      // Keep the draft available while the mutation error is shown.
    }
  }

  return (
    <div className="order-editor">
      <p ref={instructions} tabIndex={PROGRAMMATIC_TAB_INDEX}>
        Drag a photo onto another photo’s row, or move it using the arrows.
        Select <strong>Save order</strong> when you’re done.
      </p>

      <p className="sr-only" role="status">
        {announcement}
      </p>

      {showStaleWarning && (
        <p className="error" role="alert">
          The collection changed. Cancel and reopen Reorder to use the latest
          order.
        </p>
      )}

      {reorder.error && (
        <p className="error" role="alert">
          {reorder.error.message}
        </p>
      )}

      <ol className="photo-order" ref={container} {...pointerHandlers}>
        {draft.map((id, index) => {
          const photo = photosById.get(id);
          if (!photo) return null;
          return (
            <li
              key={id}
              data-photo-id={id}
              data-dragging={draggedId === id || undefined}
              data-drop-position={
                dropTarget === id && draggedId !== null && draggedId !== id
                  ? draft.indexOf(draggedId) < index
                    ? "after"
                    : "before"
                  : undefined
              }
            >
              <div className="photo-order-row">
                <div
                  className="photo-order-drag-area"
                  onPointerDown={(event) => startDrag(event, id)}
                  data-draggable={!saving && !stale}
                >
                  <span className="photo-drag-handle" aria-hidden="true">
                    <GripVertical size={ICON_SIZE_MEDIUM} />
                  </span>
                  <img
                    src={photoImageUrl(id)}
                    alt=""
                    loading="lazy"
                    draggable={false}
                  />
                  <span className="photo-order-name">{photo.title}</span>
                </div>

                <button
                  type="button"
                  className="photo-action"
                  aria-label={`Move ${photo.title} up`}
                  data-move-direction="up"
                  aria-disabled={saving || stale || index === FIRST_PHOTO_INDEX}
                  onClick={() => move(index, index - PHOTO_INDEX_STEP)}
                >
                  <ArrowUp size={ICON_SIZE_MEDIUM} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="photo-action"
                  aria-label={`Move ${photo.title} down`}
                  data-move-direction="down"
                  aria-disabled={
                    saving ||
                    stale ||
                    index === draft.length - LAST_INDEX_OFFSET
                  }
                  onClick={() => move(index, index + PHOTO_INDEX_STEP)}
                >
                  <ArrowDown size={ICON_SIZE_MEDIUM} aria-hidden="true" />
                </button>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="title-actions">
        <button
          type="button"
          className="generate"
          disabled={saving || stale}
          onClick={() => void save()}
        >
          {saving ? "Saving…" : "Save order"}
        </button>
        <button
          type="button"
          className="browse"
          disabled={saving}
          onClick={onClose}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
