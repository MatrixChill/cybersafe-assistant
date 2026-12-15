const surface = document.getElementById("surface");
const headline = document.getElementById("headline");
const status = document.getElementById("status");
const reading = document.getElementById("reading");
const scan = document.getElementById("scan");
const progress = document.getElementById("progress");
const details = document.getElementById("details");
const open = document.getElementById("open");
const expand = document.getElementById("expand");
const hide = document.getElementById("hide");
const move = document.getElementById("move");
const display = document.getElementById("display");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const reportMotion = () => window.island.setMotionAllowed(!reducedMotion.matches);
reducedMotion.addEventListener("change", reportMotion);
let firstReading = true;
const metrics = Object.fromEntries(["cpu", "ram", "gpu", "disk", "network", "memory"].map(key => [key, document.getElementById(key)]));

function renderTelemetry(view, en) {
  const telemetry = view.telemetry;
  const number = new Intl.NumberFormat(view.language, { maximumFractionDigits: 1 });
  const rate = value => value == null ? "—" : value >= 1_048_576
    ? `${number.format(value / 1_048_576)} MiB/s`
    : `${number.format(value / 1024)} KiB/s`;
  for (const id of ["cpu", "ram", "gpu", "disk"]) {
    const value = telemetry?.[id];
    metrics[id].textContent = value == null ? "—" : `${number.format(value)}%`;
    const meter = metrics[id].nextElementSibling;
    meter.toggleAttribute("hidden", value == null);
    meter.firstElementChild.setAttribute("width", value ?? 0);
  }
  document.getElementById("disk-label").textContent = en ? "Main disk used" : "Disco principal ocupado";
  document.getElementById("network-label").textContent = en ? "Network · RX / TX" : "Rede · receção / envio";
  metrics.network.textContent = telemetry?.rx == null && telemetry?.tx == null
    ? "—"
    : `${rate(telemetry?.rx)} / ${rate(telemetry?.tx)}`;
  document.getElementById("memory-label").textContent = en ? "Interface · working set" : "Interface · memória residente";
  metrics.memory.textContent = telemetry?.interfaceMemory == null ? "—" : `${number.format(telemetry.interfaceMemory)} MiB`;
  for (const metric of Object.values(metrics)) {
    if (metric.textContent === "—") metric.setAttribute("aria-label", en ? "No current reading" : "Sem leitura atual");
    else metric.removeAttribute("aria-label");
  }
}

window.island.onReading(view => {
  if (firstReading) {
    firstReading = false;
    reportMotion();
  }
  document.documentElement.lang = view.language;
  const en = view.language === "en";
  surface.hidden = false;
  surface.dataset.mode = view.mode;
  surface.dataset.alert = String(view.alert);
  headline.textContent = view.alertText ?? "CyberSafe";
  if (status.textContent !== view.protection) status.textContent = view.protection;
  reading.hidden = view.scan === null;
  scan.textContent = view.scan ?? "";
  progress.hidden = view.progress === null;
  if (view.progress === null) progress.removeAttribute("value");
  else progress.value = view.progress;
  progress.setAttribute("aria-label", en ? "Scan progress" : "Progresso da análise");
  if (!view.expanded && details.contains(document.activeElement)) expand.focus();
  details.hidden = !view.expanded;
  details.inert = !view.expanded;
  expand.setAttribute("aria-expanded", String(view.expanded));
  expand.textContent = view.expanded ? "−" : "+";
  expand.setAttribute("aria-label", view.expanded ? (en ? "Collapse" : "Recolher") : (en ? "Expand" : "Expandir"));
  hide.setAttribute("aria-label", en ? "Hide Island" : "Ocultar Island");
  open.textContent = en ? "Open CyberSafe" : "Abrir CyberSafe";
  if (view.expanded) {
    const placements = en ? { left: "Left", center: "Centre", right: "Right" } : { left: "Esquerda", center: "Centro", right: "Direita" };
    move.textContent = placements[view.placement];
    move.setAttribute("aria-label", `${en ? "Position" : "Posição"}: ${move.textContent}`);
    display.textContent = en ? "Next display" : "Outro monitor";
    display.hidden = !view.multipleDisplays;
    renderTelemetry(view, en);
  }
});
expand.addEventListener("click", () => window.island.toggleExpanded());
hide.addEventListener("click", () => window.island.hide());
open.addEventListener("click", () => window.island.openApp());
move.addEventListener("click", () => window.island.move());
display.addEventListener("click", () => window.island.nextDisplay());
document.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  if (expand.getAttribute("aria-expanded") === "true") {
    window.island.toggleExpanded();
    expand.focus();
  } else window.island.hide();
});
