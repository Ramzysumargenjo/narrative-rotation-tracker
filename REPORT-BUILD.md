# REPORT-BUILD — Narrative Rotation Tracker

**Tanggal build:** 7 Des 2026, ~17:15–17:40 WIB
**Lokasi:** `~/workspace/crypto/hackathon/coingecko-long-tail/repo/`
**Status:** App jalan lokal, terverifikasi dengan data live CoinGecko.

## Yang dibangun

Static site tanpa backend, tanpa API key, tanpa akun. Satu halaman dashboard:

1. **Pangsa pasar sektor Solana week-on-week** — 8 sektor: Solana Meme, Solana
   Token-2022, Pump.fun Ecosystem (Solana-native) + Meme, AI, DePIN, Gaming, DeFi
   (narasi cross-chain). Tabel market cap / pangsa kini / pangsa 24j lalu (tersirat
   dari `market_cap_change_24h`) / Δ pangsa (pp) / 24j % / volume 24j, plus 2 chart
   Chart.js (bar kini vs 24j lalu; line histori snapshot lokal). `solana-ecosystem`
   sengaja TIDAK dipakai — market cap-nya `null` (terverifikasi).
2. **Catatan mingguan otomatis** — rule-based dari data: rotasi terbesar, performa
   24j tertinggi/terendah, volume terbesar + porsinya, posisi Solana Meme, aktivitas
   onchain. Semua angka konkret, bukan teks generik.
3. **Onchain Solana** — pool terbaru (maks 40: 2 halaman × 20) + 20 trending pools,
   dengan `pool_created_at`, `dex_id` (proksi launchpad), FDV, volume & transaksi 24j.
4. **Cache + refresh:** localStorage (kategori 5 mnt, onchain 2 mnt), tombol Refresh
   manual, stempel "Data per HH:MM WIB · sumber CoinGecko". Atribusi "Data by
   CoinGecko" di setiap seksi data.
5. **Siap-ekstensi:** modul terpisah per fitur (`config.js`, `coingecko.js`,
   `rotation.js`, `onchain.js`, `app.js`); `js/modules/survival.js` adalah STUB
   Launchpad Survival Study (antarmuka + alasan belum aktif), tidak dibangun
   karena datanya 401 tanpa key.
6. **README.md** lengkap (setup, `.env.example` kosong, "How CoinGecko API is used",
   "How Solana is used", roadmap), `.gitignore` (`.env`), git init lokal (belum push —
   remote GitHub belum ada). Tidak ada API key di mana pun (grep terverifikasi).

## Cara jalan

```bash
cd repo && python3 -m http.server 8000   # lalu buka http://localhost:8000
```

Server verifikasi jalan di **port 8000** saat build ini (proses background dari sesi
build; kalau mati, jalankan perintah di atas).

## Hasil verifikasi (7 Des 2026, ~10:35 WIB)

- `node --check` lolos untuk semua 6 file JS.
- `curl` halaman: index 200, `js/app.js` 200, `css/style.css` 200, "Data by
  CoinGecko" muncul 7× di HTML.
- Endpoint live via curl: `/coins/categories` 200 (783 kategori, 357 KB),
  `/onchain/.../new_pools?page=1` 200 (20 pool), `/onchain/.../trending_pools` 200
  (20 pool). Ketiganya juga sempat 401 di tengah pengujian — rate limit tersamar,
  pulih setelah jeda 20–45 detik (sesuai riset).
- End-to-end di headless Chromium (Playwright, data live asli): tabel 8 sektor
  terisi — contoh: DeFi $49,07 M (pangsa 52,41%, Δ −1,44 pp, 24j −0,98%), Meme
  $17,83 M (19,05%, +0,88 pp, +6,63%), Solana Meme $1,696 M (1,81%, +0,06 pp).
  Total 8 sektor $93.623.460.330. Catatan mingguan ter-generate lengkap, 40 pool
  terbaru + 20 trending tampil, Chart.js termuat, error box tersembunyi.
