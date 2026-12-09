'use strict';
// Orquestra Viva: servidor pequenininho que entrega a pasta app/.
// Roda sozinho (`node servidor.js`, abre no navegador) ou dentro do app do PC.
const http = require('http');
const fs = require('fs');
const path = require('path');
const APP = path.join(__dirname, 'app');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2' };
/* ---------- trilha adaptativa: o jogo manda, a orquestra obedece ----------
   POST (ou GET com parâmetros) em /api/controle com { musica, tensao, energia, brilho, pad, volume }.
   A página da orquestra fica escutando em /api/eventos e devolve o estado em /api/estado. */
const ouvintes = new Set();
let estado = { tocando: false };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type' };
function json(res, cod, obj) { res.writeHead(cod, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...CORS }); res.end(JSON.stringify(obj)); }
function corpo(req) {
  return new Promise(ok => { let b = ''; req.on('data', c => { b += c; if (b.length > 8192) req.destroy(); }); req.on('end', () => { try { ok(b ? JSON.parse(b) : {}); } catch { ok(null); } }); });
}
const num = (v, lo = 0, hi = 100) => v === undefined || v === null || v === '' || isNaN(+v) ? undefined : Math.max(lo, Math.min(hi, +v));
function limpaControle(o) {
  const c = {};
  if (o.musica !== undefined) c.musica = o.musica === null || o.musica === '' || o.musica === 'parar' ? null : String(o.musica).slice(0, 80);
  for (const k of ['tensao', 'energia', 'brilho', 'volume']) { const v = num(o[k]); if (v !== undefined) c[k] = v; }
  if (['virada', 'silencio', 'final'].includes(o.pad)) c.pad = o.pad;
  if (o.semente !== undefined && !isNaN(+o.semente)) c.semente = (+o.semente) >>> 0;
  return c;
}
async function api(req, res, rel, url) {
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }
  if (rel === '/api/eventos') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive', ...CORS });
    res.write('retry: 1500\n\n'); ouvintes.add(res);
    const ping = setInterval(() => res.write(': oi\n\n'), 20000);
    req.on('close', () => { clearInterval(ping); ouvintes.delete(res); });
    return;
  }
  if (rel === '/api/controle') {
    const o = req.method === 'POST' ? await corpo(req) : Object.fromEntries(url.searchParams);
    if (!o) return json(res, 400, { ok: false, erro: 'JSON inválido' });
    const c = limpaControle(o);
    if (!Object.keys(c).length) return json(res, 400, { ok: false, erro: 'Mande pelo menos um de: musica, tensao, energia, brilho, pad, volume.' });
    for (const r of ouvintes) r.write('data: ' + JSON.stringify(c) + '\n\n');
    return json(res, 200, { ok: true, ouvindo: ouvintes.size > 0, estado });
  }
  if (rel === '/api/estado') {
    if (req.method === 'POST') { const o = await corpo(req); if (o && typeof o === 'object') estado = { ...o, atualizado: Date.now() }; return json(res, 200, { ok: true }); }
    return json(res, 200, { ...estado, ouvindo: ouvintes.size > 0 });
  }
  json(res, 404, { ok: false, erro: 'Não existe' });
}

const servidor = http.createServer((req, res) => {
  let rel, url; try { url = new URL(req.url, 'http://x'); rel = decodeURIComponent(url.pathname); } catch { res.writeHead(400); return res.end(); }
  if (rel.startsWith('/api/')) return api(req, res, rel, url);
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  if (rel === '/') rel = '/index.html';
  const arq = path.normalize(path.join(APP, rel));
  if (!arq.startsWith(APP + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(arq, (e, buf) => {
    if (e) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('Não encontrado'); }
    res.writeHead(200, { 'content-type': TIPOS[path.extname(arq)] || 'application/octet-stream', 'cache-control': rel.startsWith('/sons/') ? 'public, max-age=31536000' : 'no-cache', ...(rel === '/orquestra-viva.js' ? CORS : {}) });
    res.end(req.method === 'HEAD' ? undefined : buf);
  });
});
function iniciar(porta = 47900, host = '127.0.0.1', tentativas = 20) {
  return new Promise((ok, falhou) => {
    const tenta = (p, resta) => {
      const err = e => { servidor.off('listening', ouvindo); if (e.code === 'EADDRINUSE' && resta > 0) tenta(p + 1, resta - 1); else falhou(e); };
      const ouvindo = () => { servidor.off('error', err); ok(p); };
      servidor.once('error', err); servidor.once('listening', ouvindo); servidor.listen(p, host);
    };
    tenta(porta, tentativas);
  });
}
module.exports = { iniciar };
if (require.main === module) iniciar(Number(process.env.PORT) || 47900).then(p => console.log('\n  Orquestra Viva: http://localhost:' + p + '\n'));
