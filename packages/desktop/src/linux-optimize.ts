import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import type { PowerPlan, PowerPlanState, StartupApp } from "@cybersafe/shared-types";
import { isProtected } from "./startup-apps.js";

/**
 * Linux / NigorOS optimization adapter. Same contracts as Windows, standard
 * freedesktop mechanisms only:
 *  - autostart: XDG `.desktop` entries. Turning one off writes `Hidden=true` in
 *    the user's own copy (~/.config/autostart); system files are never edited.
 *    Turning it back on removes that key (or the copy we created). Reversible.
 *  - power: power-profiles-daemon through `powerprofilesctl` (no root needed).
 *    If it is not installed, power is reported as unavailable, never emulated.
 */

// ---------- XDG autostart ----------

export interface XdgDirs { user: string; system: string[] }

export function xdgDirs(env: NodeJS.ProcessEnv = process.env, home = os.homedir()): XdgDirs {
  const config = env.XDG_CONFIG_HOME && path.isAbsolute(env.XDG_CONFIG_HOME) ? env.XDG_CONFIG_HOME : path.join(home, ".config");
  const sys = (env.XDG_CONFIG_DIRS ?? "/etc/xdg").split(":").filter((d) => path.isAbsolute(d));
  return { user: path.join(config, "autostart"), system: (sys.length ? sys : ["/etc/xdg"]).map((d) => path.join(d, "autostart")) };
}

export function parseDesktopEntry(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  let inMain = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("[")) { inMain = line === "[Desktop Entry]"; continue; }
    if (!inMain || line.startsWith("#")) continue;
    const i = line.indexOf("=");
    if (i > 0) { const k = line.slice(0, i).trim(); if (!(k in out)) out[k] = line.slice(i + 1).trim(); }
  }
  return out;
}

const truthy = (v: string | undefined) => v?.toLowerCase() === "true";
const SAFE_FILE = /^[\w.@+-]+\.desktop$/;

export interface FsLike {
  readdir: (p: string) => string[];
  readFile: (p: string) => string;
  writeFile: (p: string, data: string) => void;
  unlink: (p: string) => void;
  exists: (p: string) => boolean;
  mkdirp: (p: string) => void;
  isSymlink: (p: string) => boolean;
}

export const realFs: FsLike = {
  readdir: (p) => { try { return fs.readdirSync(p); } catch { return []; } },
  readFile: (p) => fs.readFileSync(p, "utf8"),
  writeFile: (p, d) => { const tmp = `${p}.${process.pid}.tmp`; fs.writeFileSync(tmp, d, "utf8"); fs.renameSync(tmp, p); },
  unlink: (p) => fs.unlinkSync(p),
  exists: (p) => fs.existsSync(p),
  mkdirp: (p) => fs.mkdirSync(p, { recursive: true }),
  isSymlink: (p) => { try { return fs.lstatSync(p).isSymbolicLink(); } catch { return false; } },
};

