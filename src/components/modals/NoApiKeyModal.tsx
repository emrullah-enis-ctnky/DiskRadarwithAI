import { useState } from "react";
import { Settings, Sparkles, X } from "lucide-react";

interface NoApiKeyModalProps {
  onOpenSettings: () => void;
  onContinueWithoutAi: (dontShowAgain: boolean) => void;
  onClose: () => void;
}

export function NoApiKeyModal({
  onOpenSettings,
  onContinueWithoutAi,
  onClose,
}: NoApiKeyModalProps) {
  const [dontShowAgain, setDontShowAgain] = useState(false);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: "460px" }}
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
            <h2 style={{ fontSize: "16px", fontWeight: 700 }}>
              AI Olmadan Tarama Yapılacak
            </h2>
          </div>
          <button className="btn btn-icon" onClick={onClose} aria-label="Kapat">
            <X size={15} />
          </button>
        </div>

        <p
          style={{
            fontSize: "13px",
            color: "var(--text-secondary)",
            lineHeight: 1.6,
          }}
        >
          Henüz bir <strong>Gemini API anahtarı</strong> eklemediniz. Daha doğru
          sınıflandırma ve her dosya için akıllı açıklamalar görmek için{" "}
          <strong>AI ile tarama</strong> yapmanızı öneririz. Dilerseniz
          şimdilik standart yerel tarama ile devam edebilirsiniz.
        </p>

        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: "9px",
            fontSize: "13px",
            color: "var(--text-secondary)",
            cursor: "pointer",
            userSelect: "none",
          }}
        >
          <input
            type="checkbox"
            checked={dontShowAgain}
            onChange={(e) => setDontShowAgain(e.target.checked)}
          />
          <span>Bir daha gösterme</span>
        </label>

        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: "8px",
            marginTop: "4px",
          }}
        >
          <button
            className="btn"
            onClick={() => onContinueWithoutAi(dontShowAgain)}
          >
            AI Olmadan Tara
          </button>
          <button className="btn btn-primary" onClick={onOpenSettings}>
            <Settings size={14} />
            <span>Ayarları Aç</span>
          </button>
        </div>
      </div>
    </div>
  );
}
