import { useAppLanguage } from "../contexts/AppLanguageContext";
import { useState, useMemo } from "react";
import { FileBarChart, Download, Filter, Calendar, AlertTriangle, Shield, Activity, ArrowUpRight, Printer } from "lucide-react";
import { cn } from "@/lib/utils";
// Fonte central de textos/classes do nível de proteção (consumo READ-ONLY).
import { levelMeta, engineStatusText } from "@/lib/protectionHealth";
import { resolveIdentity } from "@/lib/buildIdentity";
import { wfpHealth } from "@cybersafe/shared-types";
import type { SecurityEvent, ThreatEvent, QuarantineEntry, ProtectionState, PcState, EngineSubsystemHealth, EngineHealth, ProtectionStatus, PcStateLevel, EngineSubsystemStatus } from "@cybersafe/shared-types";

export type ReportVerdict = "protected" | "attention" | "degraded" | "critical" | "unknown";
export type ReportTone = "green" | "amber" | "red" | "unknown";

export interface ReportHealth {
  verdict: ReportVerdict;
  tone: ReportTone;
  /** "Protegido" só com fontes reais. */
  canClaimProtected: boolean;
  /** Score REAL do serviço, ou null = indisponível (nunca 0). */
  score: number | null;
  dataAvailable: boolean;
  reason: string;
}

export interface ReportCategory {
  key: "security" | "performance" | "system" | "privacy";
  label: string;
  verdict: ReportVerdict;
  tone: ReportTone;
  available: boolean;
}

const VERDICT_RANK: Record<ReportVerdict, number> = {
  unknown: 0, protected: 1, attention: 2, degraded: 3, critical: 4,
};
const TONE_BY_VERDICT: Record<ReportVerdict, ReportTone> = {
  protected: "green", attention: "amber", degraded: "amber", critical: "red", unknown: "unknown",
};
const CATEGORY_LABELS: Record<ReportCategory["key"], string> = {
  security: "Segurança", performance: "Desempenho", system: "Sistema", privacy: "Privacidade",
};
const CATEGORY_LABELS_EN: typeof CATEGORY_LABELS = {
  security: "Security", performance: "Performance", system: "System", privacy: "Privacy",
};
const VERDICT_LABELS_EN: Record<ReportVerdict, string> = {
  unknown: "Status unknown", protected: "Protected", attention: "Attention", degraded: "Limited", critical: "Critical",
};

function reportTextHtml(value: string | undefined) {
  return (value ?? "").replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char] ?? char);
}

function worst(a: ReportVerdict, b: ReportVerdict): ReportVerdict {
  return VERDICT_RANK[a] >= VERDICT_RANK[b] ? a : b;
}

/**
 * Nível de proteção a partir da telemetria do serviço. Espelha as regras
 * centrais (`deriveProtectionLevel` em @/lib/protectionHealth e
 * `reportHealthFromCentralSources` em @cybersafe/core) — o relatório NÃO tem
 * opinião própria. A igualdade com a fonte central é fixada por teste.
 */
function protectionVerdict(
  status: ProtectionStatus | null | undefined,
  engine: EngineHealth | null | undefined,
): ReportVerdict {
  if (engine && engine.serviceRunning === false) return "critical";
  if (engine && [engine.yara, engine.hashDb, engine.clamav, engine.nativeEngine, wfpHealth(engine)]
    .some((sub) => sub && sub.status === "error")) return "critical";
  const unhealthy = engine?.anyEngineDegraded === true;
  switch (status) {
    case "critical": return "critical";
    case "attention": return unhealthy ? "degraded" : "attention";
    case "safe": return unhealthy ? "degraded" : "protected";
    case "degraded": return "degraded";
    default: return "unknown";
  }
}

function pcStateVerdict(level: PcStateLevel | null | undefined): ReportVerdict {
  switch (level) {
    case "good": return "protected";
    case "attention": return "attention";
    case "critical": return "critical";
    default: return "unknown";
  }
}

/**
 * Consolida as FONTES CENTRAIS (ProtectionState + PcState) num veredicto honesto.
 * Não calcula score: devolve exatamente o riskScore do serviço, ou null.
 * Invariantes: sem fontes ⇒ unknown; "degraded" nunca vira "protected";
 * sem ProtectionState nunca se afirma "Protegido"; ausente nunca é 0.
 */
