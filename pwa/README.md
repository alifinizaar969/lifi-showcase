# Li-Fi · aplikasi (PWA + Cloudflare Worker)

Folder ini berisi aplikasi Li-Fi yang dibuka di iPhone dan server di belakangnya. Semua yang ada di sini (kecuali `uji/`) ikut terpasang ke Cloudflare setiap kali masuk ke `main`.

| Folder / berkas | Isi |
|---|---|
| `src/` | Cloudflare Worker (ES modules). Pintu masuk `index.js` (rute API + cron tiap menit) |
| `public/` | Tampilan PWA statis: `index.html`, `app.js`, `app.css` (hasil Tailwind), `sw.js` (service worker, naikkan `VERSI` setiap mengubah `public/`), `manifest.webmanifest`, `ikon/`, `fonts/`, `maskot/` |
| `ui/` | Sumber Tailwind (`gaya.css`, `tailwind.config.js`) → `npm run css` menghasilkan `public/app.css` |
| `migrations/` | Skema D1 `lifi-db` (`0001…`), diterapkan otomatis saat deploy |
| `uji/` | Uji lokal dan uji mutu, **tidak** ikut terpasang. Cara pakai: lihat bagian di bawah |
| `wrangler.toml` | Konfigurasi Worker (binding D1, aset, cron, variabel biasa) |
| `.dev.vars.contoh` | Daftar nama variabel lokal (nilai asli tidak pernah di-commit) |

## Menjalankan di komputer

```bash
cd pwa
npm ci
npm run css                                   # setelah mengubah kelas Tailwind
cp uji/.dev.vars.uji.contoh .dev.vars         # nilai palsu + server tiruan (atau ../.env.example untuk nilai asli)
npx wrangler d1 migrations apply DB --local </dev/null
npx wrangler dev --port 8787                  # http://localhost:8787, sandi uji: sandi-uji-123
python3 uji/alat/semua.py                     # semua uji dari keadaan bersih
```

## Memasang ke production

Jangan deploy manual. Merge ke `main` → GitHub Actions **Li-Fi · Deploy** (`.github/workflows/lifi-pwa.yml`) menerapkan migrasi dan memasang Worker + tampilan. Daftar secret yang dibutuhkan ada di [`../.env.example`](../.env.example).
