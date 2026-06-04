import { InlineKeyboard } from "grammy";
import type { BotContext } from "../types.js";
import { channelCommentLink } from "../config.js";
import { linkDiscussionThread, findSenderByThread } from "../db/menfess.js";
import { esc } from "../utils/html.js";

/**
 * Handler pesan di grup diskusi (linked comment group).
 * - Pesan auto-forward dari channel → catat mapping post↔thread.
 * - Komentar (reply dalam thread) → notif ke pengirim menfess + tombol "Lihat Komentar".
 *
 * Syarat: bot harus jadi ADMIN di grup diskusi agar menerima semua pesan
 * (bypass privacy mode).
 */
export async function handleDiscussionMessage(ctx: BotContext): Promise<void> {
  const msg = ctx.message;
  if (!msg) return;

  // 1) Channel-post yang otomatis diteruskan ke grup diskusi = akar thread komentar
  if (msg.is_automatic_forward) {
    const origin = msg.forward_origin;
    if (origin && origin.type === "channel") {
      linkDiscussionThread(origin.message_id, msg.message_id);
    }
    return;
  }

  // 2) Komentar = pesan dengan message_thread_id yang cocok dengan thread menfess
  const threadId = msg.message_thread_id;
  if (threadId == null) return;

  const sender = findSenderByThread(threadId);
  if (!sender) return; // bukan thread menfess (atau bot belum sempat mencatat)

  const commenter = msg.from;
  if (!commenter || commenter.is_bot) return; // abaikan bot / pesan layanan
  if (commenter.id === sender.user_id) return; // jangan notif komentar diri sendiri

  const link = channelCommentLink(sender.channel_message_id, msg.message_id);
  const kb = link ? new InlineKeyboard().url("👀 Lihat Komentar", link) : undefined;

  const name = esc([commenter.first_name, commenter.last_name].filter(Boolean).join(" ") || "Seseorang");
  const uname = commenter.username ? ` (@${esc(commenter.username)})` : "";
  const raw = msg.text ?? msg.caption ?? "(media/stiker)";
  const snippet = esc(raw.length > 150 ? raw.slice(0, 150) + "…" : raw);

  try {
    await ctx.api.sendMessage(
      sender.user_id,
      `💬 <b>Ada komentar baru di menfess kamu!</b>\n\n` +
        `Dari: ${name}${uname}\n` +
        `<blockquote>${snippet}</blockquote>`,
      { parse_mode: "HTML", reply_markup: kb },
    );
  } catch {
    // Pengirim mungkin belum start / sudah memblokir bot — abaikan.
  }
}
