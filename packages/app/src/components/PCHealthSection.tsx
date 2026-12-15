import { useRef, useState, useEffect } from "react";
import {
  ShieldCheck,
  ShieldAlert,
  ShieldQuestion,
  Cpu,
  MemoryStick,
  HardDrive,
  Server,
  Wifi,
  Flame,
  AlertTriangle,
  RefreshCw,
  CheckCircle2,
  Info,
  CircleAlert,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppLanguage } from "../contexts/AppLanguageContext";
import { classeDeUso } from "@/lib/healthBands";
import type { WindowsFirewallState, WindowsHealthSnapshot, WindowsHealthStatus } from "@cybersafe/shared-types";
import { buildHealthAlertsFromSnapshot } from "@cybersafe/shared-types";
import type { HealthAlert, HealthAlertSeverity } from "@cybersafe/shared-types";
import { isAppShuttingDown, onAppShutdown, runUnlessShuttingDown } from "@/lib/shutdownState";
import { withDeadline } from "@/lib/deadline";
import {
  estadoTcp,
  estadoTcpTitle,
  tcpStatusLabel,
  formatEndpoint,
  formatOwningProcess,
  formatRemote,
} from "@/lib/netConnectionsView";

/**
 * Prazo máximo de UMA leitura de saúde do Windows.
 *
 * Medido nesta máquina: o motor responde em ~3 s (51 KB de snapshot). Uma
 * resposta que não chegue em 20 s é, para o utilizador, ausência de resposta — e
 * tem de terminar num estado honesto em vez de girar para sempre.
 */
export const WINDOWS_HEALTH_TIMEOUT_MS = 20_000;
export const WINDOWS_HEALTH_TIMEOUT_TEXT =
  "A saúde do Windows não respondeu no prazo esperado. O serviço pode estar ocupado.";
export const WINDOWS_HEALTH_ERROR_TEXT =
  "Erro de leitura da saúde do Windows. O serviço pode não estar ativo.";

/**
 * O que a linha do Firewall do Windows pode dizer, e com que palavra.
 *
 * Os três estados não são um: «A verificar…» é um pedido em voo, «Não
 * verificado» é ausência de leitura fiável e «Não foi possível verificar» é uma
 * rejeição. Confundi-los produz o defeito que este produto já apanhou: uma
 * leitura falhada mostrada como «desligado». E o firewall da Microsoft não é o
 * filtro WFP do CyberSafe — por isso a linha se chama «Firewall do Windows» e o
 * estado neutro nunca herda a cor do «Desligado».
 */
// eslint-disable-next-line react-refresh/only-export-components
export function estadoFirewallPC(
  firewall: WindowsFirewallState | null | undefined,
  aVerificar = false,
  falhaDeLeitura = false,
  language: "pt-PT" | "en" = "pt-PT",
): { valor: string; detalhe: string; cor?: "ok" | "crit" } {
  const en = language === "en";
  if (firewall?.available) {
    const perfis = (firewall.profiles ?? [])
      .map((p) => en ? `${p.name}: ${p.enabled ? "on" : "off"}` : `${FIREWALL_PROFILE_PT[p.name] ?? p.name}:${p.enabled ? "ativo" : "desligado"}`)
      .join(" · ");
    return firewall.enabled
      ? { valor: en ? "On" : "Ativo", detalhe: perfis || (en ? "Confirmed. Profile names unavailable." : "leitura confirmada; perfis não nomeados"), cor: "ok" }
      : { valor: en ? "Off" : "Desligado", detalhe: perfis || (en ? "At least one profile is unprotected." : "pelo menos um perfil sem proteção"), cor: "crit" };
  }
  if (aVerificar) {
    return { valor: en ? "Checking…" : "A verificar…", detalhe: en ? "Waiting for a Windows health reading." : "pedido em voo ao serviço de saúde do Windows" };
  }
  if (falhaDeLeitura) {
    return {
      valor: en ? "Could not verify" : "Não foi possível verificar",
      detalhe: en ? "The reading failed. Firewall status is unknown." : "a leitura falhou — isto não é uma afirmação sobre o firewall",
    };
  }
  return {
    valor: en ? "Unverified" : "Não verificado",
    detalhe: en ? "A reliable firewall reading is unavailable." : "sem leitura fiável — ausência de leitura não é firewall desligado",
  };
}

