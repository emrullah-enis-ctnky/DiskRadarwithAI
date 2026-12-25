import { useEffect, useState } from "react";
import { Clock, Moon, Settings, Sun } from "lucide-react";

import { DashboardView } from "./components/dashboard/DashboardView";
import { DiskSelector } from "./components/disk/DiskSelector";
import { ConfirmAiAnalysisModal } from "./components/modals/ConfirmAiAnalysisModal";
import { DisclaimerModal } from "./components/modals/DisclaimerModal";
import { HistoryModal } from "./components/modals/HistoryModal";
import { NoApiKeyModal } from "./components/modals/NoApiKeyModal";
import { ScanProgressView } from "./components/scan/ScanProgressView";
import { SettingsModal } from "./components/settings/SettingsModal";
import { LANGUAGE_OPTIONS, useI18n } from "./i18n";
import {
  cancelScan,
  copyPath,
  deleteItem,
  exportReport,
  finalizeScan,
  getSettings,
  listDisks,
  onAnalysisBatch,
  onScanProgress,
  pickExportPath,
  pickFolder,
  prepareScan,
  revealInFolder,
  updateSettings,
  validateTargetPath,
  verifyAndListModels,
} from "./services/tauri";
import type {
  AppSettingsDto,
  DiskInfo,
  DuplicateGroup,
  ExportFormat,
  PreparedScanResponse,
  ScanHistoryEntry,
  ScanProgress,
  ScanSummaryResponse,
  ScoredItem,
  UpdateSettingsRequest,
} from "./types";

type ThemeMode = "dark" | "light";

const HISTORY_STORAGE_KEY = "diskradar-history";
const SKIP_NO_API_WARNING_KEY = "diskradar-skip-no-api-warning";
const DISCLAIMER_ACCEPTED_KEY = "diskradar-disclaimer-accepted-v1";

function isDisclaimerAccepted(): boolean {
  try {
    return localStorage.getItem(DISCLAIMER_ACCEPTED_KEY) === "true";
  } catch {
    return false;
  }
}

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem("diskradar-theme");
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // ignore storage errors
  }
  return "dark";
}

function loadHistory(): ScanHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHistory(entries: ScanHistoryEntry[]): void {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // ignore quota errors
  }
}

function shouldSkipNoApiWarning(): boolean {
  try {
    return localStorage.getItem(SKIP_NO_API_WARNING_KEY) === "true";
  } catch {
    return false;
  }
}

