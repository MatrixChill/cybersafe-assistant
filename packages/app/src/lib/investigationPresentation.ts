// Apresentação do Centro de Investigação: junta as fontes que a app já lê,
// constrói os incidentes com o modelo partilhado e prepara os textos.
// Nada aqui decide veredictos: só organiza e explica o que os motores disseram.
import {
  buildIncidents, fromAntiStealer, fromNetworkEvent, fromQuarantine, fromScanHistory, fromThreat, realtimeCoverage, realtimeCoverageFacts,
  type InvIncident, type InvSeverity, type InvSignal, type InvSource, type InvStatus,
  type AntiStealerState, type EngineHealth, type NetworkShieldState, type QuarantineEntry, type ScanHistoryEntry, type ThreatEvent,
} from "@cybersafe/shared-types";
import type { RealtimeProtectionInfo } from "./protectionHealth";

export interface InvestigationInputs {
  threats?: ThreatEvent[] | null;
  quarantine?: QuarantineEntry[] | null;
  scans?: ScanHistoryEntry[] | null;
  antiStealer?: AntiStealerState | null;
  network?: NetworkShieldState | null;
}

export function collectSignals(i: InvestigationInputs): InvSignal[] {
  const out: InvSignal[] = [];
  (i.threats ?? []).forEach((t, n) => out.push(fromThreat(t, n)));
  (i.quarantine ?? []).forEach((q) => out.push(fromQuarantine(q)));
  for (const s of i.scans ?? []) { const sig = fromScanHistory(s); if (sig) out.push(sig); }
  (i.antiStealer?.findings ?? []).forEach((f, n) => out.push(fromAntiStealer(f, n)));
  (i.network?.events ?? []).forEach((e, n) => out.push(fromNetworkEvent(e, n)));
  return out;
}

export function incidentsFrom(i: InvestigationInputs): InvIncident[] {
  return buildIncidents(collectSignals(i));
}

export const SOURCE_LABEL: Record<InvSource, string> = {
  realtime: "Tempo real", scan: "Análises", quarantine: "Quarentena", "anti-stealer": "Anti-Stealer", "network-shield": "Network Shield", usb: "USB",
};
export const SEVERITY_LABEL: Record<InvSeverity, string> = { info: "Informação", low: "Baixa", medium: "Média", high: "Alta", critical: "Crítica" };
export const STATUS_LABEL: Record<InvStatus, string> = { new: "Por rever", investigating: "Em investigação", resolved: "Resolvido", "false-positive": "Falso positivo" };
export const KIND_LABEL: Record<string, string> = {
  detection: "Deteção", heuristic: "Indício", trust: "Confiança", inconclusive: "Inconclusivo", "state-change": "Alteração", action: "Ação",
};

export type CoverageState = "active" | "limited" | "off" | "unknown";
export interface CoverageItem { name: string; state: CoverageState; detail: string }

