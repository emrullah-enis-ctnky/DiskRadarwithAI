import { useEffect, useState } from "react";
import { Check, KeyRound, Loader2, Trash2, X } from "lucide-react";
import type {
  AppSettingsDto,
  GeminiModelInfo,
  UpdateSettingsRequest,
  VerifyApiKeyResponse,
} from "../../types";
import { CustomSelect } from "../common/CustomSelect";

interface SettingsModalProps {
  settings: AppSettingsDto;
  onSave: (req: UpdateSettingsRequest) => Promise<void>;
  onVerifyKey: (apiKey?: string | null) => Promise<VerifyApiKeyResponse>;
  onClose: () => void;
}

type ScanDepth = "fast" | "standard" | "deep";

const DEPTH_PRESETS: Record<
  ScanDepth,
  {
    label: string;
    desc: string;
    phase1MinFileMb: number;
    phase1MinDirMb: number;
    phase2MinAgeDays: number;
    duplicateMinMb: number;
  }
> = {
  fast: {
    label: "Hızlı",
    desc: "250 MB+ büyük dosyalar, 1 yıl+ eski artıklar, 5 MB+ kopyalar",
    phase1MinFileMb: 250,
    phase1MinDirMb: 500,
    phase2MinAgeDays: 365,
    duplicateMinMb: 5,
  },
  standard: {
    label: "Standart",
    desc: "100 MB+ büyük dosyalar, 6 ay+ eski artıklar, 1 MB+ kopyalar",
    phase1MinFileMb: 100,
    phase1MinDirMb: 200,
    phase2MinAgeDays: 180,
    duplicateMinMb: 1,
  },
  deep: {
    label: "Derin",
    desc: "25 MB+ büyük dosyalar, 3 ay+ eski artıklar, 1 MB+ kopyalar",
    phase1MinFileMb: 25,
    phase1MinDirMb: 50,
    phase2MinAgeDays: 90,
    duplicateMinMb: 1,
  },
};

function detectDepth(s: AppSettingsDto): ScanDepth {
  if (s.phase1MinFileMb >= 200) return "fast";
  if (s.phase1MinFileMb <= 50) return "deep";
  return "standard";
}

