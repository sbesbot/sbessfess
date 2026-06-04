import { Composer, InlineKeyboard } from "grammy";
import type { BotContext } from "../../types.js";
import { config, isAdmin } from "../../config.js";
import { adminKeyboard } from "../../keyboards/reply.js";
import { cancelKeyboard } from "../../keyboards/inline.js";
import { sendMainMenu } from "../common.js";
import { esc } from "../../utils/html.js";
import { formatWIB } from "../../utils/time.js";
import {
  getSetting,
  getNumberSetting,
  getBoolSetting,
  setSetting,
  setBoolSetting,
  getCategoryMode,
  type SettingKey,
  type CategoryMode,
} from "../../db/settings.js";
import { listCategories, addCategory, removeCategory } from "../../db/categories.js";
import {
  getUserStats,
  setBanned,
  setPremiumUntil,
  ensureUser,
  getUser,
  isPremiumActive,
  listPremiumUsers,
  listBannedUsers,
  getBroadcastTargets,
} from "../../db/users.js";
import { countMenfessToday, totalMenfess } from "../../db/menfess.js";
import {
  addToxicWord,
  removeToxicWord,
  listToxicWords,
  invalidateToxicCache,
} from "../../db/toxic.js";
import {
  addForceSubChannel,
  removeForceSubChannel,
  listForceSubChannels,
} from "../../db/forceSub.js";
import { coerceChatId } from "../../services/forceSub.js";
import { runBroadcast } from "../../services/broadcast.js";

/** Helper: render panel — edit pesan kalau dipicu callback, kirim baru kalau dari reply-button. */
async function render(ctx: BotContext, text: string, kb: InlineKeyboard, edit: boolean): Promise<void> {
  if (edit && ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, { parse_mode: "HTML", reply_markup: kb });
    } catch {
      /* "message is not modified" diabaikan */
    }
  } else {
    await ctx.reply(text, { parse_mode: "HTML", reply_markup: kb });
  }
}

function onOff(v: boolean): string {
  return v ? "🟢 ON" : "🔴 OFF";
}

/* ============================ MENU ADMIN ============================ */

export async function openAdminMenu(ctx: BotContext): Promise<void> {
  ctx.session.menu = "admin";
  ctx.session.awaiting = null;
  ctx.session.pendingBroadcast = null;
  const status = getBoolSetting("bot_active") ? "🟢 AKTIF" : "🔴 NONAKTIF (OFF)";
  await ctx.reply(
    `⚙️ <b>Panel Admin</b>\n\nStatus bot: <b>${status}</b>\nPilih fitur yang ingin kamu kelola lewat tombol di bawah.`,
    { parse_mode: "HTML", reply_markup: adminKeyboard() },
  );
}

export async function closeAdminMenu(ctx: BotContext): Promise<void> {
  await sendMainMenu(ctx, "⬅️ Kembali ke menu user.");
}

/* ============================ STATISTIK ============================ */

export async function showStats(ctx: BotContext, edit = false): Promise<void> {
  const u = getUserStats();
  const m = countMenfessToday();
  const text =
    "📊 <b>Statistik Bot</b>\n\n" +
    `👥 Total user: <b>${u.total}</b>\n` +
    `✅ Aktif: <b>${u.active}</b>\n` +
    `💎 Premium: <b>${u.premium}</b>\n` +
    `🔨 Di-ban: <b>${u.banned}</b>\n\n` +
    `📨 Menfess 24 jam: <b>${m.total}</b> (teks ${m.text}, media ${m.media})\n` +
    `📚 Total menfess sepanjang masa: <b>${totalMenfess()}</b>`;
  await render(ctx, text, new InlineKeyboard().text("🔄 Refresh", "stats:refresh"), edit);
}

/* ============================ KATA TERLARANG ============================ */

export async function panelToxic(ctx: BotContext, edit = false): Promise<void> {
  const words = listToxicWords();
  const kb = new InlineKeyboard().text("➕ Tambah Kata", "tox:add").row();
  let shown = 0;
  for (const w of words) {
    const cb = `tox:rm:${w.word}`;
    if (cb.length <= 64 && shown < 40) {
      kb.text(`❌ ${w.raw}`, cb).row();
      shown++;
    }
  }
  const text =
    "🚫 <b>Kata Terlarang</b>\n\n" +
    (words.length === 0
      ? "Belum ada kata terlarang. Menfess yang mengandung kata di sini akan ditolak otomatis."
      : `Total: <b>${words.length}</b> kata. Tekan ❌ untuk menghapus.` +
        (shown < words.length ? `\n<i>(menampilkan ${shown} pertama)</i>` : ""));
  await render(ctx, text, kb, edit);
}

