import { languageText, type AppLanguage, type HardwareSnapshot, type PcState, type ProtectionState } from "@cybersafe/shared-types";
import { loadingCopy, refusedReadingsText, type LoadingStateName } from "./loadingStates";

/**
 * ── PRONTIDÃO DO ARRANQUE ────────────────────────────────────────────────────
 *
 * `lib/loadingStates` responde «que estado é este?». Este módulo responde a uma
 * pergunta diferente e mais estreita: **a moldura pode abrir, e com que facto?**
 *
 * Regras (todas testáveis sem renderer):
 *   · READY exige serviço confirmado E as três leituras obrigatórias recebidas
 *     (proteção, estado do computador, hardware). Um snapshot recebido NÃO é
 *     prova de que todos os sensores opcionais existam nem de que a proteção
 *     esteja ativa — por isso o modelo nunca afirma «proteção ativa».
 *   · O TEMPO nunca produz prontidão. Esgotado o orçamento de apresentação sem
 *     confirmação, o estado é UNKNOWN: sem spinner, sem verde, sem abrir a
 *     moldura sozinho. A entrada em modo limitado é um clique explícito.
 *   · Um facto já confirmado pelo serviço (queda, erro real, recusa) abre a
 *     moldura — é lá que o aviso honesto vive — e nunca espera pelo relógio.
 *   · Proteção desligada não impede a moldura de abrir; também não a torna
 *     «protegida». O estado real fica no painel.
 *
 * Este ficheiro é PURO: não lê relógio, não chama IPC, não guarda estado.
 */

export type BootReadinessName =
  | "INITIALIZING"
  | "READY"
  /** Orçamento de apresentação esgotado sem confirmação. Nunca é prontidão. */
  | "UNKNOWN"
  | "UNAVAILABLE"
  | "ERROR"
  /** O serviço respondeu e recusou rotinas por política (gate de fixture). */
  | "RESTRICTED";

export type BootTone = "neutral" | "ok" | "warn";

/** Que leituras obrigatórias já chegaram. Facto medido, não expectativa. */
export interface BootConfirmed {
  service: boolean;
  protection: boolean;
  pcState: boolean;
  hardware: boolean;
}

export interface BootReadinessInput {
  /** null = ainda sem leitura; false = o serviço confirmou a queda. */
  serviceConnected: boolean | null;
  protection: ProtectionState | null;
  pcState: PcState | null;
  hardware: HardwareSnapshot | null;
  /** Estado já derivado por `deriveLoadingState` — a honestidade não se repete. */
  loadingState: LoadingStateName;
  /** Erro de sincronização já traduzido (nunca um segredo). */
  syncError?: string;
  /** Leituras recusadas por política na última sincronização. */
  syncRecusas?: number;
  /** true quando o orçamento de apresentação esgotou (relógio do App). */
  pastDeadline?: boolean;
}

export interface BootReadiness {
  state: BootReadinessName;
  /** A moldura pode ser desenhada por um facto confirmado. */
  opensShell: boolean;
  /** Só READY afirma prontidão. Nenhum outro estado o faz. */
  claimsReady: boolean;
  /** Indicador de actividade APENAS enquanto se espera sem facto que a desminta. */
  busy: boolean;
  tone: BootTone;
  text: string;
  detail: string;
  /** Limitação que tem de ficar visível na moldura. null = nenhuma. */
  limitation: string | null;
  confirmed: BootConfirmed;
  /** Só UNKNOWN: abrir a moldura é um clique explícito, não um efeito do tempo. */
  canEnterLimited: boolean;
}

export const BOOT_COPY = {
  /** Entrada em modo limitado: fica dito o que NÃO está confirmado. */
  limitedEntry: "Continuar para o painel",
  limitedEntryDetail: "Sem confirmação do serviço. O painel abre em modo limitado.",
  limitedBannerTitle: "Modo limitado — arranque sem confirmação",
  limitedBannerDetail:
    "Continuaste sem confirmação do serviço de proteção. Os dados podem estar incompletos e nada aqui afirma que a proteção esteja a funcionar.",
  ready: "Arranque concluído.",
  readyDetail: "O serviço respondeu e as leituras necessárias chegaram.",
  protectionOff: "A proteção está desligada — o arranque não a ativa; o estado real está no painel.",
  degraded: "O serviço respondeu com componentes limitados; o detalhe está no painel.",
  unknown: "O serviço está a demorar mais do que o habitual.",
  // v0.2.3: o arranque continua a tentar sozinho e abre quando as leituras
  // chegarem; o texto antigo («o tempo de espera terminou») fazia parecer uma
  // falha um serviço que só estava a arrancar devagar. Continua a não afirmar
  // proteção.
  unknownDetail:
    "Continuo a tentar ligar e abro o painel assim que as leituras chegarem. Até lá, não há garantia de que a proteção esteja a funcionar; podes entrar já em modo limitado, com esta limitação visível.",
  unknownPending: "Por confirmar",
  unknownLimitation: "Modo limitado — prontidão não confirmada. Nada aqui afirma que a proteção esteja a funcionar.",
  unavailableLimitation: "Sem serviço confirmado, nenhum estado de proteção é afirmado.",
  errorLimitation: "Houve uma falha real de sincronização: o que está no painel pode estar incompleto.",
  refusedLimitation: "As rotinas desta sessão foram recusadas por política; nada é afirmado sobre a proteção.",
} as const;

