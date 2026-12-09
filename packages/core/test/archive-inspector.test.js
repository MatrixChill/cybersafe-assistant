import test from "node:test";
import assert from "node:assert/strict";
import { inspectArchiveEntries } from "../dist/archive-inspector.js";

const f = (name, extra = {}) => ({ name, isDirectory: false, size: 10, compressedSize: 10, flags: 0, ...extra });
const ids = (entries, limits) => inspectArchiveEntries(entries, limits).map((x) => x.id);

test("arquivo só com documentos não gera achados", () => {
  assert.deepEqual(ids([f("relatorio.pdf"), f("fotos/a.jpg"), { ...f("pasta/"), isDirectory: true }]), []);
});

test("isco com extensão dupla e executável", () => {
  const r = ids([f("Fatura_2026.pdf.exe")]);
  assert.ok(r.includes("double-extension-entry"));
  assert.ok(r.includes("executable-entry"));
  assert.ok(!ids([f("versao.1.2.exe")]).includes("double-extension-entry"), "versões não são isco");
});

test("atalhos e scripts contam como executáveis", () => {
  for (const n of ["abrir.lnk", "x.hta", "y.vbe", "z.wsf"]) assert.deepEqual(ids([f(n)]), ["executable-entry"], n);
});

test("travessia de caminho, aninhamento, cifra e taxa", () => {
  assert.deepEqual(ids([f("../../evil.txt")]), ["path-traversal-entry"]);
  assert.deepEqual(ids([f("C:/Windows/x.txt")]), ["path-traversal-entry"]);
  assert.deepEqual(ids([f("inner.iso")]), ["nested-archive"]);
  assert.deepEqual(ids([f("a.txt", { flags: 1 })]), ["encrypted-entry"]);
  assert.deepEqual(ids([f("bomb.txt", { size: 10_000_000, compressedSize: 1000 })]), ["compression-ratio"]);
  assert.deepEqual(ids([f("a.txt"), f("b.txt")], { maxEntries: 1 }), ["too-many-entries"]);
});

test("cada achado aparece uma vez", () => {
  assert.deepEqual(ids([f("a.exe"), f("b.exe")]), ["executable-entry"]);
});
