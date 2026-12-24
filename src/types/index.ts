export interface AppInfo {
  name: string;
  version: string;
  mode: string;
}

export interface DiskInfo {
  name: string;
  mountPoint: string;
  fileSystem: string;
  totalBytes: number;
  availableBytes: number;
  usedBytes: number;
  usagePercent: number;
  isRemovable: boolean;
  kind: string;
}

export interface PathValidationResult {
  allowed: boolean;
  normalizedPath: string;
  blockReason: string | null;
}

export type ScanStage =
  | "scanning"
  | "folding"
  | "analyzing"
  | "duplicates"
  | "completed"
  | "cancelled";

export interface ScanProgress {
  stage: ScanStage;
  scannedFiles: number;
  scannedDirs: number;
  totalBytes: number;
  skippedErrors: number;
  currentPath: string;
  elapsedMs: number;
}

export type CandidateType = "file" | "folded_dir";
export type AnalysisPhase = "phase1" | "phase2";
export type RiskLevel = "GÜVENLİ" | "İNCELE" | "DOKUNMA";
export type AnalysisSource =
  | "gemini_ai"
  | "local_preclassified"
  | "local_fallback"
  | "cached";

export interface ScoredItem {
  id: number;
  path: string;
  maskedPath: string;
  itemType: CandidateType;
  phase: AnalysisPhase;
  sizeBytes: number;
  ageDays: number;
  fileCount: number;
  topExtensions: string[];
  riskLevel: RiskLevel;
  importanceScore: number;
  category: string;
  reasonTr: string;
  checkTipTr: string;
  priorityScore: number;
  source: AnalysisSource;
}

export interface DuplicateGroup {
  sha256: string;
  fileSize: number;
  wastedBytes: number;
  paths: string[];
}

export interface DuplicateProgress {
  step: string;
  processed: number;
  total: number;
  groupsFound: number;
}

export interface TokenStats {
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
  tokensSavedLocally: number;
  itemsPreclassified: number;
  itemsCached: number;
  itemsSentToAi: number;
  itemsFallback: number;
  lastAiError?: string | null;
}

export interface AnalysisBatchEvent {
  phase: AnalysisPhase;
  batchIndex: number;
  totalBatches: number;
  items: ScoredItem[];
  tokenStats: TokenStats;
}

export interface PreparedScanResponse {
  targetPath: string;
  totalFiles: number;
  totalDirs: number;
  totalBytes: number;
  foldedDirCount: number;
  skippedErrors: number;
  durationMs: number;
  phase1Count: number;
  phase2Count: number;
  totalCandidates: number;
}

export interface ScanSummaryResponse {
  targetPath: string;
  totalFiles: number;
  totalDirs: number;
  totalBytes: number;
  foldedDirCount: number;
  skippedErrors: number;
  durationMs: number;
  phase1Items: ScoredItem[];
  phase2Items: ScoredItem[];
  duplicates: DuplicateGroup[];
  tokenStats: TokenStats;
}

export interface ScanHistoryEntry {
  id: string;
  scannedAt: string;
  targetPath: string;
  totalBytes: number;
  safeBytes: number;
  totalFiles: number;
  summary: ScanSummaryResponse;
}

export interface Phase2Response {
  phase2Items: ScoredItem[];
  duplicates: DuplicateGroup[];
  tokenStats: TokenStats;
}

export interface AppSettingsDto {
  hasApiKey: boolean;
  apiKeyPreview: string | null;
  model: string;
  thinkingLevel: string;
  tokenSaverLocalPreclassify: boolean;
  phase1MinFileMb: number;
  phase1MinDirMb: number;
  phase2MinAgeDays: number;
  duplicateMinMb: number;
  batchSize: number;
  historyMaxItems: number;
}

export interface UpdateSettingsRequest {
  apiKey?: string | null;
  clearApiKey?: boolean;
  model: string;
  thinkingLevel: string;
  tokenSaverLocalPreclassify: boolean;
  phase1MinFileMb: number;
  phase1MinDirMb: number;
  phase2MinAgeDays: number;
  duplicateMinMb: number;
  batchSize: number;
  historyMaxItems: number;
}

export interface GeminiModelInfo {
  id: string;
  displayName: string;
}

export interface VerifyApiKeyResponse {
  message: string;
  models: GeminiModelInfo[];
}

export interface TreeEntryDto {
  nodeIdx: number;
  name: string;
  path: string;
  isDir: boolean;
  sizeBytes: number;
  fileCount: number;
  ageDays: number;
  extension: string;
}

export interface DeleteResultDto {
  path: string;
  permanent: boolean;
  message: string;
}

export type ExportFormat = "markdown" | "html";
