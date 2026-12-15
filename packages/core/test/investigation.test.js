import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildIncidents, fromThreat, fromQuarantine, fromScanHistory, fromAntiStealer, fromNetworkEvent,
  filterIncidents, exportIncidents, recommendations,
} from "@cybersafe/shared-types";

const SHA = "a".repeat(64);
const t0 = Date.parse("2026-12-10T10:00:00Z");

test("o mesmo ficheiro visto em tempo real, numa análise e na quarentena é um só incidente, com a evidência contada uma vez", () => {
  const rt = fromThreat({ sha256: SHA.toUpperCase(), source: "service", severity: "critical", rulesTriggered: ["known_malware"], createdAt: new Date(t0).toISOString(), filePath: "C:\\Users\\ana\\Downloads\\fatura.exe" }, 0);
  const scan = fromThreat({ sha256: SHA, source: "system-scanner", severity: "critical", rulesTriggered: ["known_malware"], createdAt: new Date(t0 + 60_000).toISOString(), filePath: "C:\\Users\\ana\\Downloads\\fatura.exe" }, 1);
  const q = fromQuarantine({ id: "q1", fileName: "fatura.exe", sha256: SHA, verdict: "malicious", riskScore: 100, engine: "clamav", detectionReason: "known_malware", quarantinedAt: new Date(t0 + 120_000).toISOString() });
  const [inc, ...rest] = buildIncidents([rt, scan, q]);
  assert.equal(rest.length, 0);
  assert.equal(inc.signals.length, 3);
  assert.deepEqual(inc.detectingEngines, ["ClamAV"], "ClamAV conta como um motor, não três deteções");
  assert.equal(inc.evidence.filter((e) => e.engine === "ClamAV" && e.kind === "detection").length, 1, "a mesma afirmação (ClamAV, known_malware, mesmo ficheiro) conta uma vez");
  assert.ok(inc.observations > inc.evidence.length);
  assert.equal(inc.confirmed, true);
  assert.deepEqual(inc.sources.sort(), ["quarantine", "realtime", "scan"]);
});

test("PID reutilizado não junta processos diferentes; pid@início igual junta", () => {
  const a = fromAntiStealer({ at: t0, processPath: "/usr/bin/a", verdict: "likely-stealer", stage: "inferred", score: 90, categories: ["browser"], coverage: "complete", reasons: ["leu cookies"], processIdentity: "100@111" }, 0);
  const b = fromAntiStealer({ at: t0 + 5, processPath: "/usr/bin/b", verdict: "likely-stealer", stage: "inferred", score: 90, categories: ["browser"], coverage: "complete", reasons: ["leu cookies"], processIdentity: "100@222" }, 1);
  const n = fromNetworkEvent({ at: t0 + 10, kind: "flagged-process-connection", severity: "warning", summary: "ligação", processIdentity: "100@111" }, 0);
  const inc = buildIncidents([a, b, n]);
  assert.equal(inc.length, 2);
  const joined = inc.find((i) => i.processes.some((p) => p.identity === "100@111"));
  assert.deepEqual(joined.sources.sort(), ["anti-stealer", "network-shield"]);
});

test("só heurísticas não confirmam; dois motores independentes confirmam", () => {
  const h = buildIncidents([fromThreat({ sha256: SHA, source: "service", severity: "high", rulesTriggered: ["high_entropy", "suspicious_script"], createdAt: new Date(t0).toISOString() }, 0)])[0];
  assert.equal(h.confirmed, false);
  const two = buildIncidents([fromThreat({ sha256: SHA, source: "service", severity: "high", rulesTriggered: ["dev_canary_signature"], createdAt: new Date(t0).toISOString() }, 0),
    fromQuarantine({ id: "q", fileName: "x", sha256: SHA, verdict: "malicious", riskScore: 90, engine: "native", quarantinedAt: new Date(t0).toISOString() })])[0];
  assert.equal(two.confirmed, true);
});

test("análise sem nada por esclarecer não gera sinal; com inconclusivos gera incidente inconclusivo", () => {
  assert.equal(fromScanHistory({ id: "s", type: "quick", status: "completed", startedAt: "2026-12-10T09:00:00Z", endedAt: "2026-12-10T09:05:00Z", filesAnalyzed: 10, filesFailed: 0, threatsFound: 0 }), null);
  const s = fromScanHistory({ id: "s2", type: "full", status: "completed", startedAt: "2026-12-10T09:00:00Z", endedAt: "2026-12-10T09:05:00Z", filesAnalyzed: 10, filesFailed: 1, filesInconclusive: 3, threatsFound: 0, inconclusiveByEngine: [{ engine: "clamav", count: 3 }] });
  const [inc] = buildIncidents([s]);
  assert.equal(inc.inconclusive, true);
  assert.equal(inc.confirmed, false);
  assert.ok(recommendations(inc).some((r) => /incompleta/.test(r)));
});

