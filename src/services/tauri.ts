import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { open, save } from "@tauri-apps/plugin-dialog";
import { revealItemInDir } from "@tauri-apps/plugin-opener";

import type {
  AnalysisBatchEvent,
  AppInfo,
  AppSettingsDto,
  DeleteResultDto,
  DiskInfo,
  DuplicateProgress,
  ExportFormat,
  PathValidationResult,
  Phase2Response,
  PreparedScanResponse,
  ScanProgress,
  ScanSummaryResponse,
  TreeEntryDto,
  UpdateSettingsRequest,
  VerifyApiKeyResponse,
} from "../types";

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

export async function listDisks(): Promise<DiskInfo[]> {
  if (!isTauriRuntime()) {
    return [
      {
        name: "Sistem Diski (Önizleme)",
        mountPoint: "/",
        fileSystem: "ext4",
        totalBytes: 512 * 1024 ** 3,
        availableBytes: 118 * 1024 ** 3,
        usedBytes: 394 * 1024 ** 3,
        usagePercent: 77.0,
        isRemovable: false,
        kind: "SSD",
      },
      {
        name: "Veri Diski (Önizleme)",
        mountPoint: "/mnt/data",
        fileSystem: "btrfs",
        totalBytes: 1024 * 1024 ** 3,
        availableBytes: 640 * 1024 ** 3,
        usedBytes: 384 * 1024 ** 3,
        usagePercent: 37.5,
        isRemovable: false,
        kind: "SSD",
      },
    ];
  }
  return invoke<DiskInfo[]>("list_disks");
}

export async function validateTargetPath(
  path: string,
): Promise<PathValidationResult> {
  if (!isTauriRuntime()) {
    return { allowed: true, normalizedPath: path, blockReason: null };
  }
  return invoke<PathValidationResult>("validate_target_path", { path });
}

export async function getSettings(): Promise<AppSettingsDto> {
  if (!isTauriRuntime()) {
    return {
      hasApiKey: false,
      apiKeyPreview: null,
      model: "gemini-3.5-flash-lite",
      thinkingLevel: "low",
      tokenSaverLocalPreclassify: true,
      phase1MinFileMb: 100,
      phase1MinDirMb: 200,
      phase2MinAgeDays: 180,
      duplicateMinMb: 1,
      batchSize: 30,
      historyMaxItems: 10,
    };
  }
  return invoke<AppSettingsDto>("get_settings");
}

export async function updateSettings(
  req: UpdateSettingsRequest,
): Promise<AppSettingsDto> {
  if (!isTauriRuntime()) {
    return {
      hasApiKey: Boolean(req.apiKey && !req.clearApiKey),
      apiKeyPreview: req.apiKey ? `••••••••${req.apiKey.slice(-4)}` : null,
      model: req.model,
      thinkingLevel: req.thinkingLevel,
      tokenSaverLocalPreclassify: req.tokenSaverLocalPreclassify,
      phase1MinFileMb: req.phase1MinFileMb,
      phase1MinDirMb: req.phase1MinDirMb,
      phase2MinAgeDays: req.phase2MinAgeDays,
      duplicateMinMb: req.duplicateMinMb,
      batchSize: req.batchSize,
      historyMaxItems: req.historyMaxItems,
    };
  }
  return invoke<AppSettingsDto>("update_settings", { req });
}

export async function verifyAndListModels(
  apiKey?: string | null,
): Promise<VerifyApiKeyResponse> {
  if (!isTauriRuntime()) {
    return {
      message: "Bağlantı doğrulandı (önizleme)",
      models: [
        { id: "gemini-3.5-flash-lite", displayName: "Gemini 3.5 Flash Lite" },
        { id: "gemini-helium", displayName: "Gemini Helium" },
      ],
    };
  }
  return invoke<VerifyApiKeyResponse>("verify_and_list_models", {
    apiKey: apiKey?.trim() || null,
  });
}

export async function testGeminiConnection(): Promise<string> {
  if (!isTauriRuntime()) {
    return "Tarayıcı önizleme modunda canlı API testi devre dışı.";
  }
  return invoke<string>("test_gemini_connection");
}

export async function prepareScan(
  targetPath: string,
): Promise<PreparedScanResponse> {
  return invoke<PreparedScanResponse>("prepare_scan", { targetPath });
}

export async function finalizeScan(
  useAi: boolean,
): Promise<ScanSummaryResponse> {
  return invoke<ScanSummaryResponse>("finalize_scan", { useAi });
}

export async function startScan(
  targetPath: string,
): Promise<ScanSummaryResponse> {
  return invoke<ScanSummaryResponse>("start_scan", { targetPath });
}

export async function cancelScan(): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke<void>("cancel_scan");
}

export async function runPhase2(): Promise<Phase2Response> {
  return invoke<Phase2Response>("run_phase2");
}

export async function listTreeChildren(
  nodeIdx?: number | null,
): Promise<TreeEntryDto[]> {
  if (!isTauriRuntime()) return [];
  return invoke<TreeEntryDto[]>("list_tree_children", {
    nodeIdx: nodeIdx ?? null,
  });
}

export async function deleteItem(
  path: string,
  permanent: boolean,
): Promise<DeleteResultDto> {
  return invoke<DeleteResultDto>("delete_item", { path, permanent });
}

export async function exportReport(
  format: ExportFormat,
  savePath: string,
): Promise<string> {
  return invoke<string>("export_report", { format, savePath });
}

export async function pickFolder(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const selected = await open({
    directory: true,
    multiple: false,
    title: "Taranacak Klasörü Seç",
  });
  return typeof selected === "string" ? selected : null;
}

export async function pickExportPath(
  format: ExportFormat,
): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const ext = format === "markdown" ? "md" : "html";
  const label = format === "markdown" ? "Markdown Raporu" : "Çevrimdışı HTML Raporu";
  const result = await save({
    title: `${label} Kaydet`,
    defaultPath: `diskradar-rapor.${ext}`,
    filters: [{ name: label, extensions: [ext] }],
  });
  return result ?? null;
}

export async function copyPath(path: string): Promise<void> {
  if (isTauriRuntime()) {
    await writeText(path);
    return;
  }
  await navigator.clipboard.writeText(path);
}

export async function revealInFolder(path: string): Promise<void> {
  if (!isTauriRuntime()) return;
  await revealItemInDir(path);
}

export async function onScanProgress(
  handler: (payload: ScanProgress) => void,
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<ScanProgress>("scan://progress", (event) =>
    handler(event.payload),
  );
}

export async function onAnalysisBatch(
  handler: (payload: AnalysisBatchEvent) => void,
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<AnalysisBatchEvent>("analysis://batch", (event) =>
    handler(event.payload),
  );
}

export async function onDuplicateProgress(
  handler: (payload: DuplicateProgress) => void,
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<DuplicateProgress>("duplicates://progress", (event) =>
    handler(event.payload),
  );
}
