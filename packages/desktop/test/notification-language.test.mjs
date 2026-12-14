import assert from "node:assert/strict";
import { test } from "node:test";
import { createSecurityNotifications } from "../src/security-notifications.ts";
import { scanCompletionNotification } from "../src/scan-notification.ts";
import { buildTrayMenuTemplate } from "../src/tray-menu.ts";

test("the English tray preserves unknown protection and the original action gates", () => {
  const info = { serviceRunning: true, protectionEnabled: null, status: null, score: null, threats: null, quarantine: null };
  const handlers = { open() {}, exit() {}, startProtection() {} };
  const pt = buildTrayMenuTemplate(info, handlers, "pt-PT");
  const en = buildTrayMenuTemplate(info, handlers, "en");
  assert.deepEqual(pt.map(({ click, enabled, type }) => [click, enabled, type]), en.map(({ click, enabled, type }) => [click, enabled, type]));
  assert.ok(en.some(item => item.label === "Real-time protection — Status unavailable"));
  assert.ok(!en.some(item => item.label === "Not protected"));
});

test("security notifications switch language without exposing original paths or resending events", () => {
  const delivered = [];
  let language = "pt-PT";
  const notifications = createSecurityNotifications({
    notify: (_title, body) => delivered.push(body),
    notificationsEnabled: () => true,
    isQuitting: () => false,
    language: () => language,
    now: () => 1,
  });
  const event = { type: "quarantine.failed", severity: "high", summary: "diagnostic", data: { fileName: "C:\\private\\test-a.txt" } };
  notifications.handleEvent(event);
  language = "en";
  notifications.handleEvent(event);
  notifications.handleEvent({ ...event, data: { fileName: "C:\\private\\test-b.txt" } });
  assert.equal(delivered.length, 2);
  assert.match(delivered[0], /test-a\.txt em quarentena; isolamento não confirmado/);
  assert.match(delivered[1], /Could not quarantine test-b\.txt\. Isolation was not confirmed/);
  assert.ok(delivered.every(body => !body.includes("private")));
});

test("scan notifications in both languages keep inconclusive and incomplete scans explicit", () => {
  const scan = { status: "completed", filesTotal: 3, filesScanned: 3, filesAnalyzed: 1, filesInconclusive: 1, filesFailed: 1, threatsFound: 0 };
  assert.match(scanCompletionNotification(scan, "pt-PT"), /Análise parcial: 1 de 3 ficheiros analisados.*1 verificação inconclusiva/);
  assert.match(scanCompletionNotification(scan, "en"), /Partial scan: 1 of 3 files scanned.*1 inconclusive check/);
  assert.match(scanCompletionNotification({ ...scan, filesAnalyzed: undefined }, "en"), /3 files considered.*no file scans confirmed/);
});
