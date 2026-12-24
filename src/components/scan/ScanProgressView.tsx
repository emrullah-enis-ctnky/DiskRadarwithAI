import { Loader2, OctagonX } from "lucide-react";
import type { ScanProgress, ScanStage } from "../../types";
import { formatBytes, formatDuration } from "../../utils/format";

interface ScanProgressViewProps {
  progress: ScanProgress | null;
  targetPath: string;
  batchInfo: { current: number; total: number } | null;
  onCancel: () => void;
}

const STAGES: { key: ScanStage; label: string }[] = [
  { key: "scanning", label: "1. Tarama" },
  { key: "folding", label: "2. Katlama" },
  { key: "analyzing", label: "3. Analiz" },
  { key: "completed", label: "4. Hazır" },
];

export function ScanProgressView({
  progress,
  targetPath,
  batchInfo,
  onCancel,
}: ScanProgressViewProps) {
  const currentStage = progress?.stage ?? "scanning";
  const stageIdx = Math.max(
    0,
    STAGES.findIndex((s) => s.key === currentStage),
  );

  return (
    <section className="card" style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <Loader2 size={20} color="var(--accent)" className="spin" />
          <div>
            <h2 style={{ fontSize: "17px", fontWeight: 700 }}>Taranıyor</h2>
            <p className="mono" style={{ color: "var(--text-secondary)", fontSize: "12px" }}>
              {targetPath}
            </p>
          </div>
        </div>
        <button className="btn btn-danger" onClick={onCancel}>
          <OctagonX size={15} />
          <span>İptal</span>
        </button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "10px" }}>
        {STAGES.map((stage, idx) => {
          const active = idx === stageIdx;
          const done = idx < stageIdx;
          return (
            <div
              key={stage.key}
              style={{
                padding: "10px 14px",
                borderRadius: "var(--radius-md)",
                border: `1px solid ${active ? "var(--accent)" : done ? "var(--green-border)" : "var(--border-subtle)"}`,
                background: active
                  ? "var(--accent-soft)"
                  : done
                    ? "var(--green-soft)"
                    : "var(--bg-elevated)",
                fontSize: "12px",
                fontWeight: 600,
                color: active
                  ? "var(--accent)"
                  : done
                    ? "var(--green)"
                    : "var(--text-secondary)",
              }}
            >
              {stage.label}
              {active && stage.key === "analyzing" && batchInfo && (
                <span style={{ display: "block", fontSize: "11px", marginTop: "2px" }}>
                  Paket {batchInfo.current}/{batchInfo.total}
                </span>
              )}
            </div>
          );
        })}
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Dosya</div>
          <div className="kpi-value">
            {(progress?.scannedFiles ?? 0).toLocaleString("tr-TR")}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Boyut</div>
          <div className="kpi-value">{formatBytes(progress?.totalBytes ?? 0)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Süre</div>
          <div className="kpi-value">{formatDuration(progress?.elapsedMs ?? 0)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Atlanan</div>
          <div className="kpi-value">{progress?.skippedErrors ?? 0}</div>
        </div>
      </div>

      {progress?.currentPath && (
        <div
          className="mono"
          style={{
            padding: "9px 13px",
            background: "var(--bg-elevated)",
            borderRadius: "var(--radius-md)",
            color: "var(--text-muted)",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {progress.currentPath}
        </div>
      )}
    </section>
  );
}
