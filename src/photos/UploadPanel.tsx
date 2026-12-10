import { useRef, useState } from "react";
import { ArrowUpRight, FolderPlus, ImagePlus, NotebookPen, Upload, X } from "lucide-react";
import { BYTES_PER_MB, DEFAULT_MAX_UPLOAD_MB, photoMediaType, unsupportedPhotoMessage } from "../../shared/photos.js";
import type { SelectedFile } from "./api.js";
import { FilePreview } from "./FilePreview.js";

interface Item extends SelectedFile {
  status: "checking" | "ready" | "invalid";
  message: string;
}

async function checkFile(file: File, maxUploadMb: number) {
  if (file.size > maxUploadMb * BYTES_PER_MB) return `Choose a smaller copy, up to ${maxUploadMb} MB.`;
  if (!file.size) return "This file is empty. Choose a JPEG or PNG photo.";
  try {
    const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    return photoMediaType(header) ? "" : unsupportedPhotoMessage(file.name);
  } catch {
    return "Couldn’t open this file. Choose a readable copy of the photo.";
  }
}

function createUploadKey() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function UploadPanel({ provider, providerConfigured, maxUploadMb = DEFAULT_MAX_UPLOAD_MB, onSubmit }: {
  provider: string;
  providerConfigured?: boolean;
  maxUploadMb?: number;
  onSubmit: (files: SelectedFile[]) => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [selected, setSelected] = useState("");
  const [dragging, setDragging] = useState(false);
  const canPreview = (item: Item) => item.status === "ready";
  const preview = items.find(item => item.key === selected && canPreview(item)) ?? items.find(canPreview);
  const ready = items.filter(item => item.status === "ready");
  const checking = items.some(item => item.status === "checking");

  async function addFiles(files: FileList | null) {
    if (!provider || !files?.length) return;
    const added: Item[] = Array.from(files, file => ({
      file, key: createUploadKey(), status: "checking", message: "Checking format…",
    }));
    setItems(current => [...current, ...added]);
    const checked = await Promise.all(added.map(async item => {
      const error = await checkFile(item.file, maxUploadMb);
      return { ...item, status: error ? "invalid" as const : "ready" as const, message: error || "Ready" };
    }));
    const byKey = new Map(checked.map(item => [item.key, item]));
    setItems(current => current.map(item => byKey.get(item.key) ?? item));
  }

  function submit() {
    if (!provider || !ready.length || checking) return;
    setItems(current => current.filter(item => item.status !== "ready"));
    setSelected("");
    onSubmit(ready);
  }

  return <div className="editor">
    <div className={'dropzone' + (dragging ? ' dragging' : '') + (preview ? ' has-photo' : '')}
      onDragOver={e => { e.preventDefault(); setDragging(true); }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false); }}
      onDrop={e => { e.preventDefault(); setDragging(false); void addFiles(e.dataTransfer.files); }}>
      <input ref={picker} type="file" multiple accept=".jpg,.jpeg,.png,image/jpeg,image/png" hidden
        onChange={e => { void addFiles(e.target.files); e.target.value = ""; }} />
      {preview ? <>
        <FilePreview key={preview.key} file={preview.file} className="preview" />
        <button className="browse replace" onClick={() => picker.current?.click()}><FolderPlus size={16} />Add photos</button>
      </> : <div className="drop-content">
        <div className="photo-symbol"><ImagePlus size={31} strokeWidth={1.4} /></div>
        <h2>Drop photos here</h2>
        <p>JPEG or PNG · Up to {maxUploadMb} MB each</p>
        <button className="browse" disabled={!provider} onClick={() => picker.current?.click()}><Upload size={16} />Choose photos</button>
      </div>}
    </div>
    <div className="description">
      <div className="panel-label"><NotebookPen size={17} />{items.length ? "Selected photos" : "Getting started"}</div>
      {items.length ? <ul className="upload-list" aria-label="Selected photos">
        {items.map(item => <li key={item.key}>
          <div className="upload-heading">
            {canPreview(item) ? <button className="preview-name" aria-pressed={preview?.key === item.key}
              onClick={() => setSelected(item.key)}>{item.file.name}</button> : <strong>{item.file.name}</strong>}
            <button className="remove-upload" aria-label={`Remove ${item.file.name} from selection`}
              onClick={() => setItems(current => current.filter(row => row.key !== item.key))}><X size={16} /></button>
          </div>
          <p role={item.status === "invalid" ? "alert" : "status"}>{item.message}</p>
        </li>)}
      </ul> : <div className="caption-body">
        <h2>Describe your photos</h2>
        <p>Choose or drop one or more photos, then select <strong>Describe &amp; save</strong>. Follow each photo’s progress in your collection.</p>
      </div>}
      {providerConfigured === false && <div className="setup-warning" role="alert">
        <strong>Gemini API key needed</strong>
        <p>Open the project’s <code>.env</code> file, set <code>CAPTION_PROVIDER=gemini</code> and <code>GEMINI_API_KEY=your-key</code>, then restart Fieldnote. Copy <code>.env.example</code> to create the file if needed.</p>
      </div>}
      {provider === "demo" && providerConfigured !== false && <p className="demo-note">Demo mode uses image dimensions as a sample description.</p>}
      {provider === "gemini" && <p className="demo-note">Submitted photos are sent to Google Gemini for description.</p>}
      <button className="generate" disabled={!ready.length || checking || !provider || providerConfigured === false} onClick={submit}>
        {ready.length > 1 ? `Describe & save ${ready.length} photos` : "Describe & save"} <ArrowUpRight size={17} />
      </button>
    </div>
  </div>;
}