/** Que fontes estavam a funcionar. Sem dados = "desconhecido", nunca "ativo". */
export function coverageItems(engine: EngineHealth | null | undefined, antiStealer: AntiStealerState | null | undefined, network: NetworkShieldState | null | undefined, serviceConnected: boolean | null, realtime?: RealtimeProtectionInfo): CoverageItem[] {
  const serviceName = "Serviço de proteção";
  const monitorName = "Monitor em Tempo Real";
  if (serviceConnected !== true) {
    const detail = serviceConnected === false ? "Sem leitura atual. Podem existir dados históricos abaixo." : "A confirmar a ligação";
    return [
      { name: serviceName, state: serviceConnected === false ? "off" : "unknown", detail },
      ...["ClamAV", "YARA", "HashDB", "Motor nativo C++", monitorName, "Anti-Stealer", "Network Shield"]
        .map((name): CoverageItem => ({ name, state: "unknown", detail })),
    ];
  }
  const sub = (name: string, h?: { status: string; coverage?: string }) =>
    !engine || !h ? { name, state: "unknown" as const, detail: "Sem informação do serviço" }
      : h.status === "active" ? (h.coverage === "limited" ? { name, state: "limited" as const, detail: "Ativo com cobertura limitada" } : { name, state: "active" as const, detail: "Ativo" })
      : h.status === "degraded" ? { name, state: "limited" as const, detail: "A funcionar com limitações" }
      : { name, state: "off" as const, detail: "Indisponível" };
  const coverage = realtimeCoverage(engine ?? undefined);
  const hasCoverageGap = coverage.state === "recovering" || coverage.state === "unrecovered";
  let monitor: CoverageItem = { name: monitorName, state: "unknown", detail: "Sem confirmação do estado da monitorização" };
  if (realtime?.disponivel !== false) {
    if (realtime?.pausedUntil) monitor = { name: monitorName, state: "off", detail: "Monitorização em pausa" };
    else if (realtime?.enabled === false) monitor = { name: monitorName, state: "off", detail: "Monitorização desligada" };
    else if (realtime?.enabled === true && engine?.osLayerHealthy) {
      monitor = hasCoverageGap
        ? { name: monitorName, state: "limited", detail: realtimeCoverageFacts(coverage).join(" · ") || "Cobertura por confirmar" }
        : { name: monitorName, state: "active", detail: "Monitorização ligada" };
    }
  }
  const items: CoverageItem[] = [
    { name: serviceName, state: "active", detail: "Ligado" },
    sub("ClamAV", engine?.clamav), sub("YARA", engine?.yara), sub("HashDB", engine?.hashDb), sub("Motor nativo C++", engine?.nativeEngine),
    monitor,
    !antiStealer ? { name: "Anti-Stealer", state: "unknown", detail: "Sem informação" }
      : antiStealer.monitor.state === "active" ? { name: "Anti-Stealer", state: antiStealer.monitor.lostEvents > 0 ? "limited" : "active", detail: antiStealer.monitor.lostEvents > 0 ? `${antiStealer.monitor.lostEvents} evento(s) perdidos` : "Ativo" }
      : { name: "Anti-Stealer", state: antiStealer.monitor.state === "partial" ? "limited" : "off", detail: antiStealer.monitor.detail || "Inativo" },
    !network ? { name: "Network Shield", state: "unknown", detail: "Sem informação" }
      : network.coverage.state === "complete" ? { name: "Network Shield", state: "active", detail: "Cobertura completa" }
      : network.coverage.state === "partial" ? { name: "Network Shield", state: "limited", detail: "Cobertura parcial" }
      : { name: "Network Shield", state: "off", detail: "Indisponível" },
  ];
  return items;
}

/** Explicação para o modo simples: o que aconteceu, o que foi encontrado e quão certo é. */
export function simpleExplanation(i: InvIncident): { what: string; found: string; certainty: string } {
  const where = i.sources.map((s) => SOURCE_LABEL[s].toLowerCase()).join(", ");
  const what = i.sources.includes("anti-stealer") ? `Um programa (${i.title}) tentou ler dados sensíveis deste computador.`
    : i.sources.includes("network-shield") && i.sha256s.length === 0 ? `Mudou uma definição de rede: ${i.signals[i.signals.length - 1].summary}`
    : i.sources.every((s) => s === "scan") && i.inconclusive ? "Uma análise terminou sem conseguir verificar todos os ficheiros."
    : `O ficheiro ${i.title} foi sinalizado.`;
  const found = i.detectingEngines.length
    ? `${i.detectingEngines.join(" e ")} ${i.detectingEngines.length > 1 ? "reconheceram" : "reconheceu"} o problema. Visto em: ${where}.`
    : i.evidence.some((e) => e.kind === "heuristic") ? `Há indícios (${uniq(i.evidence.filter((e) => e.kind === "heuristic").map((e) => e.engine)).join(", ")}), mas nenhum motor de assinaturas o reconheceu. Visto em: ${where}.`
    : `Visto em: ${where}.`;
  const certainty = i.confirmed ? "Confirmado por um motor de assinaturas ou por dois motores independentes."
    : i.inconclusive ? "Inconclusivo: a verificação não ficou completa."
    : "Por confirmar: não é, por si só, uma deteção confirmada.";
  return { what, found, certainty };
}

