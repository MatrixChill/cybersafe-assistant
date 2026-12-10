import test from "node:test";
import assert from "node:assert/strict";
import { parseMonitorLine, AccessMonitorSupervisor, StealerHistory, processIdentity, credentialWatchRoots, assessIntervalMs } from "../dist/access-monitor.js";

// Monitor falso: nenhum processo real, nenhum ficheiro real.
function fakeSpawn() {
  const kids = [];
  const spawn = () => {
    let line = () => {}, exit = () => {};
    const k = { onLine: (cb) => (line = cb), onExit: (cb) => (exit = cb), kill: () => { k.killed = true; }, emit: (o) => line(JSON.stringify(o)), raw: (s) => line(s), exit: (c) => exit(c), killed: false };
    kids.push(k);
    return k;
  };
  return { spawn, kids };
}
const timers = () => { const q = []; return { q, setTimer: (fn, ms) => { q.push({ fn, ms }); return q.length; }, clearTimer: () => {} }; };
const SSH = "/home/demo/.ssh/id_ed25519";

test("linhas inválidas ou enormes são ignoradas", () => {
  assert.equal(parseMonitorLine("não é json"), null);
  assert.equal(parseMonitorLine(JSON.stringify({ type: "open", pid: -1, at: 1, path: "x" })), null);
  assert.equal(parseMonitorLine("x".repeat(9000)), null);
  assert.equal(parseMonitorLine(JSON.stringify({ type: "stats", at: 1, seen: 2, lost: 1, buffersLost: 2 })).lost, 3);
});

test("ciclo de vida: arranque, ativo, paragem", () => {
  const f = fakeSpawn();
  const s = new AccessMonitorSupervisor({ spawn: f.spawn, args: [] });
  s.start();
  assert.equal(s.coverage().state, "starting");
  f.kids[0].emit({ type: "ready", pid: 1 });
  assert.equal(s.coverage().state, "active");
  s.stop();
  assert.equal(f.kids[0].killed, true);
  assert.equal(s.coverage().state, "stopped");
});

test("sem privilégios fica indisponível e não entra em ciclo de reinícios", () => {
  const f = fakeSpawn(), t = timers();
  const s = new AccessMonitorSupervisor({ spawn: f.spawn, args: [], ...t });
  s.start();
  f.kids[0].emit({ type: "unavailable", reason: "access-denied" });
  f.kids[0].exit(3);
  assert.equal(s.coverage().state, "unavailable");
  assert.equal(t.q.length, 0);
});

test("falhas: reinicia com espera crescente e desiste ao fim do limite", () => {
  const f = fakeSpawn(), t = timers();
  const s = new AccessMonitorSupervisor({ spawn: f.spawn, args: [], maxRestarts: 2, backoffMs: 100, ...t });
  s.start();
  f.kids[0].exit(1); assert.equal(t.q[0].ms, 100); t.q[0].fn();
  f.kids[1].exit(1); assert.equal(t.q[1].ms, 200); t.q[1].fn();
  f.kids[2].exit(1);
  assert.equal(s.coverage().state, "failed");
  assert.equal(f.kids.length, 3);
});

test("só guarda acessos a armazenamentos de credenciais (minimização)", () => {
  const f = fakeSpawn();
  const s = new AccessMonitorSupervisor({ spawn: f.spawn, args: [] });
  s.start();
  f.kids[0].emit({ type: "open", at: 1, pid: 5, start: 10, exe: "/usr/bin/cat", path: "/home/demo/notas.txt" });
  f.kids[0].emit({ type: "open", at: 2, pid: 5, start: 10, exe: "/usr/bin/cat", path: SSH });
  const ev = s.drain();
  assert.equal(ev.length, 1);
  assert.equal(ev[0].category, "developer-secrets");
});

test("duplicados próximos contam uma vez", () => {
  const f = fakeSpawn();
  const s = new AccessMonitorSupervisor({ spawn: f.spawn, args: [], dedupMs: 1000 });
  s.start();
  for (const at of [0, 10, 500, 1500]) f.kids[0].emit({ type: "open", at, pid: 5, start: 10, exe: "/x", path: SSH });
  assert.equal(s.drain().length, 2);
  assert.equal(s.coverage().duplicates, 2);
});

