import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppLanguageSelect } from "../src/components/AppLanguageSelect";
import { AppLanguageProvider } from "../src/contexts/AppLanguageProvider";
import { APP_LANGUAGE_KEY, loadAppLanguage, saveAppLanguage } from "../src/lib/appLanguage";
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
