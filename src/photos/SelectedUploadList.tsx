import { X } from "lucide-react";
import type { UploadItem } from "./uploadTypes.js";
import { ICON_SIZE_STANDARD } from "../uiMetrics.js";

interface Props {
  items: UploadItem[];
  previewKey?: string;
  onSelect: (key: string) => void;
  onRemove: (key: string) => void;
}

export function SelectedUploadList({
  items,
  previewKey,
  onSelect,
  onRemove,
}: Props) {
  function canPreview(item: UploadItem) {
    return item.status === "ready";
  }

  return items.length ? (
    <ul className="upload-list" aria-label="Selected photos">
      {items.map((item) => (
        <li key={item.key}>
          <div className="upload-heading">
            {canPreview(item) ? (
              <button
                className="preview-name"
                aria-pressed={previewKey === item.key}
                onClick={() => onSelect(item.key)}
              >
                {item.file.name}
              </button>
            ) : (
              <strong>{item.file.name}</strong>
            )}

            <button
              className="remove-upload"
              aria-label={`Remove ${item.file.name} from selection`}
              onClick={() => onRemove(item.key)}
            >
              <X size={ICON_SIZE_STANDARD} />
            </button>
          </div>

          <p role={item.status === "invalid" ? "alert" : "status"}>
            {item.message}
          </p>
        </li>
      ))}
    </ul>
  ) : (
    <div className="caption-body">
      <h2>Describe your photos</h2>
      <p>
        Choose or drop one or more photos, then select{" "}
        <strong>Describe &amp; save</strong>. Follow each photo’s progress in
        your collection.
      </p>
    </div>
  );
}
