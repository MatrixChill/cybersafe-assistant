import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, utimes, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { ClamavBridge, classifyClamavHealth, probeDatabaseDir, selectDatabaseCandidate } from "../dist/clamav.js";

async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), "cs-db-owner-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const system = path.join(root, "os");
  const definitions = path.join(root, "definitions");
  const privateDir = path.join(definitions, "clamav");
  await Promise.all([mkdir(system), mkdir(privateDir, { recursive: true })]);
  const day = 86_400_000;
  const dayAgo = (ago) => Math.floor((Date.now() - ago * day) / 1000);
  const writeDaily = (dir, version, days) => writeFile(path.join(dir, "daily.cvd"),
    `ClamAV-VDB:date:${version}:4:90:md5:sig:builder:${dayAgo(days)}`.padEnd(512, " "));
  return { system, definitions, privateDir, writeDaily };
}

test("a seleção obedece ao responsável mesmo quando a outra base é mais recente", async t => {
  const { system, definitions, privateDir, writeDaily } = await fixture(t);
  let mode = "system";
  const bridge = new ClamavBridge({ definitionsDir: definitions, databaseManagement: async () => ({ mode, systemDirectory: system }) });
  t.after(() => bridge.dispose());
  bridge.clamconfDatabaseDirs = async () => [system];
  await writeDaily(privateDir, 28185, 17);
  await writeDaily(system, 28199, 1);
  const winner = async () => selectDatabaseCandidate(await bridge.collectDatabaseCandidates()).dir;
  assert.equal(await winner(), system);
  await writeDaily(privateDir, 28200, 1);
  await writeDaily(system, 28185, 17);
  assert.equal(await winner(), system);
  mode = "application";
  assert.equal(await winner(), privateDir);
});

test("base de sistema ausente não ativa silenciosamente a base privada", async t => {
  const { system, definitions, privateDir, writeDaily } = await fixture(t);
  const bridge = new ClamavBridge({ definitionsDir: definitions, databaseManagement: async () => ({ mode: "system", systemDirectory: system }) });
  t.after(() => bridge.dispose());
  bridge.clamconfDatabaseDirs = async () => [privateDir];
  await writeDaily(privateDir, 28200, 1);
  const candidates = await bridge.collectDatabaseCandidates();
  assert.equal(selectDatabaseCandidate(candidates).state, "empty");
  assert.equal(classifyClamavHealth({ versionOutput: "ClamAV 1.5.4", candidates }).health.reason, "no-definitions");
});

test("copiar uma base antiga não renova a publicação e um cabeçalho inválido fica desconhecido", async t => {
  const { system, writeDaily } = await fixture(t);
  await writeDaily(system, 28185, 17);
  await utimes(path.join(system, "daily.cvd"), new Date(), new Date());
  let candidate = await probeDatabaseDir(system, "platform-default", true);
  assert.equal(candidate.dailyDatabaseVersion, "28185");
  assert.equal(classifyClamavHealth({ versionOutput: "ClamAV 1.5.4", candidates: [candidate] }).health.reason, "definitions-stale");
  await writeFile(path.join(system, "daily.cvd"), "inválido");
  candidate = await probeDatabaseDir(system, "platform-default", true);
  assert.equal(candidate.dailyPublishedAtMs, null);
});
