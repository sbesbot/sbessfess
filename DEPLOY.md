# Panduan Deploy

Dua tahap: **(1) push ke GitHub**, lalu **(2) deploy ke Railway**.

---

## 1) Push ke GitHub

Bot token & data TIDAK ikut ter-push (sudah diabaikan lewat `.gitignore`: `.env`, `node_modules/`, `data/`).

Buat repo kosong dulu di GitHub (tanpa README/license biar tidak konflik), lalu jalankan di folder project:

```bash
cd "/path/ke/folder-project"

git init
git add .
git commit -m "sbesfess bot - initial commit"
git branch -M main

# ganti URL di bawah dengan repo kamu
git remote add origin https://github.com/USERNAME/NAMA_REPO.git
git push -u origin main
```

Kalau diminta login, pakai **Personal Access Token** GitHub sebagai password
(Settings → Developer settings → Personal access tokens → izin `repo`).

Update berikutnya cukup:
```bash
git add .
git commit -m "deskripsi perubahan"
git push
```

---

## 2) Deploy ke Railway

1. Buka [railway.app](https://railway.app) → login pakai GitHub.
2. **New Project → Deploy from GitHub repo** → pilih repo bot kamu.
   Railway otomatis mendeteksi Node + menjalankan `npm install` lalu `npm start`.
3. Buka tab **Variables**, tambahkan environment variable (sama seperti `.env`):

   | Key | Value |
   |-----|-------|
   | `BOT_TOKEN` | token dari @BotFather |
   | `CHANNEL_ID` | `@sbesfess` (atau `-100...`) |
   | `ADMIN_IDS` | ID Telegram admin (pisah koma kalau lebih dari satu) |
   | `LOG_CHAT_ID` | ID grup/channel log (`-100...`) |
   | `DATABASE_PATH` | `/data/bot.db` |

4. ⚠️ **WAJIB — pasang Volume biar database tidak hilang.**
   Filesystem Railway itu *ephemeral*: setiap re-deploy/restart, file ke-reset.
   Kalau tanpa volume, **semua user, premium, hashtag, setting akan hilang** tiap deploy.
   - Di service → **Settings → Volumes → New Volume**.
   - **Mount path:** `/data`
   - Pastikan `DATABASE_PATH=/data/bot.db` (sesuai mount path di atas).

5. **Deploy**. Cek tab **Deploy Logs**, harus muncul:
   ```
   ✅ Bot @basefesst_bot berjalan.
   ```
6. Bot pakai *long polling*, jadi **tidak perlu domain/port**. Kalau Railway minta
   "expose a port", abaikan — ini worker, bukan web server.

### Update bot setelah deploy
Tinggal `git push` ke GitHub → Railway otomatis re-deploy. Data aman karena di volume.

---

## Troubleshooting

**Build gagal di `better-sqlite3` / `gyp ERR! find Python` / "No prebuilt binaries found (target=24...)"**
Itu karena Railway memakai Node terlalu baru (24) yang belum punya binary siap pakai untuk `better-sqlite3`, lalu mencoba compile (butuh Python). Solusinya sudah dipasang di project: **Node dipin ke 22** lewat `engines.node` di `package.json` + file `.nvmrc`. Pastikan kedua file itu ikut ter-push, lalu redeploy.

Kalau Railway *masih* memakai Node 24, tambahkan variable ini di Railway lalu redeploy:
```
NIXPACKS_NODE_VERSION=22
```

## Catatan
- Jangan jalankan bot di lokal dan di Railway **bersamaan** dengan token yang sama — Telegram cuma izinkan satu poller. Matikan yang lokal saat sudah live di Railway.
- Ganti token? Update variable `BOT_TOKEN` di Railway lalu redeploy.
- Backup: download file di volume `/data/bot.db` secara berkala (lewat Railway CLI/shell) untuk jaga-jaga.
