import { useEffect, useRef, useState } from "react";
import { X, ShieldAlert, ShieldCheck } from "lucide-react";
import type {
  EngineHealth,
  EngineSubsystemCoverage,
  EngineSubsystemHealth,
  EngineSubsystemStatus,
} from "@cybersafe/shared-types";
import { cn } from "@/lib/utils";
import { levelMeta, engineStatusText, wfpModuleDisplay, type ProtectionLevel } from "../lib/protectionHealth";
import { criarLeitorFirewall, copyEstadoLeituraFirewall, copiaPrimeiraPintura, type LeitorFirewall, type EstadoLeituraFirewall } from "../lib/firewallReadState";
import { languageText, wfpHealth, type AppLanguage } from "@cybersafe/shared-types";
import type { ProtectionOverview } from "../lib/protectionOverview";
import { useAppLanguage } from "../contexts/AppLanguageContext";

interface ProtectionDetailsProps {
  engine?: EngineHealth;
  level: ProtectionLevel;
  /** Decisao semantica unica (Dashboard, barra lateral e modal). */
  overview?: ProtectionOverview;
  open: boolean;
  onClose: () => void;
  /** Pontuação de proteção (0–100) mostrada no Dashboard — mesma fonte. */
  score?: number;
}

const ENGINE_ROWS: { key: "yara" | "hashDb" | "clamav" | "nativeEngine"; label: string }[] = [
  { key: "yara", label: "YARA" },
  { key: "hashDb", label: "Hash DB" },
  { key: "clamav", label: "ClamAV" },
  { key: "nativeEngine", label: "Native Engine" },
];

/**
 * Contagens REAIS lidas do detail que o serviço mediu (protection.getState).
 * Sem número medido não há linha de cobertura — ausência de dado não se
 * converte em diagnóstico nem em número inventado.
 */
function contagemRegras(detail?: string): number | null {
  const m = /Loaded\s+(\d+)\s+rule/i.exec(detail ?? "");
  return m ? Number(m[1]) : null;
}
function contagemAssinaturas(detail?: string): number | null {
  const m = /Loaded\s+(\d+)\s+signature/i.exec(detail ?? "");
  return m ? Number(m[1]) : null;
}

/**
 * COBERTURA — o que o serviço mediu, em PT-PT.
 *
 * O campo `coverage` separa "o motor carregou" de "o que ele carregou cobre".
 * Um serviço antigo nao envia o campo: nesse caso é `unknown`, nunca `normal` —
 * um campo ausente nao é evidencia de cobertura, é ausência de evidencia.
 *
 * O que o utilizador lê nao e o token interno. Cada valor tem uma frase, e a
 * ausencia de dados tem a sua: nunca se traduz `unknown` como se fosse
 * cobertura suficiente.
 *
 * ── Porque `status` entra aqui ────────────────────────────────────────────
 * `coverage: "normal"` so e credivel com o motor `active`. Um motor
 * `unavailable` ou `degraded` a declarar cobertura normal e um estado
 * contraditorio: nenhuma das duas metades e confiavel, e a UI nao pode
 * escolher a. Nao existe caminho no servico que produza o par, mas a UI nao
 * deve depender de uma garantia do emissor para nao mentir — os dados chegam
 * por um named-pipe, e um emissor novo nao conhece esta regra.
 *
 * Nestes casos a cobertura desce para `unknown`: "não verificada" é honesto,
 * "normal" seria uma affirmacao que o estado do motor nao sustenta.
 * Guard: test/yara-coverage-gate.test.ts.
 */
function coberturaUserCopy(
  coverage: EngineSubsystemCoverage | undefined,
  contagem: number | null,
  status: EngineSubsystemStatus,
  language: AppLanguage,
): string {
  const text = (pt: string, en: string) => languageText(language, pt, en);
  const n = contagem === null ? "" : contagem === 1
    ? text(" (1 regra de teste)", " (1 test rule)") : text(` (${contagem} regras)`, ` (${contagem} rules)`);
  switch (coverage) {
    case "limited":
      return text(`Cobertura limitada: só regras de canário de teste${n}. Não detetam malware.`, `Limited coverage: test canary rules only${n}. These rules do not detect malware.`);
    case "normal":
    case "unknown":
      if (status !== "active") return text("Cobertura não verificada: o motor não está ativo.", "Coverage unverified. The engine is inactive.");
      return text("Cobertura não verificada: a origem e o alcance das definições carregadas não foram validados.", "Coverage unverified. The source and scope of the loaded definitions have not been established.");
    default:
      // Serviço antigo, sem o campo. Não inventar cobertura — e nunca assumir
      // que a ausência do campo significa que a cobertura é boa.
      return text("Cobertura não comunicada por este serviço.", "The service did not report coverage.");
  }
}

