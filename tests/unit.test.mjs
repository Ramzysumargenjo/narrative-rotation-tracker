// Test unit kecil untuk 3 fix 9 Des 2026 (jalan dengan `node tests/unit.test.mjs`).
// Memuat file JS repo apa adanya lewat vm + stub browser minimal. Tanpa dependensi.
import fs from 'node:fs';
import http from 'node:http';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const ROOT = new URL('..', import.meta.url).pathname;

function loadScript(relPath, sandbox, exportName, globalName) {
  const src = fs.readFileSync(ROOT + relPath, 'utf8');
  vm.createContext(sandbox);
  vm.runInContext(src + `\nglobalThis.${exportName} = ${globalName};`, sandbox);
  return sandbox[exportName];
}

const localStorageStub = {
  _m: new Map(),
  getItem(k) { return this._m.has(k) ? this._m.get(k) : null; },
  setItem(k, v) { this._m.set(k, v); },
};

// ---------- rotation.js: computeShares ----------
const rotationSandbox = {
  CONFIG: {
    SECTORS: [], HISTORY_KEY: 'nrt.history.v1', CACHE_PREFIX: 'nrt.cache.v1.',
  },
  localStorage: localStorageStub,
  document: { getElementById: () => ({ innerHTML: '', classList: { add() {}, remove() {} } }) },
  Chart: undefined,
};
const Rotation = loadScript('js/rotation.js', rotationSandbox, '__Rotation', 'Rotation');

// Kasus 1: satu sektor chg24 = -100 (penyebut 0) -> sharePrev 0, tanpa NaN/Infinity.
let rows = Rotation.computeShares([
  { id: 'a', market_cap: 100, chg24: -100 },
  { id: 'b', market_cap: 100, chg24: 0 },
]);
assert.equal(rows[0].sharePrev, 0, 'sharePrev sektor -100% harus 0');
assert.equal(rows[1].sharePrev, 1, 'sharePrev sektor 0% harus 1');
assert.ok(rows.every((r) => Number.isFinite(r.share) && Number.isFinite(r.sharePrev)
  && Number.isFinite(r.deltaPp)), 'tidak boleh ada NaN/Infinity');
assert.equal(rows[0].deltaPp, 50);
assert.equal(rows[1].deltaPp, -50);

// Kasus 2: semua sektor chg24 = -100 -> totalPrev 0 -> semua sharePrev 0.
rows = Rotation.computeShares([
  { id: 'a', market_cap: 100, chg24: -100 },
  { id: 'b', market_cap: 200, chg24: -100 },
]);
assert.deepEqual(rows.map((r) => r.sharePrev), [0, 0]);
assert.ok(rows.every((r) => Number.isFinite(r.deltaPp)));

// Kasus 3: kasus normal tidak berubah.
rows = Rotation.computeShares([
  { id: 'a', market_cap: 100, chg24: 100 },
  { id: 'b', market_cap: 100, chg24: 0 },
]);
assert.ok(Math.abs(rows[0].sharePrev - 1 / 3) < 1e-12);
assert.ok(Math.abs(rows[1].sharePrev - 2 / 3) < 1e-12);

// Kasus 4: chg24 < -100 (data aneh) -> prev 0, bukan negatif.
rows = Rotation.computeShares([{ id: 'a', market_cap: 100, chg24: -150 }]);
assert.equal(rows[0].sharePrev, 0);

console.log('computeShares: 4 kasus PASS');

// ---------- onchain.js: escape nama pool ----------
const captured = {};
const onchainSandbox = {
  document: {
    getElementById: (id) => ({ set textContent(v) { captured[id] = v; } }),
    querySelector: (sel) => {
      const o = {};
      Object.defineProperty(o, 'innerHTML', {
        set(v) { captured[sel] = v; }, get() { return captured[sel] || ''; },
      });
      return o;
    },
  },
};
const Onchain = loadScript('js/onchain.js', onchainSandbox, '__Onchain', 'Onchain');
const evil = '<script>alert(1)</script>/SOL';
Onchain.renderNewPools([{
  attributes: { name: evil, pool_created_at: '2026-12-09T00:00:00Z', fdv_usd: 1, volume_usd: { h24: 2 } },
  relationships: { dex: { data: { id: '<img src=x onerror=alert(2)>' } } },
}]);
const html = captured['#newPoolsTable tbody'];
assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;/SOL'),
  'nama pool harus ter-escape');
assert.ok(!html.includes('<script>'), 'tidak boleh ada tag script hidup');
assert.ok(html.includes('&lt;img src=x onerror=alert(2)&gt;'), 'dex id harus ter-escape');
console.log('escape nama pool: PASS');

