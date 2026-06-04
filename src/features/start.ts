import { Composer } from "grammy";
import type { BotContext } from "../types.js";
import { getSetting } from "../db/settings.js";
import { getMissingForceSubs } from "../services/forceSub.js";
import { buildHashtagGuide, hashtagRequired } from "../services/menfess.js";
import { sendMainMenu, showForceSubGate } from "./common.js";
import { isAdmin } from "../config.js";
import { userKeyboard } from "../keyboards/reply.js";

export const startFeature = new Composer<BotContext>();

startFeature.command("start", async (ctx) => {
  ctx.session.menu = "user";
  ctx.session.awaiting = null;

  // Sapaan + peraturan (+ panduan hashtag) tampil saat /start
  let welcome = `${getSetting("welcome_text")}\n\n${getSetting("rules_text")}`;
  if (hashtagRequired()) welcome += `\n\n${buildHashtagGuide()}`;
  await ctx.reply(welcome, {
    parse_mode: "HTML",
    reply_markup: userKeyboard(isAdmin(ctx.from?.id)),
  });

  // Jika force-sub aktif & belum join, tampilkan gerbangnya
  const missing = await getMissingForceSubs(ctx.api, ctx.from!.id);
  if (missing.length) await showForceSubGate(ctx, missing);
});

// Tombol "Verifikasi Ulang" pada gerbang force-sub
startFeature.callbackQuery("fsub:verify", async (ctx) => {
  const missing = await getMissingForceSubs(ctx.api, ctx.from!.id);
  if (missing.length) {
    await ctx.answerCallbackQuery({ text: "Kamu masih belum join semua channel.", show_alert: true });
    return;
  }
  await ctx.answerCallbackQuery({ text: "✅ Terverifikasi! Selamat menfess." });
  try {
    await ctx.deleteMessage();
  } catch {
    /* abaikan kalau gagal hapus */
  }
  await sendMainMenu(ctx, "✅ Verifikasi berhasil! Silakan kirim menfess kamu sekarang.");
});
