import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppLanguageSelect } from "../src/components/AppLanguageSelect";
import { AppLanguageProvider } from "../src/contexts/AppLanguageProvider";
import { APP_LANGUAGE_KEY, loadAppLanguage, saveAppLanguage } from "../src/lib/appLanguage";
import { engineHealthPresentation } from "../src/lib/engineHealthPresentation";
import { securityEventPresentation } from "../src/lib/securityEventPresentation";
import { classificarIntencao, respostaLocal } from "../src/lib/matrixKnowledge";
import { trainingScenarioCopy } from "../src/lib/trainingScenarioCopy";
import { TRAINING_SCENARIOS } from "@cybersafe/shared-types";
import Sidebar from "../src/v2/LabSidebar";

function useStorage(t: TestContext, getStorage: () => Partial<Storage>) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, get: getStorage });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else Reflect.deleteProperty(globalThis, "localStorage");
  });
}

test("the interface language is optional, validated and persisted independently", (t) => {
  const values = new Map([["cybersafe_sidebar_collapsed", "1"]]);
  useStorage(t, () => ({
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  }));
  assert.equal(loadAppLanguage(), "pt-PT");
  values.set(APP_LANGUAGE_KEY, "de");
  assert.equal(loadAppLanguage(), "pt-PT");
  saveAppLanguage("en");
  assert.equal(loadAppLanguage(), "en");
  assert.equal(values.get("cybersafe_sidebar_collapsed"), "1");
});

test("a renderer without access to storage can still load Portuguese", (t) => {
  useStorage(t, () => { throw new Error("storage blocked"); });
  assert.equal(loadAppLanguage(), "pt-PT");
  assert.doesNotThrow(() => saveAppLanguage("en"));
});

test("English storage value updates the live sidebar labels without changing access or route identity", (t) => {
  useStorage(t, () => ({
    getItem: (key: string) => key === APP_LANGUAGE_KEY ? "en" : null,
  }));
  const html = renderToStaticMarkup(createElement(AppLanguageProvider, null, createElement(Fragment, null,
    createElement(AppLanguageSelect),
    createElement(Sidebar, { activePage: "quarantine", onNavigate: () => {}, level: "degraded", defaultCollapsed: true }),
  )));

  assert.match(html, /<label for="[^"]+"[^>]*>Interface language</);
  assert.match(html, /<option value="en" lang="en" selected="">English/);
  assert.match(html, /lang="en"[^>]+aria-label="Main navigation"/);
  assert.match(html, /aria-label="CyberSafe Assistant · Overview"/);
  assert.match(html, /aria-current="page" aria-label="Threats" title="Threats"/);
  assert.match(html, /Attention/);
  assert.doesNotMatch(html, /Business Center|4\/4 scan engines/);
});

test("the English monitor preserves the distinction between rejected attempts and proven recovery", () => {
  const overflow = engineHealthPresentation({
    severity: "medium", data: { reason: "queue-overflow", rejectedAttempts: 8, distinctPaths: 3, capped: true },
  }, "en");
  assert.match(overflow.description, /8 scan attempts across at least 3 distinct paths/);
  const outcome = (coverageState: string) => engineHealthPresentation({
    severity: "medium", data: { reason: "queue-overflow-outcome", coverageState },
  }, "en");
  assert.match(outcome("admission-recovered").description, /coverage .* not confirmed/i);
  assert.match(outcome("recovered").description, /current versions .* were scanned/i);
});

test("English process events distinguish observation from a user-confirmed termination", () => {
  const observed = securityEventPresentation({ type: "process.exited", summary: "Processo terminado: fixture.exe" }, "en");
  assert.equal(observed.provenance, "observed");
  assert.match(observed.text, /Process exit observed: fixture\.exe/);
  assert.match(observed.note, /does not indicate a CyberSafe action/);
  const requested = securityEventPresentation({
    type: "process.killed", summary: "", data: { status: "requested" },
  }, "en");
  assert.equal(requested.provenance, "requested");
  assert.match(requested.note, /does not confirm that the process exited/);
});

test("MATRIX can explain coverage offline in English without claiming to measure it", () => {
  assert.equal(classificarIntencao("degraded protection", "en"), "degradado");
  assert.match(respostaLocal("degradado", "en"), /some coverage is limited/);
  assert.match(respostaLocal("degradado", "pt-PT"), /proteção aparece com limitações/i);
});

test("every phishing lesson has an English description and explanation", () => {
  for (const scenario of TRAINING_SCENARIOS) {
    const english = trainingScenarioCopy(scenario, "en");
    assert.ok(english.description.trim(), scenario.id);
    assert.notEqual(english.description, scenario.description, scenario.id);
    assert.ok(english.explanation.trim(), scenario.id);
    assert.notEqual(english.explanation, scenario.explanation, scenario.id);
    assert.equal(trainingScenarioCopy(scenario, "pt-PT"), scenario);
  }
});
