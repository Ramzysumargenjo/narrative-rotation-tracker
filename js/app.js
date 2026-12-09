/* App orchestrator: muat categories -> onchain (berurutan, beri jeda antar call). */
const App = (() => {
  const stamp = document.getElementById('dataStamp');
  const errBox = document.getElementById('errorBox');

  function setStamp(fromCache) {
    const now = new Date();
    const hhmm = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    stamp.textContent = `Data per ${hhmm} WIB${fromCache ? ' (cache lokal)' : ''} · sumber CoinGecko`;
  }
  function showError(msg) {
    errBox.classList.remove('hidden');
    errBox.innerHTML = `<strong>Data gagal dimuat:</strong> ${msg}<br>` +
      'Angka tidak ditampilkan karena API tidak membalas — bukan angka karangan. ' +
      'Coba tombol Refresh data setelah beberapa detik (rate limit CoinGecko tanpa key menyamar sebagai 401).';
  }
  function clearError() { errBox.classList.add('hidden'); errBox.innerHTML = ''; }

  async function load(force = false) {
    clearError();
    stamp.textContent = 'Memuat data…';
    let usedCache = false;
    // Refresh manual = deteksi ulang proxy (proxy free tidur; jangan kunci ke direct).
    if (force) CoinGecko.resetBase();

    // 1) Kategori (rotation)
    const cat = await CoinGecko.getCategories(force);
    if (!cat.ok) { showError(cat.error || `HTTP ${cat.status} pada /coins/categories`); return; }
    usedCache = !!cat.fromCache;
    const sectors = Rotation.pickSectors(cat.data);
    if (sectors.length === 0) {
      showError('Semua kategori yang dipantau membalas market_cap null — tidak ada angka valid untuk ditampilkan.');
      return;
    }
    const rows = Rotation.computeShares(sectors);
    const history = Rotation.recordSnapshot(rows);
    Rotation.renderTable(rows);
    Rotation.renderCharts(rows, history);
    // Catatan + stempel langsung dari data kategori (jangan tunggu onchain yang lambat).
    Rotation.renderNote(Rotation.weeklyNote(rows, [], []));
    setStamp(usedCache);

    // 2) Onchain Solana — berurutan + jeda (hindari burst)
    await CoinGecko.gap();
    const np = await CoinGecko.getNewPools(force);
    let newPools = [];
    if (np.ok) {
      newPools = np.data; Onchain.renderNewPools(newPools);
      if (np.partial) {
        document.getElementById('newPoolsCount').textContent +=
          ' — halaman 2 tidak termuat (rate limit CoinGecko, coba Refresh nanti)';
      }
    }
    else {
      document.querySelector('#newPoolsTable tbody').innerHTML =
        `<tr><td colspan="5">Gagal memuat: ${np.error || 'HTTP ' + np.status} — coba Refresh.</td></tr>`;
    }
    await CoinGecko.gap();
    const tp = await CoinGecko.getTrendingPools(force);
    let trending = [];
    if (tp.ok) { trending = tp.data; Onchain.renderTrending(trending); }
    else {
      document.querySelector('#trendTable tbody').innerHTML =
        `<tr><td colspan="5">Gagal memuat: ${tp.error || 'HTTP ' + tp.status} — coba Refresh.</td></tr>`;
    }

    // 3) Catatan mingguan diperbarui dengan data onchain (bila ada)
    Rotation.renderNote(Rotation.weeklyNote(rows, newPools, trending));
    setStamp(usedCache);

    // 4) Survival Study jalan di background (tidak diblokir): catat kelahiran pool
    // baru + cek ulang likuiditasnya. Modulnya menampilkan error jujur sendiri
    // bila endpoint detail pool menolak (mis. tanpa Demo key).
    Survival.run(newPools);
  }

  document.getElementById('refreshBtn').addEventListener('click', () => load(true));
  document.addEventListener('DOMContentLoaded', () => load(false));
  return { load };
})();
