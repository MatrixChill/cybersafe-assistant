// Proxy da conta do utilizador no Windows (WinINET, HKCU). O serviço corre como
// LocalSystem e não vê o HKCU da sessão, por isso a leitura é feita aqui, no
// processo principal, que corre na conta do utilizador. Só leitura: nunca altera
// a configuração. Sem rede e sem texto dependente da língua: o `reg query`
// imprime nomes e tipos de valores que não são traduzidos.
import { execFile } from "node:child_process";
import path from "node:path";

export interface UserProxy {
  state: "ok" | "unavailable" | "not-applicable";
  enabled: boolean;
  server?: string;
  autoConfigUrl?: string;
}

const KEY = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings";

/** Lê a saída de `reg query <KEY>` e devolve o proxy da conta. */
export function parseRegQuery(out: string): UserProxy {
  const values = new Map<string, { type: string; data: string }>();
  for (const line of out.split(/\r?\n/)) {
    const m = /^\s{2,}(\S(?:.*?\S)?)\s{2,}(REG_[A-Z_]+)\s{2,}(.*?)\s*$/.exec(line) ?? /^\s{2,}(\S(?:.*?\S)?)\s{2,}(REG_[A-Z_]+)\s*$/.exec(line);
    if (m) values.set(m[1].toLowerCase(), { type: m[2], data: m[3] ?? "" });
  }
  if (values.size === 0) return { state: "unavailable", enabled: false };
  const enableRaw = values.get("proxyenable");
  const enabled = enableRaw?.type === "REG_DWORD" && Number.parseInt(enableRaw.data, 16) === 1;
  const server = values.get("proxyserver")?.data.trim() || undefined;
  const autoConfigUrl = values.get("autoconfigurl")?.data.trim() || undefined;
  return {
    state: "ok",
    enabled: enabled || autoConfigUrl !== undefined,
    ...(enabled && server ? { server } : {}),
    ...(autoConfigUrl ? { autoConfigUrl } : {}),
  };
}

type Exec = (file: string, args: string[], cb: (err: Error | null, out: string) => void) => void;
const defaultExec: Exec = (file, args, cb) =>
  execFile(file, args, { timeout: 5000, windowsHide: true, encoding: "utf8" }, (err, out) => cb(err, String(out)));

export function readUserProxy(platform: NodeJS.Platform = process.platform, exec: Exec = defaultExec): Promise<UserProxy> {
  if (platform !== "win32") return Promise.resolve({ state: "not-applicable", enabled: false });
  const reg = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "reg.exe");
  return new Promise((resolve) => {
    exec(reg, ["query", KEY], (err, out) => resolve(err ? { state: "unavailable", enabled: false } : parseRegQuery(out)));
  });
}

export interface UserProxyEvent {
  at: number;
  kind: "proxy-enabled" | "proxy-changed" | "proxy-disabled";
  severity: "info" | "warning";
  summary: string;
}

const target = (p: UserProxy) => p.server ?? p.autoConfigUrl ?? "";

/**
 * Compara leituras sucessivas do proxy da conta e produz eventos de mudança.
 * A primeira leitura válida é só referência; leituras indisponíveis não geram
 * eventos nem apagam a referência (não se inventam mudanças). Fica em memória:
 * só observa enquanto a app pede o estado.
 */
export function createUserProxyWatcher(limit = 50) {
  let last: UserProxy | null = null;
  const events: UserProxyEvent[] = [];
  return {
    observe(p: UserProxy, at = Date.now()): UserProxyEvent[] {
      if (p.state !== "ok") return events.slice();
      const prev = last;
      last = p;
      if (!prev) return events.slice();
      let e: UserProxyEvent | null = null;
      if (!prev.enabled && p.enabled) {
        e = { at, kind: "proxy-enabled", severity: "warning", summary: `Foi ativado um proxy na sua conta${p.server ? ` (${p.server})` : ""}${p.autoConfigUrl ? " com configuração automática" : ""}. Se não foi você, verifique.` };
      } else if (prev.enabled && !p.enabled) {
        e = { at, kind: "proxy-disabled", severity: "info", summary: "O proxy da sua conta foi desativado." };
      } else if (p.enabled && target(prev) !== target(p)) {
        e = { at, kind: "proxy-changed", severity: "warning", summary: `O proxy da sua conta mudou para ${target(p) || "outro destino"}.` };
      }
      if (e) { events.push(e); if (events.length > limit) events.shift(); }
      return events.slice();
    },
  };
}
