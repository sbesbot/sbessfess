/** Escape teks untuk parse_mode HTML (dipakai saat menyisipkan teks user/username ke pesan bot). */
export function esc(text: string | null | undefined): string {
  if (!text) return "";
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
