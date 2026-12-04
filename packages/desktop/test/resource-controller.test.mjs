import test from "node:test";
import assert from "node:assert/strict";
import { updatePressure, decideLevel, isWeakMachine, memoryBudget, INITIAL_MEMORY, cpuPercentBetween, gameModeUntil, priorityFor } from "../src/resource-controller.ts";

const hot = { cpuPercent: 95, availableRamFraction: 0.5, onBattery: false };
const calm = { cpuPercent: 20, availableRamFraction: 0.5, onBattery: false };
const mid = { cpuPercent: 70, availableRamFraction: 0.5, onBattery: false };

test("hysteresis: 3 hot samples to enter, 5 calm to leave, middle values keep the state", () => {
  let m = INITIAL_MEMORY;
  m = updatePressure(m, hot); m = updatePressure(m, hot); assert.equal(m.pressure, false);
  m = updatePressure(m, hot); assert.equal(m.pressure, true);
  for (let i = 0; i < 4; i++) m = updatePressure(m, calm);
  assert.equal(m.pressure, true);
  m = updatePressure(m, mid); // neither hot nor calm: resets the calm streak
  for (let i = 0; i < 4; i++) m = updatePressure(m, calm);
  assert.equal(m.pressure, true);
  m = updatePressure(m, calm); assert.equal(m.pressure, false);
});

test("a single spike never changes the level", () => {
  let m = INITIAL_MEMORY;
  m = updatePressure(m, hot); m = updatePressure(m, calm); m = updatePressure(m, hot); m = updatePressure(m, hot);
  assert.equal(m.pressure, false);
});

test("low free RAM counts as pressure", () => {
  let m = INITIAL_MEMORY;
  for (let i = 0; i < 3; i++) m = updatePressure(m, { cpuPercent: 10, availableRamFraction: 0.05, onBattery: false });
  assert.equal(m.pressure, true);
});

test("weak machine: ≤ 4 GB or ≤ 2 logical CPUs", () => {
  assert.equal(isWeakMachine(4, 8), true); assert.equal(isWeakMachine(16, 2), true); assert.equal(isWeakMachine(8, 4), false);
});

test("balanced is fixed except explicit game mode; automatic adapts", () => {
  assert.equal(decideLevel({ profile: "balanced", weak: true, pressure: true, gameMode: false, onBattery: true }).level, "normal");
  assert.equal(decideLevel({ profile: "balanced", weak: false, pressure: false, gameMode: true, onBattery: false }).level, "minimal");
  const a = decideLevel({ profile: "automatic", weak: true, pressure: false, gameMode: false, onBattery: null });
  assert.equal(a.level, "reduced"); assert.deepEqual(a.reasons, ["weak-machine"]);
  assert.equal(decideLevel({ profile: "ultra-lite", weak: false, pressure: false, gameMode: false, onBattery: false }).level, "minimal");
  assert.equal(decideLevel({ profile: "economical", weak: false, pressure: false, gameMode: false, onBattery: false }).level, "reduced");
});

test("priorities map one-to-one and never go above normal", () => {
  assert.deepEqual(["normal", "reduced", "minimal"].map(priorityFor), ["normal", "below-normal", "low"]);
});

test("cpu percent from cpu time deltas", () => {
  const t = (user, idle) => ({ model: "", speed: 0, times: { user, nice: 0, sys: 0, irq: 0, idle } });
  assert.equal(cpuPercentBetween([t(0, 0)], [t(75, 25)]), 75);
  assert.equal(cpuPercentBetween([], []), null);
});

test("game mode always ends: 15 min to 4 h, 0 turns it off", () => {
  assert.equal(gameModeUntil(0, 0), null);
  assert.equal(gameModeUntil(60, 0), new Date(3600e3).toISOString());
  for (const bad of [5, 241, -1, 1.5, "60", Infinity]) assert.throws(() => gameModeUntil(bad, 0));
});

test("Linux resource classification uses the actual process cap without changing physical RAM", () => {
  const GiB = 1024 ** 3;
  const limited = memoryBudget(15 * GiB, 10 * GiB, 2 * GiB, GiB / 4);
  assert.deepEqual(limited, { effectiveBytes: 2 * GiB, limitBytes: 2 * GiB, availableFraction: 0.125 });
  assert.equal(isWeakMachine(limited.effectiveBytes / GiB, 8), true);
  assert.equal(memoryBudget(15 * GiB, 10 * GiB, GiB, 0).availableFraction, 0);
  assert.equal(memoryBudget(15 * GiB, 10 * GiB, GiB, undefined).availableFraction, null);
  for (const limit of [undefined, 0, -1, Infinity, 15 * GiB, 30 * GiB]) {
    assert.deepEqual(memoryBudget(15 * GiB, 10 * GiB, limit, 0), { effectiveBytes: 15 * GiB, limitBytes: null, availableFraction: 2 / 3 });
  }
});

test("unknown memory headroom does not report recovery from pressure", () => {
  let state = { pressure: true, streak: 3 };
  for (let i = 0; i < 6; i++) state = updatePressure(state, { ...calm, availableRamFraction: null });
  assert.deepEqual(state, { pressure: true, streak: 0 });
});
