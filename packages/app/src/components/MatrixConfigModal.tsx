import { useAppLanguage } from "../contexts/AppLanguageContext";
import React, { useState, useEffect } from "react";
import { KeyRound, Eye, EyeOff, Check, X, ShieldAlert, Sparkles, Loader2, Trash2 } from "lucide-react";

/**
 * Como a chave fica em repouso. É um eixo separado de «existe chave»: o rótulo
 * vem do processo Main (DPAPI, Keychain, libsecret/kwallet, basic_text ou
 * nenhum) e é a única coisa que autoriza a frase «está cifrada».
 */
export type MecanismoArmazenamentoIa = {
  nivel: "seguro" | "nao-seguro" | "desconhecido";
  rotulo: string;
  explicacao: string;
  remedio?: string;
};

export type OrigemCredencialIa = "cifrado" | "local-protegido";

export interface MatrixConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentProvider?: string;
  hasConfiguredKey?: boolean;
  providerState?: string;
  mecanismo?: MecanismoArmazenamentoIa | null;
  origem?: OrigemCredencialIa | null;
  onVerify?: () => Promise<void>;
  onSaveKey?: (key: string, provider: string, consentidoSemCifra: boolean) => Promise<{ ok: boolean; error?: string }>;
  onClearKey?: () => Promise<{ ok: boolean }>;
}

