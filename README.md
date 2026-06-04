# sbesfess Telegram Bot

Bot menfess bebas untuk channel sbesfess, dibuat dengan **grammY + TypeScript + SQLite**.
User mengirim pesan ke bot → bot meneruskannya secara **anonim** ke channel. Admin punya panel
lengkap untuk mengatur bot tanpa perlu redeploy.

## ✨ Fitur

**Sisi User**
- Kirim menfess **teks**, **foto**, **video**, dan **album** (multi-foto/video) + caption.
- Diteruskan anonim ke channel (tanpa jejak pengirim).
- **Wajib menyisipkan hashtag `#sbes`** di setiap menfess. Bot menampilkan panduan format; kalau tidak ada atau salah hashtag, menfess ditolak dan user diminta mengulang. (case-insensitive)
- Lihat **peraturan** & **status kuota** sendiri.
- Limit harian **rolling 24 jam** (terpisah untuk teks & media). User **premium = tanpa batas**.

**Sisi Admin (Panel Admin)**
- 📊 **Statistik** — total user, aktif, premium, banned, jumlah menfess.
- 📢 **Broadcast** — sebar pesan ke semua user (anti rate-limit, auto-skip yang memblokir bot).
- 🚫 **Kata Terlarang** — menfess yang mengandung kata ini ditolak otomatis (tahan bypass leetspeak/spasi).
- 🔒 **Force Subscribe** — wajib join channel tertentu (bisa banyak) sebelum bisa kirim menfess.
- 📜 **Atur Peraturan & Sapaan** — diedit langsung dari bot.
- ⚙️ **Atur Limit** — batas karakter, limit teks/media per hari, cooldown, toggle filter link/@username/anti-duplikat/media.
- 💎 **Premium** — tambah user premium **by ID + durasi** (auto-expire), perpanjang, cabut.
- 🔨 **Ban User** — blokir/unblokir user by ID.
- 🏷 **Hashtag** — format default menfess bebas memakai `#sbes` dan mode wajib.
- 🔌 **Status Bot (ON/OFF)** — matikan/hidupkan bot. Saat OFF, semua menfess user ditolak dengan pesan maintenance (admin tetap bisa untuk uji coba).
- 🚨 **Laporan** (sisi user) — tombol yang mengarahkan user ke bot laporan setelah disetel admin.
- 🛡 **Moderation log** — tiap menfess yang tayang dikirim salinannya ke admin dengan tombol **🗑 Hapus dari Channel** & **🔨 Ban Pengirim**.

UX: **reply keyboard** untuk navigasi fitur, **inline keyboard** untuk flow di dalam tiap fitur.

## 🚢 Deploy
Mau host 24 jam (GitHub + Railway)? Ikuti **[DEPLOY.md](DEPLOY.md)** — termasuk langkah penting pasang **Volume** agar database tidak hilang saat re-deploy.

## 🛠 Prasyarat
- Node.js 18+ (disarankan 20/22).
- Bot Telegram dari [@BotFather](https://t.me/BotFather) yang **sudah jadi admin di channel** (izin "Post Messages").

## 🚀 Cara Pakai

```bash
# 1. Install dependency
npm install

# 2. Siapkan konfigurasi
cp .env.example .env
#   lalu isi BOT_TOKEN, CHANNEL_ID, ADMIN_IDS di file .env

# 3. Jalankan
npm start          # produksi
npm run dev        # mode dev (auto-reload saat file berubah)
```

### Isi `.env`
| Variabel       | Wajib | Keterangan |
|----------------|:----:|------------|
| `BOT_TOKEN`    | ✅ | Token dari @BotFather |
| `CHANNEL_ID`   | ✅ | `@sbesfess` (publik) atau `-100xxxxxxxxxx` (privat). Bot harus admin di sini. |
| `ADMIN_IDS`    | ✅ | ID Telegram admin, pisah koma. Cek ID via [@userinfobot](https://t.me/userinfobot). |
| `LOG_CHAT_ID`  | ❌ | Tujuan log moderasi. Kosong = DM admin pertama. |
| `DATABASE_PATH`| ❌ | Path file DB (default `./data/bot.db`). |

## 📂 Struktur

```
src/
  bot.ts              # entry: plugin, session, routing, jalankan bot
  config.ts           # loader environment
  types.ts            # tipe context & session
  db/                 # SQLite: skema + repository (users, settings, menfess, toxic, forceSub)
  utils/              # normalize(toxic), filters(link/username), hash, time(WIB), html
  keyboards/          # reply & inline keyboard
  services/           # menfess (pipeline validasi+posting), broadcast, forceSub
  features/           # start, menfess, rules, status, common, admin/
```

## 🧭 Cara kerja singkat
1. User `/start` → lihat sapaan + peraturan (kalau force-sub aktif, diarahkan join dulu).
2. User kirim pesan → divalidasi berurutan: **ban → force-sub → media on? → kosong → batas karakter → kata terlarang → link → @username → duplikat → cooldown → limit harian** → lolos: di-copy anonim ke channel.
3. Salinan + tombol moderasi dikirim ke admin.

## ⚙️ Catatan teknis
- **Limit rolling 24 jam**: dihitung dari `menfess_log` (jumlah kiriman dalam 24 jam terakhir), kuota bertambah lagi 24 jam setelah kiriman tertua.
- **Anti rate-limit**: `apiThrottler` menjaga ≤ batas Telegram, `autoRetry` menangani 429 otomatis — penting untuk broadcast skala besar.
- **Admin**: ditentukan via `ADMIN_IDS` di `.env` (tidak ada UI tambah admin demi keamanan).
- **Database**: SQLite (mode WAL). Untuk skala sangat besar, repository sudah dipisah sehingga mudah dimigrasi ke PostgreSQL.
- Hosting: jalankan di VPS / Railway / Fly.io. Pastikan folder `data/` ikut ter-backup.
