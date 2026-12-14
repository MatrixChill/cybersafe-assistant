import { useAppLanguage } from "../contexts/AppLanguageContext";
import { useEffect, useRef, useState } from "react";
import type { ReputationLookup, ReputationStatus } from "@cybersafe/shared-types";

const button = "rounded-lg border border-border px-3 py-2 text-sm text-foreground hover:border-primary focus-visible:outline focus-visible:outline-primary disabled:opacity-50";
const field = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground";
const messages = {
  disabled: "Integração desativada. Podes ativá-la nas Configurações.",
  "invalid-request": "Confirma a consulta e utiliza um SHA-256 válido.",
  unauthorized: "O VirusTotal recusou a chave ou as permissões desta conta.",
  "rate-limited": "Limite de consultas atingido. Tenta novamente mais tarde.",
  timeout: "O VirusTotal excedeu o tempo de resposta.",
  unavailable: "Não foi possível contactar o VirusTotal.",
  "invalid-response": "A resposta do VirusTotal não pôde ser validada.",
  unknown: "O VirusTotal não conhece este ficheiro. Isso não significa que seja seguro: vale a análise local.",
} as const;
const messagesEn: Record<keyof typeof messages, string> = {
  disabled: "Integration is disabled. You can enable it in Settings.",
  "invalid-request": "Confirm the lookup and use a valid SHA-256 hash.",
  unauthorized: "VirusTotal rejected the key or the account permissions.",
  "rate-limited": "The lookup limit was reached. Try again later.",
  timeout: "The VirusTotal request timed out.",
  unavailable: "Could not reach VirusTotal.",
  "invalid-response": "The VirusTotal response could not be verified.",
  unknown: "VirusTotal has no record for this file. This does not establish that it is safe. Use the local scan result.",
};

function ReputationReport({ result }: { result: ReputationLookup }) {
  const { language, text } = useAppLanguage();
  if (result.state !== "known") return <p lang={language} role="status">{(language === "en" ? messagesEn : messages)[result.state]}</p>;
  const date = result.analysisDate ? new Date(result.analysisDate) : null;
  const stale = date && Date.now() - date.getTime() > 7 * 24 * 60 * 60 * 1000;
  return (
    <div lang={language} role="status" className="space-y-1">
      <p>{result.indicators > 0
        ? text(`${result.indicators} de ${result.evaluated} resultados do VirusTotal indicaram risco.`, `${result.indicators} of ${result.evaluated} VirusTotal results indicated risk.`)
        : text("O VirusTotal não apresentou indicadores conhecidos neste relatório.", "VirusTotal reported no known indicators in this report.")}</p>
      <p>{date ? text(`Análise externa de ${date.toLocaleDateString(language)}.`, `External analysis dated ${date.toLocaleDateString(language)}.`) : text("Data da análise externa indisponível.", "External scan date unavailable.")}
        {stale ? text(" O relatório tem mais de sete dias.", " The report is more than seven days old.") : ""} {result.cached ? text(" Consulta em cache.", " Cached result.") : ""}</p>
      <p>{text("O veredicto e as ações da análise local mantêm-se.", "The local scan verdict and actions still apply.")}</p>
    </div>
  );
}

export function ReputationLookupPanel({ fileHash }: { fileHash?: string }) {
  const { language, text } = useAppLanguage();
  const api = globalThis.window?.electronAPI?.reputation;
  const [hash, setHash] = useState(fileHash ?? "");
  const [submitted, setSubmitted] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ReputationLookup>();
  const [linkFailed, setLinkFailed] = useState(false);
  if (!api) return null;

  async function lookup() {
    if (!api || busy) return;
    const target = hash.trim();
    setBusy(true);
    setResult(undefined);
    setLinkFailed(false);
    setSubmitted(target);
    try { setResult(await api.lookup(target, true)); }
    catch { setResult({ state: "unavailable" }); }
    finally { setBusy(false); }
  }

  return (
    <div lang={language} className="space-y-2 text-sm text-muted-foreground">
      <p>{text("A consulta partilha apenas o SHA-256 deste ficheiro com o VirusTotal.", "This lookup shares only the file's SHA-256 hash with VirusTotal.")}</p>
      {fileHash === undefined && (
        <label className="block space-y-1">SHA-256
          <input className={field} value={hash} onChange={(event) => setHash(event.target.value)} maxLength={64} spellCheck={false} autoComplete="off" disabled={busy} />
        </label>
      )}
      <button type="button" className={button} disabled={busy || !/^[0-9a-f]{64}$/i.test(hash.trim())} onClick={() => void lookup()}>
        {busy ? text("A consultar…", "Looking up…") : text("Consultar SHA-256 no VirusTotal", "Look up SHA-256 on VirusTotal")}
      </button>
      {result && <ReputationReport result={result} />}
      {result?.state === "known" && <button type="button" className={button} onClick={() => { void api.open("report", submitted).catch(() => setLinkFailed(true)); }}>{text("Abrir relatório no VirusTotal", "Open report on VirusTotal")}</button>}
      {linkFailed && <p role="status">{text("Não foi possível abrir o relatório.", "Could not open the report.")}</p>}
    </div>
  );
}

