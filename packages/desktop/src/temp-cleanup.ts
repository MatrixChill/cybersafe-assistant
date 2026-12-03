import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { TempCleanupPlan, TempCleanupResult, OptimizationActionRecord, TempCleanupRecord } from "@cybersafe/shared-types";

/**
 * Old files in the signed-in user's temporary folder are sent to the Recycle
 * Bin (or the desktop trash), never deleted outright, so every change can be
 * reverted by the user. Paths never come from the renderer: main keeps the
 * plan and the renderer only answers with its id.
 */

export const TEMP_MIN_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_FILES = 2000;
const MAX_ENTRIES_VISITED = 50_000;
const HISTORY_LIMIT = 50;

export interface TempFile { path: string; size: number; mtimeMs: number }
export interface InternalPlan extends TempCleanupPlan { files: TempFile[] }

type Stat = Pick<fs.Stats, "isFile" | "isDirectory" | "isSymbolicLink" | "size" | "mtimeMs"> & { uid?: number };
type Lstat = (p: string) => Stat | Promise<Stat>;
type Readdir = (p: string) => string[] | Promise<string[]>;

export interface PlanDeps {
  lstat?: Lstat; readdir?: Readdir; now?: number; minAgeMs?: number; maxFiles?: number;
  /** On Linux/macOS the temp folder (/tmp) is shared: only files owned by this uid are eligible. */
  ownerUid?: number | null;
}

const currentUid = (): number | null => (typeof process.getuid === "function" ? process.getuid() : null);

function inside(root: string, candidate: string): boolean {
  const rel = path.relative(root, candidate);
  return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
}

/** Async on purpose: this runs in Electron's main process and a large temp folder must not freeze the window. */
export async function planTempCleanup(root: string, deps: PlanDeps = {}): Promise<InternalPlan> {
  const lstat: Lstat = deps.lstat ?? ((p) => fs.promises.lstat(p));
  const readdir: Readdir = deps.readdir ?? ((p) => fs.promises.readdir(p));
  const now = deps.now ?? Date.now();
  const cutoff = now - (deps.minAgeMs ?? TEMP_MIN_AGE_MS);
  const maxFiles = deps.maxFiles ?? MAX_FILES;
  // Injected stats (tests) carry no uid unless they say so.
  const ownerUid = deps.ownerUid !== undefined ? deps.ownerUid : deps.lstat ? null : currentUid();
  const base = path.resolve(root);
  const files: TempFile[] = [];
  let visited = 0;
  let unreadable = 0;
  let recentFiles = 0;
  let truncated = false;
  const stack = [base];
  while (stack.length > 0) {
    const dir = stack.pop()!;
    let names: string[];
    try { names = await readdir(dir); } catch { unreadable += 1; continue; }
    for (const name of names) {
      if (++visited > MAX_ENTRIES_VISITED) { truncated = true; break; }
      const full = path.join(dir, name);
      let st;
      try { st = await lstat(full); } catch { unreadable += 1; continue; }
      // Links and junctions can point outside the temp folder: never follow them.
      if (st.isSymbolicLink()) continue;
      if (st.isDirectory()) { stack.push(full); continue; }
      if (ownerUid !== null && st.uid !== ownerUid) continue; // never another user's or the system's files
      if (!st.isFile()) continue;
      if (st.mtimeMs > cutoff) { recentFiles += 1; continue; }
      if (files.length >= maxFiles) { truncated = true; continue; }
      files.push({ path: full, size: st.size, mtimeMs: st.mtimeMs });
    }
    if (truncated && visited > MAX_ENTRIES_VISITED) break;
  }
  return {
    id: randomUUID(),
    root: base,
    createdAt: new Date(now).toISOString(),
    minAgeDays: Math.round((deps.minAgeMs ?? TEMP_MIN_AGE_MS) / 86_400_000),
    eligibleFiles: files.length,
    eligibleBytes: files.reduce((sum, f) => sum + f.size, 0),
    recentFilesKept: recentFiles,
    unreadableEntries: unreadable,
    truncated,
    files,
  };
}

