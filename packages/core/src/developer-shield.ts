import { analyzeScript, type ScriptAnalysis } from "./script-analyzer.js";

/**
 * Developer Shield: inspeção estática de manifestos de pacotes antes da
 * instalação. Não corre o gestor de pacotes nem os scripts. Começa pelo npm,
 * onde os scripts de ciclo de vida correm automaticamente no `npm install`.
 */
export const NPM_INSTALL_HOOKS = ["preinstall", "install", "postinstall", "prepare"] as const;

export type ManifestFindingId =
  | "install-hook-suspicious"
  | "install-hook-network"
  | "install-hook-obfuscated"
  | "dependency-from-url"
  | "manifest-unreadable";

export interface ManifestFinding { id: ManifestFindingId; detail: string; analysis?: ScriptAnalysis }

const URL_SPEC = /^(https?:|git(\+https?|\+ssh)?:|github:|gitlab:|bitbucket:|file:)/i;

export function inspectNpmManifest(raw: string): ManifestFinding[] {
  let manifest: { scripts?: Record<string, unknown>; dependencies?: Record<string, unknown>; optionalDependencies?: Record<string, unknown> };
  try {
    manifest = JSON.parse(raw);
    if (!manifest || typeof manifest !== "object") throw new Error("not an object");
  } catch {
    return [{ id: "manifest-unreadable", detail: "package.json inválido: não foi possível avaliar os scripts de instalação." }];
  }
  const out: ManifestFinding[] = [];
  const scripts = manifest.scripts && typeof manifest.scripts === "object" ? manifest.scripts : {};
  for (const hook of NPM_INSTALL_HOOKS) {
    const body = scripts[hook];
    if (typeof body !== "string") continue;
    const analysis = analyzeScript(body, "shell");
    const ids = new Set(analysis.signals.map((s) => s.id));
    if (analysis.combinations.length > 0 || ids.has("credential-store-access") || ids.has("persistence")) {
      out.push({ id: "install-hook-suspicious", detail: `${hook}: ${analysis.signals.map((s) => s.id).join(", ")}`, analysis });
    } else if (ids.has("download-cradle")) {
      out.push({ id: "install-hook-network", detail: `${hook} descarrega conteúdo durante a instalação`, analysis });
    } else if (ids.has("encoded-command") || ids.has("long-base64-blob") || ids.has("char-code-obfuscation") || /\bnode\s+-e\b/.test(body) && body.length > 300) {
      out.push({ id: "install-hook-obfuscated", detail: `${hook} contém código inline ofuscado ou extenso`, analysis });
    }
  }
  for (const group of [manifest.dependencies, manifest.optionalDependencies]) {
    if (!group || typeof group !== "object") continue;
    for (const [name, spec] of Object.entries(group)) {
      if (typeof spec === "string" && URL_SPEC.test(spec)) out.push({ id: "dependency-from-url", detail: `${name} vem de ${spec.split(/[?#]/)[0].slice(0, 120)}` });
    }
  }
  return out;
}
