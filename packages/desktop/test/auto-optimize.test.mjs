import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { autoTempIntervalMs, runOptimization, sanitizePolicy, readAutoState, writeAutoState, EMPTY_STATE, DEFAULT_POLICY } from "../src/auto-optimize.ts";

const BAL = "381b4222-f694-41f0-9685-ff5bb260df2e";
const HP = "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c";
const plans = [{ guid: BAL, name: "Equilibrado", kind: "balanced" }, { guid: HP, name: "Alto desempenho", kind: "high-performance" }, { guid: "a1841308-3541-4fab-bc81-f71556f20b4a", name: "Poupança", kind: "power-saver" }];
const NOW = new Date("2026-12-03T12:00:00Z");

function deps(over = {}) {
  const calls = { clean: 0, set: [] };
  let active = over.active ?? HP;
  const d = {
    now: () => NOW,
    platform: "win32",
    planTemp: async () => ({ id: "p", eligibleBytes: over.bytes ?? 200 * 1048576, eligibleFiles: 10, files: [] }),
    cleanTemp: async () => { calls.clean += 1; return { movedFiles: 9, movedBytes: 190 * 1048576, changedSkipped: 1, failed: 0 }; },
    readPower: async () => ({ plans, activeGuid: active, onBattery: over.onBattery ?? false,
      recommendation: (over.onBattery && active === HP) ? { guid: BAL, reason: "on-battery-high-performance" } : null }),
    setPower: async (g) => { calls.set.push(g); const prev = active; active = g; return { previousGuid: prev, activeGuid: g }; },
    idleSeconds: () => over.idle ?? 0,
  };
  return { d, calls };
}
const withPolicy = (p, extra = {}) => ({ ...EMPTY_STATE, policy: { ...DEFAULT_POLICY, ...p }, ...extra });

test("nothing authorised: nothing runs, and the manual report says why", async () => {
  const { d, calls } = deps({ onBattery: true });
  const { report } = await runOptimization(EMPTY_STATE, "manual", d);
  assert.equal(calls.clean, 0); assert.deepEqual(calls.set, []);
  assert.ok(report.steps.every((s) => s.status === "skipped" && /Não autorizado/.test(s.detail)));
});

test("manual run cleans temp and reports identified vs moved, never 'freed'", async () => {
  const { d, calls } = deps();
  const { report, state } = await runOptimization(withPolicy({ tempCleanup: true }), "manual", d);
  assert.equal(calls.clean, 1);
  const step = report.steps.find((s) => s.action === "temp-cleanup");
  assert.equal(step.status, "done");
  assert.equal(step.measured.identifiedBytes, 200 * 1048576);
  assert.equal(step.measured.movedToRecycleBinBytes, 190 * 1048576);
  assert.match(step.detail, /Reciclagem/);
  assert.equal(state.lastTempCleanupAt, NOW.toISOString());
});

test("automatic temp cleanup waits for idle and runs at most once a day", async () => {
  let r = await runOptimization(withPolicy({ automatic: true, tempCleanup: true }), "automatic", deps({ idle: 10 }).d);
  assert.match(r.report.steps[0].detail, /a ser usado/);
  r = await runOptimization(withPolicy({ automatic: true, tempCleanup: true }, { lastTempCleanupAt: new Date(NOW - 3600e3).toISOString() }), "automatic", deps({ idle: 900 }).d);
  assert.match(r.report.steps[0].detail, /24 horas/);
  const { d, calls } = deps({ idle: 900 });
  await runOptimization(withPolicy({ automatic: true, tempCleanup: true }), "automatic", d);
  assert.equal(calls.clean, 1);
});

test("too little to clean is skipped", async () => {
  const { d, calls } = deps({ bytes: 1024 });
  const { report } = await runOptimization(withPolicy({ tempCleanup: true }), "manual", d);
  assert.equal(calls.clean, 0); assert.equal(report.steps[0].status, "skipped");
});

