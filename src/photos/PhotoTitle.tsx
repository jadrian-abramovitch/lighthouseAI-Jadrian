import { useId, useRef, useState, type FormEvent } from "react";
import { useRenamePhoto } from "./queries.js";
import { ICON_SIZE_LABEL } from "../uiMetrics.js";
import { Pencil } from "lucide-react";
import {
  TITLE_ERROR,
  validTitle,
  type SavedPhoto,
} from "../../shared/photos.js";

export function PhotoTitle({
  photo,
  heading: Heading = "h3",
}: {
  photo: SavedPhoto;
  heading?: "h2" | "h3";
}) {
  const inputId = useId();
  const editButton = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const rename = useRenamePhoto();
  const [validationError, setValidationError] = useState("");
  const saving = rename.isPending;
  const error = validationError || rename.error?.message;

  function close() {
    setDraft(null);
    setValidationError("");
    rename.reset();
    requestAnimationFrame(() => editButton.current?.focus());
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving) return;

    if (!validTitle(draft)) {
      setValidationError(TITLE_ERROR);
      return;
    }

    setValidationError("");
    try {
      await rename.mutateAsync({ id: photo.id, title: draft.trim() });
      close();
    } catch {
      // Keep the title draft available while the mutation error is shown.
    }
  }

  if (draft === null)
    return (
      <div className="photo-title">
        <Heading>{photo.title}</Heading>
        <button
          ref={editButton}
          className="photo-action"
          type="button"
          title="Edit title"
          aria-label={`Edit title for ${photo.title}`}
          onClick={() => setDraft(photo.title)}
        >
          <Pencil size={ICON_SIZE_LABEL} aria-hidden="true" />
        </button>
      </div>
    );

  return (
    <form
      className="title-form"
      onSubmit={save}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          if (!saving) close();
        }
      }}
    >
      <label htmlFor={inputId}>Photo title</label>
      <input
        id={inputId}
        autoFocus
        value={draft}
        disabled={saving}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          setDraft(event.target.value);
          setValidationError("");
          rename.reset();
        }}
      />

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <div className="title-actions">
        <button className="generate" disabled={saving}>
          {saving ? "Saving…" : "Save title"}
        </button>
        <button
          type="button"
          className="browse"
          disabled={saving}
          onClick={close}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
