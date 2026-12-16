// Cartão de bateria da visão Simples do PC Center.
//
// Contrato (CONTRATO_ESTAVEL_BATTERY, OpenCode):
// - `battery.status?`: present | absent | unavailable | error. Opcional: snapshots
//   antigos não o trazem e seguem o caminho legado abaixo.
//   · present     → leitura boa; percent 0 é REAL.
//   · absent      → ausência comprovada; é o único caso em que «Sem bateria» é verdade.
//   · unavailable → sem leitura atual (>60 s).
//   · error       → o provider falhou sem leitura boa.
//   error e unavailable NUNCA se mostram como «sem bateria».
// - `timeRemaining` null, 0 ou implausível → «Estimativa indisponível», nunca «0 min» nem «216 h».
// - `updatedAt?` (ISO, 3.º argumento de batteryDisplay) só serve para a idade da nota; `source?` dá a linha de origem (só fontes Linux conhecidas).
// - Legado (sem status): `hasBattery`/`percent` não decidem sozinhos. hasBattery:false
//   é «Sem bateria ou sem leitura»; percent 0 com hasBattery:true não é medição.
//
// `status`, `updatedAt` e `source` estão em `shared-types` (C2, OpenCode).

import type { HardwareSnapshot } from "@cybersafe/shared-types";
import { plausibleBatteryMinutes } from "@cybersafe/shared-types";
import { resolveSurfaceDataOrigin, type SurfaceDataOrigin } from "./dashboardUsage";

type Battery = HardwareSnapshot["battery"];

/** Origem usada pelo PC Center. DEMO nunca chega aqui (fontes DEMO só no harness). */
export type BatteryOrigin = Exclude<SurfaceDataOrigin, "DEMO">;

export interface BatteryDisplay {
  origin: BatteryOrigin;
  /** Marca explícita quando a leitura é a última guardada (CACHED). */
  originText: string | null;
  /** Nota honesta da origem: LIVE/CACHED são leituras do serviço; a idade só existe com timestamp válido. */
  snapshotNote: string | null;
  /** Título curto do estado. */
  label: string;
  /** Explicação discreta. */
  hint: string | null;
  /** Percentagem só quando finita e entre 0 e 100 (0 só é válido com status present). */
  percent: number | null;
  percentText: string | null;
  chargingText: string | null;
  /**
   * Autonomia a descarregar. «Estimativa indisponível» quando a taxa de
   * descarga é zero, ausente ou dá um valor implausível (ex.: 216 h).
   */
  timeText: string | null;
  /** Origem da leitura (ex.: kernel Linux); `null` quando o serviço não a diz. */
  sourceText: string | null;
  /**
   * Saúde da bateria, em texto. `null` = sem leitura de saúde a apresentar.
   * «Não aplicável» para um PC sem bateria; «Indisponível» quando o firmware
   * não expõe capacidades — nunca 0% de saúde.
   */
  healthText: string | null;
  /** Capacidades medidas (máxima de original); só com valores reais. */
  capacityText: string | null;
  /** Ciclos de carga; `null` quando o firmware não os reporta. */
  cyclesText: string | null;
  /** Motivo da indisponibilidade da saúde (porquê, não só "indisponível"). */
  healthHint: string | null;
}

export const BATTERY_ESTIMATE_UNAVAILABLE = "Estimativa indisponível";

/** Texto da origem da leitura. Só fontes reais e conhecidas; desconhecida → null. */
export function batterySourceText(source: string | null | undefined, language: "pt-PT" | "en" = "pt-PT"): string | null {
  const prefix = language === "en" ? "Source" : "Origem";
  if (source === "linux:sysfs-power_supply") return `${prefix}: ${language === "en" ? "Linux kernel" : "kernel Linux"} (/sys/class/power_supply)`;
  if (source === "linux:upower") return `${prefix}: UPower`;
  return null;
}

const NO_READ_LABEL = "Sem bateria ou sem leitura";
const NO_READ_HINT =
  "O sistema não reportou bateria nesta leitura. Não distingue um PC sem bateria de uma falha de leitura.";
/**
 * Nota honesta da origem. Não afirma que o ciclo periódico está por começar nem parado:
 * LIVE e CACHED já têm leitura do serviço. A idade só existe com `updatedAt` válido.
 */
function originNote(origin: BatteryOrigin, updatedAt: string | null | undefined, nowMs: number, language: "pt-PT" | "en"): string | null {
  if (origin === "UNAVAILABLE") return null;
  const age = snapshotAgeText(updatedAt, nowMs, language);
  if (language === "en") {
    if (origin === "LIVE") return age ? `Service data. Last reading ${age}.` : "Service data. Reading time unavailable.";
    return age ? `Cached reading from ${age}.` : "Cached reading. Measurement time unavailable.";
  }
  if (origin === "LIVE") return age ? `Dados do serviço; última leitura ${age}.` : "Dados do serviço; hora da última leitura indisponível.";
  return age ? `Última leitura guardada, medida ${age}.` : "Última leitura guardada; a hora da medição não está disponível.";
}