export function SettingsModal({
  settings,
  onSave,
  onVerifyKey,
  onClose,
}: SettingsModalProps) {
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [verified, setVerified] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [models, setModels] = useState<GeminiModelInfo[]>([]);

  const [model, setModel] = useState(settings.model);
  const [thinkingLevel, setThinkingLevel] = useState(settings.thinkingLevel);
  const [depth, setDepth] = useState<ScanDepth>(() => detectDepth(settings));
  const [historyMaxItems, setHistoryMaxItems] = useState(
    settings.historyMaxItems ?? 10,
  );

  const [savedBadge, setSavedBadge] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const persist = async (overrides?: {
    apiKey?: string | null;
    clearApiKey?: boolean;
    model?: string;
    thinkingLevel?: string;
    depth?: ScanDepth;
    historyMaxItems?: number;
  }) => {
    const nextDepth = overrides?.depth ?? depth;
    const preset = DEPTH_PRESETS[nextDepth];
    const nextModel = overrides?.model ?? model;
    const nextThinking = overrides?.thinkingLevel ?? thinkingLevel;
    const nextHistory = Math.max(
      1,
      Math.min(50, Number(overrides?.historyMaxItems ?? historyMaxItems) || 10),
    );

    setErrorMsg(null);
    try {
      await onSave({
        apiKey: overrides?.apiKey ?? null,
        clearApiKey: overrides?.clearApiKey ?? false,
        model: nextModel,
        thinkingLevel: nextThinking,
        tokenSaverLocalPreclassify: true,
        phase1MinFileMb: preset.phase1MinFileMb,
        phase1MinDirMb: preset.phase1MinDirMb,
        phase2MinAgeDays: preset.phase2MinAgeDays,
        duplicateMinMb: preset.duplicateMinMb,
        batchSize: settings.batchSize,
        historyMaxItems: nextHistory,
      });
      setSavedBadge(true);
      setTimeout(() => setSavedBadge(false), 1500);
    } catch (err) {
      setErrorMsg(String(err));
    }
  };

  // Kayıtlı API anahtarı varsa modelleri otomatik çekip bölümü akıcı aç
  useEffect(() => {
    if (!settings.hasApiKey) return;
    let active = true;
    setVerifying(true);
    void onVerifyKey(null)
      .then((res) => {
        if (!active) return;
        setModels(res.models);
        setVerified(true);
        if (!res.models.some((m) => m.id === model) && res.models.length > 0) {
          setModel(res.models[0].id);
        }
      })
      .catch(() => {
        if (active) setVerified(false);
      })
      .finally(() => {
        if (active) setVerifying(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleVerify = async () => {
    setErrorMsg(null);
    setVerifying(true);
    const trimmedKey = apiKeyInput.trim();
    try {
      const res = await onVerifyKey(trimmedKey || null);
      setModels(res.models);
      setVerified(true);

      let nextModel = model;
      if (!res.models.some((m) => m.id === model) && res.models.length > 0) {
        nextModel = res.models[0].id;
        setModel(nextModel);
      }

      // Doğrulama başarılıysa yeni anahtarı ve modeli anında şifreleyip kaydet
      if (trimmedKey) {
        await persist({ apiKey: trimmedKey, model: nextModel });
        setApiKeyInput("");
      }
    } catch (err) {
      setVerified(false);
      setModels([]);
      setErrorMsg(String(err));
    } finally {
      setVerifying(false);
    }
  };

  const handleClearKey = async () => {
    setApiKeyInput("");
    setVerified(false);
    setModels([]);
    await persist({ clearApiKey: true });
  };

  const canVerify = Boolean(apiKeyInput.trim() || settings.hasApiKey);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: "470px" }}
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
            <KeyRound size={17} color="var(--accent)" />
            <h2 style={{ fontSize: "17px", fontWeight: 700 }}>Ayarlar</h2>
            {savedBadge && (
              <span
                className="chip"
                style={{
                  fontSize: "11px",
                  padding: "2px 8px",
                  color: "var(--green)",
                  borderColor: "var(--green-border)",
                  background: "var(--green-soft)",
                }}
              >
                <Check size={11} />
                <span>Kaydedildi</span>
              </span>
            )}
          </div>
          <button className="btn btn-icon" onClick={onClose} aria-label="Kapat">
            <X size={15} />
          </button>
        </div>

        {/* Gemini API Anahtarı */}
        <div className="field-group">
          <label className="field-label">Gemini API Anahtarı</label>
          <div style={{ display: "flex", gap: "8px" }}>
            <input
              type="password"
              className="input mono"
              style={{ flex: 1 }}
              value={apiKeyInput}
              onChange={(e) => {
                setApiKeyInput(e.target.value);
                if (verified && e.target.value.trim().length > 0) {
                  setVerified(false);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && canVerify && !verifying) {
                  void handleVerify();
                }
              }}
              placeholder={
                settings.hasApiKey
                  ? `Kayıtlı (${settings.apiKeyPreview})`
                  : "API anahtarınızı yapıştırın"
              }
            />
            <button
              className="btn btn-primary"
              onClick={() => void handleVerify()}
              disabled={!canVerify || verifying}
            >
              {verifying ? (
                <Loader2 size={14} className="spin" />
              ) : verified ? (
                <Check size={14} />
              ) : null}
              <span>{verifying ? "Kontrol..." : "Doğrula"}</span>
            </button>
            {settings.hasApiKey && (
              <button
                className="btn btn-icon btn-danger"
                title="Anahtarı Sil"
                onClick={() => void handleClearKey()}
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Model ve Thinking — yalnızca API anahtarı doğrulandığında animasyonla açılır */}
        <div className={`collapsible ${verified ? "open" : ""}`}>
          <div className="collapsible-inner">
            <div className="field-group">
              <label className="field-label">Model</label>
              <CustomSelect
                fullWidth
                searchable
                value={model}
                options={models.map((m) => ({
                  value: m.id,
                  label: m.displayName,
                  hint: m.id,
                }))}
                onChange={(next) => {
                  setModel(next);
                  void persist({ model: next });
                }}
              />
            </div>

            <div className="field-group">
              <label className="field-label">Düşünme Seviyesi</label>
              <div
                className="segmented"
                style={{
                  width: "100%",
                  display: "grid",
                  gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                }}
              >
                {[
                  { value: "low", label: "Düşük" },
                  { value: "medium", label: "Orta" },
                  { value: "high", label: "Yüksek" },
                  { value: "off", label: "Kapalı" },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`tab-btn ${thinkingLevel === opt.value ? "active" : ""}`}
                    onClick={() => {
                      setThinkingLevel(opt.value);
                      void persist({ thinkingLevel: opt.value });
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Tarama Derinliği */}
        <div className="field-group">
          <label className="field-label">Tarama Derinliği</label>
          <div
            className="segmented"
            style={{ width: "100%", display: "grid", gridTemplateColumns: "repeat(3, 1fr)" }}
          >
            {(["fast", "standard", "deep"] as ScanDepth[]).map((key) => (
              <button
                key={key}
                type="button"
                className={`tab-btn ${depth === key ? "active" : ""}`}
                onClick={() => {
                  setDepth(key);
                  void persist({ depth: key });
                }}
              >
                {DEPTH_PRESETS[key].label}
              </button>
            ))}
          </div>
          <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
            {DEPTH_PRESETS[depth].desc}
          </span>
        </div>

        {/* Geçmiş Tarama Sayısı */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <label className="field-label" style={{ margin: 0 }}>
            Saklanan Geçmiş Tarama Sayısı
          </label>
          <input
            type="number"
            className="input"
            style={{ width: "84px", textAlign: "center" }}
            min={1}
            max={50}
            value={historyMaxItems}
            onChange={(e) => {
              const val = Math.max(1, Math.min(50, Number(e.target.value) || 1));
              setHistoryMaxItems(val);
              void persist({ historyMaxItems: val });
            }}
          />
        </div>

        {errorMsg && <div className="alert-error">{errorMsg}</div>}
      </div>
    </div>
  );
}
