/**
 * Fases da análise — a composição `.phase-list` do laboratório
 * (`v2/src/SecurityPages.tsx`, `Scanner`), com dados do produto.
 *
 * Diferença deliberada em relação ao lab, e corrigida na revisão de 20:30:
 *  · o lab avança as fases por um temporizador de demonstração (`progress >=
 *    i*25`). O produto emite `ScanState.phase`, que é a palavra do motor, e
 *    `progress` à parte;
 *  · **nada é inferido**. Uma fase só se apresenta como atual quando o motor a
 *    comunica naquele instante. Um estado terminal não prova que as fases
 *    anteriores tenham decorrido (`failed` pode chegar em `finalizing` antes de
 *    qualquer trabalho, e um cancelamento em fila não tem fase nenhuma), e uma
 *    fase atual não prova que as anteriores tenham sido percorridas — o snapshot
 *    não tem histórico. Portanto: sem `Check` de «concluída», sem «tudo verde».
 *  · com `phase` ausente (serviço antigo / não comunicada) diz-se isso mesmo, e
 *    a frase sobre a percentagem só afirma percentagem quando ela é um número.
 */
import type { AppLanguage, ScanPhase } from "@cybersafe/shared-types";
import { useAppLanguage } from "@/contexts/AppLanguageContext";

/** Ordem do contrato `ScanPhase` em `shared-types`. */
export const FASES: { fase: ScanPhase; nome: string; nomeEn: string }[] = [
  { fase: "preparing", nome: "Preparar análise", nomeEn: "Prepare scan" },
  { fase: "gathering", nome: "Recolher ficheiros", nomeEn: "Collect files" },
  { fase: "scanning", nome: "Analisar", nomeEn: "Scan" },
  { fase: "finalizing", nome: "Fechar relatório", nomeEn: "Finish report" },
];

const ORDEM: Record<ScanPhase, number> = {
  preparing: 0,
  gathering: 1,
  scanning: 2,
  finalizing: 3,
};

/**
 * A única coisa que um snapshot prova: qual é a fase que o motor comunica
 * AGORA. Estados terminais (`completed`/`failed`/`cancelled`) não são prova de
 * passagem por fase nenhuma — `failed` pode chegar sem nada ter sido analisado
 * e um cancelamento em fila chega sem fase.
 */
export function faseAtual(alvo: ScanPhase, phase: ScanPhase | undefined): boolean {
  return phase !== undefined && phase === alvo;
}

/** Percentagem só é afirmada se o número chegou válido. */
export function percentagemValida(progress: number): boolean {
  return Number.isFinite(progress) && progress >= 0 && progress <= 100;
}

export function ScanPhaseList({
  phase,
  status,
  progress,
}: {
  phase: ScanPhase | undefined;
  status: string;
  progress: number;
}) {
  const { language, text } = useAppLanguage();
  const valida = percentagemValida(progress);
  const terminada = status === "completed" || status === "failed" || status === "cancelled";
  return (
    <div
      className="phase-list"
      data-fase={phase ?? "nao-comunicada"}
      data-estado={status}
      data-fases-inferidas="false"
    >
      {FASES.map(({ fase, nome: nomePt, nomeEn }) => {
        const nome = language === "en" ? nomeEn : nomePt;
        const atual = faseAtual(fase, phase);
        return (
          <span
            key={fase}
            className={atual ? "current" : ""}
            data-fase-alvo={fase}
            data-atual={atual ? "true" : "false"}
          >
            <span>{atual ? "•" : ORDEM[fase] + 1}</span>
            {nome}
          </span>
        );
      })}
      {valida && <span className="mono">{Math.round(progress)}%</span>}
      {!phase && (
        <p className="caption" role="status">
          {valida
            ? text("O serviço não comunica em que fase está; apenas a percentagem recebida é afirmada.", "The service does not report its current phase; only the percentage received is shown.")
            : terminada
              ? text("O serviço não comunicou as fases desta análise, nem uma percentagem válida. Nada é concluído sobre o que aconteceu.", "The service did not report this scan's phases or a valid percentage. Nothing is concluded about what happened.")
              : text("O serviço não comunicou a fase nem uma percentagem válida. Nada é afirmado sobre o progresso.", "The service did not report the phase or a valid percentage. Nothing is claimed about progress.")}
        </p>
      )}
      {phase && !valida && (
        <p className="caption" role="status">
          {text(`Fase comunicada: ${nomeDe(phase, language)}. Percentagem não recebida — não é desenhada.`, `Reported phase: ${nomeDe(phase, language)}. No percentage received, so none is drawn.`)}
        </p>
      )}
    </div>
  );
}

function nomeDe(phase: ScanPhase, language: AppLanguage): string {
  const fase = FASES.find((f) => f.fase === phase);
  return (language === "en" ? fase?.nomeEn : fase?.nome) ?? phase;
}
