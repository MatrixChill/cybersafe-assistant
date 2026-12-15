/**
 * Smart Optimization — analysis engine.
 *
 * Pure and deterministic: the same measurements always give the same findings,
 * so every finding can be explained and tested. It only reads measurements the
 * app already has (hardware snapshot, process list, startup list, temp-file
 * plan, power plans) and never changes anything. Actions it proposes are
 * executed by the desktop main process, which re-validates them.
 *
 * Rules:
 *  - A finding needs a current, measured value. Missing or stale data produces
 *    an "unknown" coverage note, never a guess.
 *  - Severity comes from the measurement against a documented threshold.
 *  - Process findings are informational: the engine never proposes killing a process.
 */

import type {
  HardwareSnapshot, PowerPlanState, ProcessSnapshot, StartupApp, TempCleanupPlan,
} from "@cybersafe/shared-types";

export type FindingSeverity = "attention" | "info";
export type FindingAction = "temp-cleanup" | "startup-review" | "power-plan" | "close-apps" | "none";
export type FindingRisk = "none" | "low" | "medium";

export interface OptimizationFinding {
  id: string;
  severity: FindingSeverity;
  title: string;
  /** Measured evidence, with the number that triggered the rule. */
  evidence: string;
  /** What we suggest, in plain words. */
  recommendation: string;
  action: FindingAction;
  risk: FindingRisk;
  /** Whether running it needs an explicit confirmation from the user. */
  needsConfirmation: boolean;
}

export interface OptimizationInputs {
  /** Idioma do texto apresentado; omissão = PT-PT. Não altera a análise. */
  language?: "pt-PT" | "en";
  hardware: HardwareSnapshot | null;
  processes: ProcessSnapshot[];
  startup: StartupApp[] | null;
  tempPlan: TempCleanupPlan | null;
  power: PowerPlanState | null;
  now: number;
}

export interface OptimizationReport {
  findings: OptimizationFinding[];
  /** Areas the engine could not judge because data was missing or stale. */
  notMeasured: string[];
}

/**
 * Priority = benefit minus risk. Attention beats info; among equals, an action
 * the app can run (and undo) beats advice, and lower risk goes first. Stable sort
 * keeps rule order for ties.
 */
export function findingPriority(f: Pick<OptimizationFinding, "severity" | "risk" | "action">): number {
  const benefit = f.severity === "attention" ? 100 : 10;
  const actionable = f.action === "none" ? 0 : 5;
  const risk = f.risk === "medium" ? 4 : f.risk === "low" ? 1 : 0;
  return benefit + actionable - risk;
}

export const THRESHOLDS = {
  lowAvailableRamFraction: 0.1,
  lowAvailableRamGb: 1,
  highCpuPercent: 90,
  lowDiskFreeFraction: 0.1,
  lowDiskFreeGb: 10,
  /** Below this size a volume is a system/EFI/recovery partition the user does not manage. */
  minManagedVolumeGb: 4,
  tempBytesWorthCleaning: 500 * 1024 * 1024,
  manyStartupApps: 6,
  topProcesses: 3,
  freshMs: 15_000,
} as const;

function fresh(status: unknown, at: unknown, now: number): boolean {
  if (status !== "available" || typeof at !== "string") return false;
  const age = now - Date.parse(at);
  return age >= 0 && age <= THRESHOLDS.freshMs;
}

const gb = (v: number) => `${v.toFixed(1).replace(".", ",")} GB`;
const mb = (bytes: number) => `${Math.round(bytes / 1048576)} MB`;

function topBy(processes: ProcessSnapshot[], key: "memoryMb" | "cpu"): ProcessSnapshot[] {
  return [...processes]
    .filter((p) => Number.isFinite(p[key]) && p[key] > 0 && p.pid > 4)
    .sort((a, b) => b[key] - a[key])
    .slice(0, THRESHOLDS.topProcesses);
}

