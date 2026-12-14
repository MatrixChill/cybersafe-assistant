import { useEffect, useState } from "react";
import { useAppLanguage } from "@/contexts/AppLanguageContext";
import type { HardwareSnapshot, PowerPlan, PowerPlanState } from "@cybersafe/shared-types";

const kindHint: Record<PowerPlan["kind"], string> = {
  balanced: "Recomendado pela Microsoft para a maioria dos computadores.",
  "high-performance": "Mais desempenho, mais consumo e calor.",
  "power-saver": "Menos consumo, menos desempenho.",
  ultimate: "Máximo desempenho; pensado para computadores ligados à corrente.",
  custom: "Plano criado neste computador.",
};
const kindHintEn: Record<PowerPlan["kind"], string> = {
  balanced: "Recommended by Microsoft for most computers.",
  "high-performance": "More performance, more power use and heat.",
  "power-saver": "Less power use, less performance.",
  ultimate: "Maximum performance; meant for computers on mains power.",
  custom: "Plan created on this computer.",
};

/** Only a CPU temperature from a sensor marked available is passed on; otherwise heat is not considered. */
export function reliableCpuTemp(hardware: HardwareSnapshot | null | undefined): number | null {
  const cpu = hardware?.cpu;
  return cpu && cpu.temperatureStatus === "available" && typeof cpu.temperature === "number" ? cpu.temperature : null;
}

export default function PowerPlanPanel({ hardware }: { hardware?: HardwareSnapshot | null }) {
  const cpuTemp = reliableCpuTemp(hardware);
  const hasBattery = hardware?.battery?.hasBattery === true;
  const bridge = typeof window === "undefined" ? undefined : window.electronAPI?.optimization;
  const [state, setState] = useState<PowerPlanState | null>(null);
  const [previous, setPrevious] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const { language, text } = useAppLanguage();

  useEffect(() => {
    let mounted = true;
    void bridge?.powerPlans?.(cpuTemp).then((s) => { if (mounted) setState(s); })
      .catch(() => { if (mounted) setMessage(text("Não foi possível ler os planos de energia.", "Could not read the power plans.")); });
    return () => { mounted = false; };
  // Re-read when the temperature crosses the threshold, not on every sample.
  }, [bridge, cpuTemp !== null && cpuTemp >= 90]);

  async function choose(guid: string, undo = false) {
    if (!bridge?.setPowerPlan || busy) return;
    setBusy(true); setMessage("");
    try {
      const next = await bridge.setPowerPlan(guid);
      setState(next);
      setPrevious(undo ? null : next.previousGuid !== next.activeGuid ? next.previousGuid : previous);
      setMessage(undo ? text("Plano anterior reposto.", "Previous plan restored.") : text("Plano de energia aplicado.", "Power plan applied."));
    } catch (e) {
      setMessage(e instanceof Error && e.message ? e.message : text("Não foi possível mudar o plano.", "Could not change the plan."));
    } finally { setBusy(false); }
  }

  if (!bridge?.powerPlans || state === null && !message) return null;
  const active = state?.plans.find((p) => p.guid === state.activeGuid);
  // Several plans can share a name (e.g. copies of Ultimate Performance): tell them apart by GUID prefix.
  const label = (p: PowerPlan) => (state && state.plans.filter((x) => x.name === p.name).length > 1 ? `${p.name} (${p.guid.slice(0, 8)})` : p.name);
  const prevPlan = state?.plans.find((p) => p.guid === previous);
  return (
    <section className="stat-card space-y-3 p-4" aria-labelledby="power-plan-title">
      <div>
        <h2 id="power-plan-title" className="text-base font-semibold text-foreground">{text("Plano de energia", "Power plan")}</h2>
        <p className="row-meta mt-1">
          {text("Muda o plano com a ferramenta oficial do sistema (powercfg no Windows, powerprofilesctl no Linux). O CyberSafe não altera as definições dentro de cada plano", "Changes the plan with the system's official tool (powercfg on Windows, powerprofilesctl on Linux). CyberSafe does not change the settings inside each plan")}
          {state?.onBattery === null ? text(" e este computador não indica se está a usar bateria.", ", and this computer does not report whether it is on battery.") : "."}
        </p>
      </div>
      {state && (
        <>
          <p className="text-sm text-foreground">
            {text("Ativo: ", "Active: ")}<strong>{active?.name ?? text("desconhecido", "unknown")}</strong>
            {state.onBattery === true ? text(" · a usar bateria", " · on battery") : state.onBattery === false ? text(" · ligado à corrente", " · on mains power") : ""}
          </p>
          {state.recommendation && (
            <p className="text-sm text-foreground" role="note">
              {state.recommendation.reason === "on-battery-high-performance"
                ? text("Estás a usar bateria com um plano de alto desempenho. O plano Equilibrado gasta menos bateria.", "You are on battery with a high-performance plan. The Balanced plan uses less battery.")
                : text(`O processador está a ${Math.round(cpuTemp ?? 0)} °C com um plano de alto desempenho. O plano Equilibrado reduz calor e consumo.`, `The processor is at ${Math.round(cpuTemp ?? 0)} °C with a high-performance plan. The Balanced plan reduces heat and power use.`)}
              {" "}
              <button type="button" className="underline" disabled={busy} onClick={() => void choose(state.recommendation!.guid)}>{text("Mudar para Equilibrado", "Switch to Balanced")}</button>
            </p>
          )}
          <label className="grid max-w-sm gap-1 text-sm font-medium text-foreground">
            {text("Escolher plano", "Choose plan")}
            <select className="rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              value={state.activeGuid ?? ""} disabled={busy} onChange={(e) => void choose(e.currentTarget.value)}>
              {state.activeGuid === null && <option value="">—</option>}
              {state.plans.map((p) => <option key={p.guid} value={p.guid}>{label(p)}</option>)}
            </select>
          </label>
          {active && <p className="row-meta">{(language === "en" ? kindHintEn : kindHint)[active.kind]}</p>}
          {!state.recommendation && <p className="row-meta">{text("Sem indícios para mudar de plano", "No reason to change plan")}{hasBattery ? "" : text(" (computador sem bateria detetada)", " (no battery detected)")}{cpuTemp === null ? text("; a temperatura do processador não está disponível", "; processor temperature is unavailable") : ""}.</p>}
          {prevPlan && (
            <button type="button" className="rounded-md border border-border px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              disabled={busy} onClick={() => void choose(prevPlan.guid, true)}>
              {text(`Repor «${prevPlan.name}»`, `Restore "${prevPlan.name}"`)}
            </button>
          )}
        </>
      )}
      {message && <p className="row-meta" role="status">{message}</p>}
    </section>
  );
}
