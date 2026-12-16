import type { ReactNode } from "react";
import { Cpu, HardDrive, MemoryStick, Monitor, Thermometer } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppLanguage } from "@/contexts/AppLanguageContext";
import type { HardwareSnapshot, PcState } from "@cybersafe/shared-types";
import { cpuUsageDisplay } from "@/lib/cpuUsage";
import { ramUsageDisplay } from "@/lib/ramUsageDisplay";
import { networkReadingDisplay } from "@/lib/networkReadings";
import { temperatureDisplay } from "@/lib/temperature";
import { gpuPresence, GPU_ABSENT_LABEL, GPU_PENDING_LABEL } from "@/lib/gpuDisplay";
import { TelemetrySparkline, useTelemetryHistory } from "@/components/TelemetrySparkline";
import { leiturasDe, type HelpersLeitura, type LeituraTemperatura, type LeiturasResolvidas } from "@/lib/pccenter/explanations";
import { SECOES_VISUAIS, secoesPorModo } from "@/lib/pccenter/visualMap";

export type ModoVisual = "simples" | "avancado";
export type OrigemDados = "LIVE" | "CACHED" | "UNAVAILABLE";

interface PcCenterVisualProps {
  hardware: HardwareSnapshot | null;
  pcState?: PcState | null;
  dataOrigin?: OrigemDados;
  modo?: ModoVisual;
  /** Vistas originais (SimpleView/AdvancedView): o port NÃO as substitui. */
  children?: ReactNode;
}

const HELPERS: HelpersLeitura = {
  cpuUsage: (cpu) => cpuUsageDisplay(cpu as never),
  ramUsage: (ram) => ramUsageDisplay(ram as never),
  rede: (rede) => networkReadingDisplay(rede as never),
  temperatura: (valor) => temperatureDisplay(valor),
  presencia: (gpu) => gpuPresence(gpu as never),
};

/** Badges EN para o idioma inglês; os estados internos nunca aparecem crus. */
const ETIQUETA_EN: Record<string, string> = {
  available: "measured",
  stale: "cache",
  unavailable: "unavailable",
  pending: "reading",
  waiting: "collecting",
  present: "detected",
  absent: "not detected",
  error: "read error",
  unconfirmed: "not confirmed",
};

/** Badges em PT-PT — nunca os estados internos em inglês. */
const ETIQUETA: Record<string, string> = {
  available: "medido",
  stale: "cache",
  unavailable: "indisponível",
  pending: "a ler",
  waiting: "a recolher",
  present: "detetada",
  absent: "não detetada",
  error: "erro de leitura",
  unconfirmed: "não confirmado",
};

function tomDe(estado: string): "ok" | "cache" | "unknown" {
  if (estado === "available" || estado === "present") return "ok";
  if (estado === "stale") return "cache";
  return "unknown";
}

function Etiqueta({ estado }: { estado: string }) {
  const { language } = useAppLanguage();
  const etiquetas = language === "en" ? ETIQUETA_EN : ETIQUETA;
  const tom = tomDe(estado);
  return (
    <span className={cn(
      "rounded px-1.5 py-0.5 text-[10px] font-mono uppercase",
      tom === "ok" && "bg-primary/10 text-primary",
      tom === "cache" && "bg-secondary/60 text-muted-foreground",
      tom === "unknown" && "bg-secondary/40 text-muted-foreground/70",
    )}>{etiquetas[estado] ?? estado}</span>
  );
}

/** Estado honesto da utilização da GPU: `usageStatus` manda; presence é eixo próprio. */
function estadoUsoGpu(gpu: HardwareSnapshot["gpu"], presence: string): { estado: string; valor: number | null } {
  if (!gpu || presence !== "present") return { estado: presence, valor: null };
  const s = gpu.usageStatus ?? null;
  const v = typeof gpu.usagePercent === "number" && Number.isFinite(gpu.usagePercent) ? gpu.usagePercent : null;
  if (s === "error" || s === "unavailable") return { estado: "unavailable", valor: null };
  if (s === "stale") return v != null ? { estado: "stale", valor: v } : { estado: "unavailable", valor: null };
  return v != null ? { estado: "available", valor: v } : { estado: "unavailable", valor: null };
}

function Metrica(props: { icone: ReactNode; nome: string; valor: string; unidade?: string; detalhe: string; estado: string; amostras: { value: number; timestamp: number }[]; max?: number; acessivel: string }) {
  return (
    <div className="bg-card cyber-border rounded-xl p-4 space-y-2">
      <div className="flex items-center gap-2 text-muted-foreground">
        {props.icone}
        <span className="text-xs uppercase font-mono">{props.nome}</span>
        <span className="ml-auto"><Etiqueta estado={props.estado} /></span>
      </div>
      <p className="font-mono tabular-nums text-2xl text-foreground">
        {props.valor}{props.unidade ? <span className="text-sm text-muted-foreground"> {props.unidade}</span> : null}
      </p>
      <TelemetrySparkline samples={props.amostras} max={props.max} height={36} label={props.nome} unit={props.unidade} currentState={props.estado} accessibleLabel={props.acessivel} color="var(--primary)" />
      <p className="text-[11px] text-muted-foreground font-mono truncate" title={props.detalhe}>{props.detalhe}</p>
    </div>
  );
}

