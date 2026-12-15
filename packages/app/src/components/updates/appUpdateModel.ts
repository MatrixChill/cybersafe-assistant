/**
 * TP-UPDATE-UI (17/10) — modelo PURO da secção "Atualizações".
 *
 * Transforma o snapshot REAL do contrato (`AppUpdateSnapshot`,
 * `shared-types/src/app-update.ts`) em texto e decisões de UI. Regras:
 *  - sem `totalBytes` não há percentagem: o progresso é declarado
 *    indeterminado com os bytes reais que existirem;
 *  - o botão "Instalar" só fica ativo com `status === "downloaded"` e
 *    `canInstall === true` (é o main que verifica integridade/publicador —
 *    a UI nunca decide isso por si);
 *  - build/commit em falta dizem-se "desconhecida/desconhecido";
 *  - mensagens de erro saem do CÓDIGO real do contrato, não de texto livre.
 */
import { languageText, type AppLanguage, type AppUpdateErrorCode, type AppUpdateSnapshot, type AppUpdateStatus } from "@cybersafe/shared-types";

/**
 * A janela automática é uma consequência da preferência, não da descoberta de
 * uma versão: uma verificação manual com o switch desligado não pode abrir um
 * modal por cima da página onde o utilizador pediu a verificação.
 */
export function shouldOpenAutomaticPrompt(input: {
  automaticCheckEnabled: boolean;
  status: string | undefined;
  version: string | undefined;
  dismissed: ReadonlySet<string>;
}): boolean {
  return (
    input.automaticCheckEnabled &&
    input.status === "available" &&
    typeof input.version === "string" &&
    input.version.length > 0 &&
    !input.dismissed.has(input.version)
  );
}

const STATUS_LABELS: Record<AppUpdateStatus, string> = {
  unconfigured: "Não configurado",
  unsupported: "Não suportado",
  idle: "Pronto",
  checking: "A verificar…",
  "up-to-date": "Atualizado",
  available: "Nova atualização disponível",
  downloading: "A transferir…",
  verifying: "A verificar integridade…",
  downloaded: "Transferida",
  deferred: "Adiada",
  installing: "A instalar…",
  error: "Erro",
};

const ERROR_MESSAGES: Record<AppUpdateErrorCode, string> = {
  offline: "Sem ligação à internet.",
  timeout: "A operação excedeu o tempo limite.",
  "rate-limited": "Demasiados pedidos — aguarde antes de nova verificação.",
  "invalid-manifest": "A resposta do servidor não é um manifesto válido.",
  "untrusted-metadata": "Os metadados da atualização não são de confiança.",
  integrity: "A verificação de integridade falhou.",
  publisher: "O publicador da atualização não é de confiança.",
  downgrade: "A versão disponível é mais antiga do que a instalada.",
  interrupted: "A transferência foi interrompida.",
  cancelled: "Operação cancelada.",
  busy: "Já existe uma operação em curso.",
  unsupported: "Operação não suportada nesta instalação.",
  unconfigured: "As atualizações ainda não estão configuradas neste build.",
  installation: "A instalação falhou.",
  internal: "Erro interno do atualizador.",
};
const ERROR_MESSAGES_EN: Record<AppUpdateErrorCode, string> = {
  offline: "No internet connection.",
  timeout: "The operation timed out.",
  "rate-limited": "Too many requests. Wait before checking again.",
  "invalid-manifest": "The server did not return a valid manifest.",
  "untrusted-metadata": "The update metadata is not trusted.",
  integrity: "The integrity check failed.",
  publisher: "The update publisher is not trusted.",
  downgrade: "The available version is older than the installed version.",
  interrupted: "The download was interrupted.",
  cancelled: "Operation cancelled.",
  busy: "An operation is already in progress.",
  unsupported: "This operation is not supported on this installation.",
  unconfigured: "Updates are not configured in this build.",
  installation: "Installation failed.",
  internal: "Internal updater error.",
};

const STATUS_LABELS_EN: Record<AppUpdateStatus, string> = {
  unconfigured: "Unconfigured",
  unsupported: "Unsupported",
  idle: "Ready",
  checking: "Checking…",
  "up-to-date": "Up to date",
  available: "Update available",
  downloading: "Downloading…",
  verifying: "Checking integrity…",
  downloaded: "Downloaded",
  deferred: "Deferred",
  installing: "Installing…",
  error: "Error",
};

/** O código vem do IPC em runtime — a busca é defensiva, nunca lança. */
export function errorCodeMessage(code: AppUpdateErrorCode, language: AppLanguage = "pt-PT"): string {
  const known = language === "en" ? ERROR_MESSAGES_EN : ERROR_MESSAGES;
  return Object.hasOwn(known, code) ? known[code] : languageText(language, "Erro do atualizador.", "Updater error.");
}

/** Rótulo do estado para o chip; um estado desconhecido mostra-se tal como veio. */
export function statusLabel(status: string, language: AppLanguage = "pt-PT"): string {
  const known = (language === "en" ? STATUS_LABELS_EN : STATUS_LABELS) as Record<string, string>;
  return Object.hasOwn(known, status) ? known[status] : status;
}

/** Formatação determinística (sem Intl): vírgula decimal, 1 casa daqui para cima. */
export function formatBytes(bytes: number, language: AppLanguage = "pt-PT"): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  const units = ["B", "KB", "MB", "GB"] as const;
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const text = unit === 0 ? String(Math.round(value)) : value.toFixed(1).replace(".", language === "en" ? "." : ",");
  return `${text} ${units[unit]}`;
}

