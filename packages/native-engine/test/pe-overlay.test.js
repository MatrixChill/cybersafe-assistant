import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BIN = [
  path.resolve(HERE, "..", "build", "scan-engine"),
  path.resolve(HERE, "..", "build", "Release", "scan-engine"),
  path.resolve(HERE, "..", "build", "Release", "scan-engine.exe"),
  path.resolve(HERE, "..", "build", "scan-engine.exe"),
].find(existsSync);

// PE sintético mínimo (sem código executável): cabeçalho MZ, PE32+, uma secção
// .text com 0x2000 bytes em 0x200, e `overlay` bytes depois da secção.
function syntheticPe({ overlay = 0, truncateAt } = {}) {
  const buf = Buffer.alloc(0x200 + 0x2000 + overlay);
  buf.write("MZ", 0, "latin1");
  buf.writeUInt32LE(0x80, 0x3c);
  buf.write("PE\0\0", 0x80, "latin1");
  const coff = 0x84;
  buf.writeUInt16LE(0x8664, coff);
  buf.writeUInt16LE(1, coff + 2);
  buf.writeUInt16LE(0xf0, coff + 16);
  const opt = coff + 20;
  buf.writeUInt16LE(0x20b, opt);
  buf.writeUInt32LE(0x2000, opt + 0x38);
  const sec = opt + 0xf0;
  buf.write(".text", sec, "latin1");
  buf.writeUInt32LE(0x2000, sec + 16);
  buf.writeUInt32LE(0x200, sec + 20);
  buf.writeUInt32LE(0x60000020, sec + 36);
  return truncateAt ? buf.subarray(0, truncateAt) : buf;
}

function scan(bytes) {
  const dir = mkdtempSync(path.join(tmpdir(), "cs-pe-"));
  const file = path.join(dir, "sample.bin");
  writeFileSync(file, bytes);
  try { return JSON.parse(execFileSync(BIN, [file], { encoding: "utf8" })); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}

test("overlay grande soma só 5 pontos e fica marcado", { skip: !BIN && "scan-engine não compilado" }, () => {
  const base = scan(syntheticPe());
  const r = scan(syntheticPe({ overlay: 2 * 1024 * 1024 }));
  assert.equal(r.pe.overlay_bytes, 2 * 1024 * 1024);
  assert.ok(r.reasons.includes("large_overlay"));
  assert.equal(r.score - base.score, 5);
  assert.equal(r.level, base.level);
});

test("sem overlay, nada é inventado", { skip: !BIN && "scan-engine não compilado" }, () => {
  const r = scan(syntheticPe());
  assert.equal(r.pe.overlay_bytes, 0);
  assert.ok(!r.reasons.includes("large_overlay"));
});

test("tabela de secções truncada não lê fora do ficheiro", { skip: !BIN && "scan-engine não compilado" }, () => {
  const r = scan(syntheticPe({ truncateAt: 0x84 + 20 + 0xf0 + 20 }));
  assert.equal(r.pe.overlay_bytes, 0);
});
