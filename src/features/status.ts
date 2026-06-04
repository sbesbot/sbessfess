import type { BotContext } from "../types.js";
import { getQuotaInfo } from "../services/menfess.js";
import { formatDuration, formatWIB } from "../utils/time.js";

/** Tampilkan status kuota user (tombol "📊 Status Saya"). */
export async function showStatus(ctx: BotContext): Promise<void> {
  const q = getQuotaInfo(ctx.from!.id);

  const lines: string[] = ["📊 <b>Status Kamu</b>", ""];

  if (q.premium) {
    lines.push("💎 <b>Premium AKTIF</b> — kirim menfess tanpa batas!");
    if (q.premiumUntil) lines.push(`Berlaku sampai: <b>${formatWIB(q.premiumUntil)}</b>`);
  } else {
    lines.push("👤 Status: User Biasa");
    lines.push("");
    lines.push(`✍️ Teks: <b>${q.text.used}/${q.text.limit}</b> terpakai (sisa ${q.text.remaining})`);
    if (q.text.remaining === 0 && q.text.resetMs > 0) {
      lines.push(`   ↳ kuota teks bertambah dalam ${formatDuration(q.text.resetMs)}`);
    }
    lines.push(`🖼 Media: <b>${q.media.used}/${q.media.limit}</b> terpakai (sisa ${q.media.remaining})`);
    if (q.media.remaining === 0 && q.media.resetMs > 0) {
      lines.push(`   ↳ kuota media bertambah dalam ${formatDuration(q.media.resetMs)}`);
    }
    lines.push("");
    lines.push("💡 Limit memakai sistem rolling 24 jam per kiriman.");
  }

  await ctx.reply(lines.join("\n"), { parse_mode: "HTML" });
}
