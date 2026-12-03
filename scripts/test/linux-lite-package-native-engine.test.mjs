import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { isLinuxX64Elf } from "../linux-lite/package-linux.mjs";

test("Linux Lite exige e inclui um scanner ELF x86-64", async () => {
  const config = await readFile(new URL("../../packages/desktop/electron-builder.linux-lite.yml", import.meta.url), "utf8");
  assert.match(config, /extraResources:\r?\n\s+- from: \.\.\/native-engine\/build\/Release\/scan-engine\r?\n\s+to: scan-engine/);
  const header = Buffer.alloc(20);
  header.set([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1]);
  header.writeUInt16LE(62, 18);
  assert.equal(isLinuxX64Elf(header), true);
  assert.equal(isLinuxX64Elf(header.subarray(0, 4)), false);
  header.writeUInt16LE(183, 18);
  assert.equal(isLinuxX64Elf(header), false);
  assert.equal(isLinuxX64Elf(Buffer.from("MZ")), false);
});
