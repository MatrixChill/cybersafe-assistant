/** Production detail remains accessible without replacing the lab's composition. */
import { useState } from "react";
import { useAppLanguage } from "@/contexts/AppLanguageContext";
import {
  buildFindingGuidance,
  FINDING_SEVERITY_LABEL,
  FINDING_SEVERITY_LABEL_EN,
} from "@cybersafe/shared-types";
import type { DashboardProps } from "./LabDashboard";
import type { HardwareSnapshot } from "@cybersafe/shared-types";
import {
  explainProtectionScore,
  realtimeProtectionCopy,
} from "@/lib/protectionHealth";
import { cpuUsageDisplay } from "@/lib/cpuUsage";
import { ramUsageDisplay } from "@/lib/ramUsageDisplay";
import { networkReadingDisplay } from "@/lib/networkReadings";
import { formatGb, formatPercent, diskReadLabel } from "@/lib/diskDisplay";
const level = {
  good: "Estável",
  attention: "Atenção",
  critical: "Crítico",
  unknown: "Sem leitura",
};
const levelEn: typeof level = {
  good: "Stable",
  attention: "Attention",
  critical: "Critical",
  unknown: "No reading",
};
const rate = (v: number | null, language: "pt-PT" | "en" = "pt-PT") =>
  v === null
    ? (language === "en" ? "No reading" : "Sem leitura")
    : v < 1024
      ? `${v} B/s`
      : `${(v / 1024).toLocaleString(language === "en" ? "en-GB" : "pt-PT", { maximumFractionDigits: 1 })} KB/s`;
