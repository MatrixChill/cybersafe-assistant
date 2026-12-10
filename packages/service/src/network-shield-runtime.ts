// Network Shield no serviço: recolhe periodicamente o estado da rede (só leitura),
// regista alterações num histórico limitado e cruza ligações com processos que o
// Anti-Stealer sinalizou. Não interceta tráfego, não resolve nomes, não contacta
// equipamentos externos e não altera definições.
import * as fs from "node:fs";
import * as path from "node:path";
import {
  NetworkEventHistory, cleanDnsServers, correlateFlagged, diffPosture, networkCoverage, parseResolvConf, parseWinHttpSettings,
  type FlaggedProcess, type NetworkCoverage, type NetworkPostureSnapshot, type NetworkShieldEvent, type ProfileName,
} from "@cybersafe/core";
import type { ConnectionSnapshot } from "@cybersafe/shared-types";

/** Fontes injetáveis: em produção vêm do executor PowerShell (lista fechada) ou de ficheiros do sistema. */
export interface NetworkSources {
  /** Windows: perfis do firewall. Linux: serviços systemd ativos. null = indisponível. */
  firewall?: () => Promise<{ name: string; enabled: boolean }[] | null>;
  /** Windows: `networkPosture` em bruto. null = indisponível. */
  posture?: () => Promise<{ dnsOk?: boolean; dns?: unknown[]; winhttp?: number[] | null } | null>;
  /** Linux: conteúdo de /etc/resolv.conf. null = indisponível. */
  resolvConf?: () => Promise<string | null>;
  /** Linux: variáveis de proxy do ambiente do serviço. */
  proxyEnv?: () => Record<string, string | undefined>;
}

export interface NetworkShieldState {
  coverage: NetworkCoverage;
  lastCollectedAt: number | null;
  firewall: NetworkPostureSnapshot["firewall"];
  dns: NetworkPostureSnapshot["dns"];
  proxy: NetworkPostureSnapshot["proxy"];
  connections: { state: "ok" | "unavailable"; perProcess: boolean; count: number };
  events: NetworkShieldEvent[];
  cost: { collections: number; lastCollectMs: number; maxCollectMs: number };
}

export function collectIntervalMs(profile: ProfileName): number {
  return profile === "ultra-lite" ? 300_000 : profile === "economy" ? 180_000 : 60_000;
}

const unavailable = (at: number): NetworkPostureSnapshot => ({
  at,
  firewall: { state: "unavailable", profiles: [] },
  dns: { state: "unavailable", servers: [] },
  proxy: { state: "unavailable", enabled: false },
  connections: { state: "unavailable", perProcess: false, items: [] },
});

function linuxProxyEndpoint(value: string): string | undefined {
  try {
    const url = new URL(value.includes("://") ? value : `http://${value}`);
    if (!/^(https?|socks[45]?[ah]?):$/.test(url.protocol)) return undefined;
    return url.host || undefined;
  } catch {
    return undefined;
  }
}

export class NetworkShieldRuntime {
  private readonly history = new NetworkEventHistory();
  private readonly historyFile: string;
  private last: NetworkPostureSnapshot;
  private connections: ConnectionSnapshot[] = [];
  private connectionsAt = 0;
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private generation = 0;
  private profile: ProfileName = "balanced";
  private listeners = new Set<(e: NetworkShieldEvent[]) => void>();
  private cost = { collections: 0, lastCollectMs: 0, maxCollectMs: 0 };
  private readonly now: () => number;

  constructor(private readonly opts: {
    baseDir: string;
    platform: NodeJS.Platform;
    sources: NetworkSources;
    flagged: () => FlaggedProcess[];
    now?: () => number;
  }) {
    this.now = opts.now ?? Date.now;
    this.historyFile = path.join(opts.baseDir, "network-shield-history.json");
    this.last = unavailable(this.now());
    try {
      if (fs.existsSync(this.historyFile)) this.history.load(JSON.parse(fs.readFileSync(this.historyFile, "utf-8")));
    } catch { /* histórico corrompido: começa vazio, não bloqueia o serviço */ }
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.schedule(0);
  }

  stop(): void {
    this.running = false;
    this.generation++;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.save();
  }

  setProfile(p: ProfileName): void { this.profile = p; if (this.timer) { clearTimeout(this.timer); this.schedule(collectIntervalMs(p)); } }
  onEvents(cb: (e: NetworkShieldEvent[]) => void): () => void { this.listeners.add(cb); return () => { this.listeners.delete(cb); }; }

