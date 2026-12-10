import { useCallback, useEffect, useMemo, useState } from "react";
import { Copy, Download, Orbit, RefreshCw, Search } from "lucide-react";
import {
  exportIncidents, filterIncidents, recommendations,
  type EngineHealth, type InvIncident, type InvSeverity, type InvSource, type InvStatus,
} from "@cybersafe/shared-types";
import { cn } from "@/lib/utils";
import { getAuthToken } from "@/lib/authSession";
import {
  KIND_LABEL, SEVERITY_LABEL, SOURCE_LABEL, STATUS_LABEL, coverageItems, fetchStatuses, incidentsFrom, localIncidentExplanation, saveStatus, simpleExplanation,
  type CoverageState, type InvestigationInputs,
} from "@/lib/investigationPresentation";

const MODE_KEY = "cybersafe.investigation.mode";
const SEV_TONE: Record<InvSeverity, string> = {
  info: "text-muted-foreground", low: "text-cyber-cyan", medium: "text-cyber-yellow", high: "text-cyber-red", critical: "text-cyber-red",
};
const SEV_DOT: Record<InvSeverity, string> = {
  info: "bg-muted-foreground/60", low: "bg-cyber-cyan", medium: "bg-cyber-yellow", high: "bg-cyber-red", critical: "bg-cyber-red",
};
const COV_TONE: Record<CoverageState, string> = {
  active: "text-cyber-green", limited: "text-cyber-yellow", off: "text-cyber-red", unknown: "text-muted-foreground",
};
const COV_LABEL: Record<CoverageState, string> = { active: "Ativo", limited: "Limitado", off: "Inativo", unknown: "Desconhecido" };
const ALL_SOURCES: InvSource[] = ["realtime", "scan", "quarantine", "anti-stealer", "network-shield"];

const fmt = (t: number) => (t ? new Date(t).toLocaleString("pt-PT", { dateStyle: "short", timeStyle: "short" }) : "—");