export function reportHealthFromCentralSources(sources: {
  protectionStatus?: ProtectionStatus | null;
  engine?: EngineHealth | null;
  pcStateOverall?: PcStateLevel | null;
  riskScore?: number | null;
}): ReportHealth {
  const protection = protectionVerdict(sources.protectionStatus, sources.engine);
  const pcState = pcStateVerdict(sources.pcStateOverall);
  const dataAvailable = protection !== "unknown" || pcState !== "unknown";
  let verdict: ReportVerdict = dataAvailable ? worst(protection, pcState) : "unknown";
  if (protection === "unknown" && (pcState === "protected" || pcState === "unknown")) {
    verdict = "unknown";
  }
  const raw = sources.riskScore;
  const score = typeof raw === "number" && Number.isFinite(raw)
    ? Math.max(0, Math.min(100, Math.round(raw)))
    : null;

  const reasons: string[] = [];
  if (protection === "unknown" && pcState === "unknown") reasons.push("sem estado de proteção nem PcState disponíveis");
  else {
    if (protection !== "unknown") reasons.push(`proteção: ${protection}`);
    if (pcState !== "unknown") reasons.push(`PC: ${pcState}`);
    if (protection === "unknown") reasons.push("estado de proteção indisponível");
  }
  if (score === null) reasons.push("riskScore indisponível");

  return {
    verdict,
    tone: TONE_BY_VERDICT[verdict],
    canClaimProtected: verdict === "protected" && dataAvailable && protection !== "unknown",
    score,
    dataAvailable,
    reason: reasons.join(" · "),
  };
}

/** Linhas "Categorias" do relatório — derivadas do PcState; sem PcState = Indisponível. */
export function reportCategoriesFromPcState(
  pcState: Partial<Record<ReportCategory["key"], PcStateLevel>> | null | undefined,
): ReportCategory[] {
  return (Object.keys(CATEGORY_LABELS) as ReportCategory["key"][]).map((key) => {
    const level = pcState ? pcState[key] : undefined;
    const available = level === "good" || level === "attention" || level === "critical";
    const verdict = available ? pcStateVerdict(level) : "unknown";
    return { key, label: CATEGORY_LABELS[key], verdict, tone: available ? TONE_BY_VERDICT[verdict] : "unknown", available };
  });
}

interface ReportsPageProps {
  events: SecurityEvent[];
  threats: ThreatEvent[];
  quarantine: QuarantineEntry[];
  protection: ProtectionState | null;
  pcState: PcState | null;
}

type SeverityFilter = "all" | "low" | "medium" | "high" | "critical";

const severityCopy: Record<SeverityFilter, [string, string]> = {
  all: ["Todas", "All"],
  critical: ["Crítica", "Critical"],
  high: ["Alta", "High"],
  medium: ["Média", "Medium"],
  low: ["Baixa", "Low"],
};