- Chart.js di-vendor lokal (`js/vendor/chart.umd.min.js`, 205.399 B) setelah CDN
  jsdelivr terbukti flaky dari VM — dashboard tidak lagi bergantung CDN.
- Screenshot (data live): `screenshots/desktop-top.png` (full page),
  `screenshots/desktop-viewport.png` (1280×900), `screenshots/desktop-1440.png`
  (1440×900).

## Syarat submit (terverifikasi 9 Des 2026, dari listing resmi)

- Listing: `https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data/`
  (dibaca ulang 9 Des 2026, crawl <1 mnt sebelum baca). Track: Analytics, Data & Media.
  Proyek ini = ide #2 di listing ("Narrative rotation tracker").
- Deadline submit: **15 Des 2026 23:59 UTC** (= 16 Des 06:59 WIB). Hasil 22 Des.
- Wajib diserahkan ("What to submit"):
  1. Link live app/demo.
  2. Repo GitHub publik.
  3. Video demo maks 3 menit (YouTube, Loom, atau X), bisa dilihat siapa pun lewat link.
  4. README: setup steps + `.env.example` (tanpa kunci nyata) + seksi "How CoinGecko API is used"
     + seksi "How Solana is used" + 2–4 screenshot/GIF.
  5. Atribusi CoinGecko di semua data yang ditampilkan.
- Kriteria juri: Usefulness | CoinGecko data at work | Execution (juri bisa jalan dari README) |
  Solana integration bermakna | Design & demo (cerita 3 menit).
- Hadiah per track: 1st $3.000 USDC + 1 thn Lite plan, 2nd $2.000 + Lite, 3rd $1.250 + Lite,
  4th/5th Analyst plan saja (bukan cash). USDC dibayar Superteam via Earn ke wallet Solana.
- Syarat keras: jangan commit API key; jangan karang hasil; satu proyek satu track;
  CoinGecko API inti produk; wajib pakai Solana (onchain data di sini memenuhi).
- Catatan kunci: Demo key yang sudah didapat (9 Des) memakai host `api.coingecko.com` +
  header `x-cg-demo-api-key` — BUKAN `pro-api.coingecko.com` + `x-cg-pro-api-key` (itu
  Analyst plan). Proxy harus pakai host + header Demo.
- Wallet Solana payout (user): `8QQLktmF9v6DmU4pPcW1psrm6JEfZJnQgAPHMCZwjm7N`.

## Update 9 Des 2026 — 3 bug diperbaiki + dites

- **XSS nama pool** (`js/onchain.js`): tambah `esc()` (escape `& < > " '`) dan pakai untuk
  `a.name`, `fmtTime(...)` (fallback-nya bisa kembalikan string mentah API) dan `dex_id`
  di `renderNewPools` dan `renderTrending`. Angka tetap lewat `Number()` jadi aman.
- **Fetch tanpa timeout** (`js/coingecko.js` + `js/config.js`): `fetchJson` kini pakai
  `AbortController` + `FETCH_TIMEOUT_MS: 15000`. `AbortError` masuk jalur retry/backoff
  yang ada, error berbunyi `Timeout 15 detik pada <path>`.
- **Div-by-zero** (`js/rotation.js` `computeShares`): penyebut `1 + chg24/100 <= 0`
  (chg24 = -100 atau lebih rendah) -> mcap kemarin = 0. Bila `totalPrev` = 0, `sharePrev`
  semua 0. Bonus guard: `total` = 0 -> `share` 0. Tidak ada angka karangan, hanya
  perlakuan jujur atas nilai yang tak terdefinisi.
- **Verifikasi 9 Des 2026:** `node --check` lolos 6/6 file JS. Test unit baru
  `tests/unit.test.mjs` (`node tests/unit.test.mjs`, tanpa dependensi) — hasil:
  `computeShares: 4 kasus PASS` (satu sektor -100%, semua -100%, normal, chg24 -150%),
  `escape nama pool: PASS` (nama `<script>alert(1)</script>/SOL` jadi
  `&lt;script&gt;...`, tanpa tag hidup), `fetch timeout: PASS` (server gantung
  diputus 204ms, error "Timeout 0.2 detik ...").