/** The user's copy overrides a system entry of the same file name (XDG spec). */
export function listXdgAutostart(dirs: XdgDirs = xdgDirs(), f: FsLike = realFs, desktop = process.env.XDG_CURRENT_DESKTOP ?? ""): StartupApp[] {
  const byFile = new Map<string, { source: "xdg-user" | "xdg-system"; entry: Record<string, string> }>();
  for (const dir of [...dirs.system].reverse()) {
    for (const file of f.readdir(dir)) {
      if (!SAFE_FILE.test(file) || f.isSymlink(path.join(dir, file))) continue;
      try { byFile.set(file, { source: "xdg-system", entry: parseDesktopEntry(f.readFile(path.join(dir, file))) }); } catch { /* unreadable */ }
    }
  }
  for (const file of f.readdir(dirs.user)) {
    if (!SAFE_FILE.test(file) || f.isSymlink(path.join(dirs.user, file))) continue;
    try {
      const entry = parseDesktopEntry(f.readFile(path.join(dirs.user, file)));
      const sys = byFile.get(file);
      byFile.set(file, { source: sys ? "xdg-system" : "xdg-user", entry: { ...(sys?.entry ?? {}), ...entry } });
    } catch { /* unreadable */ }
  }
  const desktops = desktop.split(":").filter(Boolean).map((d) => d.toLowerCase());
  const out: StartupApp[] = [];
  for (const [file, { source, entry }] of byFile) {
    const only = entry.OnlyShowIn?.split(";").filter(Boolean).map((d) => d.toLowerCase());
    const not = entry.NotShowIn?.split(";").filter(Boolean).map((d) => d.toLowerCase());
    if (desktops.length && only?.length && !only.some((d) => desktops.includes(d))) continue;
    if (desktops.length && not?.some((d) => desktops.includes(d))) continue;
    const name = entry.Name || file.replace(/\.desktop$/, "");
    const command = entry.Exec ?? "";
    const guarded = isProtected(name, command) || /clam|freshclam|polkit|gnome-keyring|xdg-user-dirs|at-spi/i.test(file + command);
    const enabled = !truthy(entry.Hidden) && entry["X-GNOME-Autostart-enabled"]?.toLowerCase() !== "false";
    out.push({ id: `${source}:${file}`, name, command, source, enabled, canToggle: !guarded, reason: guarded ? "protected" : undefined });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

function setKey(text: string, key: string, value: string | null): string {
  const lines = text.split(/\r?\n/);
  let start = lines.findIndex((l) => l.trim() === "[Desktop Entry]");
  if (start < 0) { lines.unshift("[Desktop Entry]"); start = 0; }
  let end = lines.findIndex((l, i) => i > start && l.trim().startsWith("["));
  if (end < 0) end = lines.length;
  const idx = lines.findIndex((l, i) => i > start && i < end && l.trim().startsWith(`${key}=`));
  if (value === null) { if (idx >= 0) lines.splice(idx, 1); }
  else if (idx >= 0) lines[idx] = `${key}=${value}`;
  else lines.splice(start + 1, 0, `${key}=${value}`);
  return lines.join("\n");
}

const MARK = "X-CyberSafe-Override=true";

export function setXdgAutostart(id: unknown, enable: boolean, dirs: XdgDirs = xdgDirs(), f: FsLike = realFs, desktop?: string): { before: StartupApp; after: StartupApp } {
  if (typeof id !== "string") throw new Error("Programa de arranque inválido.");
  const before = listXdgAutostart(dirs, f, desktop).find((a) => a.id === id);
  if (!before) throw new Error("Este programa já não está na lista de arranque.");
  if (!before.canToggle) throw new Error("Este programa não pode ser alterado pelo CyberSafe.");
  if (before.enabled === enable) return { before, after: before };
  const file = id.slice(id.indexOf(":") + 1);
  if (!SAFE_FILE.test(file)) throw new Error("Programa de arranque inválido.");
  const userFile = path.join(dirs.user, file);
  if (f.isSymlink(userFile)) throw new Error("Este programa não pode ser alterado pelo CyberSafe.");
  if (!enable) {
    f.mkdirp(dirs.user);
    const base = f.exists(userFile) ? f.readFile(userFile) : `[Desktop Entry]\n${MARK}\nType=Application\nName=${before.name}\n`;
    f.writeFile(userFile, setKey(base, "Hidden", "true"));
  } else {
    const text = f.readFile(userFile);
    if (before.source === "xdg-system" && text.includes(MARK)) f.unlink(userFile); // the copy was ours
    else f.writeFile(userFile, setKey(setKey(text, "Hidden", null), "X-GNOME-Autostart-enabled", null));
  }
  const after = listXdgAutostart(dirs, f, desktop).find((a) => a.id === id);
  if (!after || after.enabled !== enable) throw new Error("A alteração não ficou confirmada.");
  return { before, after };
}

// ---------- power-profiles-daemon ----------

export type CtlRunner = (args: string[]) => Promise<string>;
export const runPowerprofilesctl: CtlRunner = (args) => new Promise((resolve, reject) => {
  execFile("powerprofilesctl", args, { timeout: 10_000, encoding: "utf8" }, (err, out) => (err ? reject(err) : resolve(String(out))));
});

const PROFILES: Record<string, { name: string; kind: PowerPlan["kind"] }> = {
  "power-saver": { name: "Poupança de energia", kind: "power-saver" },
  balanced: { name: "Equilibrado", kind: "balanced" },
  performance: { name: "Desempenho", kind: "high-performance" },
};

export function parseProfileList(text: string): { plans: PowerPlan[]; active: string | null } {
  const plans: PowerPlan[] = [];
  let active: string | null = null;
  for (const line of text.split(/\r?\n/)) {
    const m = /^(\*?)\s*([a-z-]+):\s*$/.exec(line.trimEnd());
    if (!m || !PROFILES[m[2]]) continue;
    plans.push({ guid: m[2], ...PROFILES[m[2]] });
    if (m[1] === "*") active = m[2];
  }
  return { plans, active };
}

export async function readLinuxPower(onBattery: boolean | null, run: CtlRunner = runPowerprofilesctl): Promise<PowerPlanState | null> {
  let text: string;
  try { text = await run(["list"]); } catch { return null; } // daemon not installed / not running
  const { plans, active } = parseProfileList(text);
  if (!plans.length) return null;
  const balanced = plans.find((p) => p.kind === "balanced");
  const recommendation = onBattery === true && active === "performance" && balanced ? { guid: balanced.guid, reason: "on-battery-high-performance" as const } : null;
  return { plans, activeGuid: active, onBattery, recommendation };
}

export async function setLinuxPower(profile: unknown, run: CtlRunner = runPowerprofilesctl): Promise<{ previousGuid: string | null; activeGuid: string }> {
  if (typeof profile !== "string" || !PROFILES[profile]) throw new Error("Perfil de energia inválido.");
  const { plans, active } = parseProfileList(await run(["list"]));
  if (!plans.some((p) => p.guid === profile)) throw new Error("Esse perfil não existe neste computador.");
  if (active === profile) return { previousGuid: active, activeGuid: profile };
  await run(["set", profile]);
  const now = (await run(["get"])).trim();
  if (now !== profile) throw new Error("O sistema não confirmou a mudança de perfil.");
  return { previousGuid: active, activeGuid: profile };
}
