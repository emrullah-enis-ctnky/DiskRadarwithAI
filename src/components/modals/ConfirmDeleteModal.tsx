import { ShieldAlert, Trash2, X } from "lucide-react";
import type { ScoredItem } from "../../types";
import { formatBytes } from "../../utils/format";
import { ItemIcon } from "../common/ItemIcon";

interface ConfirmDeleteModalProps {
  item: ScoredItem;
  deleting: boolean;
  needsElevation: boolean;
  errorMsg: string | null;
  onConfirm: (elevated: boolean) => void;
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
  needsElevation,
  errorMsg,
  onConfirm,
  onClose,
}: ConfirmDeleteModalProps) {
  return (
    <div
      className="modal-backdrop"
      onClick={() => {
        if (!deleting) onClose();
      }}
    >
      <div
        className={`modal-card loading-frame ${deleting ? "is-loading" : ""}`}
        style={{ maxWidth: "440px" }}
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
            Kalıcı olarak silmek istiyor musunuz?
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

        <p style={{ fontSize: "12px", color: "var(--text-secondary)", lineHeight: 1.55 }}>
          Bu işlem doğrudan kalıcı silme yapar ve <strong>geri alınamaz</strong>.
          Silinen verilerin sorumluluğu tamamen kullanıcıya aittir.
        </p>

        {errorMsg && <div className="alert-error">{errorMsg}</div>}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
          <button className="btn" onClick={onClose} disabled={deleting}>
            Vazgeç
          </button>
          {needsElevation ? (
            <button
              className="btn btn-danger"
              onClick={() => onConfirm(true)}
              disabled={deleting}
            >
              <ShieldAlert size={14} />
              <span>{deleting ? "Yetki bekleniyor..." : "Yönetici Yetkisiyle Sil"}</span>
            </button>
          ) : (
            <button
              className="btn btn-danger"
              onClick={() => onConfirm(false)}
              disabled={deleting}
            >
              <Trash2 size={14} />
              <span>{deleting ? "Siliniyor..." : "Kalıcı Olarak Sil"}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
