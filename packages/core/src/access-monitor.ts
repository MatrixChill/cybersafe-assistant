/**
 * Supervisor dos monitores nativos de acesso a credenciais (ETW no Windows,
 * fanotify no Linux). Corre dentro do serviço principal: não é um serviço
 * residente novo, só um processo filho que o serviço arranca e controla.
 *
 * Só circulam metadados: PID, hora de arranque do processo, executável e
 * caminho. Nenhum conteúdo de ficheiro passa por aqui.
 */
import { classifyCredentialPath, assessStealerActivity, type CredentialCategory, type StealerEvent, type StealerFinding } from "./anti-stealer.js";

export type MonitorMessage =
  | { type: "ready"; pid: number }
  | { type: "open"; at: number; pid: number; start: number; exe: string; path: string }
  | { type: "stats"; at: number; seen: number; lost: number }
  | { type: "unavailable"; reason: string }
  | { type: "mark-failed"; path: string };

const MAX_LINE = 8192;

/** Valida uma linha do monitor. Linhas inválidas são descartadas, nunca interpretadas. */
export function parseMonitorLine(line: string): MonitorMessage | null {
  if (!line || line.length > MAX_LINE) return null;
  let o: Record<string, unknown>;
  try { o = JSON.parse(line); } catch { return null; }
  if (!o || typeof o !== "object") return null;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const str = (v: unknown) => (typeof v === "string" ? v : null);
  switch (o.type) {
    case "ready": return num(o.pid) !== null ? { type: "ready", pid: o.pid as number } : null;
    case "open": {
      const at = num(o.at), pid = num(o.pid), path = str(o.path);
      if (at === null || pid === null || pid <= 0 || !path) return null;
      return { type: "open", at, pid, start: num(o.start) ?? -1, exe: str(o.exe) ?? "", path };
    }
    case "stats": {
      const at = num(o.at), seen = num(o.seen);
      // O Windows reporta EventsLost e RealTimeBuffersLost; contam os dois.
      const lost = (num(o.lost) ?? 0) + (num(o.buffersLost) ?? 0);
      return at === null || seen === null ? null : { type: "stats", at, seen, lost };
    }
    case "unavailable": return { type: "unavailable", reason: str(o.reason) ?? "unknown" };
    case "mark-failed": return { type: "mark-failed", path: str(o.path) ?? "" };
    default: return null;
  }
}

/** Diretórios a observar. Só armazenamentos de credenciais conhecidos, nunca a pasta pessoal inteira. */
export function credentialWatchRoots(platform: "win32" | "linux", home: string): string[] {
  if (platform === "win32") {
    // No Windows o monitor filtra por fragmentos de caminho, não por diretórios.
    return [
      "\\google\\chrome\\user data\\", "\\microsoft\\edge\\user data\\", "\\bravesoftware\\brave-browser\\user data\\",
      "\\opera software\\", "\\mozilla\\firefox\\profiles\\", "\\exodus\\", "\\electrum\\wallets\\",
      "\\telegram desktop\\tdata\\", "\\discord\\local storage\\", "\\signal\\", "\\.ssh\\", "\\.aws\\",
      "\\.git-credentials", "\\.npmrc", "\\.docker\\config.json", "\\filezilla\\", "\\keepass", "\\bitwarden\\",
    ];
  }
  const h = home.replace(/\/+$/, "");
  return [
    ".ssh", ".aws", ".gnupg", ".docker", ".config/google-chrome/Default", ".config/chromium/Default",
    ".config/BraveSoftware/Brave-Browser/Default", ".config/microsoft-edge/Default", ".mozilla/firefox",
    ".local/share/TelegramDesktop/tdata", ".config/discord/Local Storage", ".config/Signal",
    ".electrum/wallets", ".config/Exodus", ".config/filezilla", ".config/Bitwarden",
  ].map((d) => `${h}/${d}`);
}

export type MonitorState = "stopped" | "starting" | "active" | "partial" | "unavailable" | "failed" | "disabled";

