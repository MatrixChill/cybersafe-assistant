/**
 * consolidatedPdfTemplate.ts
 *
 * Gera o documento HTML profissional pronto para renderização A4 e printToPDF (AG-20).
 *
 * Regras cruciais:
 * - Capa e identidade CyberSafe Assistant profissional.
 * - Formato A4 com paginação controlada e suporte a relatórios extensos.
 * - Não inventa métricas e não transforma valores desconhecidos em zero.
 * - Sanitização de HTML estrita em todos os campos dinâmicos.
 * - Remoção de dados sensíveis quando hidePersonalData está ativo.
 */
import type { ConsolidatedScanReport } from "@/lib/consolidatedScanReport";

function esc(valor: unknown): string {
  return String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function dataHora(iso: string, language: "pt-PT" | "en" = "pt-PT"): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return language === "en" ? "unreadable date" : "data ilegível";
  return d.toLocaleString(language === "en" ? "en-GB" : "pt-PT", { dateStyle: "short", timeStyle: "short" });
}

export function generateConsolidatedPdfHtml(report: ConsolidatedScanReport, language: "pt-PT" | "en" = "pt-PT"): string {
  const L = (pt: string, en: string): string => (language === "en" ? en : pt);
  const { stats, filterApplied, entries, limitations, summaryText } = report;
  const hidePersonal = filterApplied.hidePersonalData ?? false;

  const rowsHtml = entries.map((entry, idx) => {
    const statusClass = entry.status === "completed" && !entry.isPartial ? "status-ok" : entry.status === "failed" ? "status-crit" : "status-warn";
    const statusLabel = entry.status === "completed" ? (entry.isPartial ? L("Parcial", "Partial") : L("Concluída", "Completed")) : entry.status === "cancelled" ? L("Cancelada", "Cancelled") : L("Falhou", "Failed");

    return `
      <tr>
        <td class="mono font-bold">${idx + 1}</td>
        <td class="mono">${esc(entry.id)}</td>
        <td class="uppercase">${esc(entry.type)}</td>
        <td><span class="badge ${statusClass}">${esc(statusLabel)}</span></td>
        <td class="mono">${esc(dataHora(entry.startedAt, language))}</td>
        <td class="mono text-right">${entry.filesConsidered ?? "—"}</td>
        <td class="mono text-right">${entry.filesAnalyzed ?? "—"}</td>
        <td class="mono text-right ${(entry.threatsFound ?? 0) > 0 ? "text-crit font-bold" : ""}">${entry.threatsFound ?? "—"}</td>
        <td class="mono text-right">${esc(entry.durationFormatted)}</td>
      </tr>
      ${entry.filesInconclusive !== 0 ? `<tr><td></td><td colspan="8">
        <b>${L("Resultados inconclusivos", "Inconclusive results")}: ${esc(entry.filesInconclusive ?? L("não reportados", "not reported"))}</b><br>
        ${L("Motivos", "Reasons")}: ${esc(entry.inconclusiveReasons ?? L("não reportados", "not reported"))}<br>
        ${L("Motores", "Engines")}: ${esc(entry.inconclusiveEngines ?? L("não reportados", "not reported"))}. ${L("As contagens por motor podem referir-se ao mesmo ficheiro.", "Per-engine counts may refer to the same file.")}
      </td></tr>` : ""}
    `;
  }).join("\n");

  const limitationsBlock = limitations.length > 0
    ? `
      <div class="section-card limitacoes-box">
        <h3>${L("Limitações Medidas de Cobertura e Motores", "Measured Coverage and Engine Limitations")}</h3>
        <p>${L("Durante as análises selecionadas foram reportadas as seguintes limitações pelos motores locais:", "The local engines reported the following limitations during the selected scans:")}</p>
        <ul>
          ${limitations.map((lim) => `<li><b>${esc(lim)}</b></li>`).join("\n")}
        </ul>
      </div>
    `
    : "";

  return `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'" />
<title>CyberSafe Assistant — ${L("Relatório Consolidado de Segurança", "Consolidated Security Report")}</title>
<style>
  @page {
    size: A4 portrait;
    margin: 15mm 12mm 15mm 12mm;
    @bottom-right {
      content: "${L("Página ", "Page ")}" counter(page) "${L(" de ", " of ")}" counter(pages);
      font-family: 'Segoe UI', system-ui, sans-serif;
      font-size: 9pt;
      color: #64748b;
    }
  }

  body {
    font-family: 'Segoe UI', -apple-system, system-ui, sans-serif;
    color: #0f172a;
    background: #ffffff;
    margin: 0;
    padding: 0;
    font-size: 10pt;
    line-height: 1.5;
  }

  /* Capa e Cabeçalho */
  .header-card {
    border-bottom: 2px solid #0284c7;
    padding-bottom: 14px;
    margin-bottom: 20px;
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
  }

  .brand-title {
    font-size: 20pt;
    font-weight: 800;
    color: #0f172a;
    letter-spacing: -0.02em;
    margin: 0;
  }

  .brand-subtitle {
    font-size: 11pt;
    color: #0284c7;
    font-weight: 600;
    margin-top: 2px;
  }

  .report-meta {
    text-align: right;
    font-size: 8.5pt;
    color: #64748b;
    font-family: Consolas, monospace;
  }

  /* Resumo Executivo */
  .section-title {
    font-size: 12pt;
    font-weight: 700;
    color: #1e293b;
    margin: 16px 0 8px;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    border-left: 3px solid #0284c7;
    padding-left: 8px;
  }

  .exec-summary {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    padding: 12px 14px;
    font-size: 9.5pt;
    color: #334155;
    margin-bottom: 16px;
  }

  /* Grelha de Métricas */
  .metrics-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 10px;
    margin-bottom: 20px;
  }

  .metric-box {
    background: #ffffff;
    border: 1px solid #cbd5e1;
    border-radius: 6px;
    padding: 10px;
    text-align: center;
  }

  .metric-value {
    font-size: 16pt;
    font-weight: 800;
    font-family: Consolas, monospace;
    color: #0f172a;
  }

  .metric-label {
    font-size: 7.5pt;
    font-weight: 600;
    color: #64748b;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    margin-top: 2px;
  }

  /* Tabela de Análises */
  table.report-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 8.5pt;
    margin-top: 8px;
    margin-bottom: 20px;
  }

  table.report-table th {
    background: #f1f5f9;
    border-bottom: 2px solid #cbd5e1;
    color: #475569;
    font-weight: 700;
    padding: 6px 8px;
    text-align: left;
    text-transform: uppercase;
    font-size: 7.5pt;
    letter-spacing: 0.03em;
  }

  table.report-table td {
    padding: 6px 8px;
    border-bottom: 1px solid #e2e8f0;
  }

  .mono {
    font-family: Consolas, monospace;
  }

  .text-right {
    text-align: right;
  }

  .font-bold {
    font-weight: 700;
  }

  .uppercase {
    text-transform: uppercase;
  }

  /* Badges */
  .badge {
    display: inline-block;
    padding: 1px 6px;
    border-radius: 4px;
    font-size: 7.5pt;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .status-ok { background: #dcfce7; color: #166534; }
  .status-warn { background: #fef3c7; color: #92400e; }
  .status-crit { background: #fee2e2; color: #991b1b; }
  .text-crit { color: #dc2626; }

  /* Limitações */
  .limitacoes-box {
    background: #fffbeb;
    border: 1px solid #fde68a;
    border-radius: 6px;
    padding: 10px 14px;
    margin-bottom: 20px;
    font-size: 8.5pt;
  }

  .limitacoes-box h3 {
    margin: 0 0 4px;
    font-size: 9.5pt;
    color: #92400e;
  }

  .limitacoes-box ul {
    margin: 4px 0 0;
    padding-left: 18px;
    color: #78350f;
  }

  /* Rodapé Legal */
  .report-footer {
    border-top: 1px solid #cbd5e1;
    padding-top: 10px;
    margin-top: 25px;
    font-size: 7.5pt;
    color: #64748b;
    line-height: 1.4;
  }
</style>
</head>
<body>

  <!-- Cabeçalho Oficial -->
  <div class="header-card">
    <div>
      <h1 class="brand-title">CYBERSAFE ASSISTANT</h1>
      <div class="brand-subtitle">${L("Relatório Consolidado de Segurança e Análises", "Consolidated Security and Scan Report")}</div>
    </div>
    <div class="report-meta">
      <div><b>${L("Emissão", "Issued")}:</b> ${esc(dataHora(report.generatedAt, language))}</div>
      <div><b>${L("Âmbito", "Scope")}:</b> ${esc(hidePersonal ? L("Dados pessoais ocultados", "Personal data hidden") : L("Completo", "Full"))}</div>
      <div><b>${L("Total de Sessões", "Total Sessions")}:</b> ${stats.totalScans}</div>
    </div>
  </div>

  <!-- Resumo Executivo -->
  <div class="section-title">${L("Resumo Executivo", "Executive Summary")}</div>
  <div class="exec-summary">
    ${esc(summaryText)}
  </div>

  <!-- Métricas Consolidadas -->
  <div class="metrics-grid">
    <div class="metric-box">
      <div class="metric-value">${stats.completedScans}</div>
      <div class="metric-label">${L("Concluídas", "Completed")}</div>
    </div>
    <div class="metric-box">
      <div class="metric-value" style="color: ${stats.partialScans > 0 ? "#b45309" : "#0f172a"};">${stats.partialScans}</div>
      <div class="metric-label">${L("Parciais / Inconclusivas", "Partial / Inconclusive")}</div>
    </div>
    <div class="metric-box">
      <div class="metric-value">${stats.totalFilesAnalyzed ?? "—"}</div>
      <div class="metric-label">${L("Ficheiros Analisados", "Files Scanned")}</div>
    </div>
    <div class="metric-box">
      <div class="metric-value" style="color: ${(stats.totalThreatsFound ?? 0) > 0 ? "#dc2626" : "#16a34a"};">${stats.totalThreatsFound ?? "—"}</div>
      <div class="metric-label">${L("Ocorrências de deteção", "Detection occurrences")}</div>
    </div>
  </div>

  ${limitationsBlock}

  <!-- Tabela Cronológica de Análises -->
  <div class="section-title">${L("Cronologia das Análises Consolidadas", "Timeline of Consolidated Scans")} (${entries.length})</div>
  <table class="report-table">
    <thead>
      <tr>
        <th style="width: 24px;">#</th>
        <th>${L("ID da Sessão", "Session ID")}</th>
        <th>${L("Tipo", "Type")}</th>
        <th>${L("Resultado", "Result")}</th>
        <th>${L("Início", "Start")}</th>
        <th class="text-right">${L("Considerados", "Considered")}</th>
        <th class="text-right">${L("Analisados", "Scanned")}</th>
        <th class="text-right">${L("Ocorrências", "Occurrences")}</th>
        <th class="text-right">${L("Duração", "Duration")}</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>

  <!-- Rodapé e Declaração de Metodologia -->
  <div class="report-footer">
    <p><b>${L("Nota de Metodologia e Limites de Responsabilidade:", "Methodology Note and Limits of Responsibility:")}</b></p>
    <p>${L(
      "Este relatório consolida os resultados medidos de sessões de análise executadas localmente pelo CyberSafe Assistant. «Ficheiros considerados» inclui ficheiros ignorados pela política de exclusão ou ilegíveis. «Ficheiros analisados» reflete exclusivamente o que foi verificado pelos motores ativos. A ausência de deteções não constitui garantia absoluta de segurança ou isenção de código malicioso.",
      "This report consolidates the measured results of scan sessions run locally by CyberSafe Assistant. \"Files considered\" includes files skipped by the exclusion policy or that could not be read. \"Files scanned\" reflects only what the active engines checked. The absence of detections is not an absolute guarantee of security or of freedom from malicious code.",
    )}</p>
    <p>${L(
      "Os totais somam ocorrências entre análises; não representam ameaças nem ficheiros únicos. Campos não registados surgem como —. A participação individual dos motores só é conhecida quando o histórico a regista.",
      "Totals add up occurrences across scans; they do not represent unique threats or files. Fields that were not recorded appear as —. Each engine's individual contribution is only known when the history records it.",
    )}</p>
    <p>${L("CyberSafe Assistant · Prova de Aptidão Profissional · 2026", "CyberSafe Assistant · Professional Aptitude Project (PAP) · 2026")}</p>
  </div>

</body>
</html>`;
}