test("battery switches high-performance to balanced and AC restores the previous plan", async () => {
  const a = deps({ onBattery: true });
  const r1 = await runOptimization(withPolicy({ powerOnBattery: true }), "power-event", a.d);
  assert.deepEqual(a.calls.set, [BAL]);
  assert.deepEqual(r1.state.batterySwitch.previousGuid, HP);
  const b = deps({ onBattery: false, active: BAL });
  const r2 = await runOptimization(r1.state, "power-event", b.d);
  assert.deepEqual(b.calls.set, [HP]);
  assert.equal(r2.state.batterySwitch, null);
  assert.equal(r2.report.steps[0].action, "power-restore");
});

test("if the user changed plans meanwhile, AC does not override their choice", async () => {
  const st = withPolicy({ powerOnBattery: true }, { batterySwitch: { previousGuid: HP, setGuid: BAL, at: NOW.toISOString() } });
  const { d, calls } = deps({ onBattery: false, active: "a1841308-3541-4fab-bc81-f71556f20b4a" });
  const r = await runOptimization(st, "power-event", d);
  assert.deepEqual(calls.set, []); assert.equal(r.state.batterySwitch, null);
});

test("balanced on AC: no evidence, no change", async () => {
  const { d, calls } = deps({ active: BAL });
  await runOptimization(withPolicy({ powerOnBattery: true }), "automatic", d);
  assert.deepEqual(calls.set, []);
});

test("failures become steps, never exceptions", async () => {
  const { d } = deps();
  d.planTemp = async () => { throw new Error("disco"); };
  const { report } = await runOptimization(withPolicy({ tempCleanup: true }), "manual", d);
  assert.equal(report.steps[0].status, "failed");
});

test("policy validation rejects anything but the three booleans", () => {
  assert.throws(() => sanitizePolicy({ automatic: true, tempCleanup: true, powerOnBattery: "yes" }));
  assert.throws(() => sanitizePolicy({ automatic: true, tempCleanup: true, powerOnBattery: true, killProcesses: true }));
  assert.throws(() => sanitizePolicy(null));
  assert.equal(sanitizePolicy({ automatic: false, tempCleanup: true, powerOnBattery: false }).tempCleanup, true);
});

test("state file: corrupt → nothing authorised; round trip keeps policy", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cs-auto-"));
  const f = path.join(dir, "s.json");
  fs.writeFileSync(f, "{not json");
  assert.deepEqual(readAutoState(f).policy, DEFAULT_POLICY);
  fs.writeFileSync(f, JSON.stringify({ policy: { automatic: "x" }, batterySwitch: { previousGuid: "../x", setGuid: BAL, at: "t" } }));
  const bad = readAutoState(f);
  assert.equal(bad.policy.automatic, false); assert.equal(bad.batterySwitch, null);
  writeAutoState(f, withPolicy({ tempCleanup: true }));
  assert.equal(readAutoState(f).policy.tempCleanup, true);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("adapts: low-yield automatic checks back off (24h→2d→4d→8d) and a useful clean resets", async () => {
  assert.deepEqual([0, 1, 2, 3, 9].map((n) => autoTempIntervalMs(n) / 864e5), [1, 2, 4, 8, 8]);
  const low = deps({ idle: 900, bytes: 1048576 });
  let r = await runOptimization(withPolicy({ automatic: true, tempCleanup: true }), "automatic", low.d);
  assert.equal(r.state.tempLowYieldStreak, 1);
  assert.equal(r.state.lastTempCleanupAt, NOW.toISOString(), "a low-yield check still counts, so the temp dir is not rescanned every tick");
  const thirtyHoursAgo = new Date(NOW - 30 * 3600e3).toISOString();
  r = await runOptimization(withPolicy({ automatic: true, tempCleanup: true }, { lastTempCleanupAt: thirtyHoursAgo, tempLowYieldStreak: 1 }), "automatic", deps({ idle: 900 }).d);
  assert.match(r.report.steps[0].detail, /2 dias/);
  const good = deps({ idle: 900 });
  r = await runOptimization(withPolicy({ automatic: true, tempCleanup: true }, { lastTempCleanupAt: thirtyHoursAgo, tempLowYieldStreak: 0 }), "automatic", good.d);
  assert.equal(good.calls.clean, 1);
  assert.equal(r.state.tempLowYieldStreak, 0);
});
