import { useState } from "react";
import { ShieldAlert } from "lucide-react";

interface DisclaimerModalProps {
  onAccept: () => void;
}

export function DisclaimerModal({ onAccept }: DisclaimerModalProps) {
  const [checked, setChecked] = useState(false);

  return (
    <div className="modal-backdrop">
      <div
        className="modal-card"
        style={{ maxWidth: "500px" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <span
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              background: "var(--amber-soft)",
              color: "var(--amber)",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <ShieldAlert size={20} />
          </span>
          <div>
            <h2 style={{ fontSize: "17px", fontWeight: 700 }}>
              Kullanım Koşulları ve Sorumluluk Reddi
            </h2>
            <p style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px" }}>
              Devam etmeden önce lütfen okuyup onaylayın
            </p>
          </div>
        </div>

        <div
          style={{
            padding: "14px 16px",
            borderRadius: "var(--radius-md)",
            background: "var(--bg-elevated)",
            border: "1px solid var(--border-subtle)",
            fontSize: "13px",
            color: "var(--text-secondary)",
            lineHeight: 1.6,
            display: "flex",
            flexDirection: "column",
            gap: "10px",
          }}
        >
          <p>
            <strong style={{ color: "var(--text-primary)" }}>1. Öneri Niteliği:</strong>{" "}
            DiskRadar tarafından sunulan risk seviyeleri, kategoriler ve yapay zeka
            (AI) açıklamaları yalnızca bilgilendirme amaçlıdır; hatalı veya eksik
            sınıflandırma içerebilir.
          </p>
          <p>
            <strong style={{ color: "var(--text-primary)" }}>2. Kalıcı Silme:</strong>{" "}
            Uygulama üzerinden yapılan silme işlemleri doğrudan ve kalıcı olarak
            gerçekleşir, geri alınamaz.
          </p>
          <p>
            <strong style={{ color: "var(--text-primary)" }}>3. Kullanıcı Sorumluluğu:</strong>{" "}
            Silinen dosya/klasörler ve oluşabilecek herhangi bir veri kaybından
            DiskRadar geliştiricileri hiçbir şekilde sorumlu tutulamaz. Tüm silme
            kararları, doğrulama ve yedekleme yükümlülüğü{" "}
            <strong style={{ color: "var(--text-primary)" }}>
              tamamen kullanıcıya aittir
            </strong>
            .
          </p>
        </div>

        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            fontSize: "13px",
            cursor: "pointer",
            userSelect: "none",
          }}
        >
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
          />
          <span>
            Okudum, anladım; silinen içeriklerin tüm sorumluluğunu kabul ediyorum.
          </span>
        </label>

        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button
            className="btn btn-primary"
            disabled={!checked}
            onClick={onAccept}
          >
            Kabul Et ve Devam Et
          </button>
        </div>
      </div>
    </div>
  );
}