export interface MonitorCoverage {
  state: MonitorState;
  /** Texto curto e honesto sobre o que está ou não coberto. */
  detail: string;
  lostEvents: number;
  queueDropped: number;
  duplicates: number;
  restarts: number;
  lastEventAt: number | null;
  /** Acessos cujo executável não foi possível identificar com segurança. */
  unidentified: number;
}

export interface ChildLike {
  onLine(cb: (line: string) => void): void;
  onExit(cb: (code: number | null) => void): void;
  kill(): void;
}

/**
 * Intervalo de avaliação por perfil. O monitor fica ligado em todos os perfis,
 * incluindo o Ultra Lite: o perfil muda a frequência com que os eventos são
 * avaliados, não aquilo que é observado.
 */
export type ProfileName = "automatic" | "balanced" | "economy" | "ultra-lite";
export function assessIntervalMs(profile: ProfileName): number {
  return profile === "ultra-lite" ? 30_000 : profile === "economy" ? 15_000 : 5_000;
}

export interface SupervisorOptions {
  spawn: (args: string[]) => ChildLike;
  args: string[];
  /** Desligar é uma escolha explícita do utilizador e fica visível como "disabled". */
  enabled?: boolean;
  maxQueue?: number;
  dedupMs?: number;
  maxRestarts?: number;
  backoffMs?: number;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (t: unknown) => void;
}

/** Evento já minimizado: só fica o que é um armazenamento de credenciais conhecido. */
export interface AccessEvent extends StealerEvent {
  identity: string;
  category: CredentialCategory;
}

let unknownSeq = 0;
export function processIdentity(pid: number, start: number): string {
  // Sem hora de arranque o PID sozinho não identifica o processo: um PID reutilizado
  // seria confundido com outro. Cada evento fica com uma identidade própria e incerta,
  // para nunca ser correlacionado com eventos de outro processo.
  return start >= 0 ? `${pid}@${start}` : `${pid}@?#${++unknownSeq}`;
}

export class AccessMonitorSupervisor {
  private child: ChildLike | null = null;
  private state: MonitorState = "stopped";
  private detail = "Parado.";
  private queue: AccessEvent[] = [];
  /** Chaves identidade|alvo já na fila: sob pressão, repetições não acrescentam nada à avaliação. */
  private queued = new Set<string>();
  private pressureListeners = new Set<() => void>();
  private recent = new Map<string, number>();
  private lastCumulativeLost = 0;
  private lost = 0;
  private dropped = 0;
  private dupes = 0;
  private unidentified = 0;
  private restarts = 0;
  private restartTimer: unknown = null;
  private lastEventAt: number | null = null;
  private stopping = false;
  private listeners = new Set<(c: MonitorCoverage) => void>();
  private readonly o: Required<SupervisorOptions>;

  constructor(options: SupervisorOptions) {
    this.o = {
      enabled: options.enabled ?? true,
      maxQueue: options.maxQueue ?? 2000,
      dedupMs: options.dedupMs ?? 1000,
      maxRestarts: options.maxRestarts ?? 5,
      backoffMs: options.backoffMs ?? 2000,
      now: options.now ?? Date.now,
      setTimer: options.setTimer ?? ((fn, ms) => setTimeout(fn, ms)),
      clearTimer: options.clearTimer ?? ((t) => clearTimeout(t as NodeJS.Timeout)),
      spawn: options.spawn,
      args: options.args,
    };
  }

