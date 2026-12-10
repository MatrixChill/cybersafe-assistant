import type { NetworkShieldEvent, NetworkShieldState } from "@cybersafe/shared-types";

export type Tone = "ok" | "info" | "warning" | "danger" | "muted";

const MISSING_LABEL: Record<NetworkShieldState["coverage"]["missing"][number], string> = {
  firewall: "estado do firewall",
  dns: "servidores DNS",
  proxy: "proxy",
  connections: "ligações ativas",
  "connections-per-process": "a que programa pertence cada ligação",
};

export function coverageText(s: NetworkShieldState | null, serviceConnected: boolean | null): { title: string; detail: string; tone: Tone } {
  if (!serviceConnected || !s) return { title: "Sem ligação ao serviço", detail: "O estado da rede é lido pelo serviço do CyberSafe, que não está a responder.", tone: "muted" };
  if (s.lastCollectedAt === null) return { title: "Ainda sem leitura", detail: "A primeira leitura do estado da rede acontece pouco depois de o serviço arrancar.", tone: "muted" };
  if (s.coverage.state === "complete") return { title: "Cobertura completa", detail: "Firewall, DNS, proxy e ligações por programa estão a ser lidos.", tone: "ok" };
  const what = s.coverage.missing.map((m) => MISSING_LABEL[m]).join(", ");
  if (s.coverage.state === "unavailable") return { title: "Sem dados de rede", detail: `Não foi possível ler: ${what}.`, tone: "warning" };
  return { title: "Cobertura parcial", detail: `Sem acesso a: ${what}. O resto está a ser lido normalmente.`, tone: "warning" };
}

export function networkShieldMatrixContext(state: NetworkShieldState | null, serviceConnected: boolean | null) {
  const coverage = coverageText(state, serviceConnected);
  if (!serviceConnected || !state || state.lastCollectedAt === null) return coverage;
  const count = state.events.length;
  const records = count === 1 ? "1 registo apresentado" : `${count} registos apresentados`;
  return {
    title: coverage.title,
    detail: `${coverage.detail} Há ${records}. Uma alteração de rede, por si só, não permite confirmar um ataque.`,
  };
}

export function firewallSummary(s: NetworkShieldState): { text: string; tone: Tone } {
  if (s.firewall.state !== "ok") return { text: "Indisponível", tone: "muted" };
  if (s.firewall.basis === "service") {
    // Linux sem root: só se sabe que o serviço está ativo, não que regras estão carregadas.
    const names = s.firewall.profiles.map((p) => p.name).join(", ");
    return { text: `Serviço ativo (${names}); regras não verificadas sem privilégios`, tone: "info" };
  }
  const off = s.firewall.profiles.filter((p) => !p.enabled).map((p) => p.name);
  if (off.length === 0) return { text: "Ligado em todos os perfis", tone: "ok" };
  return { text: `Desligado em: ${off.join(", ")}`, tone: "warning" };
}

export function proxySummary(s: NetworkShieldState): { text: string; tone: Tone } {
  if (s.proxy.state !== "ok") return { text: "Indisponível", tone: "muted" };
  if (!s.proxy.enabled) return { text: "Ligação direta, sem proxy", tone: "ok" };
  return { text: `Proxy em ${s.proxy.server ?? s.proxy.autoConfigUrl ?? "destino desconhecido"}`, tone: "info" };
}

/** Proxy da conta (Windows). null quando não se aplica e a linha não deve aparecer. */
export function userProxySummary(s: NetworkShieldState): { text: string; tone: Tone } | null {
  const u = s.userProxy;
  if (!u || u.state === "not-applicable") return null;
  if (u.state !== "ok") return { text: "Indisponível", tone: "muted" };
  if (!u.enabled) return { text: "Sem proxy", tone: "ok" };
  if (u.autoConfigUrl) return { text: `Configuração automática em ${u.autoConfigUrl}`, tone: "info" };
  return { text: `Proxy em ${u.server ?? "destino desconhecido"}`, tone: "info" };
}

export type NsNotifyFrom = "warning" | "watch" | "off";
export const NS_NOTIFY_KEY = "cybersafe.networkShield.notifyFrom";
export const eventKey = (e: NetworkShieldEvent) => `${e.at}|${e.kind}|${e.summary}`;

/**
 * Eventos que merecem notificação: só os novos (fora de `seen`) e só a partir da
 * gravidade escolhida. Marca-os em `seen` para não notificar duas vezes.
 */
export function eventsToNotify(events: readonly NetworkShieldEvent[], seen: Set<string>, from: NsNotifyFrom): NetworkShieldEvent[] {
  const out: NetworkShieldEvent[] = [];
  for (const e of events) {
    const k = eventKey(e);
    if (seen.has(k)) continue;
    seen.add(k);
    if (from === "off") continue;
    if (e.severity === "warning" || (from === "watch" && e.severity === "watch")) out.push(e);
  }
  return out;
}

export const SEVERITY_META: Record<NetworkShieldEvent["severity"], { label: string; tone: Tone }> = {
  info: { label: "Informação", tone: "info" },
  watch: { label: "A acompanhar", tone: "warning" },
  warning: { label: "Atenção", tone: "danger" },
};

export function eventAdvice(e: NetworkShieldEvent): string {
  switch (e.kind) {
    case "firewall-profile-off": return "Se não foi você a desligar, volte a ligar o firewall nas definições do Windows e procure o programa que o alterou.";
    case "dns-changed": return "Mudanças de DNS são normais ao trocar de rede. Se a rede é a mesma e não mudou nada, confirme no router ou nas definições de rede.";
    case "proxy-enabled":
    case "proxy-changed": return "Um proxy que não instalou pode desviar a navegação. Confirme se foi uma VPN, um programa de empresa ou outro software que conhece.";
    case "flagged-process-connection": return "Este programa já tinha acedido a credenciais. Analise-o na Análise de Segurança e, se não o reconhecer, termine-o.";
    default: return "";
  }
}
