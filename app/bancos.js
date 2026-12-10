'use strict';
/* Orquestra Viva: bancos de som de fora, no formato SFZ.
   A pessoa escolhe a pasta de um banco que ela baixou (VSCO 2, Sonatina, Virtual Playing Orchestra, bancos
   do pianobook...). Cada .sfz vira um instrumento novo, que aparece nas listas junto com os de casa.
   Os arquivos ficam guardados no navegador (IndexedDB), então o banco continua lá depois de fechar o app. */
const BANCOS = (() => {
  const NOTA = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
  const numNota = v => {
    if (v == null) return null;
    v = String(v).trim().toLowerCase();
    if (/^-?\d+$/.test(v)) return +v;
    const m = v.match(/^([a-g])([#b]?)(-?\d+)$/); if (!m) return null;
    return NOTA[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (+m[3] + 1) * 12;
  };

  /* ---------- leitor de SFZ ----------
     Entende <control> (default_path, #define), <global>, <master>, <group>, <region> e #include.
     Pega o que importa pra nós: sample, key/lokey/hikey/pitch_keycenter, lovel/hivel, volume, tune, transpose,
     seq_position (round robin), trigger (ignora release), ampeg_release, loop_mode. */
  function leSfz(texto, caminho, achaTexto, prof = 0) {
    const defs = {};
    texto = texto.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');
    // #include e #define primeiro
    texto = texto.replace(/#include\s+"([^"]+)"/g, (_, arq) => { if (prof > 4) return ''; const t = achaTexto(junta(dir(caminho), arq)); return t ? t.replace(/\/\/[^\n]*/g, ' ') : ''; });
    texto = texto.replace(/#define\s+(\$\w+)\s+(\S+)/g, (_, k, v) => { defs[k] = v; return ''; });
    for (const k of Object.keys(defs).sort((a, b) => b.length - a.length)) texto = texto.split(k).join(defs[k]);
    const regioes = []; let ctrl = {}, glob = {}, mast = {}, grp = {}, atual = null, cab = null;
    const fecha = () => { if (cab === 'region' && atual) regioes.push({ ...glob, ...mast, ...grp, ...atual }); };
    const re = /<(\w+)>|([A-Za-z_][\w]*)=/g; let m, ult = null, ultFim = 0, pend = [];
    // tira os pares opcode=valor (o valor vai até o próximo opcode ou cabeçalho: sample=Meu Arquivo.wav funciona)
    const toks = [];
    while ((m = re.exec(texto))) {
      if (ult) toks.push({ k: ult, v: texto.slice(ultFim, m.index).trim() });
      if (m[1]) { toks.push({ cab: m[1].toLowerCase() }); ult = null; } else { ult = m[2].toLowerCase(); ultFim = re.lastIndex; }
    }
    if (ult) toks.push({ k: ult, v: texto.slice(ultFim).trim() });
    void pend;
    for (const t of toks) {
      if (t.cab) {
        fecha(); cab = t.cab;
        if (cab === 'region') atual = {};
        else if (cab === 'group') { grp = {}; atual = grp; }
        else if (cab === 'master') { mast = {}; grp = {}; atual = mast; }
        else if (cab === 'global') { glob = {}; mast = {}; grp = {}; atual = glob; }
        else if (cab === 'control') { atual = ctrl; }
        else atual = null;
        if (cab !== 'region') cab = cab === 'control' ? 'control' : cab;
        continue;
      }
      if (!atual) continue;
      let v = t.v;
      if (t.k !== 'sample') v = v.split(/\s+/)[0];
      atual[t.k] = v;
    }
    fecha();
    const base = (ctrl.default_path || '').replace(/\\/g, '/');
    return regioes.filter(r => r.sample && (r.trigger || 'attack') === 'attack').map(r => {
      const key = numNota(r.key), lo = numNota(r.lokey) ?? key ?? 0, hi = numNota(r.hikey) ?? key ?? 127;
      const raiz = numNota(r.pitch_keycenter) ?? key ?? lo;
      const tr = (+r.transpose || 0) + (+r.tune || 0) / 100;
      return {
        arq: junta(dir(caminho), base + r.sample.replace(/\\/g, '/')),
        lo, hi, raiz: raiz - tr,
        lovel: +r.lovel || 0, hivel: r.hivel != null ? +r.hivel : 127,
        g: Math.pow(10, (+r.volume || 0) / 20), rr: +r.seq_position || 1,
        rel: r.ampeg_release != null ? +r.ampeg_release : null,
        laco: /loop_continuous|loop_sustain/.test(r.loop_mode || r.loopmode || '')
      };
    });
  }
  const dir = p => p.includes('/') ? p.slice(0, p.lastIndexOf('/') + 1) : '';
  function junta(base, rel) {
    const partes = (base + rel).split('/'), out = [];
    for (const p of partes) { if (p === '..') out.pop(); else if (p && p !== '.') out.push(p); }
    return out.join('/');
  }

  /* ---------- palpites pelo nome ---------- */
  const PALPITE = [
    [/violin|violino|vln/i, 'cordas'], [/viola|vla/i, 'cordas'], [/cello|celli|vc\b|violoncel/i, 'cordas'], [/contrabass|double ?bass|basses|\bcb\b|contrabaixo/i, 'cordas'],
    [/string|cordas|ensemble/i, 'cordas'], [/harp|harpa/i, 'dedilhadas'], [/guitar|violão|guitarra|lute|ukulele|banjo|mandolin/i, 'dedilhadas'],
    [/flute|flauta|piccolo|oboe|oboé|clarinet|clarinete|bassoon|fagote|recorder|english horn|cor anglais|sax/i, 'madeiras'],
    [/horn|trompa|trumpet|trompete|trombone|tuba|brass|metais|cornet|euphonium/i, 'metais'],
    [/choir|coral|voice|vox|vozes|soprano|alto|tenor|aah|ooh/i, 'vozes'],
    [/piano|organ|órgão|orgao|celesta|harpsichord|cravo|rhodes|keys/i, 'teclas'],
    [/timpani|tímpano|drum|tambor|perc|cymbal|prato|gong|snare|caixa|kick|bumbo|glock|xylo|marimba|vibra|bell|sino|chime|triangle|tam/i, 'percussao'],
    [/synth|pad|lead/i, 'sintetizadores'], [/bass|baixo/i, 'baixos']
  ];
  const familiaDe = nome => (PALPITE.find(([r]) => r.test(nome)) || [0, 'cordas'])[1];
  const artDe = nome => /pizz/i.test(nome) ? 'pizz' : /trem/i.test(nome) ? 'trem' : /stac|spicc|short|curto|marcato|détaché|detache/i.test(nome) ? 'curto' : 'sus';
  const GM = { cordas: 48, madeiras: 73, metais: 61, vozes: 52, teclas: 0, dedilhadas: 46, baixos: 32, sintetizadores: 88, percussao: 47 };
  const SOLTA = { cordas: 0.4, madeiras: 0.3, metais: 0.35, vozes: 0.8, teclas: 0.6, dedilhadas: 0.9, baixos: 0.3, sintetizadores: 0.8, percussao: 1.2 };
  const slug = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'banco';
  const bonito = s => s.replace(/\.sfz$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();

  /* ---------- guardar (IndexedDB) ---------- */
  let DB = null;
  function db() {
    if (!DB) DB = new Promise((ok, falha) => {
      const r = indexedDB.open('orquestraviva-bancos', 1);
      r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('inst', { keyPath: 'id' }); d.createObjectStore('arq'); };
      r.onsuccess = () => ok(r.result); r.onerror = () => falha(r.error);
    });
    return DB;
  }
  const tx = async (loja, modo, fn) => { const d = await db(); return new Promise((ok, falha) => { const t = d.transaction(loja, modo); const res = fn(t); t.oncomplete = () => ok(res && res.result !== undefined ? res.result : res); t.onerror = () => falha(t.error); t.onabort = () => falha(t.error || new Error('cancelado')); }); };
  const pega = (loja, k) => db().then(d => new Promise((ok, falha) => { const r = d.transaction(loja).objectStore(loja).get(k); r.onsuccess = () => ok(r.result); r.onerror = () => falha(r.error); }));
  const todos = loja => db().then(d => new Promise((ok, falha) => { const r = d.transaction(loja).objectStore(loja).getAll(); r.onsuccess = () => ok(r.result); r.onerror = () => falha(r.error); }));

  let LISTA = [];
  const cfgDe = b => [b.lo, b.hi, b.nome, b.familia, b.sustenta ? 1 : 0, 1, b.familia === 'percussao' ? 0.002 : 0.02, b.rel, GM[b.familia] ?? 48];
  function registra(b) {
    OV.registraBanco(b.id, cfgDe(b), async ctx => {
      const buffers = new Map(), listas = {};
      const arqs = [...new Set(b.regioes.map(r => r.arq))];
      await Promise.all(arqs.map(async arq => {
        const blob = await pega('arq', b.id + '|' + arq); if (!blob) return;
        try { buffers.set('sfz:' + b.id + '|' + arq, await ctx.decodeAudioData(await blob.arrayBuffer())); } catch { }
      }));
      // volume: os bancos vêm de todo jeito; nivela pelo pico do instrumento inteiro (mantendo a diferença entre camadas)
      let pico = 0; for (const buf of buffers.values()) for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i += 7) { const v = Math.abs(d[i]); if (v > pico) pico = v; } }
      const ajuste = pico > 0 ? 0.85 / pico : 1;
      const velMeio = r => (r.lovel + r.hivel) / 2;
      for (const r of b.regioes) {
        const chave = 'sfz:' + b.id + '|' + r.arq; if (!buffers.has(chave)) continue;
        (listas[b.art] = listas[b.art] || []).push({ raiz: r.raiz, cam: b.camadas ? (velMeio(r) >= 64 ? 1 : 0) : 0, arq: chave, g: r.g * ajuste });
      }
      if (b.art !== 'sus' && listas[b.art]) listas.sus = listas[b.art];
      return { listas, buffers };
    });
  }
  async function inicia() {
    try { LISTA = (await todos('inst')).sort((a, b) => a.nome.localeCompare(b.nome)); } catch { LISTA = []; }
    for (const b of LISTA) registra(b);
    return LISTA;
  }

  /* ---------- importar uma pasta ----------
     arquivos: FileList de um <input webkitdirectory> (cada File com webkitRelativePath).
     progresso(texto) vai contando. Devolve os instrumentos criados. */
  async function importa(arquivos, progresso = () => { }) {
    const porCaminho = new Map();
    for (const f of arquivos) porCaminho.set((f.webkitRelativePath || f.name).replace(/\\/g, '/'), f);
    // sem diferenciar maiúsculas (bancos feitos no Windows erram a caixa o tempo todo)
    const semCaixa = new Map(); for (const [k, f] of porCaminho) semCaixa.set(k.toLowerCase(), f);
    const acha = c => porCaminho.get(c) || semCaixa.get(c.toLowerCase());
    const sfzs = [...porCaminho.keys()].filter(k => /\.sfz$/i.test(k));
    if (!sfzs.length) throw new Error('Não achei nenhum arquivo .sfz nessa pasta.');
    const textos = new Map(); for (const c of sfzs) textos.set(c, await acha(c).text());
    const achaTexto = c => { const f = textos.get(c); if (f) return f; return null; };
    const criados = [];
    for (const [i, c] of sfzs.entries()) {
      progresso(`Lendo ${bonito(c.split('/').pop())} (${i + 1} de ${sfzs.length})`);
      let regioes; try { regioes = leSfz(textos.get(c), c, achaTexto); } catch { continue; }
      regioes = regioes.filter(r => acha(r.arq));
      if (!regioes.length) continue;
      const nomeArq = c.split('/').pop(), pasta = c.split('/').slice(-2, -1)[0] || '';
      const nome = bonito(nomeArq).length > 2 ? bonito(nomeArq) : bonito(pasta);
      const familia = familiaDe(nome + ' ' + pasta), art = artDe(nome);
      // segura o som? (nome diz, ou as gravações são longas e não é percussão)
      const amostra = acha(regioes[0].arq), longa = amostra.size / (/\.wav$/i.test(amostra.name) ? 176400 : 40000) > 2.2;
      const sustenta = familia !== 'percussao' && art !== 'pizz' && art !== 'curto' && (/sus|long|legato|sustain|pad|aah|ooh|bow/i.test(nome) || regioes.some(r => r.laco) || longa) && familia !== 'dedilhadas';
      const lo = Math.max(0, Math.min(...regioes.map(r => r.lo))), hi = Math.min(127, Math.max(...regioes.map(r => r.hi)));
      const camadas = new Set(regioes.map(r => (r.lovel + r.hivel) / 2 >= 64)).size > 1;
      const rels = regioes.map(r => r.rel).filter(v => v != null);
      const rel = Math.max(0.15, Math.min(3, rels.length ? rels.reduce((a, b) => a + b, 0) / rels.length : SOLTA[familia]));
      const id = 'sfz_' + slug(nome) + '_' + (Date.now() % 100000).toString(36) + i;
      const b = { id, nome, familia, art, sustenta, camadas, lo, hi, rel, origem: c, regioes: regioes.map(({ arq, raiz, lovel, hivel, g, rr }) => ({ arq, raiz, lovel, hivel, g, rr })) };
      // guarda os arquivos de som
      const arqs = [...new Set(b.regioes.map(r => r.arq))];
      let n = 0;
      for (let j = 0; j < arqs.length; j += 40) {
        const lote = arqs.slice(j, j + 40);
        await tx('arq', 'readwrite', t => { for (const a of lote) t.objectStore('arq').put(acha(a), id + '|' + a); });
        n += lote.length; progresso(`Guardando ${nome}: ${n} de ${arqs.length} sons`);
      }
      await tx('inst', 'readwrite', t => t.objectStore('inst').put(b));
      registra(b); criados.push(b); LISTA.push(b);
    }
    LISTA.sort((a, b) => a.nome.localeCompare(b.nome));
    if (!criados.length) throw new Error('Os .sfz dessa pasta apontam pra sons que não estão nela.');
    return criados;
  }
  async function remove(id) {
    const b = LISTA.find(x => x.id === id); if (!b) return;
    await tx('arq', 'readwrite', t => { for (const a of new Set(b.regioes.map(r => r.arq))) t.objectStore('arq').delete(id + '|' + a); });
    await tx('inst', 'readwrite', t => t.objectStore('inst').delete(id));
    LISTA = LISTA.filter(x => x !== b); OV.removeBanco(id);
  }
  async function muda(id, campos) {
    const b = LISTA.find(x => x.id === id); if (!b) return;
    Object.assign(b, campos);
    await tx('inst', 'readwrite', t => t.objectStore('inst').put(b));
    registra(b);
  }
  return { inicia, importa, remove, muda, get lista() { return LISTA; }, leSfz, _numNota: numNota };
})();