/** O modulo WFP do CyberSafe, e o Windows Firewall, sao linhas diferentes. */
const WFP_MODULE_LABEL = "Proteção de rede avançada";
const WINDOWS_FIREWALL_LABEL = "Windows Firewall";

/** Cores da decisao unica: o icone, o chip e o texto dizem o mesmo. */
const OVERVIEW_CHIP: Record<ProtectionOverview["tone"], string> = {
  ok: "border-cyber-green/30 bg-cyber-green/10 text-cyber-green",
  warn: "border-cyber-yellow/30 bg-cyber-yellow/10 text-cyber-yellow",
  crit: "border-cyber-red/30 bg-cyber-red/10 text-cyber-red",
  na: "border-border bg-secondary/40 text-muted-foreground",
};
const OVERVIEW_TEXT: Record<ProtectionOverview["tone"], string> = {
  ok: "text-cyber-green",
  warn: "text-cyber-yellow",
  crit: "text-cyber-red",
  na: "text-muted-foreground",
};
const OVERVIEW_DOT: Record<ProtectionOverview["tone"], string> = {
  ok: "bg-cyber-green",
  warn: "bg-cyber-yellow",
  crit: "bg-cyber-red",
  na: "bg-muted-foreground",
};

const STATUS_CLASSES: Record<EngineSubsystemStatus, string> = {
  active: "text-cyber-green border-cyber-green/40 bg-cyber-green/10",
  degraded: "text-cyber-yellow border-cyber-yellow/40 bg-cyber-yellow/10",
  unavailable: "text-muted-foreground border-border bg-secondary/40",
  error: "text-cyber-red border-cyber-red/40 bg-cyber-red/10",
};

const LEVEL_COPY_EN: Record<ProtectionLevel, { label: string; summary: string }> = {
  protected: { label: "System protected", summary: "The components report availability. This does not guarantee detection of every threat or prevention before execution." },
  attention: { label: "Protection needs attention", summary: "Check monitoring and engine status before relying on protection." },
  degraded: { label: "Protection has limitations", summary: "Check whether monitoring is on and which engines are available. Limited components reduce scanning coverage." },
  critical: { label: "Critical protection issue", summary: "Essential protection is unavailable or a critical threat was detected. Review this status promptly." },
};

/**
 * Explicação da pontuação com os pesos REAIS do backend.
 * Espelha exatamente `effectiveRiskScore()` (@cybersafe/core):
 * risco efetivo = max(ameaças recentes, piso por motores de análise ativos),
 * piso = 75 (0 ativos) | 45 (1–2 ativos) | 20 (3–4 com algum degraded) | 0.
 * Pontuação apresentada = 100 − risco efetivo.
 */
const CORE_ENGINES: (keyof EngineHealth)[] = ["yara", "hashDb", "clamav", "nativeEngine"];

function explainScore(engine: EngineHealth | undefined, score: number) {
  const reported = CORE_ENGINES
    .map((key) => engine?.[key])
    .filter((sub): sub is EngineSubsystemHealth => !!sub);
  const active = reported.filter((sub) => sub.status === "active").length;
  const total = reported.length > 0 ? reported.length : CORE_ENGINES.length;
  const hasDegraded = reported.some((sub) => sub.status === "degraded");
  const riskFloor = active === 0 ? 75 : active <= 2 ? 45 : hasDegraded ? 20 : 0;
  const maxPossible = 100 - riskFloor;
  const threatPenalty = Math.max(0, maxPossible - score);
  return { active, total, maxPossible, threatPenalty };
}

/**
 * WS-B addendum — a copy humana vive aqui, neste componente renderizado.
 * O que o utilizador lê está no JSX; o detail cru do provider fica nos
 * detalhes técnicos expandidos. Estados fora do medido nesta máquina têm
 * frase própria honesta — nunca o token interno.
 */