/* ============================ FORCE SUBSCRIBE ============================ */

export async function panelForceSub(ctx: BotContext, edit = false): Promise<void> {
  const enabled = getBoolSetting("force_sub_enabled");
  const channels = listForceSubChannels();
  const kb = new InlineKeyboard()
    .text(`🔒 Force-Sub: ${onOff(enabled)}`, "fs:toggle")
    .row()
    .text("➕ Tambah Channel", "fs:add")
    .row();
  for (const ch of channels) {
    const cb = `fs:rm:${ch.chat_id}`;
    if (cb.length <= 64) kb.text(`❌ ${ch.title || ch.chat_id}`, cb).row();
  }
  const list = channels.length
    ? channels.map((c) => `• ${esc(c.title || c.chat_id)} (<code>${esc(c.chat_id)}</code>)`).join("\n")
    : "<i>Belum ada channel.</i>";
  const text =
    "🔒 <b>Force Subscribe</b>\n\n" +
    `Status: ${onOff(enabled)}\n\n` +
    "Saat aktif, user wajib join channel berikut dulu sebelum bisa kirim menfess:\n" +
    list +
    "\n\n⚠️ Bot harus jadi <b>admin</b> di tiap channel agar bisa cek keanggotaan.";
  await render(ctx, text, kb, edit);
}

/* ============================ ATUR PERATURAN ============================ */

export async function panelRules(ctx: BotContext, edit = false): Promise<void> {
  const kb = new InlineKeyboard()
    .text("✏️ Edit Peraturan", "rule:edit")
    .row()
    .text("👋 Edit Sapaan (welcome)", "rule:welcome")
    .row()
    .text("📩 Edit Bot Laporan", "rule:report");
  const text =
    "📜 <b>Atur Peraturan & Sapaan</b>\n\n" +
    "<b>Peraturan saat ini:</b>\n" +
    "————————————\n" +
    `${getSetting("rules_text")}\n` +
    "————————————\n\n" +
    "<b>Sapaan saat ini:</b>\n" +
    `${esc(getSetting("welcome_text"))}\n\n` +
    `<b>Bot laporan:</b> ${esc(getSetting("report_bot") || "(belum diset)")}\n\n` +
    "💡 Boleh pakai tag HTML sederhana: &lt;b&gt;tebal&lt;/b&gt;, &lt;i&gt;miring&lt;/i&gt;.";
  await render(ctx, text, kb, edit);
}

/* ============================ ATUR LIMIT ============================ */

export async function panelLimits(ctx: BotContext, edit = false): Promise<void> {
  const kb = new InlineKeyboard()
    .text(`✏️ Batas Karakter: ${getNumberSetting("char_limit")}`, "lim:char")
    .row()
    .text(`✍️ Limit Teks/hari: ${getNumberSetting("daily_text_limit")}`, "lim:text")
    .text(`🖼 Limit Media/hari: ${getNumberSetting("daily_media_limit")}`, "lim:media")
    .row()
    .text(`⏳ Cooldown: ${getNumberSetting("cooldown_seconds")}s`, "lim:cooldown")
    .row()
    .text(`🖼 Media ${onOff(getBoolSetting("media_enabled"))}`, "lim:togglemedia")
    .text(`♻️ Anti-dup ${onOff(getBoolSetting("antispam_duplicate"))}`, "lim:toggledup")
    .row()
    .text(`🔗 Blokir Link ${onOff(getBoolSetting("block_links"))}`, "lim:togglelink")
    .text(`@ Blokir User ${onOff(getBoolSetting("block_username"))}`, "lim:toggleuser");
  const text =
    "⚙️ <b>Atur Limit & Filter</b>\n\n" +
    "Limit harian memakai rolling 24 jam per user. User premium tidak terkena limit.\n" +
    "Tekan tombol untuk mengubah nilai atau menyalakan/mematikan filter.";
  await render(ctx, text, kb, edit);
}

/* ============================ PREMIUM ============================ */