function statusMeta(status: WindowsHealthStatus, text: (pt: string, en: string) => string) {
  switch (status) {
    case "good":
      return { label: text("BOM", "GOOD"), color: "text-cyber-green", bg: "bg-cyber-green/10", border: "border-cyber-green/30", Icon: ShieldCheck };
    case "attention":
      return { label: text("ATENÇÃO", "ATTENTION"), color: "text-cyber-yellow", bg: "bg-cyber-yellow/10", border: "border-cyber-yellow/30", Icon: ShieldAlert };
    case "critical":
      return { label: text("CRÍTICO", "CRITICAL"), color: "text-cyber-red", bg: "bg-cyber-red/10", border: "border-cyber-red/30", Icon: ShieldAlert };
    default:
      return { label: text("DESCONHECIDO", "UNKNOWN"), color: "text-muted-foreground", bg: "bg-secondary/50", border: "border-border", Icon: ShieldQuestion };
  }
}

function alertMeta(severity: HealthAlertSeverity) {
  switch (severity) {
    case "critical":
      return { label: "CRÍTICO", color: "text-cyber-red", bg: "bg-cyber-red/10", border: "border-cyber-red/30", Icon: CircleAlert };
    case "warning":
      return { label: "ATENÇÃO", color: "text-cyber-yellow", bg: "bg-cyber-yellow/10", border: "border-cyber-yellow/30", Icon: AlertTriangle };
    default:
      return { label: "INFORMAÇÃO", color: "text-cyber-cyan", bg: "bg-cyber-cyan/10", border: "border-cyber-cyan/30", Icon: Info };
  }
}

// Frase de impacto para leitura humana; nunca recalcula health, so traduz o alerta ja derivado.
const ALERT_MEANING: Record<string, string> = {
  "ram-high": "O PC pode ficar lento ou bloquear porque a RAM está quase toda ocupada.",
  "ram-attention": "Aplicações pesadas podem começar a ficar mais lentas.",
  "disk-critical": "Sem espaço livre, o Windows e as aplicações podem falhar ou não se atualizar.",
  "disk-attention": "Ainda há espaço, mas pode faltar para atualizações e novos ficheiros.",
  "firewall-disabled": "O PC está exposto a tentativas de acesso pela rede sem proteção.",
  "many-cpu-processes": "O processador está saturado; janelas e jogos podem correr aos soluços.",
  // Limitação dito ao utilizador, porque é facto e não opinião: a regra do
  // motor só pergunta «está a correr?» e nunca lê o tipo de arranque. Um
  // serviço em arranque manual, que o Windows pára por omissão até ser
  // preciso, aparece aqui exatamente como uma falha. A severidade é do motor e
  // não se mexe aqui; o que se mexe é não deixar a frase afirmar mais do que
  // foi medido.
  "service-down": "Um serviço do Windows não está a correr neste momento. O CyberSafe ainda não lê o tipo de arranque, por isso um serviço em arranque manual pode aparecer aqui sem ser uma falha real.",
};

function alertMeaning(alert: HealthAlert): string {
  if (alert.id && ALERT_MEANING[alert.id]) return ALERT_MEANING[alert.id];
  switch (alert.severity) {
    case "critical": return "Pode afetar seriamente a utilização normal do PC.";
    case "warning": return "Pode causar lentidão ou falhas se nada for feito.";
    default: return "Detalhe do sistema a ter em conta, sem urgência.";
  }
}

// Os rotulos de estado TCP vivem em `@/lib/netConnectionsView` — uma so copia,
// com o mapa NUMERICO medido contra a fonte (inclui 100 = Bound). A tabela local
// que aqui estava imprimia o codigo cru sempre que nao reconhecia o valor, e foi
// assim que a coluna «Estado» mostrou «100».

const FIREWALL_PROFILE_PT: Record<string, string> = {
  Domain: "Domínio",
  Private: "Privada",
  Public: "Pública",
  All: "Todos",
};

