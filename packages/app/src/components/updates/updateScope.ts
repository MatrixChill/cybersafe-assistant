import { languageText, type AppLanguage, type AppUpdateStatus } from "@cybersafe/shared-types";

/**
 * TP-AUTO-03 · âmbito das ATUALIZAÇÕES: programa, definições ClamAV e regras
 * YARA/HashDB são operações DIFERENTES. Este módulo é descritivo e puro:
 *  - só o programa tem estado neste painel (AppUpdateSnapshot);
 *  - definições/regras não são verificadas nem atualizadas aqui;
 *  - não se afirma "assinatura verificada": o máximo é o que o snapshot diz
 *    (`canInstall` = verificações do atualizador concluídas), sem repetir a
 *    verificação nem inventar um check.
 */

export type EstadoTipo = "medido" | "nao-configurado" | "indisponivel" | "desconhecido" | "nao-apresentado";

export interface TipoAtualizacao {
  id: "programa" | "clamav" | "yara-hashdb";
  titulo: string;
  estado: EstadoTipo;
  texto: string;
  beneficios: string;
  riscos: string;
  preservacao: string;
}

export interface SnapshotPrograma {
  channel?: "stable" | "preview";
  status?: string | null;
  installed?: { version?: string | null; build?: string | null } | null;
  canInstall?: boolean | null;
}

export interface AmbitoAtualizacoes {
  nota: string;
  tipos: TipoAtualizacao[];
  verificacao: string;
  avisos: string[];
}

const STATUS_PT: Record<AppUpdateStatus, string> = {
  unconfigured: "não configurado",
  unsupported: "não suportado neste ambiente",
  idle: "sem operação em curso",
  checking: "a verificar",
  "up-to-date": "já atualizado",
  available: "atualização disponível",
  downloading: "a transferir",
  verifying: "a verificar integridade",
  downloaded: "transferida, por instalar",
  deferred: "adiada",
  installing: "a instalar",
  error: "erro na última operação",
};

const STATUS_EN: Record<AppUpdateStatus, string> = {
  unconfigured: "not configured",
  unsupported: "unsupported in this environment",
  idle: "idle",
  checking: "checking",
  "up-to-date": "up to date",
  available: "update available",
  downloading: "downloading",
  verifying: "verifying integrity",
  downloaded: "downloaded, ready to install",
  deferred: "deferred",
  installing: "installing",
  error: "the last operation failed",
};

export function buildAmbitoAtualizacoes(
  { bridgeAvailable, snapshot }: { bridgeAvailable: boolean; snapshot: SnapshotPrograma | null },
  language: AppLanguage = "pt-PT",
): AmbitoAtualizacoes {
  const text = (pt: string, en: string) => languageText(language, pt, en);
  const statusLabels = language === "en" ? STATUS_EN : STATUS_PT;
  const versao = snapshot?.installed?.version ? `${text("versão", "version")} ${snapshot.installed.version}` : null;
  const build = snapshot?.installed?.build ? `build ${snapshot.installed.build}` : null;
  const status = snapshot?.status;
  const statusLabel = status && Object.hasOwn(statusLabels, status)
    ? statusLabels[status as AppUpdateStatus]
    : text("estado desconhecido", "unknown status");
  // Sem ponte é INDISPONÍVEL; sem snapshot é DESCONHECIDO. Só o snapshot com
  // status 'unconfigured' prova não-configurado.
  const estadoPrograma: EstadoTipo = !bridgeAvailable
    ? "indisponivel"
    : !snapshot
      ? "desconhecido"
      : snapshot.status === "unconfigured"
        ? "nao-configurado"
        : snapshot.status === "unsupported" ? "indisponivel" : "medido";
  const textoPrograma = !bridgeAvailable
    ? text("O atualizador está indisponível nesta janela.", "The updater is unavailable in this window.")
    : !snapshot
      ? text("O estado do atualizador está indisponível.", "The updater status is unavailable.")
      : snapshot.status === "unconfigured"
        ? text("O atualizador da aplicação não está configurado neste ambiente.", "The application updater is not configured in this environment.")
        : [statusLabel, versao, build].filter(Boolean).join(" · ");

  const verificacao = snapshot && snapshot.canInstall === true
    ? bridgeAvailable
      ? text(
        "O atualizador concluiu as verificações exigidas para este canal. Esta vista não indica o estado individual da assinatura Authenticode. O launcher revalida os ficheiros antes de abrir a instalação interativa.",
        "The updater completed the checks required by this channel. This view does not show the individual Authenticode status. The launcher checks the files again before opening the interactive installer.",
      )
      : text(
        "O último estado registado indica verificações concluídas. O estado atual está indisponível nesta janela.",
        "The last recorded status shows completed checks. The current status is unavailable in this window.",
      )
    : text("A conclusão das verificações não está confirmada.", "Completion of the checks has not been confirmed.");

  return {
    nota: text(
      "Este painel trata da atualização do CyberSafe. As definições do ClamAV e as regras YARA/HashDB são verificadas e atualizadas separadamente.",
      "This panel covers updates to CyberSafe. ClamAV definitions and YARA/HashDB rules are checked and updated separately.",
    ),
    tipos: [
      {
        id: "programa",
        titulo: text("Programa CyberSafe", "CyberSafe application"),
        estado: estadoPrograma,
        texto: textoPrograma,
        beneficios: text("Correções, melhorias de segurança e novas funcionalidades.", "Fixes, security improvements and new features."),
        riscos: text("A instalação pode exigir um reinício. O atualizador recusa artefactos inválidos.", "Installation may require a restart. The updater rejects invalid artifacts."),
        preservacao: text("Consultar este painel não altera dados nem preferências.", "Viewing this panel leaves data and preferences intact."),
      },
      {
        id: "clamav",
        titulo: text("Definições ClamAV", "ClamAV definitions"),
        estado: "nao-apresentado",
        texto: text("A verificação e a atualização são feitas separadamente.", "Checks and updates are handled separately."),
        beneficios: text("Bases mais recentes ampliam a capacidade de deteção.", "Newer definitions extend detection coverage."),
        riscos: text("Bases desatualizadas limitam a deteção. A origem e o tamanho das bases não são confirmados aqui.", "Outdated definitions limit detection. This panel does not verify the source or size of the databases."),
        preservacao: text("A atualização preserva os ficheiros do utilizador e as configurações.", "Updating definitions preserves user files and settings."),
      },
      {
        id: "yara-hashdb",
        titulo: text("Regras YARA / HashDB", "YARA / HashDB rules"),
        estado: "nao-apresentado",
        texto: text("A verificação e a atualização são feitas separadamente.", "Checks and updates are handled separately."),
        beneficios: text("Regras e hashes mais recentes melhoram a identificação de amostras conhecidas.", "Newer rules and hashes improve identification of known samples."),
        riscos: text("Uma atualização parcial pode deixar componentes desatualizados. A cobertura e a eficácia não são verificadas aqui.", "A partial update may leave components outdated. This panel does not verify coverage or effectiveness."),
        preservacao: text("A atualização de regras e hashes preserva os dados do utilizador.", "Updating rules and hashes preserves user data."),
      },
    ],
    verificacao,
    avisos: [
      text("O atualizador do programa não verifica automaticamente as definições nem as regras.", "The application updater does not automatically check definitions or rules."),
      text("A consulta de atualizações pode ser automática ou iniciada no botão de verificação.", "Update checks can run automatically or be started with the check button."),
    ],
  };
}