export async function panelPremium(ctx: BotContext, edit = false): Promise<void> {
  const list = listPremiumUsers();
  const kb = new InlineKeyboard().text("➕ Tambah Premium", "prem:add").row();
  for (const u of list.slice(0, 30)) {
    kb.text(`❌ ${u.id}`, `prem:rm:${u.id}`).row();
  }
  const body = list.length
    ? list
        .slice(0, 30)
        .map(
          (u) =>
            `• <code>${u.id}</code> ${u.username ? "@" + esc(u.username) : ""} — s/d ${
              u.premium_until ? formatWIB(u.premium_until) : "-"
            }`,
        )
        .join("\n")
    : "<i>Belum ada user premium.</i>";
  const text =
    "💎 <b>User Premium</b>\n\n" +
    body +
    "\n\n➕ Untuk mengatur hashtag lain, kirim: <code>&lt;user_id&gt; &lt;jumlah_hari&gt;</code>\n" +
    "Contoh: <code>123456789 30</code> (default 30 hari bila hari tidak diisi).";
  await render(ctx, text, kb, edit);
}

/* ============================ BAN USER ============================ */

export async function panelBan(ctx: BotContext, edit = false): Promise<void> {
  const banned = listBannedUsers();
  const kb = new InlineKeyboard().text("➕ Ban User (by ID)", "ban:add").row();
  for (const u of banned.slice(0, 30)) {
    kb.text(`♻️ Unban ${u.id}`, `ban:rm:${u.id}`).row();
  }
  const body = banned.length
    ? banned.slice(0, 30).map((u) => `• <code>${u.id}</code> ${u.username ? "@" + esc(u.username) : ""}`).join("\n")
    : "<i>Belum ada user yang di-ban.</i>";
  await render(ctx, "🔨 <b>Ban User</b>\n\n" + body, kb, edit);
}

/* ============================ STATUS BOT (ON/OFF) ============================ */

export async function panelBotStatus(ctx: BotContext, edit = false): Promise<void> {
  const on = getBoolSetting("bot_active");
  const kb = new InlineKeyboard().text(
    on ? "🔴 Matikan Bot (OFF)" : "🟢 Nyalakan Bot (ON)",
    "botsw:toggle",
  );
  const text =
    "🔌 <b>Status Bot</b>\n\n" +
    `Saat ini: <b>${on ? "🟢 AKTIF (ON)" : "🔴 NONAKTIF (OFF)"}</b>\n\n` +
    (on
      ? "User bisa kirim menfess seperti biasa."
      : "Semua user yang kirim menfess ditolak dengan pesan <i>bot sedang OFF</i>.\n(Admin tetap bisa kirim untuk uji coba.)");
  await render(ctx, text, kb, edit);
}

/* ============================ KATEGORI ============================ */

const MODE_LABEL: Record<CategoryMode, string> = {
  off: "🔴 Tidak wajib",
  optional: "🟢 Wajib hashtag",
  required: "🟢 Wajib hashtag",
};

export async function panelCategory(ctx: BotContext, edit = false): Promise<void> {
  const mode = getCategoryMode();
  const cats = listCategories();
  const kb = new InlineKeyboard()
    .text(`Mode: ${MODE_LABEL[mode]}`, "acat:mode")
    .row()
    .text("➕ Tambah Hashtag", "acat:add")
    .row();
  for (const c of cats) {
    const cb = `acat:rm:${c.tag}`;
    if (cb.length <= 64) kb.text(`❌ ${c.label} (#${c.tag})`, cb).row();
  }
  const list = cats.length
    ? cats.map((c) => `• ${esc(c.label)} → <code>#${esc(c.tag)}</code>`).join("\n")
    : "<i>Belum ada hashtag.</i>";
  const text =
    "🏷 <b>Hashtag Menfess</b>\n\n" +
    `Mode: <b>${MODE_LABEL[mode]}</b>\n\n` +
    "Saat <b>Wajib hashtag</b> aktif, user harus menyisipkan hashtag format di bawah pada setiap menfess. " +
    "Kalau tidak ada / salah hashtag, menfess ditolak dan user diminta mengulang.\n\n" +
    `Hashtag aktif:\n${list}\n\n` +
    "➕ Untuk mengatur hashtag lain, kirim: <code>Label | tag</code>\n" +
    "Contoh: <code>Menfess Bebas | sbes</code> → hashtag <code>#sbes</code>.";
  await render(ctx, text, kb, edit);
}

