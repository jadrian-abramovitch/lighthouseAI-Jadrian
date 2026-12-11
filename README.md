# Fieldnote

Fieldnote is a local photo journal built with TypeScript, React, Vite, Express, and SQLite. Upload JPEG or PNG photos to get AI-generated captions, then browse, edit, and reorder your saved collection.

## Setup and run

The reviewer should expect the Gemini API key by email. From the repository root, create `.env` by running:

```sh
cp .env.example .env
```

Then paste the emailed key after `GEMINI_API_KEY=`. The example already sets `CAPTION_PROVIDER=gemini`. For example, the relevant lines in `.env` should look like this:

```dotenv
CAPTION_PROVIDER=gemini
GEMINI_API_KEY=your-gemini-api-key
```

Replace `your-gemini-api-key` with the key provided to you. Keep the key in `.env` and never commit or share it. If the key is missing, Fieldnote starts with photo uploads disabled and shows setup instructions. Restart the app after changing `.env`. The Gemini free tier may use submitted images to improve Google products.

Run with Docker Compose. If your user cannot access the Docker socket, prefix the command with `sudo`:

```sh
docker compose up --build
```

```sh
sudo docker compose up --build
```

Or use Node.js 22.16 or newer on the 22.x line, or Node.js 24 or newer:

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:5173. Upload one or more JPEG or PNG photos, then select **Describe & save**. The local SQLite database is stored at `data/photos.sqlite` for the Node setup. Docker stores it in its named `photos` volume.

To run the production build, use `npm run build` followed by `npm start`. Configuration defaults are documented in [`.env.example`](.env.example).

## Decisions and tradeoffs

| Decision | Choice and rationale | Tradeoff |
| --- | --- | --- |
| Photo storage | Store each original, verified media type, caption, provider, and timestamp together in SQLite. For a production-grade app, store image objects in S3 and keep their metadata in the database. | Keeping the image and caption in one local row makes this take-home simple to run and avoids managing separate files. A production object store scales image storage independently and requires bucket configuration and access controls. |
| Database | Use SQLite for portable, serverless setup so reviewers can run the app without provisioning a database. For a production-grade service, consider PostgreSQL for stronger concurrent access and operational tooling. | SQLite suits a single local instance. PostgreSQL adds a service to configure and maintain. |
| Database access | Use Drizzle ORM and repository functions to keep queries separate from connection setup and HTTP routing. | The ORM has a small learning and dependency cost, while making persistence code easier to inspect and evolve. |
| Vision provider | Use Gemini 3.5 Flash-Lite behind a provider interface so another vision service can be evaluated without rewriting the upload flow. The three-photo comparison demonstrated the evaluation framework. It was not a representative benchmark. See [vision provider evaluation](vision-provider-evaluation.md). | One configured provider keeps reviewer setup focused. The small evaluation is not enough to establish broad caption quality or reliability. |
| Styling | Use plain CSS rather than Tailwind CSS because this take-home prioritizes the upload and persistence workflow over rapid UI iteration. | Plain CSS avoids another styling dependency and keeps the app simple. A utility framework could help maintain consistent styling as the interface grows. |
| Authentication | Omit authentication because the app runs locally for a single reviewer and has no multi-user deployment requirement. | This keeps setup and access simple. A deployed, shared service would need authentication and authorization before storing user photos. |
| Startup | Support both Docker Compose and direct Node.js setup. Docker gives reviewers a repeatable startup path, while Node lets them inspect and run the stack without Docker. | Maintaining both paths adds setup and verification work. |

## AI tooling

AI coding tools were used to draft the plan, implement features, and help review the code. I reviewed the generated changes, made implementation decisions, and used automated tests and a live provider request to verify behavior. Provider comparisons used a small, fixed photo set and were treated as an evaluation exercise rather than a statistically representative result.

## With more time

- **Standardize code quality checks.** Add a shared formatter and linter configuration with agreed team rules, then run them in CI so code style and common issues are checked consistently.
- **Adopt schema-based request validation.** Replace the handwritten route guards with shared runtime schemas, using a library such as Zod to validate request bodies and headers consistently and derive TypeScript types from the same definitions.
- **Move persistence to managed services.** Store image bytes in object storage and keep metadata in managed PostgreSQL. This removes local disk and database files as deployment constraints.
- **Resize images for inference and display.** Generate a bounded-size image for Gemini to reduce input payload and processing cost, and create smaller gallery thumbnails to improve page load and scrolling performance. Keep the original for full-screen viewing.
- **Make captioning asynchronous.** Have the API create a durable job record, enqueue its ID in SQS, and return `202 Accepted`. A Lambda worker would fetch the image, call Gemini, and save the caption and job result. The client would poll a job-status endpoint while showing progress. This keeps slow provider calls out of the upload request and lets worker capacity scale independently.
- **Bound and recover background work.** Make job handling idempotent, set bounded SQS retries and a dead-letter queue, and limit worker concurrency to stay within Gemini quotas.
- **Prepare for multiple users and operations.** Add authentication, per-user authorization, upload and caption quotas, and metrics for queue age, failures, latency, and provider cost. Use load tests to guide further service boundaries.

For this single-user local take-home, SQLite and a synchronous request keep setup and behavior easy to inspect.
