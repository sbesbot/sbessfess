import { createHash } from "node:crypto";
import { normalizeForToxic } from "./normalize.js";

/** Hash konten teks untuk deteksi duplikat (mengabaikan beda kapital/spasi/leet). */
export function hashText(text: string): string {
  return createHash("sha1").update(normalizeForToxic(text)).digest("hex");
}

/** Hash konten media: gabungan file_unique_id + caption ternormalisasi. */
export function hashMedia(fileUniqueIds: string[], caption: string): string {
  const base = fileUniqueIds.slice().sort().join("|") + "::" + normalizeForToxic(caption);
  return createHash("sha1").update(base).digest("hex");
}
