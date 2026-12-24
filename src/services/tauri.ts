import { invoke } from "@tauri-apps/api/core";
import type { AppInfo } from "../types";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function pingBackend(): Promise<AppInfo> {
  if (!isTauriRuntime()) {
    return {
      name: "DiskRadar AI",
      version: "0.1.0",
      mode: "read-only-v1 (browser-preview)",
    };
  }
  return invoke<AppInfo>("ping");
}
