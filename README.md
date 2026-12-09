# Narrative Rotation Tracker — Solana
### CoinGecko Long Tail Hackathon (Superteam × Solana), 1–15 Des 2026

Tracker rotasi narasi/sektor Solana week-on-week + catatan mingguan otomatis,
ditambah seksi onchain Solana (pool terbaru & trending). Static site, tanpa backend,
tanpa API key, tanpa akun.

## Setup — cara jalan lokal

```bash
# 1. Masuk folder repo
cd repo

# 2a. Jalankan TANPA proxy (mode lama, direct tanpa key):
python3 -m http.server 8000
# 2b. ATAU jalankan DENGAN proxy (disarankan — key Demo dipakai server-side):
#     cp .env.example .env   # lalu isi CG_DEMO_KEY di .env (JANGAN commit)
#     SERVE_STATIC=1 node server/proxy.js   # sajikan site + proxy di :3000
#     Tanpa CG_DEMO_KEY pun proxy tetap jalan (mode akses publik).

# 3. Buka di browser
# http://localhost:8000   (mode 2a)
# http://localhost:3000   (mode 2b)
```

Tidak ada build step, tidak ada dependensi yang diinstal. Chart.js di-vendor lokal
(`js/vendor/chart.umd.min.js`, v4.4.1, MIT) sehingga dashboard tidak bergantung pada
CDN; bila file itu pun gagal termuat, grafik diganti fallback SVG otomatis dan tabel
tetap tampil.

## Deploy (Render, free)

1. Repo GitHub publik `narrative-rotation-tracker` harus ada dulu (lihat
   `REPORT-BUILD.md` langkah 5 bila repo belum dibuat).
2. Render dashboard (akun `mirdimurdi@gmail.com`) > New > Blueprint > hubungkan
   repo. `render.yaml` membuat 2 service free: static site
   `narrative-rotation-tracker` + web service `narrative-rotation-proxy`.
3. **WAJIB:** isi `CG_DEMO_KEY` di dashboard Render (service proxy >
   Environment). Key tidak ada di repo.
4. URL live: `https://narrative-rotation-tracker.onrender.com`
   (bila nama sudah dipakai Render menambahkan akhiran — sesuaikan dari
   dashboard). Proxy: `https://narrative-rotation-proxy.onrender.com`.
5. Free plan: proxy tidur setelah 15 menit idle, bangun ~1 menit. Bila load
   pertama fallback direct (proxy tidur), tekan Refresh data setelah proxy
   bangun — probe diulang tiap Refresh.

## .env

App ini memakai **CoinGecko Demo API key** — tapi key **tidak pernah** ada di
frontend, repo, atau chat. Key hanya dibaca `server/proxy.js` dari env
`CG_DEMO_KEY` (isi lewat `.env` lokal yang di-gitignore, atau env var di
dashboard Render saat deploy). Tanpa key, proxy tetap jalan dan meneruskan
request tanpa header (mode akses publik, sama seperti sebelum ada key).

```bash
cp .env.example .env   # lalu isi CG_DEMO_KEY=... di .env
```

## How CoinGecko API is used

Base URL direct: `https://api.coingecko.com/api/v3`. Di deploy, semua panggilan
lewat proxy relatif `/api/...` (`server/proxy.js`) yang menambahkan header
`x-cg-demo-api-key` dari env server — browser tidak pernah melihat key.
Bila proxy tidak tersedia (mis. dibuka via `python -m http.server`), app
otomatis fallback ke direct tanpa key (mode lama tetap jalan).

| Endpoint | Dipakai untuk | Status tanpa key |
|---|---|---|
| `GET /coins/categories?order=market_cap_desc` | Pangsa pasar 8 sektor, market cap, `market_cap_change_24h`, volume 24j | ✅ 200, 783 kategori |
| `GET /onchain/networks/solana/new_pools?page=1,2` | Pool Solana terbaru + `pool_created_at` + `dex_id` (proksi launchpad) | ⚠️ Sejak 9 Des 2026: tanpa key **tidak stabil** — kadang 200, kadang 401 "Requests without API key are not allowed" — jalur andal: proxy + Demo key |
| `GET /onchain/networks/solana/trending_pools?page=1` | 20 pool Solana trending + volume/transaksi 24j | ✅ 200, halaman 1 saja (terverifikasi 9 Des 2026) |
| `GET /ping` | Deteksi proxy (gratis, tanpa kredit) + sanity check | ✅ 200 |

**Plan Demo (terdokumentasi CoinGecko):** 10.000 call credits/bulan, 100 call/menit.
App hemat kredit: cache `localStorage` (kategori 5 menit, onchain 2 menit),
panggilan berurutan + jeda 1,2 detik, retry backoff hanya pada 401/429.

