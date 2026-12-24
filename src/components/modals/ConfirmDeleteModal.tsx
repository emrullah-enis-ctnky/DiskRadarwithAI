import { useState } from "react";
import { Trash2, X } from "lucide-react";
import type { ScoredItem } from "../../types";
import { formatBytes } from "../../utils/format";
import { ItemIcon } from "../common/ItemIcon";

interface ConfirmDeleteModalProps {
  item: ScoredItem;
  deleting: boolean;
  errorMsg: string | null;
  onConfirm: (permanent: boolean) => void;
  onClose: () => void;
}

function getBaseName(fullPath: string): string {
  const normalized = fullPath.replace(/\\/g, "/").replace(/\/+$/, "");
  const idx = normalized.lastIndexOf("/");
  return idx >= 0 ? normalized.slice(idx + 1) : fullPath;
}

export function ConfirmDeleteModal({
  item,
  deleting,
  errorMsg,
  onConfirm,
  onClose,
}: ConfirmDeleteModalProps) {
  const [permanent, setPermanent] = useState(false);

  return (
    <div
      className="modal-backdrop"
      onClick={() => {
        if (!deleting) onClose();
      }}
    >
      <div
        className={`modal-card loading-frame ${deleting ? "is-loading" : ""}`}
        style={{ maxWidth: "430px" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <h2 style={{ fontSize: "16px", fontWeight: 700 }}>
            Gerçekten silmek istiyor musunuz?
          </h2>
          <button
            className="btn btn-icon"
            onClick={onClose}
            disabled={deleting}
            aria-label="Kapat"
          >
            <X size={15} />
          </button>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            padding: "12px",
            borderRadius: "var(--radius-md)",
            background: "var(--bg-elevated)",
            border: "1px solid var(--border-subtle)",
          }}
        >
          <ItemIcon item={item} size="lg" />
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontWeight: 700,
                fontSize: "14px",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
              title={item.path}
            >
              {getBaseName(item.path)}
            </div>
            <div style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "2px" }}>
              <strong>{formatBytes(item.sizeBytes)}</strong>
              {item.itemType === "folded_dir" &&
                ` · ${item.fileCount.toLocaleString("tr-TR")} dosya`}
            </div>
          </div>
        </div>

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
            checked={permanent}
            disabled={deleting}
            onChange={(e) => setPermanent(e.target.checked)}
          />
          <span>Çöp kutusuna atmadan kalıcı olarak sil</span>
        </label>

        {errorMsg && <div className="alert-error">{errorMsg}</div>}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
          <button className="btn" onClick={onClose} disabled={deleting}>
            Vazgeç
          </button>
          <button
            className="btn btn-danger"
            onClick={() => onConfirm(permanent)}
            disabled={deleting}
          >
            <Trash2 size={14} />
            <span>
              {deleting
                ? "Siliniyor..."
                : permanent
                  ? "Kalıcı Olarak Sil"
                  : "Çöp Kutusuna Taşı"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
