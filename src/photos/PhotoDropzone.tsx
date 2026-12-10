import { useRef, useState } from "react";
import { FolderPlus, ImagePlus, Upload } from "lucide-react";
import type { SelectedFile } from "./api.js";
import { FilePreview } from "./FilePreview.js";
import {
  ICON_SIZE_ILLUSTRATION,
  ICON_SIZE_STANDARD,
  ICON_STROKE_WIDTH_ILLUSTRATION,
} from "../uiMetrics.js";

interface Props {
  preview?: SelectedFile;
  provider: string;
  maxUploadMb: number;
  onAddFiles: (files: FileList | null) => void;
}

export function PhotoDropzone({
  preview,
  provider,
  maxUploadMb,
  onAddFiles,
}: Props) {
  const picker = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  return (
    <div
      className={
        "dropzone" +
        (dragging ? " dragging" : "") +
        (preview ? " has-photo" : "")
      }
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        void onAddFiles(event.dataTransfer.files);
      }}
    >
      <input
        ref={picker}
        type="file"
        multiple
        accept=".jpg,.jpeg,.png,image/jpeg,image/png"
        hidden
        onChange={(event) => {
          void onAddFiles(event.target.files);
          event.target.value = "";
        }}
      />

      {preview ? (
        <>
          <FilePreview
            key={preview.key}
            file={preview.file}
            className="preview"
          />
          <button
            className="browse replace"
            onClick={() => picker.current?.click()}
          >
            <FolderPlus size={ICON_SIZE_STANDARD} />
            Add photos
          </button>
        </>
      ) : (
        <div className="drop-content">
          <div className="photo-symbol">
            <ImagePlus
              size={ICON_SIZE_ILLUSTRATION}
              strokeWidth={ICON_STROKE_WIDTH_ILLUSTRATION}
            />
          </div>

          <h2>Drop photos here</h2>
          <p>JPEG or PNG · Up to {maxUploadMb} MB each</p>
          <button
            className="browse"
            disabled={!provider}
            onClick={() => picker.current?.click()}
          >
            <Upload size={ICON_SIZE_STANDARD} />
            Choose photos
          </button>
        </div>
      )}
    </div>
  );
}
