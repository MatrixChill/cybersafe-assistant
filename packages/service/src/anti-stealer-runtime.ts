/**
 * Anti-Stealer no serviço principal.
 *
 * Reutiliza o processo do serviço: o único processo extra é o monitor nativo
 * (`cybersafe-access-monitor`), arrancado e vigiado daqui, sem serviço residente
 * próprio. Corre com os privilégios do serviço, nunca com os do renderer: a
 * interface só lê o estado por IPC (`antistealer.getState` / `antistealer.export`).
 *
 * Só metadados (PID, hora de arranque, executável, caminho). Nenhum conteúdo de
 * credenciais é lido. O histórico guarda achados, não eventos em bruto, com
 * retenção limitada e permissões restritas no ficheiro.
 */
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
import {
  AccessMonitorSupervisor, StealerHistory, credentialWatchRoots, assessIntervalMs,
  type AccessEvent, type ChildLike, type FlaggedProcess, type ProfileName, type StealerEvent,
} from "@cybersafe/core";
import type { AntiStealerExport, AntiStealerState, ConnectionSnapshot, ResourceLevel } from "@cybersafe/shared-types";

const WINDOW_MS = 10 * 60_000;
const MAX_BUFFER = 5000;

export function profileForLevel(level: ResourceLevel, gameMode: boolean): ProfileName {
  if (level === "minimal") return "ultra-lite";
  if (level === "reduced" || gameMode) return "economy";
  return "balanced";
}

export function monitorBinaryCandidates(): string[] {
  const name = process.platform === "win32" ? "cybersafe-access-monitor.exe" : "cybersafe-access-monitor";
  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  const installed = [
    ...(resourcesPath ? [path.resolve(resourcesPath, name)] : []),
    path.resolve(path.dirname(process.execPath), "resources", name),
  ];
  // Instalado (código dentro de app.asar): só a pasta resources da instalação,
  // protegida pelas ACL do sistema. Nunca a pasta atual, que um utilizador
  // sem privilégios poderia controlar.
  if (/app\.asar/i.test(__dirname)) return installed;
  return [
    ...installed,
    path.resolve(__dirname, "../../native-engine/build/Release", name),
    path.resolve(process.cwd(), "packages/native-engine/build/Release", name),
    path.resolve(process.cwd(), "packages/native-engine/build", name),
  ];
}

