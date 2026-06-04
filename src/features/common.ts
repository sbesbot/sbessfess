import { InlineKeyboard } from "grammy";
import type { BotContext } from "../types.js";
import { isAdmin } from "../config.js";
import { userKeyboard } from "../keyboards/reply.js";
import { getSetting } from "../db/settings.js";
import type { ForceSubRow } from "../db/forceSub.js";

/** Tampilkan menu utama user + reset state. */
export async function sendMainMenu(ctx: BotContext, text?: string): Promise<void> {
  ctx.session.menu = "user";
  ctx.session.awaiting = null;
  ctx.session.pendingBroadcast = null;
  const admin = isAdmin(ctx.from?.id);
  const body =
    text ??
    `${getSetting("welcome_text")}\n\nGunakan tombol di bawah untuk mulai. Kamu juga bisa langsung mengetik/mengirim isi menfess.`;
  await ctx.reply(body, { reply_markup: userKeyboard(admin) });
}

/** URL join untuk sebuah channel force-sub (invite_link > t.me/username). */
function joinUrl(ch: ForceSubRow): string | null {
  if (ch.invite_link) return ch.invite_link;
  if (ch.chat_id.startsWith("@")) return `https://t.me/${ch.chat_id.slice(1)}`;
  return null;
}

/** Tampilkan gerbang force-subscribe: tombol join + verifikasi ulang. */
export async function showForceSubGate(ctx: BotContext, missing: ForceSubRow[]): Promise<void> {
  const kb = new InlineKeyboard();
  const lines: string[] = [];
  for (const ch of missing) {
    const label = ch.title || ch.chat_id;
    const url = joinUrl(ch);
    if (url) {
      kb.url(`📢 Join ${label}`, url).row();
    } else {
      lines.push(`• ${label} (${ch.chat_id})`);
    }
  }
  kb.text("✅ Verifikasi Ulang", "fsub:verify");

  let text =
    "🔒 <b>Wajib Subscribe Dulu</b>\n\n" +
    "Sebelum bisa kirim menfess, kamu harus join channel di bawah ini dulu, lalu tekan <b>Verifikasi Ulang</b>.";
  if (lines.length) text += `\n\nChannel:\n${lines.join("\n")}`;

  await ctx.reply(text, { parse_mode: "HTML", reply_markup: kb });
}
