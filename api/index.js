// Proxy CoinGecko Demo API sebagai fungsi serverless Vercel — port dari
// server/proxy.js (jalur Render/dev lokal). Zero dependency, Node 18+.
//
// Tugasnya SATU: meneruskan request frontend ke api.coingecko.com sambil
// menambahkan header x-cg-demo-api-key dari env CG_DEMO_KEY, supaya key
// TIDAK PERNAH masuk kode frontend, repo, log, atau chat.
//
// Aturan (sama persis dengan server/proxy.js):
// - Key hanya dibaca dari process.env.CG_DEMO_KEY. Tanpa key, request tetap
//   diteruskan tanpa header (berperilaku seperti akses publik).
// - TIDAK PERNAH log key, header, atau isi body. Log hanya: method, path, status.
// - Hanya GET, hanya path yang di-whitelist (endpoint yang dipakai app).
// - Timeout upstream 30 detik; gagal upstream -> 502 tanpa bocor detail.
//
// Routing: vercel.json me-rewrite /api/* ke fungsi ini; URL asli lengkap
// tetap ada di req.url. CG_DEMO_KEY diisi di dashboard Vercel
// (Project -> Settings -> Environment Variables, Production), bukan di repo.
const API_KEY = process.env.CG_DEMO_KEY || '';
const UPSTREAM = 'https://api.coingecko.com/api/v3';
const TIMEOUT_MS = 30000;

// Path upstream yang boleh diteruskan (tanpa /api/v3). Pola '*' = satu segmen.
const ALLOW = [
  ['ping'],
  ['coins', 'categories'],
  ['onchain', 'networks', 'solana', 'new_pools'],
  ['onchain', 'networks', 'solana', 'trending_pools'],
  ['onchain', 'networks', 'solana', 'pools', '*'],
  ['onchain', 'networks', 'solana', 'pools', '*', 'ohlcv', 'day'],
];

function pathAllowed(segments) {
  return ALLOW.some((pattern) =>
    pattern.length === segments.length &&
    pattern.every((p, i) => p === '*' || p === segments[i]));
}

module.exports = async (req, res) => {
  const started = Date.now();
  const u = new URL(req.url, 'http://localhost');
  const log = (status) => {
    // Log aman: method + pathname + status saja. TIDAK PERNAH query/header/body.
    console.log(`${req.method} ${u.pathname} -> ${status} ${Date.now() - started}ms`);
  };

  // CORS: sama seperti proxy (di Vercel sebenarnya same-origin, tapi
  // dipertahankan agar perilaku identik).
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS' };
  if (req.method === 'OPTIONS') {
    res.writeHead(204, cors);
    res.end();
    log(204);
    return;
  }

  if (req.method !== 'GET') {
    res.writeHead(405, { ...cors, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'method not allowed' }));
    log(405);
    return;
  }

  const segments = u.pathname.slice('/api/'.length).split('/').filter(Boolean);
  if (!u.pathname.startsWith('/api/') || !pathAllowed(segments)) {
    res.writeHead(403, { ...cors, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'endpoint not allowed through this proxy' }));
    log(403);
    return;
  }

  const upstreamUrl = `${UPSTREAM}/${segments.join('/')}${u.search}`;
  try {
    const headers = { Accept: 'application/json' };
    if (API_KEY) headers['x-cg-demo-api-key'] = API_KEY;
    const upstream = await fetch(upstreamUrl, {
      headers,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = await upstream.text();
    res.writeHead(upstream.status, {
      ...cors,
      'Content-Type': upstream.headers.get('content-type') || 'application/json',
      'Cache-Control': 'no-store',
    });
    res.end(body);
    log(upstream.status);
  } catch {
    res.writeHead(502, { ...cors, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'upstream unreachable' }));
    log(502);
  }
};
