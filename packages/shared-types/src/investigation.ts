// Centro de Investigação: junta o que os motores e monitores já registaram num
// conjunto de incidentes. Só lê e organiza: nunca cria deteções, nunca muda o
// veredicto de um motor e nunca conta a mesma evidência duas vezes.
//
// Regras deste módulo:
// - Um sinal é uma observação de uma fonte (tempo real, análise, quarentena,
//   Anti-Stealer, Network Shield, USB). Uma evidência é o que um motor afirmou.
// - Sinais juntam-se no mesmo incidente quando partilham o SHA-256 do ficheiro
//   ou a identidade exata do processo (`pid@início`). Um PID sozinho nunca junta
//   nada: um PID reutilizado é outro processo.
// - A mesma afirmação do mesmo motor sobre o mesmo alvo conta uma vez, mesmo que
//   chegue pelo tempo real, por uma análise e pela quarentena.
// - "Confirmado" só quando um motor forte (HashDB, ClamAV, YARA) detetou, ou
//   quando dois motores independentes detetaram. O resto fica "por confirmar".

export type InvSource = "realtime" | "scan" | "quarantine" | "anti-stealer" | "network-shield" | "usb";
export type InvSeverity = "info" | "low" | "medium" | "high" | "critical";
export type InvEvidenceKind = "detection" | "heuristic" | "trust" | "inconclusive" | "state-change" | "action";
export type InvStatus = "new" | "investigating" | "resolved" | "false-positive";

export interface InvEvidence {
  engine: string;
  kind: InvEvidenceKind;
  detail: string;
  at: number;
  /** Alvo da afirmação (sha:..., proc:..., net:...). Junto com motor e tipo, forma a chave de deduplicação. */
  target: string;
}

export interface InvSignal {
  id: string;
  at: number;
  source: InvSource;
  severity: InvSeverity;
  summary: string;
  sha256?: string;
  fileName?: string;
  filePath?: string;
  /** `pid@início` (nunca só o PID). */
  processIdentity?: string;
  processName?: string;
  signer?: string;
  publisherTrusted?: boolean;
  verdict?: "clean" | "suspicious" | "malicious" | "inconclusive";
  action?: string;
  evidence: InvEvidence[];
}

export interface InvIncident {
  key: string;
  title: string;
  firstAt: number;
  lastAt: number;
  severity: InvSeverity;
  sources: InvSource[];
  signals: InvSignal[];
  /** Evidências deduplicadas. */
  evidence: InvEvidence[];
  /** Quantas observações chegaram no total (antes da deduplicação). */
  observations: number;
  engines: string[];
  detectingEngines: string[];
  sha256s: string[];
  processes: { identity: string; name?: string }[];
  signers: { signer: string; trusted: boolean }[];
  confirmed: boolean;
  inconclusive: boolean;
}

export const STRONG_ENGINES = new Set(["HashDB", "ClamAV", "YARA"]);
const SEV_RANK: Record<InvSeverity, number> = { info: 0, low: 1, medium: 2, high: 3, critical: 4 };

const RULE_ENGINE: Record<string, { engine: string; kind: InvEvidenceKind }> = {
  known_bad_hash: { engine: "HashDB", kind: "detection" },
  allowlisted_hash: { engine: "HashDB", kind: "trust" },
  known_malware: { engine: "ClamAV", kind: "detection" },
  yara_match: { engine: "YARA", kind: "detection" },
  archive_with_exe: { engine: "Archive Inspector", kind: "heuristic" },
  suspicious_script: { engine: "Script Analyzer", kind: "heuristic" },
  script_spawns_binary: { engine: "Script Analyzer", kind: "heuristic" },
  dev_canary_signature: { engine: "Developer Shield", kind: "detection" },
  executable_signature: { engine: "Motor nativo C++", kind: "heuristic" },
  unsigned_binary: { engine: "Motor nativo C++", kind: "heuristic" },
  magic_number_mismatch: { engine: "Motor nativo C++", kind: "heuristic" },
  high_entropy: { engine: "Motor nativo C++", kind: "heuristic" },
  encrypted_payload: { engine: "Motor nativo C++", kind: "heuristic" },
  behavioral_burst: { engine: "Monitor em Tempo Real", kind: "heuristic" },
  process_injection_indicator: { engine: "Monitor em Tempo Real", kind: "heuristic" },
  persistence_attempt: { engine: "Monitor em Tempo Real", kind: "heuristic" },
  office_child_process: { engine: "Monitor em Tempo Real", kind: "heuristic" },
  rapid_process_fanout: { engine: "Monitor em Tempo Real", kind: "heuristic" },
  blocked_reexecution: { engine: "Monitor em Tempo Real", kind: "action" },
  trusted_publisher: { engine: "Assinatura digital", kind: "trust" },
  trusted_system_path: { engine: "Localização", kind: "trust" },
  scan_inconclusive: { engine: "Análise", kind: "inconclusive" },
};