function LinhaTemperatura({ rotulo, leitura, fonte, sensor, medidoEm, semIdentidade }: { rotulo: string; leitura: LeituraTemperatura; fonte: string | null; sensor: string | null; medidoEm: string | null; semIdentidade?: boolean }) {
  const valor = leitura.state === "available" || leitura.state === "stale" ? `${leitura.value}°C` : "—";
  const { text } = useAppLanguage();
  const prov = [fonte, semIdentidade ? null : sensor, medidoEm ? text(`lido ${medidoEm}`, `read ${medidoEm}`) : text("instante não publicado", "time not published")].filter(Boolean).join(" · ");
  return (
    <li className="flex items-baseline gap-2">
      <Thermometer className="w-4 h-4 text-muted-foreground self-center" />
      <span className="text-muted-foreground">{rotulo}</span>
      <strong className="font-mono tabular-nums">{valor}</strong>
      <Etiqueta estado={leitura.state} />
      <span className="ml-auto text-[11px] text-muted-foreground font-mono truncate" title={prov}>{prov}</span>
    </li>
  );
}

/**
 * Adaptação da composição LAB V2 para o PC Center: cabeçalho, faixa de métricas
 * e faixa de temperaturas ACIMA das vistas originais, que continuam a ser
 * renderizadas como `children` (nenhum detalhe é substituído).
 */
