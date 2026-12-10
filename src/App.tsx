import { useRef, useState } from "react";
import { Aperture, Monitor } from "lucide-react";
import { PhotoCollection } from "./photos/PhotoCollection.js";
import { PhotoViewer } from "./photos/PhotoViewer.js";
import { UploadPanel } from "./photos/UploadPanel.js";
import type { SelectedFile } from "./photos/api.js";
import { usePhotoCollection } from "./photos/usePhotoCollection.js";
import { DeletePhotoDialog } from "./photos/DeletePhotoDialog.js";
import type { SavedPhoto } from "../shared/photos.js";
import { ICON_SIZE_LABEL } from "./uiMetrics.js";

export function App() {
  const collection = usePhotoCollection();
  const collectionHeading = useRef<HTMLHeadingElement>(null);
  const [deleteTarget, setDeleteTarget] = useState<SavedPhoto | null>(null);
  const [viewedId, setViewedId] = useState<number | null>(null);
  const viewedPhoto = collection.photos.find((photo) => photo.id === viewedId);

  function submit(files: SelectedFile[]) {
    collection.submit(files);
    requestAnimationFrame(() => {
      collectionHeading.current?.focus({ preventScroll: true });
      collectionHeading.current?.scrollIntoView({ block: "start" });
    });
  }

  function onPhotoDeleted(id: number) {
    if (viewedId === id) setViewedId(null);
    requestAnimationFrame(() => collectionHeading.current?.focus());
  }

  return (
    <>
      <header className="masthead">
        <div className="bar">
          <div className="brand">
            <Aperture aria-hidden="true" />
            Fieldnote
          </div>

          <span className="workspace">
            <Monitor size={ICON_SIZE_LABEL} />
            Local workspace
          </span>
        </div>
      </header>

      <main>
        <section aria-labelledby="journal-heading">
          <div className="intro">
            <h1 id="journal-heading">
              Photo <em>journal</em>
            </h1>

            <p>
              Keep a photo collection with short, AI-generated captions that
              describe what’s in each image. Fieldnote saves every original
              alongside its caption on your device so you can revisit them
              later.
            </p>
          </div>

          <UploadPanel
            provider={collection.provider}
            providerConfigured={collection.providerConfigured}
            maxUploadMb={collection.uploadLimits?.maxUploadMb}
            onSubmit={submit}
          />
        </section>
        <PhotoCollection
          collection={collection}
          headingRef={collectionHeading}
          onView={setViewedId}
          onDelete={setDeleteTarget}
        />
      </main>

      <PhotoViewer
        viewedPhoto={viewedPhoto}
        onClose={() => setViewedId(null)}
        onDelete={setDeleteTarget}
      />

      {deleteTarget && (
        <DeletePhotoDialog
          photo={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={onPhotoDeleted}
        />
      )}
    </>
  );
}
