import { InlineKeyboard } from "grammy";
import type { Message } from "grammy/types";
import type { BotContext, MenfessPayload } from "../types.js";
import { channelMessageLink, isAdmin } from "../config.js";
import { getUser } from "../db/users.js";
import { getNumberSetting, getBoolSetting } from "../db/settings.js";
import { getMissingForceSubs } from "../services/forceSub.js";
import {
  submitMenfess,
  buildHashtagGuide,
  type SubmitResult,
  type RejectReason,
} from "../services/menfess.js";
import { showForceSubGate } from "./common.js";
import { formatDuration } from "../utils/time.js";

/** Nama tampilan pengirim dari ctx.from. */
function senderName(ctx: BotContext): string {
  const f = ctx.from!;
  return [f.first_name, f.last_name].filter(Boolean).join(" ") || "Tanpa Nama";
}

/** Ambil file_unique_id dari pesan media (untuk hash duplikat). */
function fileUniqueIdOf(msg: Message): string | null {
  if (msg.photo?.length) return msg.photo[msg.photo.length - 1]!.file_unique_id;
  if (msg.video) return msg.video.file_unique_id;
  if (msg.animation) return msg.animation.file_unique_id;
  if (msg.document) return msg.document.file_unique_id;
  return null;
}

/** Tipe media yang didukung untuk menfess (selain teks). */
function isSupportedMedia(msg: Message): boolean {
  return !!(msg.photo?.length || msg.video || msg.animation);
}

/** Bangun payload untuk pesan tunggal (bukan album). Null jika tipe tak didukung. */
function buildSinglePayload(ctx: BotContext): MenfessPayload | null {
  const msg = ctx.message!;
  const base = {
    userId: ctx.from!.id,
    fromChatId: ctx.chat!.id,
    messageIds: [msg.message_id],
    senderName: senderName(ctx),
    senderUsername: ctx.from!.username ?? null,
  };

  if (msg.text) {
    return { ...base, type: "text", text: msg.text, fileUniqueIds: [] };
  }
  if (isSupportedMedia(msg)) {
    const fu = fileUniqueIdOf(msg);
    return { ...base, type: "media", text: msg.caption ?? "", fileUniqueIds: fu ? [fu] : [] };
  }
  return null;
}

/** ====== Buffer album (media_group) ====== */
interface AlbumBuffer {
  ctx: BotContext;
  fromChatId: number;
  userId: number;
  senderName: string;
  senderUsername: string | null;
  messageIds: number[];
  fileUniqueIds: string[];
  caption: string;
  timer: ReturnType<typeof setTimeout> | null;
}

const albumBuffers = new Map<string, AlbumBuffer>();
const ALBUM_DEBOUNCE_MS = 1500;

/** Grup album yang sudah ditolak (ban/force-sub) — agar tidak membalas berulang per item. */
const rejectedAlbums = new Set<string>();
function markAlbumRejected(key: string): void {
  rejectedAlbums.add(key);
  setTimeout(() => rejectedAlbums.delete(key), 5000);
}

function bufferAlbum(ctx: BotContext): void {
  const msg = ctx.message!;
  const key = `${ctx.from!.id}:${msg.media_group_id}`;
  let buf = albumBuffers.get(key);
  if (!buf) {
    buf = {
      ctx,
      fromChatId: ctx.chat!.id,
      userId: ctx.from!.id,
      senderName: senderName(ctx),
      senderUsername: ctx.from!.username ?? null,
      messageIds: [],
      fileUniqueIds: [],
      caption: "",
      timer: null,
    };
    albumBuffers.set(key, buf);
  }
  buf.ctx = ctx;
  buf.messageIds.push(msg.message_id);
  const fu = fileUniqueIdOf(msg);
  if (fu) buf.fileUniqueIds.push(fu);
  if (msg.caption) buf.caption = msg.caption;

  if (buf.timer) clearTimeout(buf.timer);
  buf.timer = setTimeout(() => {
    albumBuffers.delete(key);
    void finalizeAlbum(buf!);
  }, ALBUM_DEBOUNCE_MS);
}

async function finalizeAlbum(buf: AlbumBuffer): Promise<void> {
  const payload: MenfessPayload = {
    userId: buf.userId,
    fromChatId: buf.fromChatId,
    type: "media",
    text: buf.caption,
    messageIds: buf.messageIds.slice(0, 10).sort((a, b) => a - b),
    fileUniqueIds: buf.fileUniqueIds,
    senderName: buf.senderName,
    senderUsername: buf.senderUsername,
  };
  const res = await submitMenfess(buf.ctx.api, payload);
  await renderResult(buf.ctx, res);
}

