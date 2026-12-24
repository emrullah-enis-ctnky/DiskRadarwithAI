import { useState } from "react";
import { KeyRound, ShieldCheck, Wifi, X } from "lucide-react";
import type { AppSettingsDto, UpdateSettingsRequest } from "../../types";

interface SettingsModalProps {
  settings: AppSettingsDto;
  onSave: (req: UpdateSettingsRequest) => Promise<void>;
  onTestConnection: () => Promise<string>;
  onClose: () => void;
}

const MODEL_PRESETS = [
  "gemini-helium",
  "gemini-3.5-flash-lite",
  "gemini-4-neon",
];

export function SettingsModal({
  settings,
  onSave,
  onTestConnection,
  onClose,
}: SettingsModalProps) {
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [model, setModel] = useState(settings.model);
  const [thinkingLevel, setThinkingLevel] = useState(settings.thinkingLevel);
  const [tokenSaver, setTokenSaver] = useState(
    settings.tokenSaverLocalPreclassify,
  );
  const [phase1FileMb, setPhase1FileMb] = useState(settings.phase1MinFileMb);
  const [phase1DirMb, setPhase1DirMb] = useState(settings.phase1MinDirMb);
  const [phase2AgeDays, setPhase2AgeDays] = useState(settings.phase2MinAgeDays);
  const [dupMinMb, setDupMinMb] = useState(settings.duplicateMinMb);
  const [historyMaxItems, setHistoryMaxItems] = useState(
    settings.historyMaxItems ?? 10,
  );

  const [saving, setSaving] = useState(false);
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSave = async (clearKey = false) => {
    setSaving(true);
    setErrorMsg(null);
    setTestMsg(null);
    try {
      await onSave({
        apiKey: clearKey ? null : apiKeyInput.trim() || null,
        clearApiKey: clearKey,
        model,
        thinkingLevel,
        tokenSaverLocalPreclassify: tokenSaver,
        phase1MinFileMb: Number(phase1FileMb),
        phase1MinDirMb: Number(phase1DirMb),
        phase2MinAgeDays: Number(phase2AgeDays),
        duplicateMinMb: Number(dupMinMb),
        batchSize: settings.batchSize,
        historyMaxItems: Math.max(1, Math.min(50, Number(historyMaxItems) || 10)),
      });
      setApiKeyInput("");
      setTestMsg("Ayarlar şifreli .env dosyasına kaydedildi.");
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setErrorMsg(null);
    setTestMsg(null);
    try {
      const msg = await onTestConnection();
      setTestMsg(msg);
    } catch (err) {
      setErrorMsg(String(err));
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <KeyRound size={17} color="var(--accent)" />
            <h2 style={{ fontSize: "17px", fontWeight: 700 }}>Ayarlar</h2>
          </div>
          <button className="btn btn-icon" onClick={onClose} aria-label="Kapat">
            <X size={15} />
          </button>
        </div>

        <div className="field-group">
          <label className="field-label">
            Gemini API Anahtarı (AES-256-GCM şifreli .env)
          </label>
          <input
            type="password"
            className="input mono"
            value={apiKeyInput}
            onChange={(e) => setApiKeyInput(e.target.value)}
            placeholder={
              settings.hasApiKey
                ? `Kayıtlı: ${settings.apiKeyPreview}`
                : "API anahtarı (isteğe bağlı)"
            }
          />
          <div style={{ display: "flex", gap: "8px", marginTop: "4px" }}>
            <button className="btn btn-sm" onClick={handleTest} disabled={!settings.hasApiKey}>
              <Wifi size={12} />
              <span>Test Et</span>
            </button>
            {settings.hasApiKey && (
              <button
                className="btn btn-sm btn-danger"
                onClick={() => void handleSave(true)}
                disabled={saving}
              >
                Anahtarı Sil
              </button>
            )}
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
          <div className="field-group">
            <label className="field-label">Model</label>
            <input
              list="gemini-models"
              className="input mono"
              value={model}
              onChange={(e) => setModel(e.target.value)}
            />
            <datalist id="gemini-models">
              {MODEL_PRESETS.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </div>

          <div className="field-group">
            <label className="field-label">Thinking Seviyesi</label>
            <select
              className="select"
              value={thinkingLevel}
              onChange={(e) => setThinkingLevel(e.target.value)}
            >
              <option value="low">low</option>
              <option value="medium">medium (varsayılan)</option>
              <option value="high">high</option>
              <option value="off">off</option>
            </select>
          </div>
        </div>

        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            padding: "11px 13px",
            borderRadius: "var(--radius-md)",
            background: "var(--bg-elevated)",
            border: "1px solid var(--border-subtle)",
            fontSize: "13px",
            cursor: "pointer",
          }}
        >
          <input
            type="checkbox"
            checked={tokenSaver}
            onChange={(e) => setTokenSaver(e.target.checked)}
          />
          <span>
            Bilinen önbellekleri <strong>0 token</strong> ile yerel puanla
          </span>
        </label>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: "12px" }}>
          <div className="field-group">
            <label className="field-label">Min. Dosya (MB)</label>
            <input
              type="number"
              className="input"
              min={1}
              value={phase1FileMb}
              onChange={(e) => setPhase1FileMb(Number(e.target.value))}
            />
          </div>
          <div className="field-group">
            <label className="field-label">Min. Klasör (MB)</label>
            <input
              type="number"
              className="input"
              min={1}
              value={phase1DirMb}
              onChange={(e) => setPhase1DirMb(Number(e.target.value))}
            />
          </div>
          <div className="field-group">
            <label className="field-label">Faz 2 Yaş Eşiği (Gün)</label>
            <input
              type="number"
              className="input"
              min={1}
              value={phase2AgeDays}
              onChange={(e) => setPhase2AgeDays(Number(e.target.value))}
            />
          </div>
          <div className="field-group">
            <label className="field-label">Geçmiş Tarama Sayısı (1–50)</label>
            <input
              type="number"
              className="input"
              min={1}
              max={50}
              value={historyMaxItems}
              onChange={(e) => setHistoryMaxItems(Number(e.target.value))}
            />
          </div>
          <div className="field-group">
            <label className="field-label">Kopya Min. Boyut (MB)</label>
            <input
              type="number"
              className="input"
              min={1}
              value={dupMinMb}
              onChange={(e) => setDupMinMb(Number(e.target.value))}
            />
          </div>
        </div>

        <div
          style={{
            padding: "10px 12px",
            borderRadius: "var(--radius-md)",
            background: "var(--bg-elevated)",
            border: "1px solid var(--border-subtle)",
            display: "flex",
            alignItems: "center",
            gap: "8px",
            fontSize: "12px",
            color: "var(--text-secondary)",
          }}
        >
          <ShieldCheck size={15} color="var(--green)" style={{ flexShrink: 0 }} />
          <span>Dosya içeriği gönderilmez; yollar otomatik maskelenir.</span>
        </div>

        {errorMsg && <div className="alert-error">{errorMsg}</div>}
        {testMsg && <div className="alert-success">{testMsg}</div>}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
          <button className="btn" onClick={onClose}>
            Kapat
          </button>
          <button
            className="btn btn-primary"
            onClick={() => void handleSave(false)}
            disabled={saving}
          >
            {saving ? "Kaydediliyor..." : "Kaydet"}
          </button>
        </div>
      </div>
    </div>
  );
}
