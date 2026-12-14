import { useAppLanguage } from "../contexts/AppLanguageContext";
import { languageText, type AppLanguage } from "@cybersafe/shared-types";
import { prepareIndividualTermination, confirmIndividualTermination, podeOferecerTerminacaoImediata } from "../lib/individualProcessTermination";
import SelectedProcessExplanations from "@/components/pccenter/SelectedProcessExplanations";
import { Fragment, useCallback, useEffect, useReducer, useRef, useState } from "react";
import ProcessIntelligencePanel from "../components/ProcessIntelligencePanel";
import type { ProcessDiagnostic } from "../lib/processIntelligence";
import { Activity, Shield, CircleStop, Cpu, HardDrive, AlertTriangle, AlertCircle, HelpCircle, Search, RefreshCw, X } from "lucide-react";
import type { ProcessSnapshot, ProcessAnalysisResult, ProcessKillResult, ProcessEnumerationTruth } from "@cybersafe/shared-types";
// WS-4: a orientação do processo é pura e vive em shared-types, porque o app
// só pode importar de lá.
import { buildProcessGuidance, isProtectedProcess } from "@cybersafe/shared-types";
// HORA 2: os factos do painel de detalhe (pai/filhos por ppid da lista atual,
// join de conexoes por processPid, falta de dado escrita por extenso).
import {
  buildProcessDetailFacts,
  connectionsForPid,
  formatConnectionLine,
  sameInstance,
  type DetailConnections,
  type ProcessInstance,
} from "../lib/processDetail";
// Import relativo de propósito: o alias `@/lib` só existe no Vite, e sem isto a
// página não é carregável por `tsx --test` — foi por isso que nenhum teste deste
// ficheiro conseguiu jamais renderizar o modal (o defeito de identificação vive
// aqui desde a primeira versão).
import { cn } from "../lib/utils";
import {
  avisoDeEnumeracao,
  estadoDaListaDeProcessos,
  listaDesactualizada,
  rotuloDaLinhaAntiga,
  rotuloDoEstadoDaLista,
} from "../lib/processListState";
import {
  KILL_UNAVAILABLE_ERROR,
  pidsConfirmedGone,
  PROCESSES_POLL_MS,
  processRecommendationMeta,
  runKillRequest,
  type KillRequestGate,
  withoutPids,
  type KillOutcome,
} from "../lib/processActions";

type SortKey = "cpu" | "mem" | "name";

/**
 * Ordem estável. Comparar apenas pela métrica deixava a lista saltar sob o
 * cursor a cada refresh: dois processos com o mesmo CPU (ou 0, o caso normal
 * quando a enumeração ainda não mediu) ficavam empatados e a ordem do empate
 * dependia da ordem de entrada do snapshot. Nome + PID desempateiam de forma
 * determinística — o desenho não muda, o salto é que acaba.
 */
export function sortProcesses(list: ProcessSnapshot[], sortBy: SortKey): ProcessSnapshot[] {
  return [...list].sort((a, b) => {
    if (sortBy === "cpu" && a.cpu !== b.cpu) return b.cpu - a.cpu;
    if (sortBy === "mem" && a.memoryMb !== b.memoryMb) return b.memoryMb - a.memoryMb;
    const byName = a.name.localeCompare(b.name);
    if (byName !== 0) return byName;
    return a.pid - b.pid;
  });
}

export interface KillSequenceDeps {
  pid: number;
  kill: (pid: number) => Promise<ProcessKillResult>;
  /** Snapshot autoritativo do App. Já é tolerante a falha por si — não se engole aqui nada. */
  refresh: () => Promise<unknown> | void;
  /** Entrega o desfecho ao ecrã (aviso). */
  onOutcome: (outcome: KillOutcome) => void;
  /** Fecha o overlay/isKilling. */
  onFinish: () => void;
  timeoutMs?: number;
  /**
   * Guarda síncrona do fluxo. Obrigatória em produção (é o que garante
   * 1 confirmação = 1 request); opcional aqui só para os testes antigos
   * puderem chamar sem a montar.
   */
  gate?: KillRequestGate;
}

/**
 * Sequência do kill. A ordem é o bug: o overlay escuro (que cobre e escurece
 * toda a área principal) fechava no `finally`, **depois** de `await` do
 * refetch — e esse refetch é o `fetchSnapshot` completo do App, com
 * `getProcesses` a enumerar o SO outra vez. Resultado: ecrã preto durante o
 * kill (até 15 s de prazo) MAIS uma enumeração por cima, com o processo já
 * morto.
 *
 * Aqui o overlay fecha assim que o kill é terminal e o refetch autoritativo
 * continua em segundo plano: a UI resolve cedo, os dados corrigem-se a seguir.
 *
 * É agora uma delegação fina a `runKillRequest`, que é onde vive a guarda de
 * duplo envio. Houve um momento em que esta função ficava fora do caminho real
 * (a página chamava `runKillProcess` direto) e os testes continuavam a cobri-la
 * — ou seja, testes a cobrir código morto. Delegar deixa UM caminho só, e os
 * testes existentes continuam a cobrir o que a página faz.
 */
export async function runKillSequence(deps: KillSequenceDeps): Promise<KillOutcome> {
  return runKillRequest({
    pid: deps.pid,
    kill: deps.kill,
    refresh: deps.refresh,
    onOutcome: deps.onOutcome,
    onFinish: deps.onFinish,
    timeoutMs: deps.timeoutMs,
    // Guarda por defeito para as chamadas sem `gate` (testes antigos). É
    // descartada a cada chamada, logo não barra chamadas seguidas — é o
    // `killRequestGate` partilhado da página que garante 1 = 1.
    gate: deps.gate ?? { inFlight: false },
  });
}

/** Legacy tree termination remains denied; only the pinned individual protocol is used. */
export const QUERY_MODE_BADGE = "Terminação individual limitada — aplicações comuns elegíveis; sujeita a confirmação";

interface TaskManagerPageProps {
  processes: ProcessSnapshot[];
  diagnostic?: ProcessDiagnostic;
  onExplainProcess?: (pid?: number, startedAt?: string | null) => void;
  /**
   * Refetch autoritativo da LISTA (dono do estado é o App). É o caminho
   * só-processos: um `getProcesses`, nunca o snapshot completo de 7 tópicos —
   * que mede 720–1085 ms contra os 0–1 ms dos outros seis.
   */
  onRefreshProcesses?: () => Promise<void> | void;
  /**
   * Estado da ligação ao serviço. `null` = ainda desconhecido.
   * Sem isto a página não consegue distinguir "não há processos" de
   * "não houve resposta" — e dizia a primeira quando só tinha a segunda.
   */
  serviceConnected?: boolean | null;
  /** Instante da última leitura VÁLIDA do snapshot; `null` = nunca houve. */
  processesObservedAt?: number | null;
  /**
   * O que o serviço afirma sobre a enumeração (P1-PROCESS-TRUTH). Sem isto a
   * página tem de adivinhar pela contagem de linhas — e uma enumeração que
   * rebentou chega com zero linhas, exatamente como «não há processos».
   */
  processTruth?: ProcessEnumerationTruth | null;
  /** Um pedido da lista está em voo agora. */
  aEnumerar?: boolean;
}

/**
 * HOTFIX P0 — o alvo do kill é CONGELADO no clique.
 *
 * Bug reproduzido: o modal derivava o alvo da lista viva
 * (`processes.find(p => p.pid === killingPid)`). O Notepad moderno é um MSIX
 * App Execution Alias (stub + processo real com o mesmo timestamp); quando o
 * stub morria, o serviço tombstoneava esse PID e a lista deixava de o conter →
 * `killTarget` passava a `null`, o modal desaparecia em silêncio com
 * `killingPid` definido, e o clique seguinte no mesmo PID fazia `setKillingPid`
 * com o mesmo número → bailout por Object.is, sem re-render, sem kill enviado.
 * A ordem/refresh passa a ser IRRELEVANTE para o alvo: o alvo é um valor.
 */
