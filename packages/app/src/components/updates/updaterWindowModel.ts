import { languageText, type AppLanguage, type AppUpdateSnapshot } from "@cybersafe/shared-types";
import { errorCodeMessage, progressInfo } from "./appUpdateModel";
export type UpdaterPhase = "authenticating" | "confirming" | "restarting" | "idle" | "checking" | "available" | "downloading" | "verifying" | "preparing" | "installing" | "completed" | "error" | "current" | "unavailable" | "ready";
export type UpdaterAction = "check" | "download" | "install" | "retry" | "retry-check" | "retry-download" | "open";
export interface UpdaterWindowView {
  phase: UpdaterPhase; currentVersion: string; nextVersion?: string; percent: number | null;
  cancelable: boolean; primaryAction?: UpdaterAction; detail?: string; notes?: string;
}
export const updaterCopy: Record<UpdaterPhase, { title: string; description: string; helper: string; security: string }> = {
  authenticating: {title:"A verificar autenticidade",description:"A validar a origem e a assinatura do instalador.",helper:"Só prossiga após confirmação das verificações pelo atualizador.",security:"Autenticidade por confirmar"},
  confirming: {title:"A aguardar a sua confirmação",description:"Reveja a atualização antes de autorizar a instalação.",helper:"Nada será instalado sem consentimento.",security:"A autorização será revalidada pelo atualizador"},
  restarting: {title:"A aguardar reinício",description:"A instalação ainda precisa de confirmação após o arranque.",helper:"Siga a indicação do atualizador para reabrir a aplicação.",security:"Versão instalada ainda não confirmada"},
  idle: { title: "Atualizador CyberSafe", description: "Procure uma versão mais recente quando quiser.", helper: "Nenhuma atualização está em curso.", security: "Nenhuma transferência ou instalação em curso" },
  checking: { title: "A procurar atualizações", description: "A consultar a disponibilidade de uma nova versão do CyberSafe.", helper: "Pode continuar a utilizar a aplicação.", security: "Verificações de segurança ainda não concluídas" },
  available: { title: "Nova atualização disponível", description: "Reveja a versão e as novidades antes de atualizar.", helper: "A instalação requer a sua confirmação.", security: "Manifesto autenticado; o Setup será verificado por SHA-256" },
  downloading: { title: "A descarregar a atualização", description: "A transferir os ficheiros necessários para este computador.", helper: "Pode cancelar a transferência.", security: "Integridade e autenticidade por verificar" },
  verifying: { title: "A verificar a atualização", description: "A verificar integridade e autenticidade do instalador.", helper: "A instalação permanece bloqueada até às verificações necessárias.", security: "Verificações de segurança em curso" },
  preparing: { title: "A preparar a instalação", description: "A preparar os ficheiros e a verificar as condições de instalação.", helper: "Aguarde pela confirmação do atualizador.", security: "A aguardar confirmação das condições de instalação" },
  installing: { title: "A instalar a atualização", description: "A aplicar a nova versão do CyberSafe Assistant.", helper: "Não desligue o computador. O reinício será indicado pelo atualizador.", security: "Instalação em curso — conclusão por confirmar" },
  completed: { title: "Atualização concluída", description: "A nova versão foi confirmada após o arranque.", helper: "Pode abrir o CyberSafe Assistant.", security: "Versão instalada confirmada" },
  error: { title: "Não foi possível concluir a atualização", description: "A operação foi interrompida. Consulte o motivo antes de tentar novamente.", helper: "Nenhuma conclusão de instalação foi confirmada.", security: "Atualização não confirmada" },
  current: { title: "Sem atualização disponível", description: "A consulta não encontrou uma versão mais recente.", helper: "Pode voltar a verificar mais tarde.", security: "Consulta concluída; não foi instalado nenhum ficheiro" },
  unavailable: { title: "Atualizações indisponíveis", description: "Este ambiente ainda não permite atualizar a aplicação.", helper: "Os controlos de produção permanecem bloqueados.", security: "Nenhuma transferência ou instalação autorizada" },
  ready: { title: "Atualização descarregada", description: "Reveja as condições antes de confirmar a instalação.", helper: "A autorização final pertence ao atualizador.", security: "Consulte as condições de instalação" },
};
export const updaterCopyEn: typeof updaterCopy = {
  authenticating: { title: "Checking authenticity", description: "Checking the installer source and signature.", helper: "Continue only after the updater confirms the checks.", security: "Authenticity pending" },
  confirming: { title: "Waiting for your confirmation", description: "Review the update before approving installation.", helper: "Installation requires your consent.", security: "The updater will verify authorisation again" },
  restarting: { title: "Waiting for restart", description: "The updater still needs to confirm installation after restart.", helper: "Follow the updater instructions to reopen the application.", security: "Installed version unconfirmed" },
  idle: { title: "CyberSafe updater", description: "Check for a newer version when you are ready.", helper: "No update is in progress.", security: "No download or installation in progress" },
  checking: { title: "Checking for updates", description: "Looking for a newer version of CyberSafe.", helper: "You can keep using the application.", security: "Security checks pending" },
  available: { title: "New update available", description: "Review the version and release notes before updating.", helper: "Installation requires your confirmation.", security: "Manifest authenticated. The installer will be checked against its SHA-256 hash." },
  downloading: { title: "Downloading the update", description: "Transferring the files this computer needs.", helper: "You can cancel the download.", security: "Integrity and authenticity checks pending" },
  verifying: { title: "Verifying the update", description: "Checking installer integrity and authenticity.", helper: "Installation stays blocked until the required checks pass.", security: "Security checks in progress" },
  preparing: { title: "Preparing installation", description: "Preparing the files and checking installation requirements.", helper: "Wait for confirmation from the updater.", security: "Installation requirements pending" },
  installing: { title: "Installing the update", description: "Applying the new version of CyberSafe Assistant.", helper: "Keep your computer on. The updater will tell you when to restart.", security: "Installation in progress. Completion is unconfirmed." },
  completed: { title: "Update completed", description: "The new version was confirmed after restart.", helper: "You can open CyberSafe Assistant.", security: "Installed version confirmed" },
  error: { title: "Could not complete the update", description: "The operation stopped. Check the reason before retrying.", helper: "Installation completion was not confirmed.", security: "Update unconfirmed" },
  current: { title: "No update available", description: "No newer version was found.", helper: "You can check again later.", security: "Check completed. No files were installed." },
  unavailable: { title: "Updates unavailable", description: "This environment does not support updating the application.", helper: "Production update controls remain locked.", security: "No download or installation authorised" },
  ready: { title: "Update downloaded", description: "Review the requirements before confirming installation.", helper: "The updater makes the final authorisation check.", security: "Review the installation requirements" },
};

