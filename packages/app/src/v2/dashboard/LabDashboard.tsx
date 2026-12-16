import { useAppLanguage } from "../../contexts/AppLanguageContext";
import { activityEventsForDisplay, securityEventPresentation } from "@/lib/securityEventPresentation";
/** Presentation structure from Design Lab src/SecurityPages.tsx Dashboard.
 * No service access or demo imports: the container supplies measured contracts.
 */
import { useId, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  FileSearch,
  Clock3,
  AlertTriangle,
} from "lucide-react";
import type {
  DashboardSummary,
  HardwareSnapshot,
  PcState,
  ScanHistoryEntry,
  SecurityEvent,
} from "@cybersafe/shared-types";
import {
  Badge,
  Button,
  Chart,
  Modal,
  PageHead,
  Panel,
  SectionTitle,
} from "../ui";
import { BrandScene, DashboardAtmosphere } from "./effects/Effects";
import { engineCards, dashboardVerdict, type VisualState } from "./model";
import type { RealtimeProtectionInfo } from "@/lib/protectionHealth";
import { cpuUsageDisplay } from "@/lib/cpuUsage";
import { gpuPresence, GPU_ABSENT_LABEL, GPU_PENDING_LABEL } from "@/lib/gpuDisplay";
import { ramUsageDisplay } from "@/lib/ramUsageDisplay";
import { useAppearance } from "@/contexts/AppearanceContext";
import { useTelemetryHistory } from "@/components/TelemetrySparkline";
import ProtectionControl, {
  type ProtectionPending,
} from "@/components/ProtectionControl";
import ProtectionDetails from "@/components/ProtectionDetails";
import { deriveProtectionLevel } from "@/lib/protectionHealth";
import { LabDiagnostics } from "./LabDiagnostics";
export type ReadPhase =
  | "a_consultar"
  | "pronto"
  | "sem_confirmacao"
  | "sem_ligacao"
  | "erro";
