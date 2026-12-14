import type { EngineHealth } from "@cybersafe/shared-types";
import { engineCards } from "@/v2/dashboard/model";
import { useAppLanguage } from "@/contexts/AppLanguageContext";

/**
 * Estado ATUAL dos motores dentro da Scanner.
 *
 * A derivação não é daqui: `engineCards` é a única fonte que transforma
 * `EngineHealth` em estado/legenda/cobertura, e vive no modelo do Painel.
 * Reimplementá-la aqui dava dois vocabulários para o mesmo facto do serviço.
 *
 * O que este bloco NÃO afirma: que os motores participaram em qualquer análise.
 * `EngineHealth` é um instantâneo de serviço; a participação de um motor numa
 * sessão específica só pode vir do contrato de resultados dessa sessão.
 */

export interface ScanEngineStateProps {
  engineHealth?: EngineHealth;
  serviceConnected?: boolean | null;
}

export function scanEngineStateView(
  engineHealth?: EngineHealth,
  serviceConnected?: boolean | null,
  language: "pt-PT" | "en" = "pt-PT",
) {
  const confirmada = serviceConnected === true;
  const cards = engineCards(engineHealth, serviceConnected, language);
  return { cards, confirmada };
}

export function ScanEngineState({
  engineHealth,
  serviceConnected,
}: ScanEngineStateProps) {
  // Nada foi ligado ao App: não há instantâneo para mostrar, e um cartão de
  // «Sem leitura» aqui seria uma afirmação sobre o serviço que ninguém leu.
  const { language, text } = useAppLanguage();
  if (engineHealth === undefined && serviceConnected === undefined) return null;

  const { cards, confirmada } = scanEngineStateView(engineHealth, serviceConnected, language);

  return (
    <section
      className="cs-v2-engine-state"
      data-testid="scan-engine-state"
      data-conexao={confirmada ? "confirmada" : "nao-confirmada"}
      aria-label={text("Estado atual dos motores", "Current engine status")}
    >
      <h3>{text("Estado atual dos motores", "Current engine status")}</h3>
      <p className="caption">
        {confirmada
          ? text("Instantâneo do serviço nesta página. A disponibilidade de um motor não garante a sua participação em todas as análises.", "Service snapshot on this page. An available engine is not guaranteed to take part in every scan.")
          : text("Sem ligação confirmada ao serviço: nenhum motor comunica o seu estado nesta página.", "No confirmed connection to the service: no engine reports its status on this page.")}
      </p>
      <div className="result-grid engine-state-grid">
        {cards.map((c) => (
          <span
            key={c.key}
            className="engine-state"
            data-engine={c.key}
            data-state={c.state.toLowerCase()}
            data-comunicado={confirmada && c.report ? "true" : "false"}
          >
            <strong>{c.name}</strong>
            <em>{c.label}</em>
            {c.coverage === "Cobertura limitada" && <small>{c.coverage}</small>}
          </span>
        ))}
      </div>
    </section>
  );
}
