import type { HardwareSnapshot, OptimizationProfile } from "@cybersafe/shared-types";

type PollingReason = "profile" | "normal" | "low-memory-capacity" | "low-available-memory" | "high-cpu-load";

const PROFILE_INTERVALS = { balanced: 2000, economical: 6000, "ultra-lite": 12000 } as const;

function currentReading(status: unknown, timestamp: unknown, now: number): boolean {
  if (status !== "available" || typeof timestamp !== "string") return false;
  const age = now - Date.parse(timestamp);
  return age >= 0 && age <= 15_000;
}

/** Controls display telemetry only. Security subscriptions and scanner queues are independent. */
export function hardwarePollingPolicy(
  profile: OptimizationProfile,
  snapshot: HardwareSnapshot | null | undefined,
  now: number,
): { intervalMs: number; reason: PollingReason } {
  if (profile !== "automatic") return { intervalMs: PROFILE_INTERVALS[profile], reason: "profile" };
  const ram = snapshot?.ram;
  const cpu = snapshot?.cpu;
  const total = ram?.totalGb;
  if (typeof total === "number" && total > 0 && total <= 4) {
    return { intervalMs: PROFILE_INTERVALS["ultra-lite"], reason: "low-memory-capacity" };
  }
  const available = ram?.availableGb;
  if (currentReading(ram?.usageStatus, ram?.usageUpdatedAt, now) &&
      typeof available === "number" && available >= 0 && available <= 0.75) {
    return { intervalMs: PROFILE_INTERVALS.economical, reason: "low-available-memory" };
  }
  if (cpu && currentReading(cpu.usageStatus, cpu.usageUpdatedAt, now) && cpu.usage >= 90 && cpu.usage <= 100) {
    return { intervalMs: PROFILE_INTERVALS.economical, reason: "high-cpu-load" };
  }
  return { intervalMs: PROFILE_INTERVALS.balanced, reason: "normal" };
}