export interface ProgressInfo {
  text: string;
  /** null = indeterminado (sem total real). Nunca uma percentagem inventada. */
  percent: number | null;
}

export function progressInfo(progress: { downloadedBytes: number; totalBytes?: number }, language: AppLanguage = "pt-PT"): ProgressInfo {
  const downloaded = formatBytes(progress.downloadedBytes, language);
  if (typeof progress.totalBytes === "number" && progress.totalBytes > 0) {
    const raw = (progress.downloadedBytes / progress.totalBytes) * 100;
    const percent = Math.max(0, Math.min(100, Math.floor(raw)));
    const total = formatBytes(progress.totalBytes, language);
    return { text: languageText(language, `${downloaded} de ${total} (${percent}%)`, `${downloaded} of ${total} (${percent}%)`), percent };
  }
  return { text: languageText(language, `${downloaded} transferidos — total ainda por determinar`, `${downloaded} downloaded — total size unknown`), percent: null };
}

/** Frase principal do estado (região aria-live). */
export function statusSummary(snapshot: AppUpdateSnapshot, language: AppLanguage = "pt-PT"): string {
  const text = (pt: string, en: string) => languageText(language, pt, en);
  switch (snapshot.status) {
    case "unconfigured":
      return text("O atualizador não está configurado neste ambiente — nada é transferido nem instalado.", "The updater is not configured in this environment. No downloads or installations take place.");
    case "unsupported":
      return text("Esta instalação não suporta atualização automática.", "This installation does not support automatic updates.");
    case "idle":
      return text("Podes verificar se existe uma versão mais recente.", "You can check for a newer version.");
    case "checking":
      return text("A verificar se existe uma versão mais recente…", "Checking for a newer version…");
    case "up-to-date":
      return text("A instalação está atualizada.", "The installation is up to date.");
    case "available":
      return snapshot.latest
        ? text(`Está disponível a versão v${snapshot.latest.version}.`, `Version v${snapshot.latest.version} is available.`)
        : text("Está disponível uma atualização.", "An update is available.");
    case "downloading":
      return text("A transferir a atualização…", "Downloading the update…");
    case "verifying":
      return text("A verificar a integridade da transferência…", "Checking the integrity of the download…");
    case "downloaded":
      return snapshot.canInstall
        ? text("Transferência concluída e verificada — podes instalar.", "The download is complete and verified. You can install it now.")
        : snapshot.manualDownloadOnly
          ? text("Transferência verificada; instalação automática bloqueada nesta compilação.", "The download was verified. Automatic installation is blocked in this build.")
          : text("Transferência concluída; as verificações de segurança ainda não permitem instalar.", "The download is complete. Security checks do not yet permit installation.");
    case "deferred":
      return text("Atualização adiada. Podes voltar a verificar quando quiseres.", "Update deferred. You can check again at any time.");
    case "installing":
      return text("Instalação em curso. Não feches a aplicação.", "Installation is in progress. Keep the application open.");
    case "error":
      return snapshot.error
        ? `${text("Erro", "Error")}: ${errorCodeMessage(snapshot.error.code, language)}`
        : text("Ocorreu um erro inesperado.", "An unexpected error occurred.");
  }
}

export interface InstalledInfo {
  version: string;
  build: string;
  commit: string;
}

/** Versão instalada REAL (vem do main); sem dados diz-se desconhecida. */
export function formatInstalled(installed: { version: string; build?: string; commit?: string }): InstalledInfo {
  return {
    version: installed.version ? `v${installed.version}` : "desconhecida",
    build: installed.build && installed.build.length > 0 ? installed.build : "desconhecida",
    commit: installed.commit && installed.commit.length > 0 ? installed.commit : "desconhecido",
  };
}

/** Data real da publicação; uma data inválida mostra-se tal como veio. */
export function formatCheckDate(iso?: string, language: AppLanguage = "pt-PT"): string {
  if (!iso) return languageText(language, "ainda não registada", "not recorded yet");
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) return iso;
  try {
    return new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" }).format(new Date(timestamp));
  } catch {
    return iso;
  }
}

export function formatPublishedDate(iso: string, language: AppLanguage = "pt-PT"): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat(language, { dateStyle: "medium" }).format(date);
  } catch {
    return iso;
  }
}

export interface UpdateControls {
  check: boolean;
  download: boolean;
  cancel: boolean;
  defer: boolean;
  install: boolean;
  automatic: boolean;
}

/** Regras de disponibilidade dos controlos, derivadas do estado REAL. */
export function deriveControls(
  snapshot: AppUpdateSnapshot | null,
  busy: string | null,
  bridgeAvailable: boolean,
): UpdateControls {
  const status = snapshot?.status ?? null;
  const idle = busy === null && bridgeAvailable && snapshot !== null;
  const blockedWhenIdle: string[] = ["unconfigured", "unsupported", "checking", "downloading", "verifying", "installing"];
  return {
    check: idle && status !== null && !blockedWhenIdle.includes(status),
    download: idle && status === "available",
    cancel: idle && status === "downloading",
    defer: idle && (status === "available" || status === "downloaded"),
    install: idle && status === "downloaded" && snapshot?.canInstall === true,
    automatic: idle && status !== "unconfigured" && status !== "unsupported",
  };
}

export function checkButtonLabel(snapshot: AppUpdateSnapshot, language: AppLanguage = "pt-PT"): string {
  return snapshot.status === "up-to-date" || snapshot.status === "error" || snapshot.status === "deferred"
    ? languageText(language, "Verificar novamente", "Check again")
    : languageText(language, "Verificar atualizações", "Check for updates");
}
