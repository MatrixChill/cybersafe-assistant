import { getAuthToken } from "../lib/authSession";
import { Bell, Check, Layers, MonitorCog, Palette, Power, ShieldCheck, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { CAMPOS_AUTORIZADOS } from "../lib/processMatrix";
import {
  lerConsentimento,
  revogarConsentimento,
  notificarRevogacaoDeConsentimento,
  subscreverRevogacaoDeConsentimento,
  contaDoTokenDeSessao,
  type MatrixConsentState,
} from "../lib/matrixExternalConsent";
import { useAppearance } from "../contexts/AppearanceContext";
import { useAppLanguage } from "../contexts/AppLanguageContext";
import { AppLanguageSelect } from "../components/AppLanguageSelect";
import type { AccentMode, AppIdentity, SurfaceStyle, ThemeMode } from "../lib/appearance";
import { IDENTITY_LABELS, SURFACE_LABELS } from "../lib/appearance";
import { useState, useEffect } from "react";
import { aboutIdentityLines, electronVersionFromUserAgent, formatBuildBadge, resolveIdentity, technicalInfoText } from "../lib/buildIdentity";
import ExclusionsSection from "../components/ExclusionsSection";
import { UpdatesSection } from "../components/updates/UpdatesSection";
import { LinuxUpdatesSection } from "../components/updates/LinuxUpdatesSection";
import { ReputationSection } from "../components/ReputationSection";
import { useDefinitionsStatus } from "../lib/useDefinitionsStatus";
import { SurfaceHeroPreview } from "../components/visual/SurfaceHeroPreview";
import { V2_MOVEMENT_ORDER, V2_MOVEMENT_LABELS, V2_PERFORMANCE_ORDER, V2_PERFORMANCE_LABELS } from "../v2/theme";
import type { QuarantinePolicy } from "@cybersafe/shared-types";

/** Eixo 1 - identidade: cores, raio e letra. */
const IDENTITY_OPTIONS: { id: AppIdentity; name: string; description: [string, string]; swatch: string[] }[] = [
  {
    id: "cybersafe-core",
    name: IDENTITY_LABELS["cybersafe-core"],
    description: ["Profissional e equilibrado. Verde-azulado profundo, ciano, cartões sólidos e boa densidade.", "Deep teal and cyan with solid, compact cards."],
    swatch: ["bg-cyber-cyan", "bg-[#0b3c4d]", "bg-[#111528]"],
  },
  {
    id: "cybersafe-neon",
    name: IDENTITY_LABELS["cybersafe-neon"],
    description: ["Ciano e rosa, indicadores suaves e cartões modernos.", "Cyan and pink with soft indicators and modern cards."],
    swatch: ["bg-cyber-cyan", "bg-cyber-green", "bg-cyber-purple"],
  },
  {
    id: "matrix-terminal",
    name: IDENTITY_LABELS["matrix-terminal"],
    description: ["Técnico de terminal. Preto e verde Matrix, linhas finas e letra monoespaçada.", "Terminal style with black and Matrix green, thin lines and monospace text."],
    swatch: ["bg-cyber-green", "bg-cyber-green/60", "bg-cyber-green/30"],
  },
  {
    id: "cybersafe-liquid",
    name: IDENTITY_LABELS["cybersafe-liquid"],
    description: ["Painéis translúcidos com efeito de vidro, desfoque suave e profundidade por camadas.", "Translucent glass panels with soft blur and layered depth."],
    swatch: ["bg-cyber-cyan", "bg-cyber-purple", "bg-cyber-pink"],
  },
  {
    id: "cybersafe-red-belbete",
    name: IDENTITY_LABELS["cybersafe-red-belbete"],
    description: ["Veludo vermelho com bordô profundo, cacau, creme e rosé.", "Red velvet with deep burgundy, cocoa, cream and rose."],
    swatch: ["bg-[#922c42]", "bg-[#431822]", "bg-[#f5e9dd]"],
  },
];

/** Eixo 2 - acabamento das superfícies. Aplica-se a qualquer identidade. */
const SURFACE_NAMES_EN: Record<SurfaceStyle, string> = { glass: "Glass", reduced: "Reduced", solid: "Solid" };
const SURFACE_OPTIONS: { id: SurfaceStyle; description: [string, string]; descricaoCurta: [string, string] }[] = [
  {
    id: "glass",
    description: ["As superfícies elevadas desfocam o fundo. É o efeito que pede mais à máquina.", "Raised surfaces blur the background. This effect uses the most resources."],
    descricaoCurta: ["O fundo aparece desfocado por dentro do cartão.", "The background is blurred behind the card."],
  },
  {
    id: "reduced",
    description: ["Mantém a transparência e o contorno, com menos consumo de recursos.", "Keeps transparency and borders with lower resource use."],
    descricaoCurta: ["O fundo está visível sem desfoque.", "The background is visible without blur."],
  },
  {
    id: "solid",
    description: ["Superfícies opacas. O modo mais leve e com o maior contraste.", "Opaque surfaces. The lightest mode with the highest contrast."],
    descricaoCurta: ["O cartão é opaco.", "The card is opaque."],
  },
];

/** Cor de destaque - afeta primary, ring, accent, sidebar. NUNCA altera cores semânticas. */
const ACCENT_OPTIONS: { id: AccentMode; name: [string, string]; token: string }[] = [
  { id: "cyan", name: ["Ciano", "Cyan"], token: "--cs-accent-cyan" },
  { id: "matrix-green", name: ["Verde Matrix", "Matrix green"], token: "--cyber-green" },
  { id: "blue", name: ["Azul", "Blue"], token: "--accent-blue" },
  { id: "purple", name: ["Roxo", "Purple"], token: "--cs-accent-purple" },
  { id: "pink", name: ["Rosa", "Pink"], token: "--cs-accent-pink" },
  { id: "amber", name: ["Âmbar", "Amber"], token: "--cyber-yellow" },
  { id: "red-wine", name: ["Vinho", "Burgundy"], token: "--accent-wine" },
];

/** Eixo 0 - modo claro/escuro. É ortogonal à identidade: qualquer identidade
    pode ficar em claro ou em escuro. A lista é tipada por ThemeMode para que
    `setTheme(option.id)` só possa receber um valor que o contexto aceita. */
const THEME_MODE_OPTIONS: { id: ThemeMode; label: [string, string] }[] = [
  { id: "light", label: ["Claro", "Light"] },
  { id: "dark", label: ["Escuro", "Dark"] },
];

const MOVEMENT_NAMES_EN = { off: "Off", reduced: "Reduced", balanced: "Balanced", cinematic: "Cinematic" } satisfies typeof V2_MOVEMENT_LABELS;
const PERFORMANCE_NAMES_EN = { economy: "Economy", balanced: "Balanced", high: "Highest quality", auto: "Automatic", custom: "Custom" } satisfies typeof V2_PERFORMANCE_LABELS;

const API_BASE =
  (typeof window !== "undefined" ? (window as unknown as { __CYBERSAFE_API_BASE__?: string }).__CYBERSAFE_API_BASE__ : undefined) ||
  "http://127.0.0.1:4000";

function tokenDeSessao(): string | null {
  try {
    return getAuthToken() ?? null;
  } catch {
    return null;
  }
}

function authHeaders(): Record<string, string> {
  const token = tokenDeSessao();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function ClamavDefinitionsSection() {
  const { language, text } = useAppLanguage();
  const { lines, refresh } = useDefinitionsStatus();
  const clamav = lines?.find((line) => line.fonte === "clamav");
  return (
    <section lang={language} className="surface-elevated cyber-border rounded-xl p-6 space-y-3" aria-labelledby="settings-clamav-title">
      <h3 id="settings-clamav-title" className="font-semibold">{text("Assinaturas ClamAV", "ClamAV signatures")}</h3>
      <p className="text-sm text-muted-foreground" role="status">
        {clamav?.texto ? <span lang="pt-PT">{clamav.texto}</span> : text("Diagnóstico da base indisponível.", "Signature database diagnostics unavailable.")}
      </p>
      {globalThis.window?.electronAPI?.getDefinitionsStatus && (
        <button type="button" className="rounded-lg border border-border px-3 py-2 text-sm hover:border-primary focus-visible:outline focus-visible:outline-primary"
          onClick={() => void refresh()}>{text("Reler diagnóstico", "Refresh diagnostics")}</button>
      )}
    </section>
  );
}

export default function SettingsPage({ linuxDesktop = false }: { linuxDesktop?: boolean } = {}) {
  const { language, messages, text } = useAppLanguage();
  // Metadata do aviso local: o `sub` do token já emitido. Não é uma sessão
  // nova nem uma autorização — o DELETE continua a ser validado pelo servidor.
  const contaId = contaDoTokenDeSessao(tokenDeSessao());
  const { identity, setIdentity, theme, setThemeMode, accent, setAccent, surface, setSurface, prefs, setMovement, setPerformance, setWebgl, animate, lowPower, systemReduced, storageError, setEffect, effects, visualNotice, dismissVisualNotice } = useAppearance();
  const [autoStart, setAutoStart] = useState(false);
  const [startMinimized, setStartMinimized] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [quarantinePolicy, setQuarantinePolicy] = useState<QuarantinePolicy | null>(null);
  const [quarantinePolicyBusy, setQuarantinePolicyBusy] = useState(false);
  const [quarantinePolicyError, setQuarantinePolicyError] = useState<string | null>(null);
  const [quarantineConsentOpen, setQuarantineConsentOpen] = useState(false);
  // Opt-in de retoma ao arrancar. Estado SEMPARA do "ligar a proteção agora":
  // é só a preferência de retomar no próximo arranque, e o único valor que a UI
  // mostra é o que o serviço confirmou em disco.
  const [retomaOptin, setRetomaOptin] = useState<"enabled" | "disabled" | "unknown">("unknown");
  const [retomaMotivo, setRetomaMotivo] = useState<string | undefined>(undefined);
  const [retomaAviso, setRetomaAviso] = useState<string | null>(null);
  const [retomaAGuardar, setRetomaAGuardar] = useState(false);
  const [consentimentoMatriz, setConsentimentoMatriz] = useState<MatrixConsentState | null>(null);
  const [consentimentoLeitura, setConsentimentoLeitura] = useState<"loading" | "ready" | "unavailable" | "no-session">("loading");
  const [consentimentoErro, setConsentimentoErro] = useState<string | null>(null);
  const [consentimentoAGuardar, setConsentimentoAGuardar] = useState(false)
  /** Uma revogação feita na MATRIX não deixa esta secção a afirmar o contrário. */
  const [consentimentoVersao, setConsentimentoVersao] = useState(0);

  useEffect(() => {
    if (!linuxDesktop && window.electronAPI?.getAutoStart) {
      window.electronAPI.getAutoStart().then((config) => {
        setAutoStart(config?.enabled ?? false);
        setStartMinimized(config?.startMinimized ?? false);
      }).catch(() => {});
    }
    if (window.electronAPI?.getNotificationsEnabled) {
      window.electronAPI.getNotificationsEnabled().then((config) => {
        setNotificationsEnabled(config?.enabled ?? true);
      }).catch(() => {});
    }
  }, [linuxDesktop]);

  async function refreshAutoStart() {
    const actual = await window.electronAPI?.getAutoStart?.();
    setAutoStart(actual?.enabled ?? false);
    setStartMinimized(actual?.startMinimized ?? false);
  }

  async function toggleAutoStart(checked: boolean) {
    try {
      await window.electronAPI?.setAutoStart?.({ enabled: checked, startMinimized });
    } finally {
      await refreshAutoStart();
    }
  }

  async function toggleStartMinimized(checked: boolean) {
    try {
      await window.electronAPI?.setAutoStart?.({ enabled: autoStart, startMinimized: checked });
    } finally {
      await refreshAutoStart();
    }
  }

  async function toggleNotifications(checked: boolean) {
    setNotificationsEnabled(checked);
    if (window.electronAPI?.setNotificationsEnabled) {
      await window.electronAPI.setNotificationsEnabled(checked);
    }
  }

  useEffect(() => {
    if (!window.electronAPI?.getQuarantinePolicy) return;
    window.electronAPI.getQuarantinePolicy()
      .then((estado) => { if (estado?.policy) setQuarantinePolicy(estado.policy); })
      .catch(() => setQuarantinePolicyError(text("Não foi possível ler a política de quarentena. Nada foi assumido como ativo.", "Could not read the quarantine policy. Automatic quarantine was not assumed to be on.")));
  }, []);

  async function aplicarPoliticaQuarentena(policy: QuarantinePolicy, consent: boolean) {
    if (!window.electronAPI?.setQuarantinePolicy) {
      setQuarantinePolicyError(text("A ponte local não expõe a política de quarentena. Nada foi alterado.", "The desktop bridge does not expose the quarantine policy. No changes were made."));
      return;
    }
    setQuarantinePolicyBusy(true);
    setQuarantinePolicyError(null);
    try {
      const resultado = await window.electronAPI.setQuarantinePolicy({ policy, consent });
      if (resultado?.ok) {
        setQuarantinePolicy(resultado.policy);
        setQuarantineConsentOpen(false);
        return;
      }
      setQuarantinePolicyError(
        resultado?.error === "consent_required"
          ? text("O serviço recusou ativar a quarentena automática sem consentimento explícito. Nada foi alterado.", "The service requires explicit consent for automatic quarantine. No changes were made.")
          : resultado?.error === "write_failed"
            ? text("O serviço não conseguiu gravar a preferência. A política anterior mantém-se.", "The service could not save the preference. The previous policy is still in effect.")
            : text("O serviço não confirmou a alteração. A política anterior mantém-se.", "The service did not confirm the change. The previous policy is still in effect."),
      );
      const relido = await window.electronAPI.getQuarantinePolicy?.().catch(() => undefined);
      if (relido?.policy) setQuarantinePolicy(relido.policy);
    } catch {
      setQuarantinePolicyError(text("Sem ligação ao serviço. Nada foi alterado.", "The service is disconnected. No changes were made."));
    } finally {
      setQuarantinePolicyBusy(false);
    }
  }

  // Preferência lida do serviço, não de um espelho local: sem resposta fica
  // `unknown`, que a UI mostra como desligado e ilegível — nunca como ligado.
  useEffect(() => {
    if (!window.electronAPI?.getProtectionIntent) return;
    window.electronAPI.getProtectionIntent()
      .then((estado) => { setRetomaOptin(estado.optin); setRetomaMotivo(estado.motivo); })
      .catch(() => { setRetomaOptin("unknown"); setRetomaMotivo("servico_indisponivel"); });
  }, []);

  // Consentimento persistente da MATRIX: lido da API local (descriptor/grant),
  // nunca de uma aceitação em cache. Sem sessão ou sem resposta, a UI não diz
  // que está autorizado nem oferece uma revogação que não pode confirmar.
  useEffect(() => {
    setConsentimentoLeitura("loading");
    setConsentimentoMatriz(null);
    setConsentimentoErro(null);
    const headers = authHeaders();
    if (!headers.Authorization) {
      setConsentimentoLeitura("no-session");
      return;
    }
    let vivo = true;
    lerConsentimento(API_BASE, headers).then((estado) => {
      if (!vivo) return;
      if (!estado) {
        setConsentimentoLeitura("unavailable");
        return;
      }
      setConsentimentoMatriz(estado);
      setConsentimentoLeitura("ready");
    });
    return () => { vivo = false; };
  }, [consentimentoVersao]);

  useEffect(() => subscreverRevogacaoDeConsentimento((aviso) => {
    // Metadata de conta: um aviso de outra conta não mexe nesta secção.
    if (aviso.accountId !== null && contaId !== null && aviso.accountId !== contaId) return
    if (aviso.phase === "confirmed") {
      // A MATRIX (ou outra montagem) confirmou o DELETE: reler em vez de
      // continuar a mostrar um grant que já não existe.
      setConsentimentoVersao((v) => v + 1)
      setConsentimentoErro(null)
      return
    }
    if (aviso.phase === "failed") {
      setConsentimentoErro(text("O serviço local não confirmou a revogação. A MATRIX ficou bloqueada para novos envios de medições até voltares a autorizar.", "The local service did not confirm revocation. MATRIX will block further sharing of measurements until you grant permission again."))
    }
  }), [contaId]);

  async function toggleRetomaProtecao(checked: boolean) {
    if (!window.electronAPI?.setProtectionIntent) return;
    setRetomaAGuardar(true);
    setRetomaAviso(null);
    try {
      const resultado = await window.electronAPI.setProtectionIntent(checked);
      if (resultado.guardado) {
        // Só aqui é que a UI muda o interruptor: com confirmação de escrita.
        setRetomaOptin(checked ? "enabled" : "disabled");
        setRetomaMotivo(undefined);
        return;
      }
      setRetomaAviso(resultado.motivo === "conflito"
        ? text("A preferência mudou entretanto. Volte a tentar.", "The preference changed in the meantime. Try again.")
        : text("Não foi possível guardar. A preferência mantém-se como estava.", "Could not save. The previous preference is still in effect."));
      const relido = await window.electronAPI.getProtectionIntent?.().catch(() => undefined);
      if (relido) { setRetomaOptin(relido.optin); setRetomaMotivo(relido.motivo); }
    } catch {
      setRetomaAviso(text("Sem ligação ao serviço. Nada foi alterado.", "The service is disconnected. No changes were made."));
    } finally {
      setRetomaAGuardar(false);
    }
  }

  async function revogarConsentimentoMatriz() {
    setConsentimentoAGuardar(true);
    setConsentimentoErro(null);
    // A revogação INICIADA já fecha a MATRIX: entre este clique e a resposta do
    // DELETE não pode sair um envio com o grant que está a ser retirado.
    notificarRevogacaoDeConsentimento({ accountId: contaId, phase: "started", serverConfirmed: false });
    try {
      const resultado = await revogarConsentimento(API_BASE, authHeaders());
      if (!resultado.ok) {
        setConsentimentoErro(text("Não foi possível confirmar a revogação no serviço local. A MATRIX ficou bloqueada para novos envios de medições até voltares a autorizar.", "Could not confirm revocation with the local service. MATRIX will block further sharing of measurements until you grant permission again."));
        // O servidor não confirmou: a MATRIX continua bloqueada. Não há reload
        // do GET que possa transformar este erro numa autorização outra vez.
        notificarRevogacaoDeConsentimento({ accountId: contaId, phase: "failed", serverConfirmed: false });
        return;
      }
      setConsentimentoMatriz((atual) => atual ? { ...atual, grant: null } : atual);
      // A MATRIX pode ter um stream/autorização pendente noutra montagem: o
      // evento confirmado fecha a autoridade local sem um segundo DELETE.
      notificarRevogacaoDeConsentimento({ accountId: contaId, phase: "confirmed", serverConfirmed: true });
    } finally {
      setConsentimentoAGuardar(false);
    }
  }

  return (
    <div lang={language} className="page-shell max-w-7xl animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div lang={language}>
        <h1 className="page-title text-2xl font-bold font-mono tracking-tight">
          {messages.navigation.settings}
        </h1>
        <p className="text-muted-foreground text-sm mt-1">
          {messages.settings.subtitle}
        </p>
      </div>

      <nav aria-label={text("Categorias das configurações", "Settings categories")} className="flex flex-wrap gap-2 py-2">
        <a href="#settings-geral" className="rounded-lg border border-border px-3 py-2 text-sm text-foreground hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{text("Geral", "General")}</a>
        <a href="#settings-aparencia" className="rounded-lg border border-border px-3 py-2 text-sm text-foreground hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{text("Aparência", "Appearance")}</a>
        <a href="#settings-protecao" className="rounded-lg border border-border px-3 py-2 text-sm text-foreground hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{text("Proteção", "Protection")}</a>
        <a href="#settings-exclusoes" className="rounded-lg border border-border px-3 py-2 text-sm text-foreground hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{text("Exclusões", "Exclusions")}</a>
        <a href="#settings-atualizacoes" className="rounded-lg border border-border px-3 py-2 text-sm text-foreground hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{text("Atualizações", "Updates")}</a>
        <a href="#settings-matrix" className="rounded-lg border border-border px-3 py-2 text-sm text-foreground hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{text("MATRIX e Privacidade", "MATRIX and privacy")}</a>
        {globalThis.window?.electronAPI?.reputation && <a href="#settings-integrations" className="rounded-lg border border-border px-3 py-2 text-sm text-foreground hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{text("Integrações externas", "External integrations")}</a>}
        <a href="#settings-avancado" className="rounded-lg border border-border px-3 py-2 text-sm text-foreground hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{text("Avançado", "Advanced")}</a>
      </nav>

      <div id="settings-geral" role="region" aria-labelledby="settings-geral-title" tabIndex={-1} className="space-y-4 scroll-mt-32">
        <h2 id="settings-geral-title" className="font-mono text-lg font-semibold text-foreground">{text("Geral", "General")}</h2>
      <section className="surface-elevated cyber-border rounded-xl p-6">
        <AppLanguageSelect />
      </section>
      <section className="surface-elevated cyber-border rounded-xl p-6">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/25 flex items-center justify-center">
            <Power className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h2 className="font-mono font-semibold text-foreground">{linuxDesktop ? text("Arranque na sessão Linux", "Linux session startup") : text("Iniciar com o Windows", "Start with Windows")}</h2>
            <p className="text-xs text-muted-foreground">{linuxDesktop
              ? text("Os serviços e aplicações de arranque são geridos na sessão Linux.", "Startup services and apps are managed by the Linux session.")
              : text("O CyberSafe inicia automaticamente quando o computador arranca", "CyberSafe starts automatically when the computer starts")}</p>
          </div>
        </div>

        {!linuxDesktop && <><div className="space-y-4">
          <div className="flex items-center justify-between p-3 rounded-lg bg-secondary/50 border border-border">
            <div>
              <p className="text-sm font-mono text-foreground">{text("Iniciar automaticamente", "Start automatically")}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{text("Abre o CyberSafe quando o Windows inicia", "Open CyberSafe when Windows starts")}</p>
            </div>
            <button
              onClick={() => toggleAutoStart(!autoStart)}
              className={cn(
                "relative w-11 h-6 rounded-full transition-colors",
                autoStart ? "bg-primary" : "bg-secondary",
              )}
            >
              <div className={cn(
                "absolute left-0.5 top-0.5 w-5 h-5 rounded-full bg-card border border-border transition-transform",
                autoStart ? "translate-x-5" : "translate-x-0.5",
              )} />
            </button>
          </div>

          {autoStart && (
            <div className="flex items-center justify-between p-3 rounded-lg bg-secondary/50 border border-border ml-4">
              <div>
                <p className="text-sm font-mono text-foreground">{text("Iniciar minimizado", "Start minimised")}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{text("Começa em segundo plano sem mostrar a janela", "Start in the background without showing the window")}</p>
              </div>
              <button
                onClick={() => toggleStartMinimized(!startMinimized)}
                className={cn(
                  "relative w-11 h-6 rounded-full transition-colors",
                  startMinimized ? "bg-primary" : "bg-secondary",
                )}
              >
                <div className={cn(
                  "absolute left-0.5 top-0.5 w-5 h-5 rounded-full bg-card border border-border transition-transform",
                  startMinimized ? "translate-x-5" : "translate-x-0.5",
                )} />
              </button>
            </div>
          )}
        </div>

        <p className="text-xs text-muted-foreground mt-4 font-mono">
          {text("Requer que o CyberSafe esteja instalado no sistema. O registo no Windows é feito de forma segura. ", "CyberSafe must be installed. The startup entry is registered securely in Windows. ")}
        </p></>}
      </section>
      <section className="surface-elevated cyber-border rounded-xl p-6">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/25 flex items-center justify-center">
            <Bell className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h2 className="font-mono font-semibold text-foreground">{text("Notificações", "Notifications")}</h2>
            <p className="text-xs text-muted-foreground">{text("Notificações nativas para alertas de segurança importantes", "Native notifications for important security alerts")}</p>
          </div>
        </div>

        <div className="flex items-center justify-between p-3 rounded-lg bg-secondary/50 border border-border">
          <div>
            <p className="text-sm font-mono text-foreground">{text("Notificações do sistema", "System notifications")}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{text("Avisos para deteções e outros eventos de segurança", "Alerts for detections and other security events")}</p>
          </div>
          <button
            onClick={() => toggleNotifications(!notificationsEnabled)}
            className={cn(
              "relative w-11 h-6 rounded-full transition-colors",
              notificationsEnabled ? "bg-primary" : "bg-secondary",
            )}
          >
            <div className={cn(
              "absolute left-0.5 top-0.5 w-5 h-5 rounded-full bg-card border border-border transition-transform",
              notificationsEnabled ? "translate-x-5" : "translate-x-0.5",
            )} />
          </button>
        </div>

        <p className="text-xs text-muted-foreground mt-4 font-mono">
          {text("Apenas alertas críticos ou elevados geram uma notificação nativa. Alertas de baixa prioridade aparecem apenas dentro da aplicação. ", "Only high or critical alerts trigger a native notification. Lower-priority alerts appear inside the app. ")}
        </p>
      </section>
      <section className="surface-elevated cyber-border rounded-xl p-6">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/25 flex items-center justify-center">
            <Check className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h2 className="font-mono font-semibold text-foreground">{text("Boas-vindas", "Welcome guide")}</h2>
            <p className="text-xs text-muted-foreground">{text("Reveja a introdução à aplicação a qualquer momento", "Revisit the introduction at any time")}</p>
          </div>
        </div>

        <button
          onClick={() => window.dispatchEvent(new Event("cybersafe:open-onboarding"))}
          className="px-5 py-2.5 bg-secondary text-foreground border border-border font-mono text-sm rounded-lg hover:border-primary/40 hover:bg-secondary/80 transition-all"
        >
          {text("Reabrir boas-vindas ", "Reopen welcome guide ")}
        </button>

        <p className="text-xs text-muted-foreground mt-4 font-mono">
          {text("O ecrã de boas-vindas só é mostrado automaticamente na primeira utilização. ", "The welcome guide opens automatically on first use only. ")}
        </p>
      </section>
      </div>

      <div id="settings-aparencia" role="region" aria-labelledby="settings-aparencia-title" tabIndex={-1} className="space-y-4 scroll-mt-32">
        <h2 id="settings-aparencia-title" className="font-mono text-lg font-semibold text-foreground">{text("Aparência", "Appearance")}</h2>
      <section className="surface-elevated cyber-border rounded-xl p-6 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/25 flex items-center justify-center">
            <MonitorCog className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h2 className="font-mono font-semibold text-foreground">{text("Aparência", "Appearance")}</h2>
            <p className="text-xs text-muted-foreground">
              {text("Quatro escolhas que se combinam: tema base, modo claro ou escuro, material das superfícies e cor de destaque. ", "Combine a base theme, light or dark mode, surface material and accent colour. ")}
            </p>
          </div>
        </div>

        {/* Controlos primeiro, comparação ao vivo logo abaixo. A comparação
            rola com a página (não fica presa a nada): é uma amostra, não uma
            barra de ferramentas. Ocupa a largura toda e, em janelas grandes,
            põe os três materiais e a miniatura do hero lado a lado. */}
        <div className="grid grid-cols-1 gap-6 items-start">
          <div className="space-y-6 min-w-0">
            {/* Eixo 1 - identidade */}
            <div>
              <div className="flex items-baseline gap-3 mb-1">
                <h3 className="text-xs font-mono text-muted-foreground uppercase tracking-wider">{text("Tema base", "Base theme")}</h3>
                <Layers className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-hidden />
              </div>
              <p className="text-xs text-muted-foreground mb-3 leading-relaxed">
                {text("Define as cores, os raios e a letra de toda a aplicação. Escolhe-se também na barra lateral, em baixo. ", "Sets the app's colours, corner radii and type. You can also choose it from the sidebar. ")}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {IDENTITY_OPTIONS.map((option) => {
                  const selected = identity === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setIdentity(option.id)}
                      aria-pressed={selected}
                      className={cn(
                        "text-left p-4 rounded-xl border transition-all",
                        selected
                          ? "border-primary bg-primary/10"
                          : "border-border hover:border-primary/40 hover:bg-primary/5",
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <span className={cn("font-mono font-semibold text-sm text-foreground", selected && "text-primary")}>
                          {option.name}
                        </span>
                        {selected ? (
                          <span className="w-5 h-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3" />
                          </span>
                        ) : (
                          <span className="w-5 h-5 rounded-full border border-border shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-2 leading-relaxed">{text(...option.description)}</p>
                      <div className="flex items-center gap-2 mt-3">
                        {option.swatch.map((cls) => (
                          <div key={cls} className={cn("w-4 h-4 rounded-full border border-border", cls)} />
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Eixo 0 - modo claro/escuro. É um eixo lateral ao dos identidades,
                  não um subtipo delas: qualquer identidade pode ficar em claro ou
                  em escuro, e o mesmo par morcego pode trocar de modo sem mudar
                  de identidade. Por isso são dois botões à parte, com o mesmo
                  padrão que o resto da secção. */}
              <div>
                <div className="flex items-baseline gap-3 mb-1">
                  <h3 className="text-xs font-mono text-muted-foreground uppercase tracking-wider">{text("Modo", "Mode")}</h3>
                  <Palette className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-hidden />
                </div>
                <p className="text-xs text-muted-foreground mb-3 leading-relaxed">
                  {text("Alterna entre o aspeto claro e o aspeto escuro. Desde a camada V2 o claro é um tema próprio (Cyber Light Pro); voltar ao escuro reescolhe uma identidade. ", "Switch between light and dark. Light mode uses Cyber Light Pro. Switching back to dark restores a dark identity. ")}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="group" aria-label={text("Mudar entre modo claro e modo escuro", "Switch between light and dark mode")}>
                  {THEME_MODE_OPTIONS.map((option) => {
                    const selected = theme === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setThemeMode(option.id)}
                        aria-pressed={selected}
                        className={cn(
                          "text-left p-4 rounded-xl border transition-all",
                          selected
                            ? "border-primary bg-primary/10"
                            : "border-border hover:border-primary/40 hover:bg-primary/5",
                        )}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <span className={cn("font-mono font-semibold text-sm text-foreground", selected && "text-primary")}>
                          {text(...option.label)}
                          </span>
                          {selected ? (
                            <span className="w-5 h-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                              <Check className="w-3 h-3" />
                            </span>
                          ) : (
                            <span className="w-5 h-5 rounded-full border border-border shrink-0" />
                          )}
                        </div>
                        {selected && (
                          <p className="text-xs text-muted-foreground mt-2 leading-relaxed">{text("A usar agora", "In use")}</p>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Eixo 2 - material. Não é um tema: aplica-se ao tema base
                escolhido acima. As amostras individuais saíram daqui porque
                cada uma tinha o SEU fundo: três amostras com fundos diferentes
                não se comparam. A comparação com o mesmo fundo está à direita. */}
            <div>
              <div className="flex items-baseline gap-3 mb-1">
                <h3 className="text-xs font-mono text-muted-foreground uppercase tracking-wider">{text("Material da interface", "Surface material")}</h3>
                <Sparkles className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-hidden />
              </div>
              <p className="text-xs text-muted-foreground mb-3 leading-relaxed">
                {text("Vidro, Reduzido e Sólido são três acabamentos do mesmo tema. Na amostra abaixo estão os três, no mesmo fundo, para poderes comparar em vez de confiar na descrição. ", "Glass, Reduced and Solid are three finishes for the same theme. Compare them on the same background below. ")}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {SURFACE_OPTIONS.map((option) => {
                  const selected = surface === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      /* i18n-params-reviewed: cada idioma usa o seu mapa de nomes. */
                      aria-label={text(`Material da interface: ${SURFACE_LABELS[option.id]}`, `Interface material: ${SURFACE_NAMES_EN[option.id]}`)}
                      onClick={() => setSurface(option.id)}
                      aria-pressed={selected}
                      className={cn(
                        "text-left p-3 rounded-xl border transition-all",
                        selected
                          ? "border-primary bg-primary/10"
                          : "border-border hover:border-primary/40 hover:bg-primary/5",
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className={cn("font-mono font-semibold text-sm text-foreground", selected && "text-primary")}>
                          {text(SURFACE_LABELS[option.id], SURFACE_NAMES_EN[option.id])}
                        </span>
                        {selected ? (
                          <span className="w-5 h-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3" />
                          </span>
                        ) : (
                          <span className="w-5 h-5 rounded-full border border-border shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">{text(...option.description)}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Eixo 3 - cor de destaque. Fica na mesma coluna dos outros
                controlos para que as quatro escolhas se leiam de seguida, sem
                uma secção solta abaixo da dobra. */}
            <div>
              <div className="flex items-baseline gap-3 mb-1">
                <h3 className="text-xs font-mono text-muted-foreground uppercase tracking-wider">{text("Cor de destaque", "Accent colour")}</h3>
                <Palette className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-hidden />
              </div>
              <p className="text-xs text-muted-foreground mb-3 leading-relaxed">
                {text("Muda a cor de realce da aplicação: botões, contornos e focos. As cores de estado (verde, âmbar, vermelho) não mudam nunca com esta escolha. ", "Changes the accent on controls, borders and focus indicators. Status colours (green, amber and red) are unaffected. ")}
              </p>
              <div className="grid grid-cols-2 xl:grid-cols-3 gap-3">
                {ACCENT_OPTIONS.map((option) => {
                  const selected = accent === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      /* i18n-params-reviewed: option.name guarda [PT, EN]. */
                      aria-label={text(`Cor de destaque: ${option.name[0]}`, `Accent colour: ${option.name[1]}`)}
                      onClick={() => setAccent(option.id)}
                      aria-pressed={selected}
                      className={cn(
                        "block w-full text-left p-3 rounded-lg border transition-all",
                        selected
                          ? "border-primary bg-primary/10"
                          : "border-border hover:border-primary/40 hover:bg-primary/5",
                      )}
                    >
                      {/* O tom é lido do MESMO token que a regra de acento usa. */}
                      <div
                        className="w-full h-6 rounded-lg mb-2 border border-border"
                        style={{ background: `color-mix(in oklch, var(${option.token}) 80%, transparent)` }}
                      />
                      <p className="text-xs font-mono text-foreground text-center">{text(...option.name)}</p>
                      {selected && (
                        <span className="flex items-center justify-center gap-1 mt-1 text-xs font-mono text-primary">
                          <Check className="w-3.5 h-3.5" />
                          {text("Selecionado ", "Selected ")}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* COMPARAÇÃO AO VIVO. Um só pano de fundo, três cartões iguais com
              materiais diferentes: a diferença que se vê é o material, não o
              resto. O atributo `data-surface-preview` é o que impede o travão
              universal do eixo de apagar o desfoque desta amostra - sem ele,
              quem estivesse em Sólido veria três cartões iguais, que é
              exatamente a mentira que a pré-visualização não pode contar.
              Não há números nem estados de sistema aqui: era uma amostra, a
              comparação é de material. */}
          <aside className="surface-elevated cyber-border appearance-preview rounded-xl p-4">
            <h3 className="text-xs font-mono uppercase tracking-wider text-muted-foreground">{text("Os três materiais, no mesmo fundo", "Three materials on the same background")}</h3>
            <p className="copy-human mt-1 text-muted-foreground">
              {text("Material em uso: ", "Current material: ")}<span className="copy-emphasis text-foreground">{text(SURFACE_LABELS[surface], SURFACE_NAMES_EN[surface])}</span>
              {" · "}{text("Identidade: ", "Identity: ")}<span className="copy-emphasis text-foreground">{IDENTITY_LABELS[identity]}</span>
            </p>
            <div className="mt-3 grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:items-start">
              <div>
            <div
              data-surface-preview=""
              role="group"
              aria-label={text("Pré-visualização dos três materiais, no mesmo fundo", "Preview all three materials on the same background")}
              className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl"
              style={{
                background: [
                  "repeating-linear-gradient(0deg, color-mix(in oklch, var(--foreground) 9%, transparent) 0 1px, transparent 1px 14px)",
                  "repeating-linear-gradient(90deg, color-mix(in oklch, var(--foreground) 9%, transparent) 0 1px, transparent 1px 40px)",
                  "radial-gradient(circle at 20% 15%, color-mix(in oklch, var(--primary) 55%, transparent) 0%, transparent 55%)",
                  "radial-gradient(circle at 85% 70%, color-mix(in oklch, var(--cyber-purple) 45%, transparent) 0%, transparent 50%)",
                  "var(--background)",
                ].join(", "),
              }}
            >
              {/* Cada cartão da amostra lê o token do SEU material (`data-surface`
                  no próprio cartão): sem isso, em Sólido/Reduzido o
                  `--surface-filter` herdado é `none` e o cartão de Vidro perde o
                  desfoque, ficando três iguais. */}
              {SURFACE_OPTIONS.map((option) => {
                const ativo = surface === option.id;
                return (
                  <div
                    key={option.id}
                    data-surface-preview=""
                    data-surface={option.id}
                    aria-current={ativo ? "true" : undefined}
                    className="rounded-lg p-3 border"
                    style={{
                      /* Os três lêem os MESMOS tokens que o eixo de superfície
                         aplica à app inteira: Vidro e Reduzido partilham o pano
                         translúcido (o que os separa é o desfoque e o aro), e
                         Sólido é o fundo do tema, opaco. Antes havia aqui um
                         76% inventado para a amostra, que não era o valor de
                         ninguém. */
                      background: option.id === "solid"
                        ? "var(--surface-card)"
                        : "var(--surface-translucent)",
                      borderColor: option.id === "glass"
                        ? "var(--material-glass-edge)"
                        : "color-mix(in oklch, var(--border) 70%, transparent)",
                      /* O raio é o do eixo (16px), não um mais pequeno para
                         caber na amostra: o que se compara tem de ser o que se
                         usa. */
                      /* O desfoque lê o token do cartão (o `data-surface` com o
                         id da opção), não o do modo ativo: acompanha o
                         reduced-motion sem perder o vidro nos outros modos. */
                      backdropFilter: option.id === "glass" ? "var(--surface-filter)" : "none",
                      WebkitBackdropFilter: option.id === "glass" ? "var(--surface-filter)" : "none",
                      boxShadow: option.id === "glass" ? "inset 0 1px 0 color-mix(in oklch, oklch(1 0 0) 22%, transparent)" : "none",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-semibold text-foreground">{text(SURFACE_LABELS[option.id], SURFACE_NAMES_EN[option.id])}</span>
                      {ativo && (
                        <span className="text-xs font-mono uppercase tracking-wider text-primary">{text("a usar", "in use")}</span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                      {text(...option.descricaoCurta)}
                    </p>
                  </div>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground mt-3 leading-relaxed">
              {text("O que muda de um cartão para o outro é só o material: primeiro o desfoque do fundo, depois a transparência, e por fim o aro iluminado. Se dois cartões te parecerem iguais, diz qual - é esse o defeito que esta amostra existe para apanhar. ", "Compare the background blur, transparency and illuminated border on each card. If two cards look the same, you can report which ones. ")}
            </p>
              </div>

            {/* TP-V2-VISUAL: a comparação de materiais ganha contexto — o
                MESMO material aplicado a uma miniatura do hero do Dashboard.
                Valores fixos e rotulados como amostra; não lê serviço nem IPC. */}
            <div className="border-t border-border pt-3 lg:border-t-0 lg:border-l lg:border-border lg:pt-0 lg:pl-4">
              <h3 className="text-xs font-mono uppercase tracking-wider text-muted-foreground">{text("No hero do Dashboard", "Dashboard preview")}</h3>
              <SurfaceHeroPreview surface={surface} className="mt-2" />
              <p className="copy-human mt-2 text-muted-foreground">
                {text("Mini composição com o material escolhido. Os números desta amostra são fixos: não são o estado do teu computador. ", "A small preview of the selected material. The sample values do not reflect your computer. ")}
              </p>
            </div>
            </div>
          </aside>
        </div>

        <p className="text-xs text-muted-foreground font-mono">
          {text("Aplica de imediato e fica guardado para o próximo arranque. Se o desfoque pesar no teu computador, escolhe Reduzido ou Sólido. ", "Changes take effect immediately and are saved for next time. Use Reduced or Solid if background blur slows down your computer. ")}
        </p>
      </section>
        <section className="surface-elevated cyber-border rounded-xl p-6 space-y-4" aria-labelledby="settings-effects-title">
          <h3 id="settings-effects-title" className="font-mono font-semibold text-foreground">{text("Movimento e desempenho visual", "Motion and visual performance")}</h3>
          <p className="text-sm text-muted-foreground">{text("Ajusta os efeitos ao teu computador. O modo económico e a preferência do sistema por movimento reduzido têm prioridade sobre as animações.", "Adjust effects for your computer. Economy mode and the system's reduced-motion preference take priority over animations.")}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="settings-motion" className="block text-sm font-medium mb-2">{text("Movimento", "Motion")}</label>
              <select id="settings-motion" value={prefs.movement} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground" onChange={event => {
                const value = V2_MOVEMENT_ORDER.find(value => value === event.currentTarget.value);
                if (value) setMovement(value);
              }}>
                {V2_MOVEMENT_ORDER.map(value => <option key={value} value={value}>{text(V2_MOVEMENT_LABELS[value], MOVEMENT_NAMES_EN[value])}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="settings-performance" className="block text-sm font-medium mb-2">{text("Desempenho visual", "Visual performance")}</label>
              <select id="settings-performance" value={prefs.performance} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground" onChange={event => {
                const value = V2_PERFORMANCE_ORDER.find(value => value === event.currentTarget.value);
                if (value) setPerformance(value);
              }}>
                {V2_PERFORMANCE_ORDER.map(value => <option key={value} value={value}>{text(V2_PERFORMANCE_LABELS[value], PERFORMANCE_NAMES_EN[value])}</option>)}
              </select>
            </div>
          </div>
          <label htmlFor="settings-webgl" className="flex items-center gap-3 text-sm">
            <input id="settings-webgl" type="checkbox" checked={prefs.webgl} onChange={event => setWebgl(event.currentTarget.checked)} />
            {text("Permitir núcleo 3D com WebGL ", "Allow the WebGL 3D core ")}
          </label>
          {prefs.performance === 'custom' && <fieldset className="grid gap-3 sm:grid-cols-2"><legend className="text-sm font-medium mb-3">{text("Efeitos personalizados", "Custom effects")}</legend>
            {([['core3d',text("Núcleo WebGL/3D", "WebGL/3D core")],['orbits',text("Órbitas animadas", "Animated orbits")],['particles',text("Partículas", "Particles")],['glass',text("Transparências e Liquid Glass", "Transparency and Liquid Glass")],['blur',text("Blur de fundos", "Background blur")],['glow',text("Reflexos e brilho", "Reflections and glow")],['transitions',text("Transições e animações", "Transitions and animations")]] as const).map(([key,label])=><label key={key} className="flex items-center gap-3 text-sm"><input id={'settings-effect-'+key} type="checkbox" checked={prefs.effects?.[key] ?? true} onChange={e=>setEffect(key,e.currentTarget.checked)}/>{label}{!effects[key] && (prefs.effects?.[key] ?? true) ? text(" · reduzido nesta sessão", " · reduced for this session") : ''}</label>)}
          </fieldset>}
          {visualNotice && <p role="status" className="text-sm text-muted-foreground">{visualNotice==='webgl-unavailable'?text("O núcleo 3D não está disponível nesta sessão. Mantém-se a apresentação estática.", "The 3D core is unavailable in this session. The static view is still active."):text("Alguns efeitos foram reduzidos após instabilidade dos frames observada nesta sessão.", "Some effects were reduced after unstable frame timing in this session.")} <button type="button" onClick={dismissVisualNotice} className="underline">{text("Dispensar aviso", "Dismiss notice")}</button></p>}
          <p className="text-xs text-muted-foreground">{text("A disponibilidade é confirmada por cada cena. Sem WebGL, mantém-se a apresentação estática.", "Each scene checks availability. A static view remains available without WebGL.")}</p>
          <p role="status" className="text-sm text-muted-foreground">{text("Movimento efetivo: ", "Effective motion: ")}{animate ? text("ativo", "on") : text("reduzido ou desligado", "reduced or off")}.{systemReduced ? text(" Movimento reduzido pedido pelo sistema.", " Reduced motion requested by the system.") : lowPower ? text(" Perfil económico ativo.", " Power-saving profile on.") : ""}</p>
          {storageError && <p role="alert" className="text-sm text-cyber-yellow">{text("A preferência foi aplicada nesta sessão, mas não foi possível guardá-la para o próximo arranque.", "The preference was applied for this session but could not be saved for next time.")}</p>}
        </section>
      </div>

      <div id="settings-protecao" role="region" aria-labelledby="settings-protecao-title" tabIndex={-1} className="space-y-4 scroll-mt-32">
        <h2 id="settings-protecao-title" className="font-mono text-lg font-semibold text-foreground">{text("Proteção", "Protection")}</h2>
        <ClamavDefinitionsSection />
      <section data-settings-quarantine-policy className="surface-elevated cyber-border rounded-xl p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/25 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h2 className="font-mono font-semibold text-foreground">{text("Quarentena automática", "Automatic quarantine")}</h2>
            <p className="text-xs text-muted-foreground">{text("Isolar apenas ameaças confirmadas por critérios de elevada confiança.", "Isolate only threats confirmed by high-confidence criteria.")}</p>
          </div>
        </div>
        <div className="flex items-center justify-between gap-4 p-3 rounded-lg bg-secondary/50 border border-border">
          <div className="min-w-0">
            <p className="text-sm font-mono text-foreground">{text("Isolar automaticamente ameaças confirmadas", "Automatically isolate confirmed threats")}</p>
            <p role="status" className="text-xs text-muted-foreground mt-0.5">
              {quarantinePolicy === null ? text("A ler a política efetiva do serviço…", "Reading the service's effective policy…")
                : quarantinePolicy === "automatic-high-confidence" ? text("Ativa. Só atua com identidade confirmada e caminho permitido.", "On. It requires a confirmed file identity and an allowed path.")
                : text("Desligada. As deteções continuam a pedir confirmação antes de isolar.", "Off. Detections still require confirmation before isolation.")}
            </p>
          </div>
          <button type="button" role="switch" aria-label={text("Isolar automaticamente ameaças confirmadas", "Automatically isolate confirmed threats")}
            aria-checked={quarantinePolicy === "automatic-high-confidence"}
            disabled={quarantinePolicy === null || quarantinePolicyBusy}
            onClick={() => quarantinePolicy === "automatic-high-confidence"
              ? void aplicarPoliticaQuarentena("warn", false)
              : setQuarantineConsentOpen(true)}
            className={cn("relative w-11 h-6 shrink-0 rounded-full transition-colors disabled:opacity-50",
              quarantinePolicy === "automatic-high-confidence" ? "bg-primary" : "bg-secondary")}>
            <div className={cn("absolute left-0.5 top-0.5 w-5 h-5 rounded-full bg-card border border-border transition-transform",
              quarantinePolicy === "automatic-high-confidence" ? "translate-x-5" : "translate-x-0.5")} />
          </button>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <p className="text-xs text-muted-foreground font-mono">{text("Severidade crítica e veredicto malicioso.", "Critical severity and a malicious verdict.")}</p>
          <p className="text-xs text-muted-foreground font-mono">{text("Confiança igual ou superior a 99%.", "Confidence of at least 99%.")}</p>
          <p className="text-xs text-muted-foreground font-mono">{text("Exige a regra known_bad_hash.", "Requires the known_bad_hash rule.")}</p>
          <p className="text-xs text-muted-foreground font-mono">{text("Inconclusivos nunca são isolados automaticamente.", "Inconclusive results never trigger automatic isolation.")}</p>
        </div>
        {quarantineConsentOpen && quarantinePolicy !== "automatic-high-confidence" && (
          <div role="alertdialog" aria-label={text("Confirmar quarentena automática", "Confirm automatic quarantine")} className="mt-4 rounded-lg border border-cyber-yellow/40 bg-cyber-yellow/10 p-4">
            <p className="text-sm font-mono text-foreground">{text("Ativar quarentena automática?", "Turn on automatic quarantine?")}</p>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
              {text("Um ficheiro que cumpra todos os critérios será movido para a quarentena sem uma segunda pergunta. Podes desativar a qualquer momento; os ficheiros já isolados não são apagados nem restaurados. ", "Files meeting every condition will be moved to quarantine without another prompt. You can turn this off at any time. It does not delete or restore files already quarantined. ")}
            </p>
            <div className="flex flex-wrap gap-2 mt-3">
              <button type="button" disabled={quarantinePolicyBusy}
                onClick={() => { void aplicarPoliticaQuarentena("automatic-high-confidence", true); }}
                className="px-3 py-1.5 bg-primary text-primary-foreground font-mono text-xs rounded-lg disabled:opacity-50">
                {quarantinePolicyBusy ? text("A guardar…", "Saving…") : text("Ativar com consentimento", "Enable with consent")}
              </button>
              <button type="button" disabled={quarantinePolicyBusy} onClick={() => setQuarantineConsentOpen(false)}
                className="px-3 py-1.5 bg-secondary border border-border font-mono text-xs rounded-lg disabled:opacity-50">{text("Cancelar", "Cancel")}</button>
            </div>
          </div>
        )}
        {quarantinePolicyError && <p role="status" className="text-xs text-cyber-yellow mt-3 font-mono">{quarantinePolicyError}</p>}
        <p className="text-xs text-muted-foreground mt-4 font-mono">
          {text("A preferência fica em protection-policy.json e é relida no arranque. Cada isolamento automático aparece na atividade e no histórico; uma falha não é escondida. ", "The preference is saved in protection-policy.json and read at startup. Automatic isolation and failures appear in activity and history. ")}
        </p>
      </section>
      <section className="surface-elevated cyber-border rounded-xl p-6">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/25 flex items-center justify-center">
            <Power className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h2 className="font-mono font-semibold text-foreground">{text("Retomar proteção ao arrancar", "Resume protection at startup")}</h2>
            <p className="text-xs text-muted-foreground">{text("Preferência guardada no disco, separada de ligar ou desligar a proteção", "Saved preference, separate from turning protection on or off now")}</p>
          </div>
        </div>

        <div className="flex items-center justify-between p-3 rounded-lg bg-secondary/50 border border-border">
          <div>
            <p className="text-sm font-mono text-foreground">{text("Ligar a proteção automaticamente quando o serviço arranca", "Automatically turn on protection when the service starts")}</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {retomaOptin === "enabled"
                ? text("Ativo. Ao arrancar, o serviço volta a ligar a proteção.", "On. The service turns on protection when it starts.")
                : retomaOptin === "disabled"
                  ? text("Desligado. Um OFF manual cancela sempre a retoma automática.", "Off. Turning protection off manually always cancels automatic resumption.")
                  : text("Sem preferência registada. Por omissão a proteção arranca desligada.", "No preference recorded. Protection starts off by default.")}
            </p>
          </div>
          <button
            role="switch"
            aria-checked={retomaOptin === "enabled"}
            disabled={retomaAGuardar}
            onClick={() => toggleRetomaProtecao(retomaOptin !== "enabled")}
            className={cn(
              "relative w-11 h-6 rounded-full transition-colors disabled:opacity-50",
              retomaOptin === "enabled" ? "bg-primary" : "bg-secondary",
            )}
          >
            <div className={cn(
              "absolute left-0.5 top-0.5 w-5 h-5 rounded-full bg-card border border-border transition-transform",
              retomaOptin === "enabled" ? "translate-x-5" : "translate-x-0.5",
            )} />
          </button>
        </div>

        {retomaAviso && (
          <p role="status" className="text-xs text-cyber-yellow mt-3 font-mono">{retomaAviso}</p>
        )}
        {!retomaAviso && retomaOptin === "unknown" && retomaMotivo && retomaMotivo !== "documento_ausente" && (
          <p role="status" className="text-xs text-cyber-yellow mt-3 font-mono">
            {text(`O registo de preferência não pôde ser lido (${retomaMotivo}). Nada foi assumido como ligado.`, `The preference record could not be read (${retomaMotivo}). Nothing was assumed to be on.`)}
          </p>
        )}
        <p className="text-xs text-muted-foreground mt-4 font-mono">
          {text("Este interruptor não liga nem desliga a proteção agora. Ligar a proteção à mão não ativa esta opção; desligar à mão cancela-a. Uma pausa sem prazo também conta como OFF ao próximo arranque. ", "This switch does not turn protection on or off now. Turning protection on manually does not enable this setting. Turning protection off, or pausing it indefinitely, cancels automatic resumption. ")}
        </p>
      </section>
      </div>

      <div id="settings-exclusoes" role="region" aria-labelledby="settings-exclusoes-title" tabIndex={-1} className="space-y-4 scroll-mt-32">
        <h2 id="settings-exclusoes-title" className="font-mono text-lg font-semibold text-foreground">{text("Exclusões", "Exclusions")}</h2>
      <ExclusionsSection />
      </div>

      <div id="settings-atualizacoes" role="region" aria-labelledby="settings-atualizacoes-title" tabIndex={-1} className="space-y-4 scroll-mt-32">
        <h2 id="settings-atualizacoes-title" className="font-mono text-lg font-semibold text-foreground">{text("Atualizações", "Updates")}</h2>
      {/* Linux: canal próprio (pacote Arch); Windows mantém o updater existente. */}
      {linuxDesktop ? <LinuxUpdatesSection /> : <UpdatesSection />}
      </div>

      <ReputationSection />
      <div id="settings-matrix" role="region" aria-labelledby="settings-matrix-title" tabIndex={-1} className="space-y-4 scroll-mt-32">
        <h2 id="settings-matrix-title" className="font-mono text-lg font-semibold text-foreground">{text("MATRIX e Privacidade", "MATRIX and privacy")}</h2>
      <section data-settings-matrix-consent className="surface-elevated cyber-border rounded-xl p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/25 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h2 className="font-mono font-semibold text-foreground">{text("Consentimento da Matrix", "MATRIX consent")}</h2>
            <p className="text-xs text-muted-foreground">
              {text("Autorização guardada nesta conta e computador para enviar medições de processos à IA externa. ", "Permission saved for this account and device to share process measurements with an external AI provider. ")}
            </p>
          </div>
        </div>

        <p data-settings-matrix-consent-status className="text-[11px] font-mono text-muted-foreground mb-3">
          {consentimentoLeitura === "ready"
            ? consentimentoErro
              ? text("Revogação não confirmada — envio bloqueado", "Revocation unconfirmed — sharing blocked")
              : consentimentoMatriz?.grant ? text("Autorização ativa", "Permission active") : text("Sem autorização guardada", "No saved permission")
            : consentimentoLeitura === "no-session" ? text("Sem sessão", "Signed out") : consentimentoLeitura === "unavailable" ? text("Serviço local indisponível", "Local service unavailable") : text("A verificar…", "Checking…")}
        </p>

        {consentimentoLeitura === "loading" && (
          <p className="text-xs text-muted-foreground font-mono">{text("A ler o consentimento guardado…", "Reading saved consent…")}</p>
        )}
        {consentimentoLeitura === "no-session" && (
          <p className="text-xs text-muted-foreground font-mono">{text("Inicia sessão para ver ou revogar o consentimento guardado.", "Sign in to view or revoke saved consent.")}</p>
        )}
        {consentimentoLeitura === "unavailable" && (
          <p role="status" className="text-xs text-cyber-yellow font-mono">
            {text("Não foi possível ler o consentimento na API local. Nada foi assumido como autorizado. ", "Could not read consent from the local API. No permission was assumed. ")}
          </p>
        )}
        {consentimentoLeitura === "ready" && !consentimentoMatriz?.grant && (
          <p className="text-xs text-muted-foreground font-mono">
            {text("Sem consentimento guardado. A Matrix responde localmente e só pede autorização quando usares a opção de IA. ", "No consent is saved. MATRIX answers locally and asks for permission only when you use the external AI option. ")}
          </p>
        )}
        {consentimentoLeitura === "ready" && consentimentoMatriz?.grant && (
          <div className="space-y-3">
            <div className="rounded-lg bg-secondary/50 border border-border p-3 space-y-1">
              <p className="text-sm font-mono text-foreground">
                {text("Fornecedor: ", "Provider: ")}{consentimentoMatriz.descriptor.providerLabel || "fornecedor externo"}
              </p>
              <p className="text-xs text-muted-foreground">
                {text("Finalidade: explicação de processos. Vale até", "Purpose: process explanations. Valid until")}{" "}
                {new Date(consentimentoMatriz.grant.expiresAt).toLocaleDateString("pt-PT")}{" "}
                ({consentimentoMatriz.descriptor.validityDays}{text(" dias) e cobre futuras explicações de processos nesta instalação. ", " days) and covers future process explanations in this installation. ")}
              </p>
              <p className="text-xs text-muted-foreground">
                {text("Campos autorizados: ", "Allowed fields: ")}{CAMPOS_AUTORIZADOS.join(", ")}.
              </p>
            </div>
            <button
              type="button"
              data-settings-matrix-consent-revoke
              disabled={consentimentoAGuardar}
              onClick={() => { void revogarConsentimentoMatriz(); }}
              className="px-3 py-1.5 bg-secondary border border-border font-mono text-xs rounded-lg hover:border-primary/40 transition-all disabled:opacity-50"
            >
              {consentimentoAGuardar ? text("A revogar…", "Revoking…") : text("Revogar consentimento", "Revoke consent")}
            </button>
          </div>
        )}
        {consentimentoErro && (
          <p role="status" className="text-xs text-cyber-yellow mt-3 font-mono">{consentimentoErro}</p>
        )}
      </section>
      </div>

      <div id="settings-avancado" role="region" aria-labelledby="settings-avancado-title" tabIndex={-1} className="space-y-4 scroll-mt-32">
        <h2 id="settings-avancado-title" className="font-mono text-lg font-semibold text-foreground">{text("Avançado", "Advanced")}</h2>
      <section className="surface-elevated cyber-border rounded-xl p-6">
        <h2 className="text-lg font-semibold text-foreground mb-1">{text("Sobre o CyberSafe", "About CyberSafe")}</h2>
        <p className="text-sm font-semibold text-foreground">{text("CyberSafe Assistant — Edição PAP", "CyberSafe Assistant — Academic Edition")}</p>
        <p className="text-xs text-muted-foreground mb-4">{text("Assistência de segurança pessoal para Windows.", "Personal security assistance for Windows.")}</p>
        <dl className="space-y-2 font-mono text-sm">
          {aboutIdentityLines(resolveIdentity()).map((row) => (
            <div key={row.label} className="flex items-baseline justify-between gap-4">
              <dt className="text-muted-foreground">{row.label}</dt>
              <dd className="text-foreground select-text">{row.value}</dd>
            </div>
          ))}
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-muted-foreground">Electron</dt>
            <dd className="text-foreground select-text">{electronVersionFromUserAgent(navigator.userAgent)}</dd>
          </div>
        </dl>
        <div className="flex items-center justify-between gap-4 mt-4">
          <p className="text-xs text-muted-foreground font-mono">
            {formatBuildBadge(resolveIdentity())} - {text("estado de proteção e motores é mostrado em tempo real na barra lateral.", "protection and engine status is shown live in the sidebar.")}
          </p>
          <button
            onClick={() => {
              void navigator.clipboard?.writeText(technicalInfoText(resolveIdentity(), electronVersionFromUserAgent(navigator.userAgent)));
            }}
            className="shrink-0 px-3 py-1.5 bg-secondary border border-border font-mono text-xs rounded-lg hover:border-primary/40 transition-all"
          >
            {text("Copiar informações técnicas ", "Copy technical information ")}
          </button>
        </div>
      </section>
      </div>
    </div>
  );
}
