import { BrowserWindow, ipcMain, screen } from "electron";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { languageText, type AppLanguage } from "@cybersafe/shared-types";
import { protectionLine, scanLine, trayProtectionLevel, type TrayProtectionInfo } from "./tray-menu.js";

type IslandMode = "compact" | "activity" | "expanded" | "alert";
export type IslandStatus = {
  info: TrayProtectionInfo;
  language: AppLanguage;
  suspended: boolean;
};

const sizes: Record<IslandMode, readonly [number, number]> = {
  compact: [312, 64], activity: [364, 98], expanded: [384, 142], alert: [364, 94],
};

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
  const alert = info.serviceRunning && (info.status === "critical"
    || (info.scan?.status === "completed" && (info.scan.threatsFound ?? 0) > 0));
  const activity = info.serviceRunning && info.scan?.status === "running";
  const mode: IslandMode = expanded ? "expanded" : alert ? "alert" : activity ? "activity" : "compact";
  const reported = info.scan?.status === "running" ? info.scan.progress : null;
  const progress = activity && typeof reported === "number" && Number.isFinite(reported)
    && reported > 0 && reported < 100 ? Math.max(1, Math.min(99, Math.round(reported))) : null;
  return {
    mode, alert, expanded, language, progress,
    protection: islandProtection(info, language),
    scan: info.serviceRunning && (activity || alert || expanded) ? scanLine(info.scan, language) : null,
    alertText: alert ? languageText(language, "Atenção necessária", "Attention needed") : null,
  };
}

export function islandBounds(workArea: Electron.Rectangle, mode: IslandMode) {
  const [desiredWidth, desiredHeight] = sizes[mode];
  const width = Math.min(desiredWidth, workArea.width);
  const height = Math.min(desiredHeight, workArea.height);
  return {
    x: workArea.x + Math.floor((workArea.width - width) / 2),
    y: workArea.y + Math.min(12, workArea.height - height),
    width, height,
  };
}

export function createIslandWindow(root: string, openApp: () => void, updateMenu: () => void) {
  let window: BrowserWindow | null = null;
  let current: IslandStatus | null = null;
  let enabled = false;
  let expanded = false;
  let ready = false;
  let lastFrame: string | null = null;
  const document = join(root, "assets", "island", "index.html");
  const documentUrl = pathToFileURL(document).href;

  function destroyWindow() {
    const old = window;
    window = null;
    ready = false;
    lastFrame = null;
    old?.destroy();
  }

  function position(mode: IslandMode) {
    if (!window) return;
    const display = window.isVisible()
      ? screen.getDisplayMatching(window.getBounds())
      : screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    window.setBounds(islandBounds(display.workArea, mode));
  }

  function update() {
    if (!enabled || !current || current.suspended) {
      expanded = false;
      destroyWindow();
      return;
    }
    const view = islandPresentation(current, expanded);
    if (window === null) {
      const created = new BrowserWindow({
        ...islandBounds(screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea, view.mode),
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
        ready = false;
        lastFrame = null;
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
    const frame = JSON.stringify(view);
    if (frame === lastFrame) return;
    lastFrame = frame;
    position(view.mode);
    window.webContents.send("island:reading", view);
  }

  const handleAction = (event: Electron.IpcMainEvent, action: unknown) => {
    if (!window || event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame
      || event.senderFrame?.url !== documentUrl) return;
    if (action === "expand") {
      expanded = !expanded;
      update();
    } else if (action === "hide") {
      enabled = false;
      update();
      updateMenu();
    } else if (action === "open") {
      openApp();
    }
  };
  const onDisplayChange = () => {
    if (window && ready && current) position(islandPresentation(current, expanded).mode);
  };
  ipcMain.on("island:action", handleAction);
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
      screen.removeListener("display-removed", onDisplayChange);
      screen.removeListener("display-metrics-changed", onDisplayChange);
    },
  };
}