export function publicPlan(plan: InternalPlan): TempCleanupPlan {
  const { files: _files, ...rest } = plan;
  return rest;
}

export async function executeTempCleanup(
  plan: InternalPlan,
  trash: (p: string) => Promise<void>,
  deps: { lstat?: Lstat; now?: number; ownerUid?: number | null } = {},
): Promise<TempCleanupResult> {
  const lstat: Lstat = deps.lstat ?? ((p) => fs.promises.lstat(p));
  const ownerUid = deps.ownerUid !== undefined ? deps.ownerUid : deps.lstat ? null : currentUid();
  let movedFiles = 0, movedBytes = 0, changedSkipped = 0, failed = 0;
  for (const file of plan.files) {
    // Re-check right before acting: the file must still be the same old regular file inside the root.
    if (!inside(plan.root, path.resolve(file.path))) { changedSkipped += 1; continue; }
    let st;
    try { st = await lstat(file.path); } catch { changedSkipped += 1; continue; }
    if (st.isSymbolicLink() || !st.isFile() || st.mtimeMs !== file.mtimeMs || st.size !== file.size || (ownerUid !== null && st.uid !== ownerUid)) {
      changedSkipped += 1;
      continue;
    }
    try {
      await trash(file.path);
      movedFiles += 1;
      movedBytes += file.size;
    } catch {
      failed += 1; // usually in use by another program
    }
  }
  return {
    planId: plan.id,
    finishedAt: new Date(deps.now ?? Date.now()).toISOString(),
    movedFiles,
    movedBytes,
    changedSkipped,
    failed,
  };
}

export function actionRecord(plan: InternalPlan, result: TempCleanupResult): TempCleanupRecord {
  return {
    id: plan.id,
    action: "temp-cleanup",
    at: result.finishedAt,
    problem: `${plan.eligibleFiles} ficheiros temporários com mais de ${plan.minAgeDays} dias (${plan.eligibleBytes} bytes)`,
    change: `${result.movedFiles} ficheiros movidos para a Reciclagem`,
    justification: "Ficheiros temporários antigos da conta atual que nenhum programa alterou na última semana.",
    before: { files: plan.eligibleFiles, bytes: plan.eligibleBytes },
    after: { files: result.movedFiles, bytes: result.movedBytes, skipped: result.changedSkipped, failed: result.failed },
    reversible: "recycle-bin",
  };
}

function isRecord(v: unknown): v is OptimizationActionRecord {
  if (typeof v !== "object" || v === null) return false;
  const r = v as Record<string, unknown>;
  if (typeof r.id !== "string" || typeof r.at !== "string") return false;
  if (r.action === "temp-cleanup") {
    return typeof r.problem === "string" && typeof r.change === "string" &&
      typeof r.before === "object" && r.before !== null && typeof r.after === "object" && r.after !== null;
  }
  if (r.action === "startup-disable" || r.action === "startup-enable") {
    const t = r.target as Record<string, unknown> | undefined;
    return !!t && typeof t.id === "string" && typeof t.name === "string" &&
      typeof (r.before as { enabled?: unknown } | undefined)?.enabled === "boolean" &&
      typeof (r.after as { enabled?: unknown } | undefined)?.enabled === "boolean";
  }
  if (r.action === "power-plan") {
    return typeof (r.after as { guid?: unknown } | undefined)?.guid === "string" && typeof r.before === "object" && r.before !== null;
  }
  return false;
}

export function readActionHistory(file: string): OptimizationActionRecord[] {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    return Array.isArray(parsed) ? parsed.filter(isRecord).slice(-HISTORY_LIMIT) : [];
  } catch {
    return [];
  }
}

export function appendActionHistory(file: string, record: OptimizationActionRecord): OptimizationActionRecord[] {
  const next = [...readActionHistory(file), record].slice(-HISTORY_LIMIT);
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(next, null, 2), "utf8");
  fs.renameSync(tmp, file);
  return next;
}
