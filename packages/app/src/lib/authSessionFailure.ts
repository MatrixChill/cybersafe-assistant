import { languageText, type AppLanguage } from "@cybersafe/shared-types";

/** Only called after the API has authenticated the account. No raw IPC,
 * backend diagnostics or credentials are echoed in the form. */
export function authSessionFailure(error: unknown, remember: boolean, language: AppLanguage = "pt-PT") {
  const keyringUnavailable = remember && String(error).includes("SESSION_KEYRING_UNAVAILABLE");
  return {
    error: keyringUnavailable
      ? languageText(language,
        "A conta foi autenticada, mas não foi possível guardar a sessão no porta-chaves Linux. Ative e desbloqueie o Secret Service ou entre sem guardar a sessão.",
        "Your account was authenticated, but the session could not be saved to the Linux keyring. Enable and unlock Secret Service or sign in without saving the session.",
      )
      : languageText(language, "Não foi possível guardar a sessão com segurança.", "The session could not be saved securely."),
    campo: "geral" as const,
    sessionOnlyRetry: keyringUnavailable,
  };
}
