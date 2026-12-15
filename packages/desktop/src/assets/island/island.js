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

window.island.onReading(view => {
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
  details.hidden = !view.expanded;
  expand.setAttribute("aria-expanded", String(view.expanded));
  expand.textContent = view.expanded ? "−" : "+";
  expand.setAttribute("aria-label", view.expanded ? (en ? "Collapse" : "Recolher") : (en ? "Expand" : "Expandir"));
  hide.setAttribute("aria-label", en ? "Hide Island" : "Ocultar Island");
  open.textContent = en ? "Open CyberSafe" : "Abrir CyberSafe";
});
expand.addEventListener("click", () => window.island.toggleExpanded());
hide.addEventListener("click", () => window.island.hide());
open.addEventListener("click", () => window.island.openApp());
document.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  if (expand.getAttribute("aria-expanded") === "true") {
    window.island.toggleExpanded();
    expand.focus();
  } else window.island.hide();
});
