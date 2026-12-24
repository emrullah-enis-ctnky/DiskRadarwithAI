import { useEffect, useState } from "react";
import { Moon, Radar, Settings, ShieldCheck, Sun } from "lucide-react";

import { DashboardView } from "./components/dashboard/DashboardView";
import { DiskSelector } from "./components/disk/DiskSelector";
import { ScanProgressView } from "./components/scan/ScanProgressView";
import { SettingsModal } from "./components/settings/SettingsModal";
import {
  cancelScan,
  copyPath,
  exportReport,
  getSettings,
  listDisks,
  onAnalysisBatch,
  onScanProgress,
  pickExportPath,
  pickFolder,
  revealInFolder,
  runPhase2,
  startScan,
  testGeminiConnection,
  updateSettings,
  validateTargetPath,
} from "./services/tauri";
import type {
  AppSettingsDto,
  DiskInfo,
  DuplicateGroup,
  ExportFormat,
  ScanProgress,
  ScanSummaryResponse,
  ScoredItem,
  TokenStats,
  UpdateSettingsRequest,
} from "./types";

type ThemeMode = "dark" | "light";

const EMPTY_STATS: TokenStats = {
  estimatedInputTokens: 0,
  estimatedOutputTokens: 0,
  tokensSavedLocally: 0,
  itemsPreclassified: 0,
  itemsCached: 0,
  itemsSentToAi: 0,
  itemsFallback: 0,
};

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem("diskradar-theme");
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // ignore storage errors
  }
  return "dark";
}

export default function App() {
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
  const [tokenStats, setTokenStats] = useState<TokenStats>(EMPTY_STATS);
  const [phase2Loaded, setPhase2Loaded] = useState(false);
  const [phase2Running, setPhase2Running] = useState(false);

  const [settings, setSettings] = useState<AppSettingsDto | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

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
    void getSettings().then(setSettings);

    let unlistenScan: (() => void) | undefined;
    let unlistenBatch: (() => void) | undefined;

    void onScanProgress((p) => setProgress(p)).then((fn) => {
      unlistenScan = fn;
    });

    void onAnalysisBatch((ev) => {
      setBatchInfo({ current: ev.batchIndex, total: ev.totalBatches });
      setTokenStats(ev.tokenStats);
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

  const handleStartScan = async () => {
    setValidationError(null);
    const check = await validateTargetPath(selectedPath);
    if (!check.allowed) {
      setValidationError(check.blockReason ?? "Bu yol taranamaz.");
      return;
    }

    setScanning(true);
    setSummary(null);
    setPhase1Items([]);
    setPhase2Items([]);
    setDuplicates([]);
    setPhase2Loaded(false);
    setTokenStats(EMPTY_STATS);
    setBatchInfo(null);

    try {
      const res = await startScan(check.normalizedPath);
      setSummary(res);
      setPhase1Items(res.phase1Items);
      setTokenStats(res.tokenStats);
    } catch (err) {
      setValidationError(String(err));
    } finally {
      setScanning(false);
    }
  };

  const handleRunPhase2 = async () => {
    setPhase2Running(true);
    try {
      const res = await runPhase2();
      setPhase2Items(res.phase2Items);
      setDuplicates(res.duplicates);
      setTokenStats(res.tokenStats);
      setPhase2Loaded(true);
      showToast("Faz 2 ve kopya analizi tamamlandı.");
    } catch (err) {
      showToast(`Faz 2 hatası: ${String(err)}`);
    } finally {
      setPhase2Running(false);
    }
  };

  const handleExport = async (format: ExportFormat) => {
    const savePath = await pickExportPath(format);
    if (!savePath) return;
    try {
      await exportReport(format, savePath);
      showToast(`Rapor kaydedildi: ${savePath}`);
    } catch (err) {
      showToast(`Dışa aktarma hatası: ${String(err)}`);
    }
  };

  const handleSaveSettings = async (req: UpdateSettingsRequest) => {
    const updated = await updateSettings(req);
    setSettings(updated);
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-icon">
            <Radar size={18} />
          </span>
          <span>DiskRadar</span>
        </div>

        <div className="topbar-actions">
          <div className="badge-readonly">
            <ShieldCheck size={14} />
            <span>Salt Okunur</span>
          </div>
          <button
            className="btn btn-icon"
            onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
            title={theme === "dark" ? "Aydınlık Tema" : "Karanlık Tema"}
            aria-label="Tema Değiştir"
          >
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <button className="btn" onClick={() => setSettingsOpen(true)}>
            <Settings size={14} />
            <span>Ayarlar</span>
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
            tokenStats={tokenStats}
            phase2Loaded={phase2Loaded}
            phase2Running={phase2Running}
            onRunPhase2={() => void handleRunPhase2()}
            onCopyPath={(p) => {
              void copyPath(p);
              showToast("Yol panoya kopyalandı.");
            }}
            onRevealPath={(p) => void revealInFolder(p)}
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
            onStartScan={() => void handleStartScan()}
          />
        )}
      </main>

      {settingsOpen && settings && (
        <SettingsModal
          settings={settings}
          onSave={handleSaveSettings}
          onTestConnection={testGeminiConnection}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