function vram(gpu: HardwareSnapshot["gpu"] | undefined, language: "pt-PT" | "en" = "pt-PT") {
  const en = language === "en";
  const total =
    typeof gpu?.vramTotalMb === "number" &&
    Number.isFinite(gpu.vramTotalMb) &&
    gpu.vramTotalMb > 0
      ? gpu.vramTotalMb
      : null;
  const used =
    typeof gpu?.vramUsedMb === "number" &&
    Number.isFinite(gpu.vramUsedMb) &&
    gpu.vramUsedMb >= 0 &&
    (total === null || gpu.vramUsedMb <= total)
      ? gpu.vramUsedMb
      : null;
  const gb = (n: number) =>
    (n / 1024).toLocaleString(en ? "en-GB" : "pt-PT", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
  return total === null
    ? used === null
      ? (en ? "VRAM no reading" : "VRAM sem leitura")
      : en ? `VRAM ${gb(used)} GB used · capacity no reading` : `VRAM ${gb(used)} GB usados · capacidade sem leitura`
    : used === null
      ? (en ? `VRAM capacity ${gb(total)} GB · usage no reading` : `VRAM capacidade ${gb(total)} GB · uso sem leitura`)
      : en ? `VRAM ${gb(used)} of ${gb(total)} GB` : `VRAM ${gb(used)} de ${gb(total)} GB`;
}
export function LabDiagnostics(p: DashboardProps) {
  const [mount, setMount] = useState<string | null>(null);
  const { language, text } = useAppLanguage();
  const score = typeof p.dashboard.riskScore === "number" && Number.isFinite(p.dashboard.riskScore)
    ? p.dashboard.riskScore : null;
  const info =
    score !== null && p.dashboard.engineHealth
      ? explainProtectionScore(score, p.dashboard.engineHealth)
      : null;
  const cpu = cpuUsageDisplay(p.hardware?.cpu, language),
    ram = ramUsageDisplay(p.hardware?.ram, language),
    net = networkReadingDisplay(p.hardware?.network, language);
  const disk = p.hardware?.disk,
    volumes = disk?.volumes.filter((v) => v.kind === "working") ?? [];
  const volume =
    volumes.find((v) => v.mount === mount) ??
    volumes.find((v) => v.mount === disk?.primary?.mount) ??
    volumes[0];
  const rt = realtimeProtectionCopy(p.realtime);
  return (
    <details className="dashboard-diagnostics">
      <summary>{text("Diagnóstico e leituras detalhadas", "Diagnostics and detailed readings")}</summary>
      {p.serviceConnected !== true && (
        <p role="status">
          {text(
            "Sem ligação ao serviço. Valores da última leitura conhecida; não são um estado atual.",
            "No connection to the service. Values from the last known reading; they are not a current state.",
          )}
        </p>
      )}
      <section>
        <h3>{text("Pontuação de proteção", "Protection score")}</h3>
        <p>
          {score === null ? text("Sem leitura", "No reading") : `${score}/100`}
          {text(
            ". Indicador de risco observado. Não confirma cobertura completa.",
            ". Observed risk indicator. It does not confirm full coverage.",
          )}
        </p>
        <p>
          {info
            ? text(
                `${info.activeEngines} de ${info.totalEngines} motores ativos · máximo possível ${info.maxPossible}`,
                `${info.activeEngines} of ${info.totalEngines} engines active · highest possible ${info.maxPossible}`,
              )
            : text("Motores sem leitura: o teto não se calcula", "Engines not read: the ceiling cannot be calculated")}
        </p>
        {info && info.threatPenalty > 0 && (
          <p>−{info.threatPenalty}{text(" por ameaças", " for threats")}</p>
        )}
        {p.dashboard.engineHealth &&
          (p.dashboard.engineHealth.realtimeLoss?.queueRejections ??
            p.dashboard.engineHealth.realtimeDroppedEvents ??
            0) > 0 && (
            <p>
              {p.dashboard.engineHealth.realtimeLoss?.queueRejections ??
                p.dashboard.engineHealth.realtimeDroppedEvents}{" "}
              {text(
                "tentativas de análise rejeitadas. Cobertura incompleta ou não confirmada.",
                "scan attempts rejected. Coverage incomplete or not confirmed.",
              )}
            </p>
          )}
        <p>
          {text("Proteção em tempo real: ", "Real-time protection: ")}
          {rt?.text ?? text("Monitorização não verificada", "Monitoring not verified")}
        </p>
      </section>
      <section>
        <h3>{text("Estado do PC", "PC status")}</h3>
        <p>{p.pcState ? (language === "en" ? levelEn : level)[p.pcState.overall] : text("Sem leitura", "No reading")}</p>
        {p.pcState && (
          <p>
            {text(
              `${p.pcState.counts.urgent} agora · ${p.pcState.counts.attention} problema(s) · Melhorias: ${p.pcState.counts.recommended} · ${p.pcState.counts.informative} nota(s)`,
              `${p.pcState.counts.urgent} now · ${p.pcState.counts.attention} problem(s) · Improvements: ${p.pcState.counts.recommended} · ${p.pcState.counts.informative} note(s)`,
            )}
          </p>
        )}
        {p.pcState?.findings.map((f) => {
          const g = buildFindingGuidance(f);
          return (
            <details key={f.id}>
              <summary>
                {f.title} · {(language === "en" ? FINDING_SEVERITY_LABEL_EN : FINDING_SEVERITY_LABEL)[f.severity]}
              </summary>
              <p>{g.significado}</p>
              {g.dado.length > 0 && (
                <div>
                  <h4>{text("Dado", "Data")}</h4>
                  {g.dado.map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                </div>
              )}
              {g.orientacao && <p>{g.orientacao}</p>}
            </details>
          );
        })}
      </section>
      <section>
        <h3>{text("Leituras do computador", "Computer readings")}</h3>
        <dl>
          <dt>CPU</dt>
          <dd>{cpu.text}</dd>
          <dt>RAM</dt>
          <dd>{ram.text}</dd>
          <dt>GPU</dt>
          <dd>{vram(p.hardware?.gpu, language)}</dd>
          <dt>{text("Rede", "Network")}</dt>
          <dd>
            ↓ {rate(net.rxSec, language)} · ↑ {rate(net.txSec, language)} {net.label}
          </dd>
        </dl>
      </section>
      <section>
        <h3>{text("Disco", "Disk")}</h3>
        {disk && <p>{diskReadLabel(disk, language)}</p>}
        {volumes.length > 1 && (
          <label>
            {text("Volume de trabalho", "Working volume")}
            <select
              value={volume?.mount}
              onChange={(e) => setMount(e.target.value)}
            >
              {volumes.map((v) => (
                <option key={v.mount} value={v.mount}>
                  {v.mount}
                </option>
              ))}
            </select>
          </label>
        )}
        <p>
          {volume
            ? text(
                `${volume.mount} · ${formatGb(volume.freeGb)} livres · ${formatPercent(volume.usagePercent)} usado`,
                `${volume.mount} · ${formatGb(volume.freeGb)} free · ${formatPercent(volume.usagePercent)} used`,
              )
            : text("Sem leitura do volume do sistema", "No reading of the system volume")}
        </p>
        {disk?.volumes.some((v) => v.kind === "system-reserved") && (
          <p>
            {text(
              "Partições reservadas do sistema não são volumes de trabalho e não se escolhem.",
              "System-reserved partitions are not working volumes and cannot be selected.",
            )}
          </p>
        )}
      </section>
    </details>
  );
}
