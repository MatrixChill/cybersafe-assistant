import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { precisaDeAppBuilderBin } from "../linux-lite/package-linux.mjs";

function raizCom(deps) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "cs-abb-"));
  const lib = path.join(raiz, "node_modules", "app-builder-lib");
  fs.mkdirSync(lib, { recursive: true });
  fs.writeFileSync(path.join(lib, "package.json"), JSON.stringify({ dependencies: deps }));
  return raiz;
}

test("electron-builder 26.18 sem app-builder-bin não o exige", () => {
  assert.equal(precisaDeAppBuilderBin(raizCom({ isbinaryfile: "1" })), false);
});

test("versões que ainda o declaram continuam a exigi-lo", () => {
  assert.equal(precisaDeAppBuilderBin(raizCom({ "app-builder-bin": "5.0.0" })), true);
});

test("sem app-builder-lib legível, mantém a verificação", () => {
  assert.equal(precisaDeAppBuilderBin(path.join(os.tmpdir(), "nao-existe-cs")), true);
});