const BOOT_COPY_EN = {
  limitedEntry: "Continue to dashboard",
  limitedEntryDetail: "The service is unconfirmed. The dashboard opens in limited mode.",
  limitedBannerTitle: "Limited mode — startup unconfirmed",
  limitedBannerDetail: "You continued without confirmation from the protection service. The data may be incomplete, and protection has not been confirmed.",
  ready: "Startup completed.",
  readyDetail: "The service responded and the required readings arrived.",
  protectionOff: "Protection is off. Starting the app does not turn it on. See the dashboard for the current status.",
  degraded: "The service reported limited components. See the dashboard for details.",
  unknown: "The service is taking longer than usual.",
  unknownDetail: "CyberSafe will keep trying to connect and open the dashboard once readings arrive. Protection is unconfirmed. You can continue in limited mode with this warning visible.",
  unknownPending: "Unconfirmed",
  unknownLimitation: "Limited mode — readiness and protection status are unconfirmed.",
  unavailableLimitation: "Protection status is unknown while the service is unconfirmed.",
  errorLimitation: "Synchronisation failed. The dashboard may be incomplete.",
  refusedLimitation: "Session policy refused the requested readings. Protection status is unknown.",
} satisfies Record<keyof typeof BOOT_COPY, string>;

export function bootCopy(language: AppLanguage) {
  return language === "en" ? BOOT_COPY_EN : BOOT_COPY;
}

/** Fase da moldura no App: arranque, aberta por facto confirmado, ou por clique. */
export type BootPhase = "booting" | "ready" | "limited";

/**
 * O aviso de «modo limitado» descreve a PRONTIDÃO ACTUAL, não um clique antigo.
 *
 * O que está reportado: o relatório da VM QA1 mostra as strings «prontidão não
 * confirmada / arranque em modo limitado» a persistir no painel instalado. Não há
 * logs da VM que mostrem o que o serviço respondeu depois — a sequência
 * «confirmação tardia, fora do orçamento de 20 s» é sustentada por código e por
 * testes desta lane, NÃO CONFIRMADA como explicação daquele episódio.
 *
 * O defeito estrutural que este helper fecha é independente do episódio: a
 * condição era só `bootPhase === "limited"`, e entrar em modo limitado é um
 * clique. Com o serviço confirmado e todas as leituras presentes, o painel
 * continuava a afirmar «sem confirmação do serviço». O aviso tem de seguir o
 * facto, não a história do clique.
 */
export function mostraAvisoDeModoLimitado(bootPhase: BootPhase, readiness: BootReadiness): boolean {
  return bootPhase === "limited" && !readiness.claimsReady;
}

/** Nome legível de cada leitura obrigatória em falta — o ecrã diz QUAL falta. */
const READING_LABELS: Record<keyof BootConfirmed, string> = {
  service: "ligação ao serviço",
  protection: "estado da proteção",
  pcState: "estado do computador",
  hardware: "sensores",
};
const READING_LABELS_EN: Record<keyof BootConfirmed, string> = {
  service: "service connection",
  protection: "protection status",
  pcState: "computer status",
  hardware: "sensors",
};

export function pendingReadings(confirmed: BootConfirmed, language: AppLanguage = "pt-PT"): string {
  const labels = language === "en" ? READING_LABELS_EN : READING_LABELS;
  const nomes = (Object.keys(READING_LABELS) as (keyof BootConfirmed)[])
    .filter((chave) => !confirmed[chave])
    .map((chave) => labels[chave]);
  return nomes.length === 0 ? languageText(language, "nenhuma leitura em falta", "no missing readings") : nomes.join(", ");
}

