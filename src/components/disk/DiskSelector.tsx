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
          <h1 style={{ fontSize: "19px", fontWeight: 700, letterSpacing: "-0.02em" }}>
            Disk veya Klasör Seç
          </h1>
          <p style={{ color: "var(--text-secondary)", fontSize: "13px", marginTop: "3px" }}>
            Sistem yolları otomatik korunur.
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
              ? "var(--red)"
              : disk.usagePercent >= 70
                ? "var(--amber)"
                : "var(--accent)";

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
                  <HardDrive size={17} color="var(--text-secondary)" />
                  <strong style={{ fontSize: "14px" }}>{disk.mountPoint}</strong>
                </div>
                <span className="chip mono" style={{ padding: "2px 8px", fontSize: "11px" }}>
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
                  %{disk.usagePercent.toFixed(0)}
                </strong>
              </div>
            </button>
          );
        })}
      </div>

      <div
        style={{
          marginTop: "20px",
          display: "flex",
          gap: "10px",
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        <input
          className="input mono"
          style={{ flex: 1, minWidth: "240px" }}
          value={selectedPath}
          onChange={(e) => onSelectPath(e.target.value)}
          placeholder="Disk veya klasör yolu..."
        />
        <button
          className="btn btn-primary"
          onClick={onStartScan}
          disabled={!selectedPath.trim()}
        >
          <Play size={14} />
          <span>Taramayı Başlat</span>
        </button>
      </div>

      {validationError && (
        <div
          className="alert-error"
          style={{ marginTop: "12px", display: "flex", gap: "8px", alignItems: "center" }}
        >
          <ShieldAlert size={16} />
          <span>{validationError}</span>
        </div>
      )}
    </section>
  );
}
