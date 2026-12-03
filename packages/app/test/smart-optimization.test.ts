import { test } from "node:test";
import assert from "node:assert/strict";
import { hardwarePollingPolicy } from "../src/lib/smartOptimization";
import type { HardwareSnapshot } from "@cybersafe/shared-types";

const now = Date.parse("2026-12-03T17:00:00Z");
const fresh = new Date(now - 1000).toISOString();
const sample = (totalGb: number, cpuUsage: number, status: "available" | "stale", updatedAt = fresh) => ({
  cpu: { usage: cpuUsage, usageStatus: status, usageUpdatedAt: updatedAt },
  ram: { totalGb, availableGb: 2, usageStatus: status, usageUpdatedAt: updatedAt },
}) as HardwareSnapshot;

test("balanced remains the existing two-second cadence; only opt-in profiles slow telemetry", () => {
  assert.deepEqual(hardwarePollingPolicy("balanced", sample(2, 99, "available"), now), { intervalMs: 2000, reason: "profile" });
  assert.equal(hardwarePollingPolicy("economical", null, now).intervalMs, 6000);
  assert.equal(hardwarePollingPolicy("ultra-lite", null, now).intervalMs, 12000);
});

test("automatic distinguishes low capacity from current pressure and old or invalid samples", () => {
  assert.equal(hardwarePollingPolicy("automatic", sample(4, 0, "available"), now).reason, "low-memory-capacity");
  assert.deepEqual(hardwarePollingPolicy("automatic", sample(16, 95, "available"), now), { intervalMs: 6000, reason: "high-cpu-load" });
  const constrained = sample(16, 12, "available");
  constrained.ram.availableGb = 0.5;
  assert.equal(hardwarePollingPolicy("automatic", constrained, now).reason, "low-available-memory");
  assert.equal(hardwarePollingPolicy("automatic", sample(16, 95, "stale"), now).intervalMs, 2000);
  assert.equal(hardwarePollingPolicy("automatic", sample(16, 95, "available", new Date(now - 30_000).toISOString()), now).intervalMs, 2000);
  assert.equal(hardwarePollingPolicy("automatic", sample(16, 110, "available"), now).intervalMs, 2000);
  assert.equal(hardwarePollingPolicy("automatic", sample(16, 0, "available"), now).intervalMs, 2000);
});
