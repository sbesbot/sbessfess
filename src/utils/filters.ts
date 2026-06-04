/** Deteksi link/URL dalam teks. */
const URL_REGEX =
  /(https?:\/\/|www\.)[^\s]+|\b[a-z0-9-]+\.(com|net|org|io|me|co|id|xyz|info|biz|link|gg|tv|app|site|online|store|shop|live|ru|cc)\b|t\.me\/[^\s]+/i;

/** Deteksi format @username (mention). Minimal 5 karakter sesuai aturan Telegram. */
const USERNAME_REGEX = /(^|[^\w])@[a-zA-Z][a-zA-Z0-9_]{4,}/;

export function containsLink(text: string): boolean {
  return URL_REGEX.test(text);
}

export function containsUsername(text: string): boolean {
  return USERNAME_REGEX.test(text);
}
