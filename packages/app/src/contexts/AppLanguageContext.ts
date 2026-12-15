import { createContext, useCallback, useContext } from "react";
import { DEFAULT_APP_LANGUAGE, type AppLanguage } from "../lib/appLanguage";
import { appMessages } from "../lib/appMessages";
import { languageText } from "@cybersafe/shared-types";

export const AppLanguageContext = createContext<{
  language: AppLanguage;
  setLanguage: (language: AppLanguage) => void;
  desktopSaveFailed?: boolean;
}>({
  language: DEFAULT_APP_LANGUAGE,
  setLanguage: () => {},
});

export function useAppLanguage() {
  const { language, setLanguage, desktopSaveFailed } = useContext(AppLanguageContext);
  const text = useCallback((pt: string, en: string) => languageText(language, pt, en), [language]);
  return {
    language,
    setLanguage,
    desktopSaveFailed,
    messages: appMessages[language],
    text,
  };
}
