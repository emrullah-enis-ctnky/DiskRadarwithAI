import { Sparkles, X, Zap } from "lucide-react";
import type { PreparedScanResponse } from "../../types";
import { formatBytes } from "../../utils/format";

interface ConfirmAiAnalysisModalProps {
  prepared: PreparedScanResponse;
  modelName: string;
  onChooseAi: () => void;
  onChooseLocal: () => void;
  onCancel: () => void;
}

export function ConfirmAiAnalysisModal({
  prepared,
  modelName,
  onChooseAi,
  onChooseLocal,
  onCancel,
}: ConfirmAiAnalysisModalProps) {
  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div
        className="modal-card"
        style={{ maxWidth: "480px" }}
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
                AI ile Analiz Edilsin mi?
              </h2>
              <p style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px" }}>
                {formatBytes(prepared.totalBytes)} tarandı · {prepared.totalCandidates} öğe hazır
              </p>
            </div>
          </div>
          <button className="btn btn-icon" onClick={onCancel} aria-label="İptal">
            <X size={15} />
          </button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "13px" }}>
          <div
            style={{
              padding: "12px 14px",
              borderRadius: "var(--radius-md)",
              background: "var(--bg-elevated)",
              border: "1px solid var(--border-subtle)",
              lineHeight: 1.55,
            }}
          >
            <strong style={{ display: "block", marginBottom: "2px" }}>
              AI ile Analiz ({modelName})
            </strong>
            <span style={{ color: "var(--text-secondary)" }}>
              Dosyaları daha doğru sınıflandırır, güvenilir sıralama ve açıklayıcı
              yorumlar üretir; ancak API hız limitleri nedeniyle daha uzun sürebilir.
            </span>
          </div>

          <div
            style={{
              padding: "12px 14px",
              borderRadius: "var(--radius-md)",
              background: "var(--bg-elevated)",
              border: "1px solid var(--border-subtle)",
              lineHeight: 1.55,
            }}
          >
            <strong style={{ display: "block", marginBottom: "2px" }}>
              Hızlı Yerel Analiz
            </strong>
            <span style={{ color: "var(--text-secondary)" }}>
              Saniyeler içinde biter; fakat yalnızca temel kurallar kullanıldığı için
              sıralama ve açıklamalar AI kadar isabetli olmayabilir.
            </span>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: "8px",
            marginTop: "4px",
          }}
        >
          <button className="btn" onClick={onChooseLocal}>
            <Zap size={14} />
            <span>Hızlı Yerel Analiz</span>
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
