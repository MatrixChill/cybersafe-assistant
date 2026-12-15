/**
 * Tradução EN das explicações do PC Center, aplicada só na apresentação.
 *
 * Os geradores (`explanations.ts`, `processExplanations.ts`) continuam em PT
 * porque os seus contratos e testes verificam esse texto (por exemplo, que
 * nenhuma frase associa um processo a malware). Esta tabela traduz o resultado
 * frase a frase; uma frase sem entrada fica no original em vez de ser inventada.
 */
import type { AppLanguage } from "@cybersafe/shared-types";

const EN: Record<string, string> = {
  "snapshot de hardware do serviço": "service hardware snapshot",
  "sem timestamp no snapshot": "no timestamp in the snapshot",
  "última leitura guardada; não é medição atual": "last saved reading; not a current measurement",
  "leitura ainda a ser recolhida": "reading still being collected",
  "Uso de CPU": "CPU usage",
  "sem leitura atual nem recente": "no current or recent reading",
  "Temperatura da CPU": "CPU temperature",
  "sensor da CPU não reportou temperatura": "the CPU sensor did not report a temperature",
  "GPU · núcleo": "GPU · core",
  "GPU · hotspot": "GPU · hotspot",
  "GPU · memory junction": "GPU · memory junction",
  "sem leitura da GPU nesta captura — a placa pode existir; a leitura ainda não chegou": "no GPU reading in this capture. The card may exist; the reading has not arrived yet",
  "GPU · VRAM usada": "GPU · VRAM used",
  "sem leitura da GPU nesta captura": "no GPU reading in this capture",
  "fonte não declarada no snapshot": "source not declared in the snapshot",
  "o sistema não reportou nenhum controlador gráfico": "the system did not report any graphics controller",
  "leitura da GPU ainda não chegou": "the GPU reading has not arrived yet",
  "sensor da GPU não reportou temperatura": "the GPU sensor did not report a temperature",
  "este driver/GPU não expõe hotspot": "this driver/GPU does not expose hotspot",
  "este driver/GPU não expõe memory junction": "this driver/GPU does not expose memory junction",
  "VRAM não lida": "VRAM not read",
  "Uso de RAM": "RAM usage",
  "estado não confirmado (snapshot legado)": "status not confirmed (legacy snapshot)",
  "Rede · receção/envio": "Network · received/sent",
  "primeira leitura ainda a decorrer": "first reading still in progress",
  "sem leitura": "no reading",
  "Uso do disco principal": "Main disk usage",
  "sem leitura de capacidade": "no capacity reading",
  "sem bateria": "no battery",
  "Bateria": "Battery",
  "Consumo elevado não é, por si, sinal de infeção; é uma medição, não um diagnóstico.": "High usage is not, by itself, a sign of infection; it is a measurement, not a diagnosis.",
  "Nenhum conteúdo desta vista é enviado para fora do computador.": "Nothing in this view is sent off the computer.",
  "A CPU está com carga elevada nesta captura; a vista não identifica a causa.": "The CPU is under high load in this capture; this view does not identify the cause.",
  "pode ser trabalho intencional (compilação, jogos, atualizações)": "it may be intended work (compiling, games, updates)",
  "uma captura isolada não mostra duração nem tendência": "a single capture shows neither duration nor trend",
  "Abrir a vista Processos para ver o que consome; esta vista não termina nada.": "Open the Processes view to see what is using it; this view does not end anything.",
  "GPU · diferença hotspot − núcleo": "GPU · hotspot − core difference",
  "aritmética sobre duas leituras medidas": "arithmetic on two measured readings",
  "derivado; sem timestamp próprio": "derived; no timestamp of its own",
  "Diferença hotspot−núcleo elevada nesta captura. Sem carga, duração e tendência não se conclui causa; não é diagnóstico de ventilação.": "High hotspot−core difference in this capture. Without load, duration and trend no cause can be concluded; this is not a cooling diagnosis.",
  "Uma leitura em cache descreve um instante anterior ao atual.": "A cached reading describes an earlier moment, not the present.",
  "Recolher nova leitura; nada no sistema é alterado.": "Take a new reading; nothing on the system is changed.",
  "Esta vista explica e recomenda; não altera definições, serviços ou ficheiros.": "This view explains and recommends; it does not change settings, services or files.",
  "Nenhuma ação de sistema é tomada por esta vista.": "This view takes no system action.",
  "Fechar aplicações pode perder trabalho não guardado e nunca deve incluir processos do sistema.": "Closing apps can lose unsaved work and must never include system processes.",
  "Não garantida: guardar trabalho antes e fechar pela própria UI da aplicação.": "Not guaranteed: save your work first and close through the app's own interface.",
  "Alterar o perfil de ventoinhas não é observação: muda configuração, ruído e comportamento térmico.": "Changing the fan profile is not observation: it changes configuration, noise and thermal behaviour.",
  "Repor o perfil anterior no utilitário do fabricante.": "Restore the previous profile in the manufacturer's utility.",
  "Sem leituras medidas nesta captura: as explicações ficam vazias em vez de inventar.": "No measured readings in this capture: the explanations stay empty rather than invent anything.",
  "MATRIX é uma opção consentida e não está ativa; nada é enviado sem consentimento explícito.": "MATRIX is an opt-in option and is not active; nothing is sent without explicit consent.",
  "Esta secção não integra o assistente; não afirma o estado do provider no produto e não envia contexto.": "This section does not include the assistant; it makes no claim about the provider's status and sends no context.",
  "Estas explicações descrevem o que foi medido; não identificam intenção nem reputação do processo.": "These explanations describe what was measured; they do not identify the process's intent or reputation.",
  "Esta vista não encerra processos nem altera prioridades. Nenhuma ação é executada a partir daqui.": "This view does not end processes or change priorities. No action is run from here.",
  "Encerrar um processo pode perder trabalho não guardado e interromper serviços.": "Ending a process can lose unsaved work and interrupt services.",
  "Não garantida: guardar primeiro; reabrir a aplicação não recupera o estado perdido.": "Not guaranteed: save first; reopening the app does not recover lost state.",
  "Esta vista é só explicativa; não encerra, não suspende e não altera prioridades.": "This view only explains; it does not end, suspend or change priorities.",
  "Nenhuma alteração é feita.": "No change is made.",
  "MATRIX é uma opção consentida e futura; não está ligada e nada é enviado sem consentimento explícito.": "MATRIX is a future opt-in option; it is not connected and nothing is sent without explicit consent.",
  "Sem processo selecionado ou sem identidade medida (nome+PID).": "No process selected, or no measured identity (name+PID).",
  "Processo pai": "Parent process",
  "PID do pai não medido": "parent PID not measured",
  "CPU": "CPU",
  "RAM": "RAM",
  "Início": "Start",
  "Caminho": "Path",
  "sem leitura de CPU nesta amostra": "no CPU reading in this sample",
  "sem leitura de memória nesta amostra": "no memory reading in this sample",
  "instante inválido ou no futuro": "invalid or future time",
  "caminho não publicado": "path not published",
  "Assinatura/editor não é apresentada nesta secção; não se infere identidade.": "Signature/publisher is not shown in this section; no identity is inferred.",
  // Valores de certeza, risco e estado.
  medido: "measured",
  cache: "cache",
  inferido: "inferred",
  hipotese: "hypothesis",
  desconhecido: "unknown",
  baixo: "low",
  medio: "medium",
  alto: "high",
};

export function explicacaoTexto(texto: string, language: AppLanguage): string {
  if (language !== "en") return texto;
  const exato = EN[texto];
  if (exato) return exato;
  const inicio = /^(.*) · há (\d+) min$/u.exec(texto);
  if (inicio) return `${inicio[1]} · ${inicio[2]} min ago`;
  return texto;
}
