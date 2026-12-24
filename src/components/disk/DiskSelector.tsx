import { FolderOpen, HardDrive, Play, RefreshCw, ShieldAlert } from "lucide-react";
import type { DiskInfo } from "../../types";
import { formatBytes } from "../../utils/format";

interface DiskSelectorProps {
  disks: DiskInfo[];
  selectedPath: string;
  validationError: string | null;
  loading: boolean;
  onSelectPath: (path: string) => void;
  onPickFolder: () => void;
  onRefresh: () => void;
  onStartScan: () => void;
}

export function DiskSelector({
  disks,
  selectedPath,
  validationError,
  loading,
  onSelectPath,
  onPickFolder,
  onRefresh,
  onStartScan,
}: DiskSelectorProps) {
  return (
    <section className="card">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "12px",
        }}
      >
        <div>
          <h1 style={{ fontSize: "20px", fontWeight: 700 }}>
            1. Hedef Disk veya Klasör Seç
          </h1>
          <p style={{ color: "var(--text-secondary)", fontSize: "13px", marginTop: "4px" }}>
            Sanal dosya sistemleri ve kritik sistem yolları Hard-Block kalkanıyla otomatik hariç tutulur.
          </p>
        </div>
        <div style={{ display: "flex", gap: "8px" }}>
          <button className="btn" onClick={onRefresh} disabled={loading}>
            <RefreshCw size={14} />
            <span>Yenile</span>
          </button>
          <button className="btn" onClick={onPickFolder}>
            <FolderOpen size={14} />
            <span>Klasör Seç</span>
          </button>
        </div>
      </div>

      <div className="disk-grid">
        {disks.map((disk) => {
          const isSelected = selectedPath === disk.mountPoint;
          const barColor =
            disk.usagePercent >= 85
              ? "var(--accent-red)"
              : disk.usagePercent >= 70
                ? "var(--accent-amber)"
                : "var(--accent-cyan)";

          return (
            <button
              key={disk.mountPoint}
              className={`disk-card ${isSelected ? "selected" : ""}`}
              onClick={() => onSelectPath(disk.mountPoint)}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "8px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <HardDrive size={18} color="#22d3ee" />
                  <strong style={{ fontSize: "14px" }}>{disk.mountPoint}</strong>
                </div>
                <span
                  className="mono"
                  style={{
                    fontSize: "11px",
                    padding: "2px 7px",
                    borderRadius: "999px",
                    background: "rgba(148, 163, 184, 0.14)",
                    color: "var(--text-secondary)",
                  }}
                >
                  {disk.fileSystem || disk.kind}
                </span>
              </div>

              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{
                    width: `${Math.min(100, disk.usagePercent)}%`,
                    background: barColor,
                  }}
                />
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: "12px",
                  color: "var(--text-secondary)",
                }}
              >
                <span>
                  {formatBytes(disk.usedBytes)} / {formatBytes(disk.totalBytes)}
                </span>
                <strong style={{ color: barColor }}>
                  %{disk.usagePercent.toFixed(1)} dolu
                </strong>
              </div>
              <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "4px" }}>
                Boş alan: {formatBytes(disk.availableBytes)}
              </div>
            </button>
          );
        })}
      </div>

      <div
        style={{
          marginTop: "18px",
          display: "flex",
          gap: "10px",
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        <input
          className="input mono"
          style={{ flex: 1, minWidth: "260px" }}
          value={selectedPath}
          onChange={(e) => onSelectPath(e.target.value)}
          placeholder="Hedef disk veya klasör yolu (örn. /home/kullanici veya C:\Users\...)"
        />
        <button
          className="btn btn-primary"
          onClick={onStartScan}
          disabled={!selectedPath.trim()}
        >
          <Play size={15} />
          <span>Faz 1 Taramayı Başlat</span>
        </button>
      </div>

      {validationError && (
        <div className="alert-error" style={{ marginTop: "12px", display: "flex", gap: "8px", alignItems: "center" }}>
          <ShieldAlert size={16} />
          <span>{validationError}</span>
        </div>
      )}
    </section>
  );
}
