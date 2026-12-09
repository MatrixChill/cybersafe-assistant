/**
 * Archive Inspector: lê só os metadados das entradas (nome, tamanhos, flags).
 * Não extrai nem descomprime nada. Devolve achados estruturados que o
 * analysis.ts converte em regras e em lacunas de cobertura.
 */
export interface ArchiveEntryMeta {
  name: string;
  isDirectory: boolean;
  size: number;
  compressedSize: number;
  flags: number;
}

export type ArchiveFindingId =
  | "executable-entry"
  | "double-extension-entry"
  | "path-traversal-entry"
  | "nested-archive"
  | "encrypted-entry"
  | "compression-ratio"
  | "too-many-entries";

export interface ArchiveFinding { id: ArchiveFindingId; entry?: string }

export const ARCHIVE_EXECUTABLE_EXTENSIONS: ReadonlySet<string> = new Set([
  ".exe", ".bat", ".cmd", ".msi", ".scr", ".ps1", ".js", ".vbs", ".com",
  ".lnk", ".hta", ".jse", ".vbe", ".wsf", ".cpl", ".dll", ".jar",
]);
const ARCHIVE_EXTENSIONS: ReadonlySet<string> = new Set([".zip", ".rar", ".7z", ".iso", ".img", ".cab", ".tar", ".gz"]);
const DECOY_EXTENSIONS = new Set([".pdf", ".doc", ".docx", ".xls", ".xlsx", ".jpg", ".jpeg", ".png", ".txt", ".mp4"]);
const ENCRYPTED_FLAG = 1;

function extOf(name: string): string {
  const base = name.slice(name.lastIndexOf("/") + 1);
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(dot).toLowerCase() : "";
}

function hasDecoyDoubleExtension(name: string): boolean {
  const parts = name.slice(name.lastIndexOf("/") + 1).toLowerCase().split(".");
  if (parts.length < 3) return false;
  return DECOY_EXTENSIONS.has(`.${parts[parts.length - 2]}`) && ARCHIVE_EXECUTABLE_EXTENSIONS.has(`.${parts[parts.length - 1]}`);
}

export function inspectArchiveEntries(
  entries: readonly ArchiveEntryMeta[],
  limits: { maxEntries?: number; maxRatio?: number } = {},
): ArchiveFinding[] {
  const maxEntries = limits.maxEntries ?? 500;
  const maxRatio = limits.maxRatio ?? 1000;
  const out: ArchiveFinding[] = [];
  const seen = new Set<ArchiveFindingId>();
  const add = (id: ArchiveFindingId, entry?: string) => { if (!seen.has(id)) { seen.add(id); out.push(entry ? { id, entry } : { id }); } };
  if (entries.length > maxEntries) add("too-many-entries");
  for (const e of entries) {
    if (e.isDirectory) continue;
    const name = e.name.replace(/\\/g, "/");
    const ext = extOf(name);
    if (name.startsWith("/") || /^[a-z]:/i.test(name) || name.split("/").includes("..")) add("path-traversal-entry", name);
    if (hasDecoyDoubleExtension(name)) add("double-extension-entry", name);
    if (ARCHIVE_EXECUTABLE_EXTENSIONS.has(ext)) add("executable-entry", name);
    if (ARCHIVE_EXTENSIONS.has(ext)) add("nested-archive", name);
    if ((e.flags & ENCRYPTED_FLAG) !== 0) add("encrypted-entry", name);
    if (e.compressedSize > 0 && e.size / e.compressedSize > maxRatio) add("compression-ratio", name);
  }
  return out;
}
