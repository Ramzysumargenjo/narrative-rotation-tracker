/* Konfigurasi Narrative Rotation Tracker.
   API key CoinGecko HANYA hidup di env server (CG_DEMO_KEY, dibaca server/proxy.js)
   — tidak pernah di file ini, tidak pernah di frontend. */
const CONFIG = {
  API_BASE: 'https://api.coingecko.com/api/v3',
  // Path relatif proxy (server/proxy.js). Bila tidak ada yang menjawab di path ini,
  // coingecko.js otomatis fallback ke API_BASE direct tanpa key.
  PROXY_PATH: '/api',
  // URL absolut proxy di Render (nama service -> URL). Dipakai bila probe relatif
  // gagal (di Render tidak ada rewrite /api -> proxy; browser memanggil proxy
  // langsung, CORS sudah dibuka proxy). SESUAIKAN bila Render mengubah nama/URL.
  PROXY_URL: 'https://narrative-rotation-proxy.onrender.com/api',
  PROXY_PROBE_TIMEOUT_MS: 20000, // Egress VM lambat (upstream proxy bisa >15 dtk).
  // 8 sektor yang dipantau. Hanya kategori dengan market_cap + market_cap_change_24h
  // non-null yang dipakai (terverifikasi 7 Des 2026). solana-ecosystem SENGAJA tidak
  // dipakai: market_cap-nya null.
  SECTORS: [
    { id: 'solana-meme-coins', label: 'Solana Meme', solanaNative: true },
    { id: 'token-2022', label: 'Solana Token-2022', solanaNative: true },
    { id: 'pump-fun', label: 'Pump.fun Ecosystem', solanaNative: true },
    { id: 'meme-token', label: 'Meme', solanaNative: false },
    { id: 'artificial-intelligence', label: 'Artificial Intelligence (AI)', solanaNative: false },
    { id: 'depin', label: 'DePIN', solanaNative: false },
    { id: 'gaming', label: 'Gaming (GameFi)', solanaNative: false },
    { id: 'decentralized-finance-defi', label: 'DeFi', solanaNative: false },
  ],
  // Jeda antar panggilan API (ms) — hindari burst, CoinGecko menyamarkan rate limit sbg 401.
  CALL_GAP_MS: 1200,
  // Timeout per request (ms) — fetch tanpa timeout bisa gantung selamanya dan
  // memblokir load berurutan. AbortError masuk jalur retry yang sama.
  // 30 dtk: egress VM lambat/flaky (CoinGecko ~7 dtk, sempat >15 dtk).
  FETCH_TIMEOUT_MS: 30000,
  MAX_RETRIES: 3,
  BACKOFF_BASE_MS: 5000,
  // Cache localStorage (TTL ms).
  CACHE_TTL: {
    categories: 5 * 60 * 1000,
    onchain: 2 * 60 * 1000,
  },
  HISTORY_KEY: 'nrt.history.v1',   // snapshot market-cap per kunjungan (maks 60)
  CACHE_PREFIX: 'nrt.cache.v1.',
};
