import { Clock, HardDrive, Trash2, X } from "lucide-react";
import { useI18n } from "../../i18n";
import type { ScanHistoryEntry } from "../../types";
import { formatBytes } from "../../utils/format";

interface HistoryModalProps {
  entries: ScanHistoryEntry[];
  maxItems: number;
  onSelect: (entry: ScanHistoryEntry) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onClose: () => void;
}

function formatDateTime(iso: string, locale: string): string {
  try {
    return new Date(iso).toLocaleString(locale, {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function HistoryModal({
  entries,
  maxItems,
  onSelect,
  onDelete,
  onClearAll,
  onClose,
}: HistoryModalProps) {
  const { t, locale } = useI18n();

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: "560px" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Clock size={17} color="var(--accent)" />
            <h2 style={{ fontSize: "17px", fontWeight: 700 }}>
              {t("history.title")}
            </h2>
            <span className="chip" style={{ fontSize: "11px", padding: "2px 8px" }}>
              {entries.length}/{maxItems}
            </span>
          </div>
          <button className="btn btn-icon" onClick={onClose} aria-label={t("common.close")}>
            <X size={15} />
          </button>
        </div>

        {entries.length === 0 ? (
          <div
            style={{
              textAlign: "center",
              padding: "32px 12px",
              color: "var(--text-muted)",
              fontSize: "13px",
            }}
          >
            {t("history.empty")}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {entries.map((entry) => (
              <div
                key={entry.id}
                className="history-item"
                onClick={() => onSelect(entry)}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0 }}>
                  <span
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 11,
                      background: "var(--bg-surface)",
                      border: "1px solid var(--border-subtle)",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "var(--text-secondary)",
                      flexShrink: 0,
                    }}
                  >
                    <HardDrive size={16} />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div
                      className="mono"
                      style={{
                        fontWeight: 600,
                        fontSize: "13px",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {entry.targetPath}
                    </div>
                    <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px" }}>
                      {formatDateTime(entry.scannedAt, locale)} ·{" "}
                      <strong>{formatBytes(entry.totalBytes)}</strong> ·{" "}
                      <span style={{ color: "var(--green)" }}>
                        {t("history.safeAmount", { size: formatBytes(entry.safeBytes) })}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  className="btn btn-sm"
                  title={t("history.deleteEntry")}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(entry.id);
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          {entries.length > 0 ? (
            <button className="btn btn-sm btn-danger" onClick={onClearAll}>
              {t("history.clearAll")}
            </button>
          ) : (
            <span />
          )}
          <button className="btn" onClick={onClose}>
            {t("common.close")}
          </button>
        </div>
      </div>
    </div>
  );
}
