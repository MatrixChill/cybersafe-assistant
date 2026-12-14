import { useEffect, useState } from "react";
import { useAppLanguage } from "@/contexts/AppLanguageContext";
import type { StartupApp } from "@cybersafe/shared-types";

const sourceLabelEn: Record<StartupApp["source"], string> = {
  "user-run": "Your account",
  "user-folder": "Your account's Startup folder",
  "machine-run": "Whole computer",
  "machine-run32": "Whole computer (32-bit)",
  "machine-folder": "All users' Startup folder",
  "xdg-user": "Your account's autostart",
  "xdg-system": "System autostart (turned off only for your account)",
};
const sourceLabel: Record<StartupApp["source"], string> = {
  "user-run": "A tua conta",
  "user-folder": "Pasta Arranque da tua conta",
  "machine-run": "Todo o computador",
  "machine-run32": "Todo o computador (32 bits)",
  "machine-folder": "Pasta Arranque de todos",
  "xdg-user": "Arranque automático da tua conta",
  "xdg-system": "Arranque automático do sistema (desativado só na tua conta)",
};

export default function StartupAppsPanel() {
  const bridge = typeof window === "undefined" ? undefined : window.electronAPI?.optimization;
  const [apps, setApps] = useState<StartupApp[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const { language, text } = useAppLanguage();

  async function load() {
    if (!bridge?.startupApps) return;
    setMessage("");
    try { setApps(await bridge.startupApps()); }
    catch { setMessage(text("Não foi possível ler os programas de arranque.", "Could not read the startup programs.")); }
  }

  useEffect(() => { void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  async function toggle(app: StartupApp) {
    if (!bridge?.setStartupEnabled || busy) return;
    setBusy(app.id); setMessage("");
    try {
      const updated = await bridge.setStartupEnabled(app.id, !app.enabled);
      setApps((list) => list?.map((a) => (a.id === updated.id ? updated : a)) ?? null);
      setMessage(updated.enabled ? `${updated.name} volta a iniciar com a sessão.` : `${updated.name} deixa de iniciar com a sessão. Podes reativá-lo aqui.`);
    } catch (e) {
      setMessage(e instanceof Error && e.message ? e.message : text("A alteração falhou.", "The change failed."));
      void load();
    } finally { setBusy(null); }
  }

  if (!bridge?.startupApps) return null;
  const active = apps?.filter((a) => a.enabled).length ?? 0;
  return (
    <section className="stat-card space-y-3 p-4" aria-labelledby="startup-apps-title">
      <div>
        <h2 id="startup-apps-title" className="text-base font-semibold text-foreground">{text("Programas de arranque", "Startup programs")}</h2>
        <p className="row-meta mt-1">
          {text(
            "Programas que abrem sozinhos quando inicias sessão. Desativar não desinstala nada: é o mesmo interruptor do Gestor de Tarefas e o efeito vê-se no próximo início de sessão. O CyberSafe não mede o tempo de arranque.",
            "Programs that open by themselves when you sign in. Turning one off uninstalls nothing: it is the same switch as in Task Manager, and the effect shows at your next sign-in. CyberSafe does not measure startup time.",
          )}
        </p>
      </div>
      {apps === null && !message && <p className="row-meta">{text("A ler…", "Reading…")}</p>}
      {apps && <p className="text-sm text-foreground">{text(`${active} de ${apps.length} ativos.`, `${active} of ${apps.length} on.`)}</p>}
      {apps && apps.length > 0 && (
        <ul className="divide-y divide-border text-sm">
          {apps.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="min-w-0">
                <p className="truncate font-medium text-foreground">{a.name}</p>
                <p className="row-meta truncate" title={a.command}>{(language === "en" ? sourceLabelEn : sourceLabel)[a.source]} · {a.enabled ? text("Ativo", "On") : text("Desativado", "Off")}</p>
              </div>
              {a.canToggle ? (
                <button type="button" className="rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                  disabled={busy !== null} aria-label={`${a.enabled ? text("Desativar", "Turn off") : text("Reativar", "Turn on")} ${a.name}`} onClick={() => void toggle(a)}>
                  {busy === a.id ? text("A aplicar…", "Applying…") : a.enabled ? text("Desativar", "Turn off") : text("Reativar", "Turn on")}
                </button>
              ) : (
                <span className="row-meta">{a.reason === "protected" ? text("Proteção: não alterável", "Protected: cannot be changed") : text("Requer administrador", "Requires administrator")}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {message && <p className="row-meta" role="status">{message}</p>}
    </section>
  );
}