export interface KillTarget {
  pid: number;
  name: string;
  user?: string;
  memoryMb: number;
  startedAt?: string;
}

export type KillSource = "filtered" | "unfiltered";

export interface KillState {
  target: KillTarget | null;
  /** Incrementado pelo reducer a cada seleção; identidade da ação para o trace. */
  actionId: number;
  source: KillSource;
}

export const initialKillState: KillState = { target: null, actionId: 0, source: "unfiltered" };

export type KillEvent =
  | { type: "select"; target: KillTarget; source: KillSource }
  | { type: "clear" }
  /** Limpa só se a seleção corrente for a desta ação (kills concorrentes). */
  | { type: "clearStale"; actionId: number };

/** Reducer puro: é a única coisa que decide quem é o alvo, e é testável sem DOM. */
export function killReducer(state: KillState, event: KillEvent): KillState {
  switch (event.type) {
    case "select":
      return { target: event.target, actionId: state.actionId + 1, source: event.source };
    case "clear":
      return { target: null, actionId: state.actionId, source: state.source };
    case "clearStale":
      return state.actionId === event.actionId ? { ...state, target: null } : state;
  }
}

/**
 * Normaliza no boundary. `ProcessSnapshot` declara `memoryMb: number`, mas o
 * valor atravessa JSON e o tipo não vale nada no runtime — e o JSX do modal
 * chamava `target.memoryMb.toFixed(0)`, que com `undefined` é um TypeError em
 * render. Aqui o alvo passa a ser sempre dados seguros; o modal deixa de ter de
 * confiar em quem o chamou.
 */
export function freezeKillTarget(p: ProcessSnapshot): KillTarget {
  const pid = Number.isFinite(Number(p?.pid)) ? Number(p.pid) : 0;
  return {
    pid,
    name: p?.name == null ? "" : String(p.name),
    user: typeof p?.user === "string" && p.user.length > 0 ? p.user : undefined,
    memoryMb: Number.isFinite(p?.memoryMb) ? Number(p.memoryMb) : 0,
  };
}

/**
 * Formatação segura: nunca chamar métodos sobre um valor que pode não ser
 * número. `null`/`undefined`/`NaN` são "sem leitura" (`n/d`) e não zero — zero
 * MB seria uma leitura falsa. A normalização do alvo (freezeKillTarget) é que
 * decide o valor canónico; isto é só a última linha de defesa do JSX.
 */
export function formatMemoryMb(value: number | null | undefined): string {
  return typeof value === "number" && Number.isFinite(value) ? value.toFixed(0) : "n/d";
}

/** Mesma razão para o CPU — a ROW também chamava .toFixed(1) direto no snapshot. */
export function formatCpu(value: number | null | undefined): string {
  return typeof value === "number" && Number.isFinite(value) ? value.toFixed(1) : "n/d";
}

/**
 * Limpa o alvo só se a seleção corrente ainda for a deste kill. Sem isto, um
 * kill em curso (até 12 s) que termine depois de o utilizador ter escolhido
 * outra linha apagava a escolha nova — o modal sumia sem aviso nem IPC.
 */
export function killStaleGuard(state: KillState, startedActionId: number): KillState {
  return state.actionId === startedActionId ? killReducer(state, { type: "clear" }) : state;
}

/** De onde veio o pedido — só para o trace, nunca para decidir o alvo. */
export function killSourceFor(searchTerm: string): KillSource {
  return searchTerm.trim().length > 0 ? "filtered" : "unfiltered";
}

/**
 * Traço de diagnóstico TEMPORÁRIO do hotfix. `DEV_TRACE` é falso em produção
 * (o Vite define `import.meta.env.PROD` no build) e também falso fora do Vite,
 * por ex. em `tsx --test`. Não escreve em ficheiro nem fala com o serviço; um
 * `console.log` por EVENTO (nunca por render). Para remover: apagar esta
 * constante, o `trace()` e as suas quatro chamadas.
 */
const DEV_TRACE = !(import.meta as unknown as { env?: { PROD?: boolean } }).env?.PROD;
export const TM_KILL_TRACE_ENABLED = DEV_TRACE;

interface KillTraceFields {
  actionId: number;
  source: KillSource;
  rowPid?: number;
  rowName?: string;
  /** Valor BRUTO e tipo do que veio do serviço — foi isto que rebentou o render. */
  rowMemoryMb?: unknown;
  rowMemoryMbType?: string;
  selectedPid?: number;
  selectedName?: string;
  modalPid?: number | null;
  handlerPid?: number | null;
  isKilling?: boolean;
  ok?: boolean;
  status?: string;
  message?: string | null;
  listContainsPidAfter?: boolean;
}

export function traceKill(event: string, fields: KillTraceFields): void {
  if (!DEV_TRACE) return;
  console.log("[TM-KILL]", { event, ...fields });
}