  /** Ligações vindas da amostragem que o serviço já faz (nada de amostragem nova). */
  noteConnections(conns: readonly ConnectionSnapshot[]): void {
    this.connections = conns.slice(0, 2000);
    this.connectionsAt = this.now();
  }

  async collectNow(): Promise<NetworkShieldEvent[]> {
    const generation = this.generation;
    const t0 = performance.now();
    const at = this.now();
    const snap = await this.read(at);
    if (generation !== this.generation) return [];
    // A primeira recolha é a referência: não há "alteração" sem um estado anterior real.
    const changes = this.cost.collections > 0 ? diffPosture(this.last, snap) : [];
    const corr = snap.connections.state === "ok" ? correlateFlagged(snap.connections.items, this.opts.flagged(), at) : [];
    this.last = snap;
    const added = this.history.add([...changes, ...corr], at);
    const ms = performance.now() - t0;
    this.cost = { collections: this.cost.collections + 1, lastCollectMs: ms, maxCollectMs: Math.max(this.cost.maxCollectMs, ms) };
    if (added.length) { this.save(); for (const l of this.listeners) l(added); }
    return added;
  }

  getState(): NetworkShieldState {
    const s = this.last;
    return {
      coverage: networkCoverage(s),
      lastCollectedAt: this.cost.collections ? s.at : null,
      firewall: s.firewall, dns: s.dns, proxy: s.proxy,
      connections: { state: s.connections.state, perProcess: s.connections.perProcess, count: s.connections.items.length },
      events: this.history.list().slice(0, 200),
      cost: { ...this.cost },
    };
  }

  private async read(at: number): Promise<NetworkPostureSnapshot> {
    const snap = unavailable(at);
    const src = this.opts.sources;
    const safe = async <T>(f?: () => Promise<T>): Promise<T | null> => { try { return f ? await f() : null; } catch { return null; } };

    if (this.opts.platform === "win32") {
      const fw = await safe(src.firewall);
      if (fw && fw.length) snap.firewall = { state: "ok", profiles: fw, basis: "profiles" };
      const p = await safe(src.posture);
      if (p) {
        if (p.dnsOk) snap.dns = { state: "ok", servers: cleanDnsServers(p.dns ?? []) };
        const wh = parseWinHttpSettings(p.winhttp ?? null);
        if (wh) snap.proxy = { state: "ok", enabled: wh.enabled, server: wh.server };
      }
    } else if (this.opts.platform === "linux") {
      const rc = await safe(src.resolvConf);
      if (rc !== null) snap.dns = { state: "ok", servers: parseResolvConf(rc) };
      const env = src.proxyEnv?.() ?? {};
      const configured = env.https_proxy || env.HTTPS_PROXY || env.http_proxy || env.HTTP_PROXY;
      const server = configured ? linuxProxyEndpoint(configured) : undefined;
      snap.proxy = { state: "ok", enabled: !!configured, ...(server ? { server } : {}) };
      // Firewall: só o estado dos serviços systemd (sem root não se leem as regras). Nenhum ativo = indisponível.
      const fw = await safe(src.firewall);
      if (fw && fw.length) snap.firewall = { state: "ok", profiles: fw, basis: "service" };
    }
    // Ligações só contam se a amostragem do serviço for recente (dois intervalos).
    if (this.connectionsAt && at - this.connectionsAt <= 2 * collectIntervalMs(this.profile)) {
      snap.connections = { state: "ok", perProcess: this.connections.some((c) => c.processPid !== undefined), items: this.connections };
    }
    return snap;
  }

  private schedule(ms = collectIntervalMs(this.profile)) {
    const generation = this.generation;
    this.timer = setTimeout(async () => {
      this.timer = null;
      try { await this.collectNow(); } catch (err) { console.error("[NetworkShield] recolha falhou:", err); }
      if (this.running && generation === this.generation) this.schedule();
    }, ms);
    this.timer.unref?.();
  }

  private save() {
    try {
      fs.mkdirSync(path.dirname(this.historyFile), { recursive: true });
      const tmp = `${this.historyFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.history.list().reverse()), { encoding: "utf-8", mode: 0o600 });
      fs.renameSync(tmp, this.historyFile);
    } catch (err) { console.error("[NetworkShield] não foi possível guardar o histórico:", err); }
  }
}
