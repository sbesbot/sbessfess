/** Helper waktu. Limit memakai rolling window 24 jam (lihat db/menfess.ts). */

export const WINDOW_MS = 24 * 60 * 60 * 1000;

/** Format durasi (ms) jadi teks ramah: "3 jam 12 menit". */
export function formatDuration(ms: number): string {
  if (ms <= 0) return "0 detik";
  const totalMin = Math.ceil(ms / 60000);
  const hours = Math.floor(totalMin / 60);
  const minutes = totalMin % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} jam`);
  if (minutes > 0) parts.push(`${minutes} menit`);
  return parts.length ? parts.join(" ") : "kurang dari 1 menit";
}

/** Format epoch ms ke tanggal/jam WIB (Asia/Jakarta). */
export function formatWIB(epochMs: number): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(epochMs)) + " WIB";
}

/** Sisa waktu sampai kuota tertua dalam window kedaluwarsa (kuota bertambah lagi). */
export function timeUntilReset(oldestInWindow: number | null): number {
  if (oldestInWindow === null) return 0;
  const resetAt = oldestInWindow + WINDOW_MS;
  return Math.max(0, resetAt - Date.now());
}
