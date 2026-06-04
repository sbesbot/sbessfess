import { db } from "./index.js";

export type MenfessType = "text" | "media";

const insertStmt = db.prepare(`
  INSERT INTO menfess_log (user_id, type, content_hash, channel_message_id, created_at)
  VALUES (?, ?, ?, ?, ?)
`);

export function logMenfess(params: {
  userId: number;
  type: MenfessType;
  contentHash: string | null;
  channelMessageId: number | null;
}): number {
  const info = insertStmt.run(
    params.userId,
    params.type,
    params.contentHash,
    params.channelMessageId,
    Date.now(),
  );
  return Number(info.lastInsertRowid);
}

/** Tautkan postingan channel ke thread grup diskusi (saat auto-forward diterima). */
export function linkDiscussionThread(channelMessageId: number, discussionMessageId: number): void {
  db.prepare(
    "UPDATE menfess_log SET discussion_message_id = ? WHERE channel_message_id = ? AND discussion_message_id IS NULL",
  ).run(discussionMessageId, channelMessageId);
}

/** Cari pengirim menfess berdasarkan thread komentar di grup diskusi. */
export function findSenderByThread(
  discussionMessageId: number,
): { user_id: number; channel_message_id: number } | undefined {
  return db
    .prepare(
      "SELECT user_id, channel_message_id FROM menfess_log WHERE discussion_message_id = ? ORDER BY id DESC LIMIT 1",
    )
    .get(discussionMessageId) as { user_id: number; channel_message_id: number } | undefined;
}

const WINDOW_MS = 24 * 60 * 60 * 1000; // rolling 24 jam

/** Jumlah menfess tipe tertentu dalam 24 jam terakhir (untuk limit harian). */
export function countInWindow(userId: number, type: MenfessType): number {
  const since = Date.now() - WINDOW_MS;
  const row = db
    .prepare("SELECT COUNT(*) c FROM menfess_log WHERE user_id = ? AND type = ? AND created_at > ?")
    .get(userId, type, since) as { c: number };
  return row.c;
}

/** Waktu (epoch ms) menfess tertua dalam window — dipakai untuk hitung kapan kuota reset. */
export function oldestInWindow(userId: number, type: MenfessType): number | null {
  const since = Date.now() - WINDOW_MS;
  const row = db
    .prepare(
      "SELECT MIN(created_at) m FROM menfess_log WHERE user_id = ? AND type = ? AND created_at > ?",
    )
    .get(userId, type, since) as { m: number | null };
  return row.m;
}

/** Waktu menfess terakhir (untuk cooldown antar-kirim). */
export function lastMenfessAt(userId: number): number | null {
  const row = db
    .prepare("SELECT MAX(created_at) m FROM menfess_log WHERE user_id = ?")
    .get(userId) as { m: number | null };
  return row.m;
}

/** Cek duplikat: hash sama dari user yang sama dalam 24 jam terakhir. */
export function hasRecentDuplicate(userId: number, contentHash: string): boolean {
  const since = Date.now() - WINDOW_MS;
  const row = db
    .prepare(
      "SELECT 1 FROM menfess_log WHERE user_id = ? AND content_hash = ? AND created_at > ? LIMIT 1",
    )
    .get(userId, contentHash, since);
  return row !== undefined;
}

/** Berapa menfess tayang dalam 24 jam terakhir (statistik admin). */
export function countMenfessToday(): { text: number; media: number; total: number } {
  const since = Date.now() - WINDOW_MS;
  const text = (db.prepare("SELECT COUNT(*) c FROM menfess_log WHERE type='text' AND created_at > ?").get(since) as { c: number }).c;
  const media = (db.prepare("SELECT COUNT(*) c FROM menfess_log WHERE type='media' AND created_at > ?").get(since) as { c: number }).c;
  return { text, media, total: text + media };
}

export function totalMenfess(): number {
  return (db.prepare("SELECT COUNT(*) c FROM menfess_log").get() as { c: number }).c;
}
