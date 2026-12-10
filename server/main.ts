import express from "express";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { selectProvider } from "./providers.js";
import { openDatabase } from "./db/database.js";
import { createPhotoRepository } from "./repositories/photos.js";

const config = loadConfig();
const provider = selectProvider(config);
const database = openDatabase(config.photoDbPath);
const store = createPhotoRepository(database.db);
const app = createApp(store, provider, config);
const server = createServer(app);
server.on("close", database.close);
if (process.argv.includes("--dev")) {
  const { createServer: createVite } = await import("vite");
  const vite = await createVite({ server: { middlewareMode: true, hmr: { server } } });
  app.use(vite.middlewares);
} else {
  app.use(express.static(resolve("dist/client")));
}
const { port, bindHost: host } = config;
server.listen(port, host, () => {
  console.log(`Fieldnote is listening on ${host}:${port} (caption provider: ${provider.id}).`);
});

process.once("SIGTERM", () => {
  console.log("Shutting down Fieldnote.");
  server.close(error => {
    if (error) {
      console.error("Fieldnote shutdown failed:", error);
      process.exitCode = 1;
    }
  });
});
