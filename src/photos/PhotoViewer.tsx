import { useRef } from "react";
import { X } from "lucide-react";
import type { SavedPhoto } from "../../shared/photos.js";
import { photoImageUrl } from "./api.js";
import { DeletePhotoButton } from "./DeletePhotoButton.js";
import { PhotoDate } from "./PhotoDate.js";
import { PhotoTitle } from "./PhotoTitle.js";
import { usePhotoDialog } from "./usePhotoDialog.js";
import { ICON_SIZE_ACTION } from "../uiMetrics.js";

interface Props {
  viewedPhoto?: SavedPhoto;
  onClose: () => void;
  onDelete: (photo: SavedPhoto) => void;
}

export function PhotoViewer({ viewedPhoto, onClose, onDelete }: Props) {
  const closeButton = useRef<HTMLButtonElement>(null);
  const dialogRef = usePhotoDialog(Boolean(viewedPhoto), closeButton);
  return (
    <dialog
      className="photo-viewer"
      ref={dialogRef}
      aria-label={viewedPhoto?.title ?? "Photo viewer"}
      onClose={onClose}
    >
      <div className="viewer-header">
        {viewedPhoto && (
          <PhotoTitle key={viewedPhoto.id} photo={viewedPhoto} heading="h2" />
        )}
        <button
          className="browse"
          ref={closeButton}
          onClick={() => dialogRef.current?.close()}
        >
          <X size={ICON_SIZE_ACTION} />
          Close
        </button>
      </div>

      {viewedPhoto && (
        <>
          <img
            src={photoImageUrl(viewedPhoto.id)}
            alt=""
            aria-describedby={`photo-caption-${viewedPhoto.id}`}
          />

          <footer className="viewer-details">
            <div className="viewer-meta">
              <span>
                Saved <PhotoDate createdAt={viewedPhoto.createdAt} />
              </span>
              <span>
                {viewedPhoto.provider === "demo"
                  ? "Demo description"
                  : `Description by ${viewedPhoto.provider}`}
              </span>
              <DeletePhotoButton photo={viewedPhoto} onDelete={onDelete} />
            </div>
            <p id={`photo-caption-${viewedPhoto.id}`}>{viewedPhoto.caption}</p>
          </footer>
        </>
      )}
    </dialog>
  );
}
