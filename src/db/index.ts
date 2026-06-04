import Database from "better-sqlite3";
import { dirname } from "node:path";
import { mkdirSync } from "node:fs";
import { config } from "../config.js";

// Pastikan folder database ada
mkdirSync(dirname(config.databasePath), { recursive: true });

export const db = new Database(config.databasePath);

// WAL mode: aman untuk baca/tulis bersamaan, performa lebih baik
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

/**
 * Skema dibuat sekali (idempotent). Untuk perubahan skema ke depan,
 * tambahkan blok ALTER TABLE yang dibungkus try/catch atau migrasi versi.
 */
export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id            INTEGER PRIMARY KEY,        -- Telegram user id
      username      TEXT,
      first_name    TEXT,
      started_at    INTEGER NOT NULL,           -- epoch ms saat pertama /start
      is_blocked    INTEGER NOT NULL DEFAULT 0, -- 1 = user memblokir bot
      is_banned     INTEGER NOT NULL DEFAULT 0, -- 1 = di-ban admin
      premium_until INTEGER,                    -- epoch ms; NULL = bukan premium
      last_seen_at  INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS menfess_log (
      id                    INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id               INTEGER NOT NULL,
      type                  TEXT NOT NULL,      -- 'text' | 'media'
      content_hash          TEXT,               -- untuk deteksi duplikat
      channel_message_id    INTEGER,            -- pesan pertama di channel (untuk hapus & link)
      discussion_message_id INTEGER,            -- id thread di grup diskusi (untuk notif komentar)
      created_at            INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_menfess_user_time ON menfess_log (user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_menfess_user_type_time ON menfess_log (user_id, type, created_at);

    CREATE TABLE IF NOT EXISTS toxic_words (
      word       TEXT PRIMARY KEY,              -- disimpan dalam bentuk ternormalisasi
      raw        TEXT NOT NULL,                 -- bentuk asli yang diketik admin
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS force_sub_channels (
      chat_id     TEXT PRIMARY KEY,             -- @username atau -100...
      title       TEXT,
      invite_link TEXT,
      created_at  INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      tag        TEXT PRIMARY KEY,              -- kata hashtag tanpa # (mis. "curhat")
      label      TEXT NOT NULL,                 -- teks tombol (mis. "Curhat")
      position   INTEGER NOT NULL DEFAULT 0,    -- urutan tampil
      created_at INTEGER NOT NULL
    );
  `);

  // Migrasi: tambah kolom untuk DB lama yang belum punya discussion_message_id.
  try {
    db.exec("ALTER TABLE menfess_log ADD COLUMN discussion_message_id INTEGER");
  } catch {
    /* kolom sudah ada — abaikan */
  }
  db.exec("CREATE INDEX IF NOT EXISTS idx_menfess_discussion ON menfess_log (discussion_message_id)");
}

// Penting: skema harus dibuat SEBELUM repo lain (yang meng-import db ini)
// menyiapkan prepared statement di tingkat modul. ESM mengevaluasi modul ini
// lebih dulu, jadi memanggil initSchema() di sini menjamin tabel sudah ada.
initSchema();
