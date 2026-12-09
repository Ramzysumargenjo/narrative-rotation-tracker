/* Launchpad Survival Study — MINIMAL & JUJUR (aktif 9 Des 2026).
 *
 * Cara kerja:
 *   1. Setiap pool terbaru yang terlihat dicatat saat "lahir" ke localStorage
 *      (address, dex, reserve & FDV awal, firstSeen). Maks 200, dedupe by address.
 *   2. Tiap load, maks 20 pool terbaru dicek ulang via GET /pools/{address}
 *      (paling andal via Demo key + proxy — endpoint ini kadang 401 tanpa key,
 *      terverifikasi 9 Des).
 *      "Masih hidup" = reserve_in_usd >= $1.000 DAN volume 24j > 0.
 *   3. Tampil: % pool terbaru yang masih hidup saat dicek + kohort per bucket umur
 *      (<1 jam, 1-24 jam, >24 jam) dari kunjungan browser ini.
 *
 * KEJUJURAN: modul ini TIDAK mengklaim hari ke-7/ke-30 — klaim itu butuh 7-30 hari
 * data dan hackathon baru berjalan seminggu. Bucket umur dilabel apa adanya dari
 * firstSeen yang benar-benar tercatat. Bila cek ulang gagal (mis. 401 tanpa key),
 * bagian ini menampilkan alasannya — bukan angka karangan. Bila kohort kosong,
 * tampil "belum ada data kohort".
 */
