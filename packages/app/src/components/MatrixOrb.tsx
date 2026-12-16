import { languageText, type AppLanguage } from "@cybersafe/shared-types";
import type { ConversationMessage, MatrixChatMode } from "@/lib/matrixConversation";
import "./MatrixOrb.css";

type MatrixOrbState = "idle" | "received" | "local" | "provider" | "responding" | "offline" | "no-key" | "error";
type RequestPhase = "idle" | "thinking" | "streaming" | "cancelling" | "error" | "rate_limited";

export function matrixOrbState(
  phase: RequestPhase,
  stage: "received" | "local" | "provider",
  mode: MatrixChatMode,
  online: boolean,
  credential: { hasKey: boolean; state: string },
): MatrixOrbState {
  if (phase === "streaming") return "responding";
  if (phase === "thinking") return stage;
  if (phase === "error" || phase === "rate_limited") return "error";
  if (phase === "idle" && mode === "online") {
    if (!online) return "offline";
    if (!credential.hasKey && !["checking", "unavailable"].includes(credential.state)) return "no-key";
  }
  return "idle";
}

const labels = {
  idle: ["Sem pedido em curso", "No request in progress"],
  received: ["A preparar o pedido", "Preparing your request"],
  local: ["A consultar dados locais", "Reading local data"],
  provider: ["A enviar o pedido de IA", "Sending the AI request"],
  responding: ["A responder", "Responding"],
  offline: ["Sem ligação de rede", "No network connection"],
  "no-key": ["Sem chave API", "No API key"],
  error: ["O pedido falhou", "Request failed"],
} as const;

export function matrixOrbLabel(state: MatrixOrbState, language: AppLanguage) {
  const [pt, en] = labels[state];
  return languageText(language, pt, en);
}

export function MatrixOrb({ state }: { state: MatrixOrbState }) {
  return (
    <span className="matrix-orb" data-matrix-orb={state} aria-hidden="true">
      <span className="matrix-orb__core" />
      <span className="matrix-orb__orbit" />
    </span>
  );
}

export function MatrixEvidence({ message, language }: { message: ConversationMessage; language: AppLanguage }) {
  const sources = {
    observed: ["Dados observados", "Observed data", "Leituras do serviço local. A resposta indica quando faltam dados ou quando as leituras estão desatualizadas.", "Local service readings. The reply indicates missing or stale data."],
    knowledge: ["Conhecimento geral", "General knowledge", "Orientação da base local do MATRIX. Não confirma o estado deste computador.", "Guidance from MATRIX’s local knowledge base. It cannot confirm this computer’s status."],
    external: ["Resposta externa", "External response", "Texto devolvido pelo fornecedor de IA. As conclusões do fornecedor não constituem uma verificação local.", "Text returned by the AI provider. The provider’s conclusions carry no local verification."],
    limitations: ["Limitações", "Limitations", "Esta resposta local não tem uma fonte observada identificada.", "This local answer has no identified source of observed data."],
  } as const;
  const source = message.origin === "ai" ? "external" : message.localEvidence ?? "limitations";
  const [pt, en, descriptionPt, descriptionEn] = sources[source];
  return (
    <details className="matrix-evidence" data-matrix-evidence={source} onToggle={event => {
      if (event.currentTarget.open) event.currentTarget.scrollIntoView({ block: "nearest" });
    }}>
      <summary>{languageText(language, "Evidências e limites", "Evidence and limitations")}</summary>
      <p><strong>{languageText(language, pt, en)}</strong> {languageText(language, descriptionPt, descriptionEn)}</p>
    </details>
  );
}
