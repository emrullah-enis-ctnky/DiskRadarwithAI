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
      <section className={`home-card loading-frame ${loading ? "is-loading" : ""}`}>
        <div
          style={{
            flexShrink: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
            gap: "8px",
            marginBottom: "20px",
          }}
        >
          <span
            style={{
              width: 48,
              height: 48,
              borderRadius: 15,
              background: "var(--accent-soft)",
              color: "var(--accent)",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Radar size={24} />
          </span>
          <h1 style={{ fontSize: "22px", fontWeight: 700, letterSpacing: "-0.025em" }}>
            Hangi diski analiz edelim?
          </h1>
          <p style={{ color: "var(--text-secondary)", fontSize: "13px", maxWidth: "440px" }}>
            Disk veya klasör seçin; büyük dosyalar, artıklar ve kopyalar tek seferde çıkarılır.
          </p>
        </div>

        <div className="scroll-pane" style={{ paddingBottom: "4px" }}>
          <div
            className="disk-grid"
            style={{
              marginTop: 0,
              justifyContent: "center",
              gridTemplateColumns:
                disks.length === 1
                  ? "minmax(260px, 380px)"
                  : "repeat(auto-fit, minmax(230px, 1fr))",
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
                      minWidth: 0,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        minWidth: 0,
                        flex: 1,
                      }}
                    >
                      <HardDrive size={16} color="var(--text-secondary)" style={{ flexShrink: 0 }} />
                      <strong
                        style={{
                          fontSize: "14px",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                        title={disk.mountPoint}
                      >
                        {disk.mountPoint}
                      </strong>
                    </div>
                    <span
                      className="chip mono"
                      style={{
                        padding: "2px 8px",
                        fontSize: "11px",
                        maxWidth: "90px",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        flexShrink: 0,
                      }}
                      title={disk.fileSystem || disk.kind}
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
                      %{disk.usagePercent.toFixed(0)}
                    </strong>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div
          style={{
            flexShrink: 0,
            marginTop: "18px",
            display: "flex",
            gap: "8px",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <input
            className="input mono"
            style={{ flex: 1, minWidth: "200px" }}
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
            className="btn btn-primary btn-cta"
            onClick={onStartScan}
            disabled={!selectedPath.trim()}
          >
            <Play size={15} />
            <span>Taramayı Başlat</span>
          </button>
        </div>

        {validationError && (
          <div
            className="alert-error"
            style={{
              flexShrink: 0,
              marginTop: "12px",
              display: "flex",
              gap: "8px",
              alignItems: "center",
            }}
          >
            <ShieldAlert size={16} />
            <span>{validationError}</span>
          </div>
        )}
      </section>
    </div>
  );
}
