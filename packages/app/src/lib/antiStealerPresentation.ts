import type { AntiStealerFindingView, AntiStealerMonitorState, AntiStealerState } from "@cybersafe/shared-types";

export type Tone = "ok" | "info" | "warning" | "danger" | "muted";

/** Os seis estados que a interface distingue. Nenhum deles é "ataque" sem confirmação. */
export type DisplayLevel = "observed" | "inferred" | "suspicious" | "confirmed" | "partial" | "unavailable";

export const LEVEL_META: Record<DisplayLevel, { label: string; tone: Tone; explain: string }> = {
  observed: { label: "Evento observado", tone: "info", explain: "Um programa abriu um ficheiro sensível. Só isto não indica um ataque: muitos programas legítimos fazem o mesmo." },
  inferred: { label: "Comportamento inferido", tone: "warning", explain: "A sequência de ações parece-se com roubo de credenciais. É uma interpretação do Anti-Stealer, ainda sem confirmação de outro motor." },
  suspicious: { label: "Suspeita", tone: "warning", explain: "Vários sinais juntos tornam este comportamento suspeito. Convém verificar o programa." },
  confirmed: { label: "Deteção confirmada", tone: "danger", explain: "Outro motor independente (ClamAV, YARA, base de hashes ou motor nativo) também identificou este executável." },
  partial: { label: "Cobertura parcial", tone: "warning", explain: "Perderam-se eventos durante este período. Pode ter havido acessos que não foram vistos." },
  unavailable: { label: "Monitor indisponível", tone: "muted", explain: "O monitor de acessos não está a funcionar. O Anti-Stealer não consegue observar acessos a credenciais." },
};

export function findingLevel(f: AntiStealerFindingView): DisplayLevel {
  if (f.stage === "confirmed") return "confirmed";
  // Veredicto "suspicious" = comportamento inferido; "likely-stealer" = suspeita forte.
  // Nenhum dos dois chega a "confirmada" sem outro motor.
  if (f.verdict === "likely-stealer") return "suspicious";
  if (f.verdict === "suspicious") return "inferred";
  return "observed";
}

export const MONITOR_META: Record<AntiStealerMonitorState, { label: string; tone: Tone }> = {
  active: { label: "Ativo", tone: "ok" },
  partial: { label: "Ativo, com cobertura parcial", tone: "warning" },
  starting: { label: "A iniciar", tone: "info" },
  stopped: { label: "Parado (proteção desligada)", tone: "muted" },
  disabled: { label: "Desligado nas definições", tone: "warning" },
  unavailable: { label: "Indisponível", tone: "warning" },
  failed: { label: "Falhou", tone: "danger" },
  unsupported: { label: "Não disponível nesta instalação", tone: "muted" },
};

const CATEGORY_LABEL: Record<string, string> = {
  "browser-passwords": "Palavras-passe do browser",
  "browser-cookies": "Cookies de sessão",
  "browser-master-key": "Chave de cifra do browser",
  "crypto-wallet": "Carteira de criptomoedas",
  "messenger-session": "Sessão de mensagens",
  "password-vault": "Cofre de palavras-passe",
  "developer-secrets": "Chaves SSH, cloud ou de pacotes",
  "ftp-client": "Cliente FTP",
};
export const categoryLabel = (c: string) => CATEGORY_LABEL[c] ?? c;

/** Recomendações defensivas. Nunca pedem para apagar dados nem para desligar proteções. */
export function recommendations(f: AntiStealerFindingView): string[] {
  const out: string[] = [];
  const level = findingLevel(f);
  if (level === "observed") return ["Não é preciso fazer nada. Se não reconhece o programa, analise-o na Análise de Segurança."];
  out.push("Analise o executável na Análise de Segurança antes de o voltar a abrir.");
  if (f.categories.some((c) => c.startsWith("browser"))) out.push("Termine as sessões abertas nos sites importantes e mude as palavras-passe a partir de outro dispositivo.");
  if (f.categories.includes("crypto-wallet")) out.push("Se a carteira tem fundos, mova-os para uma carteira nova criada noutro dispositivo.");
  if (f.categories.includes("developer-secrets")) out.push("Revogue e substitua as chaves SSH, tokens de cloud e de registos de pacotes deste computador.");
  if (f.categories.includes("messenger-session")) out.push("Termine as outras sessões nas definições do Telegram, Discord ou Signal.");
  if (f.coverage === "partial") out.push("A cobertura foi parcial: considere que podem ter existido mais acessos do que os mostrados.");
  return out;
}

export function coverageSummary(s: AntiStealerState | null): { level: DisplayLevel | "ok"; text: string } {
  if (!s) return { level: "unavailable", text: "Sem ligação ao serviço." };
  const st = s.monitor.state;
  if (st === "active") return { level: "ok", text: "A observar acessos a armazenamentos de credenciais." };
  if (st === "partial") return { level: "partial", text: s.monitor.detail };
  return { level: "unavailable", text: s.monitor.detail || MONITOR_META[st].label };
}

export function antiStealerMatrixContext(state: AntiStealerState | null, serviceConnected: boolean | null) {
  if (!serviceConnected || !state) {
    return { title: "Sem leitura atual do Anti-Stealer", detail: "O MATRIX precisa de uma leitura do serviço para explicar os acessos observados." };
  }
  const { monitor, eventsObserved, findings } = state;
  const confirmed = findings.filter((finding) => findingLevel(finding) === "confirmed").length;
  const accesses = eventsObserved === 1 ? "1 acesso observado" : `${eventsObserved} acessos observados`;
  const detections = confirmed === 1 ? "1 deteção confirmada" : `${confirmed} deteções confirmadas`;
  const partial = monitor.state === "partial" || monitor.lostEvents > 0 || monitor.queueDropped > 0;
  const title = monitor.state === "active" && partial ? MONITOR_META.partial.label : MONITOR_META[monitor.state].label;
  const lost = monitor.lostEvents === 1 ? "1 evento perdido" : `${monitor.lostEvents} eventos perdidos`;
  const dropped = monitor.queueDropped === 1 ? "1 descartado" : `${monitor.queueDropped} descartados`;
  return {
    title,
    detail: `${accesses} no contador do monitor e ${detections} nos achados disponíveis. ${lost} e ${dropped} por fila cheia. Um acesso isolado pode corresponder a atividade legítima.`,
  };
}
