/**
 * Tradução EN do diagnóstico de processos, aplicada só na apresentação.
 * O gerador (`processIntelligence.ts`) mantém o texto PT, que também segue
 * como contexto para a MATRIX; uma frase sem entrada fica no original.
 */
import type { AppLanguage } from "@cybersafe/shared-types";

const EN: Record<string, string> = {
  "A recolher dados. Ainda não há uma amostra confirmada.": "Collecting data. There is no confirmed sample yet.",
  "Sem amostra recente dos processos; atualizar a lista para obter diagnóstico.": "No recent process sample; refresh the list to get a diagnosis.",
  "Há processos sem instante de início: sem identidade estável não há tendência (o PID pode ser reutilizado).": "Some processes have no start time: without a stable identity there is no trend (the PID may be reused).",
  "Medições a acumular — ainda não há histórico suficiente: são necessárias 3 amostras da mesma instância ao longo de 30 s. Se persistir, é preciso verificar a continuidade das leituras e da identidade.": "Measurements accumulating: there is not enough history yet. 3 samples of the same instance over 30 s are needed. If this persists, check that readings and identity are continuous.",
  "Working Set não é memória privada ou exclusiva. A soma dos processos não explica toda a RAM.": "Working Set is not private or exclusive memory. The sum of processes does not account for all RAM.",
  "Uma subida não prova fuga de memória. CPU global e RAM são leituras independentes da lista de processos.": "A rise does not prove a memory leak. Overall CPU and RAM are readings independent of the process list.",
  "Amostras registadas à receção; a fonte de processos não publica o instante exato de medição.": "Samples are timestamped on receipt; the process source does not publish the exact measurement time.",
  "Sem amostra recente de processos; atualizar para obter diagnóstico.": "No recent process sample; refresh to get a diagnosis.",
  "Processos sem instante de início não têm tendência: o PID pode ser reutilizado.": "Processes without a start time have no trend: the PID may be reused.",
  "Informação insuficiente sobre os consumidores atuais.": "Not enough information about current consumers.",
  "Guardar o trabalho antes de fechar normalmente uma aplicação que já não seja necessária.": "Save your work before closing, in the normal way, an app you no longer need.",
  "Não encerrar processos críticos ou protegidos do Windows. Observar mais amostras antes de concluir.": "Do not end critical or protected Windows processes. Observe more samples before drawing conclusions.",
  "Existem processos protegidos na medição; não se recomenda terminá-los.": "The measurement includes protected processes; ending them is not recommended.",
};

export function diagnosticoTexto(texto: string, language: AppLanguage): string {
  if (language !== "en") return texto;
  const exato = EN[texto];
  if (exato) return exato;
  const maior = /^Maior Working Set observado: (.*), (\d+) MB\.$/u.exec(texto);
  if (maior) return `Largest Working Set observed: ${maior[1]}, ${maior[2]} MB.`;
  const resumo = /^Diagnóstico com (\d+) (?:tendência medida|tendências medidas)(?:, última amostra há (\d+) s)?\.$/u.exec(texto);
  if (resumo) {
    const n = Number(resumo[1]);
    return `Diagnosis with ${n} measured ${n === 1 ? "trend" : "trends"}${resumo[2] ? `, last sample ${resumo[2]} s ago` : ""}.`;
  }
  return texto;
}