  onCoverage(cb: (c: MonitorCoverage) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  coverage(): MonitorCoverage {
    return { state: this.state, detail: this.detail, lostEvents: this.lost, queueDropped: this.dropped, duplicates: this.dupes, restarts: this.restarts, lastEventAt: this.lastEventAt, unidentified: this.unidentified };
  }

  start(): void {
    if (this.child || this.state === "unavailable") return;
    this.stopping = false;
    if (!this.o.enabled) {
      this.set("disabled", "Desligado nas definições. Os acessos a credenciais não estão a ser observados.");
      return;
    }
    this.set("starting", "A iniciar o monitor.");
    const child = this.o.spawn(this.o.args);
    this.child = child;
    child.onLine((line) => this.handle(line));
    child.onExit((code) => this.exited(child, code));
  }

  stop(): void {
    this.stopping = true;
    if (this.restartTimer) { this.o.clearTimer(this.restartTimer); this.restartTimer = null; }
    const c = this.child;
    this.child = null;
    c?.kill();
    if (this.state !== "unavailable" && this.state !== "disabled") this.set("stopped", "Parado.");
  }

  setEnabled(enabled: boolean): void {
    if (enabled === this.o.enabled) return;
    this.o.enabled = enabled;
    if (this.state === "unavailable") return;
    this.stop();
    if (enabled) { this.state = "stopped"; this.start(); }
    else this.set("disabled", "Desligado nas definições. Os acessos a credenciais não estão a ser observados.");
  }

  /** Avisa quando a fila chega a metade, para o serviço avaliar mais cedo em vez de esperar pelo intervalo. */
  onPressure(cb: () => void): () => void {
    this.pressureListeners.add(cb);
    return () => { this.pressureListeners.delete(cb); };
  }

  /** Retira os eventos pendentes (o serviço chama isto periodicamente). */
  drain(): AccessEvent[] {
    const out = this.queue;
    this.queue = [];
    this.queued.clear();
    return out;
  }

  /** Avalia os eventos drenados com o número de perdas acumuladas desde a última avaliação. */
  assess(events: readonly StealerEvent[], lostSince: number): StealerFinding[] {
    return assessStealerActivity(events, { lostEvents: lostSince });
  }

  private set(state: MonitorState, detail: string) {
    this.state = state;
    this.detail = detail;
    const c = this.coverage();
    for (const l of this.listeners) l(c);
  }

  private handle(line: string) {
    const m = parseMonitorLine(line.trim());
    if (!m) return;
    if (m.type === "ready") {
      this.set(this.lost > 0 ? "partial" : "active", this.lost > 0 ? `Ativo, mas perderam-se ${this.lost} evento(s).` : "Ativo.");
    } else if (m.type === "unavailable") {
      const reason = m.reason === "access-denied" || m.reason === "missing-cap-sys-admin"
        ? "Sem permissões para observar acessos a ficheiros. O serviço precisa de correr com privilégios de sistema."
        : `Monitor indisponível (${m.reason}).`;
      this.set("unavailable", reason);
    } else if (m.type === "stats") {
      // O monitor envia totais cumulativos: soma-se só o delta (nunca o total).
      const delta = Math.max(0, m.lost - this.lastCumulativeLost);
      this.lastCumulativeLost = m.lost;
      if (delta > 0) {
        this.lost += delta;
        this.set("partial", `Ativo, mas perderam-se ${this.lost} evento(s): a cobertura está incompleta.`);
      }
    } else if (m.type === "open") {
      const category = classifyCredentialPath(m.path);
      if (!category) return; // minimização: fora dos armazenamentos conhecidos, nada se guarda
      const identity = processIdentity(m.pid, m.start);
      const key = `${identity}|${m.path.toLowerCase()}`;
      const prev = this.recent.get(key);
      if (prev !== undefined && m.at - prev < this.o.dedupMs) { this.dupes++; return; }
      this.recent.set(key, m.at);
      if (this.recent.size > 4096) {
        const cutoff = m.at - this.o.dedupMs;
        for (const [k, t] of this.recent) if (t < cutoff) this.recent.delete(k);
      }
      const qkey = `${identity}|${m.path.toLowerCase()}`;
      const half = this.o.maxQueue >> 1;
      if (this.queue.length >= half && this.queued.has(qkey)) {
        // Fila sob pressão e o mesmo processo já tem este ficheiro na fila: contado como duplicado, não perdido.
        this.dupes++;
        this.lastEventAt = m.at;
        return;
      }
      if (this.queue.length >= this.o.maxQueue) {
        this.queue.shift();
        this.dropped++;
        this.set("partial", `A fila encheu e ${this.dropped} evento(s) foram descartados: a cobertura está incompleta.`);
      }
      this.lastEventAt = m.at;
      if (!m.exe || m.start < 0) this.unidentified++;
      this.queue.push({ at: m.at, pid: m.pid, processPath: m.exe || `pid:${m.pid}`, kind: "file-read", target: m.path, identity, category });
      this.queued.add(qkey);
      if (this.queue.length === half) for (const l of this.pressureListeners) l();
    }
  }

  private exited(child: ChildLike, code: number | null) {
    if (this.child !== child) return;
    this.child = null;
    if (this.stopping || this.state === "unavailable") return;
    if (this.restarts >= this.o.maxRestarts) {
      this.set("failed", `O monitor terminou ${this.restarts + 1} vezes seguidas (último código ${code}). Ficou parado para não gastar recursos.`);
      return;
    }
    this.restarts++;
    const wait = this.o.backoffMs * 2 ** (this.restarts - 1);
    this.set("partial", `O monitor terminou (código ${code}). Nova tentativa dentro de ${Math.round(wait / 1000)} s.`);
    this.restartTimer = this.o.setTimer(() => { this.restartTimer = null; if (!this.stopping) this.start(); }, wait);
  }
}

export interface HistoryEntry {
  at: number;
  identity: string;
  processPath: string;
  verdict: StealerFinding["verdict"];
  stage: StealerFinding["stage"];
  score: number;
  categories: CredentialCategory[];
  coverage: StealerFinding["coverage"];
  reasons: string[];
}

/**
 * Histórico do Anti-Stealer com retenção limitada (idade e número de entradas).
 * Guarda achados, não eventos em bruto. A exportação troca a pasta pessoal por
 * um marcador para não levar o nome do utilizador para fora da máquina.
 */
export class StealerHistory {
  private entries: HistoryEntry[] = [];
  constructor(private readonly maxEntries = 500, private readonly maxAgeMs = 30 * 24 * 3600_000) {}