const ENGINE_ALIASES: Record<string, string> = {
  clamav: "ClamAV", yara: "YARA", hashdb: "HashDB", hash: "HashDB", native: "Motor nativo C++", "native-engine": "Motor nativo C++",
  heuristic: "Heurísticas", heuristics: "Heurísticas", "developer-shield": "Developer Shield", "archive-inspector": "Archive Inspector",
  "script-analyzer": "Script Analyzer", realtime: "Monitor em Tempo Real",
};

export function engineName(raw: string): string {
  return ENGINE_ALIASES[raw.trim().toLowerCase()] ?? raw.trim();
}

/** Converte regras disparadas em evidências, com o motor que as produz. */
export function evidenceFromRules(rules: readonly string[], at: number, target: string): InvEvidence[] {
  return rules.map((r) => {
    const m = RULE_ENGINE[r] ?? { engine: "Heurísticas", kind: "heuristic" as const };
    return { engine: m.engine, kind: m.kind, detail: r, at, target };
  });
}

const targetOf = (s: Pick<InvSignal, "sha256" | "processIdentity" | "id">) =>
  s.sha256 ? `sha:${s.sha256.toLowerCase()}` : s.processIdentity ? `proc:${s.processIdentity}` : `sig:${s.id}`;

// ── Adaptadores das fontes existentes (formas mínimas, sem depender da UI) ──

export interface ThreatLike {
  sha256?: string; source: string; severity: string; confidence?: number; rulesTriggered: string[]; createdAt: string;
  riskScore?: number; action?: string; filePath?: string; processPid?: number; processName?: string; summary?: string; url?: string;
  processStartedAt?: string | number;
}
export function fromThreat(t: ThreatLike, index: number): InvSignal {
  const at = Date.parse(t.createdAt) || 0;
  const identity = t.processPid !== undefined && t.processStartedAt !== undefined ? `${t.processPid}@${t.processStartedAt}` : undefined;
  const base = { id: `threat:${at}:${index}`, sha256: t.sha256?.toLowerCase(), processIdentity: identity };
  const fileName = t.filePath ? basename(t.filePath) : undefined;
  return {
    ...base,
    at,
    source: t.source === "system-scanner" || t.source === "dashboard" ? "scan" : "realtime",
    severity: sev(t.severity),
    summary: t.summary ?? (fileName ? `Ficheiro sinalizado: ${fileName}` : "Ameaça registada"),
    fileName, filePath: t.filePath, processName: t.processName, action: t.action,
    verdict: t.rulesTriggered.includes("scan_inconclusive") ? "inconclusive" : SEV_RANK[sev(t.severity)] >= 3 ? "malicious" : "suspicious",
    evidence: evidenceFromRules(t.rulesTriggered, at, targetOf(base)),
  };
}

export interface QuarantineLike {
  id: string; fileName: string; originalPath?: string; sha256?: string; verdict: string; riskScore: number; detectionReason?: string;
  engine?: string; quarantinedAt: string; restoredAt?: string; isolationStatus?: string;
}
export function fromQuarantine(q: QuarantineLike): InvSignal {
  const at = Date.parse(q.restoredAt ?? "") || Date.parse(q.quarantinedAt) || 0;
  const base = { id: `quarantine:${q.id}`, sha256: q.sha256?.toLowerCase() };
  const target = targetOf(base);
  const action = q.restoredAt ? "restored" : q.isolationStatus === "confirmed" ? "quarantined" : "quarantine-unverified";
  const state = action === "restored" ? "foi restaurado da quarentena"
    : action === "quarantined" ? "tem isolamento confirmado na quarentena" : "tem um registo de quarentena com isolamento por confirmar";
  const evidence: InvEvidence[] = [{ engine: "Quarentena", kind: "action", detail: state, at, target }];
  if (q.engine) evidence.push({ engine: engineName(q.engine), kind: q.verdict === "malicious" ? "detection" : "heuristic", detail: q.detectionReason ?? q.verdict, at, target });
  return {
    ...base, at, source: "quarantine", severity: q.verdict === "malicious" ? "high" : "medium",
    summary: `${q.fileName} ${state}`,
    fileName: q.fileName, filePath: q.originalPath, verdict: q.verdict === "malicious" ? "malicious" : "suspicious",
    action, evidence,
  };
}

