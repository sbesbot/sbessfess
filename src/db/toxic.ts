import { db } from "./index.js";
import { normalizeForToxic } from "../utils/normalize.js";

export interface ToxicRow {
  word: string; // ternormalisasi
  raw: string; // bentuk asli
  created_at: number;
}

/** Tambah kata terlarang. Mengembalikan false jika sudah ada. */
export function addToxicWord(raw: string): boolean {
  const word = normalizeForToxic(raw);
  if (!word) return false;
  const info = db
    .prepare("INSERT OR IGNORE INTO toxic_words (word, raw, created_at) VALUES (?, ?, ?)")
    .run(word, raw.trim(), Date.now());
  return info.changes > 0;
}

/** Hapus berdasarkan bentuk ternormalisasi. */
export function removeToxicWord(normalized: string): boolean {
  const info = db.prepare("DELETE FROM toxic_words WHERE word = ?").run(normalized);
  return info.changes > 0;
}

export function listToxicWords(): ToxicRow[] {
  return db.prepare("SELECT * FROM toxic_words ORDER BY raw COLLATE NOCASE").all() as ToxicRow[];
}

let cache: string[] | null = null;

export function invalidateToxicCache(): void {
  cache = null;
}

/** Daftar kata ternormalisasi (di-cache untuk pengecekan cepat tiap menfess). */
export function getToxicNormalizedList(): string[] {
  if (cache === null) {
    cache = (db.prepare("SELECT word FROM toxic_words").all() as { word: string }[]).map((r) => r.word);
  }
  return cache;
}
