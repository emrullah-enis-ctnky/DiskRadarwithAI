import { useEffect, useState } from "react";
import { Check, KeyRound, Trash2, X } from "lucide-react";
import { LANGUAGE_OPTIONS, useI18n } from "../../i18n";
import type { TranslationKey } from "../../i18n/en";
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
    labelKey: TranslationKey;
    descKey: TranslationKey;
    phase1MinFileMb: number;
    phase1MinDirMb: number;
    phase2MinAgeDays: number;
    duplicateMinMb: number;
  }
> = {
  fast: {
    labelKey: "settings.depth.fast",
    descKey: "settings.depth.fastDesc",
    phase1MinFileMb: 250,
    phase1MinDirMb: 500,
    phase2MinAgeDays: 365,
    duplicateMinMb: 5,
  },
  standard: {
    labelKey: "settings.depth.standard",
    descKey: "settings.depth.standardDesc",
    phase1MinFileMb: 100,
    phase1MinDirMb: 200,
    phase2MinAgeDays: 180,
    duplicateMinMb: 1,
  },
  deep: {
    labelKey: "settings.depth.deep",
    descKey: "settings.depth.deepDesc",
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
  const { lang, setLang, t } = useI18n();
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
        className={`modal-card loading-frame ${verifying ? "is-loading" : ""}`}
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
            <h2 style={{ fontSize: "17px", fontWeight: 700 }}>{t("settings.title")}</h2>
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
                <span>{t("settings.saved")}</span>
              </span>
            )}
          </div>
          <button className="btn btn-icon" onClick={onClose} aria-label={t("common.close")}>
            <X size={15} />
          </button>
        </div>

        {/* Dil Seçimi */}
        <div className="field-group">
          <label className="field-label">{t("settings.language")}</label>
          <div
            className="segmented"
            style={{ width: "100%", display: "grid", gridTemplateColumns: "repeat(3, 1fr)" }}
          >
            {LANGUAGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`tab-btn ${lang === opt.value ? "active" : ""}`}
                onClick={() => setLang(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Gemini API Anahtarı */}
        <div className="field-group">
          <label className="field-label">{t("settings.apiKeyLabel")}</label>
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
                  ? t("settings.apiKeySaved", { preview: settings.apiKeyPreview ?? "" })
                  : t("settings.apiKeyPlaceholder")
              }
            />
            <button
              className="btn btn-primary"
              onClick={() => void handleVerify()}
              disabled={!canVerify || verifying}
            >
              {!verifying && verified ? <Check size={14} /> : null}
              <span>{verifying ? t("settings.verifying") : t("settings.verify")}</span>
            </button>
            {settings.hasApiKey && (
              <button
                className="btn btn-icon btn-danger"
                title={t("settings.clearKey")}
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
              <label className="field-label">{t("settings.model")}</label>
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
              <label className="field-label">{t("settings.thinkingLevel")}</label>
              <div
                className="segmented"
                style={{
                  width: "100%",
                  display: "grid",
                  gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                }}
              >
                {(
                  [
                    { value: "low", key: "settings.thinking.low" },
                    { value: "medium", key: "settings.thinking.medium" },
                    { value: "high", key: "settings.thinking.high" },
                    { value: "off", key: "settings.thinking.off" },
                  ] as { value: string; key: TranslationKey }[]
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`tab-btn ${thinkingLevel === opt.value ? "active" : ""}`}
                    onClick={() => {
                      setThinkingLevel(opt.value);
                      void persist({ thinkingLevel: opt.value });
                    }}
                  >
                    {t(opt.key)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Tarama Derinliği */}
        <div className="field-group">
          <label className="field-label">{t("settings.scanDepth")}</label>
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
                {t(DEPTH_PRESETS[key].labelKey)}
              </button>
            ))}
          </div>
          <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
            {t(DEPTH_PRESETS[depth].descKey)}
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
            {t("settings.historyLimit")}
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