function motorUserCopy(
  key: "yara" | "hashDb" | "clamav" | "nativeEngine",
  status: EngineSubsystemStatus,
  busy: boolean,
  language: AppLanguage,
  detail?: string,
): { texto: string; contexto?: string } {
  const text = (pt: string, en: string) => languageText(language, pt, en);
  if (busy) return { texto: key === "clamav" ? text("A verificar o motor ClamAV. Ainda não há prova de carga.", "Checking ClamAV. Signature loading is unconfirmed.") : text("A verificar o estado deste motor.", "Checking this engine.") };
  switch (key) {
    case "yara":
      if (status === "active") return { texto: text("Motor de análise por regras ativo.", "The rule-based engine is active.") };
      if (status === "unavailable") return { texto: text("O motor de análise por regras não está ativo.", "The rule-based engine is inactive.") };
      if (status === "degraded") return { texto: text("O motor de análise por regras não está totalmente operacional.", "The rule-based engine has limited functionality.") };
      return { texto: text("O motor de análise por regras reporta um erro.", "The rule-based engine reported an error.") };
    case "hashDb":
      if (status === "active") return { texto: text("Base local ativa.", "The local database is active.") };
      if (status === "unavailable") return { texto: text("A base local de assinaturas não está carregada.", "The local signature database is not loaded.") };
      if (status === "degraded") return { texto: text("A base local de assinaturas não está totalmente operacional.", "The local signature database has limited functionality.") };
      return { texto: text("A base local de assinaturas reporta um erro.", "The local signature database reported an error.") };
    case "clamav":
      if (status === "degraded") {
        if (!detail?.startsWith("ClamAV instalado mas sem base de assinaturas")) {
          return { texto: text("O ClamAV reportou funcionamento limitado. Consulte os detalhes do motor para confirmar a causa.", "ClamAV reported limited functionality. Check the engine details for the reported cause.") };
        }
        return {
          texto: text("Motor instalado, mas a base de assinaturas antivírus ainda não está disponível.", "ClamAV is installed. The antivirus signature database is not yet available."),
          contexto: text("As assinaturas precisam de ser instaladas ou atualizadas antes de o ClamAV poder contribuir plenamente para a análise.", "Install or refresh the signatures before relying on ClamAV for scan coverage."),
        };
      }
      if (status === "active") return { texto: text("Motor antivírus ativo e com base de assinaturas disponível.", "The antivirus engine is active and its signatures are available.") };
      if (status === "unavailable") return { texto: text("O motor antivírus não está disponível neste computador.", "The antivirus engine is unavailable on this computer.") };
      return { texto: text("O motor antivírus reporta um erro.", "The antivirus engine reported an error.") };
    case "nativeEngine":
      if (status === "active") return { texto: text("Motor nativo de análise disponível.", "The native scan engine is available.") };
      if (status === "unavailable") return { texto: text("O motor nativo de análise não está disponível neste computador.", "The native scan engine is unavailable on this computer.") };
      if (status === "degraded") return { texto: text("O motor nativo de análise não está totalmente operacional.", "The native scan engine has limited functionality.") };
      return { texto: text("O motor nativo de análise reporta um erro.", "The native scan engine reported an error.") };
  }
}

function wfpUserCopy(status: EngineSubsystemStatus, language: AppLanguage): { texto: string; contexto: string } {
  const text = (pt: string, en: string) => languageText(language, pt, en);
  const disclaimer = text("Isto não significa que o Firewall do Windows esteja desligado.", "Windows Firewall operates independently of CyberSafe's network filter.");
  if (status === "active") return { texto: text("Proteção de rede avançada ativa.", "Advanced network protection active."), contexto: disclaimer };
  if (status === "unavailable") return { texto: text("Proteção de rede avançada não ativada.", "Advanced network protection not enabled."), contexto: disclaimer };
  if (status === "degraded") return { texto: text("Proteção de rede avançada com funcionamento limitado.", "Advanced network protection has limited functionality."), contexto: disclaimer };
  return { texto: text("Proteção de rede avançada com erro.", "Advanced network protection reported an error."), contexto: disclaimer };
}

