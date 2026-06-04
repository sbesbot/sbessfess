import { InlineKeyboard } from "grammy";

/**
 * Konvensi callback data: "<scope>:<action>[:<arg>]".
 * Scope: tox(toxic), fs(force-sub), lim(limit), prem(premium), ban, bc(broadcast),
 * rule, mod(moderasi), nav(navigasi umum), fsub(verifikasi force-sub user).
 */

/** Tombol batal generik yang menutup flow & membersihkan state `awaiting`. */
export function cancelKeyboard() {
  return new InlineKeyboard().text("❌ Batal", "nav:cancel");
}

export function backInline(cb: string, label = "⬅️ Kembali") {
  return new InlineKeyboard().text(label, cb);
}