/** Conservative adapter: the existing snapshot cannot prove preparation or post-boot completion. */
export function mapUpdaterSnapshot(snapshot: AppUpdateSnapshot, language: AppLanguage = "pt-PT"): UpdaterWindowView {
  const text = (pt: string, en: string) => languageText(language, pt, en);
  const phases: Record<AppUpdateSnapshot["status"], UpdaterPhase> = { unconfigured: "unavailable", unsupported: "unavailable", idle: "idle", checking: "checking", "up-to-date": "current", available: "available", downloading: "downloading", verifying: "verifying", downloaded: snapshot.canInstall?"confirming":"ready", deferred: "idle", installing: "installing", error: "error" };
  const status = snapshot.status;
  const primaryAction: UpdaterAction | undefined = status === "available" ? "download" : status === "downloaded" && snapshot.canInstall ? "install" : ["idle", "deferred", "up-to-date"].includes(status) ? "check" : status === "error" ? "retry-check" : undefined;
  return {
    phase: phases[status], currentVersion: snapshot.installed.version, nextVersion: snapshot.latest?.version,
    percent: status === "downloading" && snapshot.progress ? progressInfo(snapshot.progress).percent : null,
    cancelable: status === "downloading", primaryAction, notes: snapshot.latest?.notes,
    detail: snapshot.error ? errorCodeMessage(snapshot.error.code, language)
      : status === "available" ? text("Publicação verificada por Ed25519. O Setup não tem assinatura Authenticode e a instalação exige a sua confirmação.", "The release was verified with Ed25519. The installer has no Authenticode signature and installation requires your confirmation.")
      : status === "downloaded" && !snapshot.canInstall ? text("A instalação está bloqueada pelas condições de segurança.", "Installation is blocked by security requirements.")
      : status === "idle" || status === "deferred" ? text("Nenhuma atualização em curso.", "No update in progress.") : undefined,
};
}
