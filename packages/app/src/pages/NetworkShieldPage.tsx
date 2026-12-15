import { useCallback, useEffect, useRef, useState } from "react";
import { Network, Info } from "lucide-react";
import type { NetworkShieldState } from "@cybersafe/shared-types";
import MatrixContextExplanation from "@/components/MatrixContextExplanation";
import { cn } from "@/lib/utils";
import { NS_NOTIFY_KEY, SEVERITY_META, coverageText, eventKey, eventsToNotify, type NsNotifyFrom, eventAdvice, firewallSummary, networkShieldMatrixContext, proxySummary, userProxySummary, type Tone } from "@/lib/networkShieldPresentation";

const TONE_TEXT: Record<Tone, string> = {
  ok: "text-cyber-green", info: "text-cyber-cyan", warning: "text-cyber-yellow", danger: "text-cyber-red", muted: "text-muted-foreground",
};
const TONE_BORDER: Record<Tone, string> = {
  ok: "border-cyber-green/40", info: "border-cyber-cyan/40", warning: "border-cyber-yellow/40", danger: "border-cyber-red/50", muted: "border-border",
};

function Row({ label, value, tone }: { label: string; value: string; tone: Tone }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border/50 py-2 last:border-0">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className={cn("text-sm font-medium break-all", TONE_TEXT[tone])}>{value}</dd>
    </div>
  );
}

