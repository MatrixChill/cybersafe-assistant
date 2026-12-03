import { useEffect, useState } from "react";
import type { ProcessSnapshot, ResourceControllerState, ResourceReason, SelfUsageProcess } from "@cybersafe/shared-types";

const LEVEL: Record<ResourceControllerState["level"], string> = { normal: "Normal", reduced: "Reduzido", minimal: "Mínimo" };
const REASON: Record<ResourceReason, string> = {
  "profile-economical": "perfil Económico",
  "profile-ultra-lite": "perfil Ultra Lite",
  "weak-machine": "computador com poucos recursos",
  "system-pressure": "sistema sob carga",
  "game-mode": "modo de jogo",
  "on-battery": "a usar bateria",
};
const ROLE: Record<SelfUsageProcess["role"], string> = { interface: "Interface", gpu: "GPU", utility: "Utilitário", service: "Serviço de proteção", api: "API local", other: "Outro" };

/** Completes CyberSafe's own usage with the Monitor's process list (service and API are plain Node processes). */
export function mergeSelfUsage(self: SelfUsageProcess[], processes: ProcessSnapshot[]): SelfUsageProcess[] {
  return self.map((p) => {
    if (p.cpuPercent !== null && p.memoryMb !== null) return p;
    const seen = processes.find((x) => x.pid === p.pid);
    return seen ? { ...p, cpuPercent: p.cpuPercent ?? Math.round(seen.cpu * 10) / 10, memoryMb: p.memoryMb ?? Math.round(seen.memoryMb) } : p;
  });
}

export default function ResourcesPanel({ processes = [] }: { processes?: ProcessSnapshot[] }) {
  const bridge = typeof window === "undefined" ? undefined : window.electronAPI?.optimization;
  const [state, setState] = useState<ResourceControllerState | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!bridge?.resources) return;
    let alive = true;
    const read = () => void bridge.resources?.().then((s) => { if (alive) setState(s); }).catch(() => undefined);
    read();
    const t = setInterval(read, 15_000);
    return () => { alive = false; clearInterval(t); };
  }, [bridge]);

  if (!bridge?.resources || !state) return null;

  async function game(minutes: number) {
    setError(null);
    try { setState(await bridge!.setGameMode!(minutes)); } catch { setError("Não foi possível mudar o modo de jogo."); }
  }

  const usage = mergeSelfUsage(state.self, processes);
  const measured = usage.filter((p) => p.memoryMb !== null);
  const totalMb = measured.reduce((s, p) => s + (p.memoryMb ?? 0), 0);
  const totalCpu = usage.filter((p) => p.cpuPercent !== null).reduce((s, p) => s + (p.cpuPercent ?? 0), 0);

  return (
    <section className="stat-card space-y-3 p-4" aria-labelledby="resources-title">
      <div>
        <h2 id="resources-title" className="text-base font-semibold text-foreground">Recursos do CyberSafe</h2>
        <p className="row-meta mt-1">O CyberSafe ajusta o seu próprio trabalho em segundo plano. A proteção em tempo real nunca é desligada.</p>
      </div>
      <p className="text-sm text-foreground">
        Nível atual: <strong>{LEVEL[state.level]}</strong>
        {state.reasons.length > 0 && <> ({state.reasons.map((r) => REASON[r]).join(", ")})</>}.
        {" "}Prioridade dos processos de fundo: {state.backgroundPriority === "normal" ? "normal" : state.backgroundPriority === "below-normal" ? "abaixo do normal" : "baixa"}.
      </p>
      <p className="row-meta">
        Este computador: {state.machine.totalRamGb.toString().replace(".", ",")} GB de RAM, {state.machine.logicalCpus} processadores lógicos
        {state.machine.processMemoryLimitGiB !== undefined &&
          <>. Limite de memória do CyberSafe nesta sessão: {state.machine.processMemoryLimitGiB.toString().replace(".", ",")} GiB</>}
        {state.machine.weak ? ". Os perfis Automático e Ultra Lite reduzem o trabalho em segundo plano." : "."}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-foreground">Modo de jogo:</span>
        {state.gameMode.active && state.gameMode.automatic ? (
          <span className="row-meta">ativo automaticamente (jogo ou aplicação em ecrã inteiro). Termina sozinho quando isso acabar.</span>
        ) : state.gameMode.active ? (
          <>
            <span className="row-meta">ativo até {new Date(state.gameMode.until ?? "").toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" })}</span>
            <button type="button" className="rounded-md border border-border px-3 py-1 text-sm" onClick={() => void game(0)}>Terminar</button>
          </>
        ) : (
          [60, 120, 240].map((m) => (
            <button key={m} type="button" className="rounded-md border border-border px-3 py-1 text-sm" onClick={() => void game(m)}>{m / 60} h</button>
          ))
        )}
      </div>
      <p className="row-meta">No modo de jogo a manutenção automática espera e os processos de fundo do CyberSafe baixam de prioridade. A proteção em tempo real continua ligada; as análises agendadas são adiadas, não canceladas. Ativa-se sozinho quando um jogo ou apresentação ocupa o ecrã inteiro (Windows) ou quando o Feral GameMode está em uso (Linux).</p>
      {error && <p role="alert" className="text-sm text-foreground">{error}</p>}
      <details>
        <summary className="cursor-pointer text-sm text-foreground">Consumo do próprio CyberSafe{measured.length ? ` (${Math.round(totalMb)} MB, ${totalCpu.toFixed(1).replace(".", ",")} % CPU)` : ""}</summary>
        <ul className="mt-2 space-y-1">
          {usage.map((p) => (
            <li key={p.pid} className="row-meta">
              {ROLE[p.role]} (pid {p.pid}): {p.memoryMb !== null ? `${p.memoryMb} MB` : "memória não medida"} · {p.cpuPercent !== null ? `${p.cpuPercent.toString().replace(".", ",")} % CPU` : "CPU não medido"}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
