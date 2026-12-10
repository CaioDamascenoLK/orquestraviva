'use strict';
// Orquestra Viva: servidor pequenininho que entrega a pasta app/.
// Roda sozinho (`node servidor.js`, abre no navegador) ou dentro do app do PC.
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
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
/* ---------- ler partitura de PDF/imagem (OMR) com o Audiveris instalado no PC ----------
   GET /api/omr diz se ele foi achado; POST /api/omr (corpo = o arquivo, cabeçalho x-nome) devolve o .mxl.
   Só aceita pedidos da própria página (sem CORS), pra nenhum site de fora mandar arquivo pra cá. */
function achaAudiveris() {
  const c = [process.env.AUDIVERIS];
  try { c.push(fs.readFileSync(path.join(os.homedir(), '.orquestraviva-audiveris'), 'utf8').trim()); } catch { }
  if (process.platform === 'win32') {
    for (const b of [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs')]) if (b) c.push(path.join(b, 'Audiveris', 'Audiveris.exe'), path.join(b, 'Audiveris', 'bin', 'Audiveris.bat'));
  } else if (process.platform === 'darwin') c.push('/Applications/Audiveris.app/Contents/MacOS/Audiveris');
  else c.push('/opt/audiveris/bin/Audiveris', '/opt/audiveris/bin/audiveris', '/usr/bin/audiveris', '/app/bin/audiveris');
  return c.find(x => x && fs.existsSync(x)) || null;
}
const mesmaOrigem = req => { const o = req.headers.origin; return !o || o === 'http://' + req.headers.host; };
function achaMxl(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) out.push(...achaMxl(f)); else if (/\.(mxl|musicxml|xml)$/i.test(e.name)) out.push(f); }
  return out.sort();
}
async function omr(req, res) {
  if (!mesmaOrigem(req)) { res.writeHead(403); return res.end(); }
  const exe = achaAudiveris();
  if (req.method !== 'POST') return json(res, 200, { instalado: !!exe });
  if (!exe) return json(res, 400, { ok: false, erro: 'O Audiveris não está instalado.' });
  const nome = (decodeURIComponent(req.headers['x-nome'] || 'partitura.pdf').replace(/[^\w.\- ]+/g, '_').slice(-80)) || 'partitura.pdf';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ov-omr-')), arq = path.join(dir, nome), saida = path.join(dir, 'saida');
  const limpa = () => fs.rm(dir, { recursive: true, force: true }, () => { });
  try {
    await new Promise((ok, falha) => { const w = fs.createWriteStream(arq); let n = 0; req.on('data', c => { n += c.length; if (n > 200e6) { req.destroy(); falha(new Error('Arquivo grande demais.')); } }); req.pipe(w); w.on('finish', ok); w.on('error', falha); });
    const log = await new Promise((ok, falha) => {
      const bat = /\.bat$/i.test(exe);
      const p = spawn(bat ? 'cmd.exe' : exe, [...(bat ? ['/c', exe] : []), '-batch', '-export', '-output', saida, '--', arq], { windowsHide: true });
      let t = ''; p.stdout.on('data', d => t = (t + d).slice(-4000)); p.stderr.on('data', d => t = (t + d).slice(-4000));
      const fim = setTimeout(() => { p.kill(); falha(new Error('Demorou demais (mais de 15 minutos).')); }, 15 * 60e3);
      p.on('error', e => { clearTimeout(fim); falha(e); }); p.on('close', () => { clearTimeout(fim); ok(t); });
    });
    const achados = fs.existsSync(saida) ? achaMxl(saida) : [];
    if (!achados.length) { limpa(); return json(res, 422, { ok: false, erro: 'O Audiveris não conseguiu ler nenhuma pauta nesse arquivo.', log: log.slice(-800) }); }
    const buf = fs.readFileSync(achados[0]); limpa();
    res.writeHead(200, { 'content-type': 'application/vnd.recordare.musicxml', 'x-partes': String(achados.length), 'cache-control': 'no-store' }); res.end(buf);
  } catch (e) { limpa(); json(res, 500, { ok: false, erro: e.message }); }
}
/* ---------- abrir .mscz/.mscx: o MuseScore instalado converte pra MusicXML ---------- */
function achaMuseScore() {
  const c = [process.env.MUSESCORE];
  if (process.platform === 'win32') {
    for (const b of [process.env.ProgramFiles, process.env['ProgramFiles(x86)']]) if (b) for (const v of ['4', '3']) c.push(path.join(b, 'MuseScore ' + v, 'bin', 'MuseScore' + v + '.exe'));
  } else if (process.platform === 'darwin') c.push('/Applications/MuseScore 4.app/Contents/MacOS/mscore', '/Applications/MuseScore 3.app/Contents/MacOS/mscore');
  else c.push('/usr/bin/mscore4portable', '/usr/bin/mscore', '/usr/bin/musescore', '/usr/bin/mscore3', '/usr/local/bin/mscore');
  return c.find(x => x && fs.existsSync(x)) || null;
}
async function musescore(req, res) {
  if (!mesmaOrigem(req)) { res.writeHead(403); return res.end(); }
  const exe = achaMuseScore();
  if (req.method !== 'POST') return json(res, 200, { instalado: !!exe });
  if (!exe) return json(res, 400, { ok: false, erro: 'O MuseScore não está instalado.' });
  const nome = (decodeURIComponent(req.headers['x-nome'] || 'p.mscz').replace(/[^\w.\- ]+/g, '_').slice(-80)) || 'p.mscz';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ov-mscz-')), arq = path.join(dir, nome), out = path.join(dir, 'saida.musicxml');
  const limpa = () => fs.rm(dir, { recursive: true, force: true }, () => { });
  try {
    await new Promise((ok, falha) => { const w = fs.createWriteStream(arq); req.pipe(w); w.on('finish', ok); w.on('error', falha); });
    const log = await new Promise((ok, falha) => {
      const p = spawn(exe, ['-o', out, arq], { windowsHide: true, env: { ...process.env, QT_QPA_PLATFORM: process.platform === 'linux' ? 'offscreen' : process.env.QT_QPA_PLATFORM || '' } });
      let t = ''; p.stdout.on('data', d => t = (t + d).slice(-3000)); p.stderr.on('data', d => t = (t + d).slice(-3000));
      const fim = setTimeout(() => { p.kill(); falha(new Error('O MuseScore demorou demais.')); }, 3 * 60e3);
      p.on('error', e => { clearTimeout(fim); falha(e); }); p.on('close', () => { clearTimeout(fim); ok(t); });
    });
    if (!fs.existsSync(out)) { limpa(); return json(res, 422, { ok: false, erro: 'O MuseScore não conseguiu converter esse arquivo.', log: log.slice(-600) }); }
    const buf = fs.readFileSync(out); limpa();
    res.writeHead(200, { 'content-type': 'application/vnd.recordare.musicxml+xml', 'cache-control': 'no-store' }); res.end(buf);
  } catch (e) { limpa(); json(res, 500, { ok: false, erro: e.message }); }
}
async function api(req, res, rel, url) {
  if (rel === '/api/omr') return omr(req, res);
  if (rel === '/api/musescore') return musescore(req, res);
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
