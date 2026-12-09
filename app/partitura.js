'use strict';
/*
 * Orquestra Viva: a partitura.
 *
 * Modelo: uma partitura tem várias pautas (uma por instrumento). Cada nota é
 * { t: início em semicolcheias desde o começo, d: duração em semicolcheias, n: nota MIDI }.
 * Pausas não são guardadas: o desenho preenche os buracos sozinho.
 * Desenho em SVG com a fonte Bravura (padrão SMuFL, a mesma família de símbolos do MuseScore).
 */
const PARTITURA = (() => {
  const SP = 10; // espaço entre linhas da pauta
  const G = { // glifos SMuFL
    sol: '', fa: '', inteira: '', minima: '', preta: '',
    bandeira8c: '', bandeira8b: '', bandeira16c: '', bandeira16b: '',
    pInteira: '', pMinima: '', pSeminima: '', pColcheia: '', pSemicolcheia: '',
    sust: '', bemol: '', bequadro: '', ponto: '', num: d => String(d).split('').map(c => String.fromCharCode(0xE080 + +c)).join('')
  };
  const FIGURAS = [[16, 'Semibreve'], [8, 'Mínima'], [4, 'Semínima'], [2, 'Colcheia'], [1, 'Semicolcheia']];
  const NOMES_FIG = { 16: 'whole', 8: 'half', 4: 'quarter', 2: 'eighth', 1: '16th' };
  const LETRA = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6], NATURAL = [0, 2, 4, 5, 7, 9, 11], LETRAS = 'CDEFGAB';
  const PRETA = new Set([1, 3, 6, 8, 10]);
  const diat = n => (Math.floor(n / 12) - 1) * 7 + LETRA[n % 12]; // número diatônico (C4 = 28)
  const BASE_CLAVE = { sol: 30, fa: 18 }; // linha de baixo: Mi4 na clave de sol, Sol2 na de fá
  const claveDe = inst => { const r = OV.INST[inst]; return r && (r[0] + r[1]) / 2 < 58 ? 'fa' : 'sol'; };
  // quebra uma duração qualquer em figuras (com ponto) que caibam
  function figuras(d) {
    const out = [];
    for (const v of [24, 16, 12, 8, 6, 4, 3, 2, 1]) while (d >= v) { out.push(v); d -= v; }
    return out;
  }
  const baseFig = d => [16, 8, 4, 2, 1].find(v => v === d || v * 1.5 === d) || 1;
  const pontuada = d => ![16, 8, 4, 2, 1].includes(d);

  /* ---------- estado ---------- */
  let ctx = null; // { motor, A, toast, salvar }
  const E = {
    p: null, // partitura aberta
    pauta: 0, cursor: 0, sel: null, // { pauta, idx }
    dur: 4, ponto: false, acid: 0, escrever: true, ultimaEntrada: 0, ultimoT: 0,
    tocando: null, larg: 900
  };
  const nova = (titulo = 'Partitura sem nome') => ({ id: 'p' + Date.now().toString(36), titulo, bpm: 100, comp: 4, compassos: 8, pautas: [{ inst: 'acoustic_grand_piano', clave: 'sol', notas: [] }] });
  const tamCompasso = () => E.p.comp * 4;
  const fimPeca = () => Math.max(E.p.compassos * tamCompasso(), ...E.p.pautas.map(pt => pt.notas.reduce((m, x) => Math.max(m, x.t + x.d), 0)));
  function garanteCompassos() { const tc = tamCompasso(), precisa = Math.ceil(fimPeca() / tc) + (E.cursor >= fimPeca() - tc ? 1 : 0); E.p.compassos = Math.max(E.p.compassos, precisa, 4); }

  /* ---------- editar ---------- */
  const durAtual = () => E.ponto ? E.dur * 1.5 : E.dur;
  function cabe(t, d) { const tc = tamCompasso(), fim = (Math.floor(t / tc) + 1) * tc; return Math.min(d, fim - t); } // não atravessa a barra
  function insere(pi, t, n, d) {
    const pt = E.p.pautas[pi]; d = cabe(t, d);
    const igual = pt.notas.findIndex(x => x.t === t && x.n === n);
    if (igual >= 0) { pt.notas.splice(igual, 1); E.sel = null; mudou(); return null; }
    // nota nova "corta" as que estavam tocando por cima no mesmo lugar (menos as do mesmo acorde)
    pt.notas = pt.notas.filter(x => !(x.t > t && x.t < t + d));
    for (const x of pt.notas) if (x.t < t && x.t + x.d > t) x.d = t - x.t;
    for (const x of pt.notas) if (x.t === t) x.d = d; // acorde: todo mundo com a mesma duração
    const nota = { t, d, n };
    pt.notas.push(nota); pt.notas.sort((a, b) => a.t - b.t || a.n - b.n);
    E.sel = { pauta: pi, nota };
    garanteCompassos(); mudou();
    soa(pt.inst, n, d);
    return nota;
  }
  function soa(inst, n, d) { if (!ctx || E.tocando) return; const { motor, A } = ctx; OV.carregaInst(A, inst); motor.notaOn('ptr', inst, n, 90, 0.9); setTimeout(() => motor.notaOff('ptr'), Math.min(900, d * 60000 / E.p.bpm / 4)); }
  // entrada pelo teclado (MIDI, do PC ou da tela): escreve no cursor e anda
  function entrada(n) {
    if (!E.p || !E.escrever) return false;
    const agora = performance.now(), acorde = agora - E.ultimaEntrada < 70;
    E.ultimaEntrada = agora;
    const t = acorde ? E.ultimoT : E.cursor;
    const nota = insere(E.pauta, t, n, durAtual());
    if (!acorde && nota) { E.ultimoT = t; E.cursor = t + nota.d; garanteCompassos(); }
    desenha(); return true;
  }
  function apagaSel() {
    if (!E.sel) return;
    const pt = E.p.pautas[E.sel.pauta]; pt.notas = pt.notas.filter(x => x !== E.sel.nota); E.sel = null; mudou(); desenha();
  }
  function moveSel(semitons) {
    if (!E.sel) return;
    const x = E.sel.nota; x.n = Math.max(12, Math.min(115, x.n + semitons)); soa(E.p.pautas[E.sel.pauta].inst, x.n, x.d); mudou(); desenha();
  }
  function trocaDurSel() { if (!E.sel) return; const x = E.sel.nota; x.d = cabe(x.t, durAtual()); mudou(); desenha(); }
  function pausa() { E.cursor += durAtual(); E.ultimaEntrada = 0; garanteCompassos(); desenha(); }
  function volta() {
    // apaga a última nota antes do cursor (como o backspace no MuseScore)
    const pt = E.p.pautas[E.pauta], antes = pt.notas.filter(x => x.t < E.cursor);
    if (!antes.length) { E.cursor = Math.max(0, E.cursor - durAtual()); desenha(); return; }
    const ult = Math.max(...antes.map(x => x.t));
    pt.notas = pt.notas.filter(x => x.t !== ult); E.cursor = ult; E.sel = null; mudou(); desenha();
  }
  let salvarT = 0;
  function mudou() { clearTimeout(salvarT); salvarT = setTimeout(() => ctx && ctx.salvar && ctx.salvar(E.p), 400); }

  /* ---------- desenhar ---------- */
  const svgNS = 'http://www.w3.org/2000/svg';
  let svg = null, alvos = []; // alvos de clique: {x1,x2,y0,pauta,cIni}
  const ALTURA_PAUTA = 4 * SP, ENTRE_PAUTAS = 9 * SP, ENTRE_SISTEMAS = 7 * SP, MARGEM_E = 70, TOPO = 6 * SP;
  function el(nome, at, pai) { const e = document.createElementNS(svgNS, nome); for (const k in at) e.setAttribute(k, at[k]); if (pai) pai.appendChild(e); return e; }
  function txt(pai, x, y, s, cls, extra = {}) { const e = el('text', { x, y, class: cls || 'smufl', ...extra }, pai); e.textContent = s; return e; }
  function desenha() {
    if (!svg || !E.p) return;
    const box = svg.parentElement, W = Math.max(600, box.clientWidth - 8);
    const tc = tamCompasso(), nc = E.p.compassos, np = E.p.pautas.length;
    const porLinha = Math.max(1, Math.floor((W - MARGEM_E - 20) / Math.max(150, 30 * E.p.comp + 60)));
    const largC = (W - MARGEM_E - 20) / porLinha, alturaSist = np * ALTURA_PAUTA + (np - 1) * ENTRE_PAUTAS;
    const sistemas = Math.ceil(nc / porLinha), H = TOPO + sistemas * (alturaSist + ENTRE_SISTEMAS) + 40;
    svg.innerHTML = ''; svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    alvos = [];
    const posX = t => { const c = Math.floor(t / tc), col = c % porLinha, x0 = MARGEM_E + col * largC; return x0 + 18 + (t - c * tc) / tc * (largC - 30); };
    const sistemaDe = t => Math.floor(Math.floor(t / tc) / porLinha);
    const yPauta = (s, pi) => TOPO + s * (alturaSist + ENTRE_SISTEMAS) + pi * (ALTURA_PAUTA + ENTRE_PAUTAS);
    for (let s = 0; s < sistemas; s++) {
      const c0 = s * porLinha, c1 = Math.min(nc, c0 + porLinha), xFim = MARGEM_E + (c1 - c0) * largC;
      E.p.pautas.forEach((pt, pi) => {
        const y0 = yPauta(s, pi), g = el('g', { class: 'pauta' + (pi === E.pauta ? ' ativa' : '') }, svg);
        for (let l = 0; l < 5; l++) el('line', { x1: 10, x2: xFim, y1: y0 + l * SP, y2: y0 + l * SP, class: 'linha' }, g);
        txt(g, 14, y0 + (pt.clave === 'sol' ? 3 : 1) * SP, G[pt.clave]);
        if (s === 0) { txt(g, 44, y0 + SP, G.num(E.p.comp)); txt(g, 44, y0 + 3 * SP, G.num(4)); }
        if (s === 0 || pi === 0) txt(g, 10, y0 - 1.4 * SP, s === 0 ? OV.nomeInst(pt.inst) : '', 'rotulo');
        for (let c = c0; c <= c1; c++) { const x = MARGEM_E + (c - c0) * largC; el('line', { x1: x, x2: x, y1: y0, y2: y0 + ALTURA_PAUTA, class: c === nc ? 'barra fim' : 'barra' }, g); }
        if (pi === 0) for (let c = c0; c < c1; c++) txt(svg, MARGEM_E + (c - c0) * largC + 3, y0 - 0.6 * SP, String(c + 1), 'num-comp');
        for (let c = c0; c < c1; c++) alvos.push({ x1: MARGEM_E + (c - c0) * largC, x2: MARGEM_E + (c - c0 + 1) * largC, y0, pauta: pi, cIni: c * tc });
      });
    }
    // notas e pausas
    E.p.pautas.forEach((pt, pi) => {
      const base = BASE_CLAVE[pt.clave], meio = base + 4;
      const grupos = new Map(); for (const x of pt.notas) { if (!grupos.has(x.t)) grupos.set(x.t, []); grupos.get(x.t).push(x); }
      for (const [t, ns] of grupos) {
        const s = sistemaDe(t), y0 = yPauta(s, pi), yBaixo = y0 + ALTURA_PAUTA, x = posX(t), xBase = x, d = ns[0].d;
        const fig = baseFig(d), ds = ns.map(nn => diat(nn.n)), media = ds.reduce((a, b) => a + b, 0) / ds.length, haste = fig < 16 ? (media >= meio ? 'baixo' : 'cima') : null;
        const ys = ds.map(dd => yBaixo - (dd - base) * SP / 2);
        const g = el('g', { class: 'nota' }, svg);
        // notas vizinhas (segunda) no mesmo acorde: uma cabeça vai pro outro lado da haste
        const ordem = ds.map((dd, i) => [dd, i]).sort((a, b) => a[0] - b[0]), desloca = new Set();
        for (let k = 1; k < ordem.length; k++) if (ordem[k][0] - ordem[k - 1][0] === 1 && !desloca.has(ordem[k - 1][1])) desloca.add(haste === 'baixo' ? ordem[k - 1][1] : ordem[k][1]);
        ns.forEach((nn, i) => {
          const dd = ds[i], y = ys[i], selec = E.sel && E.sel.nota === nn, x = xBase + (desloca.has(i) ? (haste === 'baixo' ? -11.8 : 11.8) : 0);
          // linhas suplementares
          for (let l = base - 2; l >= dd; l -= 2) { const yl = yBaixo - (l - base) * SP / 2; el('line', { x1: x - 6, x2: x + 18, y1: yl, y2: yl, class: 'linha' }, g); }
          for (let l = base + 10; l <= dd; l += 2) { const yl = yBaixo - (l - base) * SP / 2; el('line', { x1: x - 6, x2: x + 18, y1: yl, y2: yl, class: 'linha' }, g); }
          if (PRETA.has(nn.n % 12)) txt(g, xBase - 15 - (desloca.size && haste === 'baixo' ? 12 : 0), y, G.sust);
          txt(g, x, y, fig === 16 ? G.inteira : fig === 8 ? G.minima : G.preta, 'smufl cabeca' + (selec ? ' sel' : ''), { 'data-pauta': pi, 'data-t': nn.t, 'data-n': nn.n });
          if (pontuada(d)) txt(g, x + 16, y - ((dd - base) % 2 === 0 ? SP / 2 : 0), G.ponto);
        });
        if (haste) {
          const yTopo = Math.min(...ys), yFundo = Math.max(...ys), xs = haste === 'cima' ? x + 11.8 : x + 0.6;
          const y1 = haste === 'cima' ? yFundo : yTopo, y2 = haste === 'cima' ? yTopo - 3.5 * SP : yFundo + 3.5 * SP;
          el('line', { x1: xs, x2: xs, y1, y2, class: 'haste' }, g);
          if (fig <= 2) txt(g, xs - 0.6, y2, fig === 2 ? (haste === 'cima' ? G.bandeira8c : G.bandeira8b) : (haste === 'cima' ? G.bandeira16c : G.bandeira16b));
        }
      }
      // pausas: em cada compasso, os buracos entre as notas
      for (let c = 0; c < E.p.compassos; c++) {
        const ini = c * tc, fim = ini + tc, s = Math.floor(c / porLinha), y0 = yPauta(s, pi);
        const ocup = pt.notas.filter(x => x.t < fim && x.t + x.d > ini).sort((a, b) => a.t - b.t);
        let p = ini; const buracos = [];
        for (const x of ocup) { if (x.t > p) buracos.push([p, x.t]); p = Math.max(p, x.t + x.d); }
        if (p < fim) buracos.push([p, fim]);
        for (const [a, b] of buracos) {
          if (a === ini && b === fim) { txt(svg, posX(ini) + (largC - 30) / 2 - 6, y0 + SP, G.pInteira, 'smufl pausa'); continue; }
          let q = a;
          for (const v of figuras(b - a)) {
            const f = baseFig(v), gl = { 16: G.pInteira, 8: G.pMinima, 4: G.pSeminima, 2: G.pColcheia, 1: G.pSemicolcheia }[f];
            txt(svg, posX(q), y0 + (f === 16 ? SP : 2 * SP), gl, 'smufl pausa');
            if (pontuada(v)) txt(svg, posX(q) + 14, y0 + 1.5 * SP, G.ponto, 'smufl pausa');
            q += v;
          }
        }
      }
    });
    // cursor de escrita
    if (E.escrever) {
      const s = sistemaDe(E.cursor), y0 = yPauta(s, E.pauta), x = posX(Math.min(E.cursor, nc * tc - 1));
      el('rect', { x: x - 4, y: y0 - 2 * SP, width: 20, height: ALTURA_PAUTA + 4 * SP, rx: 4, class: 'cursor' }, svg);
    }
    // cursor de tocar
    E.desenhoInfo = { posX, yPauta, sistemaDe, alturaSist };
    renderBarra();
  }
  // posição do clique -> pauta, tempo e nota
  function alvoDe(ev) {
    const r = svg.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
    const a = alvos.find(q => x >= q.x1 && x < q.x2 && y >= q.y0 - 5 * SP && y <= q.y0 + ALTURA_PAUTA + 5 * SP);
    if (!a) return null;
    const tc = tamCompasso(), frac = Math.max(0, Math.min(0.999, (x - a.x1 - 18 + 8) / (a.x2 - a.x1 - 30)));
    const grade = Math.min(E.dur, 2); // encaixa em colcheias (ou semicolcheias se for a figura)
    let t = a.cIni + Math.floor(frac * tc / grade) * grade;
    const pt = E.p.pautas[a.pauta], base = BASE_CLAVE[pt.clave], yBaixo = a.y0 + ALTURA_PAUTA;
    const dd = Math.round((yBaixo - y) / (SP / 2)) + base, oit = Math.floor(dd / 7), letra = ((dd % 7) + 7) % 7;
    const n = (oit + 1) * 12 + NATURAL[letra] + E.acid;
    return { pauta: a.pauta, t, n };
  }

  /* ---------- tocar ---------- */
  function tocar() {
    if (!ctx || !E.p) return;
    if (E.tocando) return parar();
    if (ctx.antesDeTocar) ctx.antesDeTocar();
    const { motor, A } = ctx, spt = 60 / E.p.bpm / 4, ini = E.escrever && E.cursor < fimPeca() ? Math.floor(E.cursor / tamCompasso()) * tamCompasso() : 0;
    Promise.all(E.p.pautas.map(pt => OV.carregaInst(A, pt.inst))).then(() => {
      const bus = motor.busMidi(), t0 = A.currentTime + 0.15;
      for (const pt of E.p.pautas) for (const x of pt.notas) if (x.t >= ini) motor.agendarNota(pt.inst, x.n, t0 + (x.t - ini) * spt, x.d * spt * 0.97, 92, bus.entrada, -4);
      E.tocando = { t0, ini, spt, bus, fim: (fimPeca() - ini) * spt };
      document.dispatchEvent(new CustomEvent('ptr-tocando'));
      anima();
    });
  }
  function parar() {
    if (!E.tocando) return;
    const g = E.tocando.bus.saida.gain, t = ctx.A.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(0.0001, t, 0.05);
    E.tocando = null; const c = svg && svg.querySelector('.tocando'); if (c) c.remove();
    document.dispatchEvent(new CustomEvent('ptr-tocando'));
  }
  function anima() {
    if (!E.tocando || !svg) return;
    const tk = E.tocando, el2 = ctx.A.currentTime - tk.t0;
    if (el2 > tk.fim + 0.3) { parar(); return; }
    const t = tk.ini + Math.max(0, el2) / tk.spt, info = E.desenhoInfo;
    let c = svg.querySelector('.tocando'); if (!c) c = el('rect', { class: 'tocando', width: 3, rx: 1.5 }, svg);
    const s = info.sistemaDe(t), y0 = info.yPauta(s, 0);
    c.setAttribute('x', info.posX(t)); c.setAttribute('y', y0 - 2 * SP); c.setAttribute('height', info.alturaSist + 4 * SP);
    requestAnimationFrame(anima);
  }

  /* ---------- importar e exportar ---------- */
  // notas em segundos ({inst, n, t, dur}) -> partitura (quantizada em semicolcheias)
  function deNotas(notas, { bpm = 100, titulo = 'Partitura', comp = 4 } = {}) {
    const p = nova(titulo); p.bpm = Math.round(bpm); p.comp = comp; p.pautas = [];
    const spt = 60 / bpm / 4, tc = comp * 4, porInst = new Map();
    for (const x of notas) { if (!OV.INST[x.inst]) continue; if (!porInst.has(x.inst)) porInst.set(x.inst, []); porInst.get(x.inst).push(x); }
    for (const [inst, xs] of porInst) {
      const pt = { inst, clave: claveDe(inst), notas: [] }, vistos = new Set();
      for (const x of xs) {
        const t = Math.max(0, Math.round(x.t / spt)), k = t + ':' + x.n; if (vistos.has(k)) continue; vistos.add(k);
        let d = Math.max(1, Math.round(x.dur / spt)); d = [16, 12, 8, 6, 4, 3, 2, 1].find(v => v <= d) || 1;
        d = Math.min(d, (Math.floor(t / tc) + 1) * tc - t);
        pt.notas.push({ t, d, n: x.n });
      }
      // acordes com durações diferentes: iguala pela menor (a partitura desenha um acorde por haste)
      const porT = new Map(); for (const x of pt.notas) { const m = porT.get(x.t); porT.set(x.t, m == null ? x.d : Math.min(m, x.d)); }
      for (const x of pt.notas) x.d = porT.get(x.t);
      pt.notas.sort((a, b) => a.t - b.t || a.n - b.n);
      // clave pelas notas que o instrumento toca de verdade
      if (pt.notas.length) pt.clave = pt.notas.reduce((s, x) => s + x.n, 0) / pt.notas.length < 58 ? 'fa' : 'sol';
      p.pautas.push(pt);
    }
    if (!p.pautas.length) p.pautas.push({ inst: 'acoustic_grand_piano', clave: 'sol', notas: [] });
    p.compassos = Math.max(4, Math.ceil(Math.max(...p.pautas.map(pt => pt.notas.reduce((m, x) => Math.max(m, x.t + x.d), 0))) / tc));
    return p;
  }
  function paraNotas(p) {
    const spt = 60 / p.bpm / 4, out = [];
    for (const pt of p.pautas) for (const x of pt.notas) out.push({ inst: pt.inst, n: x.n, t: x.t * spt, dur: x.d * spt, vel: 90 });
    return out;
  }
  // MusicXML (o MuseScore, o Finale e o Sibelius abrem)
  function musicXML(p) {
    const tc = p.comp * 4, e = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const STEP = ['C', 'C', 'D', 'D', 'E', 'F', 'F', 'G', 'G', 'A', 'A', 'B'];
    let partes = '', lista = '';
    p.pautas.forEach((pt, pi) => {
      lista += `<score-part id="P${pi + 1}"><part-name>${e(OV.nomeInst(pt.inst))}</part-name><score-instrument id="P${pi + 1}-I1"><instrument-name>${e(OV.nomeInst(pt.inst))}</instrument-name></score-instrument><midi-instrument id="P${pi + 1}-I1"><midi-channel>${pi >= 9 ? pi + 2 : pi + 1}</midi-channel><midi-program>${(OV.INST[pt.inst] || [])[8] + 1 || 1}</midi-program></midi-instrument></score-part>`;
      let medidas = '';
      for (let c = 0; c < p.compassos; c++) {
        const ini = c * tc, fim = ini + tc; let m = `<measure number="${c + 1}">`;
        if (c === 0) m += `<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>${p.comp}</beats><beat-type>4</beat-type></time><clef><sign>${pt.clave === 'sol' ? 'G' : 'F'}</sign><line>${pt.clave === 'sol' ? 2 : 4}</line></clef></attributes>${pi === 0 ? `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${p.bpm}</per-minute></metronome></direction-type><sound tempo="${p.bpm}"/></direction>` : ''}`;
        const grupos = new Map(); for (const x of pt.notas) if (x.t >= ini && x.t < fim) { if (!grupos.has(x.t)) grupos.set(x.t, []); grupos.get(x.t).push(x); }
        const ts = [...grupos.keys()].sort((a, b) => a - b); let q = ini;
        const pausa = (a, b) => { for (const v of figuras(b - a)) m += `<note><rest/><duration>${v}</duration><type>${NOMES_FIG[baseFig(v)]}</type>${pontuada(v) ? '<dot/>' : ''}</note>`; };
        for (const t of ts) {
          if (t < q) continue;
          if (t > q) pausa(q, t);
          const ns = grupos.get(t).sort((a, b) => a.n - b.n), d = Math.min(ns[0].d, fim - t), v = figuras(d)[0];
          ns.forEach((x, i) => { const pc = x.n % 12; m += `<note>${i ? '<chord/>' : ''}<pitch><step>${STEP[pc]}</step>${PRETA.has(pc) ? '<alter>1</alter>' : ''}<octave>${Math.floor(x.n / 12) - 1}</octave></pitch><duration>${v}</duration><type>${NOMES_FIG[baseFig(v)]}</type>${pontuada(v) ? '<dot/>' : ''}${PRETA.has(pc) ? '<accidental>sharp</accidental>' : ''}</note>`; });
          q = t + v;
        }
        if (q < fim) pausa(q, fim);
        medidas += m + '</measure>';
      }
      partes += `<part id="P${pi + 1}">${medidas}</part>`;
    });
    return `<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n<score-partwise version="4.0"><work><work-title>${e(p.titulo)}</work-title></work><identification><encoding><software>Orquestra Viva</software></encoding></identification><part-list>${lista}</part-list>${partes}</score-partwise>\n`;
  }

  /* ---------- barra de ferramentas ---------- */
  function renderBarra() {
    const b = document.getElementById('pt-barra'); if (!b || !E.p) return;
    b.querySelectorAll('[data-fig]').forEach(x => x.setAttribute('aria-pressed', String(+x.dataset.fig === E.dur)));
    const set = (id, v) => { const x = document.getElementById(id); if (x) x.setAttribute('aria-pressed', String(v)); };
    set('pt-ponto', E.ponto); set('pt-sust', E.acid === 1); set('pt-bemol', E.acid === -1); set('pt-escrever', E.escrever);
    const tb = document.getElementById('pt-tocar'); if (tb) tb.textContent = E.tocando ? '■ Parar' : '▶ Tocar';
  }

  /* ---------- ligar na tela ---------- */
  function montar(raiz, opcoes) {
    ctx = opcoes;
    raiz.innerHTML = `
      <div class="pt-topo">
        <input class="pt-titulo" id="pt-titulo" maxlength="80" aria-label="Título">
        <label class="campo-mini"><span>Andamento</span><input type="number" id="pt-bpm" min="30" max="240" step="1"></label>
        <label class="campo-mini"><span>Compasso</span><select id="pt-comp"><option value="2">2/4</option><option value="3">3/4</option><option value="4">4/4</option><option value="5">5/4</option><option value="6">6/4</option></select></label>
        <div class="pt-acoes"><button class="btn pri" id="pt-tocar">▶ Tocar</button><button class="btn" id="pt-est" title="Abrir no estúdio (piano roll)">🎛 Estúdio</button><button class="btn" id="pt-tema" title="Usar a pauta escolhida como tema e a orquestra desenvolve">🎵 Virar música</button><button class="btn" id="pt-xml">MusicXML</button><button class="btn" id="pt-mid">MIDI</button></div>
      </div>
      <div class="pt-barra" id="pt-barra">
        <div class="grupo">${FIGURAS.map(([v, nm], i) => `<button data-fig="${v}" title="${nm} (${i + 1})"><span class="smufl fig">${v === 16 ? G.inteira : v === 8 ? G.minima : G.preta}${v <= 2 ? `<span class="band">${v === 2 ? G.bandeira8c : G.bandeira16c}</span>` : ''}</span></button>`).join('')}</div>
        <div class="grupo"><button id="pt-ponto" title="Ponto de aumento (.)"><span class="smufl">${G.ponto}</span></button><button id="pt-sust" title="Sustenido (+)"><span class="smufl">${G.sust}</span></button><button id="pt-bemol" title="Bemol (-)"><span class="smufl">${G.bemol}</span></button><button id="pt-pausa" title="Pausa (0)"><span class="smufl">${G.pSeminima}</span></button></div>
        <div class="grupo"><button id="pt-escrever" class="txt" title="Escrever pelo teclado (E)">✎ Escrever</button><button id="pt-volta" class="txt" title="Apagar a última (Backspace)">⌫</button></div>
        <div class="grupo"><label class="campo-mini"><span>Pauta</span><select id="pt-pauta"></select></label><select id="pt-inst" aria-label="Instrumento da pauta"></select><button id="pt-add" class="txt" title="Nova pauta">+ Pauta</button><button id="pt-del" class="txt" title="Tirar esta pauta">− Pauta</button></div>
      </div>
      <p class="dica pt-dica">Clique na pauta pra pôr ou tirar uma nota. Com <b>Escrever</b> ligado, toque no teclado MIDI, no teclado do PC ou no piano lá embaixo e as notas entram no cursor. <b>1-5</b> figuras, <b>.</b> ponto, <b>0</b> pausa, <b>↑↓</b> sobe/desce a nota escolhida (<b>Ctrl</b>: oitava), <b>Delete</b> apaga, <b>←→</b> move o cursor, <b>espaço</b> toca.</p>
      <div class="pt-folha"><svg id="pt-svg" xmlns="${svgNS}"></svg></div>`;
    svg = raiz.querySelector('#pt-svg');
    const instOpts = Object.entries(OV.FAMILIAS).map(([f, nf]) => `<optgroup label="${nf}">${Object.entries(OV.INST).filter(([, v]) => v[3] === f).map(([k, v]) => `<option value="${k}">${v[2]}</option>`).join('')}</optgroup>`).join('');
    raiz.querySelector('#pt-inst').innerHTML = instOpts;
    raiz.addEventListener('click', ev => {
      const b = ev.target.closest('button');
      if (b) {
        if (b.dataset.fig) { E.dur = +b.dataset.fig; trocaDurSel(); renderBarra(); return; }
        switch (b.id) {
          case 'pt-ponto': E.ponto = !E.ponto; trocaDurSel(); renderBarra(); return;
          case 'pt-sust': E.acid = E.acid === 1 ? 0 : 1; renderBarra(); return;
          case 'pt-bemol': E.acid = E.acid === -1 ? 0 : -1; renderBarra(); return;
          case 'pt-pausa': pausa(); return;
          case 'pt-escrever': E.escrever = !E.escrever; desenha(); return;
          case 'pt-volta': volta(); return;
          case 'pt-tocar': tocar(); renderBarra(); return;
          case 'pt-add': { const inst = 'string_ensemble_1'; E.p.pautas.push({ inst, clave: claveDe(inst), notas: [] }); E.pauta = E.p.pautas.length - 1; mudou(); syncCampos(); desenha(); return; }
          case 'pt-del': if (E.p.pautas.length > 1) { E.p.pautas.splice(E.pauta, 1); E.pauta = Math.max(0, E.pauta - 1); E.sel = null; mudou(); syncCampos(); desenha(); } return;
          case 'pt-est': { const ns = paraNotas(E.p); if (!ns.length) { ctx.toast('A partitura está vazia.', true); return; } ctx.paraEstudio(ns, E.p.bpm, E.p.titulo, E.p.comp); return; }
          case 'pt-tema': {
            const pt = E.p.pautas[E.pauta];
            if (pt.notas.length < 2) { ctx.toast('Escreva pelo menos duas notas nesta pauta.', true); return; }
            // acordes: fica a nota mais aguda de cada tempo (a melodia)
            const porT = new Map(); for (const x of pt.notas) if (!porT.has(x.t) || porT.get(x.t).n < x.n) porT.set(x.t, x);
            ctx.virarMusica([...porT.values()].map(x => ({ b: x.t / 4, d: x.d / 4, n: x.n })), E.p.bpm, E.p.titulo === 'Partitura sem nome' ? null : E.p.titulo);
            return;
          }
          case 'pt-xml': ctx.baixar(new Blob([musicXML(E.p)], { type: 'application/vnd.recordare.musicxml+xml' }), E.p.titulo + '.musicxml'); return;
          case 'pt-mid': ctx.baixar(new Blob([MIDI.escrever(paraNotas(E.p), { bpm: E.p.bpm, nome: E.p.titulo })], { type: 'audio/midi' }), E.p.titulo + '.mid'); return;
        }
      }
    });
    svg.addEventListener('pointerdown', ev => {
      const cab = ev.target.closest('.cabeca');
      if (cab) { const pt = E.p.pautas[+cab.dataset.pauta], nota = pt.notas.find(x => x.t === +cab.dataset.t && x.n === +cab.dataset.n); E.sel = { pauta: +cab.dataset.pauta, nota }; E.pauta = E.sel.pauta; E.cursor = nota.t + nota.d; syncCampos(); soa(pt.inst, nota.n, nota.d); desenha(); return; }
      const a = alvoDe(ev); if (!a) return;
      E.pauta = a.pauta; syncCampos();
      const nota = insere(a.pauta, a.t, a.n, durAtual());
      E.cursor = nota ? a.t + nota.d : a.t; E.ultimaEntrada = 0;
      desenha();
    });
    raiz.querySelector('#pt-titulo').addEventListener('input', e => { E.p.titulo = e.target.value || 'Partitura sem nome'; mudou(); });
    raiz.querySelector('#pt-bpm').addEventListener('change', e => { E.p.bpm = Math.max(30, Math.min(240, +e.target.value || 100)); e.target.value = E.p.bpm; mudou(); });
    raiz.querySelector('#pt-comp').addEventListener('change', e => { E.p.comp = +e.target.value; mudou(); desenha(); });
    raiz.querySelector('#pt-pauta').addEventListener('change', e => { E.pauta = +e.target.value; E.sel = null; syncCampos(); desenha(); });
    raiz.querySelector('#pt-inst').addEventListener('change', e => { const pt = E.p.pautas[E.pauta]; pt.inst = e.target.value; pt.clave = claveDe(pt.inst); OV.carregaInst(ctx.A, pt.inst); mudou(); syncCampos(); desenha(); });
    new ResizeObserver(() => desenha()).observe(raiz.querySelector('.pt-folha'));
  }
  function syncCampos() {
    const r = document; if (!E.p || !r.getElementById('pt-titulo')) return;
    if (r.activeElement !== r.getElementById('pt-titulo')) r.getElementById('pt-titulo').value = E.p.titulo;
    r.getElementById('pt-bpm').value = E.p.bpm; r.getElementById('pt-comp').value = E.p.comp;
    r.getElementById('pt-pauta').innerHTML = E.p.pautas.map((pt, i) => `<option value="${i}">${i + 1}. ${OV.nomeInst(pt.inst)}</option>`).join('');
    r.getElementById('pt-pauta').value = E.pauta; r.getElementById('pt-inst').value = E.p.pautas[E.pauta].inst;
  }
  // teclas da partitura (só quando ela está aberta); devolve true se usou
  function tecla(ev) {
    if (!E.p) return false;
    const k = ev.key;
    if (/^[1-5]$/.test(k)) { E.dur = [16, 8, 4, 2, 1][+k - 1]; trocaDurSel(); renderBarra(); return true; }
    if (k === '.') { E.ponto = !E.ponto; trocaDurSel(); renderBarra(); return true; }
    if (k === '0') { pausa(); return true; }
    if (k === '+' || k === '=') { E.acid = E.acid === 1 ? 0 : 1; renderBarra(); return true; }
    if (k === '-') { E.acid = E.acid === -1 ? 0 : -1; renderBarra(); return true; }
    if (k === 'ArrowUp' || k === 'ArrowDown') { if (!E.sel) return false; moveSel((k === 'ArrowUp' ? 1 : -1) * (ev.ctrlKey || ev.metaKey ? 12 : 1)); return true; }
    if (k === 'ArrowLeft' || k === 'ArrowRight') { E.cursor = Math.max(0, E.cursor + (k === 'ArrowRight' ? 1 : -1) * durAtual()); E.sel = null; garanteCompassos(); desenha(); return true; }
    if (k === 'Delete') { apagaSel(); return true; }
    if (k === 'Backspace') { volta(); return true; }
    if (k === ' ') { tocar(); renderBarra(); return true; }
    if (k === 'e' || k === 'E') { if (ev.code !== 'KeyE' || !ev.shiftKey) return false; E.escrever = !E.escrever; desenha(); return true; }
    return false;
  }
  function abrir(p) { parar(); E.p = p; E.pauta = 0; E.cursor = 0; E.sel = null; garanteCompassos(); syncCampos(); desenha(); }
  return { montar, abrir, nova, desenha, entrada, tecla, parar, deNotas, paraNotas, musicXML, get aberta() { return E.p; }, get escrevendo() { return !!E.p && E.escrever; } };
})();
if (typeof module !== 'undefined') module.exports = PARTITURA;
