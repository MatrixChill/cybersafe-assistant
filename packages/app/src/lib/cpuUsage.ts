import type { HardwareSnapshot, TemperatureStatus } from "@cybersafe/shared-types";

/**
 * Uso de CPU honesto (TP-PAP-CPU-USAGE-TRUTH).
 *
 * O contrato mantém `cpu.usage: number` (compatibilidade source), mas passa a
 * trazer `usageStatus`/`usageUpdatedAt`. Uma leitura falhada nunca pode ser
 * apresentada como "0%": este helper centraliza a decisão — em vez de seis
 * guardas divergentes espalhadas pela UI e pelo assistente.
 *
 * - `available`  → valor atual (0 É válido: CPU ociosa é uma medição real);
 * - `stale`      → último valor bom, mas a poll mais recente falhou (mostrar
 *                  como "última leitura", não como "agora");
 * - `unavailable`→ sem leitura atual nem recente: não mostrar número nenhum.
 *
 * Snapshots antigos (sem `usageStatus`, ex. candidata anterior) são tratados
 * como `available` se o número for válido — o comportamento anterior mantém-se.
 */

export type CpuUsageState = "available" | "stale" | "unavailable";

export interface CpuUsageDisplay {
  state: CpuUsageState;
  /** Valor a apresentar; `null` quando não há leitura atual/recente. 0 é válido. */
  value: number | null;
  /** Texto pronto a apresentar (nunca inventa "0%"). */
  text: string;
  /** Explicação curta para `title`/hint. */
  hint: string | null;
  /** Instante ISO da última leitura boa, quando o snapshot o traz. */
  updatedAt: string | null;
}

type CpuUsageInput =
  | Pick<HardwareSnapshot["cpu"], "usage" | "usageStatus" | "usageUpdatedAt">
  | null
  | undefined;

function measuredUsage(cpu: CpuUsageInput): number | null {
  const usage = cpu?.usage;
  if (typeof usage !== "number" || !Number.isFinite(usage)) return null;
  if (usage < 0 || usage > 100) return null;
  return Math.round(usage);
}

export function cpuUsageDisplay(cpu: CpuUsageInput, language: "pt-PT" | "en" = "pt-PT"): CpuUsageDisplay {
  const L = (pt: string, en: string): string => (language === "en" ? en : pt);
  const value = measuredUsage(cpu);
  const status: TemperatureStatus | undefined = cpu?.usageStatus;
  const updatedAt = cpu?.usageUpdatedAt ?? null;

  if (value === null) {
    return {
      state: "unavailable",
      value: null,
      text: L("Sem leitura", "No reading"),
      hint: L("A utilização de CPU não foi medida nesta leitura.", "CPU usage was not measured in this reading."),
      updatedAt,
    };
  }

  if (status === "unavailable" || status === "error") {
    return {
      state: "unavailable",
      value: null,
      text: L("Sem leitura", "No reading"),
      hint: updatedAt
        ? L("A leitura de utilização de CPU expirou; o último valor medido já não é atual.", "The CPU usage reading expired; the last measured value is no longer current.")
        : L("Ainda sem leitura de utilização de CPU.", "No CPU usage reading yet."),
      updatedAt,
    };
  }

  if (status === "stale") {
    return {
      state: "stale",
      value,
      text: `${value}% (${L("última leitura", "last reading")})`,
      hint: L("A medição mais recente falhou; este é o último valor válido.", "The latest measurement failed; this is the last valid value."),
      updatedAt,
    };
  }

  return { state: "available", value, text: `${value}%`, hint: null, updatedAt };
}

/**
 * Valor para narrativa/telemetria (assistente, contexto da IA, amostras).
 * Só uma medição ATUAL entra: um valor `stale`/`unavailable` vira `null`, para
 * não ser lido como "agora" nem injetar telemetria inventada.
 */
export function cpuUsageForNarrative(cpu: CpuUsageInput): number | null {
  const display = cpuUsageDisplay(cpu);
  return display.state === "available" ? display.value : null;
}
