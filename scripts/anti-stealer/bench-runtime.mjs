// Medição do custo do Anti-Stealer no serviço, por perfil, com eventos sintéticos.
// Simula 10 minutos de relógio: em repouso (0,2 acessos/s) e em atividade (50/s de
// 20 processos), com a avaliação ao ritmo de cada perfil. Mede CPU do processo Node,
// latência de cada avaliação, memória e crescimento do histórico.
// Uso: node scripts/anti-stealer/bench-runtime.mjs  (depois de compilar packages/service)
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { AntiStealerRuntime } from "../../packages/service/dist/anti-stealer-runtime.js";
import { assessIntervalMs } from "../../packages/core/dist/access-monitor.js";

const SIM_MS = 10 * 60_000;
const win = process.platform === "win32";
const ROOT = win ? "C:\\Users\\demo\\AppData\\Local\\Google\\Chrome\\User Data\\Default\\" : "/home/demo/.config/google-chrome/Default/";
const FILES = ["Login Data", "Cookies", "Web Data", "Local State"];
const PROFILES = [
  ["Equilibrado", "normal", false],
  ["Económico", "reduced", false],
  ["Ultra Lite", "minimal", false],
  ["Jogo (Equilibrado + modo jogo)", "normal", true],
];

async function run(label, level, game, ratePerSec, unique = false) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cs-as-bench-"));
  let line = () => {};
  const kid = { onLine: (cb) => (line = cb), onExit: () => {}, kill: () => {} };
  let now = 1_700_000_000_000;
  const rt = new AntiStealerRuntime({ baseDir: dir, spawnChild: () => kid, now: () => now });
  rt.setProfile(level, game);
  rt.start();
  line(JSON.stringify({ type: "ready", pid: 1 }));
  const profile = level === "minimal" ? "ultra-lite" : level === "reduced" || game ? "economy" : "balanced";
  const interval = assessIntervalMs(profile);
  global.gc?.();
  const heap0 = process.memoryUsage().heapUsed;
  const cpu0 = process.cpuUsage();
  const lat = [];
  let events = 0, nextAssess = now + interval, carry = 0;
  for (let t = 0; t < SIM_MS; t += 100) {
    now += 100;
    carry += ratePerSec / 10;
    while (carry >= 1) {
      carry -= 1; events++;
      const pid = unique ? 100000 + events : 1000 + (events % 20);
      line(JSON.stringify({ type: "open", at: now, pid, start: pid * 3, exe: win ? `C:\\Program Files\\App${pid}\\app.exe` : `/usr/bin/app${pid}`, path: ROOT + FILES[events % FILES.length] }));
    }
    if (now >= nextAssess) {
      const t0 = process.hrtime.bigint();
      rt.assessNow();
      lat.push(Number(process.hrtime.bigint() - t0) / 1e6);
      nextAssess += interval;
    }
    await new Promise((r) => setImmediate(r));
  }
  const cpu = process.cpuUsage(cpu0);
  const heapMB = (process.memoryUsage().heapUsed - heap0) / 1048576;
  rt.stop();
  const hist = path.join(dir, "anti-stealer-history.json");
  const histKB = fs.existsSync(hist) ? fs.statSync(hist).size / 1024 : 0;
  const st = rt.getState();
  fs.rmSync(dir, { recursive: true, force: true });
  lat.sort((a, b) => a - b);
  const pct = (p) => (lat.length ? lat[Math.min(lat.length - 1, Math.floor(lat.length * p))] : 0);
  return {
    perfil: label, ritmo: `${ratePerSec}/s${unique ? " únicos" : ""}`, eventos: events, avaliacoes: lat.length,
    cpuMsPor10min: Math.round((cpu.user + cpu.system) / 1000),
    latP50ms: +pct(0.5).toFixed(3), latP95ms: +pct(0.95).toFixed(3), latMaxms: +pct(1).toFixed(3),
    heapDeltaMB: +heapMB.toFixed(2), historicoKB: +histKB.toFixed(1),
    descartados: st.monitor.queueDropped, perdidos: st.monitor.lostEvents, duplicados: st.monitor.duplicates,
  };
}

const rows = [];
for (const [label, level, game] of PROFILES) {
  for (const rate of [0.2, 50, 200]) rows.push(await run(label, level, game, rate));
  rows.push(await run(label, level, game, 200, true));
}
console.table(rows);
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ node: process.version, platform: process.platform, simulatedMinutes: 10, rows }, null, 2));
