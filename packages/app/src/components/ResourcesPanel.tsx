import { useEffect, useState } from "react";
import { useAppLanguage } from "@/contexts/AppLanguageContext";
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
const LEVEL_EN: Record<ResourceControllerState["level"], string> = { normal: "Normal", reduced: "Reduced", minimal: "Minimal" };
const REASON_EN: Record<ResourceReason, string> = {
  "profile-economical": "Economical profile",
  "profile-ultra-lite": "Ultra Lite profile",
  "weak-machine": "low-resource computer",
  "system-pressure": "system under load",
  "game-mode": "game mode",
  "on-battery": "on battery",
};
const ROLE_EN: Record<SelfUsageProcess["role"], string> = { interface: "Interface", gpu: "GPU", utility: "Utility", service: "Protection service", api: "Local API", other: "Other" };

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
  const { language, text } = useAppLanguage();
  const en = language === "en";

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
    try { setState(await bridge!.setGameMode!(minutes)); } catch { setError(text("Não foi possível mudar o modo de jogo.", "Could not change game mode.")); }
  }

  const usage = mergeSelfUsage(state.self, processes);
  const measured = usage.filter((p) => p.memoryMb !== null);
  const totalMb = measured.reduce((s, p) => s + (p.memoryMb ?? 0), 0);
  const totalCpu = usage.filter((p) => p.cpuPercent !== null).reduce((s, p) => s + (p.cpuPercent ?? 0), 0);

  return (
    <section className="stat-card space-y-3 p-4" aria-labelledby="resources-title">
      <div>
        <h2 id="resources-title" className="text-base font-semibold text-foreground">{text("Recursos do CyberSafe", "CyberSafe resources")}</h2>
        <p className="row-meta mt-1">{text("O CyberSafe ajusta o seu próprio trabalho em segundo plano. A proteção em tempo real nunca é desligada.", "CyberSafe adjusts its own background work. Real-time protection is never turned off.")}</p>
      </div>
      <p className="text-sm text-foreground">
        {text("Nível atual: ", "Current level: ")}<strong>{(en ? LEVEL_EN : LEVEL)[state.level]}</strong>
        {state.reasons.length > 0 && <> ({state.reasons.map((r) => (en ? REASON_EN : REASON)[r]).join(", ")})</>}.
        {text(" Prioridade dos processos de fundo: ", " Background process priority: ")}{state.backgroundPriority === "normal" ? "normal" : state.backgroundPriority === "below-normal" ? text("abaixo do normal", "below normal") : text("baixa", "low")}.
      </p>
      <p className="row-meta">
        {/* i18n-params-reviewed: a vírgula decimal só existe em PT-PT. */}
        {text(
          `Este computador: ${state.machine.totalRamGb.toString().replace(".", ",")} GB de RAM, ${state.machine.logicalCpus} processadores lógicos`,
          `This computer: ${state.machine.totalRamGb} GB of RAM, ${state.machine.logicalCpus} logical processors`,
        )}
        {state.machine.processMemoryLimitGiB !== undefined &&
          /* i18n-params-reviewed: a vírgula decimal só existe em PT-PT. */
          <>{text(`. Limite de memória do processo principal: ${state.machine.processMemoryLimitGiB.toString().replace(".", ",")} GiB`, `. Main process memory limit: ${state.machine.processMemoryLimitGiB} GiB`)}</>}
        {state.machine.weak ? text(". Os perfis Automático e Ultra Lite reduzem o trabalho em segundo plano.", ". The Automatic and Ultra Lite profiles reduce background work.") : "."}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-foreground">{text("Modo de jogo:", "Game mode:")}</span>
        {state.gameMode.active && state.gameMode.automatic ? (
          <span className="row-meta">{text("ativo automaticamente (jogo ou aplicação em ecrã inteiro). Termina sozinho quando isso acabar.", "on automatically (full-screen game or app). It ends by itself when that stops.")}</span>
        ) : state.gameMode.active ? (
          <>
            <span className="row-meta">{text("ativo até ", "on until ")}{new Date(state.gameMode.until ?? "").toLocaleTimeString(text("pt-PT", "en-GB"), { hour: "2-digit", minute: "2-digit" })}</span>
            <button type="button" className="rounded-md border border-border px-3 py-1 text-sm" onClick={() => void game(0)}>{text("Terminar", "End")}</button>
          </>
        ) : (
          [60, 120, 240].map((m) => (
            <button key={m} type="button" className="rounded-md border border-border px-3 py-1 text-sm" onClick={() => void game(m)}>{m / 60} h</button>
          ))
        )}
      </div>
      <p className="row-meta">{text("No modo de jogo a manutenção automática espera e os processos de fundo do CyberSafe baixam de prioridade. A proteção em tempo real continua ligada; as análises agendadas são adiadas, não canceladas. Ativa-se sozinho quando um jogo ou apresentação ocupa o ecrã inteiro (Windows) ou quando o Feral GameMode está em uso (Linux).", "In game mode, automatic maintenance waits and CyberSafe background processes drop in priority. Real-time protection stays on; scheduled scans are postponed, not cancelled. It turns on by itself when a game or presentation fills the screen (Windows) or when Feral GameMode is in use (Linux).")}</p>
      {error && <p role="alert" className="text-sm text-foreground">{error}</p>}
      <details>
        <summary className="cursor-pointer text-sm text-foreground">{text("Consumo do próprio CyberSafe", "CyberSafe's own usage")}{measured.length ? ` (${Math.round(totalMb)} MB, ${totalCpu.toFixed(1).replace(".", ",")} % CPU)` : ""}</summary>
        <ul className="mt-2 space-y-1">
          {usage.map((p) => (
            <li key={p.pid} className="row-meta">
              {(en ? ROLE_EN : ROLE)[p.role]} (pid {p.pid}): {p.memoryMb !== null ? `${p.memoryMb} MB` : text("memória não medida", "memory not measured")} · {p.cpuPercent !== null ? `${p.cpuPercent.toString().replace(".", ",")} % CPU` : text("CPU não medido", "CPU not measured")}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
