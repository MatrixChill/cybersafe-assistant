import { useMemo } from "react";
import { AlertTriangle, HelpCircle, ShieldCheck } from "lucide-react";
import type { HardwareSnapshot, PcState } from "@cybersafe/shared-types";
import { cpuUsageDisplay } from "@/lib/cpuUsage";
import { ramUsageDisplay } from "@/lib/ramUsageDisplay";
import { networkReadingDisplay } from "@/lib/networkReadings";
import { temperatureDisplay } from "@/lib/temperature";
import { gpuPresence } from "@/lib/gpuDisplay";
import { useAppLanguage } from "@/contexts/AppLanguageContext";
import { explicacaoTexto } from "@/lib/pccenter/explanationsEn";
import { buildExplicacoes, leiturasDe, type Certeza, type HelpersLeitura } from "@/lib/pccenter/explanations";

interface PcExplanationsProps {
  hardware: HardwareSnapshot | null;
  pcState?: PcState | null;
}

/** Helpers REAIS do produto — o adaptador honra o temperatureStatus neles descrito. */
const HELPERS: HelpersLeitura = {
  cpuUsage: (cpu) => cpuUsageDisplay(cpu as never),
  ramUsage: (ram) => ramUsageDisplay(ram as never),
  rede: (rede) => networkReadingDisplay(rede as never),
  temperatura: (valor) => temperatureDisplay(valor),
  presencia: (gpu) => gpuPresence(gpu as never),
};

const ETIQUETA_CERTEZA: Record<Certeza, string> = {
  medido: "medido",
  cache: "cache",
  desconhecido: "desconhecido",
};

const CLASSE_CERTEZA: Record<Certeza, string> = {
  medido: "text-primary",
  cache: "text-muted-foreground",
  desconhecido: "text-muted-foreground/70",
};

function formatarValor(valor: string | number | null, unidade: string | null): string {
  if (valor == null) return "—";
  if (typeof valor === "number") {
    const texto = Number.isInteger(valor) ? String(valor) : valor.toFixed(1);
    return unidade ? `${texto} ${unidade}` : texto;
  }
  return unidade ? `${valor} ${unidade}` : valor;
}

const TEXTO_RESUMO: Record<string, string> = {
  hipoteses: "Há hipóteses a explicar com base nas leituras medidas.",
  "leituras-disponiveis": "Sem hipótese gerada pelas regras desta secção (não é uma avaliação de normalidade do PC).",
  "faltam-leituras": "Faltam leituras válidas para sustentar hipóteses.",
};

const TEXTO_RESUMO_EN: Record<string, string> = {
  hipoteses: "There are hypotheses to explain based on the measured readings.",
  "leituras-disponiveis": "The rules in this section produced no hypothesis (this is not an assessment of whether the PC is normal).",
  "faltam-leituras": "Not enough valid readings to support hypotheses.",
};

/**
 * Explicações locais do PC Center: factos com fonte/estado, hipóteses com
 * base/contra, recomendações reversíveis e os limites declarados. Não envia
 * nada, não altera nada e não trata cache como medição atual.
 */
