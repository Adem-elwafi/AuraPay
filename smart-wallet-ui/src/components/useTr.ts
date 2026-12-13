import { useCallback } from "react";
import { useLanguage } from "../context/LanguageContext";
import type { Language } from "../lib/i18n";

export type Fallback = Record<Language, string>;

/** `t()` for keys that may not be in i18n.ts yet: uses the translation when it exists, else the fallback. */
export function useTr() {
  const { t, language } = useLanguage();

  return useCallback(
    (key: string, fallback: Fallback): string => {
      const value = (t as (k: string) => string)(key);
      return value === key ? fallback[language] : value;
    },
    [t, language]
  );
}