function nodeSpawn(binary: string): (args: string[]) => ChildLike {
  return (args) => {
    const child = spawn(binary, args, { stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
    const rl = createInterface({ input: child.stdout! });
    let exitCb: (code: number | null) => void = () => {};
    let exited = false;
    const done = (code: number | null) => { if (!exited) { exited = true; rl.close(); exitCb(code); } };
    child.on("exit", (code) => done(code));
    child.on("error", () => done(-1));
    return {
      onLine: (cb) => { rl.on("line", cb); },
      onExit: (cb) => { exitCb = cb; },
      kill: () => { try { child.kill(); } catch { /* já terminou */ } },
    };
  };
}

export interface AntiStealerRuntimeOptions {
  baseDir: string;
  /** Para testes: substitui o arranque do binário nativo. */
  spawnChild?: (args: string[]) => ChildLike;
  binaryPath?: string | null;
  now?: () => number;
}

export class AntiStealerRuntime {
  private readonly supervisor: AccessMonitorSupervisor | null;
  private readonly history: StealerHistory;
  private readonly historyFile: string;
  private readonly buffer: AccessEvent[] = [];
  private readonly reported = new Map<string, number>();
  private network: StealerEvent[] = [];
  private lostAtLastAssess = 0;
  private eventsObserved = 0;
  private timer: NodeJS.Timeout | null = null;
  private profile: ProfileName = "balanced";
  private readonly now: () => number;
  private readonly unsupported: string | null;

  constructor(opts: AntiStealerRuntimeOptions) {
    this.now = opts.now ?? Date.now;
    this.history = new StealerHistory();
    this.historyFile = path.join(opts.baseDir, "anti-stealer-history.json");
    this.loadHistory();
    const platform = process.platform;
    const binary = opts.binaryPath !== undefined ? opts.binaryPath : monitorBinaryCandidates().find((p) => fs.existsSync(p)) ?? null;
    if (platform !== "win32" && platform !== "linux") this.unsupported = "Este sistema operativo não tem monitor de acessos.";
    else if (!opts.spawnChild && !binary) this.unsupported = "O monitor nativo não está instalado nesta compilação.";
    else this.unsupported = null;
    this.supervisor = this.unsupported ? null : new AccessMonitorSupervisor({
      spawn: opts.spawnChild ?? nodeSpawn(binary!),
      args: credentialWatchRoots(platform === "win32" ? "win32" : "linux", os.homedir()),
    });
    this.supervisor?.onPressure(() => this.onQueuePressure());
  }

  start(): void {
    this.supervisor?.start();
    this.schedule();
  }

  stop(): void {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    this.supervisor?.stop();
    this.saveHistory();
  }

  setProfile(level: ResourceLevel, gameMode: boolean): void {
    this.profile = profileForLevel(level, gameMode);
    if (this.timer) { clearTimeout(this.timer); this.schedule(); }
  }

  setEnabled(enabled: boolean): void { this.supervisor?.setEnabled(enabled); }

  /** Ligações por processo, vindas da amostragem já existente do serviço. */
  noteConnections(conns: readonly ConnectionSnapshot[]): void {
    const at = this.now();
    const pids = new Set(this.buffer.map((e) => e.pid));
    const fresh = conns.filter((c) => c.processPid && pids.has(c.processPid) && c.direction === "outbound")
      .map((c): StealerEvent => ({ at, pid: c.processPid!, processPath: "", kind: "network-connect", host: c.domain ?? c.remoteAddress }));
    this.network = [...this.network.filter((e) => at - e.at <= WINDOW_MS), ...fresh].slice(-MAX_BUFFER);
  }

  /** Avalia o que se acumulou. Exposto para testes; em produção corre no temporizador. */
  assessNow(): void {
    if (!this.supervisor) return;
    const at = this.now();
    const fresh = this.supervisor.drain();
    this.eventsObserved += fresh.length;
    this.buffer.push(...fresh);
    const cutoff = at - WINDOW_MS;
    while (this.buffer.length && (this.buffer[0].at < cutoff || this.buffer.length > MAX_BUFFER)) this.buffer.shift();
    if (!fresh.length) return;

    const cov = this.supervisor.coverage();
    const lostTotal = cov.lostEvents + cov.queueDropped;
    const lostSince = lostTotal - this.lostAtLastAssess;
    this.lostAtLastAssess = lostTotal;

    // A rede é atribuída por identidade (PID + arranque): um PID reutilizado não herda ligações.
    const identityByPid = new Map(this.buffer.map((e) => [e.pid, e.identity]));
    const events: StealerEvent[] = [
      ...this.buffer,
      ...this.network.filter((n) => identityByPid.has(n.pid)).map((n) => ({ ...n, processPath: this.buffer.find((b) => b.pid === n.pid)!.processPath })),
    ];
    for (const f of this.supervisor.assess(events, lostSince)) {
      const identity = identityByPid.get(f.pid) ?? `${f.pid}@?`;
      const key = `${identity}|${f.verdict}`;
      if (this.reported.get(key) === f.score) continue; // não repete o mesmo achado a cada ciclo
      this.reported.set(key, f.score);
      this.history.add(at, identity, f);
    }
    if (this.reported.size > 2000) this.reported.clear();
    this.saveHistory();
  }

  getState(): AntiStealerState {
    const cov = this.supervisor?.coverage();
    return {
      platform: process.platform,
      monitor: cov
        ? { state: cov.state, detail: cov.detail, lostEvents: cov.lostEvents, queueDropped: cov.queueDropped, duplicates: cov.duplicates, restarts: cov.restarts, lastEventAt: cov.lastEventAt, unidentified: cov.unidentified }
        : { state: "unsupported", detail: this.unsupported ?? "", lostEvents: 0, queueDropped: 0, duplicates: 0, restarts: 0, lastEventAt: null, unidentified: 0 },
      eventsObserved: this.eventsObserved,
      findings: this.history.list().slice(-100).reverse().map(({ identity: _i, ...e }) => e),
    };
  }

  /** Processos sinalizados (suspeita ou provável stealer) com identidade PID+arranque conhecida, para o Network Shield. */
  flaggedProcesses(): FlaggedProcess[] {
    const latest = new Map<string, FlaggedProcess>();
    for (const e of this.history.list()) {
      if (e.verdict !== "suspicious" && e.verdict !== "likely-stealer") continue;
      const m = /^(\d+)@(\d+)$/.exec(e.identity); // identidades sem hora de arranque não servem para correlacionar
      if (!m) continue;
      const prev = latest.get(e.identity);
      if (!prev || prev.lastSeenAt < e.at) latest.set(e.identity, { pid: Number(m[1]), identity: e.identity, processPath: e.processPath, verdict: e.verdict, lastSeenAt: e.at });
    }
    return [...latest.values()];
  }

  exportReport(): AntiStealerExport {
    return {
      generatedAt: new Date(this.now()).toISOString(),
      anonymized: true,
      monitorState: this.getState().monitor.state,
      findings: this.history.exportAnonymized(),
    };
  }

  private lastEarly = 0;
  private earlyPending = false;

  /** Fila a meio: avalia já, no máximo uma vez por segundo, sem mexer no temporizador normal. */
  private onQueuePressure() {
    if (this.earlyPending || this.now() - this.lastEarly < 1000) return;
    this.earlyPending = true;
    setImmediate(() => {
      this.earlyPending = false;
      this.lastEarly = this.now();
      try { this.assessNow(); } catch (err) { console.error("[AntiStealer] avaliação antecipada falhou:", err); }
    });
  }

  private schedule() {
    this.timer = setTimeout(() => {
      this.timer = null;
      try { this.assessNow(); } catch (err) { console.error("[AntiStealer] avaliação falhou:", err); }
      this.schedule();
    }, assessIntervalMs(this.profile));
    this.timer.unref?.();
  }

  private loadHistory() {
    try {
      this.history.load(JSON.parse(fs.readFileSync(this.historyFile, "utf-8")), this.now());
    } catch { /* sem histórico anterior ou ficheiro inválido: começa vazio */ }
  }

  private saveHistory() {
    try {
      fs.mkdirSync(path.dirname(this.historyFile), { recursive: true });
      const tmp = `${this.historyFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.history.toJSON()), { encoding: "utf-8", mode: 0o600 });
      fs.renameSync(tmp, this.historyFile);
    } catch (err) {
      console.error("[AntiStealer] não foi possível guardar o histórico:", err);
    }
  }
}