/**
 * Origem real do PC Center: LIVE com serviço ligado, CACHED quando a ligação
 * caiu e a última leitura real ainda é mostrada, UNAVAILABLE sem snapshot.
 * DEMO nunca é inferido (só harness, explícito); a regra é a de
 * `resolveSurfaceDataOrigin`, sem `isDemo`.
 */
export function pcCenterDataOrigin(opts: {
  hasSnapshot: boolean;
  serviceConnected: boolean | null | undefined;
  lastReadFailed?: boolean;
}): BatteryOrigin {
  if (opts.hasSnapshot && opts.lastReadFailed) return "CACHED";
  const origin = resolveSurfaceDataOrigin(opts);
  return origin === "DEMO" ? "UNAVAILABLE" : origin;
}

/**
 * Antiguidade de um snapshot guardado (CACHED). Só existe com um `timestamp` ISO
 * válido e não futuro; sem isso devolve null (nunca inventa idade).
 */
export function snapshotAgeText(timestamp: string | null | undefined, nowMs: number, language: "pt-PT" | "en" = "pt-PT"): string | null {
  const t = typeof timestamp === "string" ? Date.parse(timestamp) : Number.NaN;
  if (!Number.isFinite(t) || t > nowMs + 5_000) return null;
  const s = Math.max(0, Math.round((nowMs - t) / 1000));
  const v = s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min` : `${Math.floor(s / 3600)} h`;
  return language === "en" ? `${v} ago` : `há ${v}`;
}

function formatTimeRemaining(minutes: number, language: "pt-PT" | "en"): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return `~${h}h ${m}m ${language === "en" ? "remaining" : "restantes"}`;
}

function validPercentOf(p: unknown, allowZero: boolean): number | null {
  if (typeof p !== "number" || !Number.isFinite(p)) return null;
  if (p < 0 || p > 100) return null;
  if (p === 0 && !allowZero) return null;
  return Math.round(p);
}

/** Wh com uma casa decimal e vírgula PT; sem decimal quando é inteiro. */
function formatWh(value: number, language: "pt-PT" | "en"): string {
  const text = value.toFixed(1);
  const trimmed = text.endsWith(".0") ? text.slice(0, -2) : text;
  return language === "en" ? trimmed : trimmed.replace(".", ",");
}

const finitePositive = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;

/**
 * Saúde da bateria (FASE 1). Campos opcionais: snapshots antigos não os têm e
 * caem no fim (`null`), sem inventar saúde. «Não aplicável» só com ausência
 * comprovada; «Indisponível» com o motivo real.
 */
function healthDisplayOf(b: Battery, language: "pt-PT" | "en"): {
  healthText: string | null;
  capacityText: string | null;
  cyclesText: string | null;
  healthHint: string | null;
} {
  const status = b.healthStatus;
  const healthPercent =
    typeof b.healthPercent === "number" && Number.isFinite(b.healthPercent)
      ? Math.min(100, Math.max(0, Math.round(b.healthPercent)))
      : null;
  const wearPercent =
    typeof b.wearPercent === "number" && Number.isFinite(b.wearPercent)
      ? Math.min(100, Math.max(0, Math.round(b.wearPercent)))
      : null;
  const design = finitePositive(b.designCapacityWh);
  const max = finitePositive(b.maxCapacityWh);
  const cycles =
    typeof b.cycleCount === "number" && Number.isInteger(b.cycleCount) && b.cycleCount > 0
      ? b.cycleCount
      : null;

  const en = language === "en";
  const capacityText = design !== null && max !== null ? `${formatWh(max, language)} Wh ${en ? "of" : "de"} ${formatWh(design, language)} Wh` : null;
  const cyclesText = cycles !== null ? (en ? `${cycles} charge ${cycles === 1 ? "cycle" : "cycles"}` : `${cycles} ciclos de carga`) : null;
  const detail =
    typeof b.healthDetail === "string" && b.healthDetail.trim() ? b.healthDetail.trim() : null;

  if (status === "absent") {
    return {
      healthText: en ? "Not applicable" : "Não aplicável",
      capacityText: null,
      cyclesText: null,
      healthHint: en ? "This computer has no battery." : "Este computador não tem bateria.",
    };
  }

  if (status === "invalid" || status === "unsupported") {
    return {
      healthText: en ? "Unavailable" : "Indisponível",
      capacityText,
      cyclesText,
      healthHint:
        en ? "The system did not report enough capacity data to calculate battery health."
          : detail ?? "O sistema não reportou capacidade suficiente para calcular a saúde da bateria.",
    };
  }

  if (healthPercent === null) {
    // Sem `healthStatus` (snapshot antigo) e sem valor: não há saúde a mostrar.
    return { healthText: null, capacityText, cyclesText, healthHint: null };
  }

  return {
    healthText: en ? `${healthPercent}% health` : `${healthPercent}% de saúde`,
    capacityText,
    cyclesText,
    healthHint: wearPercent === null ? null
      : en ? (wearPercent > 0 ? `${wearPercent}% wear.` : "No wear measured.")
      : (wearPercent > 0 ? `Desgaste de ${wearPercent}%.` : "Sem desgaste medido."),
  };
}

export function batteryDisplay(
  battery: Battery | null | undefined,
  origin: BatteryOrigin,
  updatedAt?: string | null,
  nowMs: number = Date.now(),
  language: "pt-PT" | "en" = "pt-PT",
): BatteryDisplay {
  const en = language === "en";
  const originText = origin === "CACHED" ? (en ? "Last reading" : "Última leitura") : null;
  // 1 linha de fallback: sem consumidor novo, a idade sai do proprio snapshot (C2).
  const snapshotNote = originNote(origin, updatedAt ?? battery?.updatedAt, nowMs, language);
  const base = {
    origin,
    originText,
    snapshotNote,
    percent: null,
    percentText: null,
    chargingText: null,
    timeText: null,
    sourceText: null,
    healthText: null,
    capacityText: null,
    cyclesText: null,
    healthHint: null,
  };

  if (origin === "UNAVAILABLE" || !battery) {
    return { ...base, label: en ? "Unavailable" : "Indisponível", hint: en ? "A battery reading is unavailable." : "A leitura da bateria não está disponível." };
  }

  const b = battery;

  // Contrato novo: o status decide. Nunca «sem bateria» para error/unavailable.
  if (b.status === "absent") {
    return {
      ...base,
      label: en ? "No battery" : "Sem bateria",
      hint: en ? "Confirmed by the system." : "Ausência comprovada pelo sistema.",
      healthText: en ? "Not applicable" : "Não aplicável",
      healthHint: en ? "This computer has no battery." : "Este computador não tem bateria.",
    };
  }
  if (b.status === "unavailable") {
    return { ...base, label: en ? "Battery unavailable" : "Bateria indisponível", hint: en ? "No current battery reading (over 60 s)." : "Sem leitura atual da bateria (mais de 60 s)." };
  }
  if (b.status === "error") {
    return { ...base, label: en ? "Battery read error" : "Erro ao ler a bateria", hint: en ? "The battery provider failed to return a valid reading." : "O provider de bateria falhou sem leitura válida." };
  }
  const missingPercent = en ? "Battery level unavailable" : "Percentagem indisponível";
  const missingPercentHint = en ? "A battery is present, but its charge level is unavailable." : "A bateria existe, mas a percentagem não foi lida.";
  const batteryLabel = en ? "Battery" : "Bateria";
  const chargingText = b.isCharging ? (en ? "Charging" : "A carregar") : (en ? "Discharging" : "A descarregar");
  if (b.status === "present") {
    const percent = validPercentOf(b.percent, true);
    const minutes = plausibleBatteryMinutes({ minutes: b.timeRemaining, percent: b.percent, isCharging: b.isCharging });
    return {
      origin,
      originText,
      snapshotNote,
      sourceText: batterySourceText(b.source, language),
      label: percent === null ? missingPercent : batteryLabel,
      hint: percent === null ? missingPercentHint : null,
      percent,
      percentText: percent === null ? null : `${percent}%`,
      chargingText,
      timeText: b.isCharging ? null : minutes !== null ? formatTimeRemaining(minutes, language) : en ? "Estimate unavailable" : BATTERY_ESTIMATE_UNAVAILABLE,
      ...healthDisplayOf(b, language),
    };
  }

  // Legado (sem status): hasBattery/percent não decidem sozinhos.
  if (b.hasBattery !== true) {
    return {
      ...base,
      label: en ? "No battery or no reading" : NO_READ_LABEL,
      hint: en ? "The system returned no battery data. It may have no battery, or the reading may have failed." : NO_READ_HINT,
    };
  }

  // 0 não é tratado como medição no legado: é o valor que o produtor usa em falha.
  const percent = validPercentOf(b.percent, false);
  const legacyMinutes = plausibleBatteryMinutes({ minutes: b.timeRemaining, percent: b.percent, isCharging: b.isCharging });

  return {
    origin,
    originText,
    snapshotNote,
    label: percent === null ? missingPercent : batteryLabel,
    hint: percent === null ? missingPercentHint : null,
    percent,
    percentText: percent === null ? null : `${percent}%`,
    chargingText,
    timeText: legacyMinutes !== null ? formatTimeRemaining(legacyMinutes, language) : null,
    sourceText: batterySourceText(b.source, language),
    // Legado: sem `healthStatus` não há saúde a afirmar; o helper devolve null
    // em vez de inventar um valor a partir de campos ausentes.
    ...healthDisplayOf(b, language),
  };
}
