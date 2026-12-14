import { useEffect, useState } from "react";
import type { OptimizationActionRecord, TempCleanupPlan, TempCleanupRecord, TempCleanupResult } from "@cybersafe/shared-types";
import { formatBytes } from "@/lib/tempCleanup";
import { useAppLanguage } from "@/contexts/AppLanguageContext";

type Phase = "idle" | "analysing" | "planned" | "confirming" | "cleaning" | "done" | "error";

export default function TempCleanupPanel() {
  const bridge = typeof window === "undefined" ? undefined : window.electronAPI?.optimization;
  const [phase, setPhase] = useState<Phase>("idle");
  const [plan, setPlan] = useState<TempCleanupPlan | null>(null);
  const [result, setResult] = useState<TempCleanupResult | null>(null);
  const [history, setHistory] = useState<TempCleanupRecord[]>([]);
  const onlyTemp = (h: OptimizationActionRecord[]) => h.filter((r): r is TempCleanupRecord => r.action === "temp-cleanup");
  const [error, setError] = useState("");
  const { text } = useAppLanguage();

  useEffect(() => {
    let mounted = true;
    void bridge?.actions?.().then((h) => { if (mounted) setHistory(onlyTemp(h)); }).catch(() => {});
    return () => { mounted = false; };
  }, [bridge]);

  async function analyse() {
    if (!bridge?.planTempCleanup) return;
    setPhase("analysing"); setError(""); setResult(null);
    try { setPlan(await bridge.planTempCleanup()); setPhase("planned"); }
    catch { setError(text("Não foi possível analisar a pasta temporária.", "Could not analyse the temporary folder.")); setPhase("error"); }
  }

  async function clean() {
    if (!bridge?.cleanTemp || !plan) return;
    setPhase("cleaning"); setError("");
    try {
      setResult(await bridge.cleanTemp(plan.id));
      setPhase("done");
      setHistory(onlyTemp(await bridge.actions()));
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : text("A limpeza falhou.", "The cleanup failed."));
      setPhase("error");
    }
  }

  const busy = phase === "analysing" || phase === "cleaning";
  return (
    <section className="stat-card space-y-3 p-4" aria-labelledby="temp-cleanup-title">
      <div>
        <h2 id="temp-cleanup-title" className="text-base font-semibold text-foreground">{text("Ficheiros temporários antigos", "Old temporary files")}</h2>
        <p className="row-meta mt-1">
          {text(
            "Procura, na pasta temporária da tua conta, ficheiros que nenhum programa alterou há mais de 7 dias. Nada é apagado de imediato: os ficheiros vão para a Reciclagem e podem ser repostos a partir dela.",
            "Looks in your account's temporary folder for files no program has changed in more than 7 days. Nothing is deleted straight away: the files go to the Recycle Bin and can be restored from there.",
          )}
        </p>
      </div>

      {!bridge?.planTempCleanup && <p className="row-meta">{text("Disponível apenas na aplicação de computador.", "Only available in the desktop app.")}</p>}

      <div className="flex flex-wrap gap-2">
        <button type="button" className="rounded-md border border-border px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          disabled={!bridge?.planTempCleanup || busy} onClick={() => void analyse()}>
          {phase === "analysing" ? text("A analisar…", "Analysing…") : text("Analisar", "Analyse")}
        </button>
        {plan && plan.eligibleFiles > 0 && (phase === "planned" || phase === "confirming") && (
          phase === "planned" ? (
            <button type="button" className="rounded-md border border-border px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              onClick={() => setPhase("confirming")}>
              {text("Mover para a Reciclagem…", "Move to Recycle Bin…")}
            </button>
          ) : (
            <>
              <button type="button" className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                onClick={() => void clean()}>
                {text(`Confirmar: mover ${plan.eligibleFiles} ficheiros`, `Confirm: move ${plan.eligibleFiles} files`)}
              </button>
              <button type="button" className="rounded-md border border-border px-3 py-2 text-sm" onClick={() => setPhase("planned")}>{text("Cancelar", "Cancel")}</button>
            </>
          )
        )}
      </div>

      <div role="status" className="space-y-1 text-sm">
        {plan && phase !== "done" && (
          <p className="text-foreground">
            {plan.eligibleFiles === 0
              ? text("Não há ficheiros temporários antigos para mover.", "There are no old temporary files to move.")
              : text(`${plan.eligibleFiles} ficheiros elegíveis, ${formatBytes(plan.eligibleBytes)}.`, `${plan.eligibleFiles} eligible files, ${formatBytes(plan.eligibleBytes)}.`)}
            {text(` ${plan.recentFilesKept} ficheiros recentes ficam intocados.`, ` ${plan.recentFilesKept} recent files are left untouched.`)}
            {plan.truncated && text(" A pasta é muito grande: esta análise cobre só uma parte; repete depois de limpar.", " The folder is very large: this analysis covers only part of it; run it again after cleaning.")}
          </p>
        )}
        {result && (
          <p className="text-foreground">
            {text(`Movidos ${result.movedFiles} ficheiros (${formatBytes(result.movedBytes)}) para a Reciclagem.`, `Moved ${result.movedFiles} files (${formatBytes(result.movedBytes)}) to the Recycle Bin.`)}
            {result.failed > 0 && text(` ${result.failed} estavam em uso e ficaram no sítio.`, ` ${result.failed} were in use and stayed where they were.`)}
            {result.changedSkipped > 0 && text(` ${result.changedSkipped} mudaram depois da análise e não foram tocados.`, ` ${result.changedSkipped} changed after the analysis and were not touched.`)}
            {text(" O espaço em disco só é libertado quando esvaziares a Reciclagem.", " Disk space is only freed when you empty the Recycle Bin.")}
          </p>
        )}
        {error && <p className="text-destructive">{error}</p>}
      </div>

      {history.length > 0 && (
        <details className="text-sm text-muted-foreground">
          <summary className="cursor-pointer">{text("Histórico de limpezas", "Cleanup history")}</summary>
          <ul className="mt-2 space-y-1">
            {[...history].reverse().map((h) => (
              <li key={h.id}>
                <time dateTime={h.at}>{new Date(h.at).toLocaleString(text("pt-PT", "en-GB"))}</time>
                {" · "}{text(`${h.after.files} de ${h.before.files} ficheiros (${formatBytes(h.after.bytes)}) para a Reciclagem`, `${h.after.files} of ${h.before.files} files (${formatBytes(h.after.bytes)}) to the Recycle Bin`)}
                {h.after.failed > 0 ? text(` · ${h.after.failed} em uso`, ` · ${h.after.failed} in use`) : ""}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
