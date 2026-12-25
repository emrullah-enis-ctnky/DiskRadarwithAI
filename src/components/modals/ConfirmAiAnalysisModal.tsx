import { Sparkles, X, Zap } from "lucide-react";
import { useI18n } from "../../i18n";
import type { PreparedScanResponse } from "../../types";
import { formatBytes } from "../../utils/format";

interface ConfirmAiAnalysisModalProps {
  prepared: PreparedScanResponse;
  onChooseAi: () => void;
  onChooseLocal: () => void;
  onCancel: () => void;
}

export function ConfirmAiAnalysisModal({
  prepared,
  onChooseAi,
  onChooseLocal,
  onCancel,
}: ConfirmAiAnalysisModalProps) {
  const { t } = useI18n();

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div
        className="modal-card"
        style={{ maxWidth: "410px" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span
              style={{
                width: 36,
                height: 36,
                borderRadius: 12,
                background: "var(--accent-soft)",
                color: "var(--accent)",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Sparkles size={18} />
            </span>
            <div>
              <h2 style={{ fontSize: "16px", fontWeight: 700 }}>
                {t("aiModal.title")}
              </h2>
              <p style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px" }}>
                {t("aiModal.scanned", { size: formatBytes(prepared.totalBytes) })}
              </p>
            </div>
          </div>
          <button className="btn btn-icon" onClick={onCancel} aria-label={t("common.close")}>
            <X size={15} />
          </button>
        </div>

        <p
          style={{
            fontSize: "13px",
            color: "var(--text-secondary)",
            lineHeight: 1.55,
          }}
        >
          {t("aiModal.body")}
        </p>

        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: "8px",
            marginTop: "2px",
          }}
        >
          <button className="btn" onClick={onChooseLocal}>
            <Zap size={14} />
            <span>{t("aiModal.quick")}</span>
          </button>
          <button className="btn btn-primary" onClick={onChooseAi}>
            <Sparkles size={14} />
            <span>{t("aiModal.withAi")}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
