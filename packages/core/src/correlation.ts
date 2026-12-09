import type { ThreatFactor } from "@cybersafe/shared-types";

/**
 * Correlação multimotor.
 *
 * O scoring (scoring.ts) decide o risco de UM artefacto. Este módulo não
 * volta a pontuar: mede se motores independentes concordam e liga eventos
 * de vários motores (ficheiro, processo, USB, rede) no mesmo incidente.
 * Nunca transforma "sem deteção" em "seguro": ausência de evidência fica
 * como "none" e uma análise incompleta fica como "inconclusive".
 */
export type CorrelationEngine = "clamav" | "yara" | "hashdb" | "native" | "heuristic" | "behavior" | "reputation";
export type EvidenceStrength = "strong" | "weak";

export interface EngineEvidence {
  engine: CorrelationEngine;
  strength: EvidenceStrength;
  label: string;
}

export type Agreement = "none" | "inconclusive" | "single-weak" | "single-strong" | "corroborated" | "consensus";

export interface CorrelationSummary {
  engines: CorrelationEngine[];
  strongEngines: CorrelationEngine[];
  agreement: Agreement;
  /** 0–1: força da concordância entre motores, não probabilidade de malware. */
  confidence: number;
  explanation: string;
}

const FACTOR_ENGINE: Array<[RegExp, CorrelationEngine]> = [
  [/^clamav/i, "clamav"],
  [/^(known_bad_hash|known_malware|hashdb|hash-db)/i, "hashdb"],
  [/^yara/i, "yara"],
  [/^native/i, "native"],
  [/^(office_child_process|script_spawns_binary|rapid_process_fanout|blocked_reexecution|process_injection_indicator|persistence_attempt)/i, "behavior"],
  [/^(virustotal|reputation)/i, "reputation"],
];

/** Fatores que descrevem cobertura ou limites, não deteções. */
const NOT_EVIDENCE = /(-inconclusive|-skipped-|^scan-cancelled$|-timeout$|evidence-bound$)/;

/** Converte fatores do scoring em evidência por motor. Fatores de confiança e política não contam. */
export function evidenceFromFactors(factors: readonly ThreatFactor[]): EngineEvidence[] {
  const out: EngineEvidence[] = [];
  for (const f of factors) {
    if (f.weight <= 0 || f.category === "trust" || f.category === "policy" || NOT_EVIDENCE.test(f.id)) continue;
    const engine = FACTOR_ENGINE.find(([re]) => re.test(f.id))?.[1] ?? (f.category === "behavior" ? "behavior" : f.category === "yara" ? "yara" : "heuristic");
    const strength: EvidenceStrength = f.category === "signature" || f.weight >= 90 ? "strong" : "weak";
    out.push({ engine, strength, label: f.label });
  }
  return out;
}

export function correlateEvidence(evidence: readonly EngineEvidence[], options: { incomplete?: boolean } = {}): CorrelationSummary {
  const engines = [...new Set(evidence.map((e) => e.engine))].sort();
  const strongEngines = [...new Set(evidence.filter((e) => e.strength === "strong").map((e) => e.engine))].sort();
  let agreement: Agreement;
  if (engines.length === 0) agreement = options.incomplete ? "inconclusive" : "none";
  else if (strongEngines.length >= 3) agreement = "consensus";
  else if (strongEngines.length === 2 || (strongEngines.length === 1 && engines.length >= 2)) agreement = "corroborated";
  else if (strongEngines.length === 1) agreement = "single-strong";
  else agreement = "single-weak";
  const confidence = Math.min(1, Math.round((strongEngines.length * 0.3 + (engines.length - strongEngines.length) * 0.1) * 100) / 100);
  const explanation = {
    none: "Nenhum motor encontrou indícios.",
    inconclusive: "A análise não foi completa: o resultado é inconclusivo, não seguro.",
    "single-weak": `Só há indícios fracos (${engines.join(", ")}). Convém confirmar.`,
    "single-strong": `Um motor encontrou evidência forte (${strongEngines.join(", ")}).`,
    corroborated: `Evidência confirmada por mais de um motor (${engines.join(", ")}).`,
    consensus: `Vários motores independentes concordam (${strongEngines.join(", ")}).`,
  }[agreement];
  return { engines, strongEngines, agreement, confidence, explanation };
}

export interface CorrelationEvent {
  at: number;
  source: "file" | "process" | "usb" | "network" | "realtime";
  sha256?: string;
  path?: string;
  pid?: number;
  parentPid?: number;
  evidence: EngineEvidence[];
  label: string;
}

export interface Incident {
  id: string;
  keys: string[];
  firstAt: number;
  lastAt: number;
  events: CorrelationEvent[];
  summary: CorrelationSummary;
}

function normalizePath(p: string): string {
  return p.replace(/\\/g, "/").toLowerCase();
}

/**
 * Agrupa eventos no mesmo incidente quando partilham o SHA-256, o caminho ou
 * o processo (pid ou pid pai). Union-find sobre as chaves, ordem temporal
 * estável e determinística.
 */
export function correlateEvents(events: readonly CorrelationEvent[]): Incident[] {
  const parent = new Map<string, string>();
  const find = (k: string): string => {
    let r = k;
    while (parent.get(r) !== r) r = parent.get(r)!;
    let c = k;
    while (parent.get(c) !== r) { const n = parent.get(c)!; parent.set(c, r); c = n; }
    return r;
  };
  const add = (k: string) => { if (!parent.has(k)) parent.set(k, k); };
  const union = (a: string, b: string) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra < rb ? rb : ra, ra < rb ? ra : rb); };

  const keysOf = (e: CorrelationEvent, i: number): string[] => {
    const keys = [`event:${i}`];
    if (e.sha256) keys.push(`sha256:${e.sha256.toLowerCase()}`);
    if (e.path) keys.push(`path:${normalizePath(e.path)}`);
    if (e.pid !== undefined) keys.push(`pid:${e.pid}`);
    if (e.parentPid !== undefined) keys.push(`pid:${e.parentPid}`);
    return keys;
  };
  const eventKeys = events.map(keysOf);
  for (const keys of eventKeys) { keys.forEach(add); for (const k of keys.slice(1)) union(keys[0], k); }

  const groups = new Map<string, number[]>();
  eventKeys.forEach((keys, i) => { const r = find(keys[0]); groups.set(r, [...(groups.get(r) ?? []), i]); });

  const incidents: Incident[] = [];
  for (const idx of groups.values()) {
    const evs = idx.map((i) => events[i]).sort((a, b) => a.at - b.at);
    const keys = [...new Set(idx.flatMap((i) => eventKeys[i].slice(1)))].sort();
    incidents.push({
      id: keys[0] ?? `event:${idx[0]}`,
      keys,
      firstAt: evs[0].at,
      lastAt: evs[evs.length - 1].at,
      events: evs,
      summary: correlateEvidence(evs.flatMap((e) => e.evidence)),
    });
  }
  const rank: Record<Agreement, number> = { consensus: 5, corroborated: 4, "single-strong": 3, "single-weak": 2, inconclusive: 1, none: 0 };
  return incidents.sort((a, b) => rank[b.summary.agreement] - rank[a.summary.agreement] || b.lastAt - a.lastAt || a.id.localeCompare(b.id));
}
