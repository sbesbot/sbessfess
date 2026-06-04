import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === "") {
    throw new Error(`[config] Variabel environment "${name}" wajib diisi. Salin .env.example jadi .env lalu isi.`);
  }
  return value.trim();
}

function parseAdminIds(raw: string): number[] {
  const ids = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => Number(s));
  if (ids.some((n) => !Number.isInteger(n))) {
    throw new Error(`[config] ADMIN_IDS harus berisi angka dipisah koma. Dapat: "${raw}"`);
  }
  if (ids.length === 0) {
    throw new Error("[config] ADMIN_IDS minimal satu ID.");
  }
  return ids;
}

/**
 * CHANNEL_ID bisa berupa "@username" atau ID numerik "-100...".
 * grammY menerima string @username atau number untuk chat_id.
 */
function parseChannelId(raw: string): string | number {
  const trimmed = raw.trim();
  if (trimmed.startsWith("@")) return trimmed;
  const asNumber = Number(trimmed);
  if (Number.isInteger(asNumber)) return asNumber;
  // Fallback: biarkan sebagai string (mis. "namachannel" tanpa @ -> tambahkan @)
  return trimmed.startsWith("-") ? trimmed : `@${trimmed}`;
}

const adminIds = parseAdminIds(required("ADMIN_IDS"));

const logChatRaw = process.env.LOG_CHAT_ID?.trim();
const logChatId: string | number =
  logChatRaw && logChatRaw !== ""
    ? Number.isInteger(Number(logChatRaw))
      ? Number(logChatRaw)
      : logChatRaw
    : adminIds[0]!; // default: DM admin pertama

export const config = {
  botToken: required("BOT_TOKEN"),
  channelId: parseChannelId(required("CHANNEL_ID")),
  adminIds,
  logChatId,
  databasePath: process.env.DATABASE_PATH?.trim() || "./data/bot.db",
} as const;

export function isAdmin(userId: number | undefined): boolean {
  return userId !== undefined && config.adminIds.includes(userId);
}

/**
 * Bangun URL ke sebuah pesan di channel (untuk tombol "Lihat Menfess").
 * - Channel publik (@username): https://t.me/<username>/<msgId> (bisa dibuka siapa saja).
 * - Channel privat (-100...):   https://t.me/c/<id>/<msgId> (hanya untuk member).
 */
export function channelMessageLink(messageId: number | null): string | null {
  if (messageId == null) return null;
  const id = config.channelId;
  if (typeof id === "string" && id.startsWith("@")) {
    return `https://t.me/${id.slice(1)}/${messageId}`;
  }
  if (typeof id === "number") {
    const s = String(id);
    if (s.startsWith("-100")) return `https://t.me/c/${s.slice(4)}/${messageId}`;
  }
  return null;
}

/** Link ke komentar tertentu pada sebuah post channel (buka panel komentar di komentar itu). */
export function channelCommentLink(postId: number, commentId: number): string | null {
  const base = channelMessageLink(postId);
  return base ? `${base}?comment=${commentId}` : null;
}
