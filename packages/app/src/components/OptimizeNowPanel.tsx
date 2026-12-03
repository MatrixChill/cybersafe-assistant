import { useEffect, useState } from "react";
import type { OptimizationRunReport, OptimizationRunStep } from "@cybersafe/shared-types";
import type { OptimizationPolicyState } from "@/electron";
import { formatBytes } from "@/lib/tempCleanup";

const ACTION_LABEL: Record<OptimizationRunStep["action"], string> = {
  "temp-cleanup": "Ficheiros temporários",
  "power-battery": "Plano de energia em bateria",
  "power-restore": "Repor plano de energia",
};
const STATUS_LABEL: Record<OptimizationRunStep["status"], string> = { done: "Feito", skipped: "Não feito", failed: "Falhou" };
const TRIGGER_LABEL: Record<OptimizationRunReport["trigger"], string> = { manual: "Otimizar agora", automatic: "Automático", "power-event": "Bateria/corrente" };

export function describeMeasured(step: OptimizationRunStep): string | null {
  const m = step.measured;
  if (!m) return null;
  const parts: string[] = [];
  if (typeof m.identifiedBytes === "number") parts.push(`identificado ${formatBytes(m.identifiedBytes)}`);
  if (typeof m.movedToRecycleBinBytes === "number") parts.push(`movido para a Reciclagem ${formatBytes(m.movedToRecycleBinBytes)}`);
  if (typeof m.failed === "number" && m.failed > 0) parts.push(`${m.failed} ignorados (em uso ou alterados)`);
  if (m.planBefore !== undefined || m.planAfter !== undefined) parts.push(`${m.planBefore ?? "?"} → ${m.planAfter ?? "?"}`);
  return parts.length ? parts.join(" · ") : null;
}

/**
 * «Otimizar agora» e modo automático. O utilizador escolhe as ações autorizadas;
 * o processo principal decide, executa e mede. Programas de arranque, processos e
 * serviços nunca entram aqui: pedem sempre um clique por item.
 */
export default function OptimizeNowPanel() {
  const bridge = typeof window === "undefined" ? undefined : window.electronAPI?.optimization;
  const [state, setState] = useState<OptimizationPolicyState | null>(null);
  const [runs, setRuns] = useState<OptimizationRunReport[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<OptimizationRunReport | null>(null);

  useEffect(() => {
    if (!bridge?.policy) return;
    void bridge.policy().then(setState).catch(() => setError("Não foi possível ler as autorizações."));
    void bridge.runs?.().then((r) => setRuns([...r].reverse())).catch(() => undefined);
  }, [bridge]);

  if (!bridge?.policy || !bridge.setPolicy || !bridge.runNow) return null;
  const policy = state?.policy;

  async function toggle(key: "automatic" | "tempCleanup" | "powerOnBattery", value: boolean) {
    if (!policy || !bridge?.setPolicy) return;
    setError(null);
    try {
      setState(await bridge.setPolicy({ automatic: policy.automatic, tempCleanup: policy.tempCleanup, powerOnBattery: policy.powerOnBattery, [key]: value }));
    } catch { setError("Não foi possível guardar as autorizações."); }
  }

  async function runNow() {
    if (!bridge?.runNow || busy) return;
    setBusy(true); setError(null);
    try {
      const report = await bridge.runNow();
      setLast(report);
      setRuns((r) => [report, ...r.filter((x) => x.id !== report.id)].slice(0, 30));
    } catch { setError("A otimização não terminou. Nada foi alterado além do que ficar no histórico."); }
    finally { setBusy(false); }
  }

  const nothingAuthorised = policy && !policy.tempCleanup && !policy.powerOnBattery;

  return (
    <section className="stat-card space-y-3 p-4" aria-labelledby="optimize-now-title">
      <div>
        <h2 id="optimize-now-title" className="text-base font-semibold text-foreground">Otimizar agora e modo automático</h2>
        <p className="row-meta mt-1">Só correm as ações que autorizares aqui. Tudo é reversível e fica no histórico.</p>
      </div>
      {policy && (
        <fieldset className="space-y-2">
          <legend className="sr-only">Ações autorizadas</legend>
          <label className="flex items-start gap-2 text-sm text-foreground">
            <input type="checkbox" checked={policy.tempCleanup} onChange={(e) => void toggle("tempCleanup", e.target.checked)} />
            <span>Mover ficheiros temporários com mais de 7 dias para a Reciclagem</span>
          </label>
          <label className="flex items-start gap-2 text-sm text-foreground">
            <input type="checkbox" checked={policy.powerOnBattery} onChange={(e) => void toggle("powerOnBattery", e.target.checked)} />
            <span>Em bateria, trocar um plano de alto desempenho por Equilibrado e repor o anterior na corrente (Windows; Linux com power-profiles-daemon)</span>
          </label>
          <label className="flex items-start gap-2 text-sm text-foreground">
            <input type="checkbox" checked={policy.automatic} disabled={!!nothingAuthorised && !policy.automatic} onChange={(e) => void toggle("automatic", e.target.checked)} />
            <span>Fazer isto automaticamente (limpeza no máximo uma vez por dia, só com o computador parado)</span>
          </label>
        </fieldset>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="rounded-md border border-border px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          disabled={busy || !policy || !!nothingAuthorised} onClick={() => void runNow()}>
          {busy ? "A otimizar…" : "Otimizar agora"}
        </button>
        {nothingAuthorised && <span className="row-meta">Autoriza pelo menos uma ação.</span>}
      </div>
      <div role="status" aria-live="polite">
        {error && <p className="text-sm text-foreground">{error}</p>}
        {last && (
          <ul className="space-y-1">
            {last.steps.map((s, i) => (
              <li key={i} className="text-sm text-foreground">
                <strong>{ACTION_LABEL[s.action]}: {STATUS_LABEL[s.status]}.</strong> {s.detail}
                {describeMeasured(s) && <span className="row-meta block">{describeMeasured(s)}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
      {runs.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm text-foreground">Histórico de otimizações ({runs.length})</summary>
          <ul className="mt-2 space-y-2">
            {runs.map((r) => (
              <li key={r.id} className="row-meta">
                {new Date(r.finishedAt).toLocaleString("pt-PT")} · {TRIGGER_LABEL[r.trigger]}:{" "}
                {r.steps.map((s) => `${ACTION_LABEL[s.action]} — ${STATUS_LABEL[s.status].toLowerCase()}`).join("; ") || "nada a fazer"}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