/** Use structured observations only. Incident text is untrusted and stays in the evidence view. */
export function localIncidentExplanation(incident: InvIncident) {
  const { confirmed, evidence, inconclusive, sources } = incident;
  const verdict = confirmed ? "Deteção confirmada no incidente."
    : inconclusive ? "Incidente inconclusivo." : "Incidente por confirmar.";
  const sourceNames = sources.map((source) => SOURCE_LABEL[source]).join(", ");
  const detectionCount = evidence.filter(({ kind }) => kind === "detection").length;
  const heuristicCount = evidence.filter(({ kind }) => kind === "heuristic").length;
  const coverage = inconclusive || evidence.some(({ kind }) => kind === "inconclusive")
    ? "Cobertura incompleta neste incidente. Consulte as lacunas nas evidências."
    : "Consulte a cobertura das fontes para saber o que foi possível observar.";

  let nextStep = "Reveja as evidências do incidente antes de tomar uma decisão.";
  if (confirmed && sources.includes("quarantine")) {
    nextStep = "Confirme o estado atual do ficheiro na Quarentena antes de qualquer restauro.";
  } else if (confirmed) {
    nextStep = "Reveja a deteção em Ameaças antes de abrir o ficheiro associado.";
  } else if (inconclusive) {
    nextStep = "Verifique os motores e volte a analisar o ficheiro se o tiver disponível.";
  } else if (sources.includes("network-shield")) {
    nextStep = "Confirme se reconhece a alteração de rede nas Definições do sistema.";
  } else if (sources.includes("anti-stealer")) {
    nextStep = "Confirme se reconhece a atividade do processo antes de decidir como agir.";
  }

  return {
    verdict,
    sources: sourceNames ? `Fontes registadas: ${sourceNames}.` : "Sem fontes registadas.",
    evidence: `${detectionCount} ${detectionCount === 1 ? "deteção" : "deteções"} e ${heuristicCount} ${heuristicCount === 1 ? "indício" : "indícios"} nas evidências distintas.`,
    moduleFindings: matrixModuleFindings(evidence),
    coverage,
    nextStep,
  };
}

const MATRIX_MODULES = [
  "ClamAV", "YARA", "HashDB", "Motor nativo C++", "Anti-Stealer", "Network Shield",
  "Developer Shield", "Archive Inspector", "Script Analyzer", "Quarentena",
] as const;

const MATRIX_EVIDENCE: Partial<Record<InvIncident["evidence"][number]["kind"], string>> = {
  detection: "registou uma deteção",
  heuristic: "registou um indício",
  inconclusive: "registou uma limitação",
  "state-change": "observou uma alteração de estado",
  action: "registou uma ação",
};

function matrixModuleFindings(evidence: InvIncident["evidence"]): string[] {
  return MATRIX_MODULES.flatMap((module) => {
    const kinds = new Set(evidence.filter((entry) => entry.engine === module).map(({ kind }) => kind));
    const findings = [...kinds].map((kind) => MATRIX_EVIDENCE[kind]).filter(Boolean);
    return findings.length ? [`${module} ${findings.join(" e ")}.`] : [];
  });
}

// ── Estados na API local (por conta) ──

function apiBase(): string {
  const w = typeof window !== "undefined" ? (window as unknown as { __CYBERSAFE_API_BASE__?: string }) : undefined;
  const v = typeof w?.__CYBERSAFE_API_BASE__ === "string" ? w.__CYBERSAFE_API_BASE__.trim() : "";
  return (v || "http://127.0.0.1:4000").replace(/\/+$/, "");
}

export async function fetchStatuses(token: string | null): Promise<Map<string, { status: InvStatus; note: string }> | null> {
  if (!token) return null;
  try {
    const r = await fetch(`${apiBase()}/api/investigation/status`, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) return null;
    const j = (await r.json()) as { statuses: { key: string; status: InvStatus; note: string }[] };
    return new Map(j.statuses.map((s) => [s.key, { status: s.status, note: s.note }]));
  } catch { return null; }
}

export async function saveStatus(token: string | null, key: string, status: InvStatus, note = ""): Promise<boolean> {
  if (!token) return false;
  try {
    const r = await fetch(`${apiBase()}/api/investigation/status`, {
      method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ key, status, note }),
    });
    return r.ok;
  } catch { return false; }
}

function uniq<T>(xs: T[]): T[] { return [...new Set(xs)]; }
