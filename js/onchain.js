/* Modul Onchain Solana: new_pools + trending_pools. */
const Onchain = (() => {
  const fmtUSD = (n) => n == null ? '—' : '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 });
  const fmtTime = (iso) => {
    if (!iso) return '—';
    try { return new Date(iso).toISOString().replace('T', ' ').slice(0, 19) + ' UTC'; } catch { return iso; }
  };
  const dexOf = (p) => p?.relationships?.dex?.data?.id ?? '—';
  // Escape string API sebelum masuk innerHTML: nama pool dikontrol pembuat token,
  // bisa berisi tag HTML/script. fmtTime juga di-escape karena fallback-nya
  // mengembalikan string mentah dari API.
  const esc = (s) => String(s ?? '—')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const tx24 = (p) => {
    const t = p?.attributes?.transactions?.h24;
    return t ? `${t.buys + t.sells} (${t.buys} beli / ${t.sells} jual)` : '—';
  };

  function renderNewPools(pools) {
    document.getElementById('newPoolsCount').textContent = `(${pools.length} pool)`;
    const tb = document.querySelector('#newPoolsTable tbody');
    tb.innerHTML = pools.slice(0, 20).map((p) => {
      const a = p.attributes || {};
      return `<tr><td>${esc(a.name)}</td><td>${esc(fmtTime(a.pool_created_at))}</td>` +
        `<td>${esc(dexOf(p))}</td><td class="num">${fmtUSD(a.fdv_usd)}</td>` +
        `<td class="num">${fmtUSD(a.volume_usd?.h24)}</td></tr>`;
    }).join('') || '<tr><td colspan="5">Tidak ada data.</td></tr>';
  }

  function renderTrending(pools) {
    document.getElementById('trendCount').textContent = `(${pools.length} pool)`;
    const tb = document.querySelector('#trendTable tbody');
    tb.innerHTML = pools.map((p) => {
      const a = p.attributes || {};
      return `<tr><td>${esc(a.name)}</td><td>${esc(fmtTime(a.pool_created_at))}</td>` +
        `<td>${esc(dexOf(p))}</td><td class="num">${fmtUSD(a.volume_usd?.h24)}</td>` +
        `<td class="num">${tx24(p)}</td></tr>`;
    }).join('') || '<tr><td colspan="5">Tidak ada data.</td></tr>';
  }

  return { renderNewPools, renderTrending };
})();
