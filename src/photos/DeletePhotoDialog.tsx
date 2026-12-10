import { useId, useRef } from "react";
import type { SavedPhoto } from "../../shared/photos.js";
import { useDeletePhoto } from "./queries.js";
import { usePhotoDialog } from "./usePhotoDialog.js";

interface Props {
  photo: SavedPhoto;
  onClose: () => void;
  onDeleted: (id: number) => void;
}

export function DeletePhotoDialog({ photo, onClose, onDeleted }: Props) {
  const cancelButton = useRef<HTMLButtonElement>(null);
  const dialog = usePhotoDialog(true, cancelButton);
  const deletion = useDeletePhoto();
  const headingId = useId();
  const descriptionId = useId();

  async function removePhoto() {
    if (deletion.isPending) return;
    try {
      await deletion.mutateAsync(photo.id);
      dialog.current?.close();
      onDeleted(photo.id);
    } catch {
      // The mutation error is shown in the confirmation dialog.
    }
  }

  return (
    <dialog
      className="delete-dialog"
      ref={dialog}
      aria-labelledby={headingId}
      aria-describedby={descriptionId}
      onClose={onClose}
      onCancel={(event) => {
        if (deletion.isPending) event.preventDefault();
      }}
    >
      <h2 id={headingId}>Delete photo?</h2>
      <p id={descriptionId}>
        Permanently remove “{photo.title}” and its caption from this collection?
      </p>
      {deletion.error && (
        <p className="error" role="alert">
          {deletion.error.message}
        </p>
      )}

      <div className="delete-actions">
        <button
          ref={cancelButton}
          type="button"
          className="browse"
          disabled={deletion.isPending}
          onClick={() => dialog.current?.close()}
        >
          Cancel
        </button>
        <button
          type="button"
          className="browse delete-confirm"
          disabled={deletion.isPending}
          onClick={() => void removePhoto()}
        >
          {deletion.isPending ? "Deleting…" : "Delete photo"}
        </button>
      </div>
    </dialog>
  );
}