const Survival = (() => {
  const COHORT_KEY = 'nrt.survival.cohort.v1';
  const CAP = 200;
  const MAX_CHECK_PER_LOAD = 20;   // hemat kredit Demo (10.000/bulan)
  const CHECK_GAP_MS = 300;
  const RESERVE_THRESHOLD_USD = 1000;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc = (s) => String(s ?? '—')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const fmtUSD = (n) => n == null ? '—' : '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 });

  function loadCohort() {
    try { return JSON.parse(localStorage.getItem(COHORT_KEY) || '[]'); } catch { return []; }
  }
  function saveCohort(list) {
    try { localStorage.setItem(COHORT_KEY, JSON.stringify(list.slice(-CAP))); } catch { /* abaikan */ }
  }

  // "Masih hidup": reserve nyata + ada volume 24j. Data tidak lengkap -> mati
  // (jangan klaim hidup tanpa bukti).
  function aliveOf(attrs) {
    const reserve = attrs?.reserve_in_usd;
    const vol24 = attrs?.volume_usd?.h24;
    return reserve != null && vol24 != null && Number(reserve) >= RESERVE_THRESHOLD_USD && Number(vol24) > 0;
  }

  function bucketOf(ageMs) {
    if (ageMs < 60 * 60 * 1000) return '<1 jam';
    if (ageMs < 24 * 60 * 60 * 1000) return '1–24 jam';
    return '>24 jam';
  }

  // Statistik per bucket umur: n total, n yang pernah dicek, % hidup di antara
  // yang dicek. Yang belum pernah dicek TIDAK masuk penyebut % (jujur: tidak tahu).
  function computeBucketStats(records, now) {
    const buckets = { '<1 jam': { n: 0, checked: 0, alive: 0 },
                      '1–24 jam': { n: 0, checked: 0, alive: 0 },
                      '>24 jam': { n: 0, checked: 0, alive: 0 } };
    for (const r of records) {
      const b = buckets[bucketOf(now - (r.firstSeen || now))];
      b.n++;
      if (r.lastCheckedTs) { b.checked++; if (r.lastAlive) b.alive++; }
    }
    return Object.entries(buckets).map(([label, b]) => ({
      label, n: b.n, checked: b.checked,
      pct: b.checked > 0 ? (b.alive / b.checked) * 100 : null,
    }));
  }

  function recordBirths(pools) {
    const cohort = loadCohort();
    const known = new Set(cohort.map((r) => r.address));
    for (const p of pools || []) {
      const a = p?.attributes || {};
      const addr = p?.id || a?.address;
      if (!addr || known.has(addr)) continue;
      known.add(addr);
      cohort.push({
        address: addr,
        dex: p?.relationships?.dex?.data?.id ?? '—',
        reserve0: a?.reserve_in_usd ?? null,
        fdv0: a?.fdv_usd ?? null,
        firstSeen: Date.now(),
        lastCheckedTs: 0,
        lastAlive: false,
      });
    }
    saveCohort(cohort);
    return cohort;
  }

  // Cek ulang satu batch pool terbaru. Mengembalikan { checked, alive, error }.
  // error terisi bila TIDAK ADA SATU PUN pool berhasil dicek (mis. 401 tanpa key).
  async function checkNow(pools) {
    const cohort = loadCohort();
    const byAddr = new Map(cohort.map((r) => [r.address, r]));
    let checked = 0, alive = 0, lastErr = '';
    for (const p of (pools || []).slice(0, MAX_CHECK_PER_LOAD)) {
      const a = p?.attributes || {};
      const addr = p?.id || a?.address;
      if (!addr) continue;
      const r = await CoinGecko.getPoolDetail(addr);
      if (!r.ok) { lastErr = r.error || `HTTP ${r.status}`; continue; }
      const attrs = r.data?.attributes || {};
      const isAlive = aliveOf(attrs);
      checked++; if (isAlive) alive++;
      const rec = byAddr.get(addr);
      if (rec) {
        rec.lastCheckedTs = Date.now();
        rec.lastAlive = isAlive;
        rec.reserve = attrs.reserve_in_usd ?? null;
        rec.volume24 = attrs.volume_usd?.h24 ?? null;
      }
      await sleep(CHECK_GAP_MS);
    }
    saveCohort(cohort);
    return { checked, alive, error: checked === 0 ? lastErr : '' };
  }

  function render(el, snapshot, buckets, cohortN, error) {
    const pct = snapshot.checked > 0
      ? (snapshot.alive / snapshot.checked * 100).toFixed(0) + '%'
      : '—';
    const rows = buckets.map((b) => `<tr>
      <td>${esc(b.label)}</td><td class="num">${b.n}</td>
      <td class="num">${b.checked}</td>
      <td class="num">${b.pct == null ? '—' : b.pct.toFixed(0) + '%'}</td></tr>`).join('');
    el.innerHTML =
      `<p><strong>Snapshot saat ini:</strong> ${snapshot.alive} dari ${snapshot.checked} pool terbaru ` +
      `masih punya likuiditas nyata (${pct}). Ambang "hidup": reserve ≥ ${fmtUSD(RESERVE_THRESHOLD_USD)} ` +
      `dan volume 24j &gt; 0. Kohort tercatat di browser ini: ${cohortN} pool.</p>` +
      (error ? `<p><strong>Cek ulang gagal:</strong> ${esc(error)} — bagian ini tidak menampilkan ` +
        `angka karangan. Cek ulang paling andal via Demo key + proxy (endpoint detail pool kadang 401 tanpa key).</p>` : '') +
      `<table><thead><tr><th>Umur kohort (sejak pertama terlihat)</th><th>Pool</th>` +
      `<th>Sudah dicek</th><th>% masih hidup</th></tr></thead><tbody>${rows}</tbody></table>` +
      `<p class="attr">% dihitung hanya dari pool yang sudah dicek — yang belum dicek tidak masuk ` +
      `penyebut. Umur terpanjang di sini dibatasi data kunjungan browser ini — tidak ada klaim umur mingguan.</p>`;
  }

  // Jalankan di background setelah onchain selesai. Tidak pernah throw.
  async function run(newPools) {
    const el = document.getElementById('survivalContent');
    if (!el) return;
    try {
      recordBirths(newPools);
      el.innerHTML = '<p>Mengecek ulang likuiditas pool terbaru…</p>';
      const snapshot = await checkNow(newPools);
      const cohort = loadCohort();
      render(el, snapshot, computeBucketStats(cohort, Date.now()), cohort.length, snapshot.error);
    } catch (e) {
      el.innerHTML = `<p>Cek ulang gagal: ${esc(String(e))} — tidak ada angka ditampilkan.</p>`;
    }
  }

  return { run, recordBirths, checkNow, aliveOf, bucketOf, computeBucketStats,
           loadCohort, RESERVE_THRESHOLD_USD, enabled: true };
})();