/* ============================ BROADCAST ============================ */

export async function panelBroadcast(ctx: BotContext, edit = false): Promise<void> {
  const targets = getBroadcastTargets().length;
  const kb = new InlineKeyboard().text("📢 Tulis Pesan Broadcast", "bc:start");
  const text =
    "📢 <b>Broadcast</b>\n\n" +
    `Pesan akan dikirim ke <b>${targets}</b> user aktif.\n` +
    "Tekan tombol di bawah, lalu kirim pesan (teks/foto/video/dll) yang ingin disebar.";
  await render(ctx, text, kb, edit);
}

/* ============================ DISPATCHER INPUT TEKS ============================ */

function parseIntInRange(raw: string, min: number, max: number): number | null {
  const n = Number(raw.trim());
  if (!Number.isInteger(n) || n < min || n > max) return null;
  return n;
}

/** Dipanggil router pusat ketika session.awaiting aktif & ada pesan masuk. */
export async function handleAwaitingInput(ctx: BotContext): Promise<void> {
  const action = ctx.session.awaiting;
  if (!action) return;
  if (!isAdmin(ctx.from?.id)) {
    ctx.session.awaiting = null;
    return;
  }
  const msg = ctx.message;
  if (!msg) return;

  // Broadcast menerima konten apa pun
  if (action === "broadcast_compose") {
    ctx.session.awaiting = null;
    ctx.session.pendingBroadcast = { chatId: ctx.chat!.id, messageId: msg.message_id };
    const targets = getBroadcastTargets().length;
    await ctx.reply(
      `📢 Pesan siap dikirim ke <b>${targets}</b> user.\nLanjutkan?`,
      {
        parse_mode: "HTML",
        reply_markup: new InlineKeyboard().text("✅ Kirim Sekarang", "bc:confirm").text("❌ Batal", "bc:cancel"),
      },
    );
    return;
  }

  const text = msg.text?.trim();
  if (!text) {
    await ctx.reply("⚠️ Mohon kirim berupa teks.", { reply_markup: cancelKeyboard() });
    return;
  }

  switch (action) {
    case "add_toxic": {
      ctx.session.awaiting = null;
      const parts = text.split(/[,\n]+/).map((s) => s.trim()).filter(Boolean);
      let added = 0;
      for (const p of parts) if (addToxicWord(p)) added++;
      invalidateToxicCache();
      await ctx.reply(`✅ ${added} kata ditambahkan${parts.length - added > 0 ? ` (${parts.length - added} sudah ada/invalid)` : ""}.`);
      await panelToxic(ctx);
      break;
    }

    case "set_rules": {
      ctx.session.awaiting = null;
      setSetting("rules_text", msg.text!);
      await ctx.reply("✅ Peraturan diperbarui.");
      await panelRules(ctx);
      break;
    }

    case "set_welcome": {
      ctx.session.awaiting = null;
      setSetting("welcome_text", msg.text!);
      await ctx.reply("✅ Sapaan diperbarui.");
      await panelRules(ctx);
      break;
    }

    case "set_char_limit":
    case "set_text_limit":
    case "set_media_limit":
    case "set_cooldown": {
      const cfg: Record<string, { key: SettingKey; min: number; max: number; label: string }> = {
        set_char_limit: { key: "char_limit", min: 1, max: 4096, label: "Batas karakter" },
        set_text_limit: { key: "daily_text_limit", min: 0, max: 9999, label: "Limit teks/hari" },
        set_media_limit: { key: "daily_media_limit", min: 0, max: 9999, label: "Limit media/hari" },
        set_cooldown: { key: "cooldown_seconds", min: 0, max: 86400, label: "Cooldown (detik)" },
      };
      const c = cfg[action]!;
      const n = parseIntInRange(text, c.min, c.max);
      if (n === null) {
        await ctx.reply(`⚠️ Masukkan angka antara ${c.min}–${c.max}.`, { reply_markup: cancelKeyboard() });
        return;
      }
      ctx.session.awaiting = null;
      setSetting(c.key, String(n));
      await ctx.reply(`✅ ${c.label} diset ke <b>${n}</b>.`, { parse_mode: "HTML" });
      await panelLimits(ctx);
      break;
    }

    case "add_forcesub": {
      ctx.session.awaiting = null;
      await handleAddForceSub(ctx, text);
      break;
    }

    case "add_premium": {
      ctx.session.awaiting = null;
      await handleAddPremium(ctx, text);
      break;
    }

    case "set_report_bot": {
      const name = text
        .replace(/^https?:\/\/t\.me\//i, "")
        .replace(/^@/, "")
        .replace(/\/+$/, "")
        .trim();
      if (!/^[a-zA-Z0-9_]{4,32}$/.test(name)) {
        await ctx.reply("⚠️ Username tidak valid. Contoh: <code>@botlaporanmu</code>", { parse_mode: "HTML" });
        return;
      }
      ctx.session.awaiting = null;
      setSetting("report_bot", `@${name}`);
      await ctx.reply(`✅ Bot laporan diset ke <b>@${esc(name)}</b>.`, { parse_mode: "HTML" });
      await panelRules(ctx);
      break;
    }

    case "add_category": {
      ctx.session.awaiting = null;
      const [labelPart, tagPart] = text.split("|").map((s) => s.trim());
      const label = labelPart || "";
      const tag = tagPart || labelPart || "";
      if (!label) {
        await ctx.reply("⚠️ Format: <code>Label | tag</code>. Contoh: <code>Menfess Bebas | sbes</code>", { parse_mode: "HTML" });
        return;
      }
      const ok = addCategory(label, tag);
      await ctx.reply(ok ? `✅ Hashtag ditambahkan.` : "⚠️ Hashtag gagal ditambahkan (tag kosong atau sudah ada).");
      await panelCategory(ctx);
      break;
    }

    case "ban_user": {
      ctx.session.awaiting = null;
      const id = Number(text.split(/\s+/)[0]);
      if (!Number.isInteger(id)) {
        await ctx.reply("⚠️ ID tidak valid. Kirim ID numerik.");
        return;
      }
      if (isAdmin(id)) {
        await ctx.reply("⚠️ Tidak bisa ban sesama admin.");
        return;
      }
      setBanned(id, true);
      await ctx.reply(`🔨 User <code>${id}</code> telah di-ban.`, { parse_mode: "HTML" });
      await panelBan(ctx);
      break;
    }

    default:
      ctx.session.awaiting = null;
  }
}

async function handleAddForceSub(ctx: BotContext, text: string): Promise<void> {
  const [idToken, ...rest] = text.split(/\s+/);
  if (!idToken) {
    await ctx.reply("⚠️ Format: <code>@channel</code> atau <code>-100xxxx [invite_link]</code>", { parse_mode: "HTML" });
    return;
  }
  const explicitLink = rest.find((r) => r.startsWith("http")) ?? null;
  const chatRef = coerceChatId(idToken);

  let title: string | null = null;
  let inviteLink: string | null = explicitLink;
  try {
    const chat = await ctx.api.getChat(chatRef);
    title = "title" in chat ? chat.title ?? null : null;
    // Verifikasi bot adalah admin di channel tersebut
    const me = await ctx.api.getChatMember(chatRef, ctx.me.id);
    if (me.status !== "administrator" && me.status !== "creator") {
      await ctx.reply("⚠️ Bot belum jadi <b>admin</b> di channel itu. Jadikan admin dulu, baru tambahkan.", { parse_mode: "HTML" });
      return;
    }
    if (!inviteLink) {
      if ("username" in chat && chat.username) inviteLink = `https://t.me/${chat.username}`;
      else {
        try {
          inviteLink = await ctx.api.exportChatInviteLink(chatRef);
        } catch {
          /* tak punya izin invite — biarkan null */
        }
      }
    }
  } catch (err) {
    await ctx.reply(
      "❌ Bot tidak bisa mengakses channel itu. Pastikan ID/@username benar dan bot sudah ditambahkan ke channel.",
    );
    console.warn("[force-sub add]", (err as Error).message);
    return;
  }

  addForceSubChannel(idToken, title, inviteLink);
  await ctx.reply(`✅ Channel <b>${esc(title || idToken)}</b> ditambahkan ke force-sub.`, { parse_mode: "HTML" });
  await panelForceSub(ctx);
}

async function handleAddPremium(ctx: BotContext, text: string): Promise<void> {
  const [idToken, daysToken] = text.split(/\s+/);
  const id = Number(idToken);
  if (!Number.isInteger(id)) {
    await ctx.reply("⚠️ ID tidak valid. Format: <code>&lt;user_id&gt; &lt;hari&gt;</code>", { parse_mode: "HTML" });
    return;
  }
  const days = daysToken ? Number(daysToken) : 30;
  if (!Number.isInteger(days) || days <= 0 || days > 3650) {
    await ctx.reply("⚠️ Jumlah hari tidak valid (1–3650).");
    return;
  }
  ensureUser(id);
  const existing = getUser(id);
  // Perpanjang dari sisa premium jika masih aktif
  const base = isPremiumActive(existing) ? existing!.premium_until! : Date.now();
  const until = base + days * 24 * 60 * 60 * 1000;
  setPremiumUntil(id, until);

  await ctx.reply(`💎 User <code>${id}</code> jadi premium hingga <b>${formatWIB(until)}</b>.`, { parse_mode: "HTML" });
  // Beri tahu user (bila pernah start bot)
  try {
    await ctx.api.sendMessage(id, `💎 Selamat! Kamu sekarang user premium hingga ${formatWIB(until)}. Kirim menfess tanpa batas!`);
  } catch {
    /* user belum start bot */
  }
  await panelPremium(ctx);
}

/* ============================ CALLBACK QUERIES (FLOW INLINE) ============================ */

export const adminCallbacks = new Composer<BotContext>();

// Guard: semua callback admin hanya untuk admin
adminCallbacks.on("callback_query:data", async (ctx, next) => {
  if (!isAdmin(ctx.from?.id)) {
    await ctx.answerCallbackQuery({ text: "🚫 Akses ditolak.", show_alert: true });
    return;
  }
  await next();
});

// Batal generik
adminCallbacks.callbackQuery("nav:cancel", async (ctx) => {
  ctx.session.awaiting = null;
  ctx.session.pendingBroadcast = null;
  await ctx.answerCallbackQuery({ text: "Dibatalkan." });
  try {
    await ctx.editMessageReplyMarkup();
  } catch {
    /* ignore */
  }
});

adminCallbacks.callbackQuery("stats:refresh", async (ctx) => {
  await ctx.answerCallbackQuery();
  await showStats(ctx, true);
});

/* --- Status bot ON/OFF --- */
adminCallbacks.callbackQuery("botsw:toggle", async (ctx) => {
  setBoolSetting("bot_active", !getBoolSetting("bot_active"));
  await ctx.answerCallbackQuery({ text: getBoolSetting("bot_active") ? "✅ Bot ON" : "⛔ Bot OFF" });
  await panelBotStatus(ctx, true);
});

/* --- Toxic --- */
adminCallbacks.callbackQuery("tox:add", async (ctx) => {
  ctx.session.awaiting = "add_toxic";
  await ctx.answerCallbackQuery();
  await ctx.reply("✍️ Kirim kata terlarang. Bisa beberapa sekaligus, pisahkan dengan koma atau baris baru.", {
    reply_markup: cancelKeyboard(),
  });
});
adminCallbacks.callbackQuery(/^tox:rm:(.+)$/, async (ctx) => {
  const word = ctx.match![1]!;
  removeToxicWord(word);
  invalidateToxicCache();
  await ctx.answerCallbackQuery({ text: "Kata dihapus." });
  await panelToxic(ctx, true);
});

/* --- Force-sub --- */
adminCallbacks.callbackQuery("fs:toggle", async (ctx) => {
  setBoolSetting("force_sub_enabled", !getBoolSetting("force_sub_enabled"));
  await ctx.answerCallbackQuery({ text: "Status diubah." });
  await panelForceSub(ctx, true);
});
adminCallbacks.callbackQuery("fs:add", async (ctx) => {
  ctx.session.awaiting = "add_forcesub";
  await ctx.answerCallbackQuery();
  await ctx.reply(
    "✍️ Kirim <b>@username</b> channel (publik) atau <b>-100xxxx</b> (privat).\n" +
      "Untuk channel privat, boleh tambahkan link invite di belakangnya.\n\n" +
      "⚠️ Pastikan bot sudah jadi admin di channel itu.",
    { parse_mode: "HTML", reply_markup: cancelKeyboard() },
  );
});
adminCallbacks.callbackQuery(/^fs:rm:(.+)$/, async (ctx) => {
  removeForceSubChannel(ctx.match![1]!);
  await ctx.answerCallbackQuery({ text: "Channel dihapus." });
  await panelForceSub(ctx, true);
});

/* --- Rules --- */
adminCallbacks.callbackQuery("rule:edit", async (ctx) => {
  ctx.session.awaiting = "set_rules";
  await ctx.answerCallbackQuery();
  await ctx.reply("✍️ Kirim teks peraturan baru (boleh pakai HTML &lt;b&gt;/&lt;i&gt;).", {
    parse_mode: "HTML",
    reply_markup: cancelKeyboard(),
  });
});
adminCallbacks.callbackQuery("rule:welcome", async (ctx) => {
  ctx.session.awaiting = "set_welcome";
  await ctx.answerCallbackQuery();
  await ctx.reply("✍️ Kirim teks sapaan (welcome) baru.", { reply_markup: cancelKeyboard() });
});
adminCallbacks.callbackQuery("rule:report", async (ctx) => {
  ctx.session.awaiting = "set_report_bot";
  await ctx.answerCallbackQuery();
  await ctx.reply("✍️ Kirim username bot laporan (contoh: <code>@botlaporanmu</code>).", {
    parse_mode: "HTML",
    reply_markup: cancelKeyboard(),
  });
});

/* --- Limits --- */
const LIMIT_PROMPTS: Record<string, { action: "set_char_limit" | "set_text_limit" | "set_media_limit" | "set_cooldown"; prompt: string }> = {
  "lim:char": { action: "set_char_limit", prompt: "✍️ Kirim batas karakter baru (1–4096)." },
  "lim:text": { action: "set_text_limit", prompt: "✍️ Kirim limit menfess teks per hari (0–9999)." },
  "lim:media": { action: "set_media_limit", prompt: "✍️ Kirim limit menfess media per hari (0–9999)." },
  "lim:cooldown": { action: "set_cooldown", prompt: "✍️ Kirim cooldown antar-menfess dalam detik (0–86400)." },
};
for (const [data, { action, prompt }] of Object.entries(LIMIT_PROMPTS)) {
  adminCallbacks.callbackQuery(data, async (ctx) => {
    ctx.session.awaiting = action;
    await ctx.answerCallbackQuery();
    await ctx.reply(prompt, { reply_markup: cancelKeyboard() });
  });
}
const LIMIT_TOGGLES: Record<string, SettingKey> = {
  "lim:togglemedia": "media_enabled",
  "lim:toggledup": "antispam_duplicate",
  "lim:togglelink": "block_links",
  "lim:toggleuser": "block_username",
};
for (const [data, key] of Object.entries(LIMIT_TOGGLES)) {
  adminCallbacks.callbackQuery(data, async (ctx) => {
    setBoolSetting(key, !getBoolSetting(key));
    await ctx.answerCallbackQuery({ text: "Diubah." });
    await panelLimits(ctx, true);
  });
}

/* --- Premium --- */
adminCallbacks.callbackQuery("prem:add", async (ctx) => {
  ctx.session.awaiting = "add_premium";
  await ctx.answerCallbackQuery();
  await ctx.reply("✍️ Kirim: <code>&lt;user_id&gt; &lt;jumlah_hari&gt;</code>\nContoh: <code>123456789 30</code>", {
    parse_mode: "HTML",
    reply_markup: cancelKeyboard(),
  });
});
adminCallbacks.callbackQuery(/^prem:rm:(\d+)$/, async (ctx) => {
  const id = Number(ctx.match![1]);
  setPremiumUntil(id, null);
  await ctx.answerCallbackQuery({ text: "Premium dicabut." });
  await panelPremium(ctx, true);
});

/* --- Ban --- */
adminCallbacks.callbackQuery("ban:add", async (ctx) => {
  ctx.session.awaiting = "ban_user";
  await ctx.answerCallbackQuery();
  await ctx.reply("✍️ Kirim user_id yang ingin di-ban.", { reply_markup: cancelKeyboard() });
});
adminCallbacks.callbackQuery(/^ban:rm:(\d+)$/, async (ctx) => {
  const id = Number(ctx.match![1]);
  setBanned(id, false);
  await ctx.answerCallbackQuery({ text: "User di-unban." });
  await panelBan(ctx, true);
});

/* --- Hashtag --- */
adminCallbacks.callbackQuery("acat:add", async (ctx) => {
  ctx.session.awaiting = "add_category";
  await ctx.answerCallbackQuery();
  await ctx.reply(
    "✍️ Kirim hashtag dengan format <code>Label | tag</code>.\n" +
      "Contoh: <code>Menfess Bebas | sbes</code> → label \"Menfess Bebas\", hashtag <code>#sbes</code>.",
    { parse_mode: "HTML", reply_markup: cancelKeyboard() },
  );
});
adminCallbacks.callbackQuery(/^acat:rm:(.+)$/, async (ctx) => {
  removeCategory(ctx.match![1]!);
  await ctx.answerCallbackQuery({ text: "Hashtag dihapus." });
  await panelCategory(ctx, true);
});
adminCallbacks.callbackQuery("acat:mode", async (ctx) => {
  const next: CategoryMode = getCategoryMode() === "off" ? "required" : "off";
  setSetting("category_mode", next);
  await ctx.answerCallbackQuery({ text: next === "off" ? "Hashtag tidak wajib." : "Hashtag wajib." });
  await panelCategory(ctx, true);
});

/* --- Broadcast --- */
adminCallbacks.callbackQuery("bc:start", async (ctx) => {
  ctx.session.awaiting = "broadcast_compose";
  await ctx.answerCallbackQuery();
  await ctx.reply("✍️ Kirim pesan yang ingin di-broadcast (teks/foto/video/dll).", { reply_markup: cancelKeyboard() });
});
adminCallbacks.callbackQuery("bc:cancel", async (ctx) => {
  ctx.session.pendingBroadcast = null;
  ctx.session.awaiting = null;
  await ctx.answerCallbackQuery({ text: "Broadcast dibatalkan." });
  try {
    await ctx.editMessageReplyMarkup();
  } catch {
    /* ignore */
  }
});
adminCallbacks.callbackQuery("bc:confirm", async (ctx) => {
  const pending = ctx.session.pendingBroadcast;
  if (!pending) {
    await ctx.answerCallbackQuery({ text: "Tidak ada pesan broadcast.", show_alert: true });
    return;
  }
  ctx.session.pendingBroadcast = null;
  await ctx.answerCallbackQuery();
  try {
    await ctx.editMessageReplyMarkup();
  } catch {
    /* ignore */
  }

  const status = await ctx.reply("⏳ Memulai broadcast...");
  const statusChatId = status.chat.id;
  const statusMsgId = status.message_id;

  const result = await runBroadcast(ctx.api, pending.chatId, pending.messageId, async (done, total, r) => {
    try {
      await ctx.api.editMessageText(
        statusChatId,
        statusMsgId,
        `⏳ Broadcast berjalan...\n${done}/${total}\n✅ Terkirim: ${r.sent} | ❌ Gagal: ${r.failed} | 🚫 Blokir: ${r.blocked}`,
      );
    } catch {
      /* abaikan rate-limit edit */
    }
  });

  try {
    await ctx.api.editMessageText(
      statusChatId,
      statusMsgId,
      `✅ <b>Broadcast selesai</b>\n\n` +
        `Target: ${result.total}\n` +
        `✅ Terkirim: <b>${result.sent}</b>\n` +
        `❌ Gagal: <b>${result.failed}</b>\n` +
        `🚫 Memblokir bot (dilewati): <b>${result.blocked}</b>`,
      { parse_mode: "HTML" },
    );
  } catch {
    /* ignore */
  }
});

/* --- Moderasi (dari log) --- */
adminCallbacks.callbackQuery(/^mod:del:(-?\d+)$/, async (ctx) => {
  const msgId = Number(ctx.match![1]);
  try {
    await ctx.api.deleteMessage(config.channelId, msgId);
    await ctx.answerCallbackQuery({ text: "🗑 Menfess dihapus dari channel." });
    try {
      await ctx.editMessageText("🗑 <i>Menfess ini sudah dihapus dari channel.</i>", { parse_mode: "HTML" });
    } catch {
      /* ignore */
    }
  } catch (err) {
    await ctx.answerCallbackQuery({ text: "Gagal hapus (mungkin sudah terhapus).", show_alert: true });
    console.warn("[mod:del]", (err as Error).message);
  }
});
adminCallbacks.callbackQuery(/^mod:ban:(\d+)$/, async (ctx) => {
  const id = Number(ctx.match![1]);
  if (isAdmin(id)) {
    await ctx.answerCallbackQuery({ text: "Tidak bisa ban admin.", show_alert: true });
    return;
  }
  setBanned(id, true);
  await ctx.answerCallbackQuery({ text: `🔨 User ${id} di-ban.` });
});