test("PID reutilizado com hora de arranque diferente é outro processo", () => {
  const f = fakeSpawn();
  const s = new AccessMonitorSupervisor({ spawn: f.spawn, args: [] });
  s.start();
  f.kids[0].emit({ type: "open", at: 0, pid: 5, start: 10, exe: "/a", path: SSH });
  f.kids[0].emit({ type: "open", at: 1, pid: 5, start: 99, exe: "/b", path: SSH });
  const ev = s.drain();
  assert.deepEqual(ev.map((e) => e.identity), ["5@10", "5@99"]);
  // Sem hora de arranque: identidade incerta e única por evento, nunca partilhada.
  const a = processIdentity(5, -1), b = processIdentity(5, -1);
  assert.match(a, /^5@\?#\d+$/);
  assert.notEqual(a, b);
});

test("fila saturada descarta os mais antigos e marca cobertura parcial", () => {
  const f = fakeSpawn();
  const s = new AccessMonitorSupervisor({ spawn: f.spawn, args: [], maxQueue: 3, dedupMs: 0 });
  s.start();
  for (let i = 0; i < 5; i++) f.kids[0].emit({ type: "open", at: i, pid: 100 + i, start: 1, exe: "/x", path: SSH });
  assert.equal(s.drain().length, 3);
  assert.equal(s.coverage().queueDropped, 2);
  assert.equal(s.coverage().state, "partial");
});

test("perdas cumulativas somam só o delta", () => {
  const f = fakeSpawn();
  const s = new AccessMonitorSupervisor({ spawn: f.spawn, args: [] });
  s.start();
  f.kids[0].emit({ type: "stats", at: 1, seen: 1, lost: 4 });
  f.kids[0].emit({ type: "stats", at: 2, seen: 1, lost: 4 });
  f.kids[0].emit({ type: "stats", at: 3, seen: 1, lost: 6 });
  assert.equal(s.coverage().lostEvents, 6);
  assert.equal(s.coverage().state, "partial");
});

test("desligar é explícito e visível; o Ultra Lite só espaça a avaliação", () => {
  const f = fakeSpawn();
  const s = new AccessMonitorSupervisor({ spawn: f.spawn, args: [], enabled: false });
  s.start();
  assert.equal(s.coverage().state, "disabled");
  assert.match(s.coverage().detail, /não estão a ser observados/);
  assert.equal(f.kids.length, 0);
  s.setEnabled(true);
  assert.equal(f.kids.length, 1);
  assert.ok(assessIntervalMs("ultra-lite") > assessIntervalMs("balanced"));
});

test("histórico com retenção, filtros e exportação anonimizada", () => {
  const h = new StealerHistory(2, 1000);
  const finding = (v, stage) => ({ pid: 1, processPath: "C:\\Users\\maria\\Downloads\\x.exe", verdict: v, stage, score: 50, categories: [], ownerMisuse: false, coverage: "complete", eventCount: 1, reasons: ["em /home/maria/.ssh"], evidence: [] });
  h.add(0, "1@1", finding("watch", "observed"));
  h.add(10, "2@1", finding("suspicious", "inferred"));
  h.add(20, "3@1", finding("likely-stealer", "inferred"));
  assert.equal(h.list().length, 2);
  assert.equal(h.list({ minVerdict: "likely-stealer" }).length, 1);
  h.prune(1015);
  assert.equal(h.list().length, 1);
  const out = JSON.stringify(h.exportAnonymized());
  assert.ok(!out.includes("maria"));
  assert.ok(!out.includes("3@1"));
});

test("raízes observadas são só armazenamentos de credenciais", () => {
  const roots = credentialWatchRoots("linux", "/home/demo/");
  assert.ok(roots.includes("/home/demo/.ssh"));
  assert.ok(!roots.includes("/home/demo"));
});

test("sob pressão, repetições do mesmo processo e ficheiro contam como duplicados, não como perdas", () => {
  const f = fakeSpawn();
  const s = new AccessMonitorSupervisor({ spawn: f.spawn, args: [], maxQueue: 4, dedupMs: 0 });
  s.start();
  for (let i = 0; i < 2; i++) f.kids[0].emit({ type: "open", at: i, pid: 100 + i, start: 1, exe: "/x", path: SSH });
  for (let i = 0; i < 50; i++) f.kids[0].emit({ type: "open", at: 10 + i, pid: 100, start: 1, exe: "/x", path: SSH });
  const c = s.coverage();
  assert.equal(c.queueDropped, 0);
  assert.equal(c.duplicates, 50);
  assert.equal(s.drain().length, 2);
});

test("aviso de pressão dispara uma vez quando a fila chega a metade", () => {
  const f = fakeSpawn();
  const s = new AccessMonitorSupervisor({ spawn: f.spawn, args: [], maxQueue: 4, dedupMs: 0 });
  let n = 0;
  s.onPressure(() => n++);
  s.start();
  for (let i = 0; i < 4; i++) f.kids[0].emit({ type: "open", at: i, pid: 100 + i, start: 1, exe: "/x", path: SSH });
  assert.equal(n, 1);
});