export function deriveBootReadiness(input: BootReadinessInput, language: AppLanguage = "pt-PT"): BootReadiness {
  const boot = bootCopy(language);
  const loading = loadingCopy(language);
  const confirmed: BootConfirmed = {
    service: input.serviceConnected === true,
    protection: input.protection !== null,
    pcState: input.pcState !== null,
    hardware: input.hardware !== null,
  };
  const recusas =
    typeof input.syncRecusas === "number" && Number.isFinite(input.syncRecusas)
      ? Math.max(0, Math.floor(input.syncRecusas))
      : 0;
  /** Leitura completa = as três leituras obrigatórias + serviço confirmado. */
  const completo = confirmed.service && confirmed.protection && confirmed.pcState && confirmed.hardware;
  /**
   * Erro de sincronização NORMALIZADO aqui, não herdado só do estado vizinho.
   * `deriveLoadingState` devolve READY/DEGRADED quando a proteção existe — o
   * `syncError` só é consultado no ramo sem leitura. Consequência real: com os
   * snapshots completos e um erro pendente, o estado vizinho diria READY. A
   * prontidão do arranque não pode herdar essa cegueira: erro pendente não é
   * pronto, seja qual for o `loadingState` que chega.
   */
  const erroSync = typeof input.syncError === "string" ? input.syncError.trim() : "";

  // 1. Queda confirmada, ou motor parado segundo o serviço. É um facto: abrir a
  //    moldura mostra o aviso real e não deixa um spinner a fingir trabalho.
  if (input.loadingState === "UNAVAILABLE") {
    return {
      state: "UNAVAILABLE",
      opensShell: true,
      claimsReady: false,
      busy: false,
      tone: "warn",
      text: loading.unavailable,
      detail: confirmed.protection
        ? loading.unavailableDetailEngineStopped
        : loading.unavailableDetail,
      limitation: boot.unavailableLimitation,
      confirmed,
      canEnterLimited: false,
    };
  }

  // 2. Falha real de sincronização PENDENTE, mesmo que o estado vizinho já
  //    tenha proteção e diga READY/DEGRADED. Isto vem depois da queda (regra 1)
  //    — uma queda confirmada domina — e antes de qualquer prontidão.
  if (erroSync) {
    return {
      state: "ERROR",
      opensShell: true,
      claimsReady: false,
      busy: false,
      tone: "warn",
      text: loading.errorSync,
      detail: languageText(language, `${erroSync} O painel abre com o aviso visível.`, `${erroSync} The dashboard opens with this warning visible.`),
      limitation: boot.errorLimitation,
      confirmed,
      canEnterLimited: false,
    };
  }

  // 3. Falha real de sincronização já classificada pelo estado vizinho (ex.:
  //    subsistema em erro, sem `syncError` de sync). A repetição já existe no
  //    painel; aqui não se inventa um botão novo nem se fica a girar.
  if (input.loadingState === "ERROR") {
    return {
      state: "ERROR",
      opensShell: true,
      claimsReady: false,
      busy: false,
      tone: "warn",
      text: loading.errorSync,
      detail: loading.errorSync,
      limitation: boot.errorLimitation,
      confirmed,
      canEnterLimited: false,
    };
  }

  // 4. Recusa por política. O serviço respondeu: não é espera nem avaria. Sem a
  //    leitura completa também não é prontidão — mas a moldura abre, porque o
  //    aviso da recusa vive lá e ficar a girar seria falso trabalho.
  if (input.loadingState === "REFUSED" || (recusas > 0 && !completo)) {
    return {
      state: "RESTRICTED",
      opensShell: true,
      claimsReady: false,
      busy: false,
      tone: "neutral",
      text: loading.refused,
      detail: `${refusedReadingsText(recusas, language)} ${loading.refusedDetail}`,
      limitation: boot.refusedLimitation,
      confirmed,
      canEnterLimited: false,
    };
  }

  // 5. Todas as leituras obrigatórias chegaram, sem erro pendente. Único
  //    caminho para READY — e nenhum relógio participa nesta decisão.
  if (completo) {
    const limitation =
      input.protection?.protectionEnabled === false
        ? boot.protectionOff
        : input.loadingState === "DEGRADED"
          ? boot.degraded
          : null;
    return {
      state: "READY",
      opensShell: true,
      claimsReady: true,
      busy: false,
      tone: "ok",
      text: boot.ready,
      detail: boot.readyDetail,
      limitation,
      confirmed,
      canEnterLimited: false,
    };
  }

  // 6. Orçamento esgotado SEM confirmação. O tempo não promove nada a READY:
  //    passa a UNKNOWN, sem spinner e sem abrir a moldura sozinho. A copy diz
  //    o que falta em concreto — se só faltam sensores, não se afirma que a
  //    ligação ao serviço está ausente.
  if (input.pastDeadline === true) {
    const emFalta = pendingReadings(confirmed, language);
    return {
      state: "UNKNOWN",
      opensShell: false,
      claimsReady: false,
      busy: false,
      tone: "neutral",
      text: boot.unknown,
      detail: `${boot.unknownDetail} ${boot.unknownPending}: ${emFalta}.`,
      limitation: `${boot.unknownLimitation} ${boot.unknownPending}: ${emFalta}.`,
      confirmed,
      canEnterLimited: true,
    };
  }

  // 6. À espera, dentro do orçamento e sem facto que desminta a espera.
  return {
    state: "INITIALIZING",
    opensShell: false,
    claimsReady: false,
    busy: true,
    tone: "neutral",
    text: loading.initializing,
    detail: loading.initializingDetail,
    limitation: null,
    confirmed,
    canEnterLimited: false,
  };
}

/** Limited UI becomes normal only on the same complete readiness proof. */
export function limitedSessionNowReady(phase: BootPhase, readiness: Pick<BootReadiness, "claimsReady">): boolean {
  return phase === "limited" && readiness.claimsReady;
}
