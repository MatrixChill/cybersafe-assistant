export const APP_LANGUAGES = {
  "pt-PT": "Português (Portugal)",
  en: "English",
} as const;

export type AppLanguage = keyof typeof APP_LANGUAGES;
export const DEFAULT_APP_LANGUAGE: AppLanguage = "pt-PT";
export const APP_LANGUAGE_KEY = "cybersafe_app_language";

export function isAppLanguage(value: string | null): value is AppLanguage {
  return value === "pt-PT" || value === "en";
}

export function loadAppLanguage(): AppLanguage {
  try {
    const stored = globalThis.localStorage?.getItem(APP_LANGUAGE_KEY) ?? null;
    return isAppLanguage(stored) ? stored : DEFAULT_APP_LANGUAGE;
  } catch {
    return DEFAULT_APP_LANGUAGE;
  }
}

export function saveAppLanguage(language: AppLanguage): void {
  try {
    globalThis.localStorage?.setItem(APP_LANGUAGE_KEY, language);
  } catch {
    // The preference still applies for the life of this renderer.
  }
}
