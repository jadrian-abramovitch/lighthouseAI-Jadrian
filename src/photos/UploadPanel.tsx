import { useState } from "react";
import { ArrowUpRight, NotebookPen } from "lucide-react";
import {
  BYTES_PER_MB,
  DEFAULT_MAX_UPLOAD_MB,
  MIN_UPLOADS_FOR_BATCH_RETRY,
  PHOTO_HEADER_BYTE_COUNT,
  photoMediaType,
  unsupportedPhotoMessage,
} from "../../shared/photos.js";
import type { SelectedFile } from "./api.js";
import { PhotoDropzone } from "./PhotoDropzone.js";
import { ProviderStatus } from "./ProviderStatus.js";
import { SelectedUploadList } from "./SelectedUploadList.js";
import type { UploadItem } from "./uploadTypes.js";
import { ICON_SIZE_ACTION } from "../uiMetrics.js";

const UUID_BYTE_COUNT = 16;
const UUID_VERSION_BYTE_INDEX = 6;
const UUID_VARIANT_BYTE_INDEX = 8;
const UUID_VERSION_MASK = 0x0f;
const UUID_VERSION_4 = 0x40;
const UUID_VARIANT_MASK = 0x3f;
const UUID_RFC4122_VARIANT = 0x80;
const HEX_RADIX = 16;
const HEX_BYTE_WIDTH = 2;
const UUID_HEX_GROUP_ENDS = [8, 12, 16, 20] as const;

async function checkFile(file: File, maxUploadMb: number) {
  if (file.size > maxUploadMb * BYTES_PER_MB)
    return `Choose a smaller copy, up to ${maxUploadMb} MB.`;
  if (!file.size) return "This file is empty. Choose a JPEG or PNG photo.";

  try {
    const header = new Uint8Array(
      await file.slice(0, PHOTO_HEADER_BYTE_COUNT).arrayBuffer(),
    );
    return photoMediaType(header) ? "" : unsupportedPhotoMessage(file.name);
  } catch {
    return "Couldn’t open this file. Choose a readable copy of the photo.";
  }
}

function createUploadKey() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();

  const bytes = crypto.getRandomValues(new Uint8Array(UUID_BYTE_COUNT));
  bytes[UUID_VERSION_BYTE_INDEX] =
    (bytes[UUID_VERSION_BYTE_INDEX] & UUID_VERSION_MASK) | UUID_VERSION_4;
  bytes[UUID_VARIANT_BYTE_INDEX] =
    (bytes[UUID_VARIANT_BYTE_INDEX] & UUID_VARIANT_MASK) | UUID_RFC4122_VARIANT;
  const hex = Array.from(bytes, (byte) =>
    byte.toString(HEX_RADIX).padStart(HEX_BYTE_WIDTH, "0"),
  ).join("");
  const [firstGroupEnd, secondGroupEnd, thirdGroupEnd, fourthGroupEnd] =
    UUID_HEX_GROUP_ENDS;

  return `${hex.slice(0, firstGroupEnd)}-${hex.slice(firstGroupEnd, secondGroupEnd)}-${hex.slice(secondGroupEnd, thirdGroupEnd)}-${hex.slice(thirdGroupEnd, fourthGroupEnd)}-${hex.slice(fourthGroupEnd)}`;
}

export function UploadPanel({
  provider,
  providerConfigured,
  maxUploadMb = DEFAULT_MAX_UPLOAD_MB,
  onSubmit,
}: {
  provider: string;
  providerConfigured?: boolean;
  maxUploadMb?: number;
  onSubmit: (files: SelectedFile[]) => void;
}) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [selected, setSelected] = useState("");
  const ready = items.filter((item) => item.status === "ready");
  const checking = items.some((item) => item.status === "checking");
  const preview =
    items.find((item) => item.key === selected && item.status === "ready") ??
    items.find((item) => item.status === "ready");

  async function addFiles(files: FileList | null) {
    if (!provider || !files?.length) return;

    const added: UploadItem[] = Array.from(files, (file) => ({
      file,
      key: createUploadKey(),
      status: "checking",
      message: "Checking format…",
    }));
    setItems((current) => [...current, ...added]);

    const checked = await Promise.all(
      added.map(async (item) => {
        const error = await checkFile(item.file, maxUploadMb);
        return {
          ...item,
          status: error ? ("invalid" as const) : ("ready" as const),
          message: error || "Ready",
        };
      }),
    );
    const byKey = new Map(checked.map((item) => [item.key, item]));
    setItems((current) => current.map((item) => byKey.get(item.key) ?? item));
  }

  function submit() {
    if (!provider || !ready.length || checking) return;

    setItems((current) => current.filter((item) => item.status !== "ready"));
    setSelected("");
    onSubmit(ready);
  }

  return (
    <div className="editor">
      <PhotoDropzone
        preview={preview}
        provider={provider}
        maxUploadMb={maxUploadMb}
        onAddFiles={addFiles}
      />

      <div className="description">
        <div className="panel-label">
          <NotebookPen size={ICON_SIZE_ACTION} />
          {items.length ? "Selected photos" : "Getting started"}
        </div>

        <SelectedUploadList
          items={items}
          previewKey={preview?.key}
          onSelect={setSelected}
          onRemove={(key) =>
            setItems((current) => current.filter((item) => item.key !== key))
          }
        />

        <ProviderStatus
          provider={provider}
          providerConfigured={providerConfigured}
        />

        <button
          className="generate"
          disabled={
            !ready.length ||
            checking ||
            !provider ||
            providerConfigured === false
          }
          onClick={submit}
        >
          {ready.length >= MIN_UPLOADS_FOR_BATCH_RETRY
            ? `Describe & save ${ready.length} photos`
            : "Describe & save"}{" "}
          <ArrowUpRight size={ICON_SIZE_ACTION} />
        </button>
      </div>
    </div>
  );
}
