/**
 * Modelo PT-PT da secção «Atualizações» em Linux (pacote Arch).
 *
 * Os dados vêm do comando `cybersafe-linux-update` (via IPC dedicado). Este
 * módulo não decide nada sobre segurança: só traduz o estado verificado pelo
 * comando (assinatura Ed25519, versão, tamanho, SHA-256) em texto honesto.
 * Nunca diz «atualizado» sem uma verificação bem-sucedida.
 */
import { languageText, type AppLanguage } from "@cybersafe/shared-types";

export interface LinuxUpdateWire {
  ok: boolean;
  result: Record<string, unknown> | null;
  error?: "not-linux" | "consent-required" | "not-installed" | "timeout" | "invalid-response";
}

export type LinuxUpdateTone = "ok" | "info" | "warn" | "error" | "neutral";

export interface LinuxUpdateView {
  title: string;
  detail: string | null;
  tone: LinuxUpdateTone;
  installed: string | null;
  available: string | null;
  sizeText: string | null;
  notes: string | null;
  checkedAt: string | null;
  signatureText: string | null;
  downloadText: string | null;
  canDownload: boolean;
  canInstall: boolean;
  packageSha256: string | null;
  channel: string | null;
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

export function formatBytes(n: unknown, language: AppLanguage = "pt-PT"): string | null {
  if (typeof n !== "number" || !Number.isFinite(n) || n <= 0) return null;
  const mb = n / (1024 * 1024);
  return `${mb.toFixed(1).replace(".", language === "en" ? "." : ",")} MB`;
}

const ERROR_TEXT: Record<NonNullable<LinuxUpdateWire["error"]>, string> = {
  "not-linux": "Disponível apenas no CyberSafe para Linux.",
  "consent-required": "A instalação precisa da sua confirmação.",
  "not-installed": "O comando de atualizações não está instalado nesta versão do pacote.",
  timeout: "A operação demorou demasiado e foi interrompida.",
  "invalid-response": "Resposta inesperada do atualizador.",
};

const ERROR_TEXT_EN: Record<NonNullable<LinuxUpdateWire["error"]>, string> = {
  "not-linux": "Available only on CyberSafe for Linux.",
  "consent-required": "Installation requires your confirmation.",
  "not-installed": "This package does not include the update command.",
  timeout: "The operation timed out and was interrupted.",
  "invalid-response": "Unexpected response from the updater.",
};

export function linuxUpdateView(wire: LinuxUpdateWire | null, language: AppLanguage = "pt-PT"): LinuxUpdateView {
  const text = (pt: string, en: string) => languageText(language, pt, en);
  const errors = language === "en" ? ERROR_TEXT_EN : ERROR_TEXT;
  const empty: LinuxUpdateView = {
    title: text("Ainda não verificado", "Not checked yet"), detail: text("Use «Verificar atualizações» para consultar o canal oficial.", "Use ‘Check for updates’ to query the official channel."), tone: "neutral",
    installed: null, available: null, sizeText: null, notes: null, checkedAt: null, signatureText: null,
    downloadText: null, canDownload: false, canInstall: false, channel: null, packageSha256: null,
  };
  if (!wire) return empty;
  if (!wire.result) return { ...empty, title: text("Não foi possível verificar", "Could not check for updates"), detail: errors[wire.error ?? "invalid-response"], tone: "error" };
  const r = wire.result;
  const available = obj(r.available);
  const download = obj(r.download);
  const install = obj(r.install);
  const base: LinuxUpdateView = {
    ...empty,
    installed: str(r.installed),
    available: str(available?.version),
    sizeText: formatBytes(available?.size, language),
    notes: str(available?.notes),
    checkedAt: str(r.checkedAt),
    channel: r.channel === "experimental" ? "Experimental" : r.channel === "stable" ? text("Estável", "Stable") : null,
    signatureText: available?.signature === "ed25519-verified" ? text("Manifesto com assinatura Ed25519 verificada", "Manifest signature verified with Ed25519") : null,
    packageSha256: typeof available?.sha256 === "string" && /^[a-f0-9]{64}$/.test(available.sha256) ? available.sha256 : null,
  };
  if (install) {
    if (install.state === "terminal-requested") return { ...base, title: text("Instalação solicitada", "Installation requested"), tone: "info",
      detail: text("Termine as análises, saia pela tray e siga as instruções no terminal. A instalação ainda não foi confirmada.", "Finish your scans, quit through the tray and follow the instructions in the terminal. Installation has not been confirmed.") };
    if (install.error === "terminal-required") return {...base,title:text("Terminal indisponível", "Terminal unavailable"),tone:"warn",
      detail:text("Abra um terminal e use cybersafe-linux-update install --consent. Confirme a versão apresentada antes de instalar.", "Open a terminal and run cybersafe-linux-update install --consent. Confirm the displayed version before installing.")};
    if (install.error === "offered-package-changed") return {...base,title:text("O pacote disponível mudou", "The available package changed"),tone:"warn",
      detail:text("Volte a verificar e descarregar a versão agora disponível para confirmar a instalação.", "Check again and download the available version before confirming installation.")};
    const ok = install.ok === true;
    return { ...base, title: ok ? text("Atualização instalada", "Update installed") : text("Instalação não concluída", "Installation incomplete"), tone: ok ? "ok" : "error",
      detail: ok ? text(
        `Versão instalada agora: ${str(install.installedAfter) ?? "—"}. Reabra o CyberSafe para usar a nova versão.`,
        `Installed version: ${str(install.installedAfter) ?? "—"}. Reopen CyberSafe to use the new version.`,
      )
        : install.error === "consent-required" ? errors["consent-required"] : text("O pacman não concluiu a instalação (autorização recusada ou erro).", "Pacman did not complete installation. Permission was denied or an error occurred.") };
  }
  if (download) {
    const state = download.state;
    if (state === "verified") return { ...base, title: text("Pronta a instalar", "Ready to install"), tone: "info", downloadText: text("Descarregada e verificada (tamanho e SHA-256 do manifesto assinado).", "Downloaded and verified against the size and SHA-256 in the signed manifest."),
      detail: text("A instalação usa o pacman e pede a autorização do sistema.", "Installation uses Pacman and requests system authorisation."), canInstall: base.packageSha256 !== null && base.signatureText !== null };
    return { ...base, title: text("Download não concluído", "Download incomplete"), tone: "warn", canDownload: true,
      detail: download.resumable === true ? text("O download foi interrompido; pode retomar.", "The download was interrupted and can be resumed.") : download.reason === "sha256" ? text("O ficheiro não corresponde ao manifesto assinado e foi apagado.", "The file did not match the signed manifest and was deleted.") : text("Não foi possível descarregar a atualização.", "Could not download the update.") };
  }
  switch (r.state) {
    case "available":
      return { ...base, title: text(`Nova versão disponível: ${base.available ?? "—"}`, `New version available: ${base.available ?? "—"}`), tone: "info", detail: null, canDownload: true };
    case "up-to-date":
      return { ...base, title: text("O CyberSafe está atualizado", "CyberSafe is up to date"), tone: "ok", detail: null };
    case "not-configured":
      if(r.reason === "nigor-channel-unavailable") return {...base,title:text("Canal Nigor ainda indisponível", "Nigor channel unavailable"),tone:"warn",
        detail:text("Esta edição requer um canal de atualizações próprio.", "This edition requires its own update channel.")};
      if(r.reason === "installed-package-unverified") return {...base,title:text("Pacote instalado não confirmado", "Installed package unconfirmed"),tone:"warn",
        detail:text("A atualização assistida requer o pacote Arch oficial registado no pacman.", "Assisted updates require the official Arch package registered with Pacman.")};
      return { ...base, title: text("Canal de atualizações não configurado", "Update channel not configured"), tone: "warn", detail: text("Este pacote não tem chave pública de atualizações; instale uma versão mais recente manualmente.", "This package has no public update key. Install a newer version manually.") };
    case "no-release":
      return { ...base, title: text("Sem versões neste canal", "No versions in this channel"), tone: "neutral", detail: text("Ainda não há versões publicadas no canal escolhido.", "No versions have been released in the selected channel yet.") };
    case "downgrade-refused":
      return { ...base, title: text("Sem atualização", "No update"), tone: "neutral", detail: text("A versão publicada no canal é anterior à instalada; não é oferecida.", "The version in the channel is older than the installed version and is not offered.") };
    case "invalid":
      return { ...base, title: text("Atualização recusada", "Update refused"), tone: "error", detail: r.reason === "signature" ? text("A assinatura do manifesto não é válida; nada foi descarregado.", "The manifest signature is invalid. Nothing was downloaded.") : text("O manifesto publicado é inválido; nada foi descarregado.", "The published manifest is invalid. Nothing was downloaded.") };
    case "error":
      return { ...base, title: text("Não foi possível consultar o canal", "Could not check the channel"), tone: "error", detail: text("Verifique a ligação à Internet e tente novamente.", "Check your internet connection and try again.") };
    default:
      return { ...base, title: text("Estado desconhecido", "Unknown status"), tone: "error", detail: errors["invalid-response"] };
  }
}
