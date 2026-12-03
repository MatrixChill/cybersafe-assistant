import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ClamavBridge } from "../packages/core/dist/clamav.js";

if (!process.argv.includes("--benign-lab")) {
  throw new Error("Indica --benign-lab para analisar quatro ficheiros de teste numa pasta temporária.");
}

const root = await mkdtemp(join(tmpdir(), "cybersafe-cold-benign-"));
const bridge = new ClamavBridge();
try {
  const targets = await Promise.all(Array.from({ length: 4 }, async (_, index) => {
    const file = join(root, `${index}.txt`);
    await writeFile(file, `CyberSafe — amostra benigna ${index}`);
    return file;
  }));
  await bridge.isAvailable();
  const health = bridge.health;
  const individual = [];
  for (const file of targets) {
    const start = performance.now();
    const { verdict } = await bridge.scanFile(file, { priority: "realtime" });
    individual.push({ ms: Math.round(performance.now() - start), verdict });
  }
  const start = performance.now();
  const result = await bridge.scanFiles(targets, { priority: "realtime" });
  const batch = { ms: Math.round(performance.now() - start), verdicts: result.files.map(file => file.verdict) };
  console.log(JSON.stringify({ platform: process.platform, health: health.status, reason: health.reason, individual, batch }));
  if (result.files.length !== targets.length || batch.verdicts.some((verdict, index) => verdict !== "clean" || verdict !== individual[index].verdict)) {
    process.exitCode = 1;
  }
} finally {
  await bridge.dispose();
  await rm(root, { recursive: true, force: true });
}
