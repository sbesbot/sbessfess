import { db } from "./index.js";
import { getSetting, setSetting } from "./settings.js";

export interface CategoryRow {
  tag: string; // hashtag tanpa # (mis. "sbes"), case dipertahankan
  label: string; // teks tombol (mis. "Menfess Bebas")
  position: number;
  created_at: number;
}

/** Bersihkan input jadi tag hashtag valid: huruf/angka/underscore (case dipertahankan). */
export function sanitizeTag(raw: string): string {
  return raw
    .trim()
    .replace(/^#/, "")
    .replace(/[\s#]+/g, "_")
    .replace(/[^a-zA-Z0-9_]/g, "")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 30);
}

/** Tambah hashtag dengan label & tag eksplisit. Mengembalikan false jika tag kosong/sudah ada. */
export function addCategory(label: string, tagRaw: string): boolean {
  const tag = sanitizeTag(tagRaw);
  if (!tag) return false;
  const cleanLabel = label.trim().slice(0, 40) || tag;
  const maxPos = (db.prepare("SELECT COALESCE(MAX(position), 0) m FROM categories").get() as { m: number }).m;
  const info = db
    .prepare("INSERT OR IGNORE INTO categories (tag, label, position, created_at) VALUES (?, ?, ?, ?)")
    .run(tag, cleanLabel, maxPos + 1, Date.now());
  return info.changes > 0;
}

export function removeCategory(tag: string): boolean {
  const info = db.prepare("DELETE FROM categories WHERE tag = ?").run(tag);
  return info.changes > 0;
}

export function listCategories(): CategoryRow[] {
  return db.prepare("SELECT * FROM categories ORDER BY position, created_at").all() as CategoryRow[];
}

export function getCategory(tag: string): CategoryRow | undefined {
  return db.prepare("SELECT * FROM categories WHERE tag = ?").get(tag) as CategoryRow | undefined;
}

export function countCategories(): number {
  return (db.prepare("SELECT COUNT(*) c FROM categories").get() as { c: number }).c;
}

/** Hashtag bawaan — menfess bebas memakai satu hashtag wajib. */
const DEFAULT_CATEGORIES: { label: string; tag: string }[] = [{ label: "Menfess Bebas", tag: "sbes" }];

/**
 * Seed hashtag bawaan. `categories_seeded` menyimpan daftar tag yang PERNAH di-seed,
 * jadi tiap default cuma ditambahkan sekali seumur hidup.
 */
export function seedCategories(): void {
  const raw = getSetting("categories_seeded");
  const seeded = new Set<string>();
  if (raw && raw !== "0" && raw !== "1") raw.split(",").filter(Boolean).forEach((t) => seeded.add(t));

  const tx = db.transaction(() => {
    for (const c of DEFAULT_CATEGORIES) {
      if (!seeded.has(c.tag)) {
        addCategory(c.label, c.tag);
        seeded.add(c.tag);
      }
    }
    setSetting("categories_seeded", [...seeded].join(","));
  });
  tx();
}
