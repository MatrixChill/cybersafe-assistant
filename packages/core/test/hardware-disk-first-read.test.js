import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { HardwareHealthEngine } from "../dist/hardware.js";

/**
 * P0 ARMAZENAMENTO — o primeiro snapshot já traz a leitura (contrato
 * determinístico). A fonte dos volumes é substituída por uma falsa, por isso o
 * teste não depende do disco, do PowerShell nem da carga da máquina. O teste
 * contra o SO real vive em `hardware-disk-first-read.integration.js` e só corre
 * com CYBERSAFE_HW_INTEGRATION=1.
 */
const LINUX = process.platform === "linux";
const GB = 1024 ** 3;
const volume = { fs: "C:", type: "NTFS", size: 500 * GB, used: 200 * GB, available: 300 * GB, use: 40, mount: "C:", rw: true };
const posix = { ...volume, fs: "/dev/sda1", type: "ext4", mount: "/", dispositivo: "8:1", fileSystem: "ext4", readOnly: false, source: "/dev/sda1" };

class FakeDisks extends HardwareHealthEngine {
  constructor(delayMs, prazoMs = 4_000) {
    super();
    this.delayMs = delayMs;
    this.diskFirstReadTimeoutMs = prazoMs;
    this.reads = 0;
  }
  lerVolumesWindows() {
    this.reads += 1;
    if (this.delayMs === "manual") return new Promise((resolve) => { this.release = () => resolve([volume]); });
    return new Promise((resolve) => setTimeout(() => resolve([volume]), this.delayMs));
  }
  lerMontagens() {
    this.reads += 1;
    return { ok: true, volumes: [posix], excluidos: [], naoMedidos: [], semCapacidade: [] };
  }
}

describe("armazenamento — o PRIMEIRO snapshot já publica a leitura", () => {
  test("leitura dentro do prazo sai no primeiro snapshot", async () => {
    const engine = new FakeDisks(5);
    const snap = await engine.getSnapshot([]);
    assert.equal(snap.disk.readStatus, "ok", `leitura falhou: ${snap.disk.reason}`);
    assert.doesNotMatch(snap.disk.reason ?? "", /Ainda sem leitura/);
    assert.equal(snap.disk.reason, null);
    assert.ok(snap.disk.primary);
    assert.equal(snap.disk.usagePercent, snap.disk.primary.usagePercent);
    const second = await engine.getSnapshot([]);
    assert.equal(second.disk.readStatus, "ok");
    assert.equal(second.disk.primary?.mount, snap.disk.primary.mount);
  });

  test("leitura lenta: o primeiro snapshot respeita o prazo e diz porquê; a leitura chega depois", { skip: LINUX && "em Linux a leitura das montagens é síncrona" }, async () => {
    // A leitura só termina quando o teste a liberta: o prazo (50 ms) expira sempre primeiro.
    const engine = new FakeDisks("manual", 50);
    const first = await engine.getSnapshot([]);
    assert.notEqual(first.disk.readStatus, "ok");
    assert.ok(first.disk.reason, "estado sem leitura tem de trazer motivo");
    engine.release();
    await new Promise((r) => setImmediate(r));
    const later = await engine.getSnapshot([]);
    assert.equal(later.disk.readStatus, "ok", `leitura tardia não foi publicada: ${later.disk.reason}`);
    assert.equal(engine.reads, 1, "a leitura em curso não pode ser repetida em paralelo");
  });
});
