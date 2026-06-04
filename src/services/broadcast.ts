import type { Api } from "grammy";
import { GrammyError } from "grammy";
import { getBroadcastTargets, setBlocked } from "../db/users.js";

export interface BroadcastResult {
  total: number;
  sent: number;
  failed: number;
  blocked: number;
}

/**
 * Broadcast dengan menyalin (copy) pesan admin ke seluruh target.
 * Rate limit ditangani otomatis oleh apiThrottler + autoRetry (lihat bot.ts),
 * jadi di sini cukup iterasi + tangani error per-user.
 * - 403 (user memblokir bot) => tandai is_blocked, jangan dikirimi lagi.
 */
export async function runBroadcast(
  api: Api,
  fromChatId: number,
  messageId: number,
  onProgress: (done: number, total: number, r: BroadcastResult) => Promise<void> | void,
): Promise<BroadcastResult> {
  const targets = getBroadcastTargets();
  const result: BroadcastResult = { total: targets.length, sent: 0, failed: 0, blocked: 0 };

  for (let i = 0; i < targets.length; i++) {
    const uid = targets[i]!;
    try {
      await api.copyMessage(uid, fromChatId, messageId);
      result.sent++;
    } catch (err) {
      if (err instanceof GrammyError && (err.error_code === 403)) {
        setBlocked(uid, true);
        result.blocked++;
      } else {
        result.failed++;
      }
    }
    // Laporkan progres tiap 25 user (atau di akhir)
    if ((i + 1) % 25 === 0 || i === targets.length - 1) {
      await onProgress(i + 1, targets.length, result);
    }
  }
  return result;
}
