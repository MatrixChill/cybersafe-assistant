import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (file) => readFileSync(new URL("../../" + file, import.meta.url), "utf8");

test("o Orbital B transporta e apresenta a política junto com os avisos", () => {
  assert.match(read("packages/desktop/build/installer/orbital-installer.nsh"), /File .*PRIVACIDADE\.txt/);
  const frontend = read("scripts/setup-ui/main.cpp");
  assert.match(frontend, /\/PRIVACIDADE\.txt/);
  assert.match(frontend, /Privacidade e licen/);
});

test("o primeiro arranque mantém as consultas automáticas do updater em opt-in", () => {
  const desktop = read("packages/desktop/src/main.ts");
  assert.match(desktop, /automaticUpdateCheckEnabled: false/);
  assert.doesNotMatch(desktop, /preferences\.automaticUpdateCheckEnabled = true/);
  assert.match(desktop, /typeof parsed\.automaticUpdateCheckEnabled === "boolean"/);
});
