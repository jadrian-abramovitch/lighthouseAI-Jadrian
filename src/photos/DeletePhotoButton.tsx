import { Trash2 } from "lucide-react";
import type { SavedPhoto } from "../../shared/photos.js";

export function DeletePhotoButton({ photo, onDelete }: {
  photo: SavedPhoto;
  onDelete: (photo: SavedPhoto) => void;
}) {
  return (
    <button className="photo-action delete-photo" type="button" title="Delete photo"
      aria-label={`Delete ${photo.title}`} onClick={event => {
        event.currentTarget.focus({ preventScroll: true });
        onDelete(photo);
      }}>
      <Trash2 size={16} aria-hidden="true" />
    </button>
  );
}
