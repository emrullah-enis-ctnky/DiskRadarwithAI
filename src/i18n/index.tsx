import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { AnalysisSource, RiskLevel } from "../types";
import { de } from "./de";
import { en, type TranslationKey, type Translations } from "./en";
import { tr } from "./tr";

export type Language = "en" | "tr" | "de";

export const LANGUAGE_OPTIONS: { value: Language; label: string; short: string }[] = [
  { value: "en", label: "English", short: "EN" },
  { value: "tr", label: "Türkçe", short: "TR" },
  { value: "de", label: "Deutsch", short: "DE" },
];

const DICTIONARIES: Record<Language, Translations> = { en, tr, de };

const LOCALE_MAP: Record<Language, string> = {
  en: "en-US",
  tr: "tr-TR",
  de: "de-DE",
};

const LANG_STORAGE_KEY = "diskradar-lang";

function getInitialLanguage(): Language {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === "en" || saved === "tr" || saved === "de") return saved;
  } catch {
    // ignore storage errors
  }
  const nav = (navigator.language || "en").toLowerCase();
  if (nav.startsWith("tr")) return "tr";
  if (nav.startsWith("de")) return "de";
  return "en";
}

const CATEGORY_KEY_MAP: Record<string, TranslationKey> = {
  önbellek: "cat.cache",
  cache: "cat.cache",
  arşiv: "cat.archive",
  archive: "cat.archive",
  "kurulum dosyası": "cat.installer",
  installer: "cat.installer",
  medya: "cat.media",
  media: "cat.media",
  "log / geçici": "cat.logTemp",
  "log/geçici": "cat.logTemp",
  "derleme artığı": "cat.build",
  bilinmeyen: "cat.unknown",
  unknown: "cat.unknown",
  diğer: "cat.other",
  other: "cat.other",
  belgeler: "cat.documents",
  documents: "cat.documents",
  yedek: "cat.backup",
  backup: "cat.backup",
  oyun: "cat.game",
  games: "cat.game",
  sistem: "cat.system",
  system: "cat.system",
  veritabanı: "cat.database",
  database: "cat.database",
  klasör: "common.folder",
  dosya: "common.file",
};

interface I18nContextValue {
  lang: Language;
  locale: string;
  setLang: (lang: Language) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  translateRisk: (risk: RiskLevel) => string;
  translateCategory: (category: string) => string;
  formatAge: (days: number) => string;
  formatDuration: (ms: number) => string;
  formatSource: (source: AnalysisSource) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>(getInitialLanguage);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, [lang]);

  const value = useMemo<I18nContextValue>(() => {
    const dict = DICTIONARIES[lang];
    const locale = LOCALE_MAP[lang];

    const t = (
      key: TranslationKey,
      vars?: Record<string, string | number>,
    ): string => {
      let text = dict[key];
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          text = text.replace(new RegExp(`\\{${k}\\}`, "g"), String(v));
        }
      }
      return text;
    };

    const translateRisk = (risk: RiskLevel): string => {
      if (risk === "GÜVENLİ") return dict["risk.safe"];
      if (risk === "İNCELE") return dict["risk.review"];
      return dict["risk.keep"];
    };

    const translateCategory = (category: string): string => {
      const trimmed = category.trim();
      if (!trimmed) return dict["common.other"];
      const key = CATEGORY_KEY_MAP[trimmed.toLowerCase()];
      return key ? dict[key] : trimmed;
    };

    const formatAge = (days: number): string => {
      if (days <= 0) return t("age.today");
      if (days < 30) return t("age.days", { count: days });
      if (days < 365) return t("age.months", { count: Math.floor(days / 30) });
      return t("age.years", { count: (days / 365).toFixed(1) });
    };

    const formatDuration = (ms: number): string => {
      if (ms < 1000) return t("duration.ms", { value: ms });
      const secs = ms / 1000;
      if (secs < 60) return t("duration.sec", { value: secs.toFixed(1) });
      const mins = Math.floor(secs / 60);
      const rem = Math.round(secs % 60);
      return t("duration.minSec", { mins, secs: rem });
    };

    const formatSource = (source: AnalysisSource): string => {
      switch (source) {
        case "gemini_ai":
          return dict["source.gemini"];
        case "local_preclassified":
          return dict["source.localPre"];
        case "cached":
          return dict["source.cached"];
        case "local_fallback":
          return dict["source.localFallback"];
      }
    };

    return {
      lang,
      locale,
      setLang: setLangState,
      t,
      translateRisk,
      translateCategory,
      formatAge,
      formatDuration,
      formatSource,
    };
  }, [lang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used within I18nProvider");
  }
  return ctx;
}
