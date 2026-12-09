'use strict';
// Orquestra Viva: servidor pequenininho que entrega a pasta app/.
// Roda sozinho (`node servidor.js`, abre no navegador) ou dentro do app do PC.
const http = require('http');
const fs = require('fs');
const path = require('path');
const APP = path.join(__dirname, 'app');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2' };
const servidor = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  let rel; try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); return res.end(); }
  if (rel === '/') rel = '/index.html';
  const arq = path.normalize(path.join(APP, rel));
  if (!arq.startsWith(APP + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(arq, (e, buf) => {
    if (e) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('Não encontrado'); }
    res.writeHead(200, { 'content-type': TIPOS[path.extname(arq)] || 'application/octet-stream', 'cache-control': rel.startsWith('/sons/') ? 'public, max-age=31536000' : 'no-cache' });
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
