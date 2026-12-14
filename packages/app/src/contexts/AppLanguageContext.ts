import { createContext, useContext } from "react";
import { DEFAULT_APP_LANGUAGE, type AppLanguage } from "../lib/appLanguage";
import { appMessages } from "../lib/appMessages";

export const AppLanguageContext = createContext<{
  language: AppLanguage;
  setLanguage: (language: AppLanguage) => void;
}>({
  language: DEFAULT_APP_LANGUAGE,
  setLanguage: () => {},
});

export function useAppLanguage() {
  const { language, setLanguage } = useContext(AppLanguageContext);
  return { language, setLanguage, messages: appMessages[language] };
}