export default function NetworkShieldPage({ serviceConnected }: { serviceConnected: boolean | null }) {
  const [state, setState] = useState<NetworkShieldState | null>(null);
  const [notifyFrom, setNotifyFrom] = useState<NsNotifyFrom>(() => (globalThis.localStorage?.getItem(NS_NOTIFY_KEY) as NsNotifyFrom) || "warning");
  const seen = useRef<Set<string> | null>(null);

  // Notificações: só eventos novos depois da primeira leitura, a partir da gravidade escolhida.
  useEffect(() => {
    if (!state) return;
    if (seen.current === null) { seen.current = new Set(state.events.map(eventKey)); return; }
    for (const e of eventsToNotify(state.events, seen.current, notifyFrom)) {
      if ("Notification" in window && Notification.permission === "granted") new Notification(`Network Shield: ${SEVERITY_META[e.severity].label}`, { body: e.summary });
    }
  }, [state, notifyFrom]);

  const load = useCallback(async () => {
    try {
      const s = await window.electronAPI?.getNetworkShieldState?.();
      if (s) setState(s);
    } catch { /* o estado de cobertura já mostra a falta de dados */ }
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, [load]);

  const cov = coverageText(state, serviceConnected);
  const matrix = networkShieldMatrixContext(state, serviceConnected);
  const fw = state ? firewallSummary(state) : null;
  const px = state ? proxySummary(state) : null;
  const upx = state ? userProxySummary(state) : null;

  return (
    <div className="p-4 sm:p-8 space-y-6 animate-in fade-in duration-500">
      <header className="space-y-1">
        <h1 className="flex items-center gap-2 text-2xl font-bold"><Network className="h-6 w-6" aria-hidden />Network Shield</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Acompanha o estado da rede deste computador: firewall, DNS, proxy e que programas estão ligados.
          Só lê configurações. Não vê o conteúdo do que envia ou recebe e não muda nada sem lhe perguntar.
        </p>
      </header>

      <MatrixContextExplanation>
        <p className="font-medium text-foreground">{matrix.title}</p>
        <p>{matrix.detail}</p>
      </MatrixContextExplanation>

      <section aria-label="Cobertura" className={cn("rounded-xl border bg-sidebar/30 p-4", TONE_BORDER[cov.tone])}>
        <p className={cn("font-semibold", TONE_TEXT[cov.tone])}>{cov.title}</p>
        <p className="text-sm text-muted-foreground">{cov.detail}</p>
        {state?.lastCollectedAt ? (
          <p className="mt-1 font-mono text-xs text-muted-foreground">Última leitura: {new Date(state.lastCollectedAt).toLocaleString()}</p>
        ) : null}
      </section>

      {state && fw && px && (
        <section aria-label="Estado da rede" className="rounded-xl border border-border bg-sidebar/30 p-4">
          <h2 className="mb-2 font-semibold">Estado atual</h2>
          <dl>
            <Row label="Firewall" value={fw.text} tone={fw.tone} />
            <Row label="Servidores DNS" value={state.dns.state === "ok" ? (state.dns.servers.join(", ") || "Nenhum configurado") : "Indisponível"} tone={state.dns.state === "ok" ? "info" : "muted"} />
            <Row label={upx ? "Proxy do sistema" : "Proxy"} value={px.text} tone={px.tone} />
            {upx && <Row label="Proxy da sua conta" value={upx.text} tone={upx.tone} />}
            <Row
              label="Ligações ativas"
              value={state.connections.state === "ok" ? `${state.connections.count}${state.connections.perProcess ? " (com o programa de cada uma)" : " (sem saber o programa)"}` : "Indisponível"}
              tone={state.connections.state === "ok" ? "info" : "muted"}
            />
          </dl>
        </section>
      )}

      <section aria-label="Alterações e alertas" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Alterações e alertas</h2>
          <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-sm">
            Notificar
            <select value={notifyFrom} onChange={(e) => { const v = e.target.value as NsNotifyFrom; setNotifyFrom(v); localStorage.setItem(NS_NOTIFY_KEY, v); }}
              className="min-w-0 max-w-full rounded border border-border bg-secondary px-2 py-1 text-sm">
              <option value="warning">só alertas de atenção</option>
              <option value="watch">também o que está a acompanhar</option>
              <option value="off">nunca</option>
            </select>
          </label>
        </div>
        {!state || state.events.length === 0 ? (
          <div className="rounded-xl border border-border bg-sidebar/30 p-6 text-center text-sm text-muted-foreground">
            <p className="font-medium text-foreground">Nada a registar.</p>
            <p>{state?.coverage.state === "complete" ? "Não houve alterações de firewall, DNS ou proxy desde que o serviço começou a observar." : "Só se registam alterações nas fontes que é possível ler."}</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {state.events.map((e, i) => {
              const m = SEVERITY_META[e.severity];
              return (
                <li key={`${e.at}-${i}`} className={cn("rounded-xl border bg-sidebar/30 p-4 space-y-2", TONE_BORDER[m.tone])}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn("rounded border px-1.5 py-0.5 font-mono text-[11px]", TONE_BORDER[m.tone], TONE_TEXT[m.tone])}>{m.label}</span>
                    <span className="ml-auto font-mono text-xs text-muted-foreground">{new Date(e.at).toLocaleString()}</span>
                  </div>
                  <p className="text-sm">{e.summary}</p>
                  <p className="text-sm text-muted-foreground">{eventAdvice(e)}</p>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-label="Limites" className="rounded-xl border border-border bg-sidebar/30 p-4 text-sm text-muted-foreground">
        <h2 className="mb-1 flex items-center gap-1.5 font-semibold text-foreground"><Info className="h-4 w-4" aria-hidden />Limites</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Lê a cada minuto (Equilibrado), 3 minutos (Económico) ou 5 minutos (Ultra Lite). Uma alteração que dure menos do que isso pode não ser vista.</li>
          <li>No Windows, o serviço lê o proxy do sistema (WinHTTP). A aplicação verifica alterações ao proxy da sua conta enquanto consulta o estado.</li>
          <li>No Linux, o firewall é visto pelos gestores ativos no systemd (firewalld, ufw, nftables, iptables). Regras carregadas à mão, sem serviço, não são vistas.</li>
          <li>As notificações só aparecem com a app aberta.</li>
          <li>Uma ligação só é associada a um programa sinalizado quando o número do processo, o nome do executável e a hora coincidem.</li>
        </ul>
      </section>
    </div>
  );
}
