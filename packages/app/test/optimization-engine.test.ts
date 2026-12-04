import { test } from "node:test";
import assert from "node:assert/strict";
import { analyseComputer, findingPriority, THRESHOLDS } from "../src/lib/optimizationEngine";

const NOW = Date.parse("2026-12-03T12:00:00Z");
const at = new Date(NOW - 2000).toISOString();

function hw(over: Record<string, unknown> = {}) {
  return {
    ram: { totalGb: 16, availableGb: 8, usageStatus: "available", usageUpdatedAt: at },
    cpu: { usage: 20, usageStatus: "available", usageUpdatedAt: at },
    disk: { readStatus: "ok", volumes: [{ mount: "C:", totalGb: 500, freeGb: 200, usedGb: 300, usagePercent: 60, readOnly: false }], physical: [] },
    ...over,
  } as any;
}
const procs = [
  { pid: 100, name: "chrome.exe", cpu: 50, memoryMb: 3000 },
  { pid: 4, name: "System", cpu: 99, memoryMb: 9999 },
  { pid: 200, name: "game.exe", cpu: 40, memoryMb: 5000 },
] as any;

const base = { processes: procs, startup: [], tempPlan: { eligibleFiles: 0, eligibleBytes: 0, minAgeDays: 7, truncated: false } as any, power: null, now: NOW };

test("a healthy computer gives no findings and full coverage", () => {
  const r = analyseComputer({ ...base, hardware: hw() });
  assert.deepEqual(r.findings, []);
  assert.deepEqual(r.notMeasured, []);
});

test("memory pressure is measured, names the top processes and never proposes killing them", () => {
  const r = analyseComputer({ ...base, hardware: hw({ ram: { totalGb: 8, availableGb: 0.6, usageStatus: "available", usageUpdatedAt: at } }) });
  const f = r.findings.find((x) => x.id === "memory-pressure")!;
  assert.match(f.evidence, /0,6 GB livres de 8,0 GB/);
  assert.match(f.recommendation, /game\.exe.*chrome\.exe/);
  assert.doesNotMatch(f.recommendation, /System/, "system PID 4 excluded");
  assert.equal(f.action, "close-apps");
  assert.equal(f.risk, "none");
});

test("stale or missing readings are reported as not measured, not as findings", () => {
  const stale = new Date(NOW - 60_000).toISOString();
  const r = analyseComputer({ ...base, hardware: hw({
    ram: { totalGb: 8, availableGb: 0.1, usageStatus: "available", usageUpdatedAt: stale },
    cpu: { usage: 100, usageStatus: "unavailable", usageUpdatedAt: at },
  }), tempPlan: null, startup: null });
  assert.equal(r.findings.length, 0);
  assert.deepEqual(r.notMeasured, ["memória", "processador", "ficheiros temporários", "programas de arranque"]);
});

test("low disk, big temp folder, many startup apps and power advice become confirmable findings", () => {
  const startup = Array.from({ length: THRESHOLDS.manyStartupApps }, (_, i) => ({ id: `user-run:${i}`, enabled: true, canToggle: true })) as any;
  const r = analyseComputer({
    ...base,
    hardware: hw({ cpu: { usage: 95, usageStatus: "available", usageUpdatedAt: at },
      disk: { readStatus: "ok", volumes: [{ mount: "C:", totalGb: 256, freeGb: 8, readOnly: false }], physical: [] } }),
    tempPlan: { eligibleFiles: 2000, eligibleBytes: 1.7 * 1024 ** 3, minAgeDays: 7, truncated: true } as any,
    startup,
    power: { plans: [], activeGuid: null, onBattery: true, recommendation: { guid: "x", reason: "on-battery-high-performance" } },
  });
  const ids = r.findings.map((f) => f.id);
  assert.deepEqual(ids.slice(0, 2).sort(), ["cpu-load", "disk-space:C:"], "attention first");
  assert.ok(ids.includes("temp-files") && ids.includes("startup-many") && ids.includes("power-plan"));
  for (const f of r.findings.filter((x) => x.action !== "close-apps")) assert.equal(f.needsConfirmation, true, f.id);
  assert.match(r.findings.find((f) => f.id === "temp-files")!.evidence, /análise parcial/);
});

test("findingPriority: attention first, then actionable, then lower risk", () => {
  const order = [
    { severity: "info", risk: "none", action: "none" },
    { severity: "attention", risk: "medium", action: "close-apps" },
    { severity: "info", risk: "low", action: "power-plan" },
    { severity: "attention", risk: "none", action: "temp-cleanup" },
  ] as const;
  const sorted = [...order].sort((a, b) => findingPriority(b) - findingPriority(a));
  assert.deepEqual(sorted.map((f) => `${f.severity}/${f.action}`), ["attention/temp-cleanup", "attention/close-apps", "info/power-plan", "info/none"]);
});

test("tiny system partitions (System Reserved, EFI, recovery) never raise a low-space finding", () => {
  const volumes = [
    { mount: "C:", totalGb: 500, freeGb: 200, usedGb: 300, usagePercent: 60, readOnly: false },
    { mount: "D:", totalGb: 0.05, freeGb: 0.018, usedGb: 0.032, usagePercent: 64, readOnly: false },
  ];
  const r = analyseComputer({ ...base, hardware: hw({ disk: { readStatus: "ok", volumes, physical: [] } }) });
  assert.equal(r.findings.find((f) => f.id === "disk-space:D:"), undefined);
});

test("a small but real data volume that is nearly full is still reported", () => {
  const volumes = [{ mount: "E:", totalGb: 32, freeGb: 1, usedGb: 31, usagePercent: 97, readOnly: false }];
  const r = analyseComputer({ ...base, hardware: hw({ disk: { readStatus: "ok", volumes, physical: [] } }) });
  assert.ok(r.findings.find((f) => f.id === "disk-space:E:"));
});
