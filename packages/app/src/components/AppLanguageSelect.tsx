import { useId } from "react";
import { useAppLanguage } from "../contexts/AppLanguageContext";
import { APP_LANGUAGES, isAppLanguage } from "../lib/appLanguage";

export function AppLanguageSelect() {
  const id = useId();
  const { language, setLanguage, messages } = useAppLanguage();

  return (
    <div lang={language} className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium text-foreground">
        {messages.language.label}
      </label>
      <select
        id={id}
        value={language}
        onChange={(event) => {
          const value = event.currentTarget.value;
          if (isAppLanguage(value)) setLanguage(value);
        }}
        className="w-full max-w-xs rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
        aria-describedby={`${id}-note`}
      >
        {Object.entries(APP_LANGUAGES).map(([code, label]) => (
          <option key={code} value={code} lang={code}>{label}</option>
        ))}
      </select>
      <p id={`${id}-note`} className="text-xs text-muted-foreground">{messages.language.notice}</p>
    </div>
  );
}
