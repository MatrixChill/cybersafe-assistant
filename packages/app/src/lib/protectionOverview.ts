import type { DashboardSummary, EngineHealth } from "@cybersafe/shared-types";
import { languageText, realtimeCoverage, realtimeCoverageFacts, type AppLanguage } from "@cybersafe/shared-types";
import { deriveProtectionLevel, type ProtectionLevel, type RealtimeProtectionInfo } from "./protectionHealth";

/**
 * ── UMA decisão semântica para o estado da proteção ────────────────────────
 *
 * O Dashboard, a barra lateral, a faixa de sessão e a janela de detalhes
 * descrevem o MESMO estado medido. Antes, cada um voltava a decidir por si —
 * e a barra lateral e o modal chegavam a inferir "motores operacionais" por
 * comparação do TEXTO do título do Dashboard. Uma frase é apresentação, não
 * contrato: mudar a cópia mudava o estado, e o resultado foi o ecrã a dizer
 * "4 de 4 motores ativos" ao lado de "Proteção precisa de atenção".
 *
 * Esta função é a única autoridade. Os consumidores leem `kind`, `tone` e a
 * contagem de motores; nenhum compara títulos.
 *
 * Regras, por ordem:
 *  1. Sem ligação confirmada → `unconfirmed`.
 *  2. Erro de motor ou serviço parado → `critical`.
 *  3. Monitorização indisponível/pausada/desligada/não confirmada → o estado
 *     próprio, porque é a análise contínua que está em causa.
 *  4. Quatro motores ativos, sem ameaças críticas, sem perdas, e o ÚNICO
 *     limite é o filtro WFP opcional não iniciado neste perfil →
 *     `operational-network-off`: os motores estão operacionais e o filtro de
 *     rede é dito na sua própria linha, sem alarme geral.
 *  5. Quatro motores ativos e o único limite é a cobertura do tempo real
 *     ainda não confirmada (caminhos em espera ou não recuperados, watcher
 *     indeterminado) → `coverage-unconfirmed`: eixo próprio, com os números,
 *     em vez de "Proteção com limitações" ao lado de "4 de 4 motores".
 *     Histórico TODO recuperado não é limite atual e não bloqueia o passo 4.
 *  6. Qualquer outro limite real → `limited`.
 *  7. Caso contrário → `operational`.
 *
 * O WFP não desaparece em nenhum ramo: `networkFilter` continua a ser
 * publicado e a linha própria do modal continua a mostrá-lo. O que muda é não
 * se transformar um filtro opcional ausente num alerta grave sobre os motores.
 */
export type ProtectionTone = "ok" | "warn" | "crit" | "na";

export type ProtectionOverviewKind =
  | "unconfirmed"
  | "critical"
  | "monitoring-paused"
  | "monitoring-off"
  | "monitoring-unverified"
  | "operational-network-off"
  | "coverage-unconfirmed"
  | "limited"
  | "operational";

export type NetworkFilterState = "active" | "optional-off" | "inactive" | "error" | "unknown";

export interface ProtectionOverview {
  kind: ProtectionOverviewKind;
  level: ProtectionLevel;
  title: string;
  description: string;
  tone: ProtectionTone;
  enginesActive: number;
  enginesTotal: number;
  allEnginesActive: boolean;
  networkFilter: NetworkFilterState;
  /** Limitações reportadas pelo serviço, sem duplicados vazios. */
  reasons: string[];
}

const CORE_ENGINES = ["yara", "hashDb", "clamav", "nativeEngine"] as const;

const OPTIONAL_NETWORK_DETAIL = /sem tentativa de ativação neste perfil/i;

function networkFilterState(engine?: EngineHealth): NetworkFilterState {
  const wfp = engine?.wfp;
  if (!wfp) return "unknown";
  if (wfp.status === "active") return "active";
  if (wfp.status === "error") return "error";
  if (wfp.status === "unavailable" && OPTIONAL_NETWORK_DETAIL.test(wfp.detail ?? "")) return "optional-off";
  if (wfp.status === "unavailable" || wfp.status === "degraded") return "inactive";
  return "unknown";
}

function limitationText(reasons: string[], language: AppLanguage): string {
  return reasons.length ? languageText(language,
    ` Limitações reportadas: ${reasons.slice(0, 2).join(" · ")}.`,
    " See the original diagnostics in Protection status for the reported limits.",
  ) : "";
}

