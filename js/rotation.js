/* Modul Rotation: pangsa pasar sektor, histori snapshot lokal, catatan mingguan rule-based.
   Semua angka berasal dari /coins/categories. Tidak ada angka karangan. */
const Rotation = (() => {
  const fmtUSD = (n) => n == null ? '—' : '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 });
  const fmtPct = (n, d = 2) => n == null ? '—' : (n > 0 ? '+' : '') + Number(n).toFixed(d) + '%';
  const fmtShare = (n) => (n * 100).toFixed(2) + '%';

  // Saring snapshot categories ke 8 sektor yang dipantau; buang yang mcap/chg null.
  function pickSectors(allCategories) {
    const byId = new Map(allCategories.map((c) => [c.id, c]));
    return CONFIG.SECTORS.map((s) => {
      const c = byId.get(s.id);
      if (!c || c.market_cap == null || c.market_cap_change_24h == null) return null;
      return { ...s, name: c.name, market_cap: c.market_cap,
               chg24: c.market_cap_change_24h, volume24h: c.volume_24h };
    }).filter(Boolean);
  }

  // Pangsa kini + pangsa 24j lalu (tersirat: mcap_kemarin = mcap / (1 + chg/100)).
  // Guard jujur: bila chg24 = -100 (atau lebih rendah), penyebut 0/negatif -> mcap
  // kemarin diperlakukan 0 (sektor itu praktis hilang kemarin). Bila total kemarin 0,
  // sharePrev semua 0 — bukan NaN, bukan angka karangan.
  function computeShares(sectors) {
    const total = sectors.reduce((a, s) => a + s.market_cap, 0);
    const prev = sectors.map((s) => {
      const denom = 1 + s.chg24 / 100;
      return denom <= 0 ? 0 : s.market_cap / denom;
    });
    const totalPrev = prev.reduce((a, v) => a + v, 0);
    return sectors.map((s, i) => {
      const share = total > 0 ? s.market_cap / total : 0;
      const sharePrev = totalPrev > 0 ? prev[i] / totalPrev : 0;
      return { ...s, share, sharePrev, deltaPp: (share - sharePrev) * 100 };
    });
  }

  // Simpan snapshot {ts, mcap per sektor} ke localStorage (maks 60) untuk grafik histori.
  function recordSnapshot(rows) {
    try {
      const hist = JSON.parse(localStorage.getItem(CONFIG.HISTORY_KEY) || '[]');
      hist.push({ ts: Date.now(), mcap: Object.fromEntries(rows.map((r) => [r.id, r.market_cap])) });
      localStorage.setItem(CONFIG.HISTORY_KEY, JSON.stringify(hist.slice(-60)));
      return hist.slice(-60);
    } catch { return []; }
  }
  function loadHistory() {
    try { return JSON.parse(localStorage.getItem(CONFIG.HISTORY_KEY) || '[]'); } catch { return []; }
  }

  // Catatan mingguan rule-based dari data nyata (bukan teks generik).
  function weeklyNote(rows, newPools, trending) {
    const total = rows.reduce((a, s) => a + s.market_cap, 0);
    const sorted = [...rows].sort((a, b) => b.deltaPp - a.deltaPp);
    const top = sorted[0], bottom = sorted[sorted.length - 1];
    const byChg = [...rows].sort((a, b) => b.chg24 - a.chg24);
    const byVol = [...rows].sort((a, b) => (b.volume24h ?? 0) - (a.volume24h ?? 0));
    const solMeme = rows.find((r) => r.id === 'solana-meme-coins');
    const solTotal = rows.filter((r) => r.solanaNative)
      .reduce((a, s) => a + s.market_cap, 0);
    const dexCount = {};
    (newPools || []).forEach((p) => {
      const d = p?.relationships?.dex?.data?.id ?? 'unknown';
      dexCount[d] = (dexCount[d] || 0) + 1;
    });
    const topDex = Object.entries(dexCount).sort((a, b) => b[1] - a[1])[0];
    const lines = [
      `Total market cap 8 sektor yang dipantau: ${fmtUSD(total)}.`,
      `Rotasi terbesar: ${top.label} merebut pangsa paling banyak (+${top.deltaPp.toFixed(2)} poin persentase, ` +
        `pangsa ${fmtShare(top.share)}, 24j ${fmtPct(top.chg24)}), sementara ${bottom.label} kehilangan ` +
        `paling banyak (${bottom.deltaPp.toFixed(2)} pp, pangsa ${fmtShare(bottom.share)}, 24j ${fmtPct(bottom.chg24)}).`,
      `Performa 24 jam tertinggi: ${byChg[0].label} (${fmtPct(byChg[0].chg24)}); terendah: ` +
        `${byChg[byChg.length - 1].label} (${fmtPct(byChg[byChg.length - 1].chg24)}).`,
      `Volume 24 jam terbesar: ${byVol[0].label} (${fmtUSD(byVol[0].volume24h)}) — ` +
        `${((byVol[0].volume24h ?? 0) / rows.reduce((a, s) => a + (s.volume24h ?? 0), 0) * 100).toFixed(1)}% dari total volume 8 sektor.`,
    ];
    if (solMeme) {
      lines.push(`Solana Meme: market cap ${fmtUSD(solMeme.market_cap)} (${fmtShare(solMeme.share)} pangsa, ` +
        `24j ${fmtPct(solMeme.chg24)}). Tiga sektor Solana-native total ${fmtUSD(solTotal)} ` +
        `(${(solTotal / total * 100).toFixed(1)}% dari total yang dipantau).`);
    }
    if (newPools?.length) {
      lines.push(`Onchain Solana: ${newPools.length} pool terbaru tercatat (jendela tangkapan ~menit terakhir ` +
        `tanpa key); DEX paling aktif ${topDex ? `${topDex[0]} (${topDex[1]} pool)` : '—'}. ` +
        `${trending?.length ?? 0} pool trending dipantau.`);
    }
    lines.push(`Catatan metodologi: pangsa = market cap sektor / total 8 sektor. "24 jam lalu" dihitung ` +
      `dari market_cap_change_24h API, bukan dari histori tersimpan. Week-on-week penuh menunggu ` +
      `snapshot lokal terkumpul (grafik Histori snapshot).`);
    return lines;
  }

  // --- Rendering ---
  function renderTable(rows) {
    const tb = document.querySelector('#sectorTable tbody');
    tb.innerHTML = rows.map((r) => `<tr>
      <td>${r.label}${r.solanaNative ? ' <span class="badge-sol">Solana-native</span>' : ''}</td>
      <td class="num">${fmtUSD(r.market_cap)}</td>
      <td class="num">${fmtShare(r.share)}</td>
      <td class="num">${fmtShare(r.sharePrev)}</td>
      <td class="num ${r.deltaPp >= 0 ? 'up' : 'down'}">${r.deltaPp >= 0 ? '+' : ''}${r.deltaPp.toFixed(2)} pp</td>
      <td class="num ${r.chg24 >= 0 ? 'up' : 'down'}">${fmtPct(r.chg24)}</td>
      <td class="num">${fmtUSD(r.volume24h)}</td></tr>`).join('');
  }

  let shareChart = null, historyChart = null;
  function renderCharts(rows, history) {
    const fallback = document.getElementById('chartFallback');
    if (typeof Chart === 'undefined') {
      // Fallback SVG sederhana bila CDN Chart.js tidak terjangkau.
      fallback.classList.remove('hidden');
      const max = Math.max(...rows.map((r) => r.share));
      fallback.innerHTML = '<h3>Pangsa kini (fallback — Chart.js CDN tidak termuat)</h3>' +
        rows.map((r) => `<div class="svgbars"><span>${r.label}</span><svg width="100%" height="18"><rect width="${(r.share / max * 100).toFixed(1)}%" height="18" fill="#9945FF"></rect></svg><b>${fmtShare(r.share)}</b></div>`).join('');
      return;
    }
    fallback.classList.add('hidden');
    const labels = rows.map((r) => r.label);
    if (shareChart) shareChart.destroy();
    shareChart = new Chart(document.getElementById('shareChart'), {
      type: 'bar',
      data: { labels, datasets: [
        { label: 'Pangsa kini (%)', data: rows.map((r) => +(r.share * 100).toFixed(2)),
          backgroundColor: '#9945FF' },
        { label: 'Pangsa 24j lalu (%)', data: rows.map((r) => +(r.sharePrev * 100).toFixed(2)),
          backgroundColor: '#14F195' },
      ]},
      options: { responsive: true, plugins: { title: { display: true, text: 'Pangsa pasar sektor: kini vs 24 jam lalu (%)' } },
        scales: { y: { beginAtZero: true } } },
    });
    if (historyChart) historyChart.destroy();
    const hLabels = history.map((h) => new Date(h.ts).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }));
    historyChart = new Chart(document.getElementById('historyChart'), {
      type: 'line',
      data: { labels: hLabels, datasets: rows.map((r, i) => ({
        label: r.label,
        data: history.map((h) => {
          const tot = Object.values(h.mcap).reduce((a, v) => a + v, 0);
          return tot ? +((h.mcap[r.id] ?? 0) / tot * 100).toFixed(2) : null;
        }),
        borderColor: ['#9945FF', '#14F195', '#00C2FF', '#FF6B35', '#FFD166', '#EF476F', '#06D6A0', '#8E44AD'][i % 8],
        tension: 0.2, spanGaps: true,
      }))},
      options: { responsive: true, plugins: { title: { display: true,
        text: `Histori snapshot lokal — pangsa per sektor (${history.length} snapshot)` } },
        scales: { y: { beginAtZero: true } } },
    });
  }

  function renderNote(lines) {
    document.getElementById('weeklyNote').innerHTML =
      '<ul>' + lines.map((l) => `<li>${l}</li>`).join('') + '</ul>';
  }

  return { pickSectors, computeShares, recordSnapshot, loadHistory, weeklyNote,
           renderTable, renderCharts, renderNote, fmtUSD };
})();
