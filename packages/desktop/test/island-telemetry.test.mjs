import assert from "node:assert/strict";
import test from "node:test";
import { islandSuspended, islandTelemetry } from "../src/island-telemetry.ts";

const now = Date.parse("2026-12-15T12:00:00Z");
const sampledAt = new Date(now).toISOString();
const hardware = {
  timestamp: sampledAt,
  cpu: { usage: 0, usageStatus: "available" },
  ram: { usagePercent: 31.7, usageStatus: "available" },
  gpu: { usagePercent: 37, usageStatus: "available" },
  disk: { readStatus: "ok", usagePercent: 44.6 },
  network: { readStatus: "available", rxSec: 0, txSec: 4096 },
};

test("the Island shows measured zero and keeps only display-safe aggregates", () => {
  const resources = {
    sampledAt,
    self: [
      { pid: 123, role: "interface", memoryMb: 51 },
      { pid: 456, role: "gpu", memoryMb: 34 },
      { pid: 789, role: "service", memoryMb: 240 },
    ],
  };
  assert.deepEqual(islandTelemetry(hardware, resources, now), {
    cpu: 0, ram: 32, gpu: 37, disk: 45, rx: 0, tx: 4096, interfaceMemory: 85,
  });
});

test("stale, unavailable and malformed hardware never becomes a current reading", () => {
  const readings = {
    ...hardware,
    cpu: { usage: 80, usageStatus: "stale" },
    ram: { usagePercent: -1, usageStatus: "available" },
    gpu: null,
    disk: { readStatus: "ok", usagePercent: 110 },
    network: { readStatus: "stale", rxSec: 50, txSec: 100 },
  };
  const unread = { cpu: null, ram: null, gpu: null, disk: null, rx: null, tx: null, interfaceMemory: null };
  assert.deepEqual(islandTelemetry(readings, undefined, now), unread);
  assert.deepEqual(islandTelemetry(hardware, undefined, now + 26_000), unread);
  assert.deepEqual(islandTelemetry(hardware, undefined, now - 1), unread);
});

test("partial and expired Electron process samples do not imply a total", () => {
  const resources = { sampledAt, self: [{ role: "interface", memoryMb: 88 }, { role: "utility", memoryMb: null }] };
  assert.equal(islandTelemetry(null, resources, now).interfaceMemory, null);
  assert.equal(islandTelemetry(null, { sampledAt, self: resources.self.slice(0, 1) }, now + 26_000).interfaceMemory, null);
});

test("the Island yields to a weak machine, Ultra Lite, GameMode or fullscreen", () => {
  const normal = { level: "normal", machine: { weak: false }, gameMode: { active: false } };
  assert.equal(islandSuspended(normal, false), false);
  assert.equal(islandSuspended(normal, true), true);
  assert.equal(islandSuspended(null, false), true);
  assert.equal(islandSuspended({ ...normal, machine: { weak: true } }, false), true);
  assert.equal(islandSuspended({ ...normal, level: "minimal" }, false), true);
  assert.equal(islandSuspended({ ...normal, gameMode: { active: true } }, false), true);
});
