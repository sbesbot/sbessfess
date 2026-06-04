import { db } from "./index.js";

/**
 * Semua pengaturan bot disimpan sebagai key-value di tabel `settings`,
 * sehingga admin bisa mengubahnya saat bot berjalan tanpa redeploy.
 */
export type SettingKey =
  | "char_limit"
  | "daily_text_limit"
  | "daily_media_limit"
  | "cooldown_seconds"
  | "rules_text"
  | "welcome_text"
  | "block_links"
  | "block_username"
  | "force_sub_enabled"
  | "antispam_duplicate"
  | "media_enabled"
  | "log_enabled"
  | "bot_active" // "1" = bot ON, "0" = OFF (maintenance)
  | "category_mode" // "off" | "optional" | "required"
  | "categories_seeded" // flag internal: hashtag bawaan sudah di-seed
  | "report_bot"; // username bot laporan; kosong = belum diset

const DEFAULTS: Record<SettingKey, string> = {
  char_limit: "250",
  daily_text_limit: "5",
  daily_media_limit: "2",
  cooldown_seconds: "30",
  rules_text: [
    "⚠️ <b>Peraturan sbesfess</b>",
    "- Maksimal 250 karakter per pesan",
    "- Wajib menyertakan hashtag #sbes",
    "- Dilarang kata kasar / toxic",
    "- Dilarang menyertakan link",
    "- Dilarang format @username",
    "- Dilarang spam pesan yang sama",
  ].join("\n"),
  welcome_text: "🎉 Selamat datang di sbesfess!\n\nKirim menfess bebas (teks/foto/video) dan sertakan #sbes. Bot akan meneruskannya ke channel secara anonim.",
  block_links: "1",
  block_username: "1",
  force_sub_enabled: "0",
  antispam_duplicate: "1",
  media_enabled: "1",
  log_enabled: "1",
  bot_active: "1",
  category_mode: "required",
  categories_seeded: "0",
  report_bot: "",
};

export type CategoryMode = "off" | "optional" | "required";

export function getCategoryMode(): CategoryMode {
  const v = getSetting("category_mode");
  return v === "off" || v === "required" ? v : "optional";
}

const getStmt = db.prepare<[string]>("SELECT value FROM settings WHERE key = ?");
const setStmt = db.prepare<[string, string]>(
  "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
);

export function getSetting(key: SettingKey): string {
  const row = getStmt.get(key) as { value: string } | undefined;
  return row?.value ?? DEFAULTS[key];
}

export function getNumberSetting(key: SettingKey): number {
  return Number(getSetting(key));
}

export function getBoolSetting(key: SettingKey): boolean {
  return getSetting(key) === "1";
}

export function setSetting(key: SettingKey, value: string): void {
  setStmt.run(key, value);
}

export function setBoolSetting(key: SettingKey, value: boolean): void {
  setSetting(key, value ? "1" : "0");
}

/** Isi nilai default ke DB pada start pertama (agar bisa ditampilkan/diubah). */
export function seedSettings(): void {
  const tx = db.transaction(() => {
    for (const [key, value] of Object.entries(DEFAULTS)) {
      if (getStmt.get(key) === undefined) setStmt.run(key, value);
    }
  });
  tx();
}
