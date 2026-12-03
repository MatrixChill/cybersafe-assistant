import { useState } from "react";
import type { OptimizationPreferences, OptimizationProfile } from "@cybersafe/shared-types";
import type { hardwarePollingPolicy } from "@/lib/smartOptimization";

const labels: Record<OptimizationProfile, string> = {
  balanced: "Equilibrado",
  automatic: "Automático",
  economical: "Económico",
  "ultra-lite": "Ultra Lite",
};

const reasons: Record<ReturnType<typeof hardwarePollingPolicy>["reason"], string> = {
  profile: "Cadência do perfil selecionado",
  normal: "Cadência normal enquanto não houver indicação de carga elevada",
  "low-memory-capacity": "Equipamento com até 4 GB de memória detetada",
  "low-available-memory": "Pouca memória disponível na leitura atual",
  "high-cpu-load": "Utilização elevada do processador na leitura atual",
};

export default function SmartOptimizationPanel({ settings, polling, onChange }: {
  settings: OptimizationPreferences | null;
  polling: ReturnType<typeof hardwarePollingPolicy>;
  onChange: (value: OptimizationPreferences) => void;
}) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const bridge = window.electronAPI?.optimization;
  const lastChange = settings?.history.at(-1);

  async function apply(profile: OptimizationProfile | null) {
    if (!bridge || !settings || pending) return;
    setPending(true);
    setMessage("");
    try {
      onChange(await (profile === null ? bridge.undo() : bridge.set(profile)));
      setMessage(profile === null ? "Perfil anterior reposto." : "Perfil guardado.");
    } catch {
      setMessage("Não foi possível guardar a alteração.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="stat-card space-y-4 p-4" aria-labelledby="smart-optimization-title">
      <div>
        <h2 id="smart-optimization-title" className="text-base font-semibold text-foreground">Smart Optimization</h2>
        <p className="row-meta mt-1">Ajusta a frequência das leituras apresentadas no PC Center. A monitorização e as análises de segurança mantêm o seu próprio ritmo.</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm font-medium text-foreground">
          Perfil de telemetria
          <select
            className="min-w-40 rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
            value={settings?.profile ?? "balanced"}
            onChange={(event) => void apply(event.currentTarget.value as OptimizationProfile)}
            disabled={!settings || !bridge || pending}
          >
            {Object.entries(labels).map(([id, name]) => <option value={id} key={id}>{name}</option>)}
          </select>
        </label>
        {lastChange?.kind === "selection" && (
          <button type="button" className="rounded-md border border-border px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" disabled={pending || !bridge} onClick={() => void apply(null)}>
            Repor perfil anterior
          </button>
        )}
      </div>
      <div className="space-y-1">
        <p className="text-sm text-foreground">Leituras a cada {polling.intervalMs / 1000} s com a janela visível</p>
        <p className="row-meta">{settings ? reasons[polling.reason] : "A preferência guardada ainda não está disponível."}</p>
        {message && <p className="row-meta" role="status">{message}</p>}
      </div>
      {settings && settings.history.length > 0 && (
        <details className="text-sm text-muted-foreground">
          <summary className="cursor-pointer">Histórico de perfis</summary>
          <ul className="mt-2 space-y-1">
            {[...settings.history].reverse().map((entry, index) => (
              <li key={entry.at + "-" + index}>
                <time dateTime={entry.at}>{new Date(entry.at).toLocaleString("pt-PT")}</time>
                {" · "}{labels[entry.from]} → {labels[entry.to]}{entry.kind === "undo" ? " · Reversão" : ""}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