**Sektor yang dipantau (8):** Solana Meme, Solana Token-2022, Pump.fun Ecosystem
(ketiganya Solana-native) + Meme, AI, DePIN, Gaming, DeFi (narasi cross-chain).
Kategori `solana-ecosystem` **sengaja tidak dipakai** sebagai deret utama karena
`market_cap`-nya `null` (terverifikasi). Hanya kategori dengan `market_cap` dan
`market_cap_change_24h` non-null yang tampil.

**Metodologi pangsa:** pangsa = market cap sektor / total market cap 8 sektor.
Kolom "24 jam lalu" adalah nilai tersirat dari `market_cap_change_24h`
(`mcap / (1 + chg/100)`) — bukan histori tersimpan. Histori week-on-week penuh
terbentuk dari snapshot lokal yang disimpan di `localStorage` tiap kunjungan
(grafik "Histori snapshot", maks 60 snapshot); kunjungan pertama hanya punya 1 titik.

**Rate limit:** CoinGecko tanpa key menyamarkan pembatasan laju sebagai HTTP 401
setelah ~70 call/menit (terverifikasi: `new_pools` sempat 401, normal lagi setelah
jeda 25 detik). Sejak 9 Des 2026, `new_pools` tanpa key TIDAK STABIL: 401 dengan pesan
key-required teramati 06:21 UTC, lalu 200 lagi 06:29 UTC — proxy + Demo key adalah
jalur andalnya. App mengatasinya dengan: panggilan berurutan + jeda 1,2 detik,
cache `localStorage` (kategori 5 menit, onchain 2 menit), retry backoff eksponensial
pada 401/429 (maks 3x), dan tombol Refresh manual. Bila API gagal, UI menampilkan
error jujur — **tidak ada angka karangan**.

## How Solana is used

- **Onchain data Solana (inti):** pool terbaru & trending dari jaringan Solana via
  endpoint onchain CoinGecko di atas — nama pool, waktu pembuatan (UTC), DEX
  (`pump-fun`, `pumpswap`, `raydium`, `orca`, `meteora-*`), FDV, volume & transaksi 24j.
- **Sektor Solana:** 3 kategori Solana-native (Solana Meme, Token-2022, Pump.fun
  Ecosystem) sebagai inti tracker rotasi; narasi cross-chain dipantau sebagai pembanding.
- **Catatan mingguan** memakai data onchain (jumlah pool terbaru, DEX paling aktif)
  bersama data sektor.

## Struktur kode (siap-ekstensi)

```
index.html            — satu halaman dashboard
css/style.css         — tema gelap
js/config.js          — daftar sektor, TTL cache, jeda antar-call, path proxy
js/coingecko.js       — fetch + cache + backoff + deteksi proxy (satu-satunya tempat yang bicara ke API)
js/rotation.js        — pangsa pasar, histori snapshot, catatan mingguan rule-based, chart
js/onchain.js         — render new_pools + trending_pools
js/app.js             — orchestrator (urutan muat + refresh)
js/modules/survival.js— STUB Launchpad Survival Study (belum aktif, butuh Analyst key)
server/proxy.js       — proxy Node zero-dependency: tambah header Demo key server-side
tests/unit.test.mjs   — test unit (node, tanpa dependensi): computeShares, escape, timeout, deteksi proxy
```

Modul dipisah per fitur: `survival.js` bisa diaktifkan nanti tanpa mengubah
`rotation.js`/`onchain.js`.

## Roadmap

- **Launchpad Survival Study** (AKTIF minimal, 9 Des 2026): kohort pool terbaru
  dicatat saat lahir ke `localStorage`, dicek ulang maks 20 pool/load via detail pool
  (reserve ≥ $1.000 + volume 24j &gt; 0 = hidup), tampil % hidup + bucket umur
  (&lt;1 jam, 1–24 jam, &gt;24 jam). **Jujur: bukan hari ke-7/ke-30** — klaim itu butuh
  7–30 hari data dan hackathon baru seminggu. Cek ulang butuh Demo key via proxy
  (detail pool &amp; OHLCV kadang 401 tanpa key, terverifikasi 9 Des 2026); tanpa key bagian
  ini menampilkan alasannya, bukan angka karangan.
- Berikutnya bila ada waktu: klaim hari ke-7/ke-30 betulan setelah kohort cukup umur,
  dan % hidup per launchpad (dex) bila kohort per dex sudah besar.

## Screenshot

Lihat `screenshots/` (desktop, data live 7 Des 2026).

## Atribusi

Data by CoinGecko — atribusi tampil di setiap seksi yang memakai data CoinGecko.
