// Estados de investigação do Centro de Investigação, por conta.
//
// Guarda só o que a pessoa decidiu sobre um incidente (estado e nota curta),
// nunca o conteúdo do incidente: esse vem dos registos locais do serviço.
// - Isolamento: todas as consultas filtram por userId, que vem da sessão
//   autenticada e nunca do pedido.
// - Consultas parametrizadas: nenhum valor do pedido entra no texto SQL.
// - Retenção: 180 dias e no máximo 2000 estados por conta.
import { getDb } from "./db.js";

export const INVESTIGATION_STATUSES = ["new", "investigating", "resolved", "false-positive"] as const;
export type InvestigationStatus = (typeof INVESTIGATION_STATUSES)[number];
export const RETENTION_DAYS = 180;
export const MAX_PER_USER = 2000;
export const MAX_NOTE = 500;

// Chaves produzidas pelo núcleo (sha:, proc:, threat:, quarantine:, scan:, as:, ns:). Nada de caminhos.
const KEY_RE = /^(sha:[0-9a-f]{64}|proc:\d{1,10}@[0-9A-Za-z:.+\-TZ]{1,40}|(threat|quarantine|scan|as|ns):[0-9A-Za-z:._@\-]{1,120})$/;

const db = getDb();
db.exec(`
  CREATE TABLE IF NOT EXISTS investigation_status (
    userId TEXT NOT NULL,
    incidentKey TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('new','investigating','resolved','false-positive')),
    note TEXT NOT NULL DEFAULT '',
    updatedAt INTEGER NOT NULL,
    PRIMARY KEY (userId, incidentKey)
  );
  CREATE INDEX IF NOT EXISTS idx_investigation_status_conta ON investigation_status (userId, updatedAt);
`);

const selectAll = db.prepare("SELECT incidentKey AS key, status, note, updatedAt FROM investigation_status WHERE userId = ? AND updatedAt >= ? ORDER BY updatedAt DESC LIMIT ?");
const upsert = db.prepare(`INSERT INTO investigation_status (userId, incidentKey, status, note, updatedAt) VALUES (?, ?, ?, ?, ?)
  ON CONFLICT(userId, incidentKey) DO UPDATE SET status = excluded.status, note = excluded.note, updatedAt = excluded.updatedAt`);
const purgeOld = db.prepare("DELETE FROM investigation_status WHERE updatedAt < ?");
const trimUser = db.prepare(`DELETE FROM investigation_status WHERE userId = ? AND incidentKey NOT IN (
  SELECT incidentKey FROM investigation_status WHERE userId = ? ORDER BY updatedAt DESC LIMIT ?)`);
const deleteUser = db.prepare("DELETE FROM investigation_status WHERE userId = ?");

export type ValidationResult = { ok: true; key: string; status: InvestigationStatus; note: string } | { ok: false; message: string };

export function validateStatusBody(body: unknown): ValidationResult {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, message: "Pedido inválido." };
  const { key, status, note, ...extra } = body as Record<string, unknown>;
  if (Object.keys(extra).length) return { ok: false, message: "Campos não reconhecidos." };
  if (typeof key !== "string" || !KEY_RE.test(key)) return { ok: false, message: "Identificador de incidente inválido." };
  if (typeof status !== "string" || !(INVESTIGATION_STATUSES as readonly string[]).includes(status)) return { ok: false, message: "Estado inválido." };
  if (note !== undefined && typeof note !== "string") return { ok: false, message: "Nota inválida." };
  const clean = (note ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  if (clean.length > MAX_NOTE) return { ok: false, message: `A nota tem mais de ${MAX_NOTE} caracteres.` };
  return { ok: true, key, status: status as InvestigationStatus, note: clean };
}

const cutoff = (now: number) => now - RETENTION_DAYS * 86_400_000;

export function listStatuses(userId: string, now = Date.now()) {
  return selectAll.all(userId, cutoff(now), MAX_PER_USER) as { key: string; status: InvestigationStatus; note: string; updatedAt: number }[];
}

export function setStatus(userId: string, v: { key: string; status: InvestigationStatus; note: string }, now = Date.now()) {
  db.transaction(() => {
    upsert.run(userId, v.key, v.status, v.note, now);
    purgeOld.run(cutoff(now));
    trimUser.run(userId, userId, MAX_PER_USER);
  })();
}

export function clearStatuses(userId: string): number {
  return deleteUser.run(userId).changes;
}
