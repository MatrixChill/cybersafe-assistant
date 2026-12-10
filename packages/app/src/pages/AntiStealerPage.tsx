import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { KeyRound, Download, Info, ShieldAlert, Eye, Radar, CircleSlash, AlertTriangle, CheckCircle2 } from "lucide-react";
import type { AntiStealerFindingView, AntiStealerState } from "@cybersafe/shared-types";
import MatrixContextExplanation from "@/components/MatrixContextExplanation";
import { cn } from "@/lib/utils";
import {
  LEVEL_META, MONITOR_META, antiStealerMatrixContext, categoryLabel, coverageSummary, findingLevel, recommendations,
  type DisplayLevel, type Tone,
} from "@/lib/antiStealerPresentation";

const TONE_TEXT: Record<Tone, string> = {
  ok: "text-cyber-green", info: "text-cyber-cyan", warning: "text-cyber-yellow", danger: "text-cyber-red", muted: "text-muted-foreground",
};
const TONE_BORDER: Record<Tone, string> = {
  ok: "border-cyber-green/40", info: "border-cyber-cyan/40", warning: "border-cyber-yellow/40", danger: "border-cyber-red/50", muted: "border-border",
};
const LEVEL_ICON: Record<DisplayLevel, typeof Eye> = {
  observed: Eye, inferred: Radar, suspicious: ShieldAlert, confirmed: AlertTriangle, partial: Info, unavailable: CircleSlash,
};
const FILTERS: { id: "all" | DisplayLevel; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "observed", label: "Observados" },
  { id: "inferred", label: "Inferidos" },
  { id: "suspicious", label: "Suspeitas" },
  { id: "confirmed", label: "Confirmados" },
];
const NOTIFY_KEY = "cybersafe.antiStealer.notifyFrom";
type NotifyFrom = "off" | "suspicious" | "inferred";

function LevelBadge({ level }: { level: DisplayLevel }) {
  const m = LEVEL_META[level];
  const Icon = LEVEL_ICON[level];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-mono", TONE_BORDER[m.tone], TONE_TEXT[m.tone])}>
      <Icon className="h-3 w-3" aria-hidden />
      {m.label}
    </span>
  );
}

function FindingCard({ f, advanced }: { f: AntiStealerFindingView; advanced: boolean }) {
  const level = findingLevel(f);
  const name = f.processPath.split(/[\\/]/).pop() || f.processPath;
  return (
    <li className={cn("rounded-xl border bg-sidebar/30 p-4 space-y-3", TONE_BORDER[LEVEL_META[level].tone])}>
      <div className="flex flex-wrap items-center gap-2">
        <LevelBadge level={level} />
        {f.coverage === "partial" && <LevelBadge level="partial" />}
        <span className="font-mono text-sm font-semibold break-all">{name}</span>
        <span className="ml-auto font-mono text-xs text-muted-foreground">{new Date(f.at).toLocaleString()}</span>
      </div>
      <p className="text-sm text-muted-foreground">{LEVEL_META[level].explain}</p>
      <div className="flex flex-wrap gap-1.5">
        {f.categories.map((c) => (
          <span key={c} className="rounded bg-secondary/60 px-2 py-0.5 text-xs">{categoryLabel(c)}</span>
        ))}
      </div>
      <details>
        <summary className="cursor-pointer text-sm text-foreground">Porquê e o que fazer</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          {f.reasons.map((r, i) => <li key={i}>{r}</li>)}
        </ul>
        <p className="mt-3 text-sm font-semibold">Recomendações</p>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          {recommendations(f).map((r, i) => <li key={i}>{r}</li>)}
        </ul>
      </details>
      {advanced && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 font-mono text-xs text-muted-foreground">
          <dt>Caminho</dt><dd className="break-all">{f.processPath}</dd>
          <dt>Pontuação</dt><dd>{f.score}/100</dd>
          <dt>Estado interno</dt><dd>{f.stage} · {f.verdict}</dd>
        </dl>
      )}
    </li>
  );
}

