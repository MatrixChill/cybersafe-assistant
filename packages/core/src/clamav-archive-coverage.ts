/** ClamAV reports these coverage warnings as FOUND, using the same output as signatures. */
export function clamavArchiveCoverageWarning(signature: string) {
  if (/^Heuristics\.Limits\.Exceeded\b/i.test(signature)) {
    return {
      reason: "limits-exceeded",
      detail: "Análise não concluída: o ficheiro excede os limites internos do ClamAV.",
    } as const;
  }
  if (/^Heuristics\.Encrypted(?:\.|$)/i.test(signature)) {
    return {
      reason: "encrypted-content",
      detail: "O ClamAV não conseguiu inspecionar o conteúdo cifrado.",
    } as const;
  }
  return undefined;
}
