import type { ReactNode } from "react";
import { ArrowDownToLine, ArrowRight, Check, RefreshCw, Shield, ShieldCheck, ShieldAlert, X } from "lucide-react";
import { useAppLanguage } from "../../contexts/AppLanguageContext";
import { publicAssetUrl } from "../../lib/publicAssetUrl";
import { updaterCopy, updaterCopyEn, type UpdaterAction, type UpdaterWindowView } from "./updaterWindowModel";

export interface UpdaterWindowProps {
  illustration?: ReactNode;
  view: UpdaterWindowView;
  demo?: boolean;
  onAction?: (action: UpdaterAction) => void;
  onCancel?: () => void;
  onClose?: () => void;
}

const actionLabels: Record<UpdaterAction, [string, string]> = {
  check: ["Procurar atualizações", "Check for updates"],
  download: ["Atualizar agora", "Update now"],
  install: ["Instalar atualização", "Install update"],
  retry: ["Reler estado", "Refresh status"],
  "retry-check": ["Verificar novamente", "Check again"],
  "retry-download": ["Tentar descarregar novamente", "Retry download"],
  open: ["Abrir aplicação", "Open application"],
};

export function UpdaterWindow({ view, demo = false, onAction, onCancel, onClose, illustration }: UpdaterWindowProps) {
  const { language, text } = useAppLanguage();
  const copy = (language === "en" ? updaterCopyEn : updaterCopy)[view.phase];
  const busy = ["checking", "downloading", "verifying", "authenticating", "preparing", "installing", "restarting"].includes(view.phase);
  const percent = view.phase === "downloading" && view.percent !== null && Number.isFinite(view.percent)
    ? Math.max(0, Math.min(100, Math.floor(view.percent))) : null;
  const failed = view.phase === "error";
  const complete = view.phase === "completed";
  const action = view.primaryAction;
  const eyebrow = failed ? text("Operação interrompida", "Operation stopped")
    : complete ? text("Pronto para continuar", "Ready to continue")
    : text("ATUALIZAÇÃO / WINDOWS", "UPDATE / WINDOWS");
  return (
    <section lang={language} className="updater-window" aria-labelledby="updater-title" data-phase={view.phase}>
      <header className="updater-header">
        <div className="updater-brand">
          <img src={publicAssetUrl("branding", "cybersafe", "symbol-flat-48.png")} width="40" height="40" alt="" />
          <div><strong>CyberSafe Assistant</strong><span>{text("Atualização da aplicação Windows", "Windows application update")}</span></div>
        </div>
        <button className="updater-icon-button" onClick={onClose} disabled={!onClose}
          aria-label={text("Fechar janela de atualização", "Close update window")}><X size={18} /></button>
      </header>
      {demo && <div className="updater-demo" role="note">{text("Demonstração visual · Nenhuma atualização real é executada", "Visual demo · No real update is performed")}</div>}
      <div className="updater-body">
        {illustration ?? <div className="updater-art" aria-hidden="true" data-moving={busy}>
          <span className="updater-orbit updater-orbit-one" />
          <span className="updater-orbit updater-orbit-two" />
          <div className="updater-emblem"><img src={publicAssetUrl("branding", "cybersafe", "symbol-flat-256.png")} width="128" height="128" alt="" /></div>
          <span className="updater-art-label">CYBERSAFE / UPDATE</span>
        </div>}
        <div className="updater-content">
          <p className="updater-eyebrow">{eyebrow}</p>
          <div role="status" aria-live="polite" aria-atomic="true">
            <h1 id="updater-title">{copy.title}</h1>
            <p className="updater-description">{copy.description}</p>
          </div>
          <dl className="updater-versions">
            <div><dt>{text("Versão atual", "Current version")}</dt><dd>{view.currentVersion || text("Não confirmada", "Unconfirmed")}</dd></div>
            <ArrowRight size={16} aria-hidden="true" />
            <div><dt>{text("Nova versão", "New version")}</dt><dd>{view.nextVersion || text("Por determinar", "Unknown")}</dd></div>
          </dl>
          {busy && <div className="updater-progress-area">
            <div className="updater-progress-label">
              <span>{view.phase === "downloading" ? text("Transferência", "Download") : text("Operação em curso", "Operation in progress")}</span>
              <span>{percent === null ? text("Aguarde…", "Please wait…") : `${percent}%`}</span>
            </div>
            <div className="updater-progress" role="progressbar" aria-label={copy.title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent ?? undefined}>
              <span className={percent === null ? "is-indeterminate" : ""} style={percent === null ? undefined : { width: `${percent}%` }} />
            </div>
          </div>}
          {view.detail && <p className="updater-detail" role={failed ? "alert" : undefined}>{view.detail}</p>}
          {view.notes && <details className="updater-notes"><summary>{text("Novidades desta versão", "Release notes")}</summary><p>{view.notes}</p></details>}
          <p className="updater-helper">{copy.helper}</p>
        </div>
      </div>
      <footer className="updater-footer">
        <div className="updater-security">
          {failed ? <ShieldAlert size={18} /> : complete ? <ShieldCheck size={18} /> : <Shield size={18} />}
          <span>{copy.security}</span>
        </div>
        <div className="updater-actions">
          {view.phase === "available" && <button className="updater-button" onClick={onClose} disabled={!onClose}>{text("Mais tarde", "Later")}</button>}
          {view.cancelable && <button className="updater-button" onClick={onCancel} disabled={!onCancel}>{text("Cancelar", "Cancel")}</button>}
          {action && <button className="updater-button updater-primary" disabled={!onAction} onClick={() => onAction?.(action)}>
            {complete ? <Check size={16} /> : action.startsWith("retry") ? <RefreshCw size={16} /> : <ArrowDownToLine size={16} />}
            {" "}{text(...actionLabels[action])}
          </button>}
        </div>
      </footer>
    </section>
  );
}
