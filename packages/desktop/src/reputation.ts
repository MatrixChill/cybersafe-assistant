import fs from "node:fs";
import path from "node:path";
import type { ReputationLookup, ReputationStatus } from "@cybersafe/shared-types";
import type { SessionEncryption } from "./auth-session-store";
import { atomicWriteJsonSync } from "./atomic-json";
import { classificaMecanismoCredenciais } from "./mecanismo-credenciais";

type Configuration = { key: string; enabled: boolean; perMinute: number };
type Cacheable = Extract<ReputationLookup, { state: "known" | "unknown" }>;
const PUBLIC_BASE = "https://www.virustotal.com";
const MINUTE = 60_000;
const DAY = MINUTE * 1440;
const CACHE_TTL = 60 * MINUTE;
const EMPTY_FILE_HASH = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

function validKey(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{16,256}$/.test(value);
}
function validLimit(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 4;
}
function validConfig(value: unknown): value is Configuration {
  if (!value || typeof value !== "object") return false;
  const config = value as Partial<Configuration>;
  return validKey(config.key) && typeof config.enabled === "boolean" && validLimit(config.perMinute);
}

export function createReputationStore(userData: string, storage: SessionEncryption, platform = process.platform) {
  const directory = path.join(userData, "secrets");
  const file = path.join(directory, "virustotal.json");
  function secure() {
    try {
      return classificaMecanismoCredenciais({
        plataforma: platform,
        cifradoDisponivel: storage.isEncryptionAvailable(),
        backend: platform === "linux" ? storage.getSelectedStorageBackend?.() : undefined,
      }).nivel === "seguro";
    } catch { return false; }
  }
  function guard(target: string, directoryExpected: boolean) {
    const info = fs.lstatSync(target, { throwIfNoEntry: false });
    if (info && (info.isSymbolicLink() || (directoryExpected ? !info.isDirectory() : !info.isFile() || info.nlink !== 1))) {
      throw new Error("Armazenamento de reputação inválido.");
    }
    return info;
  }
  function check() { guard(userData, true); guard(directory, true); return guard(file, false); }
  return {
    secure,
    read(): Configuration | null {
      const info = check();
      if (!info || info.size > 4096 || !secure()) return null;
      try {
        const encoded: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
        if (typeof encoded !== "string" || !/^[A-Za-z0-9+/]+=*$/.test(encoded)) return null;
        const value: unknown = JSON.parse(storage.decryptString(Buffer.from(encoded, "base64")));
        return validConfig(value) ? value : null;
      } catch { return null; }
    },
    write(config: Configuration) {
      if (!secure() || !validConfig(config)) throw new Error("Armazenamento seguro indisponível.");
      check();
      fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
      check();
      atomicWriteJsonSync(file, storage.encryptString(JSON.stringify(config)).toString("base64"));
    },
    clear() { if (check()) fs.unlinkSync(file); },
  };
}

function count(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 10000 ? value : undefined;
}

async function readSummary(response: Response, hash: string): Promise<ReputationLookup> {
  const reader = response.body?.getReader();
  if (!reader) return { state: "invalid-response" };
  const decoder = new TextDecoder();
  let bytes = 0;
  let payload = "";
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    bytes += chunk.value.length;
    if (bytes > 1024 * 1024) {
      void reader.cancel().catch(() => undefined);
      return { state: "invalid-response" };
    }
    payload += decoder.decode(chunk.value, { stream: true });
  }
  let file: { id?: unknown; type?: unknown; attributes?: { last_analysis_stats?: Record<string, unknown>; last_analysis_date?: unknown } };
  try { file = JSON.parse(payload + decoder.decode())?.data; }
  catch { return { state: "invalid-response" }; }
  const stats = file?.attributes?.last_analysis_stats;
  if (file?.type !== "file" || file.id !== hash || !stats) return { state: "invalid-response" };
  const malicious = count(stats.malicious);
  const suspicious = count(stats.suspicious);
  const undetected = count(stats.undetected);
  const harmless = count(stats.harmless ?? 0);
  if (malicious === undefined || suspicious === undefined || undetected === undefined || harmless === undefined) {
    return { state: "invalid-response" };
  }
  const indicators = malicious + suspicious;
  const evaluated = indicators + undetected + harmless;
  if (evaluated === 0) return { state: "unknown", cached: false };
  const seconds = file.attributes?.last_analysis_date;
  const date = typeof seconds === "number" && Number.isSafeInteger(seconds) && seconds > 0 && seconds * 1000 <= Date.now()
    ? new Date(seconds * 1000).toISOString()
    : null;
  return { state: "known", indicators, evaluated, analysisDate: date, checkedAt: new Date().toISOString(), cached: false };
}

export class ReputationClient {
  private config: Configuration | null = null;
  private lifecycle = new AbortController();
  private readonly cache = new Map<string, { value: Cacheable; until: number }>();
  private readonly inFlight = new Map<string, Promise<ReputationLookup>>();
  private readonly sent: number[] = [];
  private retryAt = 0;

  constructor(private readonly request: typeof fetch = fetch, private readonly timeoutMs = 6000) {}

