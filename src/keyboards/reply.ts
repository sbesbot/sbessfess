import { Keyboard } from "grammy";

/** ===== Label tombol reply-keyboard (dipakai juga untuk routing `bot.hears`). ===== */

// Menu user
export const BTN_COMPOSE = "✍️ Kirim Menfess";
export const BTN_REPORT = "🚨 Laporan";
export const BTN_STATUS = "📊 Status Saya";
export const BTN_ADMIN = "⚙️ Panel Admin";

// Menu admin
export const BTN_A_STATS = "📊 Statistik";
export const BTN_A_BROADCAST = "📢 Broadcast";
export const BTN_A_TOXIC = "🚫 Kata Terlarang";
export const BTN_A_FORCESUB = "🔒 Force Subscribe";
export const BTN_A_RULES = "📜 Atur Peraturan";
export const BTN_A_LIMITS = "⚙️ Atur Limit";
export const BTN_A_PREMIUM = "💎 Premium";
export const BTN_A_BAN = "🔨 Ban User";
export const BTN_A_CATEGORY = "🏷 Hashtag";
export const BTN_A_BOTSTATUS = "🔌 Status Bot";
export const BTN_A_BACK = "⬅️ Kembali ke Menu User";

/** Semua label admin — untuk menolak akses kalau non-admin menekan (jarang, tapi aman). */
export const ADMIN_BUTTON_LABELS = [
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
];

/** Keyboard menu user. Tombol Panel Admin hanya muncul untuk admin. */
export function userKeyboard(isAdminUser: boolean) {
  const kb = new Keyboard().text(BTN_COMPOSE).row().text(BTN_REPORT).text(BTN_STATUS);
  if (isAdminUser) kb.row().text(BTN_ADMIN);
  return kb.resized().persistent();
}

/** Keyboard menu admin (fitur-fitur admin). */
export function adminKeyboard() {
  return new Keyboard()
    .text(BTN_A_STATS)
    .text(BTN_A_BROADCAST)
    .row()
    .text(BTN_A_TOXIC)
    .text(BTN_A_FORCESUB)
    .row()
    .text(BTN_A_RULES)
    .text(BTN_A_LIMITS)
    .row()
    .text(BTN_A_PREMIUM)
    .text(BTN_A_BAN)
    .row()
    .text(BTN_A_CATEGORY)
    .text(BTN_A_BOTSTATUS)
    .row()
    .text(BTN_A_BACK)
    .resized()
    .persistent();
}