/** ====== Entry point: pesan masuk diperlakukan sebagai menfess ====== */
export async function handleIncomingMenfess(ctx: BotContext): Promise<void> {
  const userId = ctx.from?.id;
  if (!userId || !ctx.message) return;

  const groupId = ctx.message.media_group_id;
  const albumKey = groupId ? `${userId}:${groupId}` : null;

  if (albumKey && rejectedAlbums.has(albumKey)) return;
  const alreadyBuffering = albumKey ? albumBuffers.has(albumKey) : false;

  if (!alreadyBuffering) {
    // Bot OFF (maintenance) → tolak semua (admin tetap bisa untuk uji coba)
    if (!getBoolSetting("bot_active") && !isAdmin(userId)) {
      await ctx.reply(
        "🔴 <b>Bot sedang OFF (maintenance)</b>\n\nLagi nggak nerima menfess dulu nih. Coba lagi nanti ya 🙏",
        { parse_mode: "HTML" },
      );
      if (albumKey) markAlbumRejected(albumKey);
      return;
    }

    const user = getUser(userId);
    if (user?.is_banned) {
      await ctx.reply("🚫 Maaf, kamu sedang diblokir dari menggunakan bot ini.");
      if (albumKey) markAlbumRejected(albumKey);
      return;
    }
    const missing = await getMissingForceSubs(ctx.api, userId);
    if (missing.length) {
      await showForceSubGate(ctx, missing);
      if (albumKey) markAlbumRejected(albumKey);
      return;
    }
  }

  // Album → kumpulkan dulu, diproses setelah debounce
  if (albumKey) {
    bufferAlbum(ctx);
    return;
  }

  const payload = buildSinglePayload(ctx);
  if (!payload) {
    await ctx.reply("⚠️ Tipe konten ini belum didukung. Kirim <b>teks</b>, <b>foto</b>, atau <b>video</b> ya.", {
      parse_mode: "HTML",
    });
    return;
  }
  const res = await submitMenfess(ctx.api, payload);
  await renderResult(ctx, res);
}

/** Render hasil submit ke user. */
async function renderResult(ctx: BotContext, res: SubmitResult): Promise<void> {
  if (res.ok) {
    const jenis = res.type === "text" ? "Teks" : "Media";
    const footer = res.unlimited
      ? "💎 Status Premium aktif — kirim sepuasnya!"
      : `Sisa kuota ${jenis.toLowerCase()} hari ini: <b>${res.remaining}</b>`;
    const link = channelMessageLink(res.channelMessageId);
    const kb = link ? new InlineKeyboard().url("👀 Lihat Menfess Kamu", link) : undefined;
    await ctx.reply(`✅ Menfess (${jenis}) berhasil dikirim ke channel!\n\n${footer}`, {
      parse_mode: "HTML",
      reply_markup: kb,
    });
    return;
  }

  const charLimit = getNumberSetting("char_limit");
  const guide = buildHashtagGuide();
  const messages: Record<RejectReason, string> = {
    empty: "⚠️ Pesannya kosong. Tulis sesuatu dulu ya.",
    no_hashtag: `⚠️ Menfess kamu <b>wajib menyertakan hashtag #sbes</b>. Kirim ulang dengan hashtag yang sesuai.\n\n${guide}`,
    wrong_hashtag: `⚠️ Hashtag yang kamu pakai tidak dikenal. Kirim ulang pakai format hashtag ini:\n\n${guide}`,
    too_long: `⚠️ Pesan terlalu panjang (${res.detail} karakter). Maksimal <b>${charLimit}</b> karakter.`,
    toxic: "🚫 Pesan kamu mengandung kata terlarang dan tidak bisa dikirim.",
    link: "🚫 Dilarang menyertakan link di menfess.",
    username: "🚫 Dilarang menyertakan format @username di menfess.",
    duplicate: "♻️ Kamu baru saja mengirim pesan yang sama. Jangan spam ya.",
    cooldown: `⏳ Sabar ya, tunggu <b>${res.detail} detik</b> lagi sebelum kirim menfess berikutnya.`,
    limit: `📉 Kuota harianmu sudah habis. Coba lagi dalam <b>${formatDuration(Number(res.detail))}</b>.\n\n💎 Mau kirim tanpa batas? Hubungi admin untuk jadi user premium.`,
    media_disabled: "🚫 Menfess media sedang dinonaktifkan oleh admin. Kirim teks saja ya.",
    post_failed: "❌ Gagal mengirim ke channel. Bot mungkin belum jadi admin di channel. Hubungi admin.",
  };
  await ctx.reply(messages[res.reason], { parse_mode: "HTML" });
}
