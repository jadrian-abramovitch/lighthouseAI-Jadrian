import type { SelectedFile } from "./api.js";

export interface UploadItem extends SelectedFile {
  status: "checking" | "ready" | "invalid";
  message: string;
}
