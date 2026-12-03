import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { archiveStaleFailureMarkers } from "../package-windows.mjs";

test("arquiva marcadores de falha antigos sem os apagar", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cs-markers-"));
  fs.writeFileSync(path.join(dir, "LAUNCHER-VERIFICATION-FAILED.json"), "{\"old\":1}");
  fs.writeFileSync(path.join(dir, "setup.exe"), "x");
  const moved = archiveStaleFailureMarkers(dir, new Date("2026-12-03T20:25:24Z"));
  assert.equal(moved.length, 1);
  assert.equal(fs.existsSync(path.join(dir, "LAUNCHER-VERIFICATION-FAILED.json")), false);
  assert.equal(fs.readFileSync(moved[0], "utf8"), "{\"old\":1}");
  assert.ok(moved[0].includes(path.join(dir, "stale-markers")));
  assert.equal(fs.existsSync(path.join(dir, "setup.exe")), true);
});

test("sem marcadores não faz nada", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cs-markers-"));
  assert.deepEqual(archiveStaleFailureMarkers(dir), []);
  assert.equal(fs.existsSync(path.join(dir, "stale-markers")), false);
});
