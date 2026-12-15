export type AppLanguage = "pt-PT" | "en";
export const DEFAULT_APP_LANGUAGE: AppLanguage = "pt-PT";

export function isAppLanguage(value: unknown): value is AppLanguage {
  return value === "pt-PT" || value === "en";
}

export function languageText(language: AppLanguage, pt: string, en: string): string {
  return language === "en" ? en : pt;
}
