import assert from "node:assert/strict";
import { test } from "node:test";
import { automaticDefinitionsConsent } from "../src/setup-privacy.ts";
test("apenas o REG_DWORD 1 da opção explícita autoriza definições automáticas", () => {
  assert.equal(automaticDefinitionsConsent("    AutomaticDefinitions    REG_DWORD    0x1\r\n"), true);
  assert.equal(automaticDefinitionsConsent("    AutomaticDefinitions    REG_DWORD    0x0\r\n"), false);
  assert.equal(automaticDefinitionsConsent("    AutomaticDefinitions    REG_SZ    0x1\r\n"), false);
  assert.equal(automaticDefinitionsConsent("    Other    REG_DWORD    0x1\r\n"), false);
  assert.equal(automaticDefinitionsConsent(""), false);
});
