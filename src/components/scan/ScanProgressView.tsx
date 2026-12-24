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
  { key: "scanning", label: "1. Paralel Tarama" },
  { key: "folding", label: "2. Klasör Katlama" },
  { key: "analyzing", label: "3. AI / Token Analizi" },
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
          <Loader2 size={20} color="#22d3ee" className="spin" />
          <div>
            <h2 style={{ fontSize: "17px" }}>Analiz Sürüyor</h2>
            <p className="mono" style={{ color: "var(--text-secondary)", fontSize: "12px" }}>
              {targetPath}
            </p>
          </div>
        </div>
        <button className="btn btn-danger" onClick={onCancel}>
          <OctagonX size={15} />
          <span>Anında İptal Et</span>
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
                padding: "10px 12px",
                borderRadius: "var(--radius-md)",
                border: `1px solid ${active ? "var(--accent-cyan)" : done ? "rgba(34,197,94,0.4)" : "var(--border-subtle)"}`,
                background: active
                  ? "rgba(34,211,238,0.12)"
                  : done
                    ? "rgba(34,197,94,0.08)"
                    : "var(--bg-elevated)",
                fontSize: "12px",
                fontWeight: 600,
                color: active
                  ? "var(--accent-cyan)"
                  : done
                    ? "#4ade80"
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
          <div className="kpi-label">Taranan Dosya</div>
          <div className="kpi-value">
            {(progress?.scannedFiles ?? 0).toLocaleString("tr-TR")}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Taranan Boyut</div>
          <div className="kpi-value">{formatBytes(progress?.totalBytes ?? 0)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Geçen Süre</div>
          <div className="kpi-value">{formatDuration(progress?.elapsedMs ?? 0)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Atlanan Erişim Hatası</div>
          <div className="kpi-value">{progress?.skippedErrors ?? 0}</div>
        </div>
      </div>

      {progress?.currentPath && (
        <div
          className="mono"
          style={{
            padding: "8px 12px",
            background: "var(--bg-elevated)",
            borderRadius: "var(--radius-sm)",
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
