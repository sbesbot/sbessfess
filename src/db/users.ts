import { db } from "./index.js";

export interface UserRow {
  id: number;
  username: string | null;
  first_name: string | null;
  started_at: number;
  is_blocked: number;
  is_banned: number;
  premium_until: number | null;
  last_seen_at: number;
}

const upsertStmt = db.prepare(`
  INSERT INTO users (id, username, first_name, started_at, last_seen_at)
  VALUES (@id, @username, @first_name, @now, @now)
  ON CONFLICT(id) DO UPDATE SET
    username     = excluded.username,
    first_name   = excluded.first_name,
    last_seen_at = excluded.last_seen_at,
    is_blocked   = 0
`);

const getStmt = db.prepare<[number]>("SELECT * FROM users WHERE id = ?");

/** Catat / perbarui user setiap kali ada interaksi. Sekaligus menandai bot tidak diblokir. */
export function touchUser(params: {
  id: number;
  username?: string | null;
  first_name?: string | null;
}): void {
  upsertStmt.run({
    id: params.id,
    username: params.username ?? null,
    first_name: params.first_name ?? null,
    now: Date.now(),
  });
}

export function getUser(id: number): UserRow | undefined {
  return getStmt.get(id) as UserRow | undefined;
}

/** Pastikan baris user ada (dipakai saat admin menambah premium/ban via ID yang belum start). */
export function ensureUser(id: number): void {
  const now = Date.now();
  db.prepare(
    `INSERT INTO users (id, started_at, last_seen_at) VALUES (?, ?, ?)
     ON CONFLICT(id) DO NOTHING`,
  ).run(id, now, now);
}

export function setBlocked(id: number, blocked: boolean): void {
  db.prepare("UPDATE users SET is_blocked = ? WHERE id = ?").run(blocked ? 1 : 0, id);
}

export function setBanned(id: number, banned: boolean): void {
  ensureUser(id);
  db.prepare("UPDATE users SET is_banned = ? WHERE id = ?").run(banned ? 1 : 0, id);
}

export function setPremiumUntil(id: number, until: number | null): void {
  ensureUser(id);
  db.prepare("UPDATE users SET premium_until = ? WHERE id = ?").run(until, id);
}

export function isPremiumActive(user: UserRow | undefined): boolean {
  return !!user?.premium_until && user.premium_until > Date.now();
}

/** Semua user yang berhak menerima broadcast (sudah start, tidak diblokir, tidak di-ban). */
export function getBroadcastTargets(): number[] {
  const rows = db
    .prepare("SELECT id FROM users WHERE is_blocked = 0 AND is_banned = 0")
    .all() as { id: number }[];
  return rows.map((r) => r.id);
}

export function listPremiumUsers(): UserRow[] {
  return db
    .prepare("SELECT * FROM users WHERE premium_until IS NOT NULL AND premium_until > ? ORDER BY premium_until DESC")
    .all(Date.now()) as UserRow[];
}

export function listBannedUsers(): UserRow[] {
  return db.prepare("SELECT * FROM users WHERE is_banned = 1 ORDER BY last_seen_at DESC").all() as UserRow[];
}

export interface UserStats {
  total: number;
  active: number;
  premium: number;
  banned: number;
}

export function getUserStats(): UserStats {
  const now = Date.now();
  const total = (db.prepare("SELECT COUNT(*) c FROM users").get() as { c: number }).c;
  const active = (db.prepare("SELECT COUNT(*) c FROM users WHERE is_blocked = 0 AND is_banned = 0").get() as { c: number }).c;
  const premium = (db.prepare("SELECT COUNT(*) c FROM users WHERE premium_until > ?").get(now) as { c: number }).c;
  const banned = (db.prepare("SELECT COUNT(*) c FROM users WHERE is_banned = 1").get() as { c: number }).c;
  return { total, active, premium, banned };
}