## Update 9 Des 2026 — proxy Demo key + deteksi/fallback (langkah 3)

- **Proxy** (`server/proxy.js`, Node zero-dependency): `GET /api/*` -> `api.coingecko.com/api/v3/*`,
  tambah header `x-cg-demo-api-key` dari env `CG_DEMO_KEY` bila ada; tanpa key tetap
  teruskan tanpa header (mode publik). Hanya GET, hanya endpoint yang di-whitelist
  (ping, coins/categories, onchain new_pools/trending_pools, pools/:address,
  pools/:address/ohlcv/day). Log hanya method+path+status — TIDAK PERNAH key/header/body.
  Timeout upstream 30 dtk (naik dari 15: egress VM lambat, curl ~7 dtk, sempat >15 dtk).
  `SERVE_STATIC=1` menyajikan file statis repo (dev lokal saja; di Render file
  disajikan static site).
- **Frontend** (`js/config.js` + `js/coingecko.js`): probe `GET /api/ping` sekali per load
  (timeout 20 dtk). Proxy menjawab -> semua call lewat `/api`; tidak ada/404/timeout ->
  fallback direct `api.coingecko.com` tanpa key (mode lama). Key tidak pernah di frontend.
- **`.env.example`** kini berisi `CG_DEMO_KEY=` (kosong). `.gitignore` sudah mengabaikan `.env`.
- **Temuan penting 9 Des:** `new_pools` kini WAJIB key — `401 "Requests without API key are
  not allowed for this endpoint"` tanpa key (curl langsung 9 Des 06:21 UTC). Berubah dari
  7 Des yang masih 200 tanpa key. `trending_pools` masih 200 tanpa key (terverifikasi
  9 Des). Artinya seksi pool terbaru HANYA jalan lewat proxy + Demo key. README + index.html
  diperbarui sesuai temuan ini. Verifikasi key asli terhadap `new_pools` TIDAK bisa
  dilakukan lokal (key tidak bisa dibaca dari vault) — wajib dites pasca-deploy Render.
- **Verifikasi proxy** (`/tmp/verify-proxy.mjs`, 7/7 PASS, 9 Des 06:21 UTC): ping tanpa key
  200; new_pools tanpa key 401 key-required (passthrough jujur); categories 200;
  endpoint tak di-whitelist 403; POST 405; ping key dummy 401 (header terbukti diteruskan —
  CoinGecko menolak key dummy, padahal tanpa key ping 200); grep log: 0 kemunculan key dummy.
- **Verifikasi frontend:** `node tests/unit.test.mjs` SEMUA PASS (termasuk 2 kasus baru:
  probe OK -> call lewat `/api`; probe gagal -> fallback direct).
- **E2E headless browser TERTUNDA (butuh approval untuk re-run):** percobaan 9 Des gagal
  karena probe `/api/ping` kena timeout upstream 15 dtk (saat itu) lalu fallback direct
  yang memang diblokir egress VM (`ERR_TUNNEL_CONNECTION_FAILED`, sudah diketahui sejak
  7 Des) — tabel tidak terisi. Setelah timeout dinaikkan (proxy 30 dtk, probe 20 dtk,
  fetch 30 dtk), E2E perlu dijalankan ulang. Eksekusi re-run sempat minta approval
  runtime yang keburu timeout — JANGAN re-run diam-diam; minta approval parent dulu.

## Update 9 Des 2026 — survival minimal jujur (langkah 4)

- **Modul aktif** (`js/modules/survival.js`, dulu STUB): kohort pool terbaru dicatat
  saat lahir ke `localStorage` (address, dex, reserve/FDV awal, firstSeen; maks 200,
  dedupe). Tiap load, maks 20 pool terbaru dicek ulang via `getPoolDetail` (baru di
  `js/coingecko.js`); "hidup" = reserve ≥ $1.000 DAN volume 24j > 0. Tampil: snapshot
  "% pool terbaru masih hidup" + tabel kohort per bucket umur (<1 jam, 1–24 jam, >24 jam)
  dengan n, sudah-dicek, dan % hidup (penyebut = yang sudah dicek saja).