export interface ScanHistoryLike {
  id: string; type: string; status: string; startedAt: string; endedAt: string; filesAnalyzed: number; filesFailed: number;
  filesInconclusive?: number; threatsFound: number; engineLimitations?: string[];
  inconclusiveByEngine?: { engine: string; count: number }[];
}
/** Uma análise só vira sinal quando deixou algo por esclarecer (inconclusivos, falhas ou limitações). */
export function fromScanHistory(h: ScanHistoryLike): InvSignal | null {
  const inconclusive = h.filesInconclusive ?? 0;
  const limits = h.engineLimitations ?? [];
  if (inconclusive === 0 && h.filesFailed === 0 && limits.length === 0) return null;
  const at = Date.parse(h.endedAt) || Date.parse(h.startedAt) || 0;
  const target = `scan:${h.id}`;
  const evidence: InvEvidence[] = (h.inconclusiveByEngine ?? []).map((e) => ({ engine: engineName(e.engine), kind: "inconclusive" as const, detail: `${e.count} ficheiro(s) sem veredicto`, at, target }));
  for (const l of limits) evidence.push({ engine: "Análise", kind: "inconclusive", detail: l, at, target });
  if (h.filesFailed) evidence.push({ engine: "Análise", kind: "inconclusive", detail: `${h.filesFailed} ficheiro(s) não puderam ser lidos`, at, target });
  return {
    id: `scan:${h.id}`, at, source: "scan", severity: "low", verdict: "inconclusive",
    summary: `Análise ${h.type === "full" ? "completa" : h.type === "quick" ? "rápida" : "personalizada"} com resultados por esclarecer: ${inconclusive} inconclusivo(s), ${h.filesFailed} falha(s)`,
    evidence,
  };
}

export interface AntiStealerFindingLike {
  at: number; processPath: string; verdict: string; stage: string; score: number; categories: string[]; coverage: string; reasons: string[];
  processIdentity?: string;
}
export function fromAntiStealer(f: AntiStealerFindingLike, index: number): InvSignal {
  const base = { id: `as:${f.at}:${index}`, processIdentity: f.processIdentity };
  const target = f.processIdentity ? `proc:${f.processIdentity}` : `as:${basename(f.processPath).toLowerCase()}:${f.at}`;
  const evidence: InvEvidence[] = f.reasons.map((r) => ({ engine: "Anti-Stealer", kind: "heuristic" as const, detail: r, at: f.at, target }));
  if (f.coverage === "partial") evidence.push({ engine: "Anti-Stealer", kind: "inconclusive", detail: "cobertura parcial do monitor", at: f.at, target });
  const high = f.verdict === "likely-stealer" || f.stage === "confirmed" || f.score >= 80;
  return {
    ...base, at: f.at, source: "anti-stealer", severity: high ? "high" : f.score >= 50 ? "medium" : "low",
    summary: `${basename(f.processPath)} acedeu a dados sensíveis (${f.categories.join(", ") || "categoria desconhecida"})`,
    processName: basename(f.processPath), filePath: f.processPath, verdict: "suspicious", evidence,
  };
}

export interface NetworkEventLike { at: number; kind: string; severity: string; summary: string; processIdentity?: string }
export function fromNetworkEvent(e: NetworkEventLike, index: number): InvSignal {
  const base = { id: `ns:${e.at}:${e.kind}:${index}`, processIdentity: e.processIdentity };
  return {
    ...base, at: e.at, source: "network-shield", severity: e.severity === "warning" ? "medium" : e.severity === "watch" ? "low" : "info",
    summary: e.summary,
    evidence: [{ engine: "Network Shield", kind: "state-change", detail: e.kind, at: e.at, target: e.processIdentity ? `proc:${e.processIdentity}` : `net:${e.kind}:${e.at}` }],
  };
}

// ── Agrupamento ──

