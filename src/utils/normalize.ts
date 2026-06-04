/**
 * Normalisasi teks untuk pengecekan kata terlarang agar tahan terhadap
 * upaya bypass umum: huruf besar/kecil, leetspeak (4nj1ng), spasi sisip (a n j i n g),
 * dan karakter berulang (anjiiing).
 */

const LEET_MAP: Record<string, string> = {
  "0": "o",
  "1": "i",
  "2": "z",
  "3": "e",
  "4": "a",
  "5": "s",
  "6": "g",
  "7": "t",
  "8": "b",
  "9": "g",
  "@": "a",
  $: "s",
  "!": "i",
  "|": "i",
};

/** Versi ringan: lowercase + ganti leet, untuk teks utuh (mempertahankan spasi antar kata). */
export function normalizeText(input: string): string {
  let s = input.toLowerCase();
  s = s.replace(/[0-9@$!|]/g, (c) => LEET_MAP[c] ?? c);
  return s;
}

/**
 * Versi agresif untuk satu kata terlarang ATAU untuk mencocokkan:
 * buang semua karakter non-huruf, sehingga "a.n-j i n g" => "anjing".
 * Huruf berulang dikompres jadi maksimal dua ("anjiiing" => "anjiing"),
 * lalu dibuat juga varian tanpa pengulangan saat mencocokkan.
 */
export function normalizeForToxic(input: string): string {
  const replaced = input
    .toLowerCase()
    .replace(/[0-9@$!|]/g, (c) => LEET_MAP[c] ?? c)
    .replace(/[^a-z]/g, ""); // buang spasi, tanda baca, emoji, dll.
  return collapseRepeats(replaced);
}

/** Kompres huruf yang berulang lebih dari 2 kali jadi 1 (aaaa -> a). */
function collapseRepeats(s: string): string {
  return s.replace(/(.)\1+/g, "$1");
}

/**
 * Cek apakah teks mengandung salah satu kata terlarang.
 * Strategi: normalisasi agresif kedua sisi lalu cek substring.
 * Mengembalikan kata yang terdeteksi (raw-normalized) atau null.
 */
export function findToxicMatch(text: string, normalizedWords: string[]): string | null {
  if (normalizedWords.length === 0) return null;
  const haystack = normalizeForToxic(text);
  if (!haystack) return null;
  for (const word of normalizedWords) {
    if (word && haystack.includes(word)) return word;
  }
  return null;
}
