/**
 * Tradução, no momento da apresentação, das frases que o processo principal
 * devolve em `OptimizeNowStep.detail`. O processo principal continua a falar
 * PT-PT (contrato estável e testado); aqui só se troca o texto mostrado.
 * Uma frase desconhecida (por exemplo, a mensagem de um erro do sistema)
 * fica tal como chegou.
 */
const EXACT: Record<string, string> = {
  "Não autorizado nas definições de otimização.": "Not allowed in the optimisation settings.",
  "Já foi feito nas últimas 24 horas.": "Already done in the last 24 hours.",
  "O computador está a ser usado; fica para quando estiver parado.": "The computer is in use; this waits until it is idle.",
  "Há muito pouco para limpar.": "There is very little to clean up.",
  "Ficheiros movidos para a Reciclagem. O espaço só fica livre quando a esvaziares.": "Files moved to the Recycle Bin. The space is only freed when you empty it.",
  "Nenhum ficheiro pôde ser movido (provavelmente em uso).": "No file could be moved (probably in use).",
  "Falha na limpeza.": "Cleanup failed.",
  "Planos de energia não suportados neste sistema.": "Power plans are not supported on this system.",
  "power-profiles-daemon não está disponível.": "power-profiles-daemon is not available.",
  "Não foi possível ler o plano ativo.": "Could not read the active plan.",
  "Em bateria: passou para Equilibrado. O plano anterior volta quando ligares à corrente.": "On battery: switched to Balanced. The previous plan comes back when you plug in.",
  "Mudaste de plano entretanto; a tua escolha mantém-se.": "You changed plan in the meantime; your choice is kept.",
  "O plano anterior já não existe.": "The previous plan no longer exists.",
  "De volta à corrente: plano anterior reposto.": "Back on mains power: previous plan restored.",
  "O plano atual já é adequado à bateria.": "The current plan is already suited to battery.",
  "Ligado à corrente: não há motivo para mudar de plano.": "Plugged in: no reason to change plan.",
  "Falha ao mudar de plano.": "Could not change plan.",
};

const PATTERNS: Array<[RegExp, (m: RegExpMatchArray) => string]> = [
  [/^As últimas verificações encontraram pouco; a próxima é daqui a até (\d+) dias\.$/, (m) => `Recent checks found little; the next one is in up to ${m[1]} days.`],
];

export function optimizeDetailText(detail: string, language: "pt-PT" | "en"): string {
  if (language !== "en") return detail;
  const exact = EXACT[detail];
  if (exact) return exact;
  for (const [re, fn] of PATTERNS) {
    const m = detail.match(re);
    if (m) return fn(m);
  }
  return detail;
}
