/* Modul data CoinGecko: fetch + cache localStorage + backoff.
   Aturan: 401 diperlakukan sebagai kemungkinan rate limit tersamar (riset 7 Des 2026:
   401 muncul setelah ~70 call/menit, lalu normal lagi setelah jeda) — retry dengan
   backoff eksponensial, bukan langsung gagal.
   Key: browser TIDAK PERNAH memegang API key. Bila proxy tersedia (/api/*, lihat
   server/proxy.js), request lewat proxy dan key ditambahkan server-side dari env.
   Bila proxy tidak ada (mis. buka via python http.server), fallback ke direct
   api.coingecko.com tanpa key — mode lama tetap jalan. */
const CoinGecko = (() => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // Deteksi proxy sekali per load. Probe = GET <base>/ping lalu cek isi JSON
  // (gecko_says) — bukan sekadar HTTP 200, supaya halaman statis yang me-rewrite
  // /api/* ke index.html tidak dikira proxy. Urutan: relatif /api dulu (dev lokal
  // + bila ada rewrite), lalu PROXY_URL absolut (Render), lalu direct.
  let resolvedBase = null, basePromise = null;
  async function probeBase(base) {
    try {
      const c = new AbortController();
      const t = setTimeout(() => c.abort(), CONFIG.PROXY_PROBE_TIMEOUT_MS);
      const res = await fetch(`${base}/ping`, { signal: c.signal });
      clearTimeout(t);
      if (!res.ok) return false;
      const data = await res.json();
      return !!data?.gecko_says;
    } catch { return false; }
  }
  function resolveBase() {
    if (resolvedBase) return Promise.resolve(resolvedBase);
    if (basePromise) return basePromise;
    basePromise = (async () => {
      if (await probeBase(CONFIG.PROXY_PATH)) resolvedBase = CONFIG.PROXY_PATH;
      else if (CONFIG.PROXY_URL && await probeBase(CONFIG.PROXY_URL)) resolvedBase = CONFIG.PROXY_URL;
      else resolvedBase = CONFIG.API_BASE;
      return resolvedBase;
    })();
    return basePromise;
  }
  // Dipanggil saat Refresh manual: proxy free Render tidur setelah 15 mnt idle
  // dan butuh ~1 mnt bangun — probe pertama yang gagal tidak boleh mengunci
  // sesi ke mode direct selamanya.
  function resetBase() { resolvedBase = null; basePromise = null; }

  function cacheGet(key) {
    try {
      const raw = localStorage.getItem(CONFIG.CACHE_PREFIX + key);
      if (!raw) return null;
      const { ts, ttl, data } = JSON.parse(raw);
      if (Date.now() - ts > ttl) return null;
      return data;
    } catch { return null; }
  }
  function cacheSet(key, data, ttl) {
    try {
      localStorage.setItem(CONFIG.CACHE_PREFIX + key,
        JSON.stringify({ ts: Date.now(), ttl, data }));
    } catch { /* storage penuh / privat: lanjut tanpa cache */ }
  }

  // Fetch satu path dengan retry. Mengembalikan { ok, status, data } — tidak pernah throw
  // untuk error HTTP, supaya UI bisa menampilkan error jujur.
  async function fetchJson(path, { retries = CONFIG.MAX_RETRIES } = {}) {
    const base = await resolveBase();
    let lastStatus = 0, lastErr = '';
    for (let attempt = 0; attempt <= retries; attempt++) {
      // Timeout via AbortController (CONFIG.FETCH_TIMEOUT_MS): tanpa ini request
      // gantung bisa memblokir load berurutan selamanya. AbortError ikut jalur retry.
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), CONFIG.FETCH_TIMEOUT_MS);
      try {
        const res = await fetch(base + path, { signal: controller.signal });
        lastStatus = res.status;
        if (res.ok) return { ok: true, status: res.status, data: await res.json() };
        // 401/429 = kemungkinan rate limit tersamar -> backoff & retry.
        if ((res.status === 401 || res.status === 429) && attempt < retries) {
          await sleep(CONFIG.BACKOFF_BASE_MS * Math.pow(2, attempt));
          continue;
        }
        return { ok: false, status: res.status, data: null,
                 error: `HTTP ${res.status} pada ${path}` };
      } catch (e) {
        lastErr = e?.name === 'AbortError'
          ? `Timeout ${CONFIG.FETCH_TIMEOUT_MS / 1000} detik pada ${path}`
          : String(e);
        if (attempt < retries) await sleep(CONFIG.BACKOFF_BASE_MS * Math.pow(2, attempt));
      } finally {
        clearTimeout(timer);
      }
    }
    return { ok: false, status: lastStatus, data: null,
             error: lastErr || `Gagal fetch ${path} setelah ${retries + 1} percobaan` };
  }

  // Fetch dengan cache; force=true melewati cache (tombol Refresh).
  async function fetchCached(cacheKey, ttl, path, { force = false } = {}) {
    if (!force) {
      const hit = cacheGet(cacheKey);
      if (hit) return { ok: true, status: 200, data: hit, fromCache: true };
    }
    const res = await fetchJson(path);
    if (res.ok) cacheSet(cacheKey, res.data, ttl);
    return res;
  }

  const gap = () => sleep(CONFIG.CALL_GAP_MS);

  return {
    // GET /coins/categories — snapshot penuh 783 kategori; disaring ke SECTORS di rotation.js
    async getCategories(force = false) {
      return fetchCached('categories', CONFIG.CACHE_TTL.categories,
        '/coins/categories?order=market_cap_desc', { force });
    },
    // GET /onchain/networks/solana/new_pools?page=1,2 (maks 2 halaman tanpa key).
    // Kalau halaman 2 kena 401 (rate limit tersamar), kembalikan halaman 1 + flag partial
    // — jangan buang data halaman 1 yang sudah berhasil.
    async getNewPools(force = false) {
      const out = [];
      let partial = false, lastErr = '';
      for (const page of [1, 2]) {
        const r = await fetchCached(`new_pools_p${page}`, CONFIG.CACHE_TTL.onchain,
          `/onchain/networks/solana/new_pools?page=${page}`, { force });
        if (!r.ok) { partial = true; lastErr = r.error || `HTTP ${r.status}`; break; }
        out.push(...(r.data?.data ?? []));
        await gap();
      }
      if (out.length === 0) return { ok: false, status: 0, data: [], error: lastErr };
      return { ok: true, status: 200, data: out, partial, partialNote: lastErr };
    },
    // GET /onchain/networks/solana/trending_pools?page=1 (halaman 2 = 401 tanpa key)
    async getTrendingPools(force = false) {
      const r = await fetchCached('trending_pools', CONFIG.CACHE_TTL.onchain,
        '/onchain/networks/solana/trending_pools?page=1', { force });
      if (!r.ok) return r;
      return { ok: true, status: 200, data: r.data?.data ?? [] };
    },
    // GET /onchain/networks/solana/pools/{address} — detail satu pool (reserve,
    // volume). Endpoint ini kadang 401 tanpa key sejak 9 Des 2026: hanya andal via
    // proxy + Demo key. Dipakai modul Survival untuk cek ulang likuiditas.
    async getPoolDetail(address, force = false) {
      const r = await fetchCached(`pool_${address}`, CONFIG.CACHE_TTL.onchain,
        `/onchain/networks/solana/pools/${encodeURIComponent(address)}`, { force });
      if (!r.ok) return r;
      return { ok: true, status: 200, data: r.data?.data ?? null };
    },
    gap,
    resetBase,
  };
})();
