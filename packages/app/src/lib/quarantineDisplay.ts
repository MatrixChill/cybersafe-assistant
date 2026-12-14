import { languageText, type AppLanguage } from "@cybersafe/shared-types";

/**
 * Rotulo HONESTO da politica efetiva de quarentena (P0-3, 15/10). O valor vem
 * do servico em ProtectionStats.quarantinePolicy — lido do disco no arranque
 * (ausente/invalido = "warn"). Sem o campo, a UI diz "desconhecido"; nunca
 * assume OFF nem ON.
 */

export type QuarantinePolicyTone = "off" | "ask" | "auto" | "unknown";

export function quarantinePolicyLabel(policy: unknown, language: AppLanguage = "pt-PT"): { text: string; tone: QuarantinePolicyTone } {
  const text = (pt: string, en: string) => languageText(language, pt, en);
  switch (policy) {
    case "warn":
      return { text: text("Quarentena automática: OFF — nada é isolado sem a tua decisão.", "Automatic quarantine: off. Isolation requires your decision."), tone: "off" };
    case "ask":
      return { text: text("Quarentena automática: OFF — o serviço pede confirmação caso a caso.", "Automatic quarantine: off. The service asks for confirmation for each case."), tone: "ask" };
    case "automatic-high-confidence":
      return {
        text: text("Quarentena automática: LIGADA apenas para casos críticos com hash conhecido e confiança ≥ 99%, sempre restaurável.", "Automatic quarantine: on for critical cases only, with a known hash and at least 99% confidence. Items can be restored."),
        tone: "auto",
      };
    default:
      return { text: text("Quarentena automática: estado desconhecido (o serviço não o reportou).", "Automatic quarantine: status unknown. The service did not report it."), tone: "unknown" };
  }
}
