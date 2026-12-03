import fs from "node:fs";
import { randomUUID } from "node:crypto";
import type {
  AutoOptimizationPolicy, OptimizationRunReport, OptimizationRunStep, PowerPlanState, TempCleanupResult,
} from "@cybersafe/shared-types";
import type { InternalPlan } from "./temp-cleanup.js";

/**
 * Smart Optimization — decisions and execution, in the main process.
 *
 * The renderer only says "run now" or sends a new policy; every decision is made
 * here, from fresh measurements, against the policy the user saved. Nothing that
 * is not in the policy ever runs, and every action is reversible:
 *  - temp files go to the Recycle Bin (identified ≠ moved ≠ freed: the bytes are
 *    only freed when the user empties the bin, and we never claim otherwise);
 *  - a plan switched because of the battery is restored on AC, and only if the
 *    user did not change plans in the meantime.
 */

export const DEFAULT_POLICY: AutoOptimizationPolicy = { automatic: false, tempCleanup: false, powerOnBattery: false, updatedAt: null };
export const AUTO_TEMP_MIN_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const AUTO_IDLE_SECONDS = 5 * 60;
export const TEMP_MIN_WORTH_BYTES = 50 * 1024 * 1024;

/** Adapts to results: each low-yield check doubles the wait, up to 8 days. A useful clean resets it. */
export function autoTempIntervalMs(lowYieldStreak: number): number {
  return AUTO_TEMP_MIN_INTERVAL_MS * 2 ** Math.min(Math.max(lowYieldStreak, 0), 3);
}

export function sanitizePolicy(value: unknown, now = new Date()): AutoOptimizationPolicy {
  if (typeof value !== "object" || value === null) throw new Error("Política de otimização inválida.");
  const v = value as Record<string, unknown>;
  for (const k of ["automatic", "tempCleanup", "powerOnBattery"]) {
    if (typeof v[k] !== "boolean") throw new Error("Política de otimização inválida.");
  }
  const extra = Object.keys(v).filter((k) => !["automatic", "tempCleanup", "powerOnBattery", "updatedAt"].includes(k));
  if (extra.length) throw new Error("Política de otimização inválida.");
  return { automatic: v.automatic as boolean, tempCleanup: v.tempCleanup as boolean, powerOnBattery: v.powerOnBattery as boolean, updatedAt: now.toISOString() };
}

export interface AutoState {
  policy: AutoOptimizationPolicy;
  lastTempCleanupAt: string | null;
  /** Automatic checks in a row that found too little to clean (adapts the interval). */
  tempLowYieldStreak: number;
  /** Set when we switched plans because of the battery: what to restore, and what we set. */
  batterySwitch: { previousGuid: string; setGuid: string; at: string } | null;
  runs: OptimizationRunReport[];
}

export const EMPTY_STATE: AutoState = { policy: DEFAULT_POLICY, lastTempCleanupAt: null, tempLowYieldStreak: 0, batterySwitch: null, runs: [] };
const RUN_LIMIT = 30;
const GUID = /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|power-saver|balanced|performance)$/;

export function readAutoState(file: string): AutoState {
  try {
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    let policy = DEFAULT_POLICY;
    try { policy = { ...sanitizePolicy({ automatic: raw.policy?.automatic, tempCleanup: raw.policy?.tempCleanup, powerOnBattery: raw.policy?.powerOnBattery }), updatedAt: typeof raw.policy?.updatedAt === "string" ? raw.policy.updatedAt : null }; } catch { /* keep default: nothing authorised */ }
    const bs = raw.batterySwitch;
    return {
      policy,
      lastTempCleanupAt: typeof raw.lastTempCleanupAt === "string" ? raw.lastTempCleanupAt : null,
      tempLowYieldStreak: Number.isInteger(raw.tempLowYieldStreak) && raw.tempLowYieldStreak >= 0 ? Math.min(raw.tempLowYieldStreak, 10) : 0,
      batterySwitch: bs && GUID.test(bs.previousGuid) && GUID.test(bs.setGuid) && typeof bs.at === "string" ? bs : null,
      runs: Array.isArray(raw.runs) ? raw.runs.filter((r: unknown) => typeof r === "object" && r !== null && Array.isArray((r as OptimizationRunReport).steps)).slice(-RUN_LIMIT) : [],
    };
  } catch {
    return EMPTY_STATE;
  }
}

export function writeAutoState(file: string, state: AutoState): void {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ ...state, runs: state.runs.slice(-RUN_LIMIT) }, null, 2), "utf8");
  fs.renameSync(tmp, file);
}

export interface RunDeps {
  now: () => Date;
  platform: NodeJS.Platform;
  planTemp: () => Promise<InternalPlan>;
  cleanTemp: (plan: InternalPlan) => Promise<TempCleanupResult>;
  readPower: () => Promise<PowerPlanState | null>;
  setPower: (guid: string) => Promise<{ previousGuid: string | null; activeGuid: string }>;
  /** Seconds since the last user input; null if unknown. */
  idleSeconds: () => number | null;
}

export type Trigger = OptimizationRunReport["trigger"];

const dayMs = (iso: string | null, now: Date) => (iso ? now.getTime() - Date.parse(iso) : Number.POSITIVE_INFINITY);

