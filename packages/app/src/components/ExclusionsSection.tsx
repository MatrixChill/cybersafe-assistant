import { useEffect, useRef, useState } from "react";
import type { ExclusionConfig, ExclusionRule } from "@cybersafe/shared-types";
import { useAppLanguage } from "../contexts/AppLanguageContext";

const control = "rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground disabled:opacity-50";
const button = "rounded-lg border border-border px-3 py-2 text-sm hover:border-primary/40 disabled:opacity-50";
const labels: Record<ExclusionRule["type"], [string, string]> = {
  file: ["Ficheiro", "File"], folder: ["Pasta", "Folder"], extension: ["Extensão", "Extension"],
};
const errors = {
  read: ["Não foi possível ler as exclusões. Não afirmamos que a lista esteja vazia.", "Could not read exclusions. The list may contain rules."],
  stale: ["Não foi possível ler as exclusões. A lista anterior não confirma o estado atual.", "Could not read exclusions. The previous list does not confirm the current state."],
  unconfirmed: ["Sem confirmação do serviço. Releia a lista antes de repetir.", "The service did not confirm the change. Refresh the exclusions before retrying."],
  retry: ["O estado atual não foi confirmado. Releia as exclusões antes de repetir a operação.", "The current state could not be confirmed. Refresh the exclusions before retrying."],
  picker: ["Não foi possível abrir o seletor de caminhos.", "Could not open the path picker."],
} satisfies Record<string, [string, string]>;

