import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePlanList, readPowerPlans, setPowerPlan, recommendPlan, plausibleTemp } from "../src/power-plan.ts";

const LIST = `Esquemas de Energia Existentes (* Ativos)
-----------------------------------
GUID do Esquema de Energia: 09153034-1066-4b0b-b21c-e9758ea36bd5  (Desempenho Máximo)
GUID do Esquema de Energia: 381b4222-f694-41f0-9685-ff5bb260df2e  (Equilibrado) *
GUID do Esquema de Energia: 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c  (Alto desempenho)
GUID do Esquema de Energia: a1841308-3541-4fab-bc81-f71556f20b4a  (Economia de energia)
GUID do Esquema de Energia: 381b4222-f694-41f0-9685-ff5bb260df2e  (Equilibrado)`;

test("parses a localized list by GUID, marks the active plan and drops the duplicate line", () => {
  const { plans, activeGuid } = parsePlanList(LIST);
  assert.equal(activeGuid, "381b4222-f694-41f0-9685-ff5bb260df2e");
  assert.equal(plans.length, 4);
  assert.deepEqual(plans.map((p) => p.kind), ["ultimate", "balanced", "high-performance", "power-saver"]);
});

test("recommends Balanced only when on battery with a high-performance plan", () => {
  const { plans } = parsePlanList(LIST);
  const high = "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c";
  assert.deepEqual(recommendPlan(plans, high, true), { guid: "381b4222-f694-41f0-9685-ff5bb260df2e", reason: "on-battery-high-performance" });
  assert.equal(recommendPlan(plans, high, false), null);
  assert.equal(recommendPlan(plans, high, null), null, "unknown battery state never triggers advice");
  assert.equal(recommendPlan(plans, "381b4222-f694-41f0-9685-ff5bb260df2e", true), null);
});

test("switching calls powercfg with the GUID only and verifies the active plan", async () => {
  const calls = [];
  const target = "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c";
  const run = async (args) => {
    calls.push(args);
    if (args[0] === "/getactivescheme") return `GUID do Esquema de Energia: ${target}  (Alto desempenho)`;
    return args[0] === "/list" ? LIST : "";
  };
  const r = await setPowerPlan(target.toUpperCase(), run);
  assert.equal(r.previousGuid, "381b4222-f694-41f0-9685-ff5bb260df2e");
  assert.equal(r.activeGuid, target);
  assert.deepEqual(calls[1], ["/setactive", target]);
});

test("switching refuses bad input, unknown plans and an unconfirmed change", async () => {
  const run = async (args) => (args[0] === "/list" ? LIST : args[0] === "/getactivescheme" ? "GUID: 381b4222-f694-41f0-9685-ff5bb260df2e" : "");
  await assert.rejects(setPowerPlan("381b4222 & del *", run), /inválido/);
  await assert.rejects(setPowerPlan("11111111-2222-3333-4444-555555555555", run), /já não existe/);
  await assert.rejects(setPowerPlan("8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c", run), /não confirmou/);
  const state = await readPowerPlans(null, run);
  assert.equal(state.plans.length, 4);
});

test("heat advice needs a plausible reading at or above 90 °C and an aggressive plan", () => {
  const { plans } = parsePlanList(LIST);
  const high = "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c";
  assert.equal(recommendPlan(plans, high, false, 92)?.reason, "hot-cpu-high-performance");
  assert.equal(recommendPlan(plans, high, false, 70), null);
  assert.equal(recommendPlan(plans, "381b4222-f694-41f0-9685-ff5bb260df2e", false, 99), null, "never pushes away from Balanced");
  assert.equal(plausibleTemp(0), null);
  assert.equal(plausibleTemp(400), null);
  assert.equal(plausibleTemp("95"), null);
  assert.equal(plausibleTemp(95), 95);
});