export function protectionOverview(
  d: DashboardSummary,
  realtime: RealtimeProtectionInfo | undefined,
  connected: boolean | null | undefined,
  language: AppLanguage = "pt-PT",
): ProtectionOverview {
  const text = (pt: string, en: string) => languageText(language, pt, en);
  const engine = d.engineHealth;
  const reports = CORE_ENGINES.map((key) => engine?.[key]).filter(
    (sub): sub is NonNullable<typeof sub> => !!sub,
  );
  const enginesTotal = reports.length > 0 ? reports.length : CORE_ENGINES.length;
  const enginesActive = reports.filter((sub) => sub.status === "active").length;
  const allEnginesActive = reports.length === CORE_ENGINES.length && enginesActive === CORE_ENGINES.length;
  const reasons = (engine?.degradedReasons ?? []).map((r) => r.trim()).filter((r) => r !== "");
  const networkFilter = networkFilterState(engine);
  const level = deriveProtectionLevel(d.systemStatus, engine, realtime);
  const base = { level, enginesActive, enginesTotal, allEnginesActive, networkFilter, reasons };

  if (connected !== true) {
    return {
      ...base,
      kind: "unconfirmed",
      title: text("Ligação não confirmada", "Connection unconfirmed"),
      description: text("Sem leitura atual do serviço. Não é possível confirmar o estado de proteção.", "No current service reading. Protection status could not be confirmed."),
      tone: "na",
    };
  }

  if (level === "critical") {
    return {
      ...base,
      kind: "critical",
      title: text("Proteção com limitações", "Protection has limitations"),
      description:
        text("O relatório recebido contém erros ou sinais críticos.", "The service reported errors or critical signals.") +
        (reasons.length ? limitationText(reasons, language) : text(" Consulta o estado de cada motor.", " Check the status of each engine.")),
      tone: "crit",
    };
  }

  if (realtime?.disponivel === false) {
    return {
      ...base,
      kind: "monitoring-unverified",
      title: text("Monitorização indisponível", "Monitoring status unavailable"),
      description: text("A leitura da monitorização está indisponível; consulta os detalhes da proteção.", "Monitoring status is unavailable. See the protection details."),
      tone: "warn",
    };
  }
  if (realtime?.pausedUntil) {
    return {
      ...base,
      kind: "monitoring-paused",
      title: text("Monitorização em pausa", "Monitoring paused"),
      description: text("O serviço reportou uma pausa. Os motores mantêm estados independentes.", "The service reported a pause. Each engine has its own status."),
      tone: "warn",
    };
  }
  if (realtime?.enabled === false) {
    return {
      ...base,
      kind: "monitoring-off",
      title: text("Monitorização desligada", "Monitoring off"),
      description: text("A análise contínua está desligada. As análises manuais continuam disponíveis.", "Continuous scanning is off. Manual scans are still available."),
      tone: "warn",
    };
  }
  if (realtime?.enabled !== true) {
    return {
      ...base,
      kind: "monitoring-unverified",
      title: text("Monitorização não verificada", "Monitoring unconfirmed"),
      description: text("O serviço ainda não confirmou se a análise contínua está ligada.", "The service has not confirmed whether continuous scanning is on."),
      tone: "warn",
    };
  }

  const coverage = realtimeCoverage(engine);
  const coverageConfirmed = coverage.state === "complete" || coverage.state === "recovered";
  const isCoverageReason = (reason: string) => /^Cobertura do tempo real não confirmada/i.test(reason);
  const isOptionalNetworkReason = (reason: string) => /filtro wfp/i.test(reason) && OPTIONAL_NETWORK_DETAIL.test(reason);
  const enginesHealthy =
    engine?.serviceRunning === true &&
    engine.osLayerHealthy !== false &&
    allEnginesActive &&
    (networkFilter === "optional-off" || networkFilter === "active") &&
    (d.highSeverityEvents ?? 0) === 0;
  const onlyOptionalNetworkLimits =
    enginesHealthy &&
    networkFilter === "optional-off" &&
    (d.riskScore ?? 0) >= 100 &&
    coverageConfirmed &&
    reasons.every(isOptionalNetworkReason);

  if (onlyOptionalNetworkLimits) {
    return {
      ...base,
      kind: "operational-network-off",
      title: text("Motores de análise operacionais", "Scan engines operational"),
      description:
        text("Os quatro motores de análise estão ativos. A proteção de rede adicional do CyberSafe não está ativada neste perfil.", "All four scan engines are active. CyberSafe's additional network protection is not enabled for this profile."),
      tone: "ok",
    };
  }

  if (enginesHealthy && !coverageConfirmed && reasons.every((r) => isCoverageReason(r) || isOptionalNetworkReason(r))) {
    const numbers = realtimeCoverageFacts(coverage, language).join("; ");
    return {
      ...base,
      kind: "coverage-unconfirmed",
      title: coverage.state === "recovering" ? text("Cobertura do tempo real em recuperação", "Recovering real-time coverage") : text("Cobertura do tempo real não confirmada", "Real-time coverage unconfirmed"),
      description: coverage.state === "recovering"
        ? text(`${enginesActive} motores operacionais. A proteção em tempo real está a recuperar algumas análises pendentes: ${numbers}.`, `${enginesActive} engines are operational. CyberSafe is recovering pending scans: ${numbers}.`)
        : text(`${enginesActive} motores operacionais, mas a cobertura do tempo real tem lacunas por resolver: ${numbers}. Faz uma análise manual das pastas afetadas.`, `${enginesActive} engines are operational. Real-time coverage still has gaps: ${numbers}. Run a manual scan of the affected folders.`),
      tone: "warn",
    };
  }

  if (level !== "protected") {
    return {
      ...base,
      kind: "limited",
      title: text("Proteção com limitações", "Protection has limitations"),
      description:
        text("Consulta a cobertura e os limites reportados antes de interpretar os resultados.", "Review coverage and the reported limits before interpreting scan results.") +
        limitationText(reasons, language),
      tone: "warn",
    };
  }

  return {
    ...base,
    kind: "operational",
    title: text("Monitorização ligada", "Monitoring on"),
    description: text("Estado reportado pelo serviço. Não confirma cobertura integral do Windows.", "The service reported this status. It does not confirm full Windows coverage."),
    tone: "ok",
  };
}

/** Rótulo curto para a barra lateral, derivado do estado real — não do título. */
export function protectionEnginesBadge(overview: ProtectionOverview): string {
  if (overview.kind === "unconfirmed") return "A verificar";
  if (overview.allEnginesActive) return `${overview.enginesActive} de ${overview.enginesTotal} motores ativos`;
  return `${overview.enginesActive} de ${overview.enginesTotal} motores ativos`;
}