export default function ExclusionsSection() {
  const { language, text } = useAppLanguage();
  const api = typeof window === "undefined" ? undefined : window.electronAPI;
  const available = Boolean(api?.getExclusions && api?.updateExclusions);
  const [config, setConfig] = useState<ExclusionConfig | null>(null);
  const [loading, setLoading] = useState(available);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(false);
  const [error, setError] = useState<{ code: keyof typeof errors; detail?: string } | null>(null);
  const [type, setType] = useState<ExclusionRule["type"]>("file");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [pending, setPending] = useState<ExclusionRule[] | null>(null);
  const inFlight = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    if (available && api) {
      api.getExclusions().then(snapshot => {
        if (!mounted.current) return;
        if (!snapshot || !Array.isArray(snapshot.rules)) throw new Error("unconfirmed");
        setConfig(snapshot);
      }).catch(() => {
        if (mounted.current) setError({ code: "read" });
      }).finally(() => { if (mounted.current) setLoading(false); });
    }
    return () => { mounted.current = false; };
  }, [available, api]);

  async function reload() {
    if (!api || inFlight.current) return;
    inFlight.current = true;
    setLoading(true); setError(null);
    try {
      const snapshot = await api.getExclusions();
      if (!snapshot || !Array.isArray(snapshot.rules)) throw new Error("unconfirmed");
      if (mounted.current) setConfig(snapshot);
    } catch {
      if (mounted.current) { setError({ code: "stale" }); setConfig(null); }
    } finally {
      inFlight.current = false;
      if (mounted.current) setLoading(false);
    }
  }

  async function confirm() {
    if (!api || !pending || inFlight.current) return;
    inFlight.current = true;
    setBusy(true); setError(null); setNotice(false);
    try {
      const result = await api.updateExclusions({ rules: pending });
      if (!mounted.current) return;
      if (!result?.success) {
        setError({ code: "unconfirmed", detail: result?.error });
        setPending(null); setConfig(null);
        return;
      }
      setPending(null); setEditing(null); setValue(""); setReason("");
      setNotice(true);
      const snapshot = await api.getExclusions();
      if (!snapshot || !Array.isArray(snapshot.rules)) throw new Error("unconfirmed-read");
      if (mounted.current) setConfig(snapshot);
    } catch {
      if (mounted.current) {
        setError({ code: "retry" });
        setPending(null); setConfig(null);
      }
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  function propose() {
    if (!config || !value.trim()) return;
    const previous = config.rules?.find(rule => rule.id === editing);
    const rule: ExclusionRule = {
      id: previous?.id ?? crypto.randomUUID(), type, value: value.trim(),
      enabled: previous?.enabled ?? true, createdAt: previous?.createdAt ?? new Date().toISOString(),
      ...(reason.trim() ? { reason: reason.trim() } : {}),
    };
    setNotice(false);
    setPending(previous ? (config.rules ?? []).map(item => item.id === rule.id ? rule : item) : [...(config.rules ?? []), rule]);
  }

  async function choose() {
    try {
      const selected = type === "folder" ? await api?.openFolderDialog() : await api?.openFileDialog();
      if (selected && mounted.current) setValue(selected);
    } catch { if (mounted.current) setError({ code: "picker" }); }
  }

  const locked = !config || loading || busy || pending !== null;
  return (
    <section lang={language} aria-labelledby="exclusions-title" className="surface-elevated cyber-border rounded-xl p-6 space-y-4">
      <div>
        <h2 id="exclusions-title" className="font-mono font-semibold text-foreground">{text("Exclusões de análise", "Scan exclusions")}</h2>
        <p className="text-sm text-muted-foreground mt-1">{text("Os alvos excluídos não são analisados. Uma exclusão não significa que o ficheiro esteja limpo e reduz a cobertura dos motores.", "Excluded items are not scanned. An exclusion reduces engine coverage and does not establish that the file is safe.")}</p>
        <p className="text-xs text-muted-foreground mt-2">{text("Regras do utilizador, separadas da política interna. Raízes de disco, pastas internas, ligações e extensões de risco elevado não são aceites.", "These rules are separate from internal policy. Drive roots, internal folders, links and high-risk extensions are refused.")}</p>
      </div>
      {!available && <p role="status" className="text-sm text-muted-foreground">{text("Exclusões indisponíveis nesta janela. Abra a aplicação ligada ao serviço de ambiente de trabalho.", "Exclusions are unavailable in this window. Open the desktop app connected to its service.")}</p>}
      {loading && <p role="status" className="text-sm text-muted-foreground">{text("A ler as exclusões do serviço…", "Reading exclusions from the service…")}</p>}
      {notice && <p role="status" className="text-sm text-foreground">{text("Alterações guardadas pelo serviço.", "The service saved the changes.")}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{text(...errors[error.code])}{error.detail && <> <span lang="pt-PT">{error.detail}</span></>}</p>}
      {config?.error && <p role="alert" lang="pt-PT" className="text-sm text-destructive">{config.error}</p>}
      {available && <button type="button" disabled={loading || busy || pending !== null} onClick={() => void reload()} className={button}>{text("Reler exclusões", "Refresh exclusions")}</button>}
      {config && !loading && <>
        <p className="text-xs text-muted-foreground">{text(`Última leitura confirmada: ${config.rules?.length ?? 0} regra(s) do utilizador.`, `Last confirmed reading: ${config.rules?.length ?? 0} user rule(s).`)}</p>
        {!config.rules?.length && !config.error && <p className="text-sm text-muted-foreground">{text("Nenhuma regra do utilizador. A política interna mantém-se.", "No user rules. Internal policy still applies.")}</p>}
        <ul className="space-y-3">
          {config.rules?.map(rule => <li key={rule.id} className="border border-border rounded-lg p-3 space-y-2">
            <div className="flex flex-wrap justify-between gap-2 text-sm"><strong>{text(...labels[rule.type])}</strong><span>{rule.enabled ? text("Ativa", "Enabled") : text("Desativada", "Disabled")}</span></div>
            <p className="text-sm font-mono break-all select-text">{rule.value}</p>
            <p className="text-xs text-muted-foreground">{text("Criada em", "Created")} {new Date(rule.createdAt).toLocaleString(language)}{rule.reason ? ` — ${rule.reason}` : ""}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={button} disabled={locked} onClick={() => { setEditing(rule.id); setType(rule.type); setValue(rule.value); setReason(rule.reason ?? ""); }}>{text("Editar", "Edit")}</button>
              <button type="button" className={button} disabled={locked} onClick={() => setPending((config.rules ?? []).map(item => item.id === rule.id ? { ...item, enabled: !item.enabled } : item))}>{rule.enabled ? text("Desativar", "Disable") : text("Ativar", "Enable")}</button>
              <button type="button" className={button} disabled={locked} onClick={() => setPending((config.rules ?? []).filter(item => item.id !== rule.id))}>{text("Remover", "Remove")}</button>
            </div>
          </li>)}
        </ul>
        <form className="space-y-3" onSubmit={event => { event.preventDefault(); propose(); }}>
          <fieldset disabled={locked} className="space-y-3">
            <legend className="text-sm font-semibold">{editing ? text("Editar regra", "Edit rule") : text("Nova regra", "New rule")}</legend>
            <label className="block text-sm">{text("Tipo", "Type")}<select value={type} onChange={event => { setType(event.target.value as ExclusionRule["type"]); setValue(""); }} className={`${control} block mt-1 w-full`}><option value="file">{text("Ficheiro exato", "Exact file")}</option><option value="folder">{text("Pasta e descendentes", "Folder and its contents")}</option><option value="extension">{text(...labels.extension)}</option></select></label>
            <label className="block text-sm">{type === "extension" ? text("Extensão, com ponto (por exemplo, .txt)", "Extension including the dot (e.g. .txt)") : text("Caminho local absoluto", "Absolute local path")}
              <input required maxLength={1024} value={value} onChange={event => setValue(event.target.value)} className={`${control} block mt-1 w-full`} />
            </label>
            {type !== "extension" && <button type="button" className={button} onClick={() => void choose()}>{type === "folder" ? text("Escolher pasta", "Choose folder") : text("Escolher ficheiro", "Choose file")}</button>}
            <label className="block text-sm">{text("Motivo (opcional)", "Reason (optional)")}
              <input maxLength={240} value={reason} onChange={event => setReason(event.target.value)} className={`${control} block mt-1 w-full`} />
            </label>
            <div className="flex gap-2">
              <button type="submit" className={button} disabled={!value.trim()}>{editing ? text("Rever alteração", "Review change") : text("Rever nova regra", "Review new rule")}</button>
              {editing && <button type="button" className={button} onClick={() => { setEditing(null); setValue(""); setReason(""); }}>{text("Cancelar edição", "Cancel editing")}</button>}
            </div>
          </fieldset>
        </form>
      </>}
      {pending && <div role="group" aria-labelledby="confirm-exclusions-title" className="border border-border rounded-lg p-4 space-y-3">
        <h3 id="confirm-exclusions-title" className="text-sm font-semibold">{text("Confirmar exclusões", "Confirm exclusions")}</h3>
        <p className="text-sm text-muted-foreground">{text(`Aplicar esta configuração de ${pending.length} regra(s)? Os alvos das regras ativas ficam fora das análises. Remover ou desativar uma regra só repõe a cobertura nas próximas análises.`, `Apply these ${pending.length} rule(s)? Enabled rules exclude items from scans. Removing or disabling a rule restores coverage for future scans only.`)}</p>
        <ul className="text-xs space-y-1">{pending.map(rule => <li key={rule.id} className="break-all">{text(...labels[rule.type])} — {rule.value} — {rule.enabled ? text("Ativa", "Enabled") : text("Desativada", "Disabled")}</li>)}</ul>
        <div className="flex gap-2">
          <button type="button" className={button} disabled={busy} onClick={() => void confirm()}>{busy ? text("A guardar…", "Saving…") : text("Confirmar e guardar", "Confirm and save")}</button>
          <button type="button" className={button} disabled={busy} onClick={() => setPending(null)}>{text("Cancelar", "Cancel")}</button>
        </div>
      </div>}
    </section>
  );
}
