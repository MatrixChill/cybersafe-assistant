import { useState, type PropsWithChildren } from "react";
import { loadAppLanguage, saveAppLanguage, type AppLanguage } from "../lib/appLanguage";
import { AppLanguageContext } from "./AppLanguageContext";

export function AppLanguageProvider({ children }: PropsWithChildren) {
  const [language, updateLanguage] = useState(loadAppLanguage);

  function setLanguage(next: AppLanguage) {
    saveAppLanguage(next);
    updateLanguage(next);
  }

  return <AppLanguageContext.Provider value={{ language, setLanguage }}>{children}</AppLanguageContext.Provider>;
}