  configure(config: Configuration | null) {
    if (this.config?.key === config?.key && this.config?.enabled === config?.enabled && this.config?.perMinute === config?.perMinute) return;
    this.lifecycle.abort();
    this.lifecycle = new AbortController();
    this.config = config;
    this.cache.clear();
    this.inFlight.clear();
  }

  verify(consent: unknown) {
    // Hash público do ficheiro vazio. Não é obtido a partir de dados locais.
    return this.lookup(EMPTY_FILE_HASH, consent, true);
  }

  async lookup(sha256: unknown, consent: unknown, verify = false): Promise<ReputationLookup> {
    if (consent !== true || typeof sha256 !== "string" || !/^[0-9a-f]{64}$/i.test(sha256)) return { state: "invalid-request" };
    const config = this.config;
    if (!config?.enabled) return { state: "disabled" };
    const hash = sha256.toLowerCase();
    const now = Date.now();
    const cached = this.cache.get(hash);
    if (!verify && cached && cached.until > now) return { ...cached.value, cached: true };
    const waiting = this.inFlight.get(hash);
    if (waiting) return waiting;
    while (this.sent[0] !== undefined && this.sent[0] <= now - DAY) this.sent.shift();
    if (now < this.retryAt || this.sent.length >= 500 || this.sent.filter(time => time > now - MINUTE).length >= config.perMinute) {
      return { state: "rate-limited" };
    }
    this.sent.push(now);
    const signal = this.lifecycle.signal;
    const pending = this.fetchSummary(hash, config.key, signal).then(result => {
      if (signal.aborted) return { state: "disabled" } as const;
      if (result.state === "known" || result.state === "unknown") {
        this.cache.set(hash, { value: result, until: Date.now() + CACHE_TTL });
        if (this.cache.size > 128) this.cache.delete(this.cache.keys().next().value!);
      }
      return result;
    }).finally(() => { if (!signal.aborted) this.inFlight.delete(hash); });
    this.inFlight.set(hash, pending);
    return pending;
  }

  private async fetchSummary(hash: string, key: string, lifecycle: AbortSignal): Promise<ReputationLookup> {
    const timeout = AbortSignal.timeout(this.timeoutMs);
    try {
      const response = await this.request(`${PUBLIC_BASE}/api/v3/files/${hash}`, {
        method: "GET", headers: { "x-apikey": key, Accept: "application/json" },
        redirect: "error", signal: AbortSignal.any([lifecycle, timeout]),
      });
      if (response.ok) return await readSummary(response, hash);
      void response.body?.cancel().catch(() => undefined);
      if (response.status === 401 || response.status === 403) return { state: "unauthorized" };
      if (response.status === 404) return { state: "unknown", cached: false };
      if (response.status === 429) {
        const retryAfter = response.headers.get("retry-after");
        const delay = retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) * 1000 : MINUTE;
        if (!lifecycle.aborted) this.retryAt = Date.now() + Math.min(DAY, Math.max(MINUTE, delay));
        return { state: "rate-limited" };
      }
      return { state: "unavailable" };
    } catch { return { state: timeout.aborted ? "timeout" : "unavailable" }; }
  }
}

type Register = (channel: string, handler: (_event: unknown, ...args: unknown[]) => unknown) => void;
export function registerReputationIpc(handle: Register, store: ReturnType<typeof createReputationStore>, openWebPage: (url: string) => Promise<void>) {
  const client = new ReputationClient();
  function status(): ReputationStatus {
    try {
      const config = store.read();
      return { secureStorage: store.secure(), configured: config !== null, enabled: config?.enabled ?? false, perMinute: config?.perMinute ?? 4 };
    } catch { return { secureStorage: false, configured: false, enabled: false, perMinute: 4 }; }
  }
  function configureClient() {
    try { client.configure(store.read()); } catch { client.configure(null); }
  }
  handle("reputation:status", () => status());
  handle("reputation:save", (_event, key, perMinute, consent) => {
    if (!validKey(key) || !validLimit(perMinute) || consent !== true) return false;
    try { store.write({ enabled: true, key, perMinute }); configureClient(); return true; }
    catch { return false; }
  });
  handle("reputation:enable", (_event, enabled, consent) => {
    if (typeof enabled !== "boolean" || (enabled && consent !== true)) return false;
    try {
      const config = store.read();
      if (!config) return false;
      store.write({ ...config, enabled });
      configureClient();
      return true;
    } catch { return false; }
  });
  handle("reputation:clear", () => {
    client.configure(null);
    try { store.clear(); return true; } catch { return false; }
  });
  handle("reputation:verify", (_event, consent) => { configureClient(); return client.verify(consent); });
  handle("reputation:lookup", (_event, hash, consent) => { configureClient(); return client.lookup(hash, consent); });
  handle("reputation:open", (_event, target, hash) => {
    if (target === "key") return openWebPage(`${PUBLIC_BASE}/gui/my-apikey`);
    if (target === "terms") return openWebPage("https://docs.virustotal.com/reference/public-vs-premium-api");
    if (target === "report" && typeof hash === "string" && /^[0-9a-f]{64}$/i.test(hash)) {
      return openWebPage(`${PUBLIC_BASE}/gui/file/${hash.toLowerCase()}`);
    }
  });
}
