import { useEffect, useState } from "react";
import type { OptimizationActionRecord, TempCleanupPlan, TempCleanupRecord, TempCleanupResult } from "@cybersafe/shared-types";
import { formatBytes } from "@/lib/tempCleanup";

type Phase = "idle" | "analysing" | "planned" | "confirming" | "cleaning" | "done" | "error";

export default function TempCleanupPanel() {
  const bridge = typeof window === "undefined" ? undefined : window.electronAPI?.optimization;
  const [phase, setPhase] = useState<Phase>("idle");
  const [plan, setPlan] = useState<TempCleanupPlan | null>(null);
  const [result, setResult] = useState<TempCleanupResult | null>(null);
  const [history, setHistory] = useState<TempCleanupRecord[]>([]);
  const onlyTemp = (h: OptimizationActionRecord[]) => h.filter((r): r is TempCleanupRecord => r.action === "temp-cleanup");
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    void bridge?.actions?.().then((h) => { if (mounted) setHistory(onlyTemp(h)); }).catch(() => {});
    return () => { mounted = false; };
  }, [bridge]);

  async function analyse() {
    if (!bridge?.planTempCleanup) return;
    setPhase("analysing"); setError(""); setResult(null);
    try { setPlan(await bridge.planTempCleanup()); setPhase("planned"); }
    catch { setError("Não foi possível analisar a pasta temporária."); setPhase("error"); }
  }

  async function clean() {
    if (!bridge?.cleanTemp || !plan) return;
    setPhase("cleaning"); setError("");
    try {
      setResult(await bridge.cleanTemp(plan.id));
      setPhase("done");
      setHistory(onlyTemp(await bridge.actions()));
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "A limpeza falhou.");
      setPhase("error");
    }
  }

  const busy = phase === "analysing" || phase === "cleaning";
  return (
    <section className="stat-card space-y-3 p-4" aria-labelledby="temp-cleanup-title">
      <div>
        <h2 id="temp-cleanup-title" className="text-base font-semibold text-foreground">Ficheiros temporários antigos</h2>
        <p className="row-meta mt-1">
          Procura, na pasta temporária da tua conta, ficheiros que nenhum programa alterou há mais de 7 dias.
          Nada é apagado de imediato: os ficheiros vão para a Reciclagem e podem ser repostos a partir dela.
        </p>
      </div>

      {!bridge?.planTempCleanup && <p className="row-meta">Disponível apenas na aplicação de computador.</p>}

      <div className="flex flex-wrap gap-2">
        <button type="button" className="rounded-md border border-border px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          disabled={!bridge?.planTempCleanup || busy} onClick={() => void analyse()}>
          {phase === "analysing" ? "A analisar…" : "Analisar"}
        </button>
        {plan && plan.eligibleFiles > 0 && (phase === "planned" || phase === "confirming") && (
          phase === "planned" ? (
            <button type="button" className="rounded-md border border-border px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              onClick={() => setPhase("confirming")}>
              Mover para a Reciclagem…
            </button>
          ) : (
            <>
              <button type="button" className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                onClick={() => void clean()}>
                Confirmar: mover {plan.eligibleFiles} ficheiros
              </button>
              <button type="button" className="rounded-md border border-border px-3 py-2 text-sm" onClick={() => setPhase("planned")}>Cancelar</button>
            </>
          )
        )}
      </div>

      <div role="status" className="space-y-1 text-sm">
        {plan && phase !== "done" && (
          <p className="text-foreground">
            {plan.eligibleFiles === 0
              ? "Não há ficheiros temporários antigos para mover."
              : `${plan.eligibleFiles} ficheiros elegíveis, ${formatBytes(plan.eligibleBytes)}.`}
            {" "}{plan.recentFilesKept} ficheiros recentes ficam intocados.
            {plan.truncated && " A pasta é muito grande: esta análise cobre só uma parte; repete depois de limpar."}
          </p>
        )}
        {result && (
          <p className="text-foreground">
            Movidos {result.movedFiles} ficheiros ({formatBytes(result.movedBytes)}) para a Reciclagem.
            {result.failed > 0 && ` ${result.failed} estavam em uso e ficaram no sítio.`}
            {result.changedSkipped > 0 && ` ${result.changedSkipped} mudaram depois da análise e não foram tocados.`}
            {" "}O espaço em disco só é libertado quando esvaziares a Reciclagem.
          </p>
        )}
        {error && <p className="text-destructive">{error}</p>}
      </div>

      {history.length > 0 && (
        <details className="text-sm text-muted-foreground">
          <summary className="cursor-pointer">Histórico de limpezas</summary>
          <ul className="mt-2 space-y-1">
            {[...history].reverse().map((h) => (
              <li key={h.id}>
                <time dateTime={h.at}>{new Date(h.at).toLocaleString("pt-PT")}</time>
                {" · "}{h.after.files} de {h.before.files} ficheiros ({formatBytes(h.after.bytes)}) para a Reciclagem
                {h.after.failed > 0 ? ` · ${h.after.failed} em uso` : ""}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
