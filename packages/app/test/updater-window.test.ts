import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { mapUpdaterSnapshot, updaterCopy, updaterCopyEn, type UpdaterPhase } from "../src/components/updates/updaterWindowModel";
import { UpdaterWindow } from "../src/components/updates/UpdaterWindow";
import { AppLanguageContext } from "../src/contexts/AppLanguageContext";
import type { AppUpdateSnapshot } from "@cybersafe/shared-types";
import {buildAmbitoAtualizacoes} from '../src/components/updates/updateScope';

test('assisted update never claims a Windows authenticated publisher',()=>{
  const snapshot={...base,channel:'preview' as const,status:'downloaded' as const,canInstall:true};
  const scope=buildAmbitoAtualizacoes({bridgeAvailable:true,snapshot});
  assert.doesNotMatch(scope.verificacao,/Preview|Stable/);
  assert.match(scope.verificacao,/não tem assinatura Authenticode/);
  assert.doesNotMatch(mapUpdaterSnapshot(snapshot).detail ?? '', /Authenticode|assinado/i);
});
const base: AppUpdateSnapshot = { status: "unconfigured", channel: "stable", installed: { version: "0.2.0-rc.1" }, canInstall: false, automaticCheckEnabled: false };
test("the Orbital update window renders status, security and accessible labels in both languages", () => {
  for (const language of ["pt-PT", "en"] as const) {
    const catalogue = language === "en" ? updaterCopyEn : updaterCopy;
    for (const phase of Object.keys(catalogue) as UpdaterPhase[]) {
      const html = renderToStaticMarkup(createElement(AppLanguageContext.Provider, {
        value: { language, setLanguage: () => {} },
      }, createElement(UpdaterWindow, {
        view: { phase, currentVersion: "0.2.5", percent: null, cancelable: phase === "downloading" },
      })));
      assert.ok(html.includes(`lang="${language}"`), phase);
      assert.ok(html.includes(catalogue[phase].title), phase);
      assert.ok(html.includes(catalogue[phase].security), phase);
      assert.ok(html.includes(language === "en" ? "Close update window" : "Fechar janela de atualização"), phase);
      assert.doesNotMatch(html, /aria-valuenow=/);
    }
  }
});
test("unconfigured snapshot never offers downloading or installation", () => {
  const v = mapUpdaterSnapshot(base); assert.equal(v.phase, "unavailable"); assert.equal(v.primaryAction, undefined);
});
test("downloading without total never fabricates percentage", () => {
  const v = mapUpdaterSnapshot({ ...base, status: "downloading", progress: { downloadedBytes: 1024 } });
  assert.equal(v.percent, null); assert.equal(v.cancelable, true);
});
test("integrity verification cannot be cancelled after the download signal is closed", () => {
  const v = mapUpdaterSnapshot({ ...base, status: "verifying" });
  assert.equal(v.cancelable, false);
});
test("downloaded without permission cannot offer installation", () => {
  assert.equal(mapUpdaterSnapshot({ ...base, status: "downloaded" }).primaryAction, undefined);
  assert.equal(mapUpdaterSnapshot({ ...base, status: "downloaded", canInstall: true }).primaryAction, "install");
});
test("installing is not completed and cannot be cancelled", () => {
  const v = mapUpdaterSnapshot({ ...base, status: "installing" }); assert.equal(v.phase, "installing"); assert.equal(v.cancelable, false); assert.equal(v.percent, null);
});
test("window exposes indeterminate progress and labels all demonstrations", () => {
  const html = renderToStaticMarkup(createElement(UpdaterWindow, { view: { phase: "verifying", currentVersion: "0.2.0", percent: null, cancelable: false }, demo: true }));
  assert.match(html, /role="progressbar"/); assert.doesNotMatch(html, /aria-valuenow/); assert.match(html, /Demonstração/); assert.match(html, /Nenhuma atualização real/);
});
test("release notes are rendered as text", () => {
  const html = renderToStaticMarkup(createElement(UpdaterWindow, { view: { phase: "available", currentVersion: "0.2.0", percent: null, cancelable: false, notes: "<script>alert(1)</script>" } }));
  assert.doesNotMatch(html, /<script>/); assert.match(html, /&lt;script&gt;/);
});

test("nine requested phases render with honest demo labels", () => {
  for (const phase of ["checking", "available", "downloading", "verifying", "preparing", "installing", "completed", "error", "current"] as const) {
    const html = renderToStaticMarkup(createElement(UpdaterWindow, { view: { phase, currentVersion: "0.2.0", percent: 64, cancelable: false }, demo: true }));
    assert.match(html, new RegExp(`data-phase="${phase}"`)); assert.match(html, /Nenhuma atualização real/);
    if (phase !== "downloading") assert.doesNotMatch(html, /aria-valuenow=/);
  }
});
test("download percentage is bounded and unavailable actions remain disabled", () => {
  const html = renderToStaticMarkup(createElement(UpdaterWindow, { view: { phase: "downloading", currentVersion: "0.2.0", percent: 120, cancelable: true, primaryAction: "download" } }));
  assert.match(html, /aria-valuenow="100"/); assert.match(html, /disabled="">Cancelar/); assert.match(html, /disabled=""><svg/);
});