/** SESSION14: o ciclo real da leitura (pedido/in-flight/erro/não-consultado/
 *  resposta tardia) vive em `lib/firewallReadState.ts`, testável sem DOM.
 *  O flicker NÃO VERIFICADO → ATIVO vinha do efeito partir de `null` em cada
 *  abertura, sem estado de pedido: a reabertura repedia e a primeira pintura
 *  era "Não verificado" com a resposta a caminho. Agora há UM leitor por
 *  montagem: revalida por abertura com a leitura anterior visível, o in-flight
 *  é coalescido, e sem bridge o leitor diz "sem bridge" — não é o `.then` de
 *  `undefined`: o encadeamento opcional curto-circuita a expressão inteira,
 *  `.then` e `.catch` nem correm, e o resultado era ausência silenciosa, não
 *  um crash. */

/** Um clique no estado geral abre os PROTECTION DETAILS. */
export default function ProtectionDetails({ engine, level, overview, open, onClose, score }: ProtectionDetailsProps) {
  const { language, text } = useAppLanguage();
  const [technical, setTechnical] = useState(false);
  const [leitura, setLeitura] = useState<EstadoLeituraFirewall | null>(null);
  const leitorRef = useRef<LeitorFirewall | null>(null);

  if (leitorRef.current === null) {
    /** O corpo do componente corre também em render SSR (Node, sem `window`):
        aceder a `window.electronAPI` sem guarda rebentava o render do Scanner.
        Sem bridge o leitor entra no ramo `sem_bridge`, frase própria — não
        falha de consulta, não crash. */
    const bridge = typeof window !== "undefined" ? window.electronAPI : undefined;
    const obterEstado =
      bridge && typeof bridge.getWindowsHealth === "function" ? () => bridge.getWindowsHealth() : null;
    leitorRef.current = criarLeitorFirewall({ obterEstado, aoEstado: setLeitura });
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    const leitor = leitorRef.current;
    if (!leitor) return;
    /** StrictMode (main.tsx) faz setup→cleanup→setup na mesma instância: sem
     *  `reativar()` o `desmontar()` do cleanup matava o leitor para sempre em
     *  dev — o ref sobrevive, o leitor não renasce. */
    leitor.reativar();
    return () => leitor.desmontar();
  }, []);

  // Revalida por abertura: `garantirLeitura` coalesce o in-flight (um pedido
  // em voo não soma outro) e mantém a última leitura VISÍVEL com ressalva
  // durante a renovação. Fechar não deita fora a resposta em voo — ela é a
  // leitura da vista, não da janela aberta naquele instante.
  useEffect(() => {
    if (!open) return;
    leitorRef.current?.garantirLeitura();
  }, [open]);

  if (!open) return null;

  const meta = overview
    ? {
        ...levelMeta(overview.level),
        label: overview.title,
        shortLabel: overview.title,
        summary: overview.description,
        chipClass: "border " + OVERVIEW_CHIP[overview.tone],
        textClass: OVERVIEW_TEXT[overview.tone],
        dotClass: OVERVIEW_DOT[overview.tone],
      }
    : { ...levelMeta(level), ...(language === "en" ? LEVEL_COPY_EN[level] : {}) };
  const reasons = engine?.degradedReasons ?? [];
  const scoreInfo = typeof score === "number" ? explainScore(engine, score) : null;

  // Cobertura REAL dos motores locais — só sai número que o serviço mediu.
  // "3 ativos" sem o 1 regra / 4 assinaturas dava a entender uma vigilancia
  // que estes dois motores, com esta base, nao oferecem.
  const regras = contagemRegras(engine?.yara?.detail);
  const assinaturas = contagemAssinaturas(engine?.hashDb?.detail);
  const coberturaRegras = regras === null ? null : regras === 1
    ? text("1 regra carregada.", "1 rule loaded.") : text(`${regras} regras carregadas.`, `${regras} rules loaded.`);
  const coberturaAssinaturas = assinaturas === null ? null : assinaturas === 1
    ? text("1 assinatura carregada.", "1 signature loaded.") : text(`${assinaturas} assinaturas carregadas.`, `${assinaturas} signatures loaded.`);

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        lang={language}
        className="cyber-border rounded-2xl w-full max-w-lg max-h-[80vh] overflow-y-auto bg-card p-5"
        style={{ scrollbarWidth: "thin", scrollbarColor: "color-mix(in oklch, var(--muted-foreground) 30%, transparent) transparent" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={cn(
                "w-11 h-11 rounded-xl border flex items-center justify-center shrink-0",
                overview?.tone === "ok"
                  ? "bg-cyber-green/10 border-cyber-green/25"
                  : "bg-primary/10 border-primary/25",
              )}
            >
              {overview?.tone === "ok" ? (
                <ShieldCheck className="w-6 h-6 text-cyber-green" />
              ) : (
                <ShieldAlert className="w-6 h-6 text-primary" />
              )}
            </div>
            <div>
              <h3 className="font-mono font-bold text-foreground">{text("Estado da Proteção", "Protection status")}</h3>
              <p className="text-xs text-muted-foreground">{text("Informação de saúde dos motores", "Engine health information")}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground transition-colors p-1 rounded"
            aria-label={text("Fechar", "Close")}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Linguagem simples (utilizador comum) */}
        <div className={cn("mt-5 p-4 rounded-xl border", meta.chipClass)}>
          <p className={cn("text-sm font-mono font-semibold uppercase tracking-wider", meta.textClass)}>
            {meta.label}
          </p>
          <p className="text-sm text-foreground mt-1 leading-relaxed">{meta.summary}</p>
        </div>

        {/* Explicação da pontuação — usa os pesos reais do backend (effectiveRiskScore). */}
        {scoreInfo && (
          <div className="mt-4 p-4 rounded-xl border border-border bg-secondary/30">
            <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
              {text("Nota de proteção", "Protection score")}: {score}/100
            </p>
            <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
              {text("Esta nota combina risco reportado e disponibilidade dos motores; não garante cobertura nem proteção total.", "This score combines reported risk and engine availability. It does not guarantee full coverage or protection.")}
            </p>
            <ul className="mt-2 space-y-1.5 text-sm text-foreground">
              <li>• <b>{text(`${scoreInfo.active} de ${scoreInfo.total} motores de análise ativos`, `${scoreInfo.active} of ${scoreInfo.total} scan engines active`)}</b>.</li>
              {(coberturaRegras || coberturaAssinaturas) && (
                <li className="text-xs text-muted-foreground">
                  • {text("Cobertura atual", "Current coverage")}:{" "}
                  {[
                    coberturaRegras ? `YARA: ${coberturaRegras}` : null,
                    coberturaAssinaturas ? `Hash DB: ${coberturaAssinaturas}` : null,
                  ].filter(Boolean).join(" · ")}
                </li>
              )}
              <li>• {text("Com isso, o máximo que podias ter aqui é", "Maximum score with this engine status:")} <b>{scoreInfo.maxPossible}</b>.</li>
              {scoreInfo.threatPenalty > 0 ? (
                <li>• {text("As ameaças recentes tiraram mais", "Recent threats deducted another")} <b>{scoreInfo.threatPenalty}</b>.</li>
              ) : (
                <li>• {text("Nenhuma ameaça recente reduziu a nota.", "No recent threat reduced the score.")}</li>
              )}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground leading-relaxed">
              {text("A nota é o contrário do risco: partimos de 100 e retiramos o maior dos dois perigos — as ameaças recentes, ou a confiança que falta nos motores.", "The score starts at 100 and subtracts the greater risk from recent threats or unconfirmed engine availability.")}
            </p>
          </div>
        )}

        {/* Motores: a copy humana e o nivel de leitura do utilizador; o
            detail cru do provider (paths, "Loaded N ...", "corre freshclam")
            so aparece em "detalhes tecnicos" — continua acessivel, nao e
            removido. */}
        <div className="mt-4 space-y-2">
          {ENGINE_ROWS.map(({ key, label }) => {
            const sub = engine?.[key];
            const status: EngineSubsystemStatus = sub?.status ?? "unavailable";
            const copy = motorUserCopy(key, status, sub?.busy === true, language, sub?.detail);
            const badge = sub?.busy === true
              ? { text: text("A verificar", "Checking"), cls: STATUS_CLASSES.unavailable }
              : { text: engineStatusText(status, language), cls: STATUS_CLASSES[status] };
            const coberturaLinha =
              key === "yara" ? coberturaRegras : key === "hashDb" ? coberturaAssinaturas : null;
            return (
              <div key={key} className="p-3 rounded-lg bg-secondary/40 border border-border">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm text-foreground">{label}</span>
                  <span className={cn("text-xs font-mono uppercase px-2 py-1 rounded border shrink-0", badge.cls)}>
                    {badge.text}
                  </span>
                </div>
                <p className="mt-1 text-xs text-foreground leading-relaxed">{copy.texto}</p>
                {/* A cobertura mostra-se em QUALQUER estado, não só em `active`.

                    A linha vivia atrás de `status === "active"`, e o caso que
                    mais importa é exatamente o oposto: o serviço semeia a
                    regra de canário e reporta `degraded` + `coverage:
                    "limited"`. Com o filtro, o utilizador lia "Motor ... não
                    está totalmente operacional" e NUNCA lia "Não detetam
                    malware" — a frase que diz o que ele precisa de saber. Um
                    `status` degradado que esconde a cobertura limitada é
                    metade de uma verdade.

                    Guard: test/yara-coverage-gate.test.ts. */}
                {key === "yara" && (
                  <p className="text-xs text-foreground leading-relaxed">
                    {coberturaUserCopy(engine?.yara?.coverage, regras, status, language)}
                  </p>
                )}
                {key === "hashDb" && (
                  <p className="text-xs text-foreground leading-relaxed">
                    {coberturaLinha ?? text("Sem leitura do número de assinaturas.", "The signature count is unavailable.")}
                  </p>
                )}
                {copy.contexto && (
                  <p className="mt-0.5 text-xs text-muted-foreground leading-relaxed">{copy.contexto}</p>
                )}
                {technical && sub?.detail && (
                  <p title={sub.detail} className="mt-1 text-xs text-muted-foreground font-mono break-all">— {sub.detail}</p>
                )}
              </div>
            );
          })}

          {/* O Windows Firewall e o modulo WFP do CyberSafe sao coisas
              diferentes: o servico mede so o segundo, e o estado do
              primeiro chega por `windows.healthSnapshot` através do leitor
              de ciclo de vida (acima). Sem leitura confirmada o unico estado
              honesto continua a ser "Nao verificado" — nunca "desligado";
              com um pedido em voo diz-se "A consultar", não o vazio. */}
          <h4 className="pt-2 text-sm font-semibold">{text("Proteção de rede", "Network protection")}</h4>
          {(() => {
            const wfpSub = wfpHealth(engine);
            const wfp = wfpModuleDisplay(wfpSub, language);
            const win = leitura ? copyEstadoLeituraFirewall(leitura, language) : copiaPrimeiraPintura(leitorRef.current?.temPonte() ?? false, language);
            const wfpCopy = wfpUserCopy(wfpSub?.status ?? "unavailable", language);
            return (
              <>
                <div className="p-3 rounded-lg bg-secondary/40 border border-border">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm text-foreground">{WINDOWS_FIREWALL_LABEL}</span>
                    <span
                      className={cn(
                        "text-xs font-mono uppercase px-2 py-1 rounded border shrink-0",
                        win.status === "active"
                          ? "text-cyber-green border-cyber-green/40 bg-cyber-green/10"
                          : win.status === "inactive"
                            ? "text-cyber-red border-cyber-red/40 bg-cyber-red/10"
                            : "text-muted-foreground border-border bg-secondary/40",
                      )}
                    >
                      {win.texto}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                    {win.detalhe}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-secondary/40 border border-border">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm text-foreground">{text(WFP_MODULE_LABEL, "Advanced network protection")}</span>
                    <span className={cn("text-xs font-mono uppercase px-2 py-1 rounded border shrink-0", STATUS_CLASSES[wfpSub?.status ?? "unavailable"])}>
                      {wfp.text}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-foreground leading-relaxed">{wfpCopy.texto}</p>
                  {wfpCopy.contexto && (
                    <p className="mt-0.5 text-xs text-muted-foreground leading-relaxed">{wfpCopy.contexto}</p>
                  )}
                  {technical && wfpSub?.detail && (
                    <p title={wfpSub.detail} className="mt-1 text-xs text-muted-foreground font-mono break-all">— {wfpSub.detail}</p>
                  )}
                </div>
              </>
            );
          })()}
        </div>

        <section className="mt-4 p-3 rounded-lg border border-border text-sm">
          <h4 className="font-semibold">{text("Pastas monitorizadas", "Monitored folders")}</h4>
          {engine?.monitoredPaths?.length ? <ul className="mt-2 space-y-1 text-xs text-muted-foreground break-all">
            {engine.monitoredPaths.map(folder=><li key={folder}>{folder}</li>)}
          </ul> : <p className="mt-1 text-xs text-muted-foreground">{text("Nenhuma pasta confirmada pelo serviço. Verifique se a monitorização está ligada.", "The service has not confirmed any monitored folders. Check whether monitoring is on.")}</p>}
          <p className="mt-2 text-xs text-muted-foreground">{text("Os ficheiros são analisados após estabilizarem. Isto não garante bloqueio antes da execução. Ao sair completamente do CyberSafe, a monitorização termina.", "Files are scanned once they stop changing. There is no guarantee of blocking execution. Monitoring stops when you fully quit CyberSafe.")}</p>
          {engine?.realtimeLoss ? (
            <>
              <p className="mt-2 text-xs text-foreground">
                {text(
                  `Tentativas de análise rejeitadas pela fila: ${engine.realtimeLoss.queueRejections}. Sinais de possível lacuna do watcher: ${engine.realtimeLoss.watcherSignals}. Notificações do watcher sem nome: ${engine.realtimeLoss.watcherNamelessCallbacks}.`,
                  `Scan attempts rejected by the queue: ${engine.realtimeLoss.queueRejections}. Possible watcher coverage gaps reported: ${engine.realtimeLoss.watcherSignals}. Watcher notifications without a filename: ${engine.realtimeLoss.watcherNamelessCallbacks}.`,
                )}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {text("A fila conta tentativas rejeitadas; o watcher conta sinais de cobertura. Estas categorias não se somam.", "The queue counts rejected attempts. The watcher counts coverage signals. Do not add these counts together.")}
                {text(
                  ` Caminhos distintos afetados pela fila: ${engine.realtimeLoss.queuePathsCapped ? "pelo menos " : ""}${engine.realtimeLoss.queueDistinctPaths}.`,
                  ` Distinct paths affected by queue rejections: ${engine.realtimeLoss.queuePathsCapped ? "at least " : ""}${engine.realtimeLoss.queueDistinctPaths}.`,
                )}
                {engine.realtimeLoss.watcherCallbacksIndeterminate
                  ? text(" Notificações anónimas do watcher: lacuna de cobertura possível. A quantidade de ficheiros afetados é desconhecida.", " Watcher notifications without a filename indicate a possible coverage gap. The number of affected files is unknown.")
                  : text(" Sem notificações anónimas do watcher nesta leitura.", " This reading has no watcher notifications without a filename.")}
                {engine.realtimeLoss.raizesComPerda.length
                  ? text(" Raízes com possível lacuna: ", " Roots with a possible gap: ") + engine.realtimeLoss.raizesComPerda.join(", ")
                  : text(" Sem raízes com lacuna reportadas nesta leitura.", " This reading has no reported coverage gaps for monitored roots.")}
                {text(" Pode ser necessária uma análise manual das pastas afetadas.", " You may need to scan the affected folders manually.")}
              </p>
            </>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">
              {text("Detalhe de cobertura indisponível nesta leitura.", "Coverage details are unavailable in this reading.")}
              {typeof engine?.realtimeDroppedEvents === "number" && Number.isFinite(engine.realtimeDroppedEvents)
                ? text(` Contador agregado legado: ${engine.realtimeDroppedEvents} eventos reportados. A quantidade de ficheiros afetados é desconhecida.`, ` Legacy aggregate count: ${engine.realtimeDroppedEvents} reported events. The number of affected files is unknown.`)
                : text(" Contagem de eventos indisponível.", " The event count is unavailable.")}
              </p>
            )
          }
        </section>

        <button
          onClick={() => setTechnical((v) => !v)}
          className="mt-4 px-4 py-2 rounded-lg text-xs font-mono uppercase tracking-wider bg-secondary hover:bg-secondary/70 text-secondary-foreground transition-colors"
        >
          {technical ? text("Ocultar detalhes técnicos", "Hide technical details") : text("Ver detalhes técnicos", "View technical details")}
        </button>

        {technical && reasons.length > 0 && (
          <div className="mt-4 p-3 rounded-lg bg-cyber-red/5 border border-cyber-red/20">
            <p className="text-xs font-mono uppercase tracking-wider text-cyber-red mb-2">{text("Motivos da degradação", "Reasons for limited coverage")}</p>
            <ul className="space-y-1">
              {reasons.map((reason, i) => (
                <li key={i} className="text-xs font-mono text-muted-foreground">• {reason}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
