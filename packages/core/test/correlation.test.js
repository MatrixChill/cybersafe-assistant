import test from "node:test";
import assert from "node:assert/strict";
import { correlateEvidence, correlateEvents, evidenceFromFactors } from "../dist/correlation.js";

test("sem evidência fica none, e incompleto fica inconclusive (nunca seguro)", () => {
  assert.equal(correlateEvidence([]).agreement, "none");
  assert.equal(correlateEvidence([], { incomplete: true }).agreement, "inconclusive");
});

test("graus de concordância entre motores", () => {
  const s = (engine) => ({ engine, strength: "strong", label: engine });
  const w = (engine) => ({ engine, strength: "weak", label: engine });
  assert.equal(correlateEvidence([w("heuristic")]).agreement, "single-weak");
  assert.equal(correlateEvidence([s("clamav")]).agreement, "single-strong");
  assert.equal(correlateEvidence([s("clamav"), w("heuristic")]).agreement, "corroborated");
  assert.equal(correlateEvidence([s("clamav"), s("yara")]).agreement, "corroborated");
  const c = correlateEvidence([s("clamav"), s("yara"), s("hashdb"), s("clamav")]);
  assert.equal(c.agreement, "consensus");
  assert.deepEqual(c.strongEngines, ["clamav", "hashdb", "yara"]);
  assert.ok(c.confidence > 0.8 && c.confidence <= 1);
});

test("fatores de confiança e política não contam como evidência", () => {
  const ev = evidenceFromFactors([
    { id: "known_bad_hash", label: "hash", weight: 95, category: "signature" },
    { id: "yara_match", label: "yara", weight: 20, category: "yara" },
    { id: "trusted_publisher", label: "pub", weight: -30, category: "trust" },
    { id: "policy-x", label: "pol", weight: 10, category: "policy" },
    { id: "office_child_process", label: "beh", weight: 20, category: "behavior" },
  ]);
  assert.deepEqual(ev.map((e) => `${e.engine}:${e.strength}`), ["hashdb:strong", "yara:weak", "behavior:weak"]);
});

test("eventos ligados por hash, caminho e processo formam um incidente", () => {
  const strong = [{ engine: "clamav", strength: "strong", label: "ClamAV" }];
  const events = [
    { at: 3, source: "process", pid: 42, parentPid: 7, evidence: [{ engine: "behavior", strength: "weak", label: "fan-out" }], label: "proc" },
    { at: 1, source: "usb", path: "E:\\setup.exe", sha256: "AA", evidence: [], label: "usb" },
    { at: 2, source: "file", path: "e:/SETUP.exe", pid: 42, evidence: strong, label: "scan" },
    { at: 5, source: "network", pid: 999, evidence: [], label: "outro" },
  ];
  const incidents = correlateEvents(events);
  assert.equal(incidents.length, 2);
  const [main, other] = incidents;
  assert.deepEqual(main.events.map((e) => e.label), ["usb", "scan", "proc"]);
  assert.equal(main.firstAt, 1);
  assert.equal(main.lastAt, 3);
  assert.equal(main.summary.agreement, "corroborated");
  assert.equal(other.summary.agreement, "none");
  assert.deepEqual(correlateEvents(events), incidents, "determinístico");
});