export default function App() {
  const { lang, setLang, t } = useI18n();
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [disks, setDisks] = useState<DiskInfo[]>([]);
  const [loadingDisks, setLoadingDisks] = useState(false);
  const [selectedPath, setSelectedPath] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [batchInfo, setBatchInfo] = useState<{ current: number; total: number } | null>(null);

  const [summary, setSummary] = useState<ScanSummaryResponse | null>(null);
  const [phase1Items, setPhase1Items] = useState<ScoredItem[]>([]);
  const [phase2Items, setPhase2Items] = useState<ScoredItem[]>([]);
  const [duplicates, setDuplicates] = useState<DuplicateGroup[]>([]);

  const [settings, setSettings] = useState<AppSettingsDto | null>(null);
  const [disclaimerAccepted, setDisclaimerAccepted] = useState<boolean>(isDisclaimerAccepted);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [noApiWarningOpen, setNoApiWarningOpen] = useState(false);
  const [pendingPrepared, setPendingPrepared] = useState<PreparedScanResponse | null>(null);
  const [history, setHistory] = useState<ScanHistoryEntry[]>(loadHistory);
  const [toast, setToast] = useState<string | null>(null);

  const historyLimit = settings?.historyMaxItems ?? 10;

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("diskradar-theme", theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const refreshDisks = async () => {
    setLoadingDisks(true);
    try {
      const list = await listDisks();
      setDisks(list);
      if (!selectedPath && list.length > 0) {
        setSelectedPath(list[0].mountPoint);
      }
    } finally {
      setLoadingDisks(false);
    }
  };

  useEffect(() => {
    void refreshDisks();
    void getSettings().then((loaded) => {
      setSettings(loaded);
      setHistory((prev) => {
        const trimmed = prev.slice(0, loaded.historyMaxItems || 10);
        saveHistory(trimmed);
        return trimmed;
      });
    });

    let unlistenScan: (() => void) | undefined;
    let unlistenBatch: (() => void) | undefined;

    void onScanProgress((p) => setProgress(p)).then((fn) => {
      unlistenScan = fn;
    });

    void onAnalysisBatch((ev) => {
      setBatchInfo({ current: ev.batchIndex, total: ev.totalBatches });
      if (ev.phase === "phase1") {
        setPhase1Items((prev) => [...prev, ...ev.items]);
      } else {
        setPhase2Items((prev) => [...prev, ...ev.items]);
      }
    }).then((fn) => {
      unlistenBatch = fn;
    });

    return () => {
      unlistenScan?.();
      unlistenBatch?.();
    };
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const handlePickFolder = async () => {
    const picked = await pickFolder();
    if (picked) {
      setSelectedPath(picked);
      setValidationError(null);
    }
  };

  const runFinalize = async (useAi: boolean) => {
    setPendingPrepared(null);
    setScanning(true);
    try {
      const res = await finalizeScan(useAi);
      setSummary(res);
      setPhase1Items(res.phase1Items);
      setPhase2Items(res.phase2Items);
      setDuplicates(res.duplicates);

      const safeBytes = [...res.phase1Items, ...res.phase2Items]
        .filter((i) => i.riskLevel === "GÜVENLİ")
        .reduce((acc, i) => acc + i.sizeBytes, 0);

      const entry: ScanHistoryEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        scannedAt: new Date().toISOString(),
        targetPath: res.targetPath,
        totalBytes: res.totalBytes,
        safeBytes,
        totalFiles: res.totalFiles,
        summary: res,
      };

      setHistory((prev) => {
        const next = [entry, ...prev].slice(0, historyLimit);
        saveHistory(next);
        return next;
      });
    } catch (err) {
      setValidationError(String(err));
    } finally {
      setScanning(false);
    }
  };

  const executeScan = async () => {
    setValidationError(null);
    const check = await validateTargetPath(selectedPath);
    if (!check.allowed) {
      setValidationError(check.blockReason ?? t("error.pathNotScannable"));
      return;
    }

    setScanning(true);
    setSummary(null);
    setPhase1Items([]);
    setPhase2Items([]);
    setDuplicates([]);
    setBatchInfo(null);
    setPendingPrepared(null);

    try {
      const prepared = await prepareScan(check.normalizedPath);
      if (settings?.hasApiKey && prepared.totalCandidates > 0) {
        // 1 ve 2. adımlar bitti — AI aşamasına geçmeden kullanıcıya sor
        setPendingPrepared(prepared);
        return;
      }
      await runFinalize(false);
    } catch (err) {
      setValidationError(String(err));
      setScanning(false);
    }
  };

  const handleRequestScan = () => {
    if (settings && !settings.hasApiKey && !shouldSkipNoApiWarning()) {
      setNoApiWarningOpen(true);
      return;
    }
    void executeScan();
  };

  const handleContinueWithoutAi = (dontShowAgain: boolean) => {
    if (dontShowAgain) {
      try {
        localStorage.setItem(SKIP_NO_API_WARNING_KEY, "true");
      } catch {
        // ignore
      }
    }
    setNoApiWarningOpen(false);
    void executeScan();
  };

  const handleDeletePath = async (path: string) => {
    const res = await deleteItem(path);
    const normDeleted = path.replace(/\\/g, "/");
    const isRemoved = (p: string) => {
      const n = p.replace(/\\/g, "/");
      return n === normDeleted || n.startsWith(`${normDeleted}/`);
    };

    setPhase1Items((prev) => prev.filter((i) => !isRemoved(i.path)));
    setPhase2Items((prev) => prev.filter((i) => !isRemoved(i.path)));
    setDuplicates((prev) =>
      prev
        .map((g) => {
          const remaining = g.paths.filter((p) => !isRemoved(p));
          return {
            ...g,
            paths: remaining,
            wastedBytes:
              remaining.length >= 2 ? g.fileSize * (remaining.length - 1) : 0,
          };
        })
        .filter((g) => g.paths.length >= 2),
    );
    showToast(res.message);
    return res;
  };

  const handleExport = async (format: ExportFormat) => {
    const savePath = await pickExportPath(format);
    if (!savePath) return;
    try {
      await exportReport(format, savePath);
      showToast(t("toast.reportSaved", { path: savePath }));
    } catch (err) {
      showToast(t("toast.exportError", { error: String(err) }));
    }
  };

  const handleSaveSettings = async (req: UpdateSettingsRequest) => {
    const updated = await updateSettings(req);
    setSettings(updated);
    setHistory((prev) => {
      const trimmed = prev.slice(0, updated.historyMaxItems || 10);
      saveHistory(trimmed);
      return trimmed;
    });
  };

  const handleSelectHistory = (entry: ScanHistoryEntry) => {
    setSummary(entry.summary);
    setPhase1Items(entry.summary.phase1Items);
    setPhase2Items(entry.summary.phase2Items ?? []);
    setDuplicates(entry.summary.duplicates ?? []);
    setHistoryOpen(false);
  };

  const handleDeleteHistory = (id: string) => {
    setHistory((prev) => {
      const next = prev.filter((e) => e.id !== id);
      saveHistory(next);
      return next;
    });
  };

  const handleClearHistory = () => {
    setHistory([]);
    saveHistory([]);
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div
          className="brand"
          style={{ cursor: "pointer" }}
          onClick={() => {
            if (!scanning) {
              setSummary(null);
              setProgress(null);
            }
          }}
        >
          <span className="brand-icon">
            <img src="/diskradar-icon.png" alt={t("app.name")} className="brand-logo-img" />
          </span>
          <span>{t("app.name")}</span>
        </div>

        <div className="topbar-actions">
          <div className="segmented" role="group" aria-label={t("topbar.language")}>
            {LANGUAGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`tab-btn ${lang === opt.value ? "active" : ""}`}
                style={{ padding: "4px 8px", fontSize: "11px" }}
                onClick={() => setLang(opt.value)}
                title={opt.label}
              >
                {opt.short}
              </button>
            ))}
          </div>
          <button
            className="btn"
            onClick={() => setHistoryOpen(true)}
            disabled={scanning}
          >
            <Clock size={14} />
            <span>
              {t("topbar.history")}
              {history.length > 0 ? ` (${history.length})` : ""}
            </span>
          </button>
          <button
            className="btn btn-icon"
            onClick={() => setTheme((tMode) => (tMode === "dark" ? "light" : "dark"))}
            title={theme === "dark" ? t("topbar.themeToLight") : t("topbar.themeToDark")}
            aria-label={t("topbar.toggleTheme")}
          >
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <button className="btn" onClick={() => setSettingsOpen(true)}>
            <Settings size={14} />
            <span>{t("topbar.settings")}</span>
          </button>
        </div>
      </header>

      <main className="main-container">
        {toast && <div className="alert-success">{toast}</div>}

        {scanning ? (
          <ScanProgressView
            progress={progress}
            targetPath={selectedPath}
            batchInfo={batchInfo}
            onCancel={() => void cancelScan()}
          />
        ) : summary ? (
          <DashboardView
            summary={summary}
            phase1Items={phase1Items}
            phase2Items={phase2Items}
            duplicates={duplicates}
            onCopyPath={(p) => {
              void copyPath(p);
              showToast(t("toast.pathCopied"));
            }}
            onRevealPath={(p) => void revealInFolder(p)}
            onDeletePath={handleDeletePath}
            onExport={(fmt) => void handleExport(fmt)}
            onNewScan={() => {
              setSummary(null);
              setProgress(null);
            }}
          />
        ) : (
          <DiskSelector
            disks={disks}
            selectedPath={selectedPath}
            validationError={validationError}
            loading={loadingDisks}
            onSelectPath={(p) => {
              setSelectedPath(p);
              setValidationError(null);
            }}
            onPickFolder={() => void handlePickFolder()}
            onRefresh={() => void refreshDisks()}
            onStartScan={handleRequestScan}
          />
        )}
      </main>

      {!disclaimerAccepted && (
        <DisclaimerModal
          onAccept={() => {
            try {
              localStorage.setItem(DISCLAIMER_ACCEPTED_KEY, "true");
            } catch {
              // ignore
            }
            setDisclaimerAccepted(true);
          }}
        />
      )}

      {pendingPrepared && (
        <ConfirmAiAnalysisModal
          prepared={pendingPrepared}
          onChooseAi={() => void runFinalize(true)}
          onChooseLocal={() => void runFinalize(false)}
          onCancel={() => {
            setPendingPrepared(null);
            setScanning(false);
          }}
        />
      )}

      {noApiWarningOpen && (
        <NoApiKeyModal
          onOpenSettings={() => {
            setNoApiWarningOpen(false);
            setSettingsOpen(true);
          }}
          onContinueWithoutAi={handleContinueWithoutAi}
          onClose={() => setNoApiWarningOpen(false)}
        />
      )}

      {historyOpen && (
        <HistoryModal
          entries={history}
          maxItems={historyLimit}
          onSelect={handleSelectHistory}
          onDelete={handleDeleteHistory}
          onClearAll={handleClearHistory}
          onClose={() => setHistoryOpen(false)}
        />
      )}

      {settingsOpen && settings && (
        <SettingsModal
          settings={settings}
          onSave={handleSaveSettings}
          onVerifyKey={verifyAndListModels}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
