import { useEffect, useRef, useState, type PropsWithChildren } from "react";
import { isAppLanguage, loadAppLanguage, saveAppLanguage, type AppLanguage } from "../lib/appLanguage";
import { AppLanguageContext } from "./AppLanguageContext";

export function AppLanguageProvider({ children }: PropsWithChildren) {
  const [language, updateLanguage] = useState(loadAppLanguage);
  const [desktopSaveFailed, setDesktopSaveFailed] = useState(false);
  const requested = useRef(0);

  useEffect(() => {
    let active = true;
    void window.electronAPI?.getAppLanguage?.().then((stored) => {
      if (active && requested.current === 0 && isAppLanguage(stored)) {
        saveAppLanguage(stored);
        updateLanguage(stored);
      }
    }).catch(() => { /* Keep the local preference if desktop storage is unavailable. */ });
    return () => { active = false; };
  }, []);

  function setLanguage(next: AppLanguage) {
    const revision = ++requested.current;
    saveAppLanguage(next);
    updateLanguage(next);
    setDesktopSaveFailed(false);
    void window.electronAPI?.setAppLanguage?.(next).then((saved) => {
      if (revision === requested.current) setDesktopSaveFailed(saved !== next);
    }).catch(() => {
      if (revision === requested.current) setDesktopSaveFailed(true);
    });
  }

  return <AppLanguageContext.Provider value={{ language, setLanguage, desktopSaveFailed }}>{children}</AppLanguageContext.Provider>;
}
