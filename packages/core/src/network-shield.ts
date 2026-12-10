// Network Shield passivo: lê o estado da rede (firewall, DNS, proxy, ligações por
// processo), deteta alterações e cruza ligações com processos que o Anti-Stealer
// já sinalizou. Só lê configuração e metadados de ligação; nunca o conteúdo das
// comunicações, nunca sonda equipamentos externos e nunca altera definições.
import type { ConnectionSnapshot } from "@cybersafe/shared-types";

export type NetSourceState = "ok" | "unavailable";

export interface NetworkPostureSnapshot {
  at: number;
  /** basis: "profiles" = perfis efetivos do Windows; "service" = só o serviço systemd ativo (regras não verificadas sem root). */
  firewall: { state: NetSourceState; profiles: { name: string; enabled: boolean }[]; basis?: "profiles" | "service" };
  dns: { state: NetSourceState; servers: string[] };
  proxy: { state: NetSourceState; enabled: boolean; server?: string; autoConfigUrl?: string };
  connections: { state: NetSourceState; perProcess: boolean; items: readonly ConnectionSnapshot[] };
}

export type NetworkEventKind =
  | "firewall-profile-off" | "firewall-profile-on"
  | "dns-changed"
  | "proxy-enabled" | "proxy-changed" | "proxy-disabled"
  | "flagged-process-connection";

export interface NetworkShieldEvent {
  at: number;
  kind: NetworkEventKind;
  severity: "info" | "watch" | "warning";
  summary: string;
  /** Identidade PID+arranque do Anti-Stealer, quando a ligação foi atribuída a um processo sinalizado. */
  processIdentity?: string;
}

export interface NetworkCoverage {
  state: "complete" | "partial" | "unavailable";
  /** Fontes que não foi possível ler nesta recolha, para mostrar ao utilizador. */
  missing: ("firewall" | "dns" | "proxy" | "connections" | "connections-per-process")[];
}

export function networkCoverage(s: NetworkPostureSnapshot): NetworkCoverage {
  const missing: NetworkCoverage["missing"] = [];
  if (s.firewall.state !== "ok") missing.push("firewall");
  if (s.dns.state !== "ok") missing.push("dns");
  if (s.proxy.state !== "ok") missing.push("proxy");
  if (s.connections.state !== "ok") missing.push("connections");
  else if (!s.connections.perProcess) missing.push("connections-per-process");
  const state = missing.length === 0 ? "complete" : missing.length >= 4 ? "unavailable" : "partial";
  return { state, missing };
}

const norm = (xs: readonly string[]) => [...new Set(xs.map((x) => x.trim().toLowerCase()).filter(Boolean))].sort();

/** Alterações entre duas recolhas. Uma fonte indisponível em qualquer das duas não gera eventos (não se inventa mudança). */
export function diffPosture(prev: NetworkPostureSnapshot, next: NetworkPostureSnapshot): NetworkShieldEvent[] {
  const out: NetworkShieldEvent[] = [];
  const at = next.at;
  if (prev.firewall.state === "ok" && next.firewall.state === "ok") {
    const before = new Map(prev.firewall.profiles.map((p) => [p.name.toLowerCase(), p.enabled]));
    for (const p of next.firewall.profiles) {
      const was = before.get(p.name.toLowerCase());
      if (was === true && !p.enabled) out.push({ at, kind: "firewall-profile-off", severity: "warning", summary: `O perfil ${p.name} do firewall foi desligado.` });
      if (was === false && p.enabled) out.push({ at, kind: "firewall-profile-on", severity: "info", summary: `O perfil ${p.name} do firewall foi ligado.` });
    }
  }
  if (prev.dns.state === "ok" && next.dns.state === "ok") {
    const a = norm(prev.dns.servers), b = norm(next.dns.servers);
    if (a.join(",") !== b.join(",")) {
      out.push({ at, kind: "dns-changed", severity: "watch", summary: `Os servidores DNS mudaram: ${a.join(", ") || "nenhum"} → ${b.join(", ") || "nenhum"}.` });
    }
  }
  if (prev.proxy.state === "ok" && next.proxy.state === "ok") {
    const key = (p: NetworkPostureSnapshot["proxy"]) => `${p.server ?? ""}|${p.autoConfigUrl ?? ""}`.toLowerCase();
    if (!prev.proxy.enabled && next.proxy.enabled) {
      out.push({ at, kind: "proxy-enabled", severity: "warning", summary: `Foi ativado um proxy${next.proxy.server ? ` (${next.proxy.server})` : ""}${next.proxy.autoConfigUrl ? " com configuração automática" : ""}. Se não foi você, verifique.` });
    } else if (prev.proxy.enabled && !next.proxy.enabled) {
      out.push({ at, kind: "proxy-disabled", severity: "info", summary: "O proxy foi desativado." });
    } else if (prev.proxy.enabled && next.proxy.enabled && key(prev.proxy) !== key(next.proxy)) {
      out.push({ at, kind: "proxy-changed", severity: "warning", summary: `O proxy mudou para ${next.proxy.server ?? next.proxy.autoConfigUrl ?? "outro destino"}.` });
    }
  }
  return out;
}

export interface FlaggedProcess {
  pid: number;
  identity: string;
  processPath: string;
  verdict: "suspicious" | "likely-stealer";
  /** Quando o Anti-Stealer viu este processo pela última vez. */
  lastSeenAt: number;
}

const base = (p: string) => (p.split(/[\\/]/).pop() ?? "").toLowerCase();

