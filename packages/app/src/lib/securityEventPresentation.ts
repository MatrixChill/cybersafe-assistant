import { languageText, type AppLanguage, type EventType, type SecurityEvent } from "@cybersafe/shared-types";

const eventLabels = {
  "artifact.discovered": ["Artefacto observado", "Artifact observed"],
  "artifact.analyzed": ["Resultado de análise registado", "Scan result recorded"],
  "file.created": ["Novo ficheiro observado", "New file observed"],
  "file.modified": ["Alteração de ficheiro observada", "File change observed"],
  "file.renamed": ["Mudança de nome observada", "File rename observed"],
  "file.deleted": ["Remoção de ficheiro observada", "File removal observed"],
  "registry.persistence.changed": ["Alteração de persistência no Registo", "Registry persistence change"],
  "scheduledtask.changed": ["Alteração de tarefa agendada", "Scheduled task change"],
  "process.started": ["Arranque de processo observado", "Process start observed"],
  "process.exited": ["Saída de processo observada", "Process exit observed"],
  "process.suspicious": ["Comportamento a rever", "Behaviour to review"],
  "process.blocked": ["Execução bloqueada", "Execution blocked"],
  "process.killed": ["Registo de terminação de processo", "Process termination record"],
  "persistence.detected": ["Sinal de persistência", "Persistence signal"],
  "threat.detected": ["Deteção registada", "Detection recorded"],
  "threat.resolved": ["Resolução de ameaça registada", "Threat resolution recorded"],
  "quarantine.added": ["Colocado em quarentena", "Quarantined"],
  "quarantine.requested": ["Quarentena solicitada", "Quarantine requested"],
  "quarantine.failed": ["Falha na quarentena", "Quarantine failed"],
  "quarantine.restored": ["Restaurado da quarentena", "Restored from quarantine"],
  "trust.updated": ["Estado de confiança atualizado", "Trust status updated"],
  "scan.progress": ["Progresso da análise", "Scan progress"],
  "protection.changed": ["Estado da proteção alterado", "Protection status changed"],
  "engine.health": ["Estado do motor", "Engine status"],
} as const satisfies Record<EventType, readonly [string, string]>;

export function securityEventTypeLabel(type: string, language: AppLanguage): string {
  if (!Object.hasOwn(eventLabels, type)) return languageText(language, "Evento registado", "Event recorded");
  return eventLabels[type as EventType][language === "en" ? 1 : 0];
}

/**
 * Atividade do Painel: a mesma analise publica um `scan.progress` por
 * atualizacao de estado. O historico guarda-os todos (auditoria), mas a lista
 * curta nao pode gastar as suas 3 linhas no mesmo scan. Mantem-se a versao
 * mais recente por `scanId`; eventos de tipos diferentes nao sao tocados.
 */
export function activityEventsForDisplay(events: readonly SecurityEvent[], limit = 3): SecurityEvent[] {
  const ordered = [...events].sort((a, b) => b.sequence - a.sequence);
  const seenScans = new Set<string>();
  const visible: SecurityEvent[] = [];
  for (const event of ordered) {
    if (event.type === "scan.progress") {
      const data = event.data as { id?: unknown } | undefined;
      const key = typeof event.scanId === "string" && event.scanId.length > 0
        ? event.scanId
        : typeof data?.id === "string" && data.id.length > 0 ? data.id : event.id;
      if (seenScans.has(key)) continue;
      seenScans.add(key);
    }
    visible.push(event);
    if (visible.length >= limit) break;
  }
  return visible;
}
export type ProcessEventProvenance = "observed" | "requested" | "confirmed" | "unknown" | "other";
/** Presentation only. Historical summaries and event payloads are never rewritten. */
export function securityEventPresentation(event: Pick<SecurityEvent,"type"|"summary"> & Partial<Pick<SecurityEvent,"data">>, language: AppLanguage = "pt-PT"): {
  text:string; note:string; observedExit:boolean; provenance:ProcessEventProvenance;
} {
  const original=event.summary??"";
  const text = (pt: string, en: string) => languageText(language, pt, en);
  if(event.type==="process.exited") {
    const prefix="Processo terminado:";
    const data=event.data as Record<string,unknown>|undefined;
    const name=typeof data?.name === "string" ? data.name : original.startsWith(prefix)?original.slice(prefix.length).trim():"";
    return {
      text: name ? text(`Saída do processo observada: ${name}`, `Process exit observed: ${name}`) : securityEventTypeLabel(event.type, language),
      note: text("Causa e autor da saída não confirmados; isto não indica uma ação do CyberSafe.", "The cause and initiator of the exit were not confirmed. This record does not indicate a CyberSafe action."),
      observedExit: true,
      provenance: "observed",
    };
  }
  if(event.type==="process.killed") {
    const data=event.data as Record<string,unknown>|undefined;
    if(data?.confirmed===true && data.source==="user-confirmed" && data.scope==="single-process" && Number.isInteger(data.pid) && (data.pid as number)>0 && (data.pid as number)<=0xffffffff)
      return {text:text(`Processo terminado pelo CyberSafe (PID ${data.pid})`, `CyberSafe terminated the process (PID ${data.pid})`),note:text("Operação individual confirmada pelo serviço após observar a saída do processo.", "The service confirmed the individual operation after observing the process exit."),observedExit:false,provenance:"confirmed"};
    if(data?.status==="requested")
      return {text:text("Terminação de processo solicitada", "Process termination requested"),note:text("O pedido não confirma que o processo tenha saído.", "The request does not confirm that the process exited."),observedExit:false,provenance:"requested"};
    return {text:securityEventTypeLabel(event.type, language),note:text("Proveniência e execução não confirmadas neste registo histórico.", "The source and outcome were not confirmed in this historical record."),observedExit:false,provenance:"unknown"};
  }
  return {
    text: language === "pt-PT" && original ? original : securityEventTypeLabel(event.type, language),
    note: text("Evento registado pelo serviço", "Event recorded by the service"),
    observedExit: false,
    provenance: "other",
  };
}
