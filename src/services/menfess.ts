import type { Api } from "grammy";
import { InlineKeyboard, GrammyError } from "grammy";
import { config } from "../config.js";
import { getBoolSetting, getNumberSetting, getCategoryMode } from "../db/settings.js";
import { getToxicNormalizedList } from "../db/toxic.js";
import { listCategories } from "../db/categories.js";
import { getUser, isPremiumActive, type UserRow } from "../db/users.js";
import {
  countInWindow,
  hasRecentDuplicate,
  lastMenfessAt,
  logMenfess,
  oldestInWindow,
} from "../db/menfess.js";
import { findToxicMatch } from "../utils/normalize.js";
import { containsLink, containsUsername } from "../utils/filters.js";
import { hashText, hashMedia } from "../utils/hash.js";
import { timeUntilReset } from "../utils/time.js";
import { esc } from "../utils/html.js";
import type { MenfessPayload, MenfessType } from "../types.js";

export type RejectReason =
  | "empty"
  | "no_hashtag"
  | "wrong_hashtag"
  | "too_long"
  | "toxic"
  | "link"
  | "username"
  | "duplicate"
  | "cooldown"
  | "limit"
  | "media_disabled"
  | "post_failed";

export interface ContentReject {
  reason: RejectReason;
  detail?: string;
}

export type SubmitResult =
  | { ok: true; type: MenfessType; unlimited: boolean; remaining: number | null; channelMessageId: number | null }
  | { ok: false; reason: RejectReason; detail?: string };

/** Ekstrak semua hashtag (#kata) dari teks → daftar tag tanpa #. */
function extractHashtags(text: string): string[] {
  const out: string[] = [];
  const re = /#([A-Za-z0-9_]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) out.push(m[1]!);
  return out;
}

/** Apakah hashtag format diwajibkan saat ini (mode bukan "off" & ada hashtag). */
export function hashtagRequired(): boolean {
  return getCategoryMode() !== "off" && listCategories().length > 0;
}

/** Tag hashtag valid yang dipakai di teks (case-insensitive), atau null. */
export function matchedCategoryTag(text: string): string | null {
  const cats = listCategories();
  if (!cats.length) return null;
  const present = extractHashtags(text).map((h) => h.toLowerCase());
  return cats.find((c) => present.includes(c.tag.toLowerCase()))?.tag ?? null;
}

/** Panduan hashtag yang ditampilkan ke user (di /start, prompt kirim, & saat ditolak). */
export function buildHashtagGuide(): string {
  const cats = listCategories();
  if (cats.length === 0) return "";
  const lines = cats.map((c) => `• <code>#${esc(c.tag)}</code> — ${esc(c.label)}`).join("\n");
  const example = `#${cats[0]!.tag}`;
  return (
    "🏷 <b>Wajib pakai hashtag</b> untuk sbesfess:\n" +
    lines +
    `\n\nTulis hashtag-nya di dalam pesan kamu. Contoh:\n<i>"Tulisan menfess kamu... ${example}"</i>\n` +
    "Untuk foto/video, tulis hashtag di caption."
  );
}

/**
 * Validasi berbasis KONTEN: media on, kosong, hashtag wajib, batas karakter,
 * kata terlarang, link, @username, duplikat. Null bila lolos.
 */
export function validateContent(p: MenfessPayload): ContentReject | null {
  const charLimit = getNumberSetting("char_limit");
  const text = p.text ?? "";

  if (p.type === "media" && !getBoolSetting("media_enabled")) return { reason: "media_disabled" };
  if (p.type === "text" && text.trim() === "") return { reason: "empty" };
  if (text.length > charLimit) return { reason: "too_long", detail: `${text.length}/${charLimit}` };

  // Hashtag format wajib
  if (hashtagRequired()) {
    const present = extractHashtags(text);
    if (present.length === 0) return { reason: "no_hashtag" };
    if (!matchedCategoryTag(text)) return { reason: "wrong_hashtag" };
  }

  if (text && findToxicMatch(text, getToxicNormalizedList())) return { reason: "toxic" };
  if (text && getBoolSetting("block_links") && containsLink(text)) return { reason: "link" };
  if (text && getBoolSetting("block_username") && containsUsername(text)) return { reason: "username" };

  const hash = p.type === "text" ? hashText(text) : hashMedia(p.fileUniqueIds, text);
  if (getBoolSetting("antispam_duplicate") && hasRecentDuplicate(p.userId, hash)) {
    return { reason: "duplicate" };
  }
  return null;
}

/**
 * Validasi penuh (konten + cooldown + limit) lalu posting anonim ke channel.
 * Hashtag sudah ada di teks user, jadi cukup copy apa adanya.
 */
