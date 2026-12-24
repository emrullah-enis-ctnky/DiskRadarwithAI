import { FolderOpen, HardDrive, Play, Radar, RefreshCw, ShieldAlert } from "lucide-react";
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
    <div className="center-stage">
      <section className="home-card">
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
            gap: "10px",
            marginBottom: "24px",
          }}
        >
          <span
            style={{
              width: 52,
              height: 52,
              borderRadius: 16,
              background: "var(--accent-soft)",
              color: "var(--accent)",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Radar size={26} />
          </span>
          <h1 style={{ fontSize: "23px", fontWeight: 700, letterSpacing: "-0.025em" }}>
            Hangi diski analiz edelim?
          </h1>
          <p style={{ color: "var(--text-secondary)", fontSize: "13px", maxWidth: "440px" }}>
            Disk veya klasör seçin; büyük dosyalar, artıklar ve kopyalar tek seferde çıkarılır.
          </p>
        </div>

        <div
          className="disk-grid"
          style={{
            marginTop: 0,
            justifyContent: "center",
            gridTemplateColumns:
              disks.length === 1
                ? "minmax(280px, 380px)"
                : "repeat(auto-fit, minmax(240px, 1fr))",
          }}
        >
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
            marginTop: "22px",
            display: "flex",
            gap: "8px",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <input
            className="input mono"
            style={{ flex: 1, minWidth: "220px" }}
            value={selectedPath}
            onChange={(e) => onSelectPath(e.target.value)}
            placeholder="Disk veya klasör yolu..."
          />
          <button className="btn" onClick={onPickFolder} title="Klasör Seç">
            <FolderOpen size={14} />
            <span>Klasör</span>
          </button>
          <button
            className="btn btn-icon"
            onClick={onRefresh}
            disabled={loading}
            title="Diskleri Yenile"
          >
            <RefreshCw size={14} />
          </button>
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
            style={{ marginTop: "14px", display: "flex", gap: "8px", alignItems: "center" }}
          >
            <ShieldAlert size={16} />
            <span>{validationError}</span>
          </div>
        )}
      </section>
    </div>
  );
}
