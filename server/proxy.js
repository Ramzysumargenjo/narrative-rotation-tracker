// Proxy CoinGecko Demo API — zero dependency, Node 18+ (fetch bawaan).
//
// Tugasnya SATU: meneruskan request frontend ke api.coingecko.com sambil
// menambahkan header x-cg-demo-api-key dari env CG_DEMO_KEY, supaya key
// TIDAK PERNAH masuk kode frontend, repo, log, atau chat.
//
// Aturan:
// - Key hanya dibaca dari process.env.CG_DEMO_KEY. Tanpa key, request tetap
//   diteruskan tanpa header (berperilaku seperti akses publik).
// - TIDAK PERNAH log key, header, atau isi body. Log hanya: method, path, status.
// - Hanya GET, hanya path yang di-whitelist (endpoint yang dipakai app).
// - Timeout upstream 15 detik; gagal upstream -> 502 tanpa bocor detail.
//
// Jalankan lokal:
//   CG_DEMO_KEY=<key> node server/proxy.js        # port default 3000
//   SERVE_STATIC=1 node server/proxy.js           # + sajikan file statis repo
//                                                  # (dev lokal saja; di Render
//                                                  # file disajikan static site)
//
// Di Render: web service `node server/proxy.js`, env CG_DEMO_KEY diisi lewat
// dashboard Render (bukan di repo). Static site me-rewrite /api/* ke service ini.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = Number(process.env.PORT || 3000);
const API_KEY = process.env.CG_DEMO_KEY || '';
const UPSTREAM = 'https://api.coingecko.com/api/v3';
const TIMEOUT_MS = 30000; // Egress VM lambat/flaky (curl ke CoinGecko ~7 dtk, sempat >15 dtk).
const SERVE_STATIC = process.env.SERVE_STATIC === '1';
const ROOT = path.join(__dirname, '..');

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

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

function serveStatic(req, res) {
  const urlPath = decodeURIComponent(req.url.split('?')[0]);
  let filePath = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);
  if (!filePath.startsWith(ROOT)) { res.writeHead(403); res.end(); return true; }
  try {
    if (fs.statSync(filePath).isDirectory()) filePath = path.join(filePath, 'index.html');
    const data = fs.readFileSync(filePath);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
    res.end(data);
    return true;
  } catch {
    return false;
  }
}

const server = http.createServer(async (req, res) => {
  const started = Date.now();
  const u = new URL(req.url, 'http://localhost');
  const log = (status) => {
    // Log aman: method + pathname + status saja. TIDAK PERNAH query/header/body.
    console.log(`${req.method} ${u.pathname} -> ${status} ${Date.now() - started}ms`);
  };

  // CORS: frontend di static site (origin berbeda) boleh memanggil proxy ini.
  // Proxy hanya GET data publik, jadi Allow-Origin * aman di sini.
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

  // Selain /api/*: sajikan file statis hanya bila SERVE_STATIC=1 (dev lokal).
  if (!u.pathname.startsWith('/api/')) {
    if (SERVE_STATIC && serveStatic(req, res)) { log(200); return; }
    res.writeHead(404, { ...cors, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'not found' }));
    log(404);
    return;
  }

  const segments = u.pathname.slice('/api/'.length).split('/').filter(Boolean);
  if (!pathAllowed(segments)) {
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
});

server.listen(PORT, () => {
  console.log(`proxy listening on :${PORT} (key ${API_KEY ? 'set' : 'NOT SET - public access mode'})`);
});
