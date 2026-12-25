import { useState } from "react";
import { ShieldAlert } from "lucide-react";
import { useI18n } from "../../i18n";

interface DisclaimerModalProps {
  onAccept: () => void;
}

export function DisclaimerModal({ onAccept }: DisclaimerModalProps) {
  const { t } = useI18n();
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
              {t("disclaimer.title")}
            </h2>
            <p style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px" }}>
              {t("disclaimer.subtitle")}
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
            <strong style={{ color: "var(--text-primary)" }}>{t("disclaimer.p1Title")}</strong>{" "}
            {t("disclaimer.p1Body")}
          </p>
          <p>
            <strong style={{ color: "var(--text-primary)" }}>{t("disclaimer.p2Title")}</strong>{" "}
            {t("disclaimer.p2Body")}
          </p>
          <p>
            <strong style={{ color: "var(--text-primary)" }}>{t("disclaimer.p3Title")}</strong>{" "}
            {t("disclaimer.p3BodyPrefix")}
            <strong style={{ color: "var(--text-primary)" }}>
              {t("disclaimer.p3BodyBold")}
            </strong>
            {t("disclaimer.p3BodySuffix")}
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
          <span>{t("disclaimer.checkbox")}</span>
        </label>

        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button
            className="btn btn-primary"
            disabled={!checked}
            onClick={onAccept}
          >
            {t("disclaimer.accept")}
          </button>
        </div>
      </div>
    </div>
  );
}
