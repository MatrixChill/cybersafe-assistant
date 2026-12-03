import type { OptimizationPreferences, OptimizationProfile, OptimizationProfileChange } from "@cybersafe/shared-types";

const HISTORY_LIMIT = 20;

function isProfile(value: unknown): value is OptimizationProfile {
  return value === "balanced" || value === "automatic" || value === "economical" || value === "ultra-lite";
}

function isChange(value: unknown): value is OptimizationProfileChange {
  if (typeof value !== "object" || value === null) return false;
  const { from, to, kind, at } = value as Partial<OptimizationProfileChange>;
  return isProfile(from) && isProfile(to) && from !== to &&
    (kind === "selection" || kind === "undo") && typeof at === "string" && Number.isFinite(Date.parse(at));
}

export function optimizationPreference(value: unknown): OptimizationPreferences {
  if (typeof value !== "object" || value === null) return { profile: "balanced", history: [] };
  const { profile, history } = value as Partial<OptimizationPreferences>;
  if (!isProfile(profile)) return { profile: "balanced", history: [] };
  const entries = Array.isArray(history) ? history.slice(-HISTORY_LIMIT) : [];
  const valid = entries.every((entry, index) => isChange(entry) && (index === 0 || entries[index - 1].to === entry.from));
  return { profile, history: valid && (entries.length === 0 || entries.at(-1)?.to === profile) ? entries : [] };
}

export function changeOptimizationPreference(
  current: OptimizationPreferences,
  requested: unknown,
  undo: boolean,
  now = Date.now(),
): OptimizationPreferences {
  const last = current.history.at(-1);
  if (undo && last?.kind !== "selection") return current;
  const profile = undo ? last?.from : requested;
  if (!isProfile(profile)) throw new Error("Perfil de otimização inválido.");
  if (profile === current.profile) return current;
  const entry: OptimizationProfileChange = {
    from: current.profile,
    to: profile,
    at: new Date(now).toISOString(),
    kind: undo ? "undo" : "selection",
  };
  return { profile, history: [...current.history, entry].slice(-HISTORY_LIMIT) };
}