export function buildIncidents(signals: readonly InvSignal[]): InvIncident[] {
  const parent = signals.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const join = (a: number, b: number) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[rb] = ra; };
  const byKey = new Map<string, number>();
  signals.forEach((s, i) => {
    for (const k of [s.sha256 && `sha:${s.sha256.toLowerCase()}`, s.processIdentity && `proc:${s.processIdentity}`]) {
      if (!k) continue;
      const prev = byKey.get(k);
      if (prev === undefined) byKey.set(k, i); else join(prev, i);
    }
  });
  const groups = new Map<number, InvSignal[]>();
  signals.forEach((s, i) => { const r = find(i); groups.set(r, [...(groups.get(r) ?? []), s]); });
  const out = [...groups.values()].map(toIncident);
  return out.sort((a, b) => b.lastAt - a.lastAt);
}

function toIncident(signals: InvSignal[]): InvIncident {
  const sorted = [...signals].sort((a, b) => a.at - b.at);
  const seen = new Map<string, InvEvidence>();
  let observations = 0;
  for (const s of sorted) for (const e of s.evidence) {
    observations++;
    const k = `${e.engine}|${e.kind}|${e.detail}|${e.target}`;
    if (!seen.has(k)) seen.set(k, e);
  }
  const evidence = [...seen.values()];
  const detecting = uniq(evidence.filter((e) => e.kind === "detection").map((e) => e.engine));
  const sha256s = uniq(sorted.map((s) => s.sha256).filter(isStr));
  const processes = uniqBy(sorted.filter((s) => s.processIdentity).map((s) => ({ identity: s.processIdentity!, name: s.processName })), (p) => p.identity);
  const signers = uniqBy(sorted.filter((s) => s.signer).map((s) => ({ signer: s.signer!, trusted: !!s.publisherTrusted })), (x) => x.signer);
  const severity = sorted.reduce<InvSeverity>((m, s) => (SEV_RANK[s.severity] > SEV_RANK[m] ? s.severity : m), "info");
  const confirmed = detecting.some((e) => STRONG_ENGINES.has(e)) || detecting.length >= 2;
  const inconclusive = !confirmed && evidence.some((e) => e.kind === "inconclusive");
  const anchor = sha256s[0] ? `sha:${sha256s[0]}` : processes[0] ? `proc:${processes[0].identity}` : sorted[0].id;
  const named = sorted.find((s) => s.fileName)?.fileName ?? sorted.find((s) => s.processName)?.processName;
  return {
    key: anchor,
    title: named ? named : sorted[sorted.length - 1].summary,
    firstAt: sorted[0].at, lastAt: sorted[sorted.length - 1].at, severity,
    sources: uniq(sorted.map((s) => s.source)), signals: sorted, evidence, observations,
    engines: uniq(evidence.map((e) => e.engine)), detectingEngines: detecting, sha256s, processes, signers, confirmed, inconclusive,
  };
}

// ── Filtros e pesquisa ──

export interface InvIncidentFilter {
  sources?: InvSource[];
  minSeverity?: InvSeverity;
  from?: number;
  to?: number;
  statuses?: InvStatus[];
  text?: string;
  onlyInconclusive?: boolean;
}

