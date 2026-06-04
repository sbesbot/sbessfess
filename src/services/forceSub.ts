import type { Api } from "grammy";
import { getBoolSetting } from "../db/settings.js";
import { listForceSubChannels, type ForceSubRow } from "../db/forceSub.js";

/** chat_id disimpan sebagai string; ubah ke number bila numerik (-100...), biarkan @username. */
export function coerceChatId(raw: string): string | number {
  if (raw.startsWith("@")) return raw;
  const n = Number(raw);
  return Number.isInteger(n) ? n : raw;
}

const NOT_JOINED = new Set(["left", "kicked"]);

/**
 * Kembalikan daftar channel force-sub yang BELUM di-join user.
 * Jika fitur nonaktif atau tak ada channel, kembalikan array kosong.
 * Channel yang tidak bisa diverifikasi (bot bukan admin/ID salah) di-skip
 * agar user tidak terkunci karena salah konfigurasi.
 */
export async function getMissingForceSubs(api: Api, userId: number): Promise<ForceSubRow[]> {
  if (!getBoolSetting("force_sub_enabled")) return [];
  const channels = listForceSubChannels();
  if (channels.length === 0) return [];

  const missing: ForceSubRow[] = [];
  for (const ch of channels) {
    try {
      const member = await api.getChatMember(coerceChatId(ch.chat_id), userId);
      if (NOT_JOINED.has(member.status)) missing.push(ch);
    } catch (err) {
      console.warn(`[force-sub] tidak bisa cek "${ch.chat_id}" (bot harus admin di sana?):`, (err as Error).message);
    }
  }
  return missing;
}
