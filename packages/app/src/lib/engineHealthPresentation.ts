import { languageText, type AppLanguage } from "@cybersafe/shared-types";

interface HealthEvent {
  severity: string;
  summary?: string;
  data?: unknown;
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
export function engineHealthPresentation(event: HealthEvent, language: AppLanguage = "pt-PT") {
  const text = (pt: string, en: string) => languageText(language, pt, en);
  const original = language === "pt-PT" ? event.summary?.trim() : undefined;
  const data = isRecord(event.data) ? event.data : undefined;
  const tone = event.severity === 'critical' || event.severity === 'high'
    ? 'danger' as const : event.severity === 'medium' ? 'warning' as const : 'info' as const;
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : null;
  if (data?.reason === 'queue-overflow-outcome') {
    // Só `coverageState: recovered` (versão atual analisada em todos os
    // caminhos) é positivo. Admissão recuperada sozinha não chega.
    const confirmed = data.coverageState === 'recovered';
    return {label: confirmed ? text("Fila de análise recuperada", "Scan queue recovered") : text("Lacuna do tempo real", "Real-time coverage gap"), tone,
      description: original || (confirmed
        ? text("Os caminhos afetados foram analisados na versão atual.", "The current versions of files at the affected paths were scanned.")
        : text("A cobertura dos caminhos afetados não ficou confirmada. Faz uma análise manual das pastas afetadas.", "Coverage of the affected paths was not confirmed. Run a manual scan of the affected folders."))};
  }
  if (data?.reason === 'queue-overflow') {
    // `rejectedAttempts` (serviço novo) ou `droppedEvents` (serviço antigo): ambos
    // contam TENTATIVAS rejeitadas, não ficheiros.
    const count = num(data.rejectedAttempts) ?? num(data.droppedEvents);
    const paths = typeof data.distinctPaths === 'number' && Number.isFinite(data.distinctPaths) ? data.distinctPaths : null;
    return {label:text("Fila de análise cheia", "Scan queue full"),tone,description: count === null
      ? text("A fila de análise atingiu o limite. A quantidade de tentativas rejeitadas está indisponível.", "The scan queue reached its limit. The number of rejected attempts is unavailable.")
      : text(
        `${count} ${count === 1 ? "tentativa de análise rejeitada" : "tentativas de análise rejeitadas"} pela fila${paths === null ? "" : ` em ${data.capped === true ? "pelo menos " : ""}${paths} ${paths === 1 ? "caminho" : "caminhos distintos"}`}. Alguns ficheiros podem precisar de análise manual.`,
        `The queue rejected ${count} scan ${count === 1 ? "attempt" : "attempts"}${paths === null ? "" : ` across ${data.capped === true ? "at least " : ""}${paths} distinct ${paths === 1 ? "path" : "paths"}`}. Some files may need to be scanned manually.`,
      )};
  }
  if (data?.reason === 'watcher-coverage') return {label:text("Cobertura limitada", "Limited coverage"),tone,
    description: original || text("Lacuna de cobertura possível. A quantidade de ficheiros afetados é desconhecida.", "A coverage gap is possible. The number of affected files is unknown.")};
  if (data?.essentialUnavailable === true) {
    const engine = typeof data.engine === "string" ? data.engine : text("motor", "engine");
    return {label:text("Motor indisponível", "Engine unavailable"),tone,
      description: original || text(`O ${engine} deixou de conseguir analisar; os resultados podem ser inconclusivos.`, `${engine} cannot scan right now. Results may be inconclusive.`)};
  }
  if (typeof data?.updatedAt === 'string') return {label:text("Definições atualizadas", "Definitions updated"),tone,
    description:original || text("O serviço reportou uma atualização das definições.", "The service reported a definitions update.")};
  return {label:text("Estado do motor", "Engine status"),tone,
    description:original || text("Estado do motor alterado.", "Engine status changed.")};
}
