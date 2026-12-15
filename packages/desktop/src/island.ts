import { BrowserWindow, ipcMain, screen } from "electron";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { languageText, type AppLanguage, type HardwareSnapshot, type ResourceControllerState } from "@cybersafe/shared-types";
import { islandTelemetry } from "./island-telemetry.js";
import { protectionLine, scanLine, trayProtectionLevel, type TrayProtectionInfo } from "./tray-menu.js";

type IslandMode = "compact" | "activity" | "expanded" | "alert";
export type IslandStatus = {
  info: TrayProtectionInfo;
  language: AppLanguage;
  suspended: boolean;
  resources?: ResourceControllerState;
};

export type IslandPlacement = "left" | "center" | "right";
type IslandOptions = {
  readHardware?: () => Promise<HardwareSnapshot>;
  placement?: IslandPlacement;
  savePlacement?: (placement: IslandPlacement) => void;
};

const sizes: Record<IslandMode, readonly [number, number]> = {
  compact: [312, 64], activity: [364, 104], expanded: [424, 284], alert: [396, 112],
};

const MORPH_MS = 210;
const MORPH_STEP_MS = 32;

function islandProtection(info: TrayProtectionInfo, language: AppLanguage) {
  if (!info.serviceRunning) return languageText(language, "Serviço indisponível", "Service unavailable");
  if (info.pausedUntil && Date.parse(info.pausedUntil) > Date.now()) {
    return languageText(language, "Proteção em pausa", "Protection paused");
  }
  if (info.protectionEnabled === false) return languageText(language, "Proteção desativada", "Protection disabled");
  if (info.status === "safe" && trayProtectionLevel(info) !== "protected") {
    return languageText(language, "Proteção não confirmada", "Protection unconfirmed");
  }
  return protectionLine({ ...info, score: null }, language);
}

export function islandPresentation({ info, language }: IslandStatus, expanded: boolean) {
  const completedScan = info.serviceRunning && info.scan?.status === "completed" ? info.scan : null;
  const detection = (completedScan?.threatsFound ?? 0) > 0;
  const incomplete = (completedScan?.filesInconclusive ?? 0) > 0;
  const critical = info.serviceRunning && info.status === "critical";
  const alert = critical || detection || incomplete;
  const activity = info.serviceRunning && info.scan?.status === "running";
  const mode: IslandMode = expanded ? "expanded" : alert ? "alert" : activity ? "activity" : "compact";
  const reported = info.scan?.status === "running" ? info.scan.progress : null;
  const progress = activity && typeof reported === "number" && Number.isFinite(reported)
    && reported > 0 && reported < 100 ? Math.max(1, Math.min(99, Math.round(reported))) : null;
  return {
    mode, alert, expanded, language, progress,
    protection: detection ? languageText(language, "Deteção na última análise", "Detection in the last scan")
      : incomplete && !critical ? languageText(language, "Há ficheiros inconclusivos", "Some files are inconclusive")
        : islandProtection(info, language),
    scan: info.serviceRunning && (activity || alert || expanded) ? scanLine(info.scan, language) : null,
    alertText: critical || detection ? languageText(language, "Atenção necessária", "Attention needed")
      : incomplete ? languageText(language, "Cobertura limitada", "Limited coverage") : null,
  };
}

export function islandBounds(workArea: Electron.Rectangle, mode: IslandMode, placement: IslandPlacement = "center") {
  const [desiredWidth, desiredHeight] = sizes[mode];
  const width = Math.min(desiredWidth, workArea.width);
  const height = Math.min(desiredHeight, workArea.height);
  return {
    x: workArea.x + (placement === "center" ? Math.floor((workArea.width - width) / 2)
      : placement === "left" ? Math.min(12, workArea.width - width) : Math.max(0, workArea.width - width - 12)),
    y: workArea.y + Math.min(12, workArea.height - height),
    width, height,
  };
}

