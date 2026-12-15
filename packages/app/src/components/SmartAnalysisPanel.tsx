import { useState } from "react";
import { useAppLanguage } from "@/contexts/AppLanguageContext";
import type { HardwareSnapshot, ProcessSnapshot } from "@cybersafe/shared-types";
import { analyseComputer, type OptimizationReport } from "@/lib/optimizationEngine";
import { reliableCpuTemp } from "@/components/PowerPlanPanel";

const actionHint: Record<string, string> = {
  "temp-cleanup": "Usa o cartão «Ficheiros temporários antigos» abaixo.",
  "startup-review": "Usa o cartão «Programas de arranque» abaixo.",
  "power-plan": "Usa o cartão «Plano de energia» abaixo.",
  "close-apps": "O CyberSafe não fecha programas por ti: podes ter trabalho por guardar.",
};
const actionHintEn: Record<string, string> = {
  "temp-cleanup": "Use the \"Old temporary files\" card below.",
  "startup-review": "Use the \"Startup programs\" card below.",
  "power-plan": "Use the \"Power plan\" card below.",
  "close-apps": "CyberSafe does not close programs for you: you may have unsaved work.",
  none: "",
};

/** «Analisar»: diagnóstico completo, só de leitura. Nada no computador é alterado. */
export default function SmartAnalysisPanel({ hardware, processes }: { hardware?: HardwareSnapshot | null; processes?: ProcessSnapshot[] }) {
  const bridge = typeof window === "undefined" ? undefined : window.electronAPI?.optimization;
  const [report, setReport] = useState<OptimizationReport | null>(null);
  const [running, setRunning] = useState(false);
  const [analysedAt, setAnalysedAt] = useState<number | null>(null);
  const { language, text } = useAppLanguage();
  const hints = language === "en" ? actionHintEn : actionHint;

  async function analyse() {
    if (running) return;
    setRunning(true);
    const settle = async <T,>(p: Promise<T> | undefined): Promise<T | null> => { try { return (await p) ?? null; } catch { return null; } };
    const [tempPlan, startup, power] = await Promise.all([
      settle(bridge?.planTempCleanup?.()),
      settle(bridge?.startupApps?.()),
      settle(bridge?.powerPlans?.(reliableCpuTemp(hardware))),
    ]);
    const now = Date.now();
    setReport(analyseComputer({ hardware: hardware ?? null, processes: processes ?? [], startup, tempPlan, power, now, language }));
    setAnalysedAt(now);
    setRunning(false);
  }

  return (
    <section className="stat-card space-y-3 p-4" aria-labelledby="smart-analysis-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="smart-analysis-title" className="text-base font-semibold text-foreground">{text("Analisar o computador", "Analyse the computer")}</h2>
          <p className="row-meta mt-1">{text("Lê memória, processador, discos, programas de arranque, ficheiros temporários e energia. Não altera nada.", "Reads memory, processor, disks, startup programs, temporary files and power. Changes nothing.")}</p>
        </div>
        <button type="button" className="rounded-md border border-border px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          disabled={running} onClick={() => void analyse()}>
          {running ? text("A analisar…", "Analysing…") : report ? text("Analisar de novo", "Analyse again") : text("Analisar", "Analyse")}
        </button>
      </div>
      <div role="status" aria-live="polite" className="space-y-2">
        {report && report.findings.length === 0 && (
          <p className="text-sm text-foreground">{text("Não encontrei nada a otimizar com base nas leituras atuais.", "Nothing to optimise based on the current readings.")}</p>
        )}
        {report && report.findings.length > 0 && (
          <ul className="space-y-2">
            {report.findings.map((f) => (
              <li key={f.id} className="rounded-md border border-border p-3">
                <p className="text-sm font-medium text-foreground">
                  {f.severity === "attention" ? text("Atenção · ", "Attention · ") : ""}{f.title}
                </p>
                <p className="row-meta mt-1">{text("Medido: ", "Measured: ")}{f.evidence}</p>
                <p className="mt-1 text-sm text-foreground">{f.recommendation}</p>
                {hints[f.action] && <p className="row-meta mt-1">{hints[f.action]}</p>}
              </li>
            ))}
          </ul>
        )}
        {report && report.notMeasured.length > 0 && (
          <p className="row-meta">{text("Sem leitura atual, não avaliado: ", "No current reading, not assessed: ")}{report.notMeasured.join(", ")}.</p>
        )}
        {analysedAt && <p className="row-meta">{text("Análise de ", "Analysis at ")}{new Date(analysedAt).toLocaleTimeString(text("pt-PT", "en-GB"))}.</p>}
      </div>
    </section>
  );
}
