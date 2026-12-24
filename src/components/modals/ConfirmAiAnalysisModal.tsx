import { Sparkles, X, Zap } from "lucide-react";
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
                AI ile analiz edilsin mi?
              </h2>
              <p style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px" }}>
                {formatBytes(prepared.totalBytes)} tarandı
              </p>
            </div>
          </div>
          <button className="btn btn-icon" onClick={onCancel} aria-label="Kapat">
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
          AI ile analiz daha doğru sonuç ve açıklama verir ancak biraz daha uzun
          sürer. Hızlı analiz anında biter.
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
            <span>Hızlı Analiz</span>
          </button>
          <button className="btn btn-primary" onClick={onChooseAi}>
            <Sparkles size={14} />
            <span>AI ile Analiz Et</span>
          </button>
        </div>
      </div>
    </div>
  );
}
