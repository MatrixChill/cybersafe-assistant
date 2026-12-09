/**
 * Script Analyzer: análise estática de texto de scripts (PowerShell, JS/JScript,
 * VBScript, batch e shell). Não executa nada. Cada sinal sozinho é fraco;
 * as combinações (descarregar e executar, desativar proteção) é que pesam.
 */
export type ScriptLanguage = "powershell" | "javascript" | "vbscript" | "batch" | "shell" | "unknown";

export type ScriptSignalId =
  | "encoded-command"
  | "download-cradle"
  | "dynamic-execution"
  | "hidden-window"
  | "defender-tamper"
  | "amsi-bypass"
  | "persistence"
  | "credential-store-access"
  | "char-code-obfuscation"
  | "long-base64-blob"
  | "shell-object-exec"
  | "pipe-to-shell";

export interface ScriptSignal { id: ScriptSignalId; weight: number; evidence: string }

export interface ScriptAnalysis {
  language: ScriptLanguage;
  signals: ScriptSignal[];
  combinations: Array<"download-and-execute" | "protection-tamper" | "obfuscated-execution">;
  score: number;
  /** Texto descodificado de -EncodedCommand, analisado uma única vez. */
  decodedLayers: number;
}

const EXT_LANGUAGE: Record<string, ScriptLanguage> = {
  ".ps1": "powershell", ".psm1": "powershell", ".psd1": "powershell",
  ".js": "javascript", ".jse": "javascript", ".mjs": "javascript", ".hta": "javascript",
  ".vbs": "vbscript", ".vbe": "vbscript", ".wsf": "vbscript",
  ".bat": "batch", ".cmd": "batch",
  ".sh": "shell", ".bash": "shell",
};

const RULES: Array<{ id: ScriptSignalId; weight: number; re: RegExp }> = [
  { id: "download-cradle", weight: 15, re: /(Net\.WebClient|DownloadString|DownloadFile|DownloadData|Invoke-WebRequest|\biwr\b|Start-BitsTransfer|MSXML2\.(Server)?XMLHTTP|WinHttp\.WinHttpRequest|bitsadmin\s+\/transfer|certutil(\.exe)?\s+-urlcache|\b(curl|wget)\s+[^|\n]*https?:\/\/)/i },
  { id: "dynamic-execution", weight: 10, re: /(\bIEX\b|Invoke-Expression|\beval\s*\(|new\s+Function\s*\(|ExecuteGlobal|\bExecute\s*\(|\[ScriptBlock\]::Create)/i },
  { id: "hidden-window", weight: 5, re: /(-w(indowstyle)?\s+h(idden)?\b|\.Run\s*\([^)]*,\s*0\s*[,)])/i },
  { id: "defender-tamper", weight: 35, re: /(Set-MpPreference\s+[^\n]*-Disable\w+|Add-MpPreference\s+[^\n]*-Exclusion\w+|DisableAntiSpyware|DisableRealtimeMonitoring)/i },
  { id: "amsi-bypass", weight: 40, re: /(AmsiUtils|amsiInitFailed|AmsiScanBuffer)/i },
  { id: "persistence", weight: 15, re: /(CurrentVersion\\Run(Once)?\b|schtasks(\.exe)?\s+\/create|New-ScheduledTask|Register-ScheduledTask|crontab\s+-|\/etc\/systemd\/system\/|Startup\\)/i },
  { id: "credential-store-access", weight: 30, re: /(\\Login Data\b|\\Local State\b|\\Cookies\b|logins\.json|key4\.db|wallet\.dat|\\Exodus\\|\\Electrum\\|Telegram Desktop\\tdata)/i },
  { id: "shell-object-exec", weight: 10, re: /(WScript\.Shell|Shell\.Application|ActiveXObject\s*\(\s*["']WScript)/i },
  { id: "pipe-to-shell", weight: 20, re: /\b(curl|wget)\b[^\n|]*\|\s*(sudo\s+)?(ba)?sh\b/i },
];

export function scriptLanguageForExtension(ext: string): ScriptLanguage {
  return EXT_LANGUAGE[ext.toLowerCase()] ?? "unknown";
}

export function decodeEncodedCommand(text: string): string | undefined {
  const m = text.match(/-e(?:nc(?:odedcommand)?|c)?\s+([A-Za-z0-9+/=]{16,})/i);
  if (!m) return undefined;
  try {
    const decoded = Buffer.from(m[1], "base64").toString("utf16le");
    // PowerShell -EncodedCommand é UTF-16LE: texto válido tem quase só ASCII imprimível.
    const printable = decoded.replace(/[^\x20-\x7e\r\n\t]/g, "").length;
    return decoded.length > 0 && printable / decoded.length > 0.9 ? decoded : undefined;
  } catch {
    return undefined;
  }
}

function collect(text: string, out: Map<ScriptSignalId, ScriptSignal>): void {
  for (const rule of RULES) {
    if (out.has(rule.id)) continue;
    const m = text.match(rule.re);
    if (m) out.set(rule.id, { id: rule.id, weight: rule.weight, evidence: m[0].slice(0, 80) });
  }
  const charCodes = text.match(/\[char\]\s*\d{2,3}|String\.fromCharCode|Chr[W]?\s*\(\s*\d+/gi)?.length ?? 0;
  if (charCodes >= 20 && !out.has("char-code-obfuscation")) out.set("char-code-obfuscation", { id: "char-code-obfuscation", weight: 10, evidence: `${charCodes} conversões de código de carácter` });
  const blob = text.match(/[A-Za-z0-9+/]{400,}={0,2}/);
  if (blob && !out.has("long-base64-blob")) out.set("long-base64-blob", { id: "long-base64-blob", weight: 5, evidence: `${blob[0].length} caracteres base64` });
}

export function analyzeScript(text: string, language: ScriptLanguage = "unknown"): ScriptAnalysis {
  const sample = text.length > 2 * 1024 * 1024 ? text.slice(0, 2 * 1024 * 1024) : text;
  const signals = new Map<ScriptSignalId, ScriptSignal>();
  collect(sample, signals);
  let decodedLayers = 0;
  const decoded = decodeEncodedCommand(sample);
  if (decoded !== undefined) {
    signals.set("encoded-command", { id: "encoded-command", weight: 10, evidence: "-EncodedCommand descodificado" });
    decodedLayers = 1;
    collect(decoded, signals);
  }
  const has = (id: ScriptSignalId) => signals.has(id);
  const combinations: ScriptAnalysis["combinations"] = [];
  if ((has("download-cradle") && (has("dynamic-execution") || has("shell-object-exec"))) || has("pipe-to-shell")) combinations.push("download-and-execute");
  if (has("defender-tamper") || has("amsi-bypass")) combinations.push("protection-tamper");
  if ((has("encoded-command") || has("char-code-obfuscation") || has("long-base64-blob")) && (has("dynamic-execution") || has("download-cradle"))) combinations.push("obfuscated-execution");
  const list = [...signals.values()].sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id));
  const score = Math.min(100, list.reduce((s, x) => s + x.weight, 0) + combinations.length * 15);
  return { language, signals: list, combinations, score, decodedLayers };
}