export default function TaskManagerPage({
  processes,
  onRefreshProcesses,
  diagnostic,
  onExplainProcess,
  serviceConnected = null,
  processesObservedAt = null,
  processTruth = null,
  aEnumerar = false,
}: TaskManagerPageProps) {
  const { language, text } = useAppLanguage();
  const [searchTerm, setSearchTerm] = useState("");
  const [sortBy, setSortBy] = useState<"cpu" | "mem" | "name">("cpu");
  const [analyzingPid, setAnalyzingPid] = useState<number | null>(null);
  const [analysisResult, setAnalysisResult] = useState<ProcessAnalysisResult | null>(null);
  // Fonte única do badge (ver `processActions.ts`): "inconclusivo" nunca pode
  // cair no ramo verde do "safe".
  const recommendationMeta = processRecommendationMeta(analysisResult?.recommendation);
  const [isKilling, setIsKilling] = useState(false);
  /**
   * Guarda SÍNCRONA do pedido de kill, à parte do `isKilling` acima.
   *
   * `isKilling` vive no estado do React, e o estado só chega ao botão no
   * re-render seguinte. Dois cliques no MESMO turno passam ambos pelo botão
   * ainda habilitado e cada um despacha um pedido de kill. O `ref` não tem
   * essa latência: escreve-se e lê-se no mesmo instante.
   *
   * `isKilling` continua a existir e o `disabled` continua no botão: são a
   * segunda camada e o que o utilizador VÊ. Este ref é o que garante.
   */
  const killRequestGate = useRef<KillRequestGate>({ inFlight: false });
  /**
   * SIGKILL não é um segundo clique no mesmo pedido: é outra operação.
   * `forcaDisponivel` vem do serviço (`prepared.modes`) — em Windows é `false`
   * e a escalada não aparece sequer. Ref, não estado: o handler de confirmação
   * lê o valor no instante do desfecho, e estado lido em closure podia ser o de
   * um render anterior. `forcaOferecida` é estado porque é o que o botão mostra.
   */
  const forcaDisponivel = useRef(false);
  const [forcaOferecida, setForcaOferecida] = useState(false);
  /** Aviso da última tentativa de kill — mostrado fora do overlay (que fecha sempre). */
  const [killNotice, setKillNotice] = useState<{ message: string; ok: boolean } | null>(null);
  /** Aviso da última análise de processo — mesmo padrão que o killNotice. */
  const [analyzeNotice, setAnalyzeNotice] = useState<{ message: string; ok: boolean } | null>(null);

  /** Alvo congelado no clique + ação corrente. Nada disto vem da lista. */
  const [kill, setKill] = useReducer(killReducer, initialKillState);
  const { target: killTarget, actionId: killActionId, source: killSource } = kill;
  const terminationTicket = useRef<string | null>(null);
  const preparingTermination = useRef(false);
  const terminationMounted = useRef(true);
  const [isPreparingTermination, setIsPreparingTermination] = useState(false);
  useEffect(() => { terminationMounted.current=true; return () => {
    terminationMounted.current=false;
    const ticket=terminationTicket.current;
    terminationTicket.current=null;
    if(ticket) void window.electronAPI?.cancelProcessTermination(ticket).catch(()=>{});
  }; }, []);

  /**
   * Linhas que o serviço JÁ confirmou mortas (`killed`) ou que já não estavam
   * em execução (`already-exited`): saem no instante, sem esperar pela ida e
   * volta. O refetch autoritativo continua a correr e, quando chega, a verdade
   * substitui o filtro — se o snapshot ainda trouxer o PID (o SO ainda não
   *Actualizou, ou o serviço confirmou por outro caminho) a linha volta, que é
   * o comportamento honesto: só se apaga o que se sabe que já não existe.
   */
  const [removedPids, setRemovedPids] = useState<number[]>([]);
  // WS-4: painel de detalhe por processo (expander na propria linha).
  // F1: a identidade e a INSTANCIA (pid + startedAt), nunca o PID sozinho —
  // o Windows empresta números e um PID reutilizado é outro processo.
  const [detail, setDetail] = useState<ProcessInstance | null>(null);
  /** Índice da linha removida: onde o foco tem de ir quando ela desaparece. */
  const pendingFocusIndex = useRef<number | null>(null);
  const rowsRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  /**
   * HORA 2: ligacoes do processo em detalhe. Le-se do serviço UMA vez por
   * selecao (topico `connections` ja existe no IPC; o join por processPid e
   * cliente-side). F1/F2: o resultado guarda a INSTANCIA a que pertence e a
   * HORA da leitura — um resultado velho de uma selecao anterior, ou de uma
   * vida anterior do mesmo PID, nunca se cola ao painel do processo novo.
   */
  const [detailConnections, setDetailConnections] = useState<{ instance: ProcessInstance; data: DetailConnections } | null>(null);

  // O painel abre-se para uma instancia; se ela sai da lista (terminada) OU o
  // mesmo PID aparece com outro startedAt (PID reutilizado = processo novo), o
  // detalhe FECHA-se — nunca se re-aponta em silencio nem herda factos alheios.
  useEffect(() => {
    if (detail && !processes.some((p) => sameInstance(p, detail))) {
      setDetail(null);
    }
  }, [detail, processes]);

  useEffect(() => {
    if (!detail) {
      setDetailConnections(null);
      return;
    }
    const api = window.electronAPI;
    if (!api) {
      setDetailConnections({ instance: detail, data: { status: "unavailable" } });
      return;
    }
    let cancelled = false;
    setDetailConnections({ instance: detail, data: { status: "loading" } });
    api.getConnections()
      .then((conns) => {
        if (cancelled) return;
        setDetailConnections({
          instance: detail,
          data: {
            status: "ready",
            connections: connectionsForPid(conns, detail.pid),
            // F2: a lista e um snapshot. Diz-se a hora em que foi lida.
            readAt: new Date().toLocaleTimeString("pt-PT"),
          },
        });
      })
      .catch(() => {
        if (!cancelled) setDetailConnections({ instance: detail, data: { status: "unavailable" } });
      });
    return () => {
      cancelled = true;
    };
  }, [detail]);

  /**
   * Selecionar uma linha congela o alvo inteiro. Se o PID sair da lista a seguir
   * (foi exatamente o que o stub do Notepad fazia), o modal fica igual e o
   * terminal continua a apontar para o PID que o utilizador escolheu.
   */
  const selectKillTarget = useCallback(async (row: ProcessSnapshot) => {
    if(preparingTermination.current || terminationTicket.current || killRequestGate.current.inFlight) return;
    const api=window.electronAPI;
    if(!api?.prepareProcessTermination || !row.startedAt) {
      setKillNotice({message:text("Terminação indisponível: falta ligação ou instante de criação confirmado.", "Termination unavailable. The service is disconnected or process creation time is unconfirmed."),ok:false});return;
    }
    preparingTermination.current=true;setIsPreparingTermination(true);setKillNotice(null);
    try {
      const prepared=await prepareIndividualTermination(api,{pid:row.pid,startedAt:row.startedAt});
      if(!terminationMounted.current) {if(prepared?.ok)void api.cancelProcessTermination(prepared.ticket).catch(()=>{});return;}
      if(!prepared?.ok) {setKillNotice({message:prepared?.error??"Não foi possível validar o processo.",ok:false});return;}
      terminationTicket.current=prepared.ticket;
      forcaDisponivel.current=podeOferecerTerminacaoImediata(prepared);
      setForcaOferecida(false);
      setKill({type:"select",target:{...freezeKillTarget(row),...prepared.target},source:killSourceFor(searchTerm)});
    } catch {
      setKillNotice({message:text("Falha de ligação ao serviço; nenhuma confirmação foi enviada.", "The connection to the service failed. No confirmation was sent."),ok:false});
    } finally {preparingTermination.current=false;setIsPreparingTermination(false);}
  }, [searchTerm]);

  const clearKillTarget = useCallback(() => {
    const ticket=terminationTicket.current;terminationTicket.current=null;
    if(ticket) void window.electronAPI?.cancelProcessTermination(ticket).catch(()=>{});
    setForcaOferecida(false);
    forcaDisponivel.current = false;
    setKill({type:"clear"});
  }, []);

  // HOTFIX (DEV only): uma linha por render com o modal montado. Se o sintoma
  // voltar, uma única reprodução diz se o render do card chegou a acontecer e
  // se o PID ainda estava na lista — o que separa estado perdido de crash.
  if (DEV_TRACE && killTarget) {
    traceKill("render", {
      actionId: killActionId,
      source: killSource,
      modalPid: killTarget.pid,
      isKilling,
      listContainsPidAfter: processes.some((p) => p.pid === killTarget.pid),
    });
  }

  // Filter and sort processes
  const visibleProcesses = withoutPids(processes, removedPids);
  const filteredProcesses = sortProcesses(
    visibleProcesses.filter(
      (p) => p.name.toLowerCase().includes(searchTerm.toLowerCase()) || p.pid.toString().includes(searchTerm),
    ),
    sortBy,
  );
  /**
   * O que a lista PODE dizer. Só uma resposta válida com zero processos
   * autoriza "Nenhum processo encontrado"; serviço desligado, primeira leitura
   * pendente, filtro sem resultados e leitura antiga têm textos próprios.
   */
  const estadoDaLista = estadoDaListaDeProcessos({
    total: processes.length,
    visiveis: filteredProcesses.length,
    pesquisa: searchTerm,
    servicoLigado: serviceConnected,
    observadoEm: processesObservedAt,
    verdade: processTruth,
    aEnumerar,
  });
  const rotuloDaLista = rotuloDoEstadoDaLista(estadoDaLista);
  const listaAntiga = listaDesactualizada({
    total: processes.length,
    servicoLigado: serviceConnected,
    observadoEm: processesObservedAt,
  });
  /**
   * A falha de enumeração é um aviso SOBRE a tabela, não o conteúdo da área
   * vazia: com linhas antigas em ecrã, `estadoDaLista` é `ok` e a falha
   * desapareceria sem o segundo eixo.
   */
  const avisoEnum = avisoDeEnumeracao(processTruth, processes.length);

  /**
   * A verdade chegou: os PIDs que o snapshot autoritativo já não traz podem ser
   * esquecidos, e o filtro local deixa de ser um estado próprio.
   */
  useEffect(() => {
    const confirmed = pidsConfirmedGone(processes, removedPids);
    if (confirmed.length === 0) return;
    setRemovedPids((prev) => prev.filter((pid) => !confirmed.includes(pid)));
  }, [processes, removedPids]);

  /**
   * Acessibilidade: quando a linha que tinha o foco desaparece, o browser deixa
   * o foco no `body` e o teclado perde-se a meio de uma sessão de kill de
   * processos. Passa o foco ao botão de ação da linha seguinte (ou à anterior,
   * se for a última; e ao campo de pesquisa se a lista ficar vazia).
   */
  useEffect(() => {
    const index = pendingFocusIndex.current;
    if (index === null) return;
    pendingFocusIndex.current = null;
    const active = typeof document !== "undefined" ? document.activeElement : null;
    // O utilizador já mudou de foco entretanto: não se mexe.
    if (active && active !== document.body) return;
    const actions = Array.from(
      rowsRef.current?.querySelectorAll<HTMLElement>("[data-row-action]") ?? [],
    );
    const target = actions[Math.min(index, actions.length - 1)] ?? searchRef.current;
    target?.focus();
  });

const handleAnalyze = async (pid: number) => {
    setAnalyzingPid(pid);
    setAnalysisResult(null);
    setAnalyzeNotice(null);
    try {
      const api = window.electronAPI;
      if (!api) {
        setAnalyzeNotice({ message: text("Análise de processos indisponível: a API do ambiente de trabalho não está disponível.", "Process analysis is unavailable because the desktop API is not accessible."), ok: false });
        return;
      }
      const result = await api.analyzeProcess(pid);
      setAnalysisResult(result);
    } catch (e) {
      console.error(e);
      setAnalyzeNotice({ message: text("Falha ao analisar processo: verifique a ligação ao serviço.", "Could not analyse the process. Check the service connection."), ok: false });
    } finally {
      setAnalyzingPid(null);
    }
  };

  /** Refetch autoritativo (ignora falhas: o snapshot seguinte corrige). */
  const refreshProcesses = useCallback(async () => {
    if (!onRefreshProcesses) return;
    try {
      await onRefreshProcesses();
    } catch (e) {
      console.error(e);
    }
  }, [onRefreshProcesses]);

  /**
   * Os dois pedidos de terminação são modos da MESMA operação segura, não dois
   * mecanismos: `handleKill` é o pedido normal (SIGTERM) confirmado no modal e
   * `forcarTerminacao` é o excecional (SIGKILL) com confirmação própria. Ambos
   * passam por `executaTerminacao`, que é o único sítio onde o bloqueio é ligado
   * e o único ponto onde o pedido individual é submetido.
   */
  const handleKill = () => executaTerminacao("sigterm");

  /**
   * A SEGUNDA operação, não o segundo clique na mesma. Só é alcançável depois de
   * um SIGTERM pinado ter sido entregue sem produzir saída e só quando o serviço
   * anunciou `sigkill` nos modos — daqui em diante, bilhete NOVO com o modo
   * explícito, e o clique neste botão é a confirmação separada que o pedido
   * excecional exige. O serviço recusa o modo se a plataforma não o cumprir: a
   * UI não decide sozinha o que o backend pode fazer.
   */
  const forcarTerminacao = () => executaTerminacao("sigkill");

  async function executaTerminacao(modo: "sigterm" | "sigkill") {
    const target = killTarget;
    const api = window.electronAPI;
    // O PID é o que foi congelado no clique. Não volta a ser derivado da lista —
    // era aí que o modal desaparecia quando o stub do Notepad saía do snapshot.
    if (modo === "sigterm") {
      // Sem alvo e sem bilhete congelado não há pedido normal a submeter: aborta
      // antes de qualquer IPC.
      if (!target || !terminationTicket.current) return;
    } else {
      // A escalada exige `sigkill` anunciado pelo serviço, a ponte de preparação e
      // um instante de criação pinado. Sem identidade confirmada: nenhum efeito.
      if (!api?.prepareProcessTermination || !target || !forcaDisponivel.current) return;
      if (typeof target.startedAt !== "string") {
        setKillNotice({ message: text("Terminação indisponível: o alvo não tem instante de criação confirmado.", "Termination unavailable. The target's creation time was not confirmed."), ok: false });
        return;
      }
    }
    const actionId = killActionId;
    const listContainsPid = () => processes.some((p) => p.pid === target.pid);

    if (!api) {
      setKillNotice({ message: KILL_UNAVAILABLE_ERROR, ok: false });
      setIsKilling(false);
      setKill({ type: "clearStale", actionId });
      traceKill("result", {
        actionId,
        source: killSource,
        handlerPid: target.pid,
        modalPid: target.pid,
        ok: false,
        status: "unavailable",
        message: KILL_UNAVAILABLE_ERROR,
        listContainsPidAfter: listContainsPid(),
      });
      return;
    }

    // Único sítio que liga o bloqueio das duas operações. Uma segunda linha
    // destas noutro handler era a trava dupla que o teste H4 procura.
    setIsKilling(true);
    setKillNotice(null);
    if (modo === "sigterm") {
      traceKill("confirm", {
        actionId,
        source: killSource,
        selectedPid: target.pid,
        selectedName: target.name,
        modalPid: target.pid,
        handlerPid: target.pid,
      });
    }

    let escalar = false;
    try {
      // O overlay fecha no instante em que o kill passa a terminal; o refetch
      // autoritativo corre em segundo plano (ver runKillSequence).
      const outcome = await runKillSequence({
        pid: target.pid,
        gate: killRequestGate.current,
        kill: async () => {
          // Os dois modos chegam aqui por um único ponto de submissão: o bilhete é
          // obtido conforme o caso e confirmado logo abaixo, sempre pela mesma
          // linha. `sigkill` prepara bilhete NOVO, nunca reutiliza o do SIGTERM.
          let bilhete: typeof terminationTicket.current = null;
          let recusa: string | null = null;
          if (modo === "sigterm") {
            bilhete = terminationTicket.current;
            if (!bilhete) recusa = "Confirmação ausente.";
          } else {
            const prepared = await prepareIndividualTermination(api, { pid: target.pid, startedAt: target.startedAt!, mode: "sigkill" });
            if (prepared?.ok) bilhete = prepared.ticket;
            else recusa = prepared?.error ?? "Não foi possível preparar a terminação imediata.";
          }
          if (!bilhete) return { success: false, status: "failed" as const, pid: target.pid, error: recusa ?? "Confirmação ausente." };
          terminationTicket.current = null; // No retry after IPC uncertainty.
          return confirmIndividualTermination(api, bilhete, target.pid, modo);
        },
        refresh: refreshProcesses,
        onOutcome: (o) => {
          if (modo === "sigterm") {
            // Um SIGTERM entregue que não produziu saída é o único caso em que a
            // escalada é excecional: o processo existe e ignorou o pedido normal.
            escalar = o.status === "timeout" && forcaDisponivel.current;
            if (o.message) setKillNotice({ message: o.status === "killed" ? text("Processo terminado pelo CyberSafe; saída confirmada.", "CyberSafe terminated the process. Exit was confirmed.") : escalar ? text("O SIGTERM não produziu saída dentro do prazo; o processo continua vivo.", "The process did not exit within the SIGTERM timeout and is still running.") : o.message, ok: o.success });
            // Refetch the authoritative list. Never hide by PID alone: a new
            // process may already have reused it after the confirmed object exited.
          } else {
            const motivo = o.status === "killed" ? text("SIGKILL confirmado: o processo saiu.", "SIGKILL confirmed. The process exited.") : o.message;
            if (motivo) setKillNotice({ message: motivo, ok: o.success });
          }
        },
        onFinish: () => {
          setIsKilling(false);
          if (modo === "sigkill") return; // O SIGKILL fecha a seleção no `finally`.
          if (escalar) return; // O modal fica aberto a oferecer a segunda operação.
          // Só limpa ESTA seleção: se o utilizador escolheu outra linha entretanto
          // (kill demora até 12 s), apagar-lhe a escolha era o modal a sumir sózinho.
          setKill({ type: "clearStale", actionId });
        },
      });
      // `listContainsPidAfter` lê o snapshot desta render — o refresh de
      // background ainda não cá chegou; serve para comparar select vs result.
      if (modo === "sigterm") {
        traceKill("result", {
          actionId,
          source: killSource,
          handlerPid: target.pid,
          modalPid: target.pid,
          ok: outcome.success,
          status: outcome.status,
          message: outcome.message,
          listContainsPidAfter: listContainsPid(),
        });
      }
    } finally {
      // Rede de segurança, não máscara: se a entrega do desfecho falhar pelo
      // meio, o overlay continua garantido que fecha (nunca fica preso).
      setIsKilling(false);
      if (modo === "sigterm") {
        // Exceto no único caso em que fica de propósito: um SIGTERM sem saída abre
        // aqui a segunda operação, que precisa de uma confirmação própria.
        if (escalar) setForcaOferecida(true);
        else setKill({ type: "clearStale", actionId });
      } else {
        // A oferta é de uma utilização: seja qual for o desfecho, o bilhete SIGTERM
        // original já foi consumido e a seleção fecha-se.
        setForcaOferecida(false);
        forcaDisponivel.current = false;
        setKill({ type: "clearStale", actionId });
      }
    }
  }

  return (
    <div className="p-8 h-full flex flex-col space-y-6 animate-in fade-in duration-500 relative">
      <div className="flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div>
          <h1 className="text-2xl font-bold font-mono tracking-tight">
            {text("Gestor de ", "Task ")}<span className="text-primary">{text("Tarefas", "Manager")}</span>
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            {text("Gestão avançada de processos e análise ", "Process management and analysis ")}
          </p>
          {/* Eligibility is confirmed by the service, not inferred from a row. */}
          <p
            data-query-mode-badge
            className="mt-2 inline-flex items-center gap-2 rounded bg-secondary/60 px-2 py-1 text-xs font-mono text-muted-foreground"
          >
            <CircleStop className="w-3.5 h-3.5" />
            {QUERY_MODE_BADGE}
          </p>
          {isPreparingTermination && <p role="status" aria-live="polite" className="mt-2 text-xs text-muted-foreground">{text("A validar a identidade e as permissões do processo… nenhuma terminação foi solicitada.", "Checking process identity and permissions. Termination has not been requested.")}</p>}
          {/* Honestidade: isto é uma actualização automática com temporizador,
              não "tempo real" — o serviço é que descobre as mudanças, de 10 em
              10 s. Dizer "tempo real" seria uma promessa que o código não cumpre. */}
          <p className="text-muted-foreground/70 text-xs font-mono mt-1">
            {text("Actualização automática a cada ", "Refreshes automatically every ")}{PROCESSES_POLL_MS / 1000} s
          </p>
        </div>
        <div className="flex items-center gap-4">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              ref={searchRef}
              type="text"
              placeholder={text("Pesquisar processo...", "Search processes…")}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 py-2 bg-secondary/50 border border-border rounded-lg text-sm font-mono focus:outline-none focus:border-primary/50 text-foreground w-64 transition-all"
            />
          </div>
          <div className="bg-secondary/50 rounded-lg p-1 flex">
            <button
              onClick={() => setSortBy("cpu")}
              className={cn("px-3 py-1.5 text-xs font-mono rounded", sortBy === "cpu" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary/50")}
            >
              CPU
            </button>
            <button
              onClick={() => setSortBy("mem")}
              className={cn("px-3 py-1.5 text-xs font-mono rounded", sortBy === "mem" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary/50")}
            >
              RAM
            </button>
          </div>
        </div>
      </div>

      {avisoEnum && (
        <div role="alert" className="shrink-0 flex items-start gap-3 rounded-xl border border-cyber-red/40 bg-cyber-red/10 px-4 py-3">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-cyber-red" />
          <p className="text-sm font-mono text-foreground">
            <span className="font-semibold">{avisoEnum.titulo}. </span>
            {avisoEnum.detalhe}
          </p>
        </div>
      )}

      {listaAntiga && (
        <div className="shrink-0 flex items-start gap-3 rounded-xl border border-cyber-yellow/40 bg-cyber-yellow/10 px-4 py-3">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-cyber-yellow" />
          <p className="text-sm font-mono text-foreground">
            {rotuloDaLinhaAntiga({ servicoLigado: serviceConnected })}
          </p>
        </div>
      )}

      <ProcessIntelligencePanel diagnostic={diagnostic} onExplain={onExplainProcess} />

      {killNotice && (
        <div className={cn(
          "shrink-0 flex items-start gap-3 rounded-xl border px-4 py-3",
          killNotice.ok ? "border-cyber-green/40 bg-cyber-green/10" : "border-cyber-red/40 bg-cyber-red/10",
        )}>
          <AlertCircle className={cn("w-5 h-5 shrink-0 mt-0.5", killNotice.ok ? "text-cyber-green" : "text-cyber-red")} />
          <p className="flex-1 text-sm font-mono text-foreground">{killNotice.message}</p>
          <button
            onClick={() => setKillNotice(null)}
            className="text-muted-foreground hover:text-foreground shrink-0"
            title={text("Fechar aviso", "Dismiss notice")}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {analyzeNotice && (
        <div className={cn(
          "shrink-0 flex items-start gap-3 rounded-xl border px-4 py-3",
          analyzeNotice.ok ? "border-cyber-green/40 bg-cyber-green/10" : "border-cyber-red/40 bg-cyber-red/10",
        )}>
          <AlertCircle className={cn("w-5 h-5 shrink-0 mt-0.5", analyzeNotice.ok ? "text-cyber-green" : "text-cyber-red")} />
          <p className="flex-1 text-sm font-mono text-foreground">{analyzeNotice.message}</p>
          <button
            onClick={() => setAnalyzeNotice(null)}
            className="text-muted-foreground hover:text-foreground shrink-0"
            title={text("Fechar aviso", "Dismiss notice")}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="cyber-border rounded-xl flex-1 overflow-hidden flex flex-col">
        <div className="grid grid-cols-12 gap-4 items-center p-4 border-b border-border/50 bg-sidebar/50 text-xs font-mono font-semibold text-muted-foreground uppercase tracking-wider shrink-0">
          <div className="col-span-4">{text("Nome do Processo", "Process name")}</div>
          <div className="col-span-2 text-center">PID</div>
          <div className="col-span-2 text-center flex items-center justify-center gap-1"><Cpu className="w-3 h-3" /> CPU</div>
          <div className="col-span-2 text-center flex items-center justify-center gap-1"><HardDrive className="w-3 h-3" />{text(" Memória", " Memory")}</div>
          <div className="col-span-2 text-right">{text("Ações", "Actions")}</div>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-hide" ref={rowsRef}>
          {filteredProcesses.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-muted-foreground space-y-3 px-8 text-center">
              {rotuloDaLista?.carregando ? (
                <RefreshCw className="w-10 h-10 opacity-40 animate-spin" aria-hidden="true" />
              ) : estadoDaLista.kind === "sem-resposta" ? (
                <AlertTriangle className="w-10 h-10 opacity-40 text-cyber-yellow" aria-hidden="true" />
              ) : (
                <Activity className="w-12 h-12 opacity-20" aria-hidden="true" />
              )}
              <p className="font-mono text-sm">{rotuloDaLista?.titulo ?? "Nenhum processo encontrado"}</p>
              {rotuloDaLista && <p className="font-mono text-xs opacity-70 max-w-md">{rotuloDaLista.detalhe}</p>}
            </div>
          ) : (
            <div className="flex flex-col p-2 space-y-1">
              {filteredProcesses.map((process) => {
                // R7: isto significa "protegido", nao "critico". O nome antigo
                // dizia uma coisa que o codigo nao fazia.
                const isProtected = isProtectedProcess(process);
                // WS-4: a cor e o pulso vem da PRIORIDADE calculada, nunca do
                // numero de CPU. CPU alta sozinha e trabalho normal.
                const guidance = buildProcessGuidance(process);
                const isDetailOpen = sameInstance(process, detail);

                return (
                  <Fragment key={process.pid}>
                  <div data-process-row="" data-selected={isDetailOpen} className="grid grid-cols-12 gap-4 items-center p-3 rounded-lg hover:bg-secondary/50 border border-transparent hover:border-border transition-all group">
                    <div className="col-span-4 flex items-center gap-3 min-w-0">
                      <button
                        onClick={() => setDetail(isDetailOpen ? null : { pid: process.pid, startedAt: process.startedAt })}
                        aria-expanded={isDetailOpen}
                        data-row-detail={process.pid}
                        title={text("Ver detalhe do processo", "View process details")}
                        className="shrink-0"
                      >
                        <span className={cn("w-2 h-2 rounded-full block",
                          guidance.priority === "urgent" ? "bg-cyber-red animate-pulse" :
                          guidance.priority === "worth-noting" ? "bg-cyber-yellow" : "bg-cyber-cyan"
                        )} />
                      </button>
                      <div className="truncate flex flex-col min-w-0">
                        <span className="font-mono text-sm text-foreground truncate">{process.name}</span>
                        {process.user && <span className="text-[10px] text-muted-foreground truncate">{process.user}</span>}
                        {onExplainProcess && <button type="button"
                          onClick={() => onExplainProcess(process.pid, process.startedAt)}
                          aria-label={`Explicar ${process.name} na MATRIX`}
                          className="self-start text-xs text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
                          {text("Explicar na MATRIX ", "Explain in MATRIX ")}
                        </button>}
                      </div>
                    </div>
                    <div className="col-span-2 text-center text-xs font-mono text-muted-foreground">{process.pid}</div>
                    <div className="col-span-2 text-center">
                      <span
                        title={guidance.meaning}
                        className={cn("text-xs font-mono px-2 py-1 rounded bg-black/20",
                          guidance.priority === "urgent" ? "text-cyber-red" : "text-foreground")}
                      >
                        {formatCpu(process.cpu)}%
                      </span>
                    </div>
                    <div className="col-span-2 text-center text-xs font-mono text-muted-foreground">
                      {formatMemoryMb(process.memoryMb)} MB
                    </div>
                    <div className="col-span-2 flex justify-end gap-2 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                      <button
                        onClick={() => handleAnalyze(process.pid)}
                        disabled={analyzingPid === process.pid}
                        className="p-2 rounded bg-primary/10 text-primary hover:bg-primary/20 transition-colors disabled:opacity-50"
                        title={text("Investigar Processo", "Investigate process")}
                      >
                        {analyzingPid === process.pid ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
                      </button>
                      <button
                        onClick={() => selectKillTarget(process)}
                        disabled={isProtected || isPreparingTermination || isKilling || !process.startedAt}
                        data-row-action={process.pid}
                        className={cn("p-2 rounded transition-colors disabled:opacity-30 disabled:cursor-not-allowed",
                          "bg-secondary/60 text-muted-foreground hover:bg-secondary")}
                        aria-label={isProtected
                          ? text("Processo protegido: o Windows precisa dele", "Protected process required by Windows")
                          : text("Verificar elegibilidade e terminar este processo", "Check eligibility and terminate this process")}
                        title={isProtected ? text("Processo protegido: o Windows precisa dele", "Protected process required by Windows") : text("Verificar elegibilidade e terminar este processo", "Check eligibility and terminate this process")}
                      >
                        <CircleStop className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  {isDetailOpen && (
                    <ProcessDetailPanel
                      process={process}
                      allProcesses={processes}
                      connections={
                        detailConnections && sameInstance(detailConnections.instance, detail) && sameInstance(detail, process)
                          ? detailConnections.data
                          : { status: "loading" }
                      }
                    />
                  )}
                  </Fragment>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Analysis Modal — `fixed` como todos os overlays do projeto */}
      {analysisResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-2xl cyber-border border-primary/50 bg-card rounded-2xl shadow-2xl flex flex-col overflow-hidden">
            <div className="p-4 border-b border-border/50 flex justify-between items-center bg-secondary/50">
              <div className="flex items-center gap-3">
                <Shield className="w-5 h-5 text-primary" />
                <h2 className="font-mono font-bold">{text("Relatório de Análise", "Analysis report")}</h2>
              </div>
              <button onClick={() => setAnalysisResult(null)} className="text-muted-foreground hover:text-foreground">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-6 space-y-6 overflow-y-auto max-h-[70vh]">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xl font-mono font-bold text-primary">{analysisResult.process.name}</h3>
                  <p className="text-xs font-mono text-muted-foreground mt-1">PID: {analysisResult.process.pid} | {text("Caminho", "Path")}: {analysisResult.process.path}</p>
                </div>
                <div className={cn("px-4 py-2 rounded-lg border font-mono uppercase text-sm flex items-center gap-2",
                  recommendationMeta.tone === "danger" ? "bg-cyber-red/10 border-cyber-red/30 text-cyber-red" :
                  recommendationMeta.tone === "warn" ? "bg-cyber-yellow/10 border-cyber-yellow/30 text-cyber-yellow" :
                  recommendationMeta.tone === "safe" ? "bg-cyber-green/10 border-cyber-green/30 text-cyber-green" :
                  "bg-muted/10 border-border text-muted-foreground"
                )}>
                  {recommendationMeta.tone === "danger" && <AlertTriangle className="w-4 h-4" />}
                  {recommendationMeta.tone === "warn" && <AlertCircle className="w-4 h-4" />}
                  {recommendationMeta.tone === "safe" && <Shield className="w-4 h-4" />}
                  {recommendationMeta.tone === "unknown" && <HelpCircle className="w-4 h-4" />}
                  {recommendationMeta.label}
                </div>
              </div>

              {analysisResult.fileScan && (
                <div className="space-y-2">
                  <h4 className="text-sm font-mono text-muted-foreground uppercase tracking-wider">{text("Heurística Local", "Local heuristics")}</h4>
                  <div className="p-4 rounded-lg bg-secondary/30 border border-border space-y-3">
                     <div className="flex justify-between items-center text-sm font-mono">
                        <span className="text-muted-foreground">{text("Severidade", "Severity")}</span>
                        <span className={analysisResult.fileScan.overallSeverity === "low" ? "text-cyber-green" : "text-cyber-red"}>{analysisResult.fileScan.overallSeverity.toUpperCase()}</span>
                     </div>
                     <div className="flex justify-between items-center text-sm font-mono">
                        <span className="text-muted-foreground">{text("Pontuação de Risco", "Risk score")}</span>
                        <span>{analysisResult.fileScan.riskScore}/100</span>
                     </div>
                     {analysisResult.fileScan.rulesTriggered.length > 0 && (
                        <div className="text-xs font-mono mt-2 flex flex-wrap gap-2">
                          {analysisResult.fileScan.rulesTriggered.map((r: string) => (
                             <span key={r} className="px-2 py-1 bg-secondary/50 rounded border border-border">{r}</span>
                          ))}
                        </div>
                     )}
                  </div>
                </div>
              )}

              {analysisResult.virusTotal && (
                <div className="space-y-2">
                  <h4 className="text-sm font-mono text-muted-foreground uppercase tracking-wider border-t border-border pt-4 flex justify-between items-center">
                    <span>{text("Inteligência VirusTotal", "VirusTotal intelligence")}</span>
                    <span className="text-xs normal-case">{new Date(analysisResult.virusTotal.scanDate).toLocaleString()}</span>
                  </h4>
                  <div className="p-4 rounded-lg bg-[#0e1adb]/10 border border-[#0e1adb]/30 space-y-4">
                     <div className="flex justify-between items-center text-sm font-mono">
                        <span className="text-muted-foreground">{text("Detecções", "Detections")}</span>
                        <span className={analysisResult.virusTotal.positives > 0 ? "text-cyber-red font-bold" : "text-cyber-green"}>
                          {analysisResult.virusTotal.positives} / {analysisResult.virusTotal.total} {text("motores", "engines")}
                        </span>
                     </div>
                     
                     {analysisResult.virusTotal.positives > 0 && (
                       <div className="space-y-2">
                         <p className="text-[10px] text-muted-foreground uppercase">{text("Principais Motores:", "Leading engines:")}</p>
                         <div className="grid grid-cols-2 gap-2">
                           {analysisResult.virusTotal.engines.slice(0, 6).map((engine: import("@cybersafe/shared-types").VirusTotalEngine) => (
                             <div key={engine.name} className="p-2 rounded bg-black/40 border border-cyber-red/20 text-xs font-mono flex flex-col">
                               <span className="text-muted-foreground">{engine.name}</span>
                               <span className="text-cyber-red truncate">{engine.result}</span>
                             </div>
                           ))}
                         </div>
                       </div>
                     )}
                     <div className="flex justify-end pt-2">
                        <a href={analysisResult.virusTotal.permalink} target="_blank" rel="noreferrer" 
                           className="text-xs font-mono text-primary hover:underline flex items-center gap-1">
                           {text("Ver relatório completo ↗ ", "View full report ↗ ")}
                        </a>
                     </div>
                  </div>
                </div>
              )}
            </div>
            <div className="p-4 border-t border-border/50 bg-secondary/30 flex justify-end gap-3">
              <button 
                onClick={() => setAnalysisResult(null)}
                className="px-4 py-2 font-mono text-sm rounded bg-secondary/50 hover:bg-secondary transition-colors"
              >
                {text("Fechar", "Close")}
              </button>
              {analysisResult.recommendation !== "safe" && !analysisResult.isCritical && (
                 <span
                   className="px-4 py-2 font-mono text-xs rounded bg-secondary/40 text-muted-foreground"
                   data-query-mode={analysisResult.process.pid}
                 >
                   {QUERY_MODE_BADGE}
                 </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Kill Confirmation Modal — o alvo vem do estado congelado, nunca da lista */}
      {killTarget && (
        <KillConfirmModal
          language={language}
          target={killTarget}
          isKilling={isKilling}
          onCancel={() => {
            traceKill("cancel", {
              actionId: killActionId,
              source: killSource,
              selectedPid: killTarget.pid,
              selectedName: killTarget.name,
              modalPid: killTarget.pid,
              handlerPid: null,
            });
            clearKillTarget();
          }}
          onConfirm={handleKill}
          forca={{ oferecida: forcaOferecida, onForcar: forcarTerminacao }}
        />
      )}
    </div>
  );
}

interface ProcessDetailPanelProps {
  process: ProcessSnapshot;
  /** Lista atual do cliente — fonte dos filhos e do pai derivados por `ppid`. */
  allProcesses: ProcessSnapshot[];
  connections: DetailConnections;
}

/**
 * HORA 2 — painel de detalhe: DADO → SIGNIFICADO → PRIORIDADE → AÇÃO, sem IA
 * inventada. Exportado para renderizar em teste sem jsdom (mesmo padrão do
 * `KillConfirmModal`). Não lê `signer`/`hash`/`trusted`: em produção esses
 * campos nunca vêm ou são sempre "neutral", e mostrá-los seria dar valor a
 * dado que não existe.
 */
export function ProcessDetailPanel({ process, allProcesses, connections }: ProcessDetailPanelProps) {
  const { text } = useAppLanguage();
  const guidance = buildProcessGuidance(process);
  const facts = buildProcessDetailFacts(process, allProcesses);
  return (
    <div
      data-row-detail-panel={process.pid}
      className="mt-2 mb-3 ml-5 p-4 rounded-lg border border-border bg-black/20 flex flex-col gap-3 text-xs"
    >
      <div className="flex flex-col gap-1">
        <span className="font-mono uppercase tracking-wider text-[10px] text-muted-foreground">{text("Dados do processo", "Process information")}</span>
        <span className="font-mono text-muted-foreground">{text("Nome", "Name")}: <span className="text-foreground">{process.name}</span></span>
        <span className="font-mono text-muted-foreground">PID: <span className="text-foreground">{process.pid}</span></span>
        <span className="font-mono text-muted-foreground">{text("Caminho", "Path")}: <span className="text-foreground">{facts.pathText}</span></span>
        <span className="font-mono text-muted-foreground">CPU: <span className="text-foreground">{formatCpu(process.cpu)}%</span>{text(" · Memória: ", " · Memory: ")}<span className="text-foreground">{formatMemoryMb(process.memoryMb)} MB</span></span>
        <span className="font-mono text-muted-foreground">{text("Processo pai: ", "Parent process: ")}<span className="text-foreground">{facts.parentText}</span></span>
        <span className="font-mono text-muted-foreground">{text("Filhos", "Child processes")}: <span className="text-foreground">{facts.childrenText}</span></span>
        <span className="font-mono text-muted-foreground">{text("Estado", "Status")}: <span className={facts.protectionText.startsWith("Protegido") ? "text-cyber-yellow" : "text-foreground"}>{facts.protectionText}</span></span>
        {connections.status === "loading" && (
          <span className="font-mono text-muted-foreground">{text("Ligações: ", "Connections: ")}<span className="text-foreground">{text("a ler…", "reading…")}</span></span>
        )}
        {connections.status === "unavailable" && (
          <span className="font-mono text-muted-foreground">{text("Ligações: ", "Connections: ")}<span className="text-foreground">{text("indisponíveis (sem leitura do serviço)", "unavailable (no service reading)")}</span></span>
        )}
        {connections.status === "ready" && connections.connections.length === 0 && (
          <span className="font-mono text-muted-foreground">
            {text("Ligações: ", "Connections: ")}<span className="text-foreground">{text("sem ligações TCP associadas", "no associated TCP connections")}{connections.readAt ? ` (leitura das ${connections.readAt})` : ""}</span>
          </span>
        )}
        {connections.status === "ready" && connections.connections.length > 0 && (
          <>
            <span className="font-mono text-muted-foreground">
              {text("Ligações: ", "Connections: ")}<span className="text-foreground">{text(`${connections.connections.length} ${connections.connections.length === 1 ? "associada" : "associadas"}`, `${connections.connections.length} linked`)}{connections.readAt ? text(` (leitura das ${connections.readAt})`, ` (read at ${connections.readAt})`) : ""}</span>
            </span>
            {connections.connections.slice(0, 8).map((c, i) => (
              <span key={`${c.remoteAddress}-${c.remotePort ?? "na"}-${c.direction}-${i}`} className="font-mono text-muted-foreground pl-2">{formatConnectionLine(c)}</span>
            ))}
          </>
        )}
      </div>

      <SelectedProcessExplanations processo={process} protegido={isProtectedProcess(process)} />

      <div className="flex flex-col gap-1">
        <span className="font-mono uppercase tracking-wider text-[10px] text-muted-foreground">{text("O que é", "About this process")}</span>
        <span className="text-foreground">{guidance.what}</span>
        <span className="text-muted-foreground">{guidance.role}</span>
      </div>

      <div className="flex flex-col gap-1">
        <span className="font-mono uppercase tracking-wider text-[10px] text-muted-foreground">{text("Dado", "Data")}</span>
        {guidance.evidence.map((linha) => (
          <span key={linha} className="font-mono text-muted-foreground">{linha}</span>
        ))}
      </div>

      <div className="flex flex-col gap-1">
        <span className="font-mono uppercase tracking-wider text-[10px] text-muted-foreground">{text("Significado", "Meaning")}</span>
        <span className="text-muted-foreground">{guidance.meaning}</span>
      </div>

      <div className="flex flex-col gap-1">
        <span className="font-mono uppercase tracking-wider text-[10px] text-muted-foreground">{text("Prioridade", "Priority")}</span>
        <span className={cn(
          "font-mono font-bold uppercase",
          guidance.priority === "urgent" ? "text-cyber-red"
            : guidance.priority === "worth-noting" ? "text-cyber-yellow"
            : "text-cyber-green",
        )}>
          {guidance.priority === "urgent" ? text("Atenção — sinal a rever", "Attention — signal to review")
            : guidance.priority === "worth-noting" ? text("Vale a pena ver", "Worth checking")
            : text("Nada a assinalar", "Nothing to report")}
        </span>
      </div>

      <div className="flex flex-col gap-1">
        <span className="font-mono uppercase tracking-wider text-[10px] text-muted-foreground">{text("Pode fechar", "You can close it")}</span>
        <span className="text-muted-foreground">{guidance.safeToCloseReason}</span>
      </div>

      <div className="flex flex-col gap-1">
        <span className="font-mono uppercase tracking-wider text-[10px] text-muted-foreground">{text("Orientação", "Guidance")}</span>
        <span className="text-foreground">{guidance.guidance}</span>
      </div>
    </div>
  );
}

interface KillConfirmModalProps {
  language?: AppLanguage;
  /** Alvo congelado. O modal não sabe nem precisa de saber o que a lista contém. */
  target: KillTarget;
  isKilling: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  /**
   * Estado da segunda operação. `oferecida` só chega `true` quando o serviço
   * anunciou o modo `sigkill` E um SIGTERM entregue não produziu saída; em
   * Windows é sempre `false`, e o diálogo fica exatamente o de hoje.
   */
  forca?: { oferecida: boolean; onForcar: () => void };
}

/**
 * Exportado para poder ser renderizado em teste sem jsdom: a pagina inteira nao
 * abre o modal (e estado interno), e foi exatamente por isso que o defeito de
 * identificacao sobreviveu a todas as revisoes anteriores.
 */
export function KillConfirmModal({ target, isKilling, onCancel, onConfirm, forca, language = "pt-PT" }: KillConfirmModalProps) {
  const text = (pt: string, en: string) => languageText(language, pt, en);
  const oferecida = forca?.oferecida === true;
  // Nenhum acesso abaixo pode chamar métodos sobre valor possivelmente ausente:
  // o nome é lido como string, a memória passa por formatMemoryMb.
  const name = typeof target.name === "string" ? target.name : "";
  const memoryText = formatMemoryMb(target.memoryMb);
  return (
    // Overlay `fixed`, não `absolute`: este modal vive dentro do contentor
    // scrollável da página (`p-8 h-full ... relative`). Com `absolute inset-0`
    // ficava preso à caixa do conteúdo — quando a lista ultrapassava o ecrã, o
    // card era centrado fora da área visível: o clique registava-se, o estado
    // comitava, o escuro pintava a página e o card nunca aparecia, sem crash e
    // sem IPC (e a sidebar, irmã deste contentor, ficava normal). Os outros
    // três modais do projeto usam `fixed inset-0`; este era o único exceção.
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-in fade-in">
      <div onKeyDown={event => {
        if(event.key==="Escape" && !isKilling){event.preventDefault();onCancel();}
        if(event.key==="Tab") {
          const buttons=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
          const first=buttons[0],last=buttons.at(-1);
          if(event.shiftKey && document.activeElement===first){event.preventDefault();last?.focus();}
          else if(!event.shiftKey && document.activeElement===last){event.preventDefault();first?.focus();}
        }
      }} role="alertdialog" aria-modal="true" aria-label={text("Confirmar terminação individual", "Confirm individual termination")} className="w-full max-w-sm cyber-border border-cyber-red/50 bg-card rounded-2xl shadow-lg p-6 text-center space-y-6">
        <div className="w-16 h-16 rounded-full bg-cyber-red/10 border border-cyber-red/30 mx-auto flex items-center justify-center">
          <AlertTriangle className="w-8 h-8 text-cyber-red animate-pulse" />
        </div>
        <div>
          <h2 className="text-lg font-mono font-bold text-foreground">{oferecida ? text("Terminar à força este processo?", "Force this process to exit?") : text("Terminar este processo?", "Terminate this process?")}</h2>
          {/* O processo identificado é o dado mais importante deste ecrã: sem
              nome nem PID, confirmar era um voto cego — e a lista reordena. */}
          <div
            data-testid="kill-target"
            className="mt-3 rounded-lg border border-cyber-red/30 bg-cyber-red/5 px-3 py-2 text-left"
          >
            <span className="block text-sm font-mono font-bold text-foreground truncate" title={name}>
              {name || "(sem nome)"}
            </span>
            <span className="block text-[11px] font-mono text-muted-foreground">
              PID {target.pid}
              {target.startedAt ? ` · criado em ${target.startedAt}` : ""}
              {target.user ? ` · ${target.user}` : ""}
              {` · ${memoryText} MB`}
            </span>
          </div>
          <p className="text-sm font-mono text-muted-foreground mt-2">
            {oferecida
              ? text("O pedido normal (SIGTERM) foi entregue e não produziu saída dentro do prazo: o processo continua vivo. O SIGKILL não dá ao processo nenhuma oportunidade de guardar dados ou libertar recursos — é por isso que é uma operação separada, e este clique é a confirmação dela.", "The SIGTERM request was delivered, but the process is still running after the timeout. SIGKILL gives it no chance to save data or release resources. It requires separate confirmation.")
              : text("Só este processo será terminado. Os processos filhos não serão terminados. Pode perder dados não guardados; guarde o trabalho antes de confirmar.", "Only this process will be terminated. Child processes will keep running. Save your work before confirming to avoid losing unsaved data.")}
          </p>
        </div>
        {isKilling && (
          <p className="text-xs font-mono text-muted-foreground" data-testid="kill-progress">
            {text("A terminar processo… a lista atualiza-se sozinha a seguir; o aviso diz o que aconteceu. ", "Terminating the process… The list will refresh and the notification will show the result. ")}
          </p>
        )}
        <div className="flex gap-3 justify-center">
          <button
            disabled={isKilling}
            autoFocus
            onClick={onCancel}
            className="flex-1 px-4 py-2 font-mono text-sm rounded bg-secondary/50 hover:bg-secondary transition-colors"
          >
            {text("Cancelar ", "Cancel ")}
          </button>
          <button
            disabled={isKilling}
            data-testid={oferecida ? "kill-force" : "kill-confirm"}
            onClick={oferecida ? forca?.onForcar : onConfirm}
            className="flex-1 px-4 py-2 font-mono text-sm rounded bg-cyber-red text-white hover:bg-cyber-red/90 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {isKilling ? <RefreshCw className="w-4 h-4 animate-spin" /> : oferecida ? text("Sim, Terminar à força (SIGKILL)", "Yes, force termination (SIGKILL)") : text("Sim, Terminar", "Yes, terminate")}
          </button>
        </div>
      </div>
    </div>
  );
}

