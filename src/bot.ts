import { Bot, session } from "grammy";
import { run, sequentialize } from "@grammyjs/runner";
import { autoRetry } from "@grammyjs/auto-retry";
import { apiThrottler } from "@grammyjs/transformer-throttler";

import { config, isAdmin } from "./config.js";
import { type BotContext, initialSession } from "./types.js";
import "./db/index.js"; // membuat skema saat di-load
import { seedSettings } from "./db/settings.js";
import { seedCategories } from "./db/categories.js";
import { touchUser } from "./db/users.js";

import {
  BTN_COMPOSE,
  BTN_REPORT,
  BTN_STATUS,
  BTN_ADMIN,
  BTN_A_STATS,
  BTN_A_BROADCAST,
  BTN_A_TOXIC,
  BTN_A_FORCESUB,
  BTN_A_RULES,
  BTN_A_LIMITS,
  BTN_A_PREMIUM,
  BTN_A_BAN,
  BTN_A_CATEGORY,
  BTN_A_BOTSTATUS,
  BTN_A_BACK,
} from "./keyboards/reply.js";

import { startFeature } from "./features/start.js";
import { showReport } from "./features/report.js";
import { showStatus } from "./features/status.js";
import { handleIncomingMenfess } from "./features/menfess.js";
import { handleDiscussionMessage } from "./features/comments.js";
import { buildHashtagGuide, hashtagRequired } from "./services/menfess.js";
import {
  adminCallbacks,
  openAdminMenu,
  closeAdminMenu,
  showStats,
  panelBroadcast,
  panelToxic,
  panelForceSub,
  panelRules,
  panelLimits,
  panelPremium,
  panelBan,
  panelCategory,
  panelBotStatus,
  handleAwaitingInput,
} from "./features/admin/index.js";

// ===== Inisialisasi DB =====
seedSettings();
seedCategories();

// ===== Bot + plugin API =====
const bot = new Bot<BotContext>(config.botToken);

// autoRetry: otomatis menunggu saat kena rate limit (429). apiThrottler: jaga ≤ batas Telegram.
bot.api.config.use(autoRetry());
bot.api.config.use(apiThrottler());

// ===== Middleware global =====
// Urutkan update per-chat agar state sesi tidak balapan (penting dengan runner).
bot.use(sequentialize((ctx) => ctx.chat?.id.toString()));
bot.use(session({ initial: initialSession }));

// Catat/segarkan user di DB pada tiap interaksi (sekaligus menandai bot tidak diblokir).
bot.use((ctx, next) => {
  if (ctx.from && !ctx.from.is_bot) {
    touchUser({ id: ctx.from.id, username: ctx.from.username, first_name: ctx.from.first_name });
  }
  return next();
});

// ===== /start + verifikasi force-sub (harus sebelum guard callback admin) =====
bot.use(startFeature);

// ===== Semua callback admin (flow inline) =====
bot.use(adminCallbacks);

// ===== Utilitas setup: ambil Chat ID (untuk mengisi LOG_CHAT_ID) =====
// Catatan: ID grup/channel selalu NEGATIF (mis. -1001234567890). ID user POSITIF.
bot.command("id", async (ctx) => {
  if (!ctx.chat) return;
  const isGroup = ctx.chat.type !== "private";
  await ctx.reply(
    `🆔 <b>Chat ID:</b> <code>${ctx.chat.id}</code>\nTipe: ${ctx.chat.type}` +
      (isGroup
        ? `\n\n📋 Salin ke <code>.env</code>:\n<code>LOG_CHAT_ID=${ctx.chat.id}</code>\nlalu restart bot.`
        : ""),
    { parse_mode: "HTML" },
  );
});

// Saat bot ditambahkan ke grup, langsung umumkan Chat ID-nya.
bot.on("my_chat_member", async (ctx) => {
  const chat = ctx.myChatMember.chat;
  if (chat.type === "private") return;
  const status = ctx.myChatMember.new_chat_member.status;
  if (status !== "member" && status !== "administrator") return;
  try {
    await ctx.api.sendMessage(
      chat.id,
      `👋 Bot ditambahkan ke grup ini.\n🆔 <b>Chat ID:</b> <code>${chat.id}</code>\n\n` +
        `Untuk jadikan grup ini tujuan log moderasi, isi di <code>.env</code>:\n` +
        `<code>LOG_CHAT_ID=${chat.id}</code>\nlalu restart bot.`,
      { parse_mode: "HTML" },
    );
  } catch {
    /* abaikan bila gagal kirim */
  }
});

