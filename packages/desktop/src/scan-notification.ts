import { languageText, type AppLanguage, type ScanState } from "@cybersafe/shared-types";

type CompletionState = Pick<ScanState, "status" | "filesTotal" | "filesScanned" | "filesAnalyzed" | "filesInconclusive" | "filesFailed" | "threatsFound">;

const count = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;

/** Completion is not a clean verdict. Uses only the service's measured counters. */
export function scanCompletionNotification(state: CompletionState, language: AppLanguage = "pt-PT"): string | null {
  const text = (pt: string, en: string) => languageText(language, pt, en);
  if (state.status === "failed") {
    return text("Não foi possível concluir a análise. Consulte o histórico para ver o motivo.", "The scan could not be completed. See the scan history for the reason.");
  }
  if (state.status === "cancelled") {
    return text("Análise cancelada. Consulte o histórico para ver os resultados parciais.", "Scan cancelled. See the scan history for partial results.");
  }
  if (state.status !== "completed") return null;

  const considered = count(state.filesTotal) || count(state.filesScanned);
  const hasAnalyzed = typeof state.filesAnalyzed === "number" && Number.isFinite(state.filesAnalyzed);
  const analyzed = count(state.filesAnalyzed);
  const inconclusive = count(state.filesInconclusive);
  const failed = count(state.filesFailed);
  const threats = count(state.threatsFound);

  let files: string;
  if (!hasAnalyzed) {
    files = `${considered} ${considered === 1 ? text("ficheiro considerado", "file considered") : text("ficheiros considerados", "files considered")}`;
  } else if (considered > analyzed) {
    files = text(`${analyzed} de ${considered} ficheiros analisados`, `${analyzed} of ${considered} files scanned`);
  } else {
    files = `${analyzed} ${analyzed === 1 ? text("ficheiro analisado", "file scanned") : text("ficheiros analisados", "files scanned")}`;
  }

  const detections = threats === 0
    ? text("nenhuma ameaça detetada", "no threats detected")
    : `${threats} ${threats === 1 ? text("ameaça detetada", "threat detected") : text("ameaças detetadas", "threats detected")}`;
  const limitations = [];
  if (inconclusive > 0) {
    limitations.push(`${inconclusive} ${inconclusive === 1 ? text("verificação inconclusiva", "inconclusive check") : text("verificações inconclusivas", "inconclusive checks")}`);
  }
  if (failed > 0) {
    limitations.push(`${failed} ${failed === 1 ? text("ficheiro não analisado", "file not scanned") : text("ficheiros não analisados", "files not scanned")}`);
  }
  if (!hasAnalyzed || analyzed === 0) {
    limitations.push(text("não há análise de ficheiros confirmada", "no file scans confirmed"));
  }

  const prefix = inconclusive > 0 || failed > 0
    ? text("Análise parcial", "Partial scan")
    : hasAnalyzed && analyzed > 0 ? text("Análise concluída", "Scan completed") : text("Análise terminada", "Scan ended");
  return `${prefix}: ${files}, ${detections}${limitations.length ? `; ${limitations.join("; ")}` : ""}.`;
}