test("filtros por origem, gravidade, data, estado e texto", () => {
  const list = buildIncidents([
    fromThreat({ sha256: SHA, source: "service", severity: "critical", rulesTriggered: ["yara_match"], createdAt: new Date(t0).toISOString(), filePath: "/tmp/fatura.exe" }, 0),
    fromNetworkEvent({ at: t0 + 3_600_000, kind: "dns-changed", severity: "watch", summary: "O DNS mudou" }, 0),
  ]);
  assert.equal(filterIncidents(list, { sources: ["network-shield"] }).length, 1);
  assert.equal(filterIncidents(list, { minSeverity: "high" }).length, 1);
  assert.equal(filterIncidents(list, { from: t0 + 1000 }).length, 1);
  assert.equal(filterIncidents(list, { text: "yara fatura" }).length, 1);
  assert.equal(filterIncidents(list, { text: SHA.slice(0, 12) }).length, 1);
  const st = (k) => (k.startsWith("sha:") ? "resolved" : "new");
  assert.equal(filterIncidents(list, { statuses: ["new"] }, st).length, 1);
});

test("exportação remove caminhos e emails, mantém hashes e motores", () => {
  const list = buildIncidents([fromThreat({ sha256: SHA, source: "service", severity: "critical", rulesTriggered: ["known_bad_hash"], createdAt: new Date(t0).toISOString(), filePath: "C:\\Users\\ana.silva\\Desktop\\fatura.exe", summary: "Detetado em C:\\Users\\ana.silva\\Desktop\\fatura.exe por ana@example.pt" }, 0)]);
  const rep = exportIncidents(list, () => "investigating", new Date(t0));
  const json = JSON.stringify(rep);
  assert.doesNotMatch(json, /ana\.silva|ana@example|Users/);
  assert.match(json, new RegExp(SHA));
  assert.match(json, /HashDB/);
  assert.equal(rep.incidents[0].status, "investigating");
});

test("exportação estruturada exclui nomes, editor, endereços e texto livre dos incidentes", () => {
  const [incident] = buildIncidents([fromThreat({
    sha256: SHA, source: "service", severity: "critical",
    rulesTriggered: ["known_bad_hash"], createdAt: new Date(t0).toISOString(),
    filePath: "C:\\Users\\Synthetic Name\\private-ticket.exe",
  }, 0)]);
  const privateText = "synthetic-ticket-tag";
  incident.title = privateText;
  incident.signers = [{ signer: privateText, trusted: false }];
  incident.processes = [{ identity: "987654@4321", name: privateText }];
  incident.evidence.push({ engine: privateText, kind: "heuristic", detail: privateText, target: privateText, at: t0 });
  incident.signals[0].summary = `\\\\fixture-host\\Private Share\\${privateText} https://demo.example/private?token=${privateText}`;
  incident.signals[0].fileName = privateText;
  const report = exportIncidents([incident], () => "resolved", new Date(t0));
  const json = JSON.stringify(report);
  assert.doesNotMatch(json, /synthetic-ticket-tag|fixture-host|Private Share|987654@4321|private-ticket|demo\.example/);
  assert.match(json, new RegExp(SHA));
  assert.match(json, /known_bad_hash/);
  assert.equal(report.incidents[0].status, "resolved");
  assert.equal(report.incidents[0].confirmed, true);
});

test("recomendações respeitam o estado e não inventam ações", () => {
  const [inc] = buildIncidents([fromThreat({ sha256: SHA, source: "service", severity: "critical", rulesTriggered: ["known_malware"], createdAt: new Date(t0).toISOString() }, 0)]);
  assert.ok(recommendations(inc)[0].includes("quarentena"));
  assert.equal(recommendations(inc, "false-positive").length, 1);
});

test("registos antigos e pedidos de recuperação não provam isolamento em quarentena", () => {
  const entry = { id: "q", fileName: "x", sha256: SHA, verdict: "malicious", riskScore: 90, engine: "clamav", quarantinedAt: new Date(t0).toISOString() };
  for (const isolationStatus of [undefined, "recovery-required"]) {
    const signal = fromQuarantine({ ...entry, isolationStatus });
    const [incident] = buildIncidents([signal]);
    assert.equal(signal.action, "quarantine-unverified");
    assert.equal(incident.confirmed, true);
    assert.doesNotMatch(recommendations(incident).join(" "), /já está isolado|Pode apagá-lo/);
    assert.match(recommendations(incident).join(" "), /isolamento ficou por confirmar/);
  }
  const [verified] = buildIncidents([fromQuarantine({ ...entry, isolationStatus: "confirmed" })]);
  assert.match(recommendations(verified).join(" "), /isolamento foi confirmado/);
});
