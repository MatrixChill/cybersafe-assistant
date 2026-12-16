import { languageText, type AppLanguage } from "@cybersafe/shared-types";

/**
 * TP-AUTO-02 · rótulo HONESTO do estado da MATRIX (configuração observada).
 *
 * `/api/ai/status` (packages/api/src/index.ts:841) devolve
 * `{ enabled, provider, model, streaming, consentDescriptor }`, mas `enabled`
 * vem de `checkAiAvailability()` — uma sonda ao fornecedor que esta vista NÃO
 * faz. `mode === "online"` em `AIAssistant` significa apenas «o fornecedor
 * respondeu uma vez nesta sessão», nunca «fornecedor verificado».
 */

export type MatrixConfigMode = "online" | "local" | "a-verificar";

/**
 * Configuração observada ≠ verificação do fornecedor. Sem sonda própria, esta
 * app não afirma "verificado"; o máximo que pode dizer é quem respondeu.
 */
export function matrixConfigLabelHonesto(mode: MatrixConfigMode, language: AppLanguage = "pt-PT"): string {
  if (mode === "online") return languageText(language, "Fornecedor respondeu nesta sessão", "Provider replied in this session");
  if (mode === "local") return languageText(language, "Modo local", "Local mode");
  return languageText(language, "A verificar o fornecedor", "Checking the provider");
}

/** Constante explícita: nenhuma sonda de fornecedor é feita nesta vista. */
export const MATRIX_FORNECEDOR_VERIFICADO = false;

export const VERSAO_MATRIX_STATUS = "matrix-status-honesto-v1";