export default function PcExplanations({ hardware }: PcExplanationsProps) {
  const { language, text } = useAppLanguage();
  const tx = (valor: string) => explicacaoTexto(valor, language);
  const explicacoes = useMemo(
    () =>
      buildExplicacoes({
        leituras: leiturasDe(hardware, HELPERS),
        extras: {
          vramUsedMb: hardware?.gpu?.available === false ? null : hardware?.gpu?.vramUsedMb ?? null,
          vramTotalMb: hardware?.gpu?.vramTotalMb ?? null,
          gpuModel: hardware?.gpu?.model ?? null,
        },
      }),
    [hardware],
  );

  return (
    <section
      data-testid="pccenter-explicacoes"
      className="bg-card cyber-border rounded-xl p-6 space-y-6"
      aria-labelledby="pccenter-explicacoes-titulo"
    >
      <header className="flex items-center gap-2">
        <HelpCircle className="w-5 h-5 text-primary" aria-hidden="true" />
        <div>
          <h2 id="pccenter-explicacoes-titulo" className="text-lg font-semibold">{text("Explicações locais", "Local explanations")}</h2>
          <p className="text-xs text-muted-foreground">
            {text("O que foi medido, o que é cache, o que é inferência e o que continua desconhecido. Nada daqui é diagnóstico.", "What was measured, what is cached, what is inferred and what is still unknown. None of this is a diagnosis.")}
          </p>
        </div>
      </header>

      <div className="space-y-2">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{text("Factos", "Facts")}</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-muted-foreground font-mono">
              <tr>
                <th className="py-1 pr-3">{text("Leitura", "Reading")}</th>
                <th className="py-1 pr-3">{text("Valor", "Value")}</th>
                <th className="py-1 pr-3">{text("Fonte · sensor · instante", "Source · sensor · time")}</th>
                <th className="py-1">{text("Estado", "Status")}</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums">
              {explicacoes.fatos.map((facto) => (
                <tr key={facto.id} className="border-t border-border/60">
                  <td className="py-1 pr-3 text-foreground">{tx(facto.rotulo)}</td>
                  <td className="py-1 pr-3" title={facto.motivo ? tx(facto.motivo) : undefined}>{formatarValor(facto.valor, facto.unidade)}</td>
                  <td className="py-1 pr-3 text-muted-foreground text-xs">
                    {[facto.fonte ? tx(facto.fonte) : facto.fonte, facto.sensor, facto.medidoEm ? text(`lido ${facto.medidoEm}`, `read ${facto.medidoEm}`) : text("instante não publicado", "time not published")].filter(Boolean).join(" · ")}
                  </td>
                  <td className={`py-1 text-xs ${CLASSE_CERTEZA[facto.certeza]}`}>{tx(ETIQUETA_CERTEZA[facto.certeza])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{text("Hipóteses", "Hypotheses")}</h3>
        <p className="text-xs text-muted-foreground">{(language === "en" ? TEXTO_RESUMO_EN : TEXTO_RESUMO)[explicacoes.resumo]}</p>
        {explicacoes.hipoteses.length > 0 && (
          <ul className="space-y-3">
            {explicacoes.hipoteses.map((h) => (
              <li key={h.id} className="rounded-lg border border-border bg-secondary/30 p-3">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 mt-0.5 text-primary shrink-0" aria-hidden="true" />
                  <div className="space-y-1">
                    <p className="text-sm text-foreground">{tx(h.descricao)}</p>
                    <p className="text-xs font-mono text-muted-foreground">{text("certeza", "certainty")}: {tx(h.certeza)}</p>
                    <p className="text-xs text-muted-foreground">{text("Base", "Based on")}: {h.base.join(", ")}</p>
                    <p className="text-xs text-muted-foreground">{text("Contra", "Against")}: {h.contra.map(tx).join("; ")}</p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{text("Recomendações locais", "Local recommendations")}</h3>
        {explicacoes.recomendacoes.length === 0 ? (
          <p className="text-sm text-muted-foreground">{text("Nada a recomendar com base nas leituras atuais.", "Nothing to recommend based on the current readings.")}</p>
        ) : (
          <ul className="space-y-2">
            {explicacoes.recomendacoes.map((r) => (
              <li key={r.id} className="flex items-start gap-2 text-sm">
                <ShieldCheck className="w-4 h-4 mt-0.5 text-primary shrink-0" aria-hidden="true" />
                <span>
                  {tx(r.descricao)}{" "}
                  <span className="text-xs text-muted-foreground font-mono">
                    · {text("risco", "risk")} {tx(r.risco)} · {text("reversível", "reversible")}: {r.reversivel ? text("sim", "yes") : text("não", "no")}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{text("Riscos e reversibilidade", "Risks and reversibility")}</h3>
        <ul className="space-y-1 text-xs text-muted-foreground">
          {explicacoes.riscos.map((r) => (
            <li key={r.id}>
              <span className="text-foreground">{tx(r.descricao)}</span> {tx(r.reversibilidade)}
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-lg border border-border bg-secondary/20 p-3 space-y-1" data-testid="pccenter-matriz">
        <p className="text-sm text-foreground">{text("MATRIX — opção consentida", "MATRIX: opt-in option")}</p>
        <p className="text-xs text-muted-foreground">
          {tx(explicacoes.matriz.nota)} {text("Estado", "Status")}: <span className="font-mono">{explicacoes.matriz.estado}</span>.
        </p>
        <button
          type="button"
          disabled
          aria-disabled="true"
          className="mt-1 rounded-md border border-border px-3 py-1.5 text-xs text-muted-foreground/70 cursor-not-allowed"
          title={text("Requer consentimento explícito num contrato próprio; indisponível nesta versão.", "Requires explicit consent under its own agreement; unavailable in this version.")}
        >
          {text("Ativar MATRIX (requer consentimento)", "Enable MATRIX (requires consent)")}
        </button>
      </div>

      <p className="text-xs text-muted-foreground" data-testid="pccenter-assistente">
        {text("Assistente externo: não integrado nesta secção — ", "External assistant: not part of this section. ")}{tx(explicacoes.assistente.motivo)}
      </p>

      <ul className="space-y-1 text-xs text-muted-foreground/80">
        {explicacoes.avisos.map((a) => (
          <li key={a}>• {tx(a)}</li>
        ))}
      </ul>
    </section>
  );
}
