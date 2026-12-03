import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { planTempCleanup, executeTempCleanup, publicPlan, actionRecord, appendActionHistory, readActionHistory } from "../src/temp-cleanup.ts";

const DAY = 86_400_000;

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cs-temp-cleanup-"));
  const now = Date.now();
  const write = (rel, ageDays, body = "x".repeat(10)) => {
    const full = path.join(root, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, body);
    const t = new Date(now - ageDays * DAY);
    fs.utimesSync(full, t, t);
    return full;
  };
  return { root, now, write };
}

test("only files older than the age limit are planned; recent ones are kept and counted", async () => {
  const { root, now, write } = fixture();
  const old = write("old.tmp", 30);
  write("nested/older.log", 10, "y".repeat(5));
  write("fresh.tmp", 1);
  const plan = await planTempCleanup(root, { now });
  assert.deepEqual(plan.files.map((f) => path.basename(f.path)).sort(), ["old.tmp", "older.log"]);
  assert.equal(plan.eligibleBytes, 15);
  assert.equal(plan.recentFilesKept, 1);
  assert.equal(publicPlan(plan).files, undefined, "paths never leave main");
  assert.ok(fs.existsSync(old));
});

test("symbolic links are never followed or planned", async (t) => {
  const { root, now, write } = fixture();
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "cs-outside-"));
  fs.writeFileSync(path.join(outside, "precious.txt"), "keep");
  try { fs.symlinkSync(outside, path.join(root, "link"), "junction"); } catch { t.skip("links not permitted here"); return; }
  write("old.tmp", 30);
  const plan = await planTempCleanup(root, { now });
  assert.deepEqual(plan.files.map((f) => path.basename(f.path)), ["old.tmp"]);
});

test("execution re-checks each file, skips changed ones and counts refusals", async () => {
  const { root, now, write } = fixture();
  const a = write("a.tmp", 30);
  const b = write("b.tmp", 30);
  const c = write("c.tmp", 30);
  const plan = await planTempCleanup(root, { now });
  fs.writeFileSync(b, "changed after the plan"); // modified → must be skipped
  const trashed = [];
  const result = await executeTempCleanup(plan, async (p) => {
    if (p === c) throw new Error("in use");
    trashed.push(p);
  });
  assert.deepEqual(trashed, [a]);
  assert.equal(result.movedFiles, 1);
  assert.equal(result.movedBytes, 10);
  assert.equal(result.changedSkipped, 1);
  assert.equal(result.failed, 1);
});

test("a tampered plan path outside the root is refused", async () => {
  const { root, now, write } = fixture();
  write("a.tmp", 30);
  const plan = await planTempCleanup(root, { now });
  plan.files[0].path = path.join(root, "..", "elsewhere.tmp");
  const trashed = [];
  const result = await executeTempCleanup(plan, async (p) => { trashed.push(p); });
  assert.equal(trashed.length, 0);
  assert.equal(result.changedSkipped, 1);
});

test("history is persisted, bounded and ignores corrupt entries", async () => {
  const { root, now, write } = fixture();
  write("a.tmp", 30);
  const plan = await planTempCleanup(root, { now });
  const result = await executeTempCleanup(plan, async () => {});
  const file = path.join(root, "history.json");
  fs.writeFileSync(file, JSON.stringify([{ bogus: true }]));
  const record = actionRecord(plan, result);
  for (let i = 0; i < 55; i += 1) appendActionHistory(file, { ...record, id: String(i) });
  const history = readActionHistory(file);
  assert.equal(history.length, 50);
  assert.equal(history.at(-1).id, "54");
  assert.equal(history[0].reversible, "recycle-bin");
});
