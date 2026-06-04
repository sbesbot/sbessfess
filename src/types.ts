import type { Context, SessionFlavor } from "grammy";

/** Aksi multi-langkah yang sedang menunggu input teks berikutnya dari user/admin. */
export type AwaitingAction =
  | "add_toxic"
  | "set_rules"
  | "set_welcome"
  | "set_char_limit"
  | "set_text_limit"
  | "set_media_limit"
  | "set_cooldown"
  | "add_forcesub"
  | "add_premium"
  | "add_category"
  | "set_report_bot"
  | "ban_user"
  | "unban_user"
  | "broadcast_compose";

export type MenfessType = "text" | "media";

/** Data sebuah menfess yang siap divalidasi/diposting. */
export interface MenfessPayload {
  userId: number;
  fromChatId: number; // chat asal (sama dengan userId untuk private chat)
  type: MenfessType;
  /** Teks body (text) atau caption (media). Dipakai validasi, char limit & cek hashtag. */
  text: string;
  /** message_id yang akan di-copy ke channel (>1 untuk album). */
  messageIds: number[];
  /** file_unique_id media (untuk hash duplikat). */
  fileUniqueIds: string[];
  /** Nama tampilan pengirim (untuk log moderasi). */
  senderName: string;
  senderUsername: string | null;
}

export interface SessionData {
  /** Level menu reply-keyboard yang sedang aktif. */
  menu: "user" | "admin";
  /** Jika diisi, pesan teks/media berikutnya dirutekan ke handler aksi ini, bukan jadi menfess. */
  awaiting: AwaitingAction | null;
  /** Pesan broadcast yang sudah disiapkan admin & menunggu konfirmasi. */
  pendingBroadcast: { chatId: number; messageId: number } | null;
}

export type BotContext = Context & SessionFlavor<SessionData>;

export function initialSession(): SessionData {
  return { menu: "user", awaiting: null, pendingBroadcast: null };
}