export function createIslandWindow(root: string, openApp: () => void, updateMenu: () => void, options: IslandOptions = {}) {
  let window: BrowserWindow | null = null;
  let current: IslandStatus | null = null;
  let enabled = false;
  let expanded = false;
  let ready = false;
  let lastFrame: string | null = null;
  let mode: IslandMode | null = null;
  let motionAllowed = false;
  let morphTimer: ReturnType<typeof setTimeout> | null = null;
  let placement = options.placement ?? "center";
  let displayId: number | null = null;
  let snapshot: HardwareSnapshot | null = null;
  let requestFlight: Promise<HardwareSnapshot> | null = null;
  let lastRequest = Number.NEGATIVE_INFINITY;
  const document = join(root, "assets", "island", "index.html");
  const documentUrl = pathToFileURL(document).href;

  function destroyWindow() {
    const old = window;
    window = null;
    ready = false;
    lastFrame = null;
    mode = null;
    snapshot = null;
    lastRequest = Number.NEGATIVE_INFINITY;
    stopMorph();
    motionAllowed = false;
    if (old && !old.isDestroyed()) old.destroy();
  }

  function display() {
    return screen.getAllDisplays().find(item => item.id === displayId)
      ?? (window?.isVisible() ? screen.getDisplayMatching(window.getBounds())
        : screen.getDisplayNearestPoint(screen.getCursorScreenPoint()));
  }

  function stopMorph() {
    if (morphTimer !== null) clearTimeout(morphTimer);
    morphTimer = null;
  }

  function position(mode: IslandMode, animate = false) {
    stopMorph();
    const owner = window;
    if (!owner || owner.isDestroyed()) return;
    const target = islandBounds(display().workArea, mode, placement);
    const currentBounds = owner.getBounds();
    const dimensions = ["x", "y", "width", "height"] as const;
    if (dimensions.every(key => currentBounds[key] === target[key])) return;
    if (!animate || !motionAllowed || !owner.isVisible()) {
      owner.setBounds(target);
      return;
    }

    const started = performance.now();
    const tick = () => {
      if (window !== owner || owner.isDestroyed()) return;
      const progress = Math.min(1, (performance.now() - started) / MORPH_MS);
      const eased = 1 - (1 - progress) ** 3;
      const value = (key: typeof dimensions[number]) =>
        Math.round(currentBounds[key] + (target[key] - currentBounds[key]) * eased);
      owner.setBounds({ x: value("x"), y: value("y"), width: value("width"), height: value("height") });
      morphTimer = progress === 1 ? null : setTimeout(tick, MORPH_STEP_MS);
    };
    morphTimer = setTimeout(tick, MORPH_STEP_MS);
  }

  function requestTelemetry() {
    if (!expanded || !ready || !current?.info.serviceRunning || !options.readHardware || requestFlight) return;
    const now = performance.now();
    if (now - lastRequest < 9_000) return;
    lastRequest = now;
    const owner = window;
    const flight = options.readHardware();
    requestFlight = flight;
    void flight.then(value => {
      if (window === owner && expanded && current?.info.serviceRunning) snapshot = value;
    }, () => {
      if (window === owner) snapshot = null;
    }).finally(() => {
      requestFlight = null;
      if (window === owner) {
        lastRequest = performance.now();
        update();
      }
    });
  }

  function update() {
    if (!enabled || !current || current.suspended) {
      expanded = false;
      destroyWindow();
      return;
    }
    if (!current.info.serviceRunning) snapshot = null;
    const view = islandPresentation(current, expanded);
    if (window === null) {
      const created = new BrowserWindow({
        ...islandBounds(display().workArea, view.mode, placement),
        title: "CyberSafe Island", show: false, frame: false, transparent: true,
        alwaysOnTop: true, skipTaskbar: true, resizable: false, fullscreenable: false, movable: false,
        webPreferences: {
          preload: join(root, "assets", "island", "preload.cjs"), sandbox: true, nodeIntegration: false,
          contextIsolation: true, partition: "cybersafe-island",
        },
      });
      window = created;
      created.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
      created.webContents.on("will-navigate", event => event.preventDefault());
      created.on("closed", () => {
        if (window !== created) return;
        window = null;
        enabled = false;
        expanded = false;
        destroyWindow();
        updateMenu();
      });
      void created.loadFile(document).then(() => {
        if (window !== created) return;
        ready = true;
        update();
        if (window === created) created.showInactive();
      }).catch(() => {
        if (window !== created) return;
        enabled = false;
        destroyWindow();
        updateMenu();
      });
      return;
    }
    if (!ready) return;
    requestTelemetry();
    const payload = {
      ...view, placement,
      multipleDisplays: screen.getAllDisplays().length > 1,
      telemetry: expanded ? islandTelemetry(snapshot, current.resources) : null,
    };
    const frame = JSON.stringify(payload);
    if (frame === lastFrame) return;
    lastFrame = frame;
    if (mode !== view.mode) position(view.mode, mode !== null && !view.alert);
    mode = view.mode;
    window.webContents.send("island:reading", payload);
  }

  const handleAction = (event: Electron.IpcMainEvent, action: unknown) => {
    if (!window || event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame
      || event.senderFrame?.url !== documentUrl) return;
    if (action === "motion-on" || action === "motion-off") {
      motionAllowed = action === "motion-on";
      if (!motionAllowed && mode) position(mode);
    } else if (action === "expand") {
      expanded = !expanded;
      if (!expanded) {
        snapshot = null;
        lastRequest = Number.NEGATIVE_INFINITY;
      }
      update();
    } else if (action === "hide") {
      enabled = false;
      update();
      updateMenu();
    } else if (action === "open") {
      openApp();
    } else if (action === "placement" && expanded) {
      placement = placement === "center" ? "left" : placement === "left" ? "right" : "center";
      options.savePlacement?.(placement);
      if (mode) position(mode);
      update();
    } else if (action === "display" && expanded) {
      const displays = screen.getAllDisplays();
      const index = displays.findIndex(item => item.id === display().id);
      displayId = displays[(index + 1) % displays.length]?.id ?? null;
      if (mode) position(mode);
      update();
    }
  };
  const onDisplayChange = () => {
    if (window && ready && mode) {
      position(mode);
      update();
    }
  };
  ipcMain.on("island:action", handleAction);
  screen.on("display-added", onDisplayChange);
  screen.on("display-removed", onDisplayChange);
  screen.on("display-metrics-changed", onDisplayChange);
  return {
    toggle() { enabled = !enabled; update(); },
    get enabled() { return enabled; },
    publish(reading: IslandStatus) { current = reading; update(); },
    dispose() {
      enabled = false;
      destroyWindow();
      ipcMain.removeListener("island:action", handleAction);
      screen.removeListener("display-added", onDisplayChange);
      screen.removeListener("display-removed", onDisplayChange);
      screen.removeListener("display-metrics-changed", onDisplayChange);
    },
  };
}
