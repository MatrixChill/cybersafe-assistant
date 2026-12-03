import { execFile } from "node:child_process";
import type { PowerPlan, PowerPlanState } from "@cybersafe/shared-types";

/**
 * Windows power plans through powercfg, the official tool. Plans are identified
 * by GUID (names are localized); a switch is only accepted for a GUID that a
 * fresh listing contains, and it is verified by reading the active plan back.
 * The previous plan is returned so the change can be undone.
 */

const GUID = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;

const KNOWN: Record<string, PowerPlan["kind"]> = {
  "381b4222-f694-41f0-9685-ff5bb260df2e": "balanced",
  "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c": "high-performance",
  "a1841308-3541-4fab-bc81-f71556f20b4a": "power-saver",
  "e9a42b02-d5df-448d-aa00-03f14749eb61": "ultimate",
};

export type Runner = (args: string[]) => Promise<string>;

export const runPowercfg: Runner = (args) => new Promise((resolve, reject) => {
  // Only the fixed "/list" goes through cmd, to switch the console to UTF-8 so localized
  // names survive. Anything carrying a GUID calls powercfg directly, without a shell.
  const viaCmd = args.length === 1 && args[0] === "/list";
  const [file, argv] = viaCmd
    ? ["cmd.exe", ["/d", "/s", "/c", "chcp 65001>nul & powercfg.exe /list"]]
    : ["powercfg.exe", args];
  execFile(file, argv, { windowsHide: true, timeout: 15_000, encoding: "utf8" },
    (err, stdout) => (err ? reject(err) : resolve(String(stdout))));
});

export function parsePlanList(text: string): { plans: PowerPlan[]; activeGuid: string | null } {
  const plans: PowerPlan[] = [];
  let activeGuid: string | null = null;
  const seen = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const m = GUID.exec(line);
    if (!m) continue;
    const guid = m[1].toLowerCase();
    const name = /\(([^)]*)\)/.exec(line.slice(m.index + guid.length))?.[1]?.trim() ?? guid;
    const active = /\*\s*$/.test(line);
    if (active) activeGuid = guid;
    if (seen.has(guid)) continue; // some builds print the active plan twice
    seen.add(guid);
    plans.push({ guid, name, kind: KNOWN[guid] ?? (/m[aá]xim|ultimate/i.test(name) ? "ultimate" : "custom") });
  }
  return { plans, activeGuid };
}

export function recommendPlan(plans: PowerPlan[], activeGuid: string | null, onBattery: boolean | null): PowerPlanState["recommendation"] {
  const active = plans.find((p) => p.guid === activeGuid);
  const balanced = plans.find((p) => p.kind === "balanced");
  if (!active || !balanced) return null;
  if (onBattery === true && (active.kind === "high-performance" || active.kind === "ultimate")) {
    return { guid: balanced.guid, reason: "on-battery-high-performance" };
  }
  return null;
}

export async function readPowerPlans(onBattery: boolean | null, run: Runner = runPowercfg): Promise<PowerPlanState> {
  const { plans, activeGuid } = parsePlanList(await run(["/list"]));
  return { plans, activeGuid, onBattery, recommendation: recommendPlan(plans, activeGuid, onBattery) };
}

export async function setPowerPlan(guid: unknown, run: Runner = runPowercfg): Promise<{ previousGuid: string | null; activeGuid: string }> {
  if (typeof guid !== "string" || !GUID.test(guid) || guid.length !== 36) throw new Error("Plano de energia inválido.");
  const wanted = guid.toLowerCase();
  const { plans, activeGuid } = parsePlanList(await run(["/list"]));
  if (!plans.some((p) => p.guid === wanted)) throw new Error("Esse plano já não existe neste computador.");
  if (activeGuid === wanted) return { previousGuid: activeGuid, activeGuid: wanted };
  await run(["/setactive", wanted]);
  const after = GUID.exec(await run(["/getactivescheme"]))?.[1]?.toLowerCase();
  if (after !== wanted) throw new Error("O Windows não confirmou a mudança de plano.");
  return { previousGuid: activeGuid, activeGuid: wanted };
}
