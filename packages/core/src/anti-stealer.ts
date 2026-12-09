import type { EngineEvidence } from "./correlation.js";
import { decodeEncodedCommand, type ScriptLanguage } from "./script-analyzer.js";

/**
 * Anti-Stealer: deteção defensiva de roubo de credenciais e sessões.
 *
 * Não lê nem guarda o conteúdo de credenciais: trabalha só com caminhos,
 * identidade do processo e a sequência de eventos (ler, copiar, comprimir,
 * ligar à rede). Um único acesso nunca basta para acusar um processo; o dono
 * legítimo de um armazenamento (o próprio browser, o gestor de palavras-passe)
 * não gera achados ao usar os seus próprios ficheiros.
 */

export type CredentialCategory =
  | "browser-passwords"
  | "browser-cookies"
  | "browser-master-key"
  | "crypto-wallet"
  | "messenger-session"
  | "password-vault"
  | "developer-secrets"
  | "ftp-client";

interface TargetRule { category: CredentialCategory; re: RegExp; owners: RegExp }

// Caminhos normalizados para "/" e minúsculas antes de comparar.
// `owners` são os executáveis que usam estes ficheiros no dia a dia.
const BROWSERS = /(^|\/)(chrome|msedge|brave|opera|opera_gx|vivaldi|chromium|firefox|librewolf|waterfox|thunderbird|google-chrome|microsoft-edge)(\.exe)?$/;
const TARGETS: TargetRule[] = [
  { category: "browser-passwords", re: /\/(login data|login data for account)$|\/logins\.json$|\/key4\.db$|\/signons\.sqlite$/, owners: BROWSERS },
  { category: "browser-cookies", re: /\/(network\/)?cookies$|\/cookies\.sqlite$/, owners: BROWSERS },
  { category: "browser-master-key", re: /\/(user data|chromium|google-chrome|brave-browser[^/]*|microsoft-edge)\/local state$/, owners: BROWSERS },
  {
    category: "crypto-wallet",
    re: /\/wallet\.dat$|\/(exodus|electrum|atomic|armory|coinomi|guarda)\/|\/local extension settings\/(nkbihfbeogaeaoehlefnkodbefgpgknn|bfnaelmomeimhlpmgjnjophhpkkoljpa|hnfanknocfeofbddgcijnmhnfnkdnaad|fhbohimaelbohpjbbldcngcnapndodjp)\//,
    owners: /(^|\/)(exodus|electrum[^/]*|atomic wallet|bitcoin-qt|bitcoind|armory|coinomi|guarda)(\.exe)?$|(^|\/)(chrome|msedge|brave|opera|vivaldi|chromium|firefox)(\.exe)?$/,
  },
  {
    category: "messenger-session",
    re: /\/telegram desktop\/tdata\/|\/\.local\/share\/telegramdesktop\/tdata\/|\/(discord|discordcanary|discordptb)\/local storage\/leveldb\/|\/signal\/(sql|config\.json)/,
    owners: /(^|\/)(telegram|discord|discordcanary|discordptb|signal)(\.exe)?$/,
  },
  { category: "password-vault", re: /\.kdbx$|\/bitwarden\/data\.json$|\/1password\/data\//, owners: /(^|\/)(keepass[^/]*|keepassxc|bitwarden|1password)(\.exe)?$/ },
  {
    category: "developer-secrets",
    re: /\/\.ssh\/id_[a-z0-9]+$|\/\.aws\/credentials$|\/\.azure\/(accesstokens\.json|msal_token_cache)|\/\.config\/gcloud\/(credentials\.db|access_tokens\.db)$|\/\.git-credentials$|\/\.docker\/config\.json$|\/\.npmrc$|\/\.kube\/config$/,
    owners: /(^|\/)(ssh|ssh-agent|ssh-add|scp|sftp|git|git-remote-https|aws|az|gcloud|docker|kubectl|npm|node|code|pageant|putty)(\.exe)?$/,
  },
  { category: "ftp-client", re: /\/filezilla\/(recentservers|sitemanager)\.xml$|\/winscp\.ini$/, owners: /(^|\/)(filezilla|winscp)(\.exe)?$/ },
];

const norm = (p: string) => p.replace(/\\/g, "/").toLowerCase();

/** Diz se um caminho pertence a um armazenamento de credenciais ou sessões. */
export function classifyCredentialPath(path: string): CredentialCategory | null {
  const p = norm(path);
  return TARGETS.find((t) => t.re.test(p))?.category ?? null;
}

/** O processo é o dono habitual daquele armazenamento (o browser a ler o seu próprio perfil)? */
export function isOwnerAccess(category: CredentialCategory, processPath: string): boolean {
  const rule = TARGETS.find((t) => t.category === category);
  return !!rule && rule.owners.test(norm(processPath));
}

// Pastas de onde é invulgar correr software instalado de forma normal.
const UNUSUAL_ORIGIN = /\/(appdata\/local\/temp|temp|tmp|downloads|appdata\/roaming\/[^/]+\.exe$|users\/public|programdata\/[^/]+\.exe$|dev\/shm|var\/tmp)\//;
// Destinos de exfiltração usados com frequência por stealers. Não são maliciosos por si:
// só contam quando aparecem depois de acesso a credenciais.
const EXFIL_HOST = /(^|\.)(discord(app)?\.com|api\.telegram\.org|pastebin\.com|transfer\.sh|file\.io|anonfiles\.com|gofile\.io|ngrok(-free)?\.(io|app))$/i;

export interface StealerEvent {
  /** Milissegundos; só a ordem e a distância entre eventos importam. */
  at: number;
  pid: number;
  processPath: string;
  /** O processo tem assinatura válida de um editor conhecido (quando a plataforma o permite saber). */
  signed?: boolean;
  kind: "file-read" | "file-copy" | "archive-create" | "network-connect" | "persistence";
  target?: string;
  /** Para network-connect: nome do anfitrião, se conhecido. */
  host?: string;
  /** Para network-connect: bytes enviados, se conhecidos. */
  bytesOut?: number;
}

export type StealerVerdict = "none" | "watch" | "suspicious" | "likely-stealer";

export interface StealerFinding {
  pid: number;
  processPath: string;
  verdict: StealerVerdict;
  score: number;
  categories: CredentialCategory[];
  reasons: string[];
  evidence: EngineEvidence[];
}

const LABEL: Record<CredentialCategory, string> = {
  "browser-passwords": "palavras-passe guardadas no browser",
  "browser-cookies": "cookies de sessão do browser",
  "browser-master-key": "chave que cifra os dados do browser",
  "crypto-wallet": "carteira de criptomoedas",
  "messenger-session": "sessão de mensagens (Telegram, Discord, Signal)",
  "password-vault": "cofre de palavras-passe",
  "developer-secrets": "chaves SSH, cloud ou de registos de pacotes",
  "ftp-client": "credenciais de cliente FTP",
};

/**
 * Avalia uma janela de eventos por processo. Pontuação aditiva com limites:
 * nenhum sinal isolado leva a "likely-stealer".
 */
export function assessStealerActivity(events: readonly StealerEvent[], options: { windowMs?: number } = {}): StealerFinding[] {
  const windowMs = options.windowMs ?? 10 * 60_000;
  const byPid = new Map<number, StealerEvent[]>();
  for (const e of [...events].sort((a, b) => a.at - b.at)) {
    const list = byPid.get(e.pid) ?? [];
    list.push(e);
    byPid.set(e.pid, list);
  }
  const out: StealerFinding[] = [];
  for (const [pid, list] of byPid) {
    const proc = list[0].processPath;
    const signed = list.some((e) => e.signed);
    const foreign = new Map<CredentialCategory, number>(); // categoria -> primeiro acesso
    let copied = 0;
    for (const e of list) {
      if ((e.kind !== "file-read" && e.kind !== "file-copy") || !e.target) continue;
      const cat = classifyCredentialPath(e.target);
      if (!cat || isOwnerAccess(cat, proc)) continue;
      if (!foreign.has(cat)) foreign.set(cat, e.at);
      if (e.kind === "file-copy") copied++;
    }
    if (foreign.size === 0) continue;
    const firstAccess = Math.min(...foreign.values());
    const after = (k: StealerEvent["kind"]) => list.filter((e) => e.kind === k && e.at >= firstAccess && e.at - firstAccess <= windowMs);
    const archives = after("archive-create");
    const nets = after("network-connect");
    const exfilNets = nets.filter((e) => e.host && EXFIL_HOST.test(e.host));
    const persist = list.some((e) => e.kind === "persistence");
    const unusual = UNUSUAL_ORIGIN.test(norm(proc));

    const reasons: string[] = [];
    let score = 0;
    const cats = [...foreign.keys()];
    score += Math.min(45, cats.length * 15);
    reasons.push(`Acedeu a ${cats.length === 1 ? "um armazenamento" : `${cats.length} armazenamentos`} que não são seus: ${cats.map((c) => LABEL[c]).join("; ")}.`);
    if (cats.includes("browser-master-key") && (cats.includes("browser-passwords") || cats.includes("browser-cookies"))) {
      score += 15; reasons.push("Leu a chave do browser e os dados que ela cifra: é o necessário para os decifrar fora do browser.");
    }
    if (copied > 0) { score += 10; reasons.push(`Copiou ${copied} ficheiro(s) de credenciais para outro sítio.`); }
    if (archives.length) { score += 15; reasons.push("Criou um arquivo comprimido pouco depois do acesso."); }
    if (exfilNets.length) { score += 25; reasons.push(`Ligou-se a um serviço usado com frequência para exfiltração (${exfilNets[0].host}).`); }
    else if (nets.some((e) => (e.bytesOut ?? 0) > 64 * 1024)) { score += 15; reasons.push("Enviou dados para a rede pouco depois do acesso."); }
    if (persist) { score += 10; reasons.push("Tentou ficar a correr no arranque do sistema."); }
    if (unusual) { score += 10; reasons.push("Corre a partir de uma pasta temporária ou de transferências."); }
    if (signed) { score -= 20; reasons.push("Tem assinatura digital válida, o que baixa o peso dos restantes sinais."); }
    score = Math.max(0, Math.min(100, score));

    // Sem nenhuma ação depois do acesso, um único armazenamento fica só em observação.
    const acted = copied > 0 || archives.length > 0 || nets.length > 0 || persist;
    let verdict: StealerVerdict = score >= 70 && acted ? "likely-stealer" : score >= 40 && acted ? "suspicious" : "watch";
    if (signed && verdict === "likely-stealer" && !exfilNets.length) verdict = "suspicious";

    const evidence: EngineEvidence[] = [{ engine: "behavior", strength: verdict === "likely-stealer" ? "strong" : "weak", label: `Anti-Stealer: ${cats.map((c) => LABEL[c]).join(", ")}` }];
    out.push({ pid, processPath: proc, verdict, score, categories: cats, reasons, evidence });
  }
  return out.sort((a, b) => b.score - a.score);
}

export interface StaticStealerResult {
  categories: CredentialCategory[];
  exfiltration: boolean;
  /** "credential-exfiltration": o mesmo script lê credenciais e envia dados para fora. */
  combination: "credential-exfiltration" | null;
  evidence: EngineEvidence[];
}

const STATIC_EXFIL = /(discord(app)?\.com\/api\/webhooks|api\.telegram\.org\/bot|UploadFile|UploadData|UploadString|Invoke-RestMethod[^\n]*-Method\s+Post|curl[^\n]*(-F|--data|-d|-T)\s|requests\.post\(|fetch\([^)]*method:\s*["']POST)/i;
// Versões com barra invertida e com barra normal dos mesmos marcadores, para scripts Windows e Unix.
const STATIC_TARGETS: Array<[CredentialCategory, RegExp]> = [
  ["browser-passwords", /Login Data\b|logins\.json|key4\.db/i],
  ["browser-cookies", /[\\/](Network[\\/])?Cookies\b|cookies\.sqlite/i],
  ["browser-master-key", /Local State\b|encrypted_key/i],
  ["crypto-wallet", /wallet\.dat|[\\/](Exodus|Electrum)[\\/]|nkbihfbeogaeaoehlefnkodbefgpgknn/i],
  ["messenger-session", /tdata\b|discord[\\/]Local Storage/i],
  ["developer-secrets", /\.ssh[\\/]id_|\.aws[\\/]credentials|\.git-credentials/i],
  ["ftp-client", /FileZilla[\\/](recentservers|sitemanager)\.xml/i],
];

/** Análise estática de um script: reutiliza a descodificação do Script Analyzer e procura alvos e saída de dados. */
export function staticStealerIndicators(text: string, language: ScriptLanguage = "unknown"): StaticStealerResult {
  void language; // reservado para regras por linguagem; os marcadores atuais valem para todas
  const sample = text.length > 2 * 1024 * 1024 ? text.slice(0, 2 * 1024 * 1024) : text;
  const decoded = [sample, decodeEncodedCommand(sample) ?? ""].join("\n");
  const categories = STATIC_TARGETS.filter(([, re]) => re.test(decoded)).map(([c]) => c);
  const exfiltration = STATIC_EXFIL.test(decoded);
  const combination = categories.length > 0 && exfiltration ? "credential-exfiltration" : null;
  const evidence: EngineEvidence[] = [];
  if (combination) evidence.push({ engine: "heuristic", strength: "strong", label: "Script lê credenciais e envia dados para fora" });
  else if (categories.length) evidence.push({ engine: "heuristic", strength: "weak", label: `Script refere ${categories.map((c) => LABEL[c]).join(", ")}` });
  return { categories, exfiltration, combination, evidence };
}