// ---------- coingecko.js: fetch timeout ----------
const hanging = http.createServer(() => { /* tidak pernah membalas */ });
await new Promise((r) => hanging.listen(0, '127.0.0.1', r));
const port = hanging.address().port;
const cgSandbox = {
  CONFIG: {
    API_BASE: `http://127.0.0.1:${port}`,
    MAX_RETRIES: 0, BACKOFF_BASE_MS: 10, FETCH_TIMEOUT_MS: 200,
    CALL_GAP_MS: 0, CACHE_TTL: { categories: 0, onchain: 0 },
    CACHE_PREFIX: 'nrt.cache.v1.',
  },
  localStorage: localStorageStub,
  fetch, AbortController, setTimeout, clearTimeout,
};
const CoinGecko = loadScript('js/coingecko.js', cgSandbox, '__CoinGecko', 'CoinGecko');
const t0 = Date.now();
const res = await CoinGecko.getCategories(true);
const elapsed = Date.now() - t0;
assert.equal(res.ok, false, 'fetch ke server gantung harus gagal, bukan sukses');
assert.ok(res.error.includes('Timeout'), `error harus menyebut Timeout, dapat: ${res.error}`);
assert.ok(elapsed < 5000, `timeout harus memutus cepat, elapsed ${elapsed}ms`);
hanging.close();
console.log(`fetch timeout: PASS (error "${res.error}", ${elapsed}ms)`);

// ---------- coingecko.js: deteksi proxy + fallback ----------
// state.rel/abs bisa diubah antar panggilan (untuk tes resetBase).
function makeCgSandbox(state) {
  const seen = [];
  return {
    sandbox: {
      CONFIG: {
        API_BASE: 'https://api.coingecko.com/api/v3',
        PROXY_PATH: '/api',
        PROXY_URL: 'https://narrative-rotation-proxy.onrender.com/api',
        PROXY_PROBE_TIMEOUT_MS: 100,
        MAX_RETRIES: 0, BACKOFF_BASE_MS: 10, FETCH_TIMEOUT_MS: 5000,
        CALL_GAP_MS: 0, CACHE_TTL: { categories: 0, onchain: 0 },
        CACHE_PREFIX: 'nrt.cache.v1.',
      },
      localStorage: localStorageStub,
      AbortController, setTimeout, clearTimeout,
      fetch: async (url) => {
        seen.push(url);
        if (url === '/api/ping') {
          if (state.rel === 'ok') return { ok: true, status: 200, json: async () => ({ gecko_says: 'ok' }) };
          if (state.rel === 'html') return { ok: true, status: 200, json: async () => { throw new Error('not json'); } };
          throw new Error('no proxy here');
        }
        if (url === 'https://narrative-rotation-proxy.onrender.com/api/ping') {
          if (state.abs === 'ok') return { ok: true, status: 200, json: async () => ({ gecko_says: 'ok' }) };
          throw new Error('proxy url down');
        }
        return { ok: true, status: 200, json: async () => [] };
      },
    },
    seen,
  };
}
{
  // (a) probe relatif OK -> call lewat /api.
  const { sandbox, seen } = makeCgSandbox({ rel: 'ok', abs: 'ok' });
  const CG = loadScript('js/coingecko.js', sandbox, '__CG1', 'CoinGecko');
  const r = await CG.getCategories(true);
  assert.equal(r.ok, true);
  assert.ok(seen.includes('/api/coins/categories?order=market_cap_desc'),
    `proxy relatif -> call harus lewat /api, terlihat: ${seen.join(', ')}`);
  console.log('deteksi proxy (relatif ada): PASS — call lewat /api');
}
{
  // (b) relatif gagal + absolut OK -> call lewat PROXY_URL.
  const { sandbox, seen } = makeCgSandbox({ rel: 'fail', abs: 'ok' });
  const CG = loadScript('js/coingecko.js', sandbox, '__CG2', 'CoinGecko');
  const r = await CG.getCategories(true);
  assert.equal(r.ok, true);
  assert.ok(seen.includes('https://narrative-rotation-proxy.onrender.com/api/coins/categories?order=market_cap_desc'),
    `proxy absolut -> call harus lewat PROXY_URL, terlihat: ${seen.join(', ')}`);
  console.log('deteksi proxy (absolut): PASS — call lewat PROXY_URL');
}
{
  // (c) relatif mengembalikan HTML 200 (SPA fallback) -> TIDAK boleh dikira proxy.
  const { sandbox, seen } = makeCgSandbox({ rel: 'html', abs: 'fail' });
  const CG = loadScript('js/coingecko.js', sandbox, '__CG3', 'CoinGecko');
  const r = await CG.getCategories(true);
  assert.equal(r.ok, true);
  assert.ok(seen.includes('https://api.coingecko.com/api/v3/coins/categories?order=market_cap_desc'),
    `probe HTML -> harus fallback direct, terlihat: ${seen.join(', ')}`);
  console.log('deteksi proxy (HTML 200 ditolak): PASS — fallback direct');
}
{
  // (d) keduanya gagal -> direct; lalu resetBase + probe OK -> /api.
  const state = { rel: 'fail', abs: 'fail' };
  const { sandbox, seen } = makeCgSandbox(state);
  const CG = loadScript('js/coingecko.js', sandbox, '__CG4', 'CoinGecko');
  let r = await CG.getCategories(true);
  assert.ok(seen.includes('https://api.coingecko.com/api/v3/coins/categories?order=market_cap_desc'));
  state.rel = 'ok';
  CG.resetBase();
  r = await CG.getCategories(true);
  assert.equal(r.ok, true);
  assert.ok(seen.includes('/api/coins/categories?order=market_cap_desc'),
    `setelah resetBase + probe OK -> harus lewat /api, terlihat: ${seen.join(', ')}`);
  console.log('deteksi proxy (resetBase): PASS — probe ulang setelah reset');
}

