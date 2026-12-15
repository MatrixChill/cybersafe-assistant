import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { mapUpdaterSnapshot, updaterCopy, updaterCopyEn, type UpdaterPhase } from "../src/components/updates/updaterWindowModel";
import { UpdaterWindow } from "../src/components/updates/UpdaterWindow";
import { UpdateScopePanel } from "../src/components/updates/UpdateScopePanel";
import { AppLanguageContext } from "../src/contexts/AppLanguageContext";
import type { AppUpdateSnapshot } from "@cybersafe/shared-types";
import {buildAmbitoAtualizacoes} from '../src/components/updates/updateScope';

test("update scope is localized and reports only the checks supported by the snapshot", () => {
  for (const language of ["pt-PT", "en"] as const) {
    for (const channel of ["preview", "stable"] as const) {
      const snapshot = { ...base, channel, status: "downloaded" as const, canInstall: true };
      const scope = buildAmbitoAtualizacoes({ bridgeAvailable: true, snapshot }, language);
      assert.match(scope.verificacao, language === "en" ? /does not show the individual Authenticode status/ : /não indica o estado individual da assinatura Authenticode/);
      assert.doesNotMatch(mapUpdaterSnapshot(snapshot).detail ?? "", /Authenticode|assinado/i);
      const html = renderToStaticMarkup(createElement(AppLanguageContext.Provider, {
        value: { language, setLanguage: () => {} },
      }, createElement(UpdateScopePanel, { bridgeAvailable: true, snapshot })));
      assert.match(html, language === "en" ? /Update scope/ : /Âmbito das atualizações/);
      assert.match(html, language === "en" ? /downloaded, ready to install/ : /transferida, por instalar/);
      assert.match(html, language === "en" ? /ClamAV definitions/ : /Definições ClamAV/);
      assert.match(html, language === "en" ? /Data preservation/ : /Preservação/);
      assert.match(html, /data-testid="update-scope-yara-hashdb"/);
    }
  }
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