export interface DashboardProps {
  dashboard: DashboardSummary;
  isLoading: boolean;
  hardware?: HardwareSnapshot | null;
  pcState?: PcState | null;
  onScan?: (type: string, targetPath?: string) => void;
  onOpenScanner?: () => void;
  onOpenHistory?: () => void;
  onOpenPC?: () => void;
  realtime?: RealtimeProtectionInfo;
  onSetProtection?: (enabled: boolean) => void;
  onPauseProtection?: (minutes: number) => void;
  protectionPending?: ProtectionPending;
  serviceConnected?: boolean | null;
  serviceGeneration?: number;
  protectionError?: string | null;
  onDismissProtectionError?: () => void;
  events?: SecurityEvent[];
  eventsReadPhase?: ReadPhase;
}
export type HistoryReading = {
  phase: ReadPhase;
  entry: ScanHistoryEntry | null;
};
const readingCopy: Record<ReadPhase, string> = {
  a_consultar: "A consultar o serviço…",
  pronto: "Consulta confirmada",
  sem_confirmacao: "Leitura não confirmada",
  sem_ligacao: "Sem ligação ao serviço",
  erro: "Não foi possível consultar o serviço",
};
const readingCopyEn: Record<ReadPhase, string> = {
  a_consultar: "Reading service status…",
  pronto: "Service response confirmed",
  sem_confirmacao: "Reading unconfirmed",
  sem_ligacao: "No connection to the service",
  erro: "Could not read the service status",
};
export default function LabDashboard(
  p: DashboardProps & { history: HistoryReading },
) {
  const { language, text } = useAppLanguage();
  const { animate, effects } = useAppearance();
  const [details, setDetails] = useState(false),
    [control, setControl] = useState(false),
    [engine, setEngine] = useState<string | null>(null);
  const [timelineExpanded, setTimelineExpanded] = useState(false);
  const timelineId = useId();
  const engines = engineCards(p.dashboard.engineHealth, p.serviceConnected, language);
  const verdict = dashboardVerdict(p.dashboard, p.realtime, p.serviceConnected, language);
  const cpu = cpuUsageDisplay(
      p.serviceConnected === true ? p.hardware?.cpu : null, language
    ),
    ram = ramUsageDisplay(p.serviceConnected === true ? p.hardware?.ram : null, language);
  const samples = useTelemetryHistory("cpu", 2000);
  // GPU has the same measured-percentage/status contract; reuse the canonical
  // formatter without introducing another availability or percentage policy.
  const gpuUsage = cpuUsageDisplay(
    p.serviceConnected === true && p.hardware?.gpu
      ? {
          usage: p.hardware.gpu.usagePercent ?? NaN,
          usageStatus: p.hardware.gpu.usageStatus,
          usageUpdatedAt: p.hardware.gpu.usageUpdatedAt,
        }
      : null, language
  );
  const presence = gpuPresence(p.serviceConnected === true ? p.hardware?.gpu : null);
  const gpuText = presence === "absent"
    ? text(GPU_ABSENT_LABEL, "Not detected")
    : presence === "pending" ? text(GPU_PENDING_LABEL, "No GPU reading") : gpuUsage.text;
  const current = p.history.phase === "pronto" ? p.history.entry : null;
  const eventPhase =
    p.serviceConnected === false
      ? "sem_ligacao"
      : (p.eventsReadPhase ?? "a_consultar");
  const events =
    eventPhase === "pronto" ? activityEventsForDisplay(p.events ?? [], 12) : [];
  const selected = engines.find((e) => e.key === engine);
  const active = engines.filter((e) => e.state === "ACTIVE").length;
  const states = Object.fromEntries(
    engines.map((e) => [e.key, e.state]),
  ) as Record<string, VisualState>;
  return (
    <div
      className="v2-dashboard"
      lang={language}
      data-testid="v2-dashboard"
      data-reduced={!animate}
    >
      <PageHead
        eyebrow={text("CENTRO DE SEGURANÇA", "SECURITY CENTRE")}
        title={text("O essencial, sob controlo.", "Your security at a glance.")}
        description={text("Uma leitura clara da proteção e do desempenho do teu computador.", "See the protection and performance of your computer.")}
      >
        <details className="scan-options" onKeyDown={(event) => {
          if (event.key !== "Escape" || !event.currentTarget.open) return;
          event.preventDefault();
          event.stopPropagation();
          event.currentTarget.open = false;
          event.currentTarget.querySelector<HTMLElement>("summary")?.focus({ preventScroll: true });
        }}>
          <summary className="text-link">{text("Outras análises", "Other scans")}</summary>
          <div className="inset orbital-glass">
            <Button
              data-testid="scan-quick"
              disabled={!p.onScan || p.serviceConnected !== true}
              onClick={() => p.onScan?.("quick")}
            >
              {text("Análise Rápida ", "Quick scan ")}
            </Button>
            <Button
              data-testid="scan-full"
              disabled={!p.onScan || p.serviceConnected !== true}
              onClick={() => p.onScan?.("full")}
            >
              {text("Análise Profunda ", "Deep scan ")}
            </Button>
            <Button
              data-testid="scan-custom"
              disabled={
                !p.onScan ||
                p.serviceConnected !== true ||
                typeof window === "undefined" ||
                !window.electronAPI
              }
              onClick={async () => {
                if (
                  !p.onScan ||
                  p.serviceConnected !== true ||
                  typeof window === "undefined" ||
                  !window.electronAPI
                )
                  return;
                const path = await window.electronAPI.openFolderDialog();
                if (path) p.onScan("custom", path);
              }}
            >
              {text("Analisar uma Pasta ", "Scan a folder ")}
            </Button>
          </div>
        </details>
        {p.onOpenScanner && (
          <Button
            variant="primary"
            onClick={p.onOpenScanner}
            data-testid="dashboard-nova-analise"
          >
            <FileSearch size={16} />
            {text("Nova análise ", "New scan ")}
          </Button>
        )}
      </PageHead>
      {p.protectionPending && (
        <p className="notice subtle" role="status">
          {p.protectionPending === "starting"
            ? text("A ativar…", "Turning on…")
            : p.protectionPending === "stopping"
              ? text("A desligar…", "Turning off…")
              : text("A pausar…", "Pausing…")}{" "}
          {text("Pedido de proteção em curso. ", "Protection request in progress. ")}
        </p>
      )}
      {p.protectionError && (
        <div className="notice" role="alert">
          <p>{text("Não foi possível aplicar: ", "Could not apply: ")}{p.protectionError}</p>
          {p.onSetProtection && p.onPauseProtection && (
            <Button onClick={() => setControl(true)}>
              {text("Ver controlo de proteção ", "View protection controls ")}
            </Button>
          )}
          {p.onDismissProtectionError && (
            <Button variant="ghost" onClick={p.onDismissProtectionError}>
              {text("Fechar aviso ", "Dismiss notice ")}
            </Button>
          )}
        </div>
      )}
      <div className="dashboard-top">
        <Panel className="protection-hero orbital-glass">
          <DashboardAtmosphere />
          <div className="hero-copy">
            <div className="eyebrow">
              <span className={`tiny-square verdict-mark-${p.isLoading ? "proc" : verdict.tone}`} aria-hidden="true" />
              {text("ESTADO DA PROTEÇÃO ", "PROTECTION STATUS ")}
            </div>
            <h2>{p.isLoading ? text("A consultar a proteção…", "Checking protection…") : verdict.title}</h2>
            <p>{verdict.description}</p>
            <div className="hero-actions">
              <Button
                onClick={() => {
                  setDetails(true);
                  document.getElementById("dashboard-engines")?.scrollIntoView({
                    behavior: animate ? "smooth" : "instant",
                    block: "nearest",
                  });
                }}
              >
                {text("Ver estado dos motores ", "View engine status ")}
                <ArrowRight size={15} />
              </Button>
              {p.onSetProtection && p.onPauseProtection && (
                <Button variant="ghost" onClick={() => setControl(true)}>
                  {text("Controlar proteção ", "Control protection ")}
                </Button>
              )}
              <span className="caption">
                {p.serviceConnected === true && p.dashboard.engineHealth
                  ? text(`Relatório do serviço · ${active} de 4 motores ativos`, `Service report · ${active} of 4 engines active`)
                  : text("Motores sem leitura", "No engine reading")}
              </span>
            </div>
          </div>
          <BrandScene states={states} />
        </Panel>
        <Panel className="last-scan">
          <div className="metric-label">
            <span>{text("ÚLTIMA ANÁLISE", "LAST SCAN")}</span>
            <Clock3 size={16} />
          </div>
          {current ? (
            <>
              <h2>
                {current.type === "quick"
                  ? text("Análise rápida", "Quick scan")
                  : current.type === "full"
                    ? text("Análise completa", "Full scan")
                    : text("Análise personalizada", "Custom scan")}
              </h2>
              <p>{new Date(current.endedAt).toLocaleString(language === "en" ? "en-GB" : "pt-PT")}</p>
              <div className="scan-number">
                {Number.isFinite(current.filesAnalyzed)
                  ? current.filesAnalyzed
                  : "—"}
                <span>{text("ficheiros analisados", "files scanned")}</span>
              </div>
              <Badge
                tone={
                  current.status === "failed"
                    ? "crit"
                    : current.status === "cancelled"
                      ? "na"
                      : current.engineLimitations?.length
                        ? "warn"
                        : "ok"
                }
              >
                {current.status === "failed"
                  ? text("Falhou", "Failed")
                  : current.status === "cancelled"
                    ? text("Cancelada", "Cancelled")
                    : current.engineLimitations?.length
                      ? text("Cobertura parcial", "Partial coverage")
                      : text("Concluída", "Completed")}
              </Badge>
            </>
          ) : (
            <>
              <h2>
                {p.history.phase === "pronto"
                  ? text("Ainda sem análises registadas", "No scans recorded yet")
                  : text(readingCopy[p.history.phase], readingCopyEn[p.history.phase])}
              </h2>
              <p>
                {p.history.phase === "pronto"
                  ? text("O serviço confirmou uma lista vazia.", "The service confirmed an empty list.")
                  : text("A ausência de leitura não significa que o histórico esteja vazio.", "The scan history could not be read, so its contents are unknown.")}
              </p>
              <div className="scan-number">
                —<span>{text("ficheiros", "files")}</span>
              </div>
            </>
          )}
          {p.onOpenScanner && (
            <button className="text-link" onClick={p.onOpenScanner}>
              {text("Consultar resultados ", "View results ")}
              <ArrowUpRight size={14} />
            </button>
          )}
          {p.onOpenHistory && (
            <button className="text-link" onClick={p.onOpenHistory}>
              {text("Ver histórico completo ", "View full history ")}
              <ArrowRight size={14} />
            </button>
          )}
        </Panel>
      </div>
      <div id="dashboard-engines">
        <SectionTitle
          title={text("Os teus motores de análise", "Your scan engines")}
          detail={text("Estados independentes. Nenhuma suposição de proteção.", "Each engine reports its own status. Overall protection depends on the available readings.")}
          onLink={() => setDetails(true)}
          linkLabel={text("Explorar motores", "Explore engines")}
        />
      </div>
      <div
        className="engine-grid"
        data-testid="engine-grid"
        data-conexao={
          p.serviceConnected === true ? "confirmada" : "nao-confirmada"
        }
      >
        {engines.map((e) => (
          <div
            key={e.key}
            className="engine-card"
            data-glow={animate && effects.glow ? "on" : undefined}
            data-engine={e.key}
            data-state={e.report?.status ?? "sem-leitura"}
            data-coverage={e.report?.coverage ?? "unknown"}
          >
            <div className="engine-top">
              <span className="engine-symbol">{e.symbol}</span>
              <Badge
                tone={
                  e.state === "ACTIVE"
                    ? "ok"
                    : e.state === "DEGRADED"
                      ? "warn"
                      : e.state === "ERROR"
                        ? "crit"
                        : "na"
                }
              >
                {e.label}
              </Badge>
            </div>
            <h3>{e.name}</h3>
            <p>{e.kind}</p>
            <div className="engine-resource">{e.coverage}</div>
            <button className="engine-bottom" onClick={() => setEngine(e.key)}>
              <span>{text("Último relatório recebido", "Last report received")}</span>
              <ArrowUpRight size={15} />
              <span className="sr-only">{text("Detalhes de ", "Details for ")}{e.name}</span>
            </button>
          </div>
        ))}
      </div>
      <div className="dashboard-bottom">
        <Panel>
          <SectionTitle
            title={text("Atividade recente", "Recent activity")}
            detail={text(readingCopy[eventPhase], readingCopyEn[eventPhase])}
          />
          {events.length > 0 && (
          <ol id={timelineId} className="activity-list">
            {(timelineExpanded ? events : events.slice(0, 3)).map((e) => {
              const presentation = securityEventPresentation(e, language);
              const time = new Date(e.timestamp);
              const validTime = Number.isFinite(time.getTime());
              return (
              <li className="activity" key={e.id}>
                <span
                  aria-hidden="true"
                  className={`activity-icon ${["observed","requested","unknown"].includes(presentation.provenance) ? "state-na" : e.severity === "high" || e.severity === "critical" ? "state-error" : "state-loading"}`}
                >
                  <Clock3 size={14} />
                </span>
                <div className="activity-body">
                  <strong className="activity-message" tabIndex={0}>{presentation.text}</strong>
                  <p>{presentation.note}</p>
                  {(presentation.provenance !== "other" || language === "en") && e.summary && (
                    <details className="activity-original">
                      <summary>{text("Ver registo original", "View original record")}</summary>
                      <pre lang="pt-PT" tabIndex={0}>{e.summary}</pre>
                    </details>
                  )}
                </div>
                {validTime ? <time dateTime={time.toISOString()}>
                  {time.toLocaleTimeString(language, {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </time> : <span className="caption">{text("Hora indisponível", "Time unavailable")}</span>}
              </li>
              );
            })}
          </ol>
          )}
          {events.length === 0 && (
            <p>
              {eventPhase === "pronto"
                ? text("Sem eventos nesta consulta confirmada.", "No events in this confirmed reading.")
                : text("Sem uma lista atual confirmada. Nenhum evento é inventado.", "No current event list has been confirmed.")}
            </p>
          )}
          {events.length > 3 && (
            <Button className="timeline-toggle" variant="ghost" aria-controls={timelineId}
              aria-expanded={timelineExpanded} onClick={() => setTimelineExpanded(!timelineExpanded)}>
              {timelineExpanded ? text("Ver menos eventos", "Show fewer events") : text("Ver mais eventos", "Show more events")}
            </Button>
          )}
        </Panel>
        <Panel className="pc-summary">
          <SectionTitle
            title={text("O teu computador", "Your computer")}
            onLink={p.onOpenPC}
            linkLabel="PC Center"
          />
          <div className="mini-metrics">
            {[
              ["CPU", cpu.text],
              [text("Memória", "Memory"), ram.text],
              ["GPU", gpuText],
            ].map(([label, value]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          {cpu.state === "available" && p.serviceConnected === true ? (
            <Chart
              values={samples.map((s) => s.value)}
              label={text("CPU: amostras medidas pelo serviço", "CPU samples measured by the service")}
            />
          ) : (
            <p>
              {cpu.state === "stale"
                ? text("Gráfico suspenso: última leitura de CPU.", "Chart paused. Showing the last CPU reading.")
                : text("Ainda sem série de telemetria confirmada.", "No confirmed telemetry series yet.")}
            </p>
          )}
          <div className="panel-foot">
            <span>{text("Telemetria do serviço", "Service telemetry")}</span>
            <span>
              {cpu.updatedAt
                ? new Date(cpu.updatedAt).toLocaleTimeString("pt-PT")
                : text("Instante não comunicado", "Time not reported")}
            </span>
          </div>
        </Panel>
      </div>
      <LabDiagnostics {...p} />
      {p.dashboard.alerts.length > 0 && (
        <details className="dashboard-alerts">
          <summary>
            <AlertTriangle size={14} />
            {text(`Alertas reportados (${p.dashboard.alerts.length})`, `Reported alerts (${p.dashboard.alerts.length})`)}
          </summary>
          {p.dashboard.alerts.map((a) => (
            <p key={a.id}>
              {a.title}: {a.description}
            </p>
          ))}
        </details>
      )}
      {selected && (
        <Modal title={selected.name} onClose={() => setEngine(null)}>
          <Badge
            tone={
              selected.state === "ERROR"
                ? "crit"
                : selected.state === "DEGRADED"
                  ? "warn"
                  : selected.state === "ACTIVE"
                    ? "ok"
                    : "na"
            }
          >
            {selected.label}
          </Badge>
          <p className="dialog-copy">
            {selected.coverage}
            {text(
              ". Este estado descreve o último relatório recebido; a sua idade não é afirmada.",
              ". This status describes the last report received; its age is not stated.",
            )}
          </p>
          <div className="inset">
            {/* Frase curta normalizada na vista principal; o texto técnico do
                provider (ENOENT, caminhos) só dentro do detalhe técnico. */}
            <p>
              {selected.friendly?.texto ?? text("Sem detalhe confirmado pelo serviço.", "No detail confirmed by the service.")}
            </p>
            {selected.friendly?.contexto && <p className="dialog-copy">{selected.friendly.contexto}</p>}
            {selected.report?.detail && (
              <details>
                <summary>{text("Detalhe técnico", "Technical detail")}</summary>
                <p className="font-mono break-all">{selected.report.detail}</p>
              </details>
            )}
          </div>
          <div className="dialog-actions">
            <Button
              onClick={() => {
                setEngine(null);
                setDetails(true);
              }}
            >
              {text("Ver diagnóstico completo ", "View full diagnostics ")}
            </Button>
          </div>
        </Modal>
      )}
      {control && p.onSetProtection && p.onPauseProtection && (
        <Modal title={text("Controlo de proteção", "Protection controls")} onClose={() => setControl(false)}>
          <ProtectionControl
            realtime={p.realtime}
            pending={p.protectionPending ?? null}
            connected={p.serviceConnected ?? null}
            onSet={p.onSetProtection}
            onPause={p.onPauseProtection}
            error={p.protectionError}
            onDismiss={p.onDismissProtectionError}
          />
        </Modal>
      )}
      <ProtectionDetails
        engine={p.dashboard.engineHealth}
        overview={verdict.overview}
        level={deriveProtectionLevel(
          p.dashboard.systemStatus,
          p.dashboard.engineHealth,
          p.realtime,
        )}
        open={details}
        onClose={() => setDetails(false)}
        score={p.dashboard.riskScore ?? undefined}
      />
    </div>
  );
}
