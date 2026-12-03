import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ReputationClient, createReputationStore, registerReputationIpc } from "../src/reputation.ts";
import { trustedIpcHandler } from "../src/ipc-guard.ts";

const hash = "a".repeat(64);
const key = "test-key-not-for-network";
const config = { enabled: true, key, perMinute: 4 };
const report = () => Response.json({
  data: { id: hash, type: "file", attributes: {
    last_analysis_date: 1_767_225_600,
    last_analysis_stats: { malicious: 1, suspicious: 2, undetected: 6, "type-unsupported": 10 },
  } },
});

test("só envia um SHA-256 consentido, deduplica pedidos e guarda apenas o resumo", async () => {
  let calls = 0;
  const client = new ReputationClient(async (url, options) => {
    calls++;
    assert.equal(url, "https://www.virustotal.com/api/v3/files/" + hash);
    assert.equal(options.headers["x-apikey"], key);
    assert.equal(options.redirect, "error");
    assert.equal(options.body, undefined);
    return report();
  });
  assert.equal((await client.lookup(hash, true)).state, "disabled");
  client.configure(config);
  assert.equal((await client.lookup(hash, false)).state, "invalid-request");
  assert.equal((await client.lookup("http://invalid", true)).state, "invalid-request");
  const [a, b] = await Promise.all([client.lookup(hash, true), client.lookup(hash.toUpperCase(), true)]);
  assert.deepEqual(a, b);
  assert.equal(a.state, "known");
  assert.equal(a.indicators, 3);
  assert.equal(a.evaluated, 9);
  assert.equal(a.engines, undefined);
  assert.equal((await client.lookup(hash, true)).cached, true);
  assert.equal(calls, 1);
});

test("distingue ausência de informação, autenticação, quota e falhas", async () => {
  for (const [status, state] of [[404, "unknown"], [401, "unauthorized"], [403, "unauthorized"], [429, "rate-limited"], [503, "unavailable"]]) {
    const client = new ReputationClient(async () => new Response(null, { status }));
    client.configure(config);
    assert.equal((await client.lookup(hash, true)).state, state);
  }
  const offline = new ReputationClient(async () => { throw new Error("offline"); });
  offline.configure(config);
  assert.equal((await offline.lookup(hash, true)).state, "unavailable");
  const unexpected = new ReputationClient(async () => Response.json({ data: { id: "autre" } }));
  unexpected.configure(config);
  assert.equal((await unexpected.lookup(hash, true)).state, "invalid-response");
});

test("o orçamento local recusa novos pedidos e revogar cancela o pedido em curso", async () => {
  let signal;
  let finish;
  const client = new ReputationClient((_url, options) => {
    signal = options.signal;
    return new Promise(resolve => { finish = resolve; });
  });
  client.configure({ ...config, perMinute: 1 });
  const pending = client.lookup(hash, true);
  assert.equal((await client.lookup("b".repeat(64), true)).state, "rate-limited");
  client.configure(null);
  assert.equal(signal.aborted, true);
  finish(report());
  assert.equal((await pending).state, "disabled");
});

test("o timeout cancela o transporte e tem estado próprio", async () => {
  const client = new ReputationClient((_url, options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener("abort", () => reject(options.signal.reason), { once: true });
  }), 5);
  client.configure(config);
  const watchdog = setTimeout(() => {}, 50);
  try { assert.equal((await client.lookup(hash, true)).state, "timeout"); }
  finally { clearTimeout(watchdog); }
});

test("o registo IPC pede consentimento e o estado nunca devolve a chave", async () => {
  const handlers = new Map();
  let saved = null;
  const frame = { url: "file:///cybersafe/index.html" };
  const contents = { isDestroyed: () => false, mainFrame: frame };
  registerReputationIpc((channel, handler) => {
    handlers.set(channel, trustedIpcHandler(() => contents, () => frame.url, handler));
  }, {
    secure: () => true,
    read: () => saved,
    write: config => { saved = config; },
    clear: () => { saved = null; },
  }, async () => {});
  const event = { sender: contents, senderFrame: frame };
  assert.throws(() => handlers.get("reputation:save")({ ...event, senderFrame: { url: frame.url } }, key, 4, true));
  assert.equal(await handlers.get("reputation:save")(event, key, 4, false), false);
  assert.equal(await handlers.get("reputation:save")(event, key, 5, true), false);
  assert.equal(await handlers.get("reputation:save")(event, key, 4, true), true);
  assert.equal(JSON.stringify(await handlers.get("reputation:status")(event)).includes(key), false);
  assert.equal(await handlers.get("reputation:enable")(event, false, false), true);
  assert.equal((await handlers.get("reputation:lookup")(event, hash, true)).state, "disabled");
  assert.equal(await handlers.get("reputation:clear")(event), true);
  assert.equal((await handlers.get("reputation:status")(event)).configured, false);
});

test("a chave só fica no disco sob cifra e a carteira fraca é recusada", async () => {
  const root = await mkdtemp(join(tmpdir(), "cs-reputation-"));
  const encryption = {
    isEncryptionAvailable: () => true,
    getSelectedStorageBackend: () => "gnome_libsecret",
    encryptString: value => Buffer.from(value.split("").reverse().join("")),
    decryptString: value => value.toString().split("").reverse().join(""),
  };
  try {
    const store = createReputationStore(root, encryption, "linux");
    assert.equal(store.read(), null);
    store.write(config);
    assert.deepEqual(store.read(), config);
    assert.equal((await readFile(join(root, "secrets", "virustotal.json"), "utf8")).includes(key), false);
    encryption.getSelectedStorageBackend = () => "basic_text";
    assert.equal(store.read(), null);
    assert.throws(() => store.write(config));
    store.clear();
    encryption.getSelectedStorageBackend = () => "gnome_libsecret";
    assert.equal(store.read(), null);
  } finally { await rm(root, { recursive: true, force: true }); }
});
