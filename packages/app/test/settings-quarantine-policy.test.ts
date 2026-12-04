import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const store: Record<string, string> = {};
(globalThis as any).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; } };
(globalThis as any).React = React;
const { AppearanceProvider } = await import("../src/contexts/AppearanceContext");
const { default: SettingsPage } = await import("../src/pages/SettingsPage");

const html = (linuxDesktop = false) => renderToStaticMarkup(createElement(AppearanceProvider, null, createElement(SettingsPage, { linuxDesktop })));

test("Linux has no Windows login-item controls and describes native notifications", () => {
  const markup = html(true);
  assert.match(markup, /Arranque na sessão Linux/);
  assert.doesNotMatch(markup, /Iniciar com o Windows|Iniciar minimizado|Avisos do Windows|Notificações do Windows/);
  assert.match(markup, /Notificações do sistema/);
});

describe("Configurações → quarentena automática", () => {
  test("a opção existe desligada e sem afirmar estado que o serviço não confirmou", () => {
    const markup = html();
    assert.match(markup, /data-settings-quarantine-policy/);
    assert.match(markup, /Isolar automaticamente ameaças confirmadas/);
    assert.match(markup, /aria-checked="false"/);
    assert.match(markup, /A ler a política efetiva do serviço/);
    assert.doesNotMatch(markup, /Ativa\. Só atua/);
  });

  test("os critérios e o gate de consentimento estão visíveis", () => {
    const markup = html();
    for (const text of ["Severidade crítica", "Confiança igual ou superior a 99%", "known_bad_hash", "Inconclusivos nunca são isolados automaticamente"])
      assert.ok(markup.includes(text), text);
    // O dialogo so nasce depois do clique; o SSR prova o estado inicial seguro.
    assert.doesNotMatch(markup, /Ativar com consentimento/);
    assert.doesNotMatch(markup, /automatic-high-confidence.*aria-checked="true"/);
    const source = readFileSync(new URL("../src/pages/SettingsPage.tsx", import.meta.url), "utf8");
    assert.match(source, /aplicarPoliticaQuarentena\("automatic-high-confidence", true\)/);
    assert.match(source, /consent\s*\}/);
  });
});


test("categorias têm destinos acessíveis sem remover controlos de proteção", () => {
  const markup = html();
  assert.match(markup, /aria-label="Categorias das configurações"/);
  for (const id of ["geral","aparencia","protecao","exclusoes","atualizacoes","matrix","avancado"]) {
    assert.ok(markup.includes(`href="#settings-${id}"`), id);
    assert.ok(markup.includes(`id="settings-${id}"`), id);
  }
  for (const label of ["Iniciar com o Windows", "Notificações", "Retomar proteção ao arrancar", "Consentimento da Matrix", "Sobre o CyberSafe"]) assert.ok(markup.includes(label), label);
});


test("aparência expõe movimento, desempenho e WebGL sem prometer GPU operacional", () => {
  const markup = html();
  for (const id of ["settings-motion", "settings-performance", "settings-webgl"]) {
    assert.ok(markup.includes(`id="${id}"`));
    assert.ok(markup.includes(`for="${id}"`));
  }
  assert.match(markup, /Movimento efetivo:/);
  assert.match(markup, /disponibilidade é confirmada por cada cena/);
});
