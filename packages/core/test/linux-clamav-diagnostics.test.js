import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { classifyClamavHealth, parseClamavOutput, probeDatabaseDir } from "../dist/clamav.js";

const now = Date.UTC(2026, 11, 3);
const day = 86_400_000;

function classify(dailyPublishedAtMs, signatureFiles = ["main.cvd", "daily.cvd"]) {
  return classifyClamavHealth({
    versionOutput: "ClamAV 1.5.4", dbDir: null, dbFiles: null, now,
    maxSignatureAgeMs: 7 * day,
    candidates: [{
      dir: "/fixture", source: "platform-default", state: "ready", signatureFiles,
      newestMtimeMs: now, dailyPublishedAtMs,
    }],
  });
}

test("daily publication age, even after copying old definitions, controls Linux freshness", () => {
  const stale = classify(now - 16 * day);
  assert.equal(stale.health.status, "degraded");
  assert.equal(stale.health.reason, "definitions-stale");
  assert.equal(stale.available, true);
  assert.equal(classify(now - day).health.status, "active");
});

test("unknown daily provenance and missing daily archives have distinct reasons", () => {
  assert.equal(classify(null).health.reason, "definitions-age-unknown");
  assert.equal(classify(null, ["main.cvd", "daily.ndb"]).health.reason, "definitions-incomplete");
});

test("batch timeout publishes a structured reason", () => {
  const result = parseClamavOutput({ files: ["/fixture/benign.txt"], stdout: "", stderr: "", code: null, timedOut: true });
  assert.equal(result.status.reason, "timeout");
});

test("Linux probes the daily header and reports unknown when the header is truncated", {
  skip: process.platform !== "linux",
}, async () => {
  const dir = await mkdtemp(join(tmpdir(), "cs-clam-header-"));
  try {
    const daily = join(dir, "daily.cld");
    const header = "ClamAV-VDB:16 Nov 2026 06-24 +0000:28185:355871:90:X:X:fixture:1794810269";
    await writeFile(daily, header.padEnd(512));
    const result = await probeDatabaseDir(dir, "platform-default");
    assert.equal(result.dailyPublishedAtMs, 1794810269000);
    assert.equal(result.dailyDatabaseVersion, "28185");
    await writeFile(daily, header);
    assert.equal((await probeDatabaseDir(dir, "platform-default")).dailyPublishedAtMs, null);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