function HealthAlertsSection({ alerts }: { alerts: HealthAlert[] }) {
  const { text } = useAppLanguage();
  if (alerts.length === 0) {
    return (
      <div className="bg-card cyber-border rounded-xl p-6">
        <div className="flex items-center gap-2 mb-4">
          <ShieldCheck className="w-5 h-5 text-cyber-green" />
          <h3 className="text-lg font-semibold">{text("Alertas do Sistema", "System alerts")}</h3>
        </div>
        <div className="flex items-center gap-3 p-4 rounded-lg bg-cyber-green/10 border border-cyber-green/30">
          <CheckCircle2 className="w-5 h-5 text-cyber-green flex-shrink-0" />
          <p className="text-sm text-cyber-green font-mono">{text("Nenhum alerta importante detetado.", "No important alerts detected.")}</p>
        </div>
      </div>
    );
  }

  const sorted = [...alerts].sort((a, b) => {
    const order: Record<HealthAlertSeverity, number> = { critical: 0, warning: 1, info: 2 };
    return order[a.severity] - order[b.severity];
  });

  return (
    <div className="bg-card cyber-border rounded-xl p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-cyber-yellow" />
          <h3 className="text-lg font-semibold">{text("Alertas do Sistema", "System alerts")}</h3>
        </div>
        <span className="text-xs text-muted-foreground font-mono">{text(`${alerts.length} ${alerts.length === 1 ? "alerta" : "alertas"}`, `${alerts.length} ${alerts.length === 1 ? "alert" : "alerts"}`)}</span>
      </div>
      <div className="space-y-2">
        {sorted.map((alert, i) => {
          const meta = alertMeta(alert.severity);
          const Icon = meta.Icon;
          return (
            <div key={alert.id ?? i} className={cn("p-3 rounded-lg border", meta.bg, meta.border)}>
              <div className="flex items-start gap-3">
                <Icon className={cn("w-4 h-4 mt-0.5 flex-shrink-0", meta.color)} />
                <div className="flex-grow min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={cn("text-sm font-semibold", meta.color)}>{alert.title}</span>
                    <span className="text-xs uppercase tracking-wider font-mono px-1.5 py-0.5 rounded bg-secondary/50 text-foreground/80">{meta.label}</span>
                    <span className="text-xs text-muted-foreground font-mono px-1.5 py-0.5 rounded bg-secondary/50">{alert.category}</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{alert.description}</p>
                  <p className="text-xs text-foreground/80 mt-2 leading-relaxed">
                    <span className="font-semibold text-foreground">{text("O que significa: ", "What it means: ")}</span>
                    {alertMeaning(alert)}
                  </p>
                  {alert.evidence.length > 0 && (
                    <div className="mt-2">
                      <span className="text-xs font-semibold text-foreground">{text("Evidência:", "Evidence:")}</span>
                      <ul className="mt-1 space-y-1 px-1">
                        {alert.evidence.map((line, j) => (
                          <li key={j} className="text-xs text-muted-foreground font-mono flex items-start gap-2">
                            <span className={cn("mt-1.5 inline-block w-1 h-1 rounded-full flex-shrink-0", meta.color)} />
                            {line}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="mt-2 flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-primary" />
                    <p className="text-xs text-foreground/80 leading-relaxed">
                      <span className="font-semibold text-foreground">{text("O que fazer: ", "What to do: ")}</span>
                      {alert.recommendedAction}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MetricTile({ icon: Icon, label, value, sub, color }: {
  icon: typeof Cpu;
  label: string;
  value: string;
  sub?: string;
  color?: string;
}) {
  return (
    <div className="bg-black/20 border border-border rounded-lg p-4 flex flex-col gap-1">
      <div className="flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-wider">
        <Icon className="w-4 h-4 text-primary" />
        {label}
      </div>
      <span className={cn("text-2xl font-mono font-bold", color || "text-foreground")}>{value}</span>
      {sub && <span className="text-xs text-muted-foreground font-mono">{sub}</span>}
    </div>
  );
}

function ProcessTable({ processes, title, coloredBy }: {
  processes: WindowsHealthSnapshot["topProcessesByCpu"];
  title: string;
  coloredBy: "cpu" | "ram";
}) {
  const { text } = useAppLanguage();
  return (
    <div className="bg-card cyber-border rounded-xl p-6">
      <div className="flex items-center gap-2 mb-4">
        <Cpu className="w-5 h-5 text-primary" />
        <h3 className="text-lg font-semibold">{text(`Top processos (${title})`, `Top processes (${title})`)}</h3>
      </div>
      {processes.length === 0 ? (
        <p className="text-sm text-muted-foreground font-mono">{text("Nenhum processo disponível", "No processes available")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-muted-foreground uppercase bg-secondary/50">
              <tr>
                <th className="px-3 py-2 rounded-tl-lg">{text("Nome", "Name")}</th>
                <th className="px-3 py-2">PID</th>
                <th className="px-3 py-2 rounded-tr-lg">{coloredBy === "cpu" ? "CPU %" : "RAM (MB)"}</th>
              </tr>
            </thead>
            <tbody>
              {processes.map((p) => {
                const val = coloredBy === "cpu" ? p.cpuPercent : p.memoryMb;
                const hi = coloredBy === "cpu" ? p.cpuPercent > 50 : p.memoryMb > 2000;
                return (
                  <tr key={p.pid} className="border-b border-border last:border-0">
                    <td className="px-3 py-2 font-mono truncate max-w-[160px]" title={p.path || p.name}>{p.name}</td>
                    <td className="px-3 py-2 font-mono text-muted-foreground">{p.pid}</td>
                    <td className={cn("px-3 py-2 font-mono font-bold", hi ? "text-cyber-red" : "text-foreground")}>
                      {coloredBy === "cpu" ? `${val.toFixed(1)}%` : `${val.toFixed(0)} MB`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function PCHealthSection() {
  const { language, text } = useAppLanguage();
  const [health, setHealth] = useState<WindowsHealthSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  /** Motivo factual do último insucesso (timeout ou erro). null = sem falha. */
  const [readError, setReadError] = useState<string | null>(null);
  /** Uma leitura em voo de cada vez: o poll de 12 s não empilha pedidos. */
  const inFlight = useRef(false);

  const fetchHealth = async () => {
    if (!window.electronAPI) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    // Encerramento em curso: sem leituras novas ao serviço.
    if (isAppShuttingDown()) return;
    if (inFlight.current) return;
    inFlight.current = true;
    setRefreshing(true);
    try {
      // Prazo duro: sem isto, um pedido que nunca responde deixava a secção em
      // "A recolher dados de saúde do Windows..." indefinidamente.
      const result = await withDeadline(
        window.electronAPI.getWindowsHealth(),
        WINDOWS_HEALTH_TIMEOUT_MS,
      );
      if (isAppShuttingDown()) return;
      if (result.kind === "value") {
        setHealth(result.value);
        setReadError(null);
        return;
      }
      if (result.kind === "timeout") {
        console.error(`[WindowsHealth] leitura excedeu ${WINDOWS_HEALTH_TIMEOUT_MS}ms`);
        setReadError(WINDOWS_HEALTH_TIMEOUT_TEXT);
        return;
      }
      // Cancelamento esperado durante o shutdown; erro real continua a ser logado.
      console.error("[WindowsHealth] fetch error", result.error);
      setReadError(WINDOWS_HEALTH_ERROR_TEXT);
    } finally {
      inFlight.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void fetchHealth();
    const interval = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      runUnlessShuttingDown(() => { void fetchHealth(); });
    }, 12_000);
    // O polling pára assim que o utilizador confirma a saída.
    const stopOnShutdown = onAppShutdown(() => clearInterval(interval));
    return () => {
      stopOnShutdown();
      clearInterval(interval);
    };
  }, []);

  if (loading && !health) {
    return (
      <div className="w-full bg-card cyber-border rounded-xl p-6 flex items-center justify-center">
        <span className="text-sm text-muted-foreground font-mono">{text("A recolher dados de saúde do Windows...", "Collecting Windows health data...")}</span>
      </div>
    );
  }

  if (!health) {
    return (
      <div className="w-full bg-card cyber-border rounded-xl p-6 flex flex-col items-center justify-center gap-3 text-center">
        <Flame className="w-10 h-10 text-muted-foreground opacity-30" />
        {/* Honesto: diz-se o motivo real (timeout/erro) quando existe, em vez de um load infinito. */}
        <p className="text-sm text-muted-foreground font-mono">
          {readError ?? "Indisponível. O serviço Windows pode não estar ativo."}
        </p>
        <button
          onClick={() => void fetchHealth()}
          className="px-4 py-2 text-sm font-mono bg-primary/10 text-primary hover:bg-primary/20 rounded-lg"
        >
          {text("Tentar novamente", "Try again")}
        </button>
      </div>
    );
  }

  const meta = statusMeta(health.overallStatus, text);
  const StatusIcon = meta.Icon;
  const topDisk = [...health.disks].sort((a, b) => b.usagePercent - a.usagePercent)[0];
  /** Uma decisão por render, não três chamadas soltas no JSX: o estado do
      firewall é uma coisa só, com três origens diferentes de ignorância. */
  const firewallPC = estadoFirewallPC(health.firewall, refreshing, readError !== null, language);

  return (
    <section className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          {/* Terceiro domínio da página: `health.score` é uma avaliação derivada
              dos dados do Windows, não uma medição direta. Não é a proteção nem
              a carga instantânea; a etiqueta diz de onde vem. */}
          <span className="mb-1 block font-mono text-xs uppercase tracking-[0.09em] text-muted-foreground">{text("Avaliação com dados do Windows", "Assessment from Windows data")}</span>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <ShieldCheck className="w-5 h-5 text-primary" />
            {text("Saúde e Segurança do PC", "PC health and security")}
          </h2>
        </div>
        <button
          onClick={() => void fetchHealth()}
          disabled={refreshing}
          className="flex items-center gap-2 px-3 py-1.5 text-xs font-mono rounded bg-secondary/50 text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
        >
          <RefreshCw className={cn("w-3.5 h-3.5", refreshing && "animate-spin")} />
          {text("Atualizar", "Refresh")}
        </button>
      </div>

      <div className={cn("flex items-center justify-between gap-4 p-6 rounded-xl border bg-card", meta.border)}>
        <div className="flex items-center gap-4">
          <div className={cn("p-4 rounded-full", meta.bg)}>
            <StatusIcon className={cn("w-8 h-8", meta.color)} />
          </div>
          <div>
            <span className={cn("text-2xl font-bold", meta.color)}>{meta.label}</span>
            <span className="block text-sm text-muted-foreground">
              {health.system.osName} · {health.system.osVersion || "desconhecido"}
            </span>
            {health.errors.length > 0 && (
              <span className="block text-xs text-muted-foreground mt-1">
                {text(`${health.errors.length} ${health.errors.length === 1 ? "fonte indisponível" : "fontes indisponíveis"} (pode exigir privilégios)`, `${health.errors.length} ${health.errors.length === 1 ? "source" : "sources"} unavailable (may require elevated privileges)`)}
              </span>
            )}
          </div>
        </div>
        <div className="text-right">
          <span
            className="text-xs text-muted-foreground uppercase tracking-wider block"
            title={text("Nota de saúde do computador, medida pelo motor de estado do Windows. Não é a nota de proteção do Painel: mede outra coisa, e os dois números não se somam.", "Computer health score, measured by the Windows status engine. It is not the Dashboard protection score: it measures something else, and the two numbers do not add up.")}
          >
            {text("Saúde do PC", "PC health")}
          </span>
          <span className={cn("text-4xl font-mono font-bold", meta.color)}>{health.score}</span>
        </div>
      </div>

      {/* Métricas principais */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile
          icon={MemoryStick}
          label="RAM"
          value={health.system.available ? `${health.system.ramUsagePercent}%` : "—"}
          sub={health.system.available ? text(`${health.system.availableRamGb.toFixed(1)} / ${health.system.totalRamGb.toFixed(1)} GB livres`, `${health.system.availableRamGb.toFixed(1)} / ${health.system.totalRamGb.toFixed(1)} GB free`) : text("indisponível", "unavailable")}
          color={health.system.available ? classeDeUso("ram", health.system.ramUsagePercent) : "text-muted-foreground"}
        />
        <MetricTile
          icon={HardDrive}
          label={text("Disco principal", "Main disk")}
          value={topDisk ? `${topDisk.usagePercent}%` : "—"}
          sub={topDisk ? text(`${topDisk.freeGb.toFixed(1)} GB livres`, `${topDisk.freeGb.toFixed(1)} GB free`) : text("indisponível", "unavailable")}
          color={topDisk ? classeDeUso("disk", topDisk.usagePercent) : "text-muted-foreground"}
        />
        <MetricTile
          icon={Server}
          label={text("Serviços", "Services")}
          value={`${health.services.filter((s) => s.running).length}/${health.services.length}`}
          sub={text("ativos / total", "running / total")}
        />
        <MetricTile
          icon={Wifi}
          label={text("Firewall do Windows", "Windows Firewall")}
          value={firewallPC.valor}
          sub={firewallPC.detalhe}
          color={firewallPC.cor === "ok" ? "text-cyber-green" : firewallPC.cor === "crit" ? "text-cyber-red" : undefined}
        />
      </div>

      {/* Alertas do Sistema */}
      <HealthAlertsSection alerts={buildHealthAlertsFromSnapshot(health)} />

      {/* Recomendações */}
      {health.recommendations.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-base font-semibold flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-cyber-yellow" />
            {text("Recomendações Locais", "Local recommendations")}
          </h3>
          <div className="grid gap-3">
            {health.recommendations.map((rec) => {
              const isCritical = rec.severity === "high";
              return (
                <div key={rec.id} className={cn(
                  "p-4 rounded-xl border flex flex-col md:flex-row gap-3",
                  isCritical ? "bg-cyber-red/10 border-cyber-red/30" : "bg-cyber-yellow/10 border-cyber-yellow/30",
                )}>
                  <div className="flex-shrink-0 mt-0.5">
                    {isCritical
                      ? <ShieldAlert className="w-5 h-5 text-cyber-red" />
                      : <AlertTriangle className="w-5 h-5 text-cyber-yellow" />}
                  </div>
                  <div className="flex-grow">
                    <h4 className={cn("text-sm font-semibold", isCritical ? "text-cyber-red" : "text-cyber-yellow")}>{rec.title}</h4>
                    <p className="text-sm text-muted-foreground mt-1">{rec.description}</p>
                    <p className="text-sm text-foreground/80 mt-2 flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                      <span>{rec.suggestion}</span>
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Conexões de rede */}
      {health.connections.length > 0 && (
        <div className="bg-card cyber-border rounded-xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <Wifi className="w-5 h-5 text-primary" />
            <h3 className="text-lg font-semibold">{text("Conexões de Rede Ativas", "Active network connections")}</h3>
          </div>
          <div className="overflow-x-auto max-h-64 overflow-y-auto">
            <table className="w-full text-sm text-left">
              {/* Cabecalho PEGAJOSO e OPACO. Estava `bg-secondary/50`: translucido
                  por cima de linhas que passam por baixo, ou seja liam-se as
                  linhas ATRAVES do cabecalho durante o scroll. Os cantos
                  arredondados sairam pelo mesmo motivo: num cabecalho fixo
                  deixavam ver os cantos das linhas a passar. */}
              <thead className="connections-thead text-xs text-muted-foreground uppercase sticky top-0 z-10">
                <tr>
                  <th className="px-3 py-2">{text("Processo", "Process")}</th>
                  <th className="px-3 py-2">{text("Local", "Local")}</th>
                  <th className="px-3 py-2">{text("Remoto", "Remote")}</th>
                  <th className="px-3 py-2">{text("Estado", "State")}</th>
                </tr>
              </thead>
              <tbody>
                {health.connections.map((c, i) => {
                  const estado = estadoTcp(c.state);
                  return (
                    <tr key={i} className="border-b border-border last:border-0">
                      <td
                        className="px-3 py-2 font-mono truncate max-w-[140px]"
                        title={c.owningProcessName ?? undefined}
                      >
                        {formatOwningProcess(c.owningProcessName, c.owningProcessPid)}
                      </td>
                      <td className="px-3 py-2 font-mono text-muted-foreground tabular-nums">
                        {formatEndpoint(c.localAddress, c.localPort)}
                      </td>
                      <td className="px-3 py-2 font-mono text-muted-foreground tabular-nums">
                        {formatRemote(estado, c.remoteAddress, c.remotePort)}
                      </td>
                      <td className="px-3 py-2 font-mono whitespace-nowrap" title={estadoTcpTitle(estado, language)}>
                        {tcpStatusLabel(estado, language)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Top processos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ProcessTable processes={health.topProcessesByCpu} title="CPU" coloredBy="cpu" />
        <ProcessTable processes={health.topProcessesByRam} title="RAM" coloredBy="ram" />
      </div>
    </section>
  );
}
