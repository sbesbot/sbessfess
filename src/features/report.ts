import { InlineKeyboard } from "grammy";
import type { BotContext } from "../types.js";
import { getSetting } from "../db/settings.js";
import { esc } from "../utils/html.js";

/** Username bot laporan yang sudah dinormalisasi. */
function reportBotUsername(): string | null {
  const name = getSetting("report_bot")
    .trim()
    .replace(/^https?:\/\/t\.me\//i, "")
    .replace(/^@/, "")
    .replace(/\/+$/, "");

  if (!/^[a-zA-Z0-9_]{4,32}$/.test(name)) return null;
  return name;
}

/** URL t.me yang bisa diklik. */
function reportBotUrl(username: string): string {
  const name = username.replace(/^@/, "");
  return `https://t.me/${name}`;
}

/** Tampilkan info laporan + tombol ke bot laporan (saat user menekan "🚨 Laporan"). */
export async function showReport(ctx: BotContext): Promise<void> {
  const username = reportBotUsername();
  if (!username) {
    await ctx.reply(
      "🚨 <b>Lapor / Pengaduan</b>\n\n" +
        "Bot laporan belum disetel admin. Silakan hubungi admin channel untuk laporan penting.",
      { parse_mode: "HTML" },
    );
    return;
  }

  const kb = new InlineKeyboard().url("📩 Buka Bot Laporan", reportBotUrl(username));
  await ctx.reply(
    "🚨 <b>Lapor / Pengaduan</b>\n\n" +
      "Nemu penipu, spam, atau ada pelanggaran lain? Kirim laporan kamu lewat bot laporan resmi kami:\n" +
      `<b>@${esc(username)}</b>\n\n` +
      "Tekan tombol di bawah untuk membukanya 👇",
    { parse_mode: "HTML", reply_markup: kb },
  );
}