export function ReputationSection() {
  const { language, text } = useAppLanguage();
  const api = globalThis.window?.electronAPI?.reputation;
  const keyInput = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<ReputationStatus>();
  const [confirm, setConfirm] = useState(false);
  const [limit, setLimit] = useState(4);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    let active = true;
    void api?.status().then(value => {
      if (active) { setStatus(value); setLimit(value.perMinute); }
    }).catch(() => { if (active) setNotice(text("Integração indisponível nesta sessão.", "Integration unavailable in this session.")); });
    return () => { active = false; };
  }, [api]);
  if (!api) return null;

  async function perform(task: () => Promise<string>) {
    if (!api || pending) return;
    setPending(true);
    setNotice("");
    try { setNotice(await task()); setStatus(await api.status()); }
    catch { setNotice(text("Não foi possível concluir o pedido.", "Could not complete the request.")); }
    finally { setPending(false); }
  }

  return (
    <section lang={language} id="settings-integrations" aria-labelledby="external-integrations-title" className="space-y-4 scroll-mt-32">
      <h2 id="external-integrations-title" className="font-mono text-lg font-semibold">{text("Integrações externas", "External integrations")}</h2>
      <div className="surface-elevated cyber-border rounded-xl p-6 space-y-4">
        <h3 className="font-semibold">{text("Reputação de ficheiros no VirusTotal", "VirusTotal file reputation")}</h3>
        <p className="text-sm text-muted-foreground">{text("Usa a tua própria chave. Cada consulta é iniciada por ti e partilha um SHA-256. A API pública destina-se a uso elegível segundo as condições do fornecedor e tem limites de 4 pedidos por minuto e 500 por dia. O CyberSafe aplica limites locais e a quota da conta é controlada pelo fornecedor.", "Use your own API key. Each lookup is initiated by you and shares a SHA-256 hash. The public API is subject to VirusTotal's terms and limits of 4 requests per minute and 500 per day. CyberSafe applies local limits and VirusTotal controls the account quota.")}</p>
        <p className="text-sm" role="status">{status?.enabled ? text("Integração ativa", "Integration enabled") : status?.configured ? text("Integração desativada", "Integration disabled") : status ? text("Sem chave acessível", "No accessible key") : text("A verificar a configuração…", "Checking configuration…")}</p>
        {status?.secureStorage === false && <p className="text-sm text-muted-foreground">{text("O armazenamento seguro está indisponível. Em Linux, verifica se a carteira de segredos está disponível e desbloqueada nesta sessão.", "Secure storage is unavailable. On Linux, check that the secret store is available and unlocked in this session.")}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} onClick={() => void api.open("key").catch(() => setNotice(text("Não foi possível abrir a página da chave.", "Could not open the API key page.")))}>{text("Obter chave", "Get an API key")}</button>
          <button type="button" className={button} onClick={() => void api.open("terms").catch(() => setNotice(text("Não foi possível abrir as condições.", "Could not open the terms.")))}>{text("Condições da API", "API terms")}</button>
        </div>
        <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault();
          const key = keyInput.current?.value.trim() ?? "";
          if (keyInput.current) keyInput.current.value = "";
          void perform(async () => await api.save(key, limit, confirm) ? text("Chave guardada no armazenamento seguro. Integração ativa.", "The key was saved in secure storage. Integration is enabled.") : text("Não foi possível guardar a chave com segurança.", "Could not save the key securely."));
        }}>
          <label className="block space-y-1 text-sm">{text("Chave pessoal do VirusTotal ", "Personal VirusTotal key ")}
            <input ref={keyInput} type="password" className={field} minLength={16} maxLength={256} required autoComplete="off" disabled={pending || !status?.secureStorage} />
          </label>
          <label className="block space-y-1 text-sm">{text("Limite local de pedidos por minuto ", "Local request limit per minute ")}
            <select className={field} value={limit} onChange={(event) => setLimit(Number(event.target.value))} disabled={pending}>
              {[1, 2, 3, 4].map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={confirm} onChange={(event) => setConfirm(event.target.checked)} />
            {text("Aceito as condições da API e autorizo as consultas que eu pedir. ", "I accept the API terms and consent to the lookups I request. ")}
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={button} disabled={pending || !confirm || !status?.secureStorage}>{text("Guardar e ativar", "Save and enable")}</button>
            <button type="button" className={button} disabled={pending || !status?.configured || (!status.enabled && !confirm)}
              onClick={() => void perform(async () => await api.enable(!status?.enabled, confirm) ? text("Preferência atualizada.", "Preference updated.") : text("Não foi possível alterar a preferência.", "Could not update the preference."))}>
              {status?.enabled ? text("Desativar", "Disable") : text("Ativar chave guardada", "Enable saved key")}
            </button>
            <button type="button" className={button} disabled={pending} onClick={() => void perform(async () => await api.clear() ? text("Chave removida.", "Key removed.") : text("Não foi possível remover a chave.", "Could not remove the key."))}>{text("Remover chave", "Remove key")}</button>
            <button type="button" className={button} disabled={pending || !status?.enabled} onClick={() => void perform(async () => {
              const result = await api.verify(true);
              return result.state === "known" ? text("A chave permitiu consultar um relatório público de teste.", "The key successfully retrieved a public test report.") : (language === "en" ? messagesEn : messages)[result.state];
            })}>{text("Testar ligação", "Test connection")}</button>
          </div>
        </form>
        {notice && <p role="status" className="text-sm">{notice}</p>}
        {status?.enabled && <ReputationLookupPanel />}
      </div>
    </section>
  );
}
