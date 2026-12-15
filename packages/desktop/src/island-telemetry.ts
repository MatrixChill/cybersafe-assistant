import type { HardwareSnapshot, ResourceControllerState } from "@cybersafe/shared-types";

const MAX_SNAPSHOT_AGE = 25_000;

export function islandSuspended(resources: ResourceControllerState | null, fullScreen: boolean) {
  return fullScreen || resources === null || resources.machine.weak
    || resources.level === "minimal" || resources.gameMode.active;
}

function nonnegative(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

function percent(value: number | null | undefined) {
  const measured = nonnegative(value);
  return measured !== null && measured <= 100 ? Math.round(measured) : null;
}

function fresh(timestamp: string, now: number) {
  const age = now - Date.parse(timestamp);
  return age >= 0 && age <= MAX_SNAPSHOT_AGE;
}

export function islandTelemetry(hardware: HardwareSnapshot | null, resources?: ResourceControllerState, now = Date.now()) {
  const current = hardware && fresh(hardware.timestamp, now) ? hardware : null;
  const network = current?.network.readStatus === "available" ? current.network : null;
  const electron = resources && fresh(resources.sampledAt, now)
    ? resources.self.filter(({ role }) => role !== "service" && role !== "api")
    : [];
  const workingSets = electron.map(({ memoryMb }) => nonnegative(memoryMb));
  const interfaceMemory = workingSets.length && workingSets.every(value => value !== null)
    ? workingSets.reduce<number>((total, value) => total + (value ?? 0), 0)
    : null;
  return {
    cpu: current?.cpu.usageStatus === "available" ? percent(current.cpu.usage) : null,
    ram: current?.ram.usageStatus === "available" ? percent(current.ram.usagePercent) : null,
    gpu: current?.gpu?.usageStatus === "available" ? percent(current.gpu.usagePercent) : null,
    disk: current?.disk.readStatus === "ok" ? percent(current.disk.usagePercent) : null,
    rx: nonnegative(network?.rxSec),
    tx: nonnegative(network?.txSec),
    interfaceMemory,
  };
}