export function analyseComputer(input: OptimizationInputs): OptimizationReport {
  const findings: OptimizationFinding[] = [];
  const notMeasured: string[] = [];
  const L = (pt: string, en: string): string => (input.language === "en" ? en : pt);
  const { hardware: hw, now } = input;

  // Memory pressure
  const ram = hw?.ram;
  if (ram && fresh(ram.usageStatus, ram.usageUpdatedAt, now) && typeof ram.availableGb === "number" && typeof ram.totalGb === "number" && ram.totalGb > 0) {
    const fraction = ram.availableGb / ram.totalGb;
    if (fraction <= THRESHOLDS.lowAvailableRamFraction || ram.availableGb <= THRESHOLDS.lowAvailableRamGb) {
      const top = topBy(input.processes, "memoryMb").map((p) => `${p.name} (${Math.round(p.memoryMb)} MB)`);
      findings.push({
        id: "memory-pressure",
        severity: "attention",
        title: L("Pouca memória disponível", "Low available memory"),
        evidence: L(`${gb(ram.availableGb)} livres de ${gb(ram.totalGb)} (${Math.round(fraction * 100)} %).`, `${gb(ram.availableGb)} free of ${gb(ram.totalGb)} (${Math.round(fraction * 100)} %).`),
        recommendation: top.length
          ? L(`Fecha programas que não estejas a usar. Os que mais memória usam agora: ${top.join(", ")}.`, `Close programs you are not using. Using the most memory right now: ${top.join(", ")}.`)
          : L("Fecha programas que não estejas a usar.", "Close programs you are not using."),
        action: "close-apps",
        risk: "none",
        needsConfirmation: false,
      });
    }
  } else {
    notMeasured.push(L("memória", "memory"));
  }

  // CPU load
  const cpu = hw?.cpu;
  if (cpu && fresh(cpu.usageStatus, cpu.usageUpdatedAt, now) && typeof cpu.usage === "number") {
    if (cpu.usage >= THRESHOLDS.highCpuPercent) {
      const top = topBy(input.processes, "cpu").map((p) => `${p.name} (${Math.round(p.cpu)} %)`);
      findings.push({
        id: "cpu-load",
        severity: "attention",
        title: L("Processador muito ocupado", "Processor very busy"),
        evidence: L(`Utilização atual de ${Math.round(cpu.usage)} %.`, `Current usage ${Math.round(cpu.usage)} %.`),
        recommendation: top.length ? L(`Mais ativos agora: ${top.join(", ")}. Se não reconheces algum, analisa-o no Monitor.`, `Most active right now: ${top.join(", ")}. If you do not recognise one, check it in Monitor.`) : L("Verifica que programas estão ativos no Monitor.", "Check which programs are active in Monitor."),
        action: "close-apps",
        risk: "none",
        needsConfirmation: false,
      });
    }
  } else {
    notMeasured.push(L("processador", "processor"));
  }

  // Disk space
  const volumes = hw?.disk?.readStatus === "ok" ? hw.disk.volumes : null;
  if (volumes) {
    for (const v of volumes) {
      if (v.readOnly || !(v.totalGb >= THRESHOLDS.minManagedVolumeGb)) continue;
      const freeFraction = v.freeGb / v.totalGb;
      if (freeFraction <= THRESHOLDS.lowDiskFreeFraction || v.freeGb <= THRESHOLDS.lowDiskFreeGb) {
        findings.push({
          id: `disk-space:${v.mount}`,
          severity: "attention",
          title: L(`Pouco espaço em ${v.mount}`, `Low space on ${v.mount}`),
          evidence: L(`${gb(v.freeGb)} livres de ${gb(v.totalGb)} (${Math.round(freeFraction * 100)} %).`, `${gb(v.freeGb)} free of ${gb(v.totalGb)} (${Math.round(freeFraction * 100)} %).`),
          recommendation: L("Liberta espaço: começa pelos ficheiros temporários antigos e esvazia a Reciclagem.", "Free up space: start with old temporary files and empty the Recycle Bin."),
          action: "temp-cleanup",
          risk: "low",
          needsConfirmation: true,
        });
      }
    }
  } else {
    notMeasured.push(L("espaço em disco", "disk space"));
  }

  // Physical disk health (read-only signal)
  for (const d of hw?.disk?.physical ?? []) {
    if (d.healthStatus === "warning" || d.healthStatus === "unhealthy") {
      findings.push({
        id: `disk-health:${d.deviceId}`,
        severity: "attention",
        title: L(`O Windows reporta um problema no disco ${d.model}`, `Windows reports a problem with disk ${d.model}`),
        evidence: L(`Estado de saúde: ${d.healthStatus}.`, `Health status: ${d.healthStatus}.`),
        recommendation: L("Faz uma cópia de segurança dos teus ficheiros importantes. Nenhuma limpeza resolve um disco em falha.", "Back up your important files. No cleanup fixes a failing disk."),
        action: "none",
        risk: "none",
        needsConfirmation: false,
      });
    }
  }

  // Temporary files
  if (input.tempPlan) {
    if (input.tempPlan.eligibleBytes >= THRESHOLDS.tempBytesWorthCleaning) {
      findings.push({
        id: "temp-files",
        severity: "info",
        title: L("Ficheiros temporários antigos", "Old temporary files"),
        evidence: L(`${input.tempPlan.eligibleFiles} ficheiros com mais de ${input.tempPlan.minAgeDays} dias, ${mb(input.tempPlan.eligibleBytes)}${input.tempPlan.truncated ? " (análise parcial; há mais)" : ""}.`, `${input.tempPlan.eligibleFiles} files older than ${input.tempPlan.minAgeDays} days, ${mb(input.tempPlan.eligibleBytes)}${input.tempPlan.truncated ? " (partial analysis; there are more)" : ""}.`),
        recommendation: L("Mover para a Reciclagem. Podes repô-los a partir dela.", "Move them to the Recycle Bin. You can restore them from there."),
        action: "temp-cleanup",
        risk: "low",
        needsConfirmation: true,
      });
    }
  } else {
    notMeasured.push(L("ficheiros temporários", "temporary files"));
  }

  // Startup programs
  if (input.startup) {
    const enabledToggleable = input.startup.filter((a) => a.enabled && a.canToggle);
    if (enabledToggleable.length >= THRESHOLDS.manyStartupApps) {
      findings.push({
        id: "startup-many",
        severity: "info",
        title: L("Muitos programas a iniciar com o Windows", "Many programs start with Windows"),
        evidence: L(`${enabledToggleable.length} programas da tua conta iniciam automaticamente.`, `${enabledToggleable.length} programs in your account start automatically.`),
        recommendation: L("Revê a lista e desativa os que não precisas logo ao iniciar sessão. Podes reativá-los.", "Review the list and turn off the ones you do not need at sign-in. You can turn them back on."),
        action: "startup-review",
        risk: "low",
        needsConfirmation: true,
      });
    }
  } else {
    notMeasured.push(L("programas de arranque", "startup programs"));
  }

  // Power plan
  if (input.power?.recommendation) {
    findings.push({
      id: "power-plan",
      severity: "info",
      title: L("Plano de energia", "Power plan"),
      evidence: input.power.recommendation.reason === "on-battery-high-performance"
        ? L("A usar bateria com um plano de alto desempenho.", "On battery with a high-performance plan.")
        : L("Processador quente com um plano de alto desempenho.", "Processor running hot with a high-performance plan."),
      recommendation: L("Mudar para o plano Equilibrado. Podes repor o anterior.", "Switch to the Balanced plan. You can restore the previous one."),
      action: "power-plan",
      risk: "low",
      needsConfirmation: true,
    });
  }

  findings.sort((a, b) => findingPriority(b) - findingPriority(a));
  return { findings, notMeasured };
}
