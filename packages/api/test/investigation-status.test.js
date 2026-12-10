import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import jwt from "jsonwebtoken";

// DB isolada em %TEMP%, segredo próprio, sem bind à 4000 e sem fornecedor de IA.
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cybersafe-investigation-"));
process.env.CYBERSAFE_DEV_ISOLATION = "1";
process.env.CYBERSAFE_DEV_ROOT = tmpDir;
process.env.CYBERSAFE_DB_PATH = path.join(tmpDir, "cybersafe.db");
process.env.CYBERSAFE_API_PORT = "4158";
process.env.CYBERSAFE_API_NO_LISTEN = "1";
process.env.NODE_ENV = "test";
process.env.CYBERSAFE_AI_API_KEY = "";
process.env.GROQ_API_KEY = "";
process.env.OPENAI_API_KEY = "";
process.env.JWT_SECRET = `test-secret-investigation-${Math.random().toString(36).slice(2)}${Date.now()}`;

const { closeDb, getDb } = await import("../dist/db.js");
const { app } = await import("../dist/index.js");
const store = await import("../dist/investigation-store.js");

let server, baseUrl;
const tokens = {};
const SHA = "b".repeat(64);
const ROUTE = "/api/investigation/status";

async function registe(email, name) {
  const res = await fetch(`${baseUrl}/auth/register`, {
    method: "POST", headers: { "Content-Type": "application/json", Connection: "close" },
    body: JSON.stringify({ name, email, password: "password123", type: "personal", plan: "free" }),
  });
  assert.equal(res.status, 201);
  const json = await res.json();
  return { token: json.token, userId: json.user.id };
}
const call = (method, route, body, who, headers = {}) => fetch(`${baseUrl}${route}`, {
  method, headers: { "Content-Type": "application/json", Connection: "close", ...(who ? { Authorization: `Bearer ${tokens[who].token}` } : {}), ...headers },
  body: body === undefined ? undefined : JSON.stringify(body),
});