export default function AntiStealerPage({ serviceConnected }: { serviceConnected: boolean | null }) {
  const [state, setState] = useState<AntiStealerState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | DisplayLevel>("all");
  const [advanced, setAdvanced] = useState(false);
  const [notifyFrom, setNotifyFrom] = useState<NotifyFrom>(() => (globalThis.localStorage?.getItem(NOTIFY_KEY) as NotifyFrom) || "suspicious");
  const seen = useRef<Set<string> | null>(null);

  const load = useCallback(async () => {
    const api = window.electronAPI;
    if (!api?.getAntiStealerState) { setError("Esta versão da aplicação não tem ligação ao Anti-Stealer."); return; }
    try {
      setState(await api.getAntiStealerState());
      setError(null);
    } catch {
      setError("Não foi possível ler o estado do Anti-Stealer no serviço.");
    }
  }, []);

  useEffect(() => {
    if (!serviceConnected) return;
    const first = setTimeout(() => void load(), 0);
    const t = setInterval(() => { if (!document.hidden) void load(); }, 5000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [serviceConnected, load]);

  // Notificações: só para achados novos e só a partir do nível escolhido.
  useEffect(() => {
    if (!state) return;
    const keys = state.findings.map((f) => `${f.at}|${f.processPath}|${f.verdict}`);
    if (seen.current === null) { seen.current = new Set(keys); return; }
    for (const f of state.findings) {
      const k = `${f.at}|${f.processPath}|${f.verdict}`;
      if (seen.current.has(k)) continue;
      seen.current.add(k);
      const level = findingLevel(f);
      const wanted = notifyFrom === "inferred" ? level !== "observed" : notifyFrom === "suspicious" ? level === "suspicious" || level === "confirmed" : false;
      if (wanted && "Notification" in window && Notification.permission === "granted") {
        new Notification(`Anti-Stealer: ${LEVEL_META[level].label}`, { body: `${f.processPath.split(/[\\/]/).pop()} — ${f.categories.map(categoryLabel).join(", ")}` });
      }
    }
  }, [state, notifyFrom]);

  const findings = useMemo(() => (state?.findings ?? []).filter((f) => filter === "all" || findingLevel(f) === filter), [state, filter]);
  const liveState = serviceConnected && !error ? state : null;
  const cov = coverageSummary(liveState);
  const monitor = liveState ? MONITOR_META[liveState.monitor.state] : null;
  const matrix = antiStealerMatrixContext(liveState, serviceConnected);

  const exportReport = async () => {
    const api = window.electronAPI;
    if (!api?.exportAntiStealer) return;
    const report = await api.exportAntiStealer();
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `anti-stealer-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-4 sm:p-8 space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold font-mono tracking-tight">
            <KeyRound className="h-6 w-6 text-primary" aria-hidden />
            Anti-Stealer
          </h1>
          <p className="mt-1 max-w-[70ch] text-sm text-muted-foreground">
            Observa que programas abrem palavras-passe, cookies, carteiras e chaves guardadas neste computador. Só regista quem abriu o quê e quando: nunca lê o conteúdo.
          </p>
        </div>
        <div className={cn("flex items-center gap-2 rounded-lg border bg-secondary px-4 py-2", monitor ? TONE_BORDER[monitor.tone] : "border-border")}>
          {cov.level === "ok" ? <CheckCircle2 className="h-4 w-4 text-cyber-green" aria-hidden /> : <Info className="h-4 w-4 text-cyber-yellow" aria-hidden />}
          <span className="font-mono text-sm">Monitor:</span>
          <span className={cn("font-mono text-sm font-bold", monitor ? TONE_TEXT[monitor.tone] : "text-muted-foreground")}>
            {serviceConnected === false ? "Serviço desligado" : monitor?.label ?? "A consultar"}
          </span>
        </div>
      </div>

      {error && <p role="alert" className="rounded-xl border border-cyber-red/40 bg-cyber-red/10 px-4 py-3 text-sm">{error}</p>}

      <MatrixContextExplanation>
        <p className="font-medium text-foreground">{matrix.title}</p>
        <p>{matrix.detail}</p>
      </MatrixContextExplanation>

      <section aria-label="Cobertura" className={cn("rounded-xl border px-4 py-3 text-sm", cov.level === "ok" ? "border-cyber-green/30" : "border-cyber-yellow/40 bg-cyber-yellow/5")}>
        <p className="font-semibold">{cov.level === "ok" ? "Cobertura completa" : LEVEL_META[cov.level].label}</p>
        <p className="text-muted-foreground">{cov.text}</p>
        {state && (
          <p className="mt-1 font-mono text-xs text-muted-foreground">
            {state.eventsObserved} acessos observados · {state.monitor.lostEvents} perdidos · {state.monitor.queueDropped} descartados por fila cheia · {state.monitor.restarts} reinícios · {state.monitor.unidentified ?? 0} sem processo identificado
          </p>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Filtrar achados" className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}
              className={cn("rounded border px-2.5 py-1 font-mono text-xs transition-colors",
                filter === f.id ? "border-primary bg-primary font-semibold text-primary-foreground" : "border-transparent bg-secondary/40 text-muted-foreground hover:bg-secondary hover:text-foreground")}>
              {f.label}
            </button>
          ))}
        </div>
        <label className="ml-auto flex items-center gap-2 text-sm">
          <input type="checkbox" checked={advanced} onChange={(e) => setAdvanced(e.target.checked)} />
          Modo avançado
        </label>
        <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-sm">
          Notificar
          <select value={notifyFrom} onChange={(e) => { const v = e.target.value as NotifyFrom; setNotifyFrom(v); localStorage.setItem(NOTIFY_KEY, v); }}
            className="min-w-0 max-w-full rounded border border-border bg-secondary px-2 py-1 text-sm">
            <option value="suspicious">só suspeitas e confirmações</option>
            <option value="inferred">também comportamentos inferidos</option>
            <option value="off">nunca</option>
          </select>
        </label>
        <button onClick={() => void exportReport()} disabled={!state}
          className="inline-flex items-center gap-1.5 rounded border border-border bg-secondary px-3 py-1 text-sm hover:bg-secondary/70 disabled:opacity-50">
          <Download className="h-4 w-4" aria-hidden /> Exportar relatório anonimizado
        </button>
      </div>

      {findings.length === 0 ? (
        <div className="rounded-xl border border-border px-6 py-10 text-center">
          <p className="font-medium">{state?.findings.length ? "Nada neste filtro." : "Ainda não há achados."}</p>
          <p className="mx-auto mt-1 max-w-[60ch] text-sm text-muted-foreground">
            {cov.level === "ok" && "Quando um programa que não costuma usar estes ficheiros os abrir, aparece aqui com a explicação."}
            {cov.level === "partial" && "O monitor continua a observar acessos. Alguns podem ter ficado por registar."}
            {cov.level === "unavailable" && "Sem observação atual, a ausência de achados não significa que nada aconteceu."}
          </p>
        </div>
      ) : (
        <ul className="space-y-3">{findings.map((f, i) => <FindingCard key={`${f.at}-${i}`} f={f} advanced={advanced} />)}</ul>
      )}

      <section className="rounded-xl border border-border px-4 py-3 text-sm text-muted-foreground">
        <p className="font-semibold text-foreground">Limites</p>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          <li>Observa depois de o sistema autorizar a abertura: não bloqueia o acesso.</li>
          <li>Uma assinatura digital válida não torna um comportamento seguro, e nenhum programa tem exceção total.</li>
          <li>Precisa de privilégios de sistema. Sem eles, o estado fica "Indisponível" em vez de fingir que está a proteger.</li>
        </ul>
      </section>
    </div>
  );
}
