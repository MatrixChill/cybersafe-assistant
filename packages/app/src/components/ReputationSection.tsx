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

function ReputationReport({ result }: { result: ReputationLookup }) {
  if (result.state !== "known") return <p role="status">{messages[result.state]}</p>;
  const date = result.analysisDate ? new Date(result.analysisDate) : null;
  const stale = date && Date.now() - date.getTime() > 7 * 24 * 60 * 60 * 1000;
  return (
    <div role="status" className="space-y-1">
      <p>{result.indicators > 0
        ? `${result.indicators} de ${result.evaluated} resultados do VirusTotal indicaram risco.`
        : "O VirusTotal não apresentou indicadores conhecidos neste relatório."}</p>
      <p>{date ? `Análise externa de ${date.toLocaleDateString("pt-PT")}.` : "Data da análise externa indisponível."}
        {stale ? " O relatório tem mais de sete dias." : ""} {result.cached ? " Consulta em cache." : ""}</p>
      <p>O veredicto e as ações da análise local mantêm-se.</p>
    </div>
  );
}

export function ReputationLookupPanel({ fileHash }: { fileHash?: string }) {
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
    <div className="space-y-2 text-sm text-muted-foreground">
      <p>A consulta partilha apenas o SHA-256 deste ficheiro com o VirusTotal.</p>
      {fileHash === undefined && (
        <label className="block space-y-1">SHA-256
          <input className={field} value={hash} onChange={(event) => setHash(event.target.value)} maxLength={64} spellCheck={false} autoComplete="off" disabled={busy} />
        </label>
      )}
      <button type="button" className={button} disabled={busy || !/^[0-9a-f]{64}$/i.test(hash.trim())} onClick={() => void lookup()}>
        {busy ? "A consultar…" : "Consultar SHA-256 no VirusTotal"}
      </button>
      {result && <ReputationReport result={result} />}
      {result?.state === "known" && <button type="button" className={button} onClick={() => { void api.open("report", submitted).catch(() => setLinkFailed(true)); }}>Abrir relatório no VirusTotal</button>}
      {linkFailed && <p role="status">Não foi possível abrir o relatório.</p>}
    </div>
  );
}

export function ReputationSection() {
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
    }).catch(() => { if (active) setNotice("Integração indisponível nesta sessão."); });
    return () => { active = false; };
  }, [api]);
  if (!api) return null;

  async function perform(task: () => Promise<string>) {
    if (!api || pending) return;
    setPending(true);
    setNotice("");
    try { setNotice(await task()); setStatus(await api.status()); }
    catch { setNotice("Não foi possível concluir o pedido."); }
    finally { setPending(false); }
  }

  return (
    <section id="settings-integrations" aria-labelledby="external-integrations-title" className="space-y-4 scroll-mt-32">
      <h2 id="external-integrations-title" className="font-mono text-lg font-semibold">Integrações externas</h2>
      <div className="surface-elevated cyber-border rounded-xl p-6 space-y-4">
        <h3 className="font-semibold">Reputação de ficheiros no VirusTotal</h3>
        <p className="text-sm text-muted-foreground">Usa a tua própria chave. Cada consulta é iniciada por ti e partilha um SHA-256. A API pública destina-se a uso elegível segundo as condições do fornecedor e tem limites de 4 pedidos por minuto e 500 por dia. O CyberSafe aplica limites locais e a quota da conta é controlada pelo fornecedor.</p>
        <p className="text-sm" role="status">{status?.enabled ? "Integração ativa" : status?.configured ? "Integração desativada" : status ? "Sem chave acessível" : "A verificar a configuração…"}</p>
        {status?.secureStorage === false && <p className="text-sm text-muted-foreground">O armazenamento seguro está indisponível. Em Linux, verifica se a carteira de segredos está disponível e desbloqueada nesta sessão.</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} onClick={() => void api.open("key").catch(() => setNotice("Não foi possível abrir a página da chave."))}>Obter chave</button>
          <button type="button" className={button} onClick={() => void api.open("terms").catch(() => setNotice("Não foi possível abrir as condições."))}>Condições da API</button>
        </div>
        <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault();
          const key = keyInput.current?.value.trim() ?? "";
          if (keyInput.current) keyInput.current.value = "";
          void perform(async () => await api.save(key, limit, confirm) ? "Chave guardada no armazenamento seguro. Integração ativa." : "Não foi possível guardar a chave com segurança.");
        }}>
          <label className="block space-y-1 text-sm">Chave pessoal do VirusTotal
            <input ref={keyInput} type="password" className={field} minLength={16} maxLength={256} required autoComplete="off" disabled={pending || !status?.secureStorage} />
          </label>
          <label className="block space-y-1 text-sm">Limite local de pedidos por minuto
            <select className={field} value={limit} onChange={(event) => setLimit(Number(event.target.value))} disabled={pending}>
              {[1, 2, 3, 4].map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={confirm} onChange={(event) => setConfirm(event.target.checked)} />
            Aceito as condições da API e autorizo as consultas que eu pedir.
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={button} disabled={pending || !confirm || !status?.secureStorage}>Guardar e ativar</button>
            <button type="button" className={button} disabled={pending || !status?.configured || (!status.enabled && !confirm)}
              onClick={() => void perform(async () => await api.enable(!status?.enabled, confirm) ? "Preferência atualizada." : "Não foi possível alterar a preferência.")}>
              {status?.enabled ? "Desativar" : "Ativar chave guardada"}
            </button>
            <button type="button" className={button} disabled={pending} onClick={() => void perform(async () => await api.clear() ? "Chave removida." : "Não foi possível remover a chave.")}>Remover chave</button>
            <button type="button" className={button} disabled={pending || !status?.enabled} onClick={() => void perform(async () => {
              const result = await api.verify(true);
              return result.state === "known" ? "A chave permitiu consultar um relatório público de teste." : messages[result.state];
            })}>Testar ligação</button>
          </div>
        </form>
        {notice && <p role="status" className="text-sm">{notice}</p>}
        {status?.enabled && <ReputationLookupPanel />}
      </div>
    </section>
  );
}