// ---------- survival.js: logika murni + alur cek ulang ----------
{
  const store = new Map();
  const ls = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, v),
  };
  let survivalHTML = '';
  const sandbox = {
    localStorage: ls,
    setTimeout, clearTimeout,
    document: { getElementById: () => ({ set innerHTML(v) { survivalHTML = v; } }) },
    CoinGecko: {
      // Pool A hidup (reserve 5000, vol 100), pool B mati (reserve 500, vol 0),
      // pool C gagal 401 (tanpa key).
      getPoolDetail: async (addr) => {
        if (addr === 'poolA') return { ok: true, status: 200, data: { attributes: { reserve_in_usd: '5000', volume_usd: { h24: 100 } } } };
        if (addr === 'poolB') return { ok: true, status: 200, data: { attributes: { reserve_in_usd: '500', volume_usd: { h24: 0 } } } };
        return { ok: false, status: 401, data: null, error: 'HTTP 401 pada /onchain/networks/solana/pools/poolC' };
      },
    },
  };
  const Survival = loadScript('js/modules/survival.js', sandbox, '__Survival', 'Survival');

  // aliveOf: ambang reserve $1000 + volume > 0.
  assert.equal(Survival.aliveOf({ reserve_in_usd: '5000', volume_usd: { h24: 100 } }), true);
  assert.equal(Survival.aliveOf({ reserve_in_usd: '999', volume_usd: { h24: 100 } }), false);
  assert.equal(Survival.aliveOf({ reserve_in_usd: '5000', volume_usd: { h24: 0 } }), false);
  assert.equal(Survival.aliveOf(null), false);
  assert.equal(Survival.aliveOf({}), false);

  // bucketOf: batas 1 jam / 24 jam.
  assert.equal(Survival.bucketOf(30 * 60 * 1000), '<1 jam');
  assert.equal(Survival.bucketOf(5 * 60 * 60 * 1000), '1–24 jam');
  assert.equal(Survival.bucketOf(30 * 60 * 60 * 1000), '>24 jam');

  // recordBirths: dedupe by address, cap tersimpan.
  const pools = [
    { id: 'poolA', attributes: { reserve_in_usd: '5000', fdv_usd: '9000' }, relationships: { dex: { data: { id: 'pump-fun' } } } },
    { id: 'poolB', attributes: { reserve_in_usd: '500', fdv_usd: '800' }, relationships: { dex: { data: { id: 'raydium' } } } },
    { id: 'poolC', attributes: { reserve_in_usd: '2000', fdv_usd: '3000' }, relationships: { dex: { data: { id: 'orca' } } } },
  ];
  Survival.recordBirths(pools);
  Survival.recordBirths(pools); // panggil 2x -> tetap 3 (dedupe)
  assert.equal(Survival.loadCohort().length, 3, 'kohort harus 3 setelah dedupe');

  // checkNow: A hidup, B mati, C 401 -> checked 2, alive 1, tanpa error (ada yang sukses).
  const snap = await Survival.checkNow(pools);
  assert.equal(snap.checked, 2);
  assert.equal(snap.alive, 1);
  assert.equal(snap.error, '');

  // computeBucketStats: semua <1 jam, 2 dicek, 1 hidup -> 50%.
  const now = Date.now();
  const stats = Survival.computeBucketStats(Survival.loadCohort(), now);
  const b0 = stats.find((b) => b.label === '<1 jam');
  assert.equal(b0.n, 3);
  assert.equal(b0.checked, 2);
  assert.equal(b0.pct, 50);
  assert.equal(stats.find((b) => b.label === '1–24 jam').n, 0);

  // run(): render berisi angka nyata + TIDAK ada klaim hari ke-7/30.
  await Survival.run(pools);
  assert.ok(survivalHTML.includes('1 dari 2'), `render harus tulis 1 dari 2, dapat: ${survivalHTML.slice(0, 200)}`);
  assert.ok(survivalHTML.includes('50%'), 'render harus tulis 50%');
  assert.ok(!survivalHTML.includes('hari ke-7'), 'render TIDAK boleh klaim hari ke-7');
  assert.ok(!survivalHTML.includes('NaN'), 'render tidak boleh ada NaN');

  // Jalur gagal total: semua pool 401 -> checked 0, error terisi, render jujur.
  sandbox.CoinGecko.getPoolDetail = async () => ({ ok: false, status: 401, data: null, error: 'HTTP 401' });
  const snapFail = await Survival.checkNow(pools);
  assert.equal(snapFail.checked, 0);
  assert.ok(snapFail.error.includes('401'), 'error harus menyebut 401');
  console.log('survival: PASS (alive/bucket/kohort/cek-ulang/jalur 401)');
}

console.log('SEMUA TEST PASS');
