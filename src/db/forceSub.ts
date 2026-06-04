import { db } from "./index.js";

export interface ForceSubRow {
  chat_id: string; // @username atau -100...
  title: string | null;
  invite_link: string | null;
  created_at: number;
}

export function addForceSubChannel(chatId: string, title: string | null, inviteLink: string | null): void {
  db.prepare(
    `INSERT INTO force_sub_channels (chat_id, title, invite_link, created_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(chat_id) DO UPDATE SET title = excluded.title, invite_link = excluded.invite_link`,
  ).run(chatId, title, inviteLink, Date.now());
}

export function removeForceSubChannel(chatId: string): boolean {
  const info = db.prepare("DELETE FROM force_sub_channels WHERE chat_id = ?").run(chatId);
  return info.changes > 0;
}

export function listForceSubChannels(): ForceSubRow[] {
  return db.prepare("SELECT * FROM force_sub_channels ORDER BY created_at").all() as ForceSubRow[];
}