- **Kejujuran:** TIDAK ada klaim hari ke-7/ke-30 di mana pun di output modul — bucket
  dilabel dari firstSeen yang benar-benar tercatat. Bila cek ulang gagal total
  (mis. 401 tanpa key), seksi menampilkan alasan + "tidak ada angka karangan".
  Bila kohort kosong, tampil "belum ada data kohort" (n=0 di tabel).
- **Endpoint terverifikasi 9 Des (curl langsung):** pool detail 401 tanpa key
  ("Requests without API key are not allowed"), OHLCV day 401 tanpa key. Keduanya
  hanya jalan via proxy + Demo key. Verifikasi dengan key asli TIDAK bisa lokal —
  wajib pasca-deploy Render (sama seperti new_pools).
- **Verifikasi:** `node --check` 7/7 file lolos; `node tests/unit.test.mjs` SEMUA PASS
  termasuk blok survival baru (aliveOf 5 kasus, bucketOf 3 batas, dedupe kohort,
  checkNow 2 sukses + 1 gagal 401 -> checked 2/alive 1, bucket 50%, render tanpa
  klaim hari ke-7 dan tanpa NaN, jalur gagal total checked 0 + error 401).

## Update 9 Des 2026 — publish repo TERBLOKIR, deploy disiapkan (langkah 5-6)

### Langkah 5 — BLOKIR: repo GitHub belum bisa dibuat dari VM
- `gh` CLI tidak login (`You are not logged into any GitHub hosts`).
- Konektor GitHub MCP connect sebagai `Ramzysumargenjo` (terverifikasi via
  `github status` + `accounts`), tapi `create_repository` gagal:
  `403 Resource not accessible by integration` (POST /user/repos). Integrasi
  GitHub App tidak bisa membuat repo di akun personal — butuh user yang buat.
- **Yang user harus lakukan (2 klik):**
  1. Buat repo KOSONG di https://github.com/new — nama `narrative-rotation-tracker`,
     Public, JANGAN centang README/.gitignore/license (harus kosong).
  2. Tambahkan repo itu ke instalasi Muse GitHub App:
     https://github.com/apps/meta-muse-ai/installations/new
  3. Bilang "repo sudah jadi" — push snapshot sudah disiapkan (lihat bawah).
- **Push sudah disiapkan:** manifest `/tmp/nrt-manifest` (15 file teks, 276.949 byte,
  di bawah batas 16 MiB) — perintahnya `github push-files --owner Ramzysumargenjo
  --repo narrative-rotation-tracker --branch main --source-dir <repo> --paths-file
  /tmp/nrt-manifest`. Repo lokal bersih dari secret (grep 9 Des: TIDAK ADA SECRET,
  tidak ada file `.env`).
- **Screenshot 3 PNG TIDAK bisa ikut snapshot** (`screenshots/*.png` binary —
  validasi snapshot menolak konten non-UTF-8; `create_or_update_file` juga
  string-only). Perlu push susulan (git terautentikasi / upload web GitHub).
  Sampai saat itu, rujukan `screenshots/` di README belum ada di repo publik.
- Catatan prosedur: `create_repository` dipanggil dengan `autoInit: false` agar
  tidak ada commit README awal; bila user terlanjur membuat repo berisi README,
  beri tahu dulu (push snapshot akan konflik di path itu).

### Langkah 6 — render.yaml + package.json SIAP (deploy menunggu repo)
- `render.yaml` (YAML tervalidasi): 2 service free — web service Node
  `narrative-rotation-proxy` (`npm install` + `npm start`, `CG_DEMO_KEY`
  `sync: false` = diisi di dashboard) + static site `narrative-rotation-tracker`
  (`staticPublishPath: .`, tanpa build step). `package.json` minimal ditambahkan
  (zero dependency, `engines node >= 18`, start `node server/proxy.js`).
