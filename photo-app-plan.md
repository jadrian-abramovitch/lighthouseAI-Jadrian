# Original photo journal plan

This document records the proposal drafted before implementation. See the [README](README.md) for the current architecture and [vision provider evaluation](vision-provider-evaluation.md) for the selected provider and the comparison that informed it.

## What a reviewer should be able to do

From a clean public GitHub clone, follow the README, supply a vision API key locally, start the app, and upload a photo. See the photo and its generated description together. Restart the app and find the same pair without triggering another paid call.

The brief requires TypeScript, a frontend, a backend API, a real vision API call, and persistence. The proposed design runs the app and storage locally. The chosen vision provider receives the photo when the user submits it.

## Decision log

This table records the original design discussion. The current implementation handles upload retries in `server/caption.ts` and `server/uploadPhoto.ts`, with coverage in `tests/photos.test.ts`. The README describes the current architecture and tradeoffs.

| Decision | Choice or proposal | Rationale and tradeoff |
| --- | --- | --- |
| App structure (agreed) | React with Vite for the frontend and Express for the API, all in TypeScript. | The author prefers this stack over Next.js. Express owns uploads and the provider key. A root dev command can start both processes for the reviewer. |
| Vision provider and output | Use one provider the author can test with an existing key. OpenAI is a candidate. Ask for one or two sentences about visible content. | A single provider keeps setup and verification small. Provider switching can wait. Choose the exact model after checking account access and trying a representative photo. |
| Persistence (agreed) | Store image bytes, verified media type, description, ID and creation time in one local SQLite row. | A single insert saves the image and caption atomically. Reviewers can restart locally without configuring a bucket, storage credentials or a database server. We accept database growth for a small collection of photos. Separate files would require cleanup if a metadata write failed. |
| What happens during generation | Keep the upload request open, show a pending state, then insert the completed pair. Use one deadline and allow one automatic retry for a short, explicit provider rejection. Keep the selected file and upload key for manual recovery. | The user waits with the page open. A background job could survive navigation, but needs job state and a way to report progress. A retry may incur another provider call. |
| What the reviewer sees | One upload control, the result and a short newest-first list of saved pairs. Start with JPEG and PNG and a proposed 5 MB limit enforced on the server. | Showing earlier uploads makes persistence easy to verify. Supporting phone formats such as HEIC would add a decoding or conversion step. |
| How to verify it | Exercise the upload handler with a stubbed provider and temporary storage. Then make one live upload and check it again after restart. | The stub makes failure paths repeatable without cost. The live check catches credential, model or image-format assumptions the stub cannot catch. |

## Where a photo lives

The brief asks for a photo and its generated description to be stored together. An association by ID meets that goal if the app can retrieve the image itself. The brief also permits in-memory storage. Keeping the pair available after restart is a deliberate reviewer convenience. Video support is outside the stated task.

**Agreed SQLite layout.** Express creates a local data directory, opens `data/photos.sqlite`, and initializes a `photos` table on first run. After a successful vision call, one insert saves the original photo bytes in a BLOB column alongside its media type, caption, ID and timestamp. Listing results selects the ID, caption and timestamp. An image URL such as `/api/photos/42/image` lets Express read the bytes for that row and send them with the stored media type. The reviewer needs a writable project directory and the project's dependencies. The generated data directory is ignored by Git.

**Alternative with separate files.** Express writes the uploaded bytes to a generated filename such as `data/uploads/42.jpg` and stores the relative path and caption in SQLite. This keeps the database small and makes photos individually accessible. The app must keep file creation and deletion consistent with the database, including cleanup if a database insert fails. A backup needs both the database and uploads.

**Object storage.** S3 with a SQLite object key uses a similar split, but adds a bucket, credentials and network access for storage. Reconsider it if the app moves to multiple servers or needs independently served media.

## Build plan

| Milestone | Work | Exit check |
| --- | --- | --- |
| Agree on the design | Choose the vision provider and confirm the remaining scope. Start README notes. | Each accepted decision has a reason the author can explain. |
| Prove the core flow | Configure the local app and server-only key. Try the provider with a small sample photo, then write and read back one completed pair. | A real caption and the matching original bytes survive a restart. |
| Finish the browser flow | Connect the form to the upload route and render saved results. | Upload, wait, see the result, refresh and see it again. |
| Exercise failures | Cover unsupported and oversized files, a provider timeout and a failed save. | Invalid input never reaches the provider. Errors leave the form usable and no incomplete saved entry. |
| Rehearse submission | Run focused checks, rehearse the clone-to-first-upload instructions and finish the README. | A reviewer can reproduce the demo. The public submission contains an example environment file, with credentials, personal photos and the local database excluded. |

## README notes to collect during the build

- **Setup and run.** Record the tested runtime version, install and start commands, environment variable name, supported uploads and local data location.
- **What shipped.** Describe the actual upload-to-save flow, including when the photo leaves the machine.
- **Decisions and tradeoffs.** Carry forward the agreed choices and any changes prompted by testing.
- **AI tooling.** So far, the assistant drafted the plan and proposed alternatives. During implementation, record concrete examples of generated work, what the author inspected, and what testing led them to keep or change.
- **With more time.** Pick the next improvement that addresses an observed limitation and explain when it would become worthwhile.