export default function PcCenterVisual({ hardware, dataOrigin, modo = "simples", children }: PcCenterVisualProps) {
  const leituras: LeiturasResolvidas = leiturasDe(hardware, HELPERS);
  const cpu = leituras.cpu;
  const ram = leituras.ram;
  const gpu = leituras.gpu;
  const presence = gpu?.presence ?? "pending";
  const usoGpu = estadoUsoGpu(hardware?.gpu ?? null, presence);
  const { language, text } = useAppLanguage();
  const gpuPendente = text(GPU_PENDING_LABEL, "No GPU reading");
  const gpuAusente = text(GPU_ABSENT_LABEL, "Not detected");

  const histCpu = useTelemetryHistory("cpu", 2000);
  const histGpu = useTelemetryHistory("gpu", 2000);
  const histRam = useTelemetryHistory("ram", 2000);
  const histDisk = useTelemetryHistory("disk", 2000);

  const secoes = secoesPorModo(modo, SECOES_VISUAIS);
  const tem = (id: string) => secoes.some((s) => s.id === id);

  const origem: OrigemDados = hardware ? dataOrigin ?? "LIVE" : "UNAVAILABLE";
  const emCache = origem === "CACHED";
  const semLeitura = origem === "UNAVAILABLE";
  // A origem global rebaixa a apresentação: CACHED mantém o último valor como
  // cache; UNAVAILABLE não publica valor atual. Snapshot/helpers não mudam.
  const est = (s: string) => (semLeitura ? "unavailable" : emCache && (s === "available" || s === "present") ? "stale" : s);
  const val = <T,>(v: T | null): T | null => (semLeitura ? null : v);
  const temp = (t: LeituraTemperatura): LeituraTemperatura =>
    semLeitura ? { state: "unavailable", value: null } : emCache && t.state === "available" ? { state: "stale", value: t.value } : t;

  const cpuEstado = est(cpu.state);
  const gpuEstado = est(usoGpu.estado);
  const ramEstado = est(ram.state);
  const discoEstado = est(hardware?.disk?.usagePercent != null ? "available" : "unavailable");
  const cpuValor = val(cpu.value);
  const gpuValor = val(usoGpu.valor);
  const ramPercent = val(ram.state === "available" ? ram.value : ram.state === "stale" ? ram.cachedValue : null);
  const discoValor = val(hardware?.disk?.usagePercent ?? null);

  const ramDisp = ramUsageDisplay(hardware?.ram ?? null, language);
  const ramDetalhe = `${ramEstado === "stale" ? text("última leitura", "last reading") : ramEstado === "available" ? text("atual", "current") : text("sem leitura", "no reading")} · ${semLeitura ? "—" : ramDisp.usedText}${text(" de ", " of ")}${ramDisp.totalText}`;
  const instante = hardware?.timestamp ?? null;
  const origemTexto = origem === "LIVE" ? text("leitura atual", "current reading") : origem === "CACHED" ? `${text("última leitura guardada", "last saved reading")} · ${instante ?? text("instante não publicado", "time not published")}` : text("sem leitura nesta captura", "no reading in this capture");
  const origemEstado = origem === "LIVE" ? "available" : origem === "CACHED" ? "stale" : "unavailable";

  return (
    <div className="w-full space-y-6" data-testid="pccenter-visual-lab">
      {tem("cabecalho") && (
        <header className="bg-card cyber-border rounded-xl p-6">
          <p className="text-xs font-mono uppercase text-muted-foreground">{text("Computador / PC Center", "Computer / PC Center")}</p>
          <h2 className="text-2xl font-bold text-foreground">{text("Conhece o ritmo do teu PC.", "Get to know your PC's rhythm.")}</h2>
          <p className="text-sm text-muted-foreground">{text("Recursos, utilização e disponibilidade. Tudo no mesmo lugar.", "Resources, usage and availability. All in one place.")}</p>
          <div className="mt-4 flex flex-wrap items-center gap-3 text-xs font-mono">
            <span className="flex items-center gap-1.5 text-muted-foreground"><Monitor className="w-4 h-4" />{hardware?.system?.platform ?? text("sem leitura", "no reading")}</span>
            <Etiqueta estado={origemEstado} />
            <span className="text-muted-foreground">{origemTexto}</span>
          </div>
        </header>
      )}

      {tem("metricas") && (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4" aria-label={text("Recursos", "Resources")}>
          <Metrica icone={<Cpu className="w-4 h-4" />} nome={text("Processador", "Processor")} valor={cpuValor != null ? String(Math.round(cpuValor)) : "—"} unidade={cpuValor != null ? "%" : undefined} detalhe={`${hardware?.cpu?.cores ?? "—"}${text(" núcleos", " cores")} · ${hardware?.cpu?.speed ?? "—"} MHz`} estado={cpuEstado} amostras={histCpu} max={100} acessivel={text("Histórico de utilização do processador", "Processor usage history")} />
          <Metrica icone={<Monitor className="w-4 h-4" />} nome={text("Placa gráfica", "Graphics card")} valor={gpuValor != null ? String(Math.round(gpuValor)) : "—"} unidade={gpuValor != null ? "%" : undefined} detalhe={presence === "present" ? (hardware?.gpu?.model ?? "GPU") : presence === "pending" ? gpuPendente : gpuAusente} estado={gpuEstado} amostras={histGpu} max={100} acessivel={text("Histórico de utilização da placa gráfica", "Graphics card usage history")} />
          <Metrica icone={<MemoryStick className="w-4 h-4" />} nome={text("Memória", "Memory")} valor={ramPercent != null ? String(Math.round(ramPercent)) : "—"} unidade={ramPercent != null ? "%" : undefined} detalhe={ramDetalhe} estado={ramEstado} amostras={histRam} max={100} acessivel={text("Histórico de utilização da memória", "Memory usage history")} />
          <Metrica icone={<HardDrive className="w-4 h-4" />} nome={text("Armazenamento", "Storage")} valor={discoValor != null ? String(Math.round(discoValor)) : "—"} unidade={discoValor != null ? "%" : undefined} detalhe={`${semLeitura ? text("sem leitura", "no reading") : hardware?.disk?.usedGb != null ? `${hardware.disk.usedGb.toFixed(1)} GB` : "—"}${text(" de ", " of ")}${hardware?.disk?.totalGb != null ? `${hardware.disk.totalGb} GB` : "—"}`} estado={discoEstado} amostras={histDisk} max={100} acessivel={text("Histórico de utilização do disco", "Disk usage history")} />
        </section>
      )}

      {tem("temperaturas") && (
        <section className="bg-card cyber-border rounded-xl p-6 space-y-3" aria-label={text("Temperaturas e sensores", "Temperatures and sensors")}>
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{text("Temperaturas e sensores", "Temperatures and sensors")}</h3>
          <ul className="space-y-2 text-sm">
            <LinhaTemperatura rotulo="CPU" leitura={temp(leituras.cpuTemp)} fonte={text("snapshot do serviço", "service snapshot")} sensor={null} medidoEm={null} />
            {gpu ? (
              <>
                <LinhaTemperatura rotulo={text("GPU · núcleo", "GPU · core")} leitura={temp(gpu.core)} fonte={gpu.source} sensor={gpu.sensor} medidoEm={gpu.updatedAt} />
                <LinhaTemperatura rotulo="GPU · hotspot" leitura={temp(gpu.hotspot)} fonte={gpu.source} sensor={null} medidoEm={gpu.updatedAt} semIdentidade />
                <LinhaTemperatura rotulo="GPU · memory junction" leitura={temp(gpu.memoryJunction)} fonte={gpu.source} sensor={null} medidoEm={gpu.updatedAt} semIdentidade />
              </>
            ) : (
              <li className="text-xs text-muted-foreground font-mono">{presence === "pending" ? gpuPendente : gpuAusente}</li>
            )}
          </ul>
        </section>
      )}

      {/* Vistas ORIGINAIS preservadas: SimpleView/AdvancedView com HardwareDetailPanel,
          perCore, frequência, discos físicos e demais detalhe. */}
      {children}
    </div>
  );
}