- **Keputusan arsitektur (terverifikasi dari dok Render):** static site memakai
  `type: web` + `runtime: static`; rewrite `/api/*` ke URL eksternal TIDAK
  dimasukkan karena dukungan proxy eksternal di rewrite Render tidak terverifikasi.
  Sebagai gantinya frontend memanggil proxy langsung di PROXY_URL
  (`https://narrative-rotation-proxy.onrender.com/api`) dengan CORS dibuka proxy.
- **Perbaikan probe (dari kegagalan E2E):** probe kini ganda (relatif `/api` dulu,
  lalu PROXY_URL absolut) + validasi ISI JSON (`gecko_says`) agar HTML 200 dari
  SPA fallback tidak dikira proxy; `resetBase()` dipanggil tiap Refresh manual
  supaya proxy free yang tidur tidak mengunci sesi ke mode direct. Timeout
  dinaikkan (proxy upstream 30 dtk, probe 20 dtk, fetch 30 dtk) karena egress VM
  lambat (curl ~7 dtk, sempat >15 dtk).
- **CORS:** proxy kini membalas `Access-Control-Allow-Origin: *` + preflight
  OPTIONS 204 (terverifikasi 9/9 di `/tmp/verify-proxy.mjs`, 9 Des 06:29 UTC).
- **Koreksi temuan new_pools:** 401 key-required teramati 06:21 UTC, tapi 200 lagi
  06:29 UTC — perilaku tanpa key TIDAK STABIL (bukan wajib-key mutlak). Semua
  tulisan "wajib key" di repo dikoreksi jadi "tidak stabil; proxy + Demo key
  jalur andal". Verifikasi key asli terhadap new_pools/detail pool tetap menunggu
  pasca-deploy (key tidak bisa dibaca dari vault).
- **E2E browser masih tertunda** (butuh approval re-run — lihat langkah 3).

## Kekurangan / yang belum (status 9 Des 2026)

1. **Fetch browser→CoinGecko langsung TIDAK teruji dari VM ini** (tetap berlaku
   untuk mode direct). Chromium headless gagal `ERR_TUNNEL_CONNECTION_FAILED`
   lewat proxy egress MITM. Arsitektur baru (proxy + PROXY_URL absolut + CORS)
   menghindari masalah ini di deploy: browser hanya bicara ke Render, Node proxy
   yang bicara ke CoinGecko. **E2E browser penuh masih tertunda** — butuh approval
   re-run (lihat langkah 3).
2. **Grafik histori snapshot baru berisi 1 titik** pada kunjungan pertama (wajar —
   histori terbentuk dari kunjungan berkala; maks 60 snapshot). Week-on-week penuh
   butuh beberapa hari kunjungan.
3. **Duplikat di screenshot tabel pool terbaru** (Bog/SOL muncul 2×) adalah artefak
   harness verifikasi 7 Des (halaman 1 & 2 disuplai file JSON yang sama); di
   penggunaan nyata halaman 1 dan 2 berisi pool berbeda.
4. **Launchpad Survival Study SELESAI versi minimal jujur** (9 Des) — kohort
   localStorage + cek ulang detail pool, tanpa klaim hari ke-7/ke-30. Klaim
   hari ke-7/ke-30 betulan butuh kohort berumur 7–30 hari (belum ada).
5. **Repo GitHub publik BELUM ADA — BLOKIR** (langkah 5): butuh user buat repo kosong
   + instalasi GitHub App. Push snapshot sudah disiapkan (manifest
   `/tmp/nrt-manifest`, 15 file teks). 3 screenshot PNG belum bisa ikut snapshot
   (binary) — perlu push susulan.
6. **Deploy live BELUM** — menunggu repo (langkah 6). `render.yaml` + `package.json`
   siap. Setelah deploy: isi `CG_DEMO_KEY` di dashboard Render + tes key asli
   terhadap new_pools/detail pool + E2E browser.
7. **Video demo ≤3 mnt BELUM** — menunggu live URL. Naskah sudah disiapkan
   (`../video-script.md`).
8. **Submit final BELUM** — paket submit disiapkan (`../SUBMIT-PACKAGE.md`); klik
   submit tetap manual (aturan engine).
