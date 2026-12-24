import type { AnalysisSource } from "../types";

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );
  const val = bytes / 1024 ** i;
  return `${val >= 100 || i === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[i]}`;
}

export function formatAge(days: number): string {
  if (days <= 0) return "Bugün";
  if (days < 30) return `${days} gün`;
  if (days < 365) return `${Math.floor(days / 30)} ay`;
  return `${(days / 365).toFixed(1)} yıl`;
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms} ms`;
  const secs = ms / 1000;
  if (secs < 60) return `${secs.toFixed(1)} sn`;
  const mins = Math.floor(secs / 60);
  const rem = Math.round(secs % 60);
  return `${mins} dk ${rem} sn`;
}

export function formatSourceLabel(source: AnalysisSource): string {
  switch (source) {
    case "gemini_ai":
      return "Gemini AI";
    case "local_preclassified":
      return "Yerel (0 Token)";
    case "cached":
      return "Önbellek (0 Token)";
    case "local_fallback":
      return "Yerel Yedek";
  }
}