export async function submitMenfess(api: Api, p: MenfessPayload): Promise<SubmitResult> {
  const text = p.text ?? "";

  // 1) Validasi konten
  const contentReject = validateContent(p);
  if (contentReject) return { ok: false, ...contentReject };

  // 2) Cooldown antar-kirim
  const cooldown = getNumberSetting("cooldown_seconds");
  const last = lastMenfessAt(p.userId);
  if (cooldown > 0 && last && Date.now() - last < cooldown * 1000) {
    const remain = Math.ceil((cooldown * 1000 - (Date.now() - last)) / 1000);
    return { ok: false, reason: "cooldown", detail: String(remain) };
  }

  // 3) Limit harian (rolling 24 jam) — premium aktif = unlimited
  const user: UserRow | undefined = getUser(p.userId);
  const premium = isPremiumActive(user);
  if (!premium) {
    const limit = getNumberSetting(p.type === "text" ? "daily_text_limit" : "daily_media_limit");
    if (countInWindow(p.userId, p.type) >= limit) {
      return { ok: false, reason: "limit", detail: String(timeUntilReset(oldestInWindow(p.userId, p.type))) };
    }
  }

  // 4) Posting anonim ke channel (copy apa adanya)
  let channelMessageId: number | null = null;
  try {
    if (p.messageIds.length <= 1) {
      const res = await api.copyMessage(config.channelId, p.fromChatId, p.messageIds[0]!);
      channelMessageId = res.message_id;
    } else {
      const res = await api.copyMessages(config.channelId, p.fromChatId, p.messageIds);
      channelMessageId = res[0]?.message_id ?? null;
    }
  } catch (err) {
    console.error("[menfess] gagal posting ke channel:", err);
    return { ok: false, reason: "post_failed", detail: err instanceof GrammyError ? err.description : undefined };
  }

  // 5) Catat log
  const hash = p.type === "text" ? hashText(text) : hashMedia(p.fileUniqueIds, text);
  logMenfess({ userId: p.userId, type: p.type, contentHash: hash, channelMessageId });

  // 6) Log moderasi (tombol Hapus & Ban)
  void sendModerationLog(api, p, channelMessageId, matchedCategoryTag(text));

  let remaining: number | null = null;
  if (!premium) {
    const limit = getNumberSetting(p.type === "text" ? "daily_text_limit" : "daily_media_limit");
    remaining = Math.max(0, limit - countInWindow(p.userId, p.type));
  }
  return { ok: true, type: p.type, unlimited: premium, remaining, channelMessageId };
}

/** Kirim info pengirim + tombol moderasi ke LOG_CHAT_ID (default DM admin pertama). */
async function sendModerationLog(
  api: Api,
  p: MenfessPayload,
  channelMessageId: number | null,
  category: string | null,
): Promise<void> {
  if (!getBoolSetting("log_enabled")) return;
  try {
    if (p.messageIds.length <= 1) {
      await api.copyMessage(config.logChatId, p.fromChatId, p.messageIds[0]!);
    } else {
      await api.copyMessages(config.logChatId, p.fromChatId, p.messageIds);
    }

    const uname = p.senderUsername ? `@${p.senderUsername}` : "(tanpa username)";
    const info =
      `🛡 <b>Log Menfess</b>\n` +
      `Pengirim: ${esc(p.senderName)} ${esc(uname)}\n` +
      `ID: <code>${p.userId}</code>\n` +
      `Tipe: ${p.type === "text" ? "Teks" : "Media"}` +
      (category ? `\nHashtag: #${esc(category)}` : "");

    const kb = new InlineKeyboard();
    if (channelMessageId !== null) kb.text("🗑 Hapus dari Channel", `mod:del:${channelMessageId}`);
    kb.text("🔨 Ban Pengirim", `mod:ban:${p.userId}`);

    await api.sendMessage(config.logChatId, info, { parse_mode: "HTML", reply_markup: kb });
  } catch (err) {
    console.warn("[menfess] gagal kirim log moderasi:", (err as Error).message);
  }
}

/** Info kuota lengkap untuk ditampilkan di fitur Status & konfirmasi. */
export interface QuotaInfo {
  premium: boolean;
  premiumUntil: number | null;
  text: { used: number; limit: number; remaining: number; resetMs: number };
  media: { used: number; limit: number; remaining: number; resetMs: number };
}

export function getQuotaInfo(userId: number): QuotaInfo {
  const user = getUser(userId);
  const premium = isPremiumActive(user);

  const textLimit = getNumberSetting("daily_text_limit");
  const mediaLimit = getNumberSetting("daily_media_limit");
  const textUsed = countInWindow(userId, "text");
  const mediaUsed = countInWindow(userId, "media");

  return {
    premium,
    premiumUntil: user?.premium_until ?? null,
    text: {
      used: textUsed,
      limit: textLimit,
      remaining: Math.max(0, textLimit - textUsed),
      resetMs: timeUntilReset(oldestInWindow(userId, "text")),
    },
    media: {
      used: mediaUsed,
      limit: mediaLimit,
      remaining: Math.max(0, mediaLimit - mediaUsed),
      resetMs: timeUntilReset(oldestInWindow(userId, "media")),
    },
  };
}