/** Runs every authorised action that the current measurements justify. Never throws: failures become steps. */
export async function runOptimization(state: AutoState, trigger: Trigger, deps: RunDeps): Promise<{ state: AutoState; report: OptimizationRunReport }> {
  const startedAt = deps.now().toISOString();
  const steps: OptimizationRunStep[] = [];
  let next: AutoState = { ...state };
  const { policy } = state;

  // 1. Temporary files
  if (!policy.tempCleanup) {
    if (trigger === "manual") steps.push({ action: "temp-cleanup", status: "skipped", detail: "Não autorizado nas definições de otimização." });
  } else if (trigger === "power-event") {
    // battery/AC events only touch the power plan
  } else if (trigger === "automatic" && dayMs(state.lastTempCleanupAt, deps.now()) < autoTempIntervalMs(state.tempLowYieldStreak)) {
    const days = autoTempIntervalMs(state.tempLowYieldStreak) / AUTO_TEMP_MIN_INTERVAL_MS;
    steps.push({ action: "temp-cleanup", status: "skipped", detail: days === 1 ? "Já foi feito nas últimas 24 horas." : `As últimas verificações encontraram pouco; a próxima é daqui a até ${days} dias.` });
  } else if (trigger === "automatic" && (deps.idleSeconds() ?? 0) < AUTO_IDLE_SECONDS) {
    steps.push({ action: "temp-cleanup", status: "skipped", detail: "O computador está a ser usado; fica para quando estiver parado." });
  } else {
    try {
      const plan = await deps.planTemp();
      if (plan.eligibleBytes < TEMP_MIN_WORTH_BYTES) {
        steps.push({ action: "temp-cleanup", status: "skipped", detail: "Há muito pouco para limpar.", measured: { identifiedBytes: plan.eligibleBytes, files: plan.eligibleFiles } });
        if (trigger === "automatic") next = { ...next, lastTempCleanupAt: deps.now().toISOString(), tempLowYieldStreak: state.tempLowYieldStreak + 1 };
      } else {
        const result = await deps.cleanTemp(plan);
        next = { ...next, lastTempCleanupAt: deps.now().toISOString(), tempLowYieldStreak: 0 };
        steps.push({
          action: "temp-cleanup",
          status: result.movedFiles > 0 ? "done" : "failed",
          detail: result.movedFiles > 0
            ? "Ficheiros movidos para a Reciclagem. O espaço só fica livre quando a esvaziares."
            : "Nenhum ficheiro pôde ser movido (provavelmente em uso).",
          measured: { identifiedBytes: plan.eligibleBytes, movedToRecycleBinBytes: result.movedBytes, files: result.movedFiles, failed: result.failed + result.changedSkipped },
        });
      }
    } catch (err) {
      steps.push({ action: "temp-cleanup", status: "failed", detail: err instanceof Error ? err.message : "Falha na limpeza." });
    }
  }

  // 2. Power plan on battery (Windows only)
  if (deps.platform !== "win32" && deps.platform !== "linux") {
    if (trigger === "manual" && policy.powerOnBattery) steps.push({ action: "power-battery", status: "skipped", detail: "Planos de energia não suportados neste sistema." });
  } else if (!policy.powerOnBattery) {
    if (trigger === "manual") steps.push({ action: "power-battery", status: "skipped", detail: "Não autorizado nas definições de otimização." });
  } else {
    try {
      const power = await deps.readPower();
      const active = power?.plans.find((p) => p.guid === power.activeGuid) ?? null;
      const balanced = power?.plans.find((p) => p.kind === "balanced") ?? null;
      if (!power || !active) {
        steps.push({ action: "power-battery", status: "skipped", detail: deps.platform === "linux" ? "power-profiles-daemon não está disponível." : "Não foi possível ler o plano ativo." });
      } else if (power.onBattery === true && power.recommendation?.reason === "on-battery-high-performance" && balanced) {
        const r = await deps.setPower(balanced.guid);
        next = { ...next, batterySwitch: { previousGuid: active.guid, setGuid: r.activeGuid, at: deps.now().toISOString() } };
        steps.push({ action: "power-battery", status: "done", detail: "Em bateria: passou para Equilibrado. O plano anterior volta quando ligares à corrente.", measured: { planBefore: active.name, planAfter: balanced.name } });
      } else if (power.onBattery === false && state.batterySwitch) {
        const bs = state.batterySwitch;
        if (power.activeGuid !== bs.setGuid) {
          next = { ...next, batterySwitch: null };
          steps.push({ action: "power-restore", status: "skipped", detail: "Mudaste de plano entretanto; a tua escolha mantém-se." });
        } else if (!power.plans.some((p) => p.guid === bs.previousGuid)) {
          next = { ...next, batterySwitch: null };
          steps.push({ action: "power-restore", status: "skipped", detail: "O plano anterior já não existe." });
        } else {
          await deps.setPower(bs.previousGuid);
          next = { ...next, batterySwitch: null };
          steps.push({ action: "power-restore", status: "done", detail: "De volta à corrente: plano anterior reposto.", measured: { planBefore: active.name, planAfter: power.plans.find((p) => p.guid === bs.previousGuid)?.name ?? null } });
        }
      } else if (trigger === "manual") {
        steps.push({ action: "power-battery", status: "skipped", detail: power.onBattery === true ? "O plano atual já é adequado à bateria." : "Ligado à corrente: não há motivo para mudar de plano." });
      }
    } catch (err) {
      steps.push({ action: "power-battery", status: "failed", detail: err instanceof Error ? err.message : "Falha ao mudar de plano." });
    }
  }

  const report: OptimizationRunReport = { id: randomUUID(), trigger, startedAt, finishedAt: deps.now().toISOString(), steps };
  if (steps.some((s) => s.status !== "skipped") || trigger === "manual") next = { ...next, runs: [...next.runs, report].slice(-RUN_LIMIT) };
  return { state: next, report };
}