before(async () => {
  await new Promise((r) => { server = app.listen(0, "127.0.0.1", () => r()); });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  tokens.a = await registe("inv-a@cybersafe.local", "Inv A");
  tokens.b = await registe("inv-b@cybersafe.local", "Inv B");
});
after(async () => {
  await new Promise((r) => server.close(() => r()));
  closeDb();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test("sem sessão: 401 em todas as rotas", async () => {
  for (const m of ["GET", "PUT", "DELETE"]) assert.equal((await call(m, "/api/investigation/status", m === "PUT" ? { key: `sha:${SHA}`, status: "resolved" } : undefined)).status, 401);
});

test("cada conta só vê e altera os seus estados", async () => {
  assert.equal((await call("PUT", "/api/investigation/status", { key: `sha:${SHA}`, status: "investigating", note: "a ver" }, "a")).status, 200);
  const a = await (await call("GET", "/api/investigation/status", undefined, "a")).json();
  assert.deepEqual(a.statuses.map((s) => [s.key, s.status, s.note]), [[`sha:${SHA}`, "investigating", "a ver"]]);
  assert.equal(a.retentionDays, 180);
  const b = await (await call("GET", "/api/investigation/status", undefined, "b")).json();
  assert.equal(b.statuses.length, 0, "B não vê os estados de A");
  // B apagar os seus não toca nos de A
  await call("DELETE", "/api/investigation/status", undefined, "b");
  assert.equal((await (await call("GET", "/api/investigation/status", undefined, "a")).json()).statuses.length, 1);
  // atualizar substitui, não duplica
  await call("PUT", "/api/investigation/status", { key: `sha:${SHA}`, status: "resolved" }, "a");
  const a2 = await (await call("GET", "/api/investigation/status", undefined, "a")).json();
  assert.deepEqual(a2.statuses.map((s) => s.status), ["resolved"]);
});

test("validação: chaves com caminhos, estados desconhecidos, campos extra e notas longas são recusados", async () => {
  const bad = [
    { key: "C:\\Users\\ana\\x.exe", status: "resolved" },
    { key: `sha:${SHA}' OR '1'='1`, status: "resolved" },
    { key: `sha:${SHA}`, status: "deleted" },
    { key: `sha:${SHA}`, status: "resolved", userId: "outra-conta" },
    { key: `sha:${SHA}`, status: "resolved", note: "x".repeat(501) },
    [],
  ];
  for (const body of bad) assert.equal((await call("PUT", "/api/investigation/status", body, "a")).status, 400, JSON.stringify(body).slice(0, 60));
  assert.equal(store.validateStatusBody({ key: "proc:1234@2026-12-10T10:00:00.000Z", status: "new" }).ok, true);
});

test("texto que parece SQL é guardado como texto e a tabela continua intacta", async () => {
  const note = "'); DROP TABLE investigation_status; --";
  assert.equal((await call("PUT", "/api/investigation/status", { key: "ns:1:dns-changed:0", status: "false-positive", note }, "a")).status, 200);
  const a = await (await call("GET", "/api/investigation/status", undefined, "a")).json();
  assert.ok(a.statuses.some((s) => s.note === note));
  assert.ok(getDb().prepare("SELECT name FROM sqlite_master WHERE name = 'investigation_status'").get());
});

test("retenção: estados com mais de 180 dias saem; limite por conta", () => {
  const now = Date.now();
  const old = now - 181 * 86_400_000;
  store.setStatus("conta-retencao", { key: "scan:velho", status: "resolved", note: "" }, old);
  store.setStatus("conta-retencao", { key: "scan:novo", status: "resolved", note: "" }, now);
  assert.deepEqual(store.listStatuses("conta-retencao", now).map((s) => s.key), ["scan:novo"]);
  assert.equal(getDb().prepare("SELECT COUNT(*) AS c FROM investigation_status WHERE userId = ? AND incidentKey = ?").get("conta-retencao", "scan:velho").c, 0, "apagado, não só escondido");
  for (let i = 0; i < store.MAX_PER_USER + 5; i++) store.setStatus("conta-limite", { key: `scan:${i}`, status: "new", note: "" }, now + i);
  assert.equal(getDb().prepare("SELECT COUNT(*) AS c FROM investigation_status WHERE userId = ?").get("conta-limite").c, store.MAX_PER_USER);
});

test("bearer expirado, revogado ou apresentado como cookie não autoriza acesso", async () => {
  const { token, userId } = await registe("inv-session@cybersafe.local", "Sessão de ensaio");
  const expired = jwt.sign({ sub: userId }, process.env.JWT_SECRET, { expiresIn: -1 });
  assert.equal((await call("GET", ROUTE, undefined, undefined, { Authorization: `Bearer ${expired}` })).status, 401);
  assert.equal((await call("GET", ROUTE, undefined, undefined, { Cookie: `session=${token}` })).status, 401);
  const auth = { Authorization: `Bearer ${token}` };
  assert.equal((await call("GET", ROUTE, undefined, undefined, auth)).status, 200);
  assert.equal((await call("POST", "/auth/logout", undefined, undefined, auth)).status, 204);
  assert.equal((await call("PUT", ROUTE, { key: `sha:${SHA}`, status: "new" }, undefined, auth)).status, 401);
});

test("preflight e pedidos reais de origem não autorizada são recusados no servidor", async () => {
  const origin = "https://external.example";
  assert.equal((await call("OPTIONS", ROUTE, undefined, undefined, { Origin: origin })).status, 403);
  const response = await call("PUT", ROUTE, { key: `sha:${SHA}`, status: "new" }, "a", { Origin: origin });
  assert.equal(response.status, 403);
  assert.equal(response.headers.get("access-control-allow-origin"), null);
  const trusted = { Origin: "http://127.0.0.1:5173" };
  assert.equal((await call("OPTIONS", ROUTE, undefined, undefined, trusted)).status, 204);
  assert.equal((await call("GET", ROUTE, undefined, undefined, trusted)).status, 401);
  const authorized = await call("GET", ROUTE, undefined, "a", trusted);
  assert.equal(authorized.status, 200);
  assert.equal(authorized.headers.get("cache-control"), "no-store");
  assert.equal(authorized.headers.get("access-control-allow-origin"), trusted.Origin);
});

test("o endpoint tem um limite de transporte e recusa JSON inválido sem devolver a pilha", async () => {
  for (const route of [ROUTE, ROUTE.toUpperCase() + "/"]) {
    const response = await call("PUT", route, { key: `sha:${SHA}`, status: "new", note: "x".repeat(5 * 1024) }, "a");
    assert.equal(response.status, 413);
    assert.equal((await response.json()).code, "body_too_large");
  }
  const malformed = await fetch(`${baseUrl}${ROUTE}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokens.a.token}` },
    body: "{invalid json",
  });
  assert.equal(malformed.status, 400);
  assert.deepEqual(await malformed.json(), { code: "invalid_json", message: "Pedido JSON inválido." });
});

test("pedidos excessivos recebem 429 e a outra conta conserva o seu orçamento", async () => {
  tokens.limit = await registe("inv-limit@cybersafe.local", "Limite de ensaio");
  for (let i = 0; i < 60; i++) {
    assert.equal((await call("GET", ROUTE, undefined, "limit")).status, 200);
  }
  const limited = await call("GET", ROUTE, undefined, "limit");
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get("retry-after")) > 0);
  assert.equal((await call("GET", ROUTE, undefined, "b")).status, 200);
});