export function filterIncidents(list: readonly InvIncident[], f: InvIncidentFilter, status: (key: string) => InvStatus = () => "new"): InvIncident[] {
  const q = f.text?.trim().toLowerCase();
  return list.filter((i) => {
    if (f.sources?.length && !i.sources.some((s) => f.sources!.includes(s))) return false;
    if (f.minSeverity && SEV_RANK[i.severity] < SEV_RANK[f.minSeverity]) return false;
    if (f.from !== undefined && i.lastAt < f.from) return false;
    if (f.to !== undefined && i.firstAt > f.to) return false;
    if (f.statuses?.length && !f.statuses.includes(status(i.key))) return false;
    if (f.onlyInconclusive && !i.inconclusive) return false;
    if (q) {
      const hay = [i.title, ...i.signals.map((s) => s.summary), ...i.engines, ...i.sha256s, ...i.processes.map((p) => `${p.name ?? ""} ${p.identity}`),
        ...i.evidence.map((e) => e.detail)].join(" ").toLowerCase();
      if (!q.split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    return true;
  });
}

// ── Exportação minimizada ──

const REPORT_ENGINES = new Set([
  ...Object.values(RULE_ENGINE).map(({ engine }) => engine),
  "Anti-Stealer", "Network Shield", "Quarentena", "Heurísticas",
]);
const REPORT_ACTIONS = new Set(["restored", "quarantined", "quarantine-unverified"]);

interface ReportEvidence {
  engine: string;
  kind: InvEvidenceKind;
  at: number;
  rule?: string;
}

function exportEvidence({ engine, kind, at, detail }: InvEvidence): ReportEvidence {
  return {
    engine: REPORT_ENGINES.has(engine) ? engine : "Outra fonte",
    kind, at,
    ...(Object.prototype.hasOwnProperty.call(RULE_ENGINE, detail) ? { rule: detail } : {}),
  };
}

export interface InvIncidentReport {
  generatedAt: string;
  minimized: true;
  incidents: Array<Pick<InvIncident, "firstAt" | "lastAt" | "severity" | "sources" | "sha256s" | "confirmed" | "inconclusive" | "observations"> & {
    id: number;
    status: InvStatus;
    evidence: ReportEvidence[];
    signals: Array<Pick<InvSignal, "at" | "source" | "severity" | "verdict" | "action"> & { evidence: ReportEvidence[] }>;
  }>;
  notes: string[];
}

export function exportIncidents(list: readonly InvIncident[], status: (key: string) => InvStatus, now = new Date()): InvIncidentReport {
  return {
    generatedAt: now.toISOString(),
    minimized: true,
    incidents: list.map((i, index) => ({
      id: index + 1,
      firstAt: i.firstAt, lastAt: i.lastAt, severity: i.severity, sources: i.sources,
      sha256s: i.sha256s.filter((hash) => /^[a-f0-9]{64}$/i.test(hash)),
      confirmed: i.confirmed, inconclusive: i.inconclusive, observations: i.observations,
      status: status(i.key),
      evidence: i.evidence.map(exportEvidence),
      signals: i.signals.map(({ at, source, severity, verdict, action, evidence }) => ({
        at, source, severity, verdict,
        ...(action && REPORT_ACTIONS.has(action) ? { action } : {}),
        evidence: evidence.map(exportEvidence),
      })),
    })),
    notes: [
      "Relatório local com hashes, tempos e evidências estruturadas. Revê estes dados antes de os partilhar.",
      "Um incidente \"por confirmar\" não é uma deteção confirmada.",
    ],
  };
}

// ── Recomendações (determinísticas, defensivas) ──

export function recommendations(i: InvIncident, status: InvStatus = "new"): string[] {
  const out: string[] = [];
  if (status === "resolved" || status === "false-positive") return ["Nada a fazer. O incidente está fechado; volte a abri-lo se vir o mesmo ficheiro ou processo outra vez."];
  let quarantineAction: string | undefined;
  for (const signal of i.signals) {
    if (signal.source === "quarantine") quarantineAction = signal.action;
  }
  if (quarantineAction === "quarantine-unverified") {
    out.push("O isolamento ficou por confirmar. Consulte o estado em Quarentena antes de abrir ou restaurar o ficheiro.");
  } else if (quarantineAction === "restored") {
    out.push("Este ficheiro foi restaurado. Analise-o outra vez antes de o abrir se a deteção continuar por esclarecer.");
  } else if (i.confirmed && quarantineAction === "quarantined") {
    out.push("O isolamento foi confirmado. Consulte a deteção e o estado atual em Quarentena antes de qualquer restauro.");
  } else if (i.confirmed) {
    out.push("Coloque o ficheiro em quarentena a partir da página Ameaças. Não o abra até lá.");
  }
  if (i.sources.includes("anti-stealer")) out.push("Se não reconhece o programa que acedeu aos seus dados, termine-o e mude as palavras-passe guardadas no navegador a partir de outro dispositivo.");
  if (i.sources.includes("network-shield")) out.push("Confirme se a alteração de rede foi feita por si. Se não foi, reponha a definição nas Definições do sistema e analise o computador.");
  if (i.inconclusive) out.push("A análise ficou incompleta. Volte a analisar com os motores todos ativos, ou envie o ficheiro para uma segunda opinião.");
  if (!i.confirmed && !i.inconclusive && out.length === 0) out.push("Nenhum motor forte confirmou o problema. Mantenha o ficheiro sob observação e não o execute se não souber de onde veio.");
  return out;
}

// ── utilitários ──
function sev(s: string): InvSeverity { return (["info", "low", "medium", "high", "critical"] as const).includes(s as InvSeverity) ? (s as InvSeverity) : "medium"; }
function basename(p: string): string { return p.split(/[\\/]/).filter(Boolean).pop() ?? p; }
function uniq<T>(xs: T[]): T[] { return [...new Set(xs)]; }
function uniqBy<T>(xs: T[], k: (x: T) => string): T[] { const m = new Map<string, T>(); for (const x of xs) if (!m.has(k(x))) m.set(k(x), x); return [...m.values()]; }
function isStr(x: unknown): x is string { return typeof x === "string" && x.length > 0; }