/**
 * Ligações de processos sinalizados. As ligações só trazem PID e nome, sem hora de
 * arranque, por isso exige-se PID igual, mesmo nome de executável e ligação dentro
 * da janela em que o processo foi visto. Sem as três coisas, não se atribui: um PID
 * reutilizado por outro programa não herda a suspeita.
 */
export function correlateFlagged(
  conns: readonly ConnectionSnapshot[],
  flagged: readonly FlaggedProcess[],
  at: number,
  windowMs = 10 * 60_000,
): NetworkShieldEvent[] {
  const byPid = new Map(flagged.map((f) => [f.pid, f]));
  const seen = new Set<string>();
  const out: NetworkShieldEvent[] = [];
  for (const c of conns) {
    if (c.direction !== "outbound" || c.processPid === undefined) continue;
    const f = byPid.get(c.processPid);
    if (!f || !c.processName) continue;
    const cn = c.processName.toLowerCase();
    const fn = base(f.processPath);
    if (cn !== fn && `${cn}.exe` !== fn) continue;
    if (Math.abs(at - f.lastSeenAt) > windowMs) continue;
    const dest = c.domain ?? c.remoteAddress;
    const k = `${f.identity}|${dest}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({
      at, kind: "flagged-process-connection", severity: f.verdict === "likely-stealer" ? "warning" : "watch",
      summary: `${base(f.processPath)}, sinalizado pelo Anti-Stealer, ligou-se a ${dest}${c.remotePort ? `:${c.remotePort}` : ""}.`,
      processIdentity: f.identity,
    });
  }
  return out;
}

/** Histórico limitado em número e idade. Eventos repetidos (mesmo tipo e texto) dentro de uma hora contam uma vez. */
export class NetworkEventHistory {
  private items: NetworkShieldEvent[] = [];
  constructor(private readonly max = 500, private readonly maxAgeMs = 30 * 86_400_000) {}
  add(events: readonly NetworkShieldEvent[], now: number): NetworkShieldEvent[] {
    const added: NetworkShieldEvent[] = [];
    for (const e of events) {
      const dup = this.items.some((x) => x.kind === e.kind && x.summary === e.summary && e.at - x.at < 3_600_000);
      if (dup) continue;
      this.items.push(e);
      added.push(e);
    }
    const cutoff = now - this.maxAgeMs;
    this.items = this.items.filter((e) => e.at >= cutoff).slice(-this.max);
    return added;
  }
  list(): NetworkShieldEvent[] { return [...this.items].reverse(); }
  load(items: unknown): void {
    if (!Array.isArray(items)) return;
    this.items = items.filter((e): e is NetworkShieldEvent =>
      !!e && typeof e === "object" && typeof (e as NetworkShieldEvent).at === "number" && typeof (e as NetworkShieldEvent).kind === "string" && typeof (e as NetworkShieldEvent).summary === "string",
    ).slice(-this.max);
  }
}

/**
 * Proxy WinHTTP da máquina, a partir do valor binário `WinHttpSettings`:
 * [tamanho][contador][flags][len][proxy][len][bypass]. Flag 2 = proxy definido.
 * Valor ausente ou vazio = acesso direto. Formato inesperado = null (indisponível).
 */
export function parseWinHttpSettings(bytes: readonly number[] | null | undefined): { enabled: boolean; server?: string } | null {
  if (!bytes || bytes.length === 0) return { enabled: false };
  if (bytes.length < 16 || bytes.some((b) => !Number.isInteger(b) || b < 0 || b > 255)) return null;
  const u32 = (o: number) => (bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16) | (bytes[o + 3] << 24)) >>> 0;
  const flags = u32(8);
  const len = u32(12);
  if (16 + len > bytes.length || len > 2048) return null;
  const server = String.fromCharCode(...bytes.slice(16, 16 + len)).trim();
  if ((flags & 2) === 0 || !server) return { enabled: false };
  return { enabled: true, server };
}

/** Endereços que o Windows põe em adaptadores sem DNS (fec0:0:0:ffff::1-3). Não são configuração do utilizador. */
const PLACEHOLDER_DNS = /^fec0:(0:0:)?ffff::[123](%\d+)?$/i;

export function cleanDnsServers(xs: readonly unknown[]): string[] {
  return norm(xs.filter((x): x is string => typeof x === "string" && x.length <= 64 && !PLACEHOLDER_DNS.test(x.trim())));
}

/** `nameserver` de /etc/resolv.conf (Linux). Só leitura do ficheiro; não se resolve nada. */
export function parseResolvConf(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split(/\r?\n/).slice(0, 200)) {
    const m = /^\s*nameserver\s+(\S+)/.exec(line);
    if (m) out.push(m[1]);
  }
  return cleanDnsServers(out);
}

/** Gestores de firewall do Linux consultados com `systemctl is-active` (sem root). */
export const LINUX_FIREWALL_UNITS = ["firewalld", "ufw", "nftables", "iptables"] as const;

/**
 * Converte a saída de `systemctl is-active <unidades>` (uma linha por unidade, pela
 * mesma ordem) em perfis. Só reporta o que o systemd sabe: regras carregadas à mão
 * sem serviço não são vistas. Sem nenhum gestor ativo devolve null (indisponível),
 * em vez de afirmar que o firewall está desligado.
 */
export function linuxFirewallFromSystemctl(stdout: string): { name: string; enabled: boolean }[] | null {
  const lines = stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length !== LINUX_FIREWALL_UNITS.length) return null;
  const active = LINUX_FIREWALL_UNITS.filter((_, i) => lines[i] === "active");
  if (active.length === 0) return null;
  return active.map((name) => ({ name, enabled: true }));
}