// ===== Handler khusus chat privat (DM ke bot) =====
const pm = bot.chatType("private");

/* --- Tombol menu user (reply keyboard) --- */
pm.hears(BTN_COMPOSE, async (ctx) => {
  ctx.session.awaiting = null;
  let text = "✍️ Silakan kirim isi menfess kamu sekarang (teks / foto / video).\nPastikan sesuai peraturan ya 🙏";
  if (hashtagRequired()) text += `\n\n${buildHashtagGuide()}`;
  await ctx.reply(text, { parse_mode: "HTML" });
});
pm.hears(BTN_REPORT, async (ctx) => {
  ctx.session.awaiting = null;
  await showReport(ctx);
});
pm.hears(BTN_STATUS, async (ctx) => {
  ctx.session.awaiting = null;
  await showStatus(ctx);
});
pm.hears(BTN_ADMIN, async (ctx) => {
  if (!isAdmin(ctx.from?.id)) return; // bukan admin → biarkan jadi menfess di catch-all
  await openAdminMenu(ctx);
});

/* --- Tombol menu admin (reply keyboard) --- */
function adminButton(handler: (ctx: BotContext) => Promise<void>) {
  return async (ctx: BotContext) => {
    if (!isAdmin(ctx.from?.id)) return;
    ctx.session.awaiting = null;
    ctx.session.pendingBroadcast = null;
    await handler(ctx);
  };
}
pm.hears(BTN_A_STATS, adminButton((ctx) => showStats(ctx)));
pm.hears(BTN_A_BROADCAST, adminButton((ctx) => panelBroadcast(ctx)));
pm.hears(BTN_A_TOXIC, adminButton((ctx) => panelToxic(ctx)));
pm.hears(BTN_A_FORCESUB, adminButton((ctx) => panelForceSub(ctx)));
pm.hears(BTN_A_RULES, adminButton((ctx) => panelRules(ctx)));
pm.hears(BTN_A_LIMITS, adminButton((ctx) => panelLimits(ctx)));
pm.hears(BTN_A_PREMIUM, adminButton((ctx) => panelPremium(ctx)));
pm.hears(BTN_A_BAN, adminButton((ctx) => panelBan(ctx)));
pm.hears(BTN_A_CATEGORY, adminButton((ctx) => panelCategory(ctx)));
pm.hears(BTN_A_BOTSTATUS, adminButton((ctx) => panelBotStatus(ctx)));
pm.hears(BTN_A_BACK, adminButton((ctx) => closeAdminMenu(ctx)));

/* --- Catch-all: input awaiting (admin) atau menfess (user) --- */
pm.on("message", async (ctx) => {
  // Sedang menunggu input multi-langkah admin?
  if (ctx.session.awaiting) {
    await handleAwaitingInput(ctx);
    return;
  }

  // Abaikan perintah tak dikenal agar tidak ikut diposting sebagai menfess.
  const text = ctx.message.text;
  if (text && text.startsWith("/")) {
    await ctx.reply("Gunakan tombol menu di bawah ya 👇 (ketik /start untuk menampilkan menu).");
    return;
  }

  await handleIncomingMenfess(ctx);
});

// ===== Pesan di grup diskusi (komentar) → notif ke pengirim menfess =====
// (Pesan privat sudah dikonsumsi oleh `pm` di atas, jadi di sini hanya grup.)
bot.on("message", async (ctx) => {
  if (ctx.chat.type === "group" || ctx.chat.type === "supergroup") {
    await handleDiscussionMessage(ctx);
  }
});

// ===== Error handler global =====
bot.catch((err) => {
  console.error(`[bot.catch] error pada update ${err.ctx.update.update_id}:`, err.error);
});

// ===== Jalankan =====
async function main() {
  await bot.init();
  console.log(`✅ Bot @${bot.botInfo.username} berjalan.`);
  console.log(`   Channel: ${config.channelId} | Admin: ${config.adminIds.join(", ")}`);
  run(bot);
}

main().catch((err) => {
  console.error("Gagal start bot:", err);
  process.exit(1);
});