  add(at: number, identity: string, f: StealerFinding): void {
    this.entries.push({ at, identity, processPath: f.processPath, verdict: f.verdict, stage: f.stage, score: f.score, categories: f.categories, coverage: f.coverage, reasons: f.reasons });
    this.prune(at);
  }

  prune(now: number): void {
    const cutoff = now - this.maxAgeMs;
    this.entries = this.entries.filter((e) => e.at >= cutoff).slice(-this.maxEntries);
  }

  list(filter: { stage?: HistoryEntry["stage"]; minVerdict?: HistoryEntry["verdict"] } = {}): HistoryEntry[] {
    const rank = { none: 0, watch: 1, suspicious: 2, "likely-stealer": 3 } as const;
    return this.entries.filter((e) => (!filter.stage || e.stage === filter.stage) && (!filter.minVerdict || rank[e.verdict] >= rank[filter.minVerdict]));
  }

  toJSON(): HistoryEntry[] { return [...this.entries]; }
  load(entries: unknown, now: number): void {
    if (!Array.isArray(entries)) return;
    this.entries = entries.filter((e): e is HistoryEntry => !!e && typeof e === "object" && typeof (e as HistoryEntry).at === "number" && typeof (e as HistoryEntry).identity === "string");
    this.prune(now);
  }

  /** Relatório para partilhar: pastas pessoais anonimizadas e sem identificadores de processo. */
  exportAnonymized(): Omit<HistoryEntry, "identity">[] {
    const anon = (s: string) => s
      .replace(/([A-Za-z]:\\Users\\)[^\\]+/gi, "$1<utilizador>")
      .replace(/(\/home\/)[^/]+/g, "$1<utilizador>")
      .replace(/(\/Users\/)[^/]+/g, "$1<utilizador>");
    return this.entries.map(({ identity: _i, ...e }) => ({ ...e, processPath: anon(e.processPath), reasons: e.reasons.map(anon) }));
  }
}