export default function InvestigationPage({ serviceConnected, engine }: { serviceConnected: boolean | null; engine?: EngineHealth | null }) {
  const [mode, setMode] = useState<"simple" | "advanced">(() => (globalThis.localStorage?.getItem(MODE_KEY) === "advanced" ? "advanced" : "simple"));
  const [inputs, setInputs] = useState<InvestigationInputs>({});
  const [loading, setLoading] = useState(true);
  const [statuses, setStatuses] = useState<Map<string, { status: InvStatus; note: string }> | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sources, setSources] = useState<InvSource[]>([]);
  const [minSeverity, setMinSeverity] = useState<InvSeverity | "">("");
  const [statusFilter, setStatusFilter] = useState<InvStatus | "">("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [onlyInconclusive, setOnlyInconclusive] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => { globalThis.localStorage?.setItem(MODE_KEY, mode); }, [mode]);

  const load = useCallback(async () => {
    setLoading(true);
    const api = window.electronAPI;
    const safe = async <T,>(f?: () => Promise<T>) => { try { return f ? await f() : null; } catch { return null; } };
    const [threats, quarantine, scans, antiStealer, network, st] = await Promise.all([
      safe(api?.getThreatEvents), safe(api?.getQuarantineFiles), safe(() => api!.getScanHistory({ limit: 50 })),
      safe(api?.getAntiStealerState), safe(api?.getNetworkShieldState), fetchStatuses(getAuthToken()),
    ]);
    setInputs({ threats, quarantine, scans: scans?.entries ?? null, antiStealer, network });
    setStatuses(st);
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const incidents = useMemo(() => incidentsFrom(inputs), [inputs]);
  const statusOf = useCallback((k: string): InvStatus => statuses?.get(k)?.status ?? "new", [statuses]);
  const filtered = useMemo(() => filterIncidents(incidents, {
    text, sources, minSeverity: minSeverity || undefined, statuses: statusFilter ? [statusFilter] : undefined,
    from: from ? Date.parse(from) : undefined, to: to ? Date.parse(to) + 86_399_999 : undefined, onlyInconclusive,
  }, statusOf), [incidents, text, sources, minSeverity, statusFilter, from, to, onlyInconclusive, statusOf]);
  const open = useMemo(() => incidents.filter((i) => statusOf(i.key) === "new" || statusOf(i.key) === "investigating"), [incidents, statusOf]);
  const current = incidents.find((i) => i.key === selected) ?? null;
  const coverage = coverageItems(engine, inputs.antiStealer, inputs.network, serviceConnected);

  async function setStatus(i: InvIncident, s: InvStatus) {
    setSaveError(null);
    const ok = await saveStatus(getAuthToken(), i.key, s, statuses?.get(i.key)?.note ?? "");
    if (!ok) { setSaveError("Não foi possível guardar o estado. Confirme que tem sessão iniciada."); return; }
    setStatuses((m) => new Map(m ?? []).set(i.key, { status: s, note: m?.get(i.key)?.note ?? "" }));
  }

  function exportReport(list: InvIncident[]) {
    const rep = exportIncidents(list, statusOf);
    const blob = new Blob([JSON.stringify(rep, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `cybersafe-investigacao-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  return (
    <div className="p-4 sm:p-8 space-y-6 animate-in fade-in duration-500">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 text-2xl font-bold"><Orbit className="h-6 w-6 text-cyber-cyan" aria-hidden />Centro de Investigação</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Junta o que os motores e monitores registaram neste computador. O mesmo ficheiro ou processo visto por várias fontes aparece como um só incidente.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div role="radiogroup" aria-label="Modo de apresentação" className="inline-flex rounded-full border border-border p-0.5">
            {(["simple", "advanced"] as const).map((m) => (
              <button key={m} role="radio" aria-checked={mode === m} onClick={() => setMode(m)}
                className={cn("rounded-full px-3 py-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-cyan",
                  mode === m ? "bg-cyber-cyan/15 text-foreground" : "text-muted-foreground hover:text-foreground")}>
                {m === "simple" ? "Simples" : "Avançado"}
              </button>
            ))}
          </div>
          <button onClick={() => void load()} aria-label="Atualizar" className="rounded-full border border-border p-2 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-cyan">
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin motion-reduce:animate-none")} aria-hidden />
          </button>
        </div>
      </header>

      <section aria-label="Cobertura" className="surface-liquid p-4">
        <h2 className="mb-2 text-sm font-semibold">O que estava a vigiar</h2>
        <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
          {coverage.map((c) => (
            <li key={c.name} className="flex items-baseline justify-between gap-2 text-sm">
              <span className="text-muted-foreground">{c.name}</span>
              <span className={cn("font-medium", COV_TONE[c.state])} title={c.detail}>{COV_LABEL[c.state]}</span>
            </li>
          ))}
        </ul>
        {coverage.some((c) => c.state !== "active") && (
          <p className="mt-2 text-xs text-muted-foreground">Com fontes limitadas ou inativas, a ausência de incidentes não prova que não aconteceu nada.</p>
        )}
      </section>

      {saveError && <p role="alert" className="text-sm text-cyber-red">{saveError}</p>}
      {statuses === null && !loading && (
        <p className="text-xs text-muted-foreground">Os estados das investigações precisam de sessão iniciada; sem ela, tudo aparece como "Por rever".</p>
      )}

      {mode === "simple" ? (
        <SimpleView loading={loading} open={open} total={incidents.length} statusOf={statusOf} onStatus={setStatus} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <section aria-label="Cronologia" className="space-y-3">
            <div className="surface-liquid space-y-3 p-4">
              <label className="relative block">
                <span className="sr-only">Pesquisar</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Ficheiro, hash, processo, motor…"
                  className="w-full rounded-lg border border-border bg-background/60 py-2 pl-9 pr-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-cyan" />
              </label>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Origem">
                {ALL_SOURCES.map((s) => {
                  const on = sources.includes(s);
                  return (
                    <button key={s} aria-pressed={on} onClick={() => setSources((xs) => (on ? xs.filter((x) => x !== s) : [...xs, s]))}
                      className={cn("rounded-full border px-2.5 py-0.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-cyan",
                        on ? "border-cyber-purple/60 bg-cyber-purple/15 text-foreground" : "border-border text-muted-foreground")}>
                      {SOURCE_LABEL[s]}
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                <Select label="Gravidade mínima" value={minSeverity} onChange={(v) => setMinSeverity(v as InvSeverity | "")}
                  options={[["", "Todas"], ...(["low", "medium", "high", "critical"] as InvSeverity[]).map((s) => [s, SEVERITY_LABEL[s]] as [string, string])]} />
                <Select label="Estado" value={statusFilter} onChange={(v) => setStatusFilter(v as InvStatus | "")}
                  options={[["", "Todos"], ...(Object.keys(STATUS_LABEL) as InvStatus[]).map((s) => [s, STATUS_LABEL[s]] as [string, string])]} />
                <label className="space-y-0.5"><span className="text-muted-foreground">Desde</span>
                  <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-full rounded-md border border-border bg-background/60 px-2 py-1" /></label>
                <label className="space-y-0.5"><span className="text-muted-foreground">Até</span>
                  <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-full rounded-md border border-border bg-background/60 px-2 py-1" /></label>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <input type="checkbox" checked={onlyInconclusive} onChange={(e) => setOnlyInconclusive(e.target.checked)} /> Só inconclusivos
                </label>
                <button onClick={() => exportReport(filtered)} disabled={filtered.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs hover:border-cyber-cyan/60 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-cyan">
                  <Download className="h-3.5 w-3.5" aria-hidden />Exportar ({filtered.length}) sem caminhos
                </button>
              </div>
            </div>

            {filtered.length === 0 ? (
              <p className="px-1 text-sm text-muted-foreground">{loading ? "A ler os registos…" : incidents.length ? "Nenhum incidente corresponde aos filtros." : "Sem incidentes registados."}</p>
            ) : (
              <ol className="relative space-y-1 pl-5 before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-gradient-to-b before:from-cyber-cyan/60 before:to-cyber-purple/60">
                {filtered.map((i) => (
                  <li key={i.key}>
                    <button onClick={() => setSelected(i.key)} aria-current={selected === i.key}
                      className={cn("group relative w-full rounded-lg px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-cyan",
                        selected === i.key ? "bg-cyber-cyan/10" : "hover:bg-foreground/5")}>
                      <span aria-hidden className={cn("absolute -left-[17px] top-3.5 h-2.5 w-2.5 rounded-full ring-2 ring-background", SEV_DOT[i.severity],
                        selected === i.key && "outline outline-1 outline-offset-2 outline-cyber-purple")} />
                      <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <span className="truncate text-sm font-medium">{i.title}</span>
                        <time className="text-xs text-muted-foreground">{fmt(i.lastAt)}</time>
                      </span>
                      <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                        <span className={SEV_TONE[i.severity]}>{SEVERITY_LABEL[i.severity]}</span>
                        <span>{i.confirmed ? "Confirmado" : i.inconclusive ? "Inconclusivo" : "Por confirmar"}</span>
                        <span>{STATUS_LABEL[statusOf(i.key)]}</span>
                        <span>{i.sources.map((s) => SOURCE_LABEL[s]).join(" + ")}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section aria-label="Detalhe do incidente" className="surface-liquid min-h-[16rem] p-4 lg:sticky lg:top-4 lg:self-start">
            {current ? <AdvancedDetail i={current} status={statusOf(current.key)} onStatus={setStatus} onExport={() => exportReport([current])} />
              : <p className="text-sm text-muted-foreground">Escolha um incidente na cronologia para ver as evidências.</p>}
          </section>
        </div>
      )}

      <section className="text-xs text-muted-foreground space-y-1">
        <p>O Centro de Investigação só organiza o que os motores registaram: não cria deteções, não altera veredictos e não executa nada.</p>
        <p>Os estados que escolhe ficam guardados na sua conta, neste computador, durante 180 dias. A exportação remove caminhos e nomes de utilizador.</p>
      </section>
    </div>
  );
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <label className="space-y-0.5"><span className="text-muted-foreground">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-md border border-border bg-background/60 px-2 py-1">
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

function StatusButtons({ i, status, onStatus }: { i: InvIncident; status: InvStatus; onStatus: (i: InvIncident, s: InvStatus) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Estado da investigação">
      {(Object.keys(STATUS_LABEL) as InvStatus[]).map((s) => (
        <button key={s} aria-pressed={status === s} onClick={() => onStatus(i, s)}
          className={cn("rounded-full border px-2.5 py-0.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-cyan",
            status === s ? "border-cyber-cyan/60 bg-cyber-cyan/15 text-foreground" : "border-border text-muted-foreground hover:text-foreground")}>
          {STATUS_LABEL[s]}
        </button>
      ))}
    </div>
  );
}

export function MatrixIncidentExplanation({ incident }: { incident: InvIncident }) {
  const explanation = localIncidentExplanation(incident);
  return (
    <details className="rounded-lg border border-border p-3 text-sm">
      <summary className="cursor-pointer rounded-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-cyan">
        Explicar com o MATRIX
      </summary>
      <div className="mt-2 space-y-1 text-muted-foreground">
        <p className="font-medium text-foreground">{explanation.verdict}</p>
        <p>{explanation.sources} {explanation.evidence}</p>
          {explanation.moduleFindings.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-5">
              {explanation.moduleFindings.map((finding) => <li key={finding}>{finding}</li>)}
            </ul>
          )}
        <p>{explanation.coverage}</p>
        <p>{explanation.nextStep}</p>
        <p className="text-xs">Explicação local</p>
      </div>
    </details>
  );
}

function SimpleView({ loading, open, total, statusOf, onStatus }: {
  loading: boolean; open: InvIncident[]; total: number; statusOf: (k: string) => InvStatus; onStatus: (i: InvIncident, s: InvStatus) => void;
}) {
  if (loading) return <p className="text-sm text-muted-foreground">A ler os registos…</p>;
  if (open.length === 0) {
    return (
      <section className="surface-liquid p-6">
        <h2 className="text-lg font-semibold">Nada por rever</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {total ? `Há ${total} incidente(s) no histórico, todos fechados.` : "Os motores não registaram nada que precise da sua atenção."} Veja a cobertura acima para saber o que estava a ser vigiado.
        </p>
      </section>
    );
  }
  return (
    <ul className="space-y-4">
      {open.map((i) => {
        const ex = simpleExplanation(i);
        return (
          <li key={i.key} className="surface-liquid space-y-3 p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-base font-semibold">{ex.what}</h2>
              <time className="text-xs text-muted-foreground">{fmt(i.lastAt)}</time>
            </div>
            <p className="text-sm">{ex.found}</p>
            <p className={cn("text-sm", i.confirmed ? "text-cyber-red" : "text-muted-foreground")}>{ex.certainty}</p>
            <div>
              <h3 className="text-sm font-medium">O que pode fazer</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                {recommendations(i, statusOf(i.key)).map((r) => <li key={r}>{r}</li>)}
              </ul>
            </div>
            <MatrixIncidentExplanation incident={i} />
            <StatusButtons i={i} status={statusOf(i.key)} onStatus={onStatus} />
          </li>
        );
      })}
    </ul>
  );
}

function AdvancedDetail({ i, status, onStatus, onExport }: { i: InvIncident; status: InvStatus; onStatus: (i: InvIncident, s: InvStatus) => void; onExport: () => void }) {
  const copy = (v: string) => { void navigator.clipboard?.writeText(v); };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="break-all text-lg font-semibold">{i.title}</h2>
          <p className="text-xs text-muted-foreground">{fmt(i.firstAt)} → {fmt(i.lastAt)} · {i.observations} observação(ões), {i.evidence.length} evidência(s) distinta(s)</p>
        </div>
        <button onClick={onExport} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs hover:border-cyber-cyan/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-cyan">
          <Download className="h-3.5 w-3.5" aria-hidden />Exportar
        </button>
      </div>
      <StatusButtons i={i} status={status} onStatus={onStatus} />
      <MatrixIncidentExplanation key={i.key} incident={i} />

      <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
        <dt className="text-muted-foreground">Veredicto</dt>
        <dd>{i.confirmed ? "Confirmado" : i.inconclusive ? "Inconclusivo" : "Por confirmar"}{i.detectingEngines.length ? ` (${i.detectingEngines.join(", ")})` : ""}</dd>
        <dt className="text-muted-foreground">Gravidade</dt><dd className={SEV_TONE[i.severity]}>{SEVERITY_LABEL[i.severity]}</dd>
        <dt className="text-muted-foreground">Fontes</dt><dd>{i.sources.map((s) => SOURCE_LABEL[s]).join(", ")}</dd>
        {i.sha256s.map((h) => (
          <FragmentRow key={h} label="SHA-256">
            <code className="break-all text-xs">{h}</code>
            <button onClick={() => copy(h)} aria-label="Copiar hash" className="ml-1 inline-flex align-middle text-muted-foreground hover:text-foreground"><Copy className="h-3.5 w-3.5" aria-hidden /></button>
          </FragmentRow>
        ))}
        {i.processes.map((p) => <FragmentRow key={p.identity} label="Processo"><span>{p.name ?? "desconhecido"} <code className="text-xs text-muted-foreground">{p.identity}</code></span></FragmentRow>)}
        {i.signers.length > 0
          ? i.signers.map((s) => <FragmentRow key={s.signer} label="Assinatura">{s.signer} {s.trusted ? "(editor de confiança)" : "(não verificada como de confiança)"}</FragmentRow>)
          : <FragmentRow label="Assinatura"><span className="text-muted-foreground">Sem informação de assinatura nestes registos</span></FragmentRow>}
      </dl>

      <div>
        <h3 className="mb-1 text-sm font-semibold">Evidências por motor</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-muted-foreground"><tr><th className="py-1 pr-3 font-normal">Motor</th><th className="py-1 pr-3 font-normal">Tipo</th><th className="py-1 pr-3 font-normal">Detalhe</th><th className="py-1 font-normal">Quando</th></tr></thead>
            <tbody>
              {i.evidence.map((e, n) => (
                <tr key={n} className="border-t border-border/50 align-top">
                  <td className="py-1 pr-3 font-medium">{e.engine}</td>
                  <td className={cn("py-1 pr-3", e.kind === "detection" ? "text-cyber-red" : e.kind === "inconclusive" ? "text-cyber-yellow" : "text-muted-foreground")}>{KIND_LABEL[e.kind] ?? e.kind}</td>
                  <td className="break-all py-1 pr-3"><code>{e.detail}</code></td>
                  <td className="whitespace-nowrap py-1 text-muted-foreground">{fmt(e.at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <h3 className="mb-1 text-sm font-semibold">Cronologia</h3>
        <ol className="space-y-1 border-l border-cyber-purple/40 pl-3 text-xs">
          {i.signals.map((s) => (
            <li key={s.id}><time className="text-muted-foreground">{fmt(s.at)}</time> · <span className="text-cyber-cyan">{SOURCE_LABEL[s.source]}</span> · {s.summary}</li>
          ))}
        </ol>
      </div>

      <div>
        <h3 className="mb-1 text-sm font-semibold">Recomendações</h3>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">{recommendations(i, status).map((r) => <li key={r}>{r}</li>)}</ul>
      </div>
    </div>
  );
}

function FragmentRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (<><dt className="text-muted-foreground">{label}</dt><dd>{children}</dd></>);
}