export default function ReportsPage({ events, threats, quarantine, protection, pcState }: ReportsPageProps) {
  const { language, text } = useAppLanguage();
  const severityLabel = (severity: SeverityFilter) => Object.hasOwn(severityCopy, severity)
    ? text(...severityCopy[severity]) : text("Desconhecida", "Unknown");
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>("all");
  /* Estado do caminho do PDF. Cinco casos e cada um diz o que aconteceu:
     - inerte: ainda ninguém pediu nada;
     - a_guardar: o pedido vai;
     - guardado: há caminho REAL devolvido pelo main, e é esse que se mostra;
     - erro: a mensagem DEVOLVIDA, não uma nossa;
     - impressao: o relatório abriu na janela de impressão (caminho antigo).
     `canceled: true` volta a `inerte` em silêncio — fechar o diálogo de
     gravação não é uma falha e não se anuncia como tal. */
  const [pdfEstado, setPdfEstado] = useState<
    | { tipo: "inerte" }
    | { tipo: "a_guardar" }
    | { tipo: "guardado"; caminho: string }
    | { tipo: "erro"; mensagem: string }
    | { tipo: "impressao" }
  >({ tipo: "inerte" });

  const filteredThreats = useMemo(() => {
    if (severityFilter === "all") return threats;
    return threats.filter(t => t.severity === severityFilter);
  }, [threats, severityFilter]);

  const stats = useMemo(() => ({
    totalEvents: events.length,
    totalThreats: threats.length,
    highCritical: threats.filter(t => t.severity === "high" || t.severity === "critical").length,
    quarantined: quarantine.length,
    sources: [...new Set(threats.map(t => t.source))],
  }), [events, threats, quarantine]);

  // ── Fontes centrais (nunca opinião própria do relatório) ──
  // O relatório consome ProtectionState (status + engine + stats.riskScore) e
  // PcState (overall + categorias + findings). Sem fontes ⇒ "Desconhecido",
  // nunca "Protegido"; score ausente ⇒ "Indisponível", nunca 0.
  const health = useMemo(() => reportHealthFromCentralSources({
    protectionStatus: protection?.status ?? null,
    engine: protection?.engine ?? null,
    pcStateOverall: pcState?.overall ?? null,
    riskScore: protection?.stats?.riskScore ?? null,
  }), [protection, pcState]);

  const categories = useMemo(() => reportCategoriesFromPcState(pcState ?? null), [pcState]);

  // O veredicto vem das fontes centrais; o texto/classe do nível vem do
  // protectionHealth central. "unknown" não existe lá — tratamos como tal.
  const verdictLabel = language === "en" ? VERDICT_LABELS_EN[health.verdict] : health.verdict === "unknown"
    ? "Estado desconhecido"
    : levelMeta(health.verdict as Exclude<ReportVerdict, "unknown">).shortLabel;
  const statusBadge: ReportTone = health.tone;
  const badgeClass = statusBadge === "green"
    ? "badge-green"
    : statusBadge === "red"
      ? "badge-red"
      : statusBadge === "amber"
        ? "badge-amber"
        : "badge-gray";
  const bigClass = statusBadge === "green" ? "green" : statusBadge === "unknown" ? "gray" : "amber";
  const scoreText = health.score === null ? text("Indisponível", "Unavailable") : `${health.score}/100`;

  // Findings: vêm do PcState (fonte central). "Sem threats" ≠ "saudável".
  const findings = useMemo(() => {
    const fromPcState = pcState?.findings ?? [];
    return fromPcState.slice(0, 4);
  }, [pcState]);

  const severityColor = (s: string) => {
    switch (s) {
      case "critical": return "text-cyber-red bg-cyber-red/10 border-cyber-red/30";
      case "high": return "text-cyber-red bg-cyber-red/10 border-cyber-red/20";
      case "medium": return "text-cyber-yellow bg-cyber-yellow/10 border-cyber-yellow/20";
      case "low": return "text-cyber-green bg-cyber-green/10 border-cyber-green/20";
      default: return "text-muted-foreground bg-secondary/50 border-border";
    }
  };

  /** Nome de ficheiro sugerido: só data, nunca um caminho do utilizador. */
  function nomeSugerido(now: Date): string {
    const dois = (n: number) => String(n).padStart(2, "0");
    return `cybersafe-relatorio-${now.getFullYear()}-${dois(now.getMonth() + 1)}-${dois(now.getDate())}.pdf`;
  }

  /** O caminho antigo: janela de impressão, onde o próprio utilizador escolhe
      «guardar como PDF». Mantido de propósito — é a única rota que funciona
      sem o bridge do main. */
  function abrirParaImpressao(html: string) {
    if (window.electronAPI?.openReportWindow) {
      void window.electronAPI.openReportWindow(html);
      setPdfEstado({ tipo: "impressao" });
      return;
    }
    const win = window.open("", "_blank", "width=860,height=640");
    if (!win) {
      setPdfEstado({ tipo: "erro", mensagem: text("O navegador bloqueou a janela de impressão; nada foi guardado.", "The browser blocked the print window. Nothing was saved.") });
      return;
    }
    win.document.write(html);
    win.document.close();
    win.focus();
    // A impressão é disparada pelo próprio utilizador no diálogo; se a janela
    // já tiver fechado antes disto, não há nada para reportar — e dizemos porquê.
    setTimeout(() => { try { win.print(); } catch { /* janela fechada entretanto */ } }, 400);
    setPdfEstado({ tipo: "impressao" });
  }

  /** Gravação real do PDF pelo main (diálogo de escolha + renderização A4).
      Só afirmamos o que o `result` devolve: caminho, cancelamento ou a mensagem
      de erro dele. Sem caminho não há frase de sucesso, e `canceled` não é
      erro — fechar o diálogo é uma resposta legítima e fica em silêncio. */
  async function guardarPdf(html: string, nome: string) {
    const api = window.electronAPI?.exportReportPdf;
    if (typeof api !== "function") {
      setPdfEstado({
        tipo: "erro",
        mensagem: text("Esta janela não tem o guardador de PDF do CyberSafe. Usa «Abrir para imprimir».", "PDF saving is unavailable in this window. Use ‘Open for printing’."),
      });
      return;
    }
    setPdfEstado({ tipo: "a_guardar" });
    try {
      const result = await api(html, nome);
      if (result.canceled === true) {
        setPdfEstado({ tipo: "inerte" });
        return;
      }
      if (result.success && typeof result.path === "string" && result.path !== "") {
        setPdfEstado({ tipo: "guardado", caminho: result.path });
        return;
      }
      setPdfEstado({
        tipo: "erro",
        mensagem: result.error ?? text("A gravação não devolveu caminho nem razão; não se pode afirmar que guardou.", "The save operation returned no path or reason. Saving could not be confirmed."),
      });
    } catch (e) {
      setPdfEstado({
        tipo: "erro",
        mensagem: e instanceof Error ? e.message : text("A gravação do PDF falhou sem mensagem.", "PDF saving failed without an error message."),
      });
    }
  }

  const exportPdf = (destino: "pdf" | "impressao" = "pdf") => {
    // Gera o relatório A4 e entrega-o ao destino escolhido: gravação real por
    // `exportReportPdf` (default) ou a janela de impressão, que continua
    // disponível e é a única rota fora do Electron.
    const now = new Date();
    const hostname = typeof window !== "undefined" && window.location?.hostname ? window.location.hostname : "";
    const pcName = reportTextHtml(hostname || text("Este computador", "This computer"));
    const buildVersion = resolveIdentity().version;
    const version = buildVersion === "desconhecida" ? text("Não confirmada", "Unconfirmed") : reportTextHtml(buildVersion);
    const rows = filteredThreats.slice(0, 50).map((t) => `
      <tr>
        <td>${new Date(t.createdAt).toLocaleString(language)}</td>
        <td><span class="sev sev-${reportTextHtml(t.severity)}">${severityLabel(t.severity)}</span></td>
        <td>${reportTextHtml(t.domain || t.source)}</td>
        <td>${reportTextHtml(t.source)}</td>
        <td>${reportTextHtml(t.summary)}</td>
      </tr>`).join("");

    // Estado geral: veredicto das FONTES CENTRAIS (reportHealthFromCentralSources).
    // "degraded"/"attention"/"critical" nunca são apresentados como "Protegido",
    // e sem fontes o estado é "Desconhecido" — não "Seguro".
    const statusLabel = verdictLabel;

    // Motores — estado real derivado de protection.engine (quando disponível).
    const engineEntries: { name: string; status: string; detail: string }[] = [];
    const engine = protection?.engine;
    if (engine) {
      const subsystems: Array<[string, EngineSubsystemHealth | undefined]> = [
        ["YARA", engine.yara],
        ["Hash DB", engine.hashDb],
        ["ClamAV", engine.clamav],
        ["Native Engine", engine.nativeEngine],
        // Nao se escreve so "Firewall": este campo e o MODULO WFP do CyberSafe
        // (engine.ts:762-765 deriva-o de wfpFilter.isActive()). O Windows
        // Firewall e outra coisa, e o produto ainda nao o consulta — por isso
        // entra como desconhecido, nunca como desligado.
        [text("Filtro WFP (CyberSafe)", "CyberSafe WFP filter"), wfpHealth(engine)],
      ];
      for (const [name, sub] of subsystems) {
        if (!sub) continue;
        engineEntries.push({
          name,
          status: sub.status,
          // Passa pela fonte unica de verdade. Antes isto duplicava a copy e
          // ainda mentia: um motor "degraded" ou "error" recebia "Indisponível",
          // que e um estado que o servico NAO reportou.
          detail: sub.detail ?? engineStatusText(sub.status, language),
        });
      }
      // Linha do Windows Firewall: o produto ainda nao o consulta, e isso e o que
      // se diz. Inventar "desligado" aqui seria afirmar o que nao foi medido.
      engineEntries.push({
        name: "Windows Firewall",
        status: "unknown",
        detail: text("Não verificado — o CyberSafe ainda não consultou o estado do Firewall do Windows neste relatório.", "Windows Firewall status was not verified for this report."),
      });
    }
    // Estado por motor: o relatório espelha o status real. "degraded" nunca
    // aparece como "Ok"/verde, e "unavailable"/"error" são mostrados como tal.
    const subsystemTone = (status: string) =>
      status === "active" ? "green" : status === "degraded" ? "medium" : status === "error" ? "high" : "gray";
    const engineRows = engineEntries.map((e) => `
      <tr>
        <td>${e.name}</td>
        <td><span class="sev sev-${subsystemTone(e.status)}">${engineStatusText(e.status as EngineSubsystemStatus, language)}</span></td>
        <td>${reportTextHtml(e.detail)}</td>
      </tr>`).join("");
    const engineEmpty = engineEntries.length === 0
      ? `<tr><td colspan="3" class="lbl">${text("Telemetria de motores indisponível — estado não avaliado.", "Engine readings unavailable. Status was not evaluated.")}</td></tr>`
      : engineRows;

    // Categorias: derivados do PcState. Sem PcState ⇒ "Indisponível" (nunca "Ok").
    const categoryRows = categories.map((c) => {
      const label = language === "en" ? CATEGORY_LABELS_EN[c.key] : c.label;
      if (!c.available) {
        return `<div class="mini"><span class="k">${label}</span><span class="v"><span class="sev sev-gray">${text("Indisponível", "Unavailable")}</span></span></div>`;
      }
      const cls = c.tone === "green" ? "green" : c.verdict === "critical" ? "high" : "medium";
      const status = c.verdict === "protected" ? text("Bom", "Good") : c.verdict === "critical" ? text("Crítico", "Critical") : text("Atenção", "Attention");
      return `<div class="mini"><span class="k">${label}</span><span class="v"><span class="sev sev-${cls}">${status}</span></span></div>`;
    }).join("");

    // Findings: fonte central PcState. Ausentes ⇒ desconhecido, não "saudável".
    const findingsBlock = findings.length > 0
      ? findings.map((f) => {
        const cls = f.severity === "urgent" ? "high" : f.severity === "attention" ? "medium" : f.severity === "recommended" ? "low" : "gray";
        return `<div class="mini"><span class="k"><span class="sev sev-${cls}">${reportTextHtml(f.severity.toUpperCase())}</span></span><span class="v">${reportTextHtml(f.title)}</span></div>`;
      }).join("") + (stats.totalThreats > 0 ? `<div class="mini"><span class="k"><span class="sev sev-medium">${text("Atenção", "Attention")}</span></span><span class="v">${text(`${stats.totalThreats} ameaça(s) registada(s)`, `${stats.totalThreats} recorded threat(s)`)}</span></div>` : "")
      : `<div class="mini"><span class="k"><span class="sev sev-gray">${text("Desconhecido", "Unknown")}</span></span><span class="v">${text("Sem findings reportados pelo PC Center", "PC Center reported no findings")}</span></div>`;

    const html = `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8" />
<title>${text("Relatório de Segurança — CyberSafe", "Security Report — CyberSafe")}</title>
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: 'Segoe UI', system-ui, sans-serif; color: #16242a; margin: 0 auto; max-width: 820px; }
  .header { display: flex; align-items: flex-start; justify-content: space-between; gap: 24px; padding-bottom: 16px; border-bottom: 2px solid #0ea5b7; margin-bottom: 20px; }
  .brand { display: flex; align-items: center; gap: 12px; }
  .brand .logo { width: 40px; height: 40px; border-radius: 10px; background: linear-gradient(135deg, #0d9488, #0ea5b7); display: flex; align-items: center; justify-content: center; color: #fff; font-weight: 700; font-size: 16px; }
  .brand h1 { font-size: 22px; margin: 0; color: #0a3346; }
  .brand .sub { font-size: 12px; color: #5a7a85; margin: 2px 0 0; }
  .meta { text-align: right; font-size: 11px; color: #5a7a85; line-height: 1.65; font-family: 'Segoe UI Mono', Consolas, monospace; }
  .meta b { color: #0a3346; }
  h2 { font-size: 13px; font-weight: 700; color: #0a3346; text-transform: uppercase; letter-spacing: .05em; margin: 22px 0 10px; }
  h2 .accent { color: #0ea5b7; }
  .summary { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 8px; }
  .summary .status { grid-column: span 1; }
  .card { border: 1px solid #d8e4e8; border-radius: 10px; padding: 12px 14px; background: #fbfdfd; }
  .card .lbl { font-size: 10px; text-transform: uppercase; letter-spacing: .04em; color: #7a949e; margin-bottom: 4px; }
  .card .big { font-size: 22px; font-weight: 700; }
  .card .big.green { color: #138a4b; }
  .card .big.amber { color: #b45309; }
  .card .big.gray { color: #68777d; }
  .badge { display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 600; }
  .badge-green { background: #e4f6ec; color: #138a4b; border: 1px solid #b7e6cb; }
  .badge-amber { background: #fdf1e2; color: #b45309; border: 1px solid #f0d5a8; }
  .badge-red { background: #fdeaea; color: #c0392b; border: 1px solid #f2b8b0; }
  .badge-cyan { background: #e3f5f7; color: #0e6b78; border: 1px solid #b7e2e8; }
  .badge-gray { background: #eef2f4; color: #4a5b62; border: 1px solid #d5dee1; }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .mini { display: flex; justify-content: space-between; align-items: baseline; padding: 8px 2px; border-bottom: 1px solid #edf3f5; font-size: 12px; }
  .mini:last-child { border-bottom: none; }
  .mini .k { color: #4a6670; }
  .mini .v { font-weight: 600; color: #16242a; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  th { text-align: left; padding: 7px 8px; background: #0ea5b7; color: #fff; font-size: 9.5px; text-transform: uppercase; letter-spacing: .04em; }
  td { padding: 7px 8px; border-bottom: 1px solid #e4eef1; }
  tr:nth-child(even) td { background: #f7fbfb; }
  .sev { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 9.5px; font-weight: 700; }
  .sev-critical, .sev-high { background: #fdeaea; color: #c0392b; }
  .sev-medium { background: #fdf1e2; color: #b45309; }
  .sev-low { background: #e4f6ec; color: #138a4b; }
  .sev-green { background: #e4f6ec; color: #138a4b; }
  .sev-gray { background: #eef2f4; color: #68777d; }
  .nothreat { padding: 14px; border: 1px dashed #b7e6cb; border-radius: 8px; background: #f3fbf6; color: #138a4b; font-weight: 600; font-size: 12px; text-align: center; }
  .footer { margin-top: 28px; padding-top: 12px; border-top: 1px solid #e4eef1; font-size: 9.5px; color: #8aa2ab; line-height: 1.6; }
  .footer p { margin: 2px 0; }
  .section-break { break-inside: avoid; }
  @media print { body { max-width: none; } }
</style>
</head>
<body>
  <div class="header">
    <div class="brand">
      <div class="logo">CS</div>
      <div>
        <h1>${text("CyberSafe — Relatório de Segurança", "CyberSafe — Security Report")}</h1>
        <div class="sub">${text("Resumo consolidado do estado de proteção do sistema", "Summary of system protection status")}</div>
      </div>
    </div>
    <div class="meta">
      <b>${text("Data/hora", "Date and time")}:</b> ${now.toLocaleString(language)}<br/>
      <b>${text("Computador", "Computer")}:</b> ${pcName}<br/>
      <b>${text("Estado do PC", "PC status")}:</b> ${pcState?.overall ? reportTextHtml(pcState.overall) : text("Indisponível", "Unavailable")}<br/>
      <b>${text("Versão CyberSafe", "CyberSafe version")}:</b> ${version}
    </div>
  </div>

  <h2>${text("Resumo principal", "Summary")}</h2>
  <div class="summary">
    <div class="card status">
      <div class="lbl">${text("Estado geral (fontes centrais)", "Overall status (central readings)")}</div>
      <div style="margin-bottom:4px"><span class="badge ${badgeClass}">${statusLabel}</span></div>
      <div class="lbl" style="margin-top:6px">${text("Pontuação de proteção (serviço)", "Protection score (service)")}</div>
      <div class="big ${bigClass}" style="${health.score === null ? "font-size:15px" : ""}">${scoreText}</div>
      <div class="lbl">${health.canClaimProtected ? text("Proteção ativa nos componentes reportados", "Protection active in the reported components") : text("Ver abaixo o detalhe por componente", "See the status of each component below")}</div>
    </div>
    <div class="card">
      <div class="lbl">${text("Ameaças detetadas", "Threats detected")}</div>
      <div class="big ${stats.totalThreats > 0 ? "amber" : "green"}">${stats.totalThreats}</div>
      <div class="lbl" style="margin-top:6px">${text("Alta + Crítica", "High + Critical")}</div>
      <div class="lbl">${stats.highCritical}</div>
    </div>
    <div class="card">
      <div class="lbl">${text("Eventos analisados", "Events analysed")}</div>
      <div class="big">${stats.totalEvents}</div>
      <div class="lbl" style="margin-top:6px">${text("Em quarentena", "In quarantine")}</div>
      <div class="lbl">${stats.quarantined}</div>
    </div>
  </div>

  <div class="grid2 section-break">
    <div>
      <h2>${text("Motores de análise", "Scan engines")}</h2>
      <table>
        <thead><tr><th>${text("Motor", "Engine")}</th><th>${text("Estado", "Status")}</th><th>${text("Detalhe", "Details")}</th></tr></thead>
        <tbody>${engineEmpty}</tbody>
      </table>
    </div>
    <div>
      <h2>${text("Categorias", "Categories")} <span class="accent">(PcState)</span></h2>
      <div class="card" style="padding:6px 14px">
        ${categoryRows}
      </div>

      <h2>${text("Observações principais", "Main findings")} <span class="accent">(PcState)</span></h2>
      <div class="card" style="padding:6px 14px">
        ${findingsBlock}
      </div>
    </div>
  </div>

  <h2>${text("Ameaças detetadas", "Threats detected")}</h2>
  ${stats.totalThreats > 0 ? `
  <table class="section-break">
    <thead><tr><th>${text("Data/hora", "Date and time")}</th><th>${text("Gravidade", "Severity")}</th><th>${text("Tipo", "Type")}</th><th>${text("Fonte", "Source")}</th><th>${text("Resumo", "Summary")}</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>` : `<div class="nothreat">${text("Nenhuma ameaça registada no período analisado.", "No threats recorded in the selected period.")} ${health.canClaimProtected ? text("Proteção ativa nos componentes reportados.", "Protection active in the reported components.") : text("Isto não indica que o sistema esteja saudável — consulte o estado de proteção acima.", "See the protection status above to assess system health.")}</div>`}

  <div class="footer">
    <p>${text("Este relatório resume o estado observado pelo CyberSafe e não constitui auditoria formal.", "This report summarises the status observed by CyberSafe. It is not a formal audit.")}</p>
    <p>${text("Ausência de ameaças detetadas não significa garantia absoluta de segurança.", "A scan without detections does not guarantee security.")}</p>
    <p>${text("Documento gerado pela aplicação CyberSafe Assistant em", "Document generated by CyberSafe Assistant on")} ${now.toLocaleString(language)}.</p>
  </div>
</body>
</html>`;

    if (destino === "pdf") {
      void guardarPdf(html, nomeSugerido(now));
      return;
    }
    abrirParaImpressao(html);
  };

  return (
    <div lang={language} className="p-8 h-full flex flex-col space-y-6 animate-in fade-in duration-500">
      <div className="flex items-center justify-between shrink-0">
        <div>
          <h1 className="text-2xl font-bold font-mono tracking-tight">
            {text("Relatórios ", "Reports ")}<span className="text-primary">{text("&amp; Análise", "and Analysis")}</span>
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            {text("Resumo consolidado de segurança e histórico de eventos ", "Consolidated security summary and event history ")}
          </p>
        </div>
        {/* Duas ações separadas porque são duas coisas diferentes: gravar o
            PDF pelo CyberSafe (diálogo de escolha + A4 real) e abrir a janela
            de impressão, que era o único caminho que existia e continua a
            existir. A segunda é a reserva quando não há bridge. */}
        <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={() => exportPdf("pdf")}
            disabled={pdfEstado.tipo === "a_guardar"}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 transition-colors text-sm font-mono disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            {pdfEstado.tipo === "a_guardar" ? text("A guardar…", "Saving…") : text("Guardar PDF", "Save PDF")}
          </button>
          <button
            type="button"
            onClick={() => exportPdf("impressao")}
            className="flex items-center gap-2 px-4 py-2 rounded-lg border border-border text-foreground hover:bg-secondary/60 transition-colors text-sm font-mono"
          >
            <Printer className="w-4 h-4" />
            {text("Abrir para imprimir ", "Open for printing ")}
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 shrink-0">
        {[
          { label: text("Eventos Totais", "Total events"), value: stats.totalEvents, icon: Activity, color: "text-primary" },
          { label: text("Ameaças", "Threats"), value: stats.totalThreats, icon: AlertTriangle, color: stats.totalThreats > 0 ? "text-cyber-yellow" : "text-cyber-green" },
          { label: text("Alta + Crítica", "High and critical"), value: stats.highCritical, icon: AlertTriangle, color: stats.highCritical > 0 ? "text-cyber-red" : "text-cyber-green" },
          { label: text("Em Quarentena", "Quarantined"), value: stats.quarantined, icon: Shield, color: "text-cyber-cyan" },
          { label: text("Fontes Ativas", "Active sources"), value: stats.sources.length, icon: ArrowUpRight, color: "text-primary" },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="bg-card cyber-border rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Icon className={cn("w-4 h-4", color)} />
              <span className="text-xs text-muted-foreground font-mono uppercase tracking-wider">{label}</span>
            </div>
            <span className={cn("text-2xl font-bold font-mono", color)}>{value}</span>
          </div>
        ))}
      </div>

      {/* Severity Filter */}
      <div className="flex items-center gap-3 shrink-0">
        <Filter className="w-4 h-4 text-muted-foreground" />
        <span className="text-xs text-muted-foreground font-mono uppercase">{text("Severidade:", "Severity:")}</span>
        {(["all", "critical", "high", "medium", "low"] as SeverityFilter[]).map(f => (
          <button
            key={f}
            onClick={() => setSeverityFilter(f)}
            className={cn(
              "px-3 py-1.5 text-xs font-mono rounded border transition-all",
              severityFilter === f
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-secondary/50 text-muted-foreground border-border hover:bg-secondary/50"
            )}
          >
            {severityLabel(f)}
          </button>
        ))}
        <span className="text-xs text-muted-foreground font-mono ml-auto">
          {filteredThreats.length}{text(" resultado(s) ", " results ")}
        </span>
      </div>

      {/* Threat Table */}
      <div className="cyber-border rounded-xl flex-1 overflow-hidden flex flex-col">
        <div className="grid grid-cols-12 gap-4 items-center p-4 border-b border-border/50 bg-sidebar/50 text-xs font-mono font-semibold text-muted-foreground uppercase tracking-wider shrink-0">
          <div className="col-span-2">{text("Data / Hora", "Date / time")}</div>
          <div className="col-span-2">{text("Severidade", "Severity")}</div>
          <div className="col-span-3">{text("Tipo", "Type")}</div>
          <div className="col-span-4">{text("Resumo", "Summary")}</div>
          <div className="col-span-1 text-right">{text("Fonte", "Source")}</div>
        </div>
        <div className="flex-1 overflow-y-auto scrollbar-hide">
          {filteredThreats.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-muted-foreground space-y-4">
              <FileBarChart className="w-12 h-12 opacity-20" />
              <p className="font-mono text-sm">{text("Nenhuma ameaça registada com esta severidade", "No threats recorded at this severity")}</p>
            </div>
          ) : (
            <div className="flex flex-col">
              {filteredThreats.map((threat, idx) => (
                <div
                  key={threat.summary + threat.createdAt + idx}
                  className="grid grid-cols-12 gap-4 items-center p-4 border-b border-border hover:bg-secondary/30 transition-colors"
                >
                  <div className="col-span-2 text-xs font-mono text-muted-foreground flex items-center gap-2">
                    <Calendar className="w-3 h-3" />
                    {new Date(threat.createdAt).toLocaleString(language, { dateStyle: "short", timeStyle: "short" })}
                  </div>
                  <div className="col-span-2">
                    <span className={cn("text-[10px] font-mono uppercase px-2 py-1 rounded border", severityColor(threat.severity))}>
                      {severityLabel(threat.severity)}
                    </span>
                  </div>
                  <div className="col-span-3 text-xs font-mono text-foreground truncate">{threat.domain || threat.source}</div>
                  <div className="col-span-4 text-xs font-mono text-muted-foreground truncate" title={threat.summary}>
                    {threat.summary}
                  </div>
                  <div className="col-span-1 text-right text-[10px] font-mono text-muted-foreground uppercase">
                    {threat.source}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Confirmação do que ACONTECEU, não uma promessa genérica. `guardado`
          só existe com o caminho devolvido pelo main; `canceled` não chega a
          aqui (volta a `inerte`, em silêncio); `erro` mostra a mensagem
          recebida. `impressao` é o caminho antigo e diz o que ele exige ao
          utilizador. */}
      {pdfEstado.tipo === "guardado" && (
        <div className="fixed bottom-6 right-6 z-[110] animate-in slide-in-from-bottom-4 max-w-[min(100%-3rem,42rem)]" role="status" aria-live="polite">
          <div className="px-4 py-3 rounded-lg bg-card border border-primary/30 shadow-lg text-sm font-mono text-primary flex items-start gap-2">
            <Download className="w-4 h-4 mt-0.5 shrink-0" aria-hidden />
            <span className="break-all">{text("PDF guardado em: ", "PDF saved to: ")}{pdfEstado.caminho}</span>
            <button
              type="button"
              onClick={() => setPdfEstado({ tipo: "inerte" })}
              className="ml-auto shrink-0 underline underline-offset-2 text-xs"
            >
              {text("Fechar ", "Close ")}
            </button>
          </div>
        </div>
      )}

      {pdfEstado.tipo === "impressao" && (
        <div className="fixed bottom-6 right-6 z-[110] animate-in slide-in-from-bottom-4 max-w-[min(100%-3rem,32rem)]" role="status" aria-live="polite">
          <div className="px-4 py-3 rounded-lg bg-card border border-primary/30 shadow-lg text-sm font-mono text-primary flex items-start gap-2">
            <Printer className="w-4 h-4 mt-0.5 shrink-0" aria-hidden />
            <span>{text("Relatório aberto na janela de impressão — aí escolhe «Guardar como PDF».", "The report opened in the print window. Choose ‘Save as PDF’ there.")}</span>
            <button
              type="button"
              onClick={() => setPdfEstado({ tipo: "inerte" })}
              className="ml-auto shrink-0 underline underline-offset-2 text-xs"
            >
              {text("Fechar ", "Close ")}
            </button>
          </div>
        </div>
      )}

      {pdfEstado.tipo === "erro" && (
        <div className="fixed bottom-6 right-6 z-[110] animate-in slide-in-from-bottom-4 max-w-[min(100%-3rem,36rem)]" role="alert" aria-live="assertive">
          <div className="px-4 py-3 rounded-lg bg-card border border-destructive/40 shadow-lg text-sm font-mono text-destructive flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden />
            <span>{pdfEstado.mensagem}</span>
            <button
              type="button"
              onClick={() => setPdfEstado({ tipo: "inerte" })}
              className="ml-auto shrink-0 underline underline-offset-2 text-xs"
            >
              {text("Fechar ", "Close ")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
