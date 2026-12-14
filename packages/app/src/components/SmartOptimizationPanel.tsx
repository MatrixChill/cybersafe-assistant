import { useState } from "react";
import { useAppLanguage } from "@/contexts/AppLanguageContext";
import type { OptimizationPreferences, OptimizationProfile } from "@cybersafe/shared-types";
import type { hardwarePollingPolicy } from "@/lib/smartOptimization";

const labels: Record<OptimizationProfile, string> = {
  balanced: "Equilibrado",
  automatic: "Automático",
  economical: "Económico",
  "ultra-lite": "Ultra Lite",
};

const labelsEn: Record<OptimizationProfile, string> = {
  balanced: "Balanced",
  automatic: "Automatic",
  economical: "Economical",
  "ultra-lite": "Ultra Lite",
};
const reasonsEn: Record<ReturnType<typeof hardwarePollingPolicy>["reason"], string> = {
  profile: "Interval of the selected profile",
  normal: "Normal interval while there is no sign of high load",
  "low-memory-capacity": "Device with up to 4 GB of detected memory",
  "low-available-memory": "Little memory available in the current reading",
  "high-cpu-load": "High processor usage in the current reading",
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
  const { language, text } = useAppLanguage();
  const profileLabels = language === "en" ? labelsEn : labels;
  const bridge = window.electronAPI?.optimization;
  const lastChange = settings?.history.at(-1);

  async function apply(profile: OptimizationProfile | null) {
    if (!bridge || !settings || pending) return;
    setPending(true);
    setMessage("");
    try {
      onChange(await (profile === null ? bridge.undo() : bridge.set(profile)));
      setMessage(profile === null ? text("Perfil anterior reposto.", "Previous profile restored.") : text("Perfil guardado.", "Profile saved."));
    } catch {
      setMessage(text("Não foi possível guardar a alteração.", "Could not save the change."));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="stat-card space-y-4 p-4" aria-labelledby="smart-optimization-title">
      <div>
        <h2 id="smart-optimization-title" className="text-base font-semibold text-foreground">Smart Optimization</h2>
        <p className="row-meta mt-1">{text("Ajusta a frequência das leituras apresentadas no PC Center. A monitorização e as análises de segurança mantêm o seu próprio ritmo.", "Adjusts how often PC Center readings are shown. Monitoring and security scans keep their own pace.")}</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm font-medium text-foreground">
          {text("Perfil de telemetria", "Telemetry profile")}
          <select
            className="min-w-40 rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
            value={settings?.profile ?? "balanced"}
            onChange={(event) => void apply(event.currentTarget.value as OptimizationProfile)}
            disabled={!settings || !bridge || pending}
          >
            {Object.entries(profileLabels).map(([id, name]) => <option value={id} key={id}>{name}</option>)}
          </select>
        </label>
        {lastChange?.kind === "selection" && (
          <button type="button" className="rounded-md border border-border px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" disabled={pending || !bridge} onClick={() => void apply(null)}>
            {text("Repor perfil anterior", "Restore previous profile")}
          </button>
        )}
      </div>
      <div className="space-y-1">
        <p className="text-sm text-foreground">{text(`Leituras a cada ${polling.intervalMs / 1000} s com a janela visível`, `Readings every ${polling.intervalMs / 1000} s while the window is visible`)}</p>
        <p className="row-meta">{settings ? (language === "en" ? reasonsEn : reasons)[polling.reason] : text("A preferência guardada ainda não está disponível.", "The saved preference is not available yet.")}</p>
        {message && <p className="row-meta" role="status">{message}</p>}
      </div>
      {settings && settings.history.length > 0 && (
        <details className="text-sm text-muted-foreground">
          <summary className="cursor-pointer">{text("Histórico de perfis", "Profile history")}</summary>
          <ul className="mt-2 space-y-1">
            {[...settings.history].reverse().map((entry, index) => (
              <li key={entry.at + "-" + index}>
                <time dateTime={entry.at}>{new Date(entry.at).toLocaleString(text("pt-PT", "en-GB"))}</time>
                {" · "}{profileLabels[entry.from]} → {profileLabels[entry.to]}{entry.kind === "undo" ? text(" · Reversão", " · Undo") : ""}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
