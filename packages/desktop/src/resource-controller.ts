import os from "node:os";
import type { OptimizationProfile, ResourceLevel, ResourceReason } from "@cybersafe/shared-types";

/**
 * Adaptive resource controller for CyberSafe's OWN background work.
 *
 * It decides a level from the profile, the machine class and measured system
 * pressure, with hysteresis so it does not flap. The level only changes what
 * CyberSafe itself uses (its background processes' OS priority, how often the
 * interface samples hardware, whether deferrable maintenance runs). It never
 * pauses real-time protection, never touches other programs.
 */

export const WEAK_RAM_GB = 4;
export const WEAK_CPUS = 2;
export const PRESSURE_ENTER = { cpu: 85, ramFree: 0.1, samples: 3 } as const;
export const PRESSURE_EXIT = { cpu: 60, ramFree: 0.2, samples: 5 } as const;

export interface Sample { cpuPercent: number | null; availableRamFraction: number | null; onBattery: boolean | null }

export function memoryBudget(physicalBytes: number, freeBytes: number, constraint?: number, available?: number) {
  const hasLimit = typeof constraint === "number" && Number.isSafeInteger(constraint) && constraint > 0 && constraint < physicalBytes;
  const limitBytes = hasLimit ? constraint : null;
  const effectiveBytes = limitBytes ?? physicalBytes;
  const measuredFree = hasLimit ? available : freeBytes;
  const availableFraction = effectiveBytes <= 0 || typeof measuredFree !== "number" || !Number.isFinite(measuredFree) || measuredFree < 0
    ? null
    : Math.min(1, measuredFree / effectiveBytes);
  return { effectiveBytes, limitBytes, availableFraction };
}

export interface ControllerMemory { pressure: boolean; streak: number }

export const INITIAL_MEMORY: ControllerMemory = { pressure: false, streak: 0 };

export function isWeakMachine(totalRamGb: number, logicalCpus: number): boolean {
  return totalRamGb <= WEAK_RAM_GB || logicalCpus <= WEAK_CPUS;
}

/** Hysteresis: enter after 3 hot samples in a row, leave after 5 calm ones in a row. */
export function updatePressure(mem: ControllerMemory, s: Sample): ControllerMemory {
  const availableRam = s.availableRamFraction;
  const hot = (s.cpuPercent !== null && s.cpuPercent >= PRESSURE_ENTER.cpu) ||
    (availableRam !== null && availableRam <= PRESSURE_ENTER.ramFree);
  const calm = (s.cpuPercent === null || s.cpuPercent <= PRESSURE_EXIT.cpu) &&
    availableRam !== null && availableRam >= PRESSURE_EXIT.ramFree;
  if (!mem.pressure) {
    const streak = hot ? mem.streak + 1 : 0;
    return streak >= PRESSURE_ENTER.samples ? { pressure: true, streak: 0 } : { pressure: false, streak };
  }
  const streak = calm ? mem.streak + 1 : 0;
  return streak >= PRESSURE_EXIT.samples ? { pressure: false, streak: 0 } : { pressure: true, streak };
}

const RANK: Record<ResourceLevel, number> = { normal: 0, reduced: 1, minimal: 2 };
const max = (a: ResourceLevel, b: ResourceLevel) => (RANK[b] > RANK[a] ? b : a);

export function decideLevel(input: { profile: OptimizationProfile; weak: boolean; pressure: boolean; gameMode: boolean; onBattery: boolean | null }): { level: ResourceLevel; reasons: ResourceReason[] } {
  let level: ResourceLevel = "normal";
  const reasons: ResourceReason[] = [];
  const bump = (l: ResourceLevel, r: ResourceReason) => { level = max(level, l); reasons.push(r); };
  if (input.profile === "economical") bump("reduced", "profile-economical");
  if (input.profile === "ultra-lite") bump("minimal", "profile-ultra-lite");
  // "balanced" stays fixed by design: it only reacts to the user's explicit game mode.
  if (input.profile === "automatic" || input.profile === "economical" || input.profile === "ultra-lite") {
    if (input.weak) bump("reduced", "weak-machine");
    if (input.pressure) bump("reduced", "system-pressure");
    if (input.onBattery === true) bump("reduced", "on-battery");
  }
  if (input.gameMode) bump("minimal", "game-mode");
  return { level, reasons };
}

export function priorityFor(level: ResourceLevel): "normal" | "below-normal" | "low" {
  return level === "normal" ? "normal" : level === "reduced" ? "below-normal" : "low";
}

export function osPriority(p: "normal" | "below-normal" | "low"): number {
  return p === "normal" ? os.constants.priority.PRIORITY_NORMAL : p === "below-normal" ? os.constants.priority.PRIORITY_BELOW_NORMAL : os.constants.priority.PRIORITY_LOW;
}

/** System CPU % between two os.cpus() readings (works on Windows, unlike loadavg). */
export function cpuPercentBetween(a: os.CpuInfo[], b: os.CpuInfo[]): number | null {
  if (a.length === 0 || a.length !== b.length) return null;
  let idle = 0, total = 0;
  for (let i = 0; i < a.length; i += 1) {
    const ta = a[i].times, tb = b[i].times;
    const t = (tb.user - ta.user) + (tb.nice - ta.nice) + (tb.sys - ta.sys) + (tb.irq - ta.irq) + (tb.idle - ta.idle);
    total += t; idle += tb.idle - ta.idle;
  }
  return total > 0 ? Math.max(0, Math.min(100, Math.round((1 - idle / total) * 100))) : null;
}

export const GAME_MODE_MAX_MS = 4 * 60 * 60 * 1000;

/** Game mode is explicit and always ends: at most 4 hours, never "forever". */
export function gameModeUntil(minutes: unknown, now: number): string | null {
  if (minutes === 0 || minutes === null) return null;
  if (typeof minutes !== "number" || !Number.isInteger(minutes) || minutes < 15 || minutes * 60_000 > GAME_MODE_MAX_MS) throw new Error("Duração do modo de jogo inválida.");
  return new Date(now + minutes * 60_000).toISOString();
}