export function MatrixConfigModal({
  isOpen,
  onClose,
  currentProvider = "groq",
  hasConfiguredKey = false,
  mecanismo = null,
  origem = null,
  onSaveKey,
  providerState = "Ligação não verificada",
  onVerify,
  onClearKey,
}: MatrixConfigModalProps) {
  const { text } = useAppLanguage();
  const [provider, setProvider] = useState<string>(currentProvider);
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [loading, setLoading] = useState(false);
  const [consentidoSemCifra, setConsentidoSemCifra] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Sem mecanismo confirmado, escrever exige uma escolha explícita do utilizador.
  const exigeConsentimento = mecanismo !== null && mecanismo.nivel !== "seguro";
  const podeGuardar = !exigeConsentimento || consentidoSemCifra;

  useEffect(() => {
    setApiKey(""); setShowKey(false); setFeedback(null); setConsentidoSemCifra(false);
    if (isOpen) setProvider(currentProvider === "openai" ? "openai" : "groq");
  }, [isOpen, currentProvider]);
  if (!isOpen) return null;

  const mensagemSucesso = () => {
    if (origem === "local-protegido") {
      return text("Chave guardada em texto puro num ficheiro local protegido por permissões (0600) — não está cifrada.", "The key is stored unencrypted in a local file with owner-only permissions (0600).");
    }
    if (mecanismo && mecanismo.nivel === "seguro") {
      return `Chave guardada e cifrada por ${mecanismo.rotulo}.`;
    }
    return text("Chave guardada; ainda não confirmámos o mecanismo de cifra desta sessão.", "The key is saved. The encryption mechanism has not been confirmed in this session.");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKey.trim()) {
      setFeedback({ type: "error", message: text("Introduz uma chave de API válida.", "Enter a valid API key.") });
      return;
    }
    if (apiKey.trim().length < 16) {
      setFeedback({ type: "error", message: text("A chave tem de ter pelo menos 16 caracteres.", "The key must have at least 16 characters.") });
      return;
    }
    if (!podeGuardar) {
      setFeedback({
        type: "error",
        message: text("Confirma explicitamente a guarda sem cifra, ou activa um gestor de segredos desta sessão.", "Explicitly approve unencrypted storage or enable a secret store for this session."),
      });
      return;
    }

    setLoading(true);
    setFeedback(null);
    try {
      if (onSaveKey) {
        const res = await onSaveKey(apiKey.trim(), provider, consentidoSemCifra);
        if (res.ok) {
          setFeedback({ type: "success", message: mensagemSucesso() });
          setApiKey("");
        } else {
          setFeedback({ type: "error", message: res.error || "Não foi possível guardar a chave." });
        }
      } else {
        setFeedback({ type: "error", message: text("Armazenamento protegido indisponível.", "Secure storage unavailable.") });
      }
    } catch (err) {
      setFeedback({ type: "error", message: text("Erro ao comunicar com o armazenamento seguro.", "Could not reach secure storage.") });
    } finally {
      setLoading(false);
    }
  };

  const handleClear = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      if (onClearKey) {
        const result = await onClearKey();
        if (!result.ok) throw new Error("clear failed");
      } else { throw new Error("bridge unavailable"); }
      setFeedback({ type: "success", message: text("Configuração removida. A Matrix regressou ao modo local.", "Configuration removed. MATRIX returned to local mode.") });
    } catch {
      setFeedback({ type: "error", message: text("Erro ao remover a chave.", "Could not remove the key.") });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-labelledby="matrix-config-title"
      aria-modal="true"
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200"
    >
      <div data-cs-overlay="modal" className="w-full max-w-md rounded-2xl border border-primary/30 bg-card p-6 shadow-2xl space-y-5">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-primary/10 text-primary">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 id="matrix-config-title" className="text-sm font-bold font-mono text-foreground uppercase tracking-wider">
                {text("Configurar MATRIX (IA) ", "Configure MATRIX AI ")}
              </h2>
              <p className="text-[11px] text-muted-foreground">
                {text("Fornecedor online para inteligência generativa e contextual. ", "Online provider for generative and contextual AI. ")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-muted-foreground hover:text-foreground rounded-lg transition-colors"
            aria-label={text("Fechar janela", "Close window")}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Estado Atual — «existe chave» e «como está protegida» são duas linhas, não uma */}
        <div className="rounded-xl border border-border bg-secondary/30 p-3 text-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="font-mono text-muted-foreground">{text("Estado atual:", "Current status:")}</span>
            <span className="font-mono font-semibold text-primary">
              {hasConfiguredKey ? text("Chave guardada (não verifica a ligação)", "Key saved (connection not verified)") : text("Modo Local (Sem Chave)", "Local mode (no key)")}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="font-mono text-muted-foreground">{text("Proteção em repouso:", "Protection at rest:")}</span>
            <span className={`font-mono font-semibold ${mecanismo?.nivel === "seguro" ? "text-cyber-green" : "text-destructive"}`}>
              {mecanismo ? mecanismo.rotulo : text("A confirmar", "Checking")}
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground">
            {hasConfiguredKey && origem === "local-protegido"
              ? text("Esta chave está em texto puro num ficheiro local acessível só ao teu utilizador (0600). Qualquer processo teu consegue lê-la.", "This key is unencrypted in a file accessible to your user account only (0600). Any process running as you can read it.")
              : hasConfiguredKey && mecanismo?.nivel === "seguro"
                ? `A tua chave está cifrada por ${mecanismo.rotulo} e só é utilizada para contactar o fornecedor mediante escolha online explícita.`
                : hasConfiguredKey
                  ? text("Há uma chave guardada, mas o mecanismo de cifra desta sessão não está confirmado — não afirmamos que está cifrada.", "A key is saved, but encryption has not been confirmed for this session.")
                  : text("Sem chave configurada, a Matrix funciona em modo determinístico local sem contactar servidores externos.", "Without a key, MATRIX uses local deterministic responses without connecting to external servers.")}
          </p>
        </div>

        {exigeConsentimento && (
          <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-xs space-y-2">
            <div className="flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 text-destructive" />
              <div className="space-y-1">
                <p className="font-mono text-destructive">{text("Sem mecanismo seguro de armazenamento", "Secure storage unavailable")}</p>
                <p className="text-[11px] text-muted-foreground">{mecanismo?.explicacao}</p>
                {mecanismo?.remedio && <p className="text-[11px] text-muted-foreground">{mecanismo.remedio}</p>}
              </div>
            </div>
            <label className="flex items-start gap-2 text-[11px] text-foreground cursor-pointer">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={consentidoSemCifra}
                onChange={(e) => setConsentidoSemCifra(e.target.checked)}
              />
              {text("Autorizo a guardar a chave em texto puro neste computador, num ficheiro só do meu utilizador. ", "I consent to saving the key unencrypted on this computer in a file restricted to my user account. ")}
            </label>
          </div>
        )}

        <p role="status" className="text-xs">{providerState}</p>
        <button type="button" disabled={!hasConfiguredKey || loading} onClick={async () => { setLoading(true); try { await onVerify?.(); } finally { setLoading(false); } }} className="text-xs underline disabled:opacity-50">{text("Verificar ligação (contacta o fornecedor; não envia medições)", "Check connection (contacts the provider without sending measurements)")}</button>
        {/* Formulário de Configuração */}
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div>
            <label htmlFor="matrix-provider-select" className="font-mono text-muted-foreground block mb-1">
              {text("Fornecedor de IA: ", "AI provider: ")}
            </label>
            <select
              id="matrix-provider-select"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-primary/60"
            >
              <option value="groq">{text("Groq (Recomendado — Ultrarrápido)", "Groq (recommended)")}</option>
              <option value="openai">{text("OpenAI (Compatível)", "OpenAI (compatible)")}</option>
              <option value="custom" disabled>{text("Custom indisponível — destino não autorizado", "Custom unavailable — destination not authorised")}</option>
            </select>
          </div>

          <div>
            <label htmlFor="matrix-api-key-input" className="font-mono text-muted-foreground block mb-1">
              {text("Chave de API (", "API key (")}{provider.toUpperCase()}):
            </label>
            <div className="relative">
              <input
                id="matrix-api-key-input"
                type={showKey ? "text" : "password"}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={text("Ex.: gsk_...", "Example: gsk_…")}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 pr-10 font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/60"
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label={showKey ? text("Ocultar chave", "Hide key") : text("Mostrar chave", "Show key")}
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="mt-1 text-[10px] text-muted-foreground">
              {text("A chave introduzida é enviada à bridge protegida; a chave guardada nunca é devolvida a esta interface. ", "The entered key is passed to the protected desktop bridge. The saved key is never returned to this interface. ")}
            </p>
          </div>

          {feedback && (
            <div
              className={`rounded-lg p-2.5 text-xs font-mono flex items-center gap-2 ${
                feedback.type === "success"
                  ? "bg-cyber-green/10 text-cyber-green border border-cyber-green/30"
                  : "bg-destructive/10 text-destructive border border-destructive/30"
              }`}
            >
              {feedback.type === "success" ? <Check className="w-4 h-4 shrink-0" /> : <ShieldAlert className="w-4 h-4 shrink-0" />}
              <span>{feedback.message}</span>
            </div>
          )}

          {/* Botões de Ação */}
          <div className="flex items-center justify-between pt-2">
            {hasConfiguredKey ? (
              <button
                type="button"
                onClick={handleClear}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-1.5 font-mono text-xs text-destructive hover:bg-destructive/20 transition-colors disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {text("Remover chave ", "Remove key ")}
              </button>
            ) : <div />}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-border bg-secondary px-3 py-1.5 font-mono text-xs text-foreground hover:bg-secondary/80 transition-colors"
              >
                {text("Cancelar ", "Cancel ")}
              </button>
              <button
                type="submit"
                disabled={loading || !apiKey.trim() || !podeGuardar}
                className="inline-flex items-center gap-1.5 rounded-lg border border-primary/50 bg-primary px-3 py-1.5 font-mono text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
              >
                {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                {text("Guardar chave ", "Save key ")}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
