'use strict';
/*
 * Orquestra Viva: editor de partitura.
 *
 * Modelo
 *   partitura: { id, titulo, autor, bpm, comp (tempos por compasso, em semínimas), armadura (-7..7: bemóis/sustenidos),
 *                compassos, pautas: [{ inst, clave: 'sol'|'fa', mudo, notas: [{ t, d, n, e }] }] }
 *   t e d em semicolcheias desde o começo; n = nota MIDI; e = grafia opcional (-1 bemol, 1 sustenido).
 *   Cada pauta é uma voz: notas que começam juntas formam um acorde (mesma duração) e nada se sobrepõe.
 *   Pausas não são guardadas: o desenho preenche os buracos.
 *
 * Desenho em SVG com a fonte Bravura (SMuFL). Espaçamento proporcional à duração, como num editor de verdade,
 * com sistemas justificados numa página que cresce com a música.
 */
const PARTITURA = (() => {
  const EX = typeof module !== 'undefined' ? require('./expressao.js') : EXPRESSAO;
  /* ---------- constantes de gravura ---------- */
  const SP = 9;                    // espaço entre linhas da pauta (unidades da página)
  const ALT = 4 * SP;              // altura da pauta
  const LARG = 1040;               // largura lógica da página
  const MARG_E = 64, MARG_D = 48, TOPO = 150;
  const CAB = 1.18 * SP;           // largura de uma cabeça de nota
  const G = {
    sol: '', fa: '', inteira: '', minima: '', preta: '',
    b8c: '', b8b: '', b16c: '', b16b: '',
    b32c: '\uE244', b32b: '\uE245', b64c: '\uE246', b64b: '\uE247',
    pInt: '', pMin: '', pSem: '', pCol: '', pSemi: '', pFusa: '\uE4E8', pSemifusa: '\uE4E9',
    bemol: '', bequadro: '', sust: '', ponto: '', metro: '',
    num: d => String(d).split('').map(c => String.fromCharCode(0xE080 + +c)).join('')
  };
  const FIGS = [[16, 'Semibreve', '6'], [8, 'Mínima', '5'], [4, 'Semínima', '4'], [2, 'Colcheia', '3'], [1, 'Semicolcheia', '2'], [0.5, 'Fusa', '7'], [0.25, 'Semifusa', '8']];
  const NOMES_FIG = { 16: 'whole', 8: 'half', 4: 'quarter', 2: 'eighth', 1: '16th', 0.5: '32nd', 0.25: '64th' };
  const PASSO_MIN = 0.25, DIVISOES_XML = 4 / PASSO_MIN;
  const quantiza = t => Math.round(t / PASSO_MIN) * PASSO_MIN;
  const duracoesBase = FIGS.map(([d]) => d);
  const duracoes = duracoesBase.flatMap(d => d > PASSO_MIN ? [d * 1.5, d] : [d]);
  const pausas = { 16: G.pInt, 8: G.pMin, 4: G.pSem, 2: G.pCol, 1: G.pSemi, 0.5: G.pFusa, 0.25: G.pSemifusa };
  const extrasHaste = fig => fig === 0.25 ? 1.6 * SP : fig === 0.5 ? 0.8 * SP : 0;
  const bandeiras = { 2: [G.b8c, G.b8b], 1: [G.b16c, G.b16b], 0.5: [G.b32c, G.b32b], 0.25: [G.b64c, G.b64b] };
  const NATURAL = [0, 2, 4, 5, 7, 9, 11], LETRA_DE_PC = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6], NATURAIS = new Set(NATURAL);
  const LETRAS = 'CDEFGAB', NOME_LETRA = ['Dó', 'Ré', 'Mi', 'Fá', 'Sol', 'Lá', 'Si'];
  const BASE = { sol: 30, fa: 18 };              // linha de baixo: Mi4 (sol) e Sol2 (fá), em número diatônico (Dó4 = 28)
  const ORDEM_SUST = [3, 0, 4, 1, 5, 2, 6], ORDEM_BEM = [6, 2, 5, 1, 4, 0, 3]; // letras (0 = Dó)
  const POS_SUST = [38, 35, 39, 36, 33, 37, 34], POS_BEM = [34, 37, 33, 36, 32, 35, 31]; // clave de sol (fá = -14)
  const ARMADURAS = [[-7, 'Dó♭ maior / Lá♭ menor'], [-6, 'Sol♭ maior / Mi♭ menor'], [-5, 'Ré♭ maior / Si♭ menor'], [-4, 'Lá♭ maior / Fá menor'], [-3, 'Mi♭ maior / Dó menor'], [-2, 'Si♭ maior / Sol menor'], [-1, 'Fá maior / Ré menor'], [0, 'Dó maior / Lá menor'], [1, 'Sol maior / Mi menor'], [2, 'Ré maior / Si menor'], [3, 'Lá maior / Fá♯ menor'], [4, 'Mi maior / Dó♯ menor'], [5, 'Si maior / Sol♯ menor'], [6, 'Fá♯ maior / Ré♯ menor'], [7, 'Dó♯ maior / Lá♯ menor']];

  /* ---------- teoria ---------- */
  const alteraArmadura = k => { const a = [0, 0, 0, 0, 0, 0, 0]; if (k > 0) for (let i = 0; i < k; i++) a[ORDEM_SUST[i]] = 1; if (k < 0) for (let i = 0; i < -k; i++) a[ORDEM_BEM[i]] = -1; return a; };
  // nota MIDI -> { dd: número diatônico, alt: -1/0/1 } respeitando a grafia pedida e a armadura
  function grafia(n, e, k) {
    const pc = ((n % 12) + 12) % 12, oit = Math.floor(n / 12) - 1;
    let letra, alt;
    const bemolNatural = (pc === 11 && (e === -1 || (e == null && k <= -6))) || (pc === 4 && (e === -1 || (e == null && k <= -7)));
    const sustNatural = (pc === 5 && (e === 1 || (e == null && k >= 6))) || (pc === 0 && (e === 1 || (e == null && k >= 7)));
    if (bemolNatural) { letra = LETRA_DE_PC[(pc + 1) % 12]; alt = -1; }      // Dó♭ e Fá♭
    else if (sustNatural) { letra = LETRA_DE_PC[(pc + 11) % 12]; alt = 1; }  // Mi♯ e Si♯
    else if (NATURAIS.has(pc)) {
      letra = LETRA_DE_PC[pc]; alt = 0; // natural é natural (em Sol maior, Fá natural leva bequadro)
    } else {
      const usaBemol = e === -1 || (e == null && k < 0);
      if (usaBemol) { letra = LETRA_DE_PC[(pc + 1) % 12]; alt = -1; } else { letra = LETRA_DE_PC[pc - 1]; alt = 1; }
    }
    let o = oit; if (alt === -1 && pc === 11) o++; // Dó♭ é escrito na oitava de cima
    if (alt === 1 && pc === 0) o--;               // e Si♯ na de baixo
    return { dd: o * 7 + letra, alt, letra };
  }
  const naturalDe = dd => { const o = Math.floor(dd / 7), l = ((dd % 7) + 7) % 7; return { n: (o + 1) * 12 + NATURAL[l], letra: l }; };
  const nomeNota = (n, e, k) => { const g = grafia(n, e, k); return NOME_LETRA[g.letra] + (g.alt === 1 ? '♯' : g.alt === -1 ? '♭' : '') + Math.floor(g.dd / 7); };
  const claveDe = inst => { const r = OV.INST[inst]; return r && (r[0] + r[1]) / 2 < 58 ? 'fa' : 'sol'; };
  const figuras = d => { const out = []; for (const v of duracoes) while (d >= v) { out.push(v); d -= v; } return out; };
  const baseFig = d => duracoesBase.find(v => v === d || v * 1.5 === d) || PASSO_MIN;
  const pontuada = d => !duracoesBase.includes(d);
  const valida = d => duracoes.includes(d);

  /* ---------- estado ---------- */
  let ctx = null, raizEl = null, svg = null, folhaEl = null;
  const E = {
    p: null, modo: 'sel', dur: 4, ponto: false, acid: null, // acid: null (segue a armadura), -1, 0 (bequadro), 1
    sel: new Set(), cursor: { pauta: 0, t: 0 }, zoom: 1, hist: [], fut: [], clip: null,
    fantasma: null, arrasto: null, tocando: null, ultimaEntrada: 0, ultimoT: 0, ultimoN: 64, lay: null, painel: true
  };
  const nova = (titulo = 'Partitura sem nome') => ({ id: 'p' + Date.now().toString(36), titulo, autor: '', bpm: 100, comp: 4, armadura: 0, compassos: 8, pautas: [{ inst: 'acoustic_grand_piano', clave: 'sol', mudo: false, notas: [] }] });
  const limitesCompassos = new WeakMap();
  function limites(p) {
    const n = Math.max(p.medidas?.length || 0, p.mudancas?.length || 0);
    if (!n) return [0];
    let atual = limitesCompassos.get(p);
    if (!atual || atual.medidas !== p.medidas || atual.comp !== p.comp || atual.mudancas !== p.mudancas) {
      const inicios = [0];
      for (let c = 0; c < n; c++) inicios.push(inicios.at(-1) + (p.medidas?.[c] || duracaoDaFormula(p, c)));
      atual = { medidas: p.medidas, comp: p.comp, mudancas: p.mudancas, inicios };
      limitesCompassos.set(p, atual);
    }
    return atual.inicios;
  }
  function inicioCompasso(c, p = E.p) {
    const ls = limites(p), i = Math.min(c, ls.length - 1);
    return ls[i] + (c - i) * duracaoDaFormula(p, i);
  }
  function compassoDe(t, p = E.p) {
    if (t <= 0) return 0;
    const ls = limites(p);
    let a = 0, b = ls.length;
    if (t >= ls.at(-1)) return ls.length - 1 + Math.floor((t - ls.at(-1)) / duracaoDaFormula(p, ls.length - 1));
    while (a + 1 < b) {
      const m = (a + b) >> 1;
      if (ls[m] <= t) a = m; else b = m;
    }
    return a;
  }
  function mudancaNoCompasso(p, c, campo) {
    const mudancas = p.mudancas || [];
    for (let i = Math.min(c, mudancas.length - 1); i >= 0; i--) {
      if (mudancas[i]?.[campo] != null) return mudancas[i][campo];
    }
    return undefined;
  }
  const tonalidade = (t, p = E.p) => mudancaNoCompasso(p, compassoDe(t, p), 'armadura') ?? (p.armadura || 0);
  function formulaDaPartitura(p, c = 0) {
    const atual = mudancaNoCompasso(p, c, 'formula');
    if (atual) return atual;
    if (p.formula) return p.formula;
    const d = [4, 8, 16, 32, 64].find(u => Number.isInteger(p.comp * u / 4)) || 4;
    return [p.comp * d / 4, d];
  }
  function duracaoDaFormula(p, c) {
    const [n, d] = formulaDaPartitura(p, c);
    return n * 16 / d;
  }
  function tempoDoCompasso(p = E.p, c = 0) {
    const [n, d] = formulaDaPartitura(p, c);
    return d === 8 && n >= 6 && n % 3 === 0 ? 6 : 16 / d;
  }
  const durAtual = () => E.ponto && E.dur > PASSO_MIN ? E.dur * 1.5 : E.dur;
  const fimNotas = () => Math.max(0, ...E.p.pautas.map(pt => pt.notas.reduce((m, x) => Math.max(m, x.t + x.d), 0)));
  const todasNotas = () => E.p.pautas.flatMap((pt, pi) => pt.notas.map(x => ({ x, pi })));
  const vizinha = (x, dir, k) => {
    const nat = naturalDe(grafia(x.n, x.e, k).dd + dir);
    return Math.max(0, Math.min(127, nat.n + alteraArmadura(k)[nat.letra]));
  };
  const pautaDe = nota => E.p.pautas.findIndex(pt => pt.notas.includes(nota));

  /* ---------- desfazer ---------- */
  const foto = () => JSON.stringify({ pautas: E.p.pautas, compassos: E.p.compassos, comp: E.p.comp, medidas: E.p.medidas || null, formula: E.p.formula || null, barras: E.p.barras || null, mudancas: E.p.mudancas || null, andamentos: E.p.andamentos || null, bpm: E.p.bpm, armadura: E.p.armadura, titulo: E.p.titulo, autor: E.p.autor });
  function guarda() { E.hist.push(foto()); if (E.hist.length > 300) E.hist.shift(); E.fut = []; }
  function volta(de, para) {
    if (!de.length) return false;
    para.push(foto()); Object.assign(E.p, JSON.parse(de.pop()));
    E.sel.clear(); normalizaTudo(); mudou(); sincronizaPainel(); desenha(); return true;
  }
  const desfaz = () => volta(E.hist, E.fut) || aviso('Nada pra desfazer.');
  const refaz = () => volta(E.fut, E.hist) || aviso('Nada pra refazer.');
  function editar(f, { som } = {}) { guarda(); f(); normalizaTudo(); garanteCompassos(); mudou(); sincronizaPainel(); desenha(); if (som) soa(...som); }
  let salvarT = 0;
  function mudou() { clearTimeout(salvarT); salvarT = setTimeout(() => ctx && ctx.salvar && ctx.salvar(E.p), 350); }
  const aviso = m => ctx && ctx.toast && ctx.toast(m);

  /* ---------- regras da pauta ---------- */
  // ordena, faz os acordes terem a mesma duração, corta o que passa da barra ou invade a nota seguinte
  function normaliza(pt) {
    pt.notas = pt.notas.filter(x => x.d > 0 && x.t >= 0 && x.n >= 0 && x.n <= 127);
    for (const x of pt.notas) x.t = quantiza(x.t);
    pt.notas.sort((a, b) => a.t - b.t || a.n - b.n);
    // tira notas repetidas (mesmo tempo e altura)
    pt.notas = pt.notas.filter((x, i, l) => !(i && l[i - 1].t === x.t && l[i - 1].n === x.n));
    const grupos = []; for (const x of pt.notas) { const g = grupos[grupos.length - 1]; if (g && g.t === x.t) g.ns.push(x); else grupos.push({ t: x.t, ns: [x] }); }
    for (let i = 0; i < grupos.length; i++) {
      const g = grupos[i], prox = grupos[i + 1];
      let d = Math.min(...g.ns.map(x => x.d));
      if (prox) d = Math.min(d, prox.t - g.t);
      for (const x of g.ns) x.d = Math.max(PASSO_MIN, quantiza(d));
    }
  }
  const normalizaTudo = () => E.p.pautas.forEach(normaliza);
  function garanteCompassos(extra) {
    const fim = Math.max(fimNotas(), E.cursor.t + (extra ? PASSO_MIN : 0));
    const precisa = fim > 0 ? compassoDe(fim - PASSO_MIN) + 1 : 1;
    E.p.compassos = Math.max(E.p.compassos, precisa, 1);
  }
  // escreve uma nota (ou acorde) por cima do que estiver no caminho, como no MuseScore
  function escreve(pi, t, n, d, e) {
    const pt = E.p.pautas[pi];
    const mesmo = pt.notas.filter(x => x.t === t);
    if (mesmo.some(x => x.n === n)) return mesmo.find(x => x.n === n);
    // acorde se já tem nota começando aqui; senão apaga o que começa dentro e encurta o que estava soando
    if (!mesmo.length) {
      pt.notas = pt.notas.filter(x => !(x.t > t && x.t < t + d));
      for (const x of pt.notas) if (x.t < t && x.t + x.d > t) x.d = t - x.t;
    } else d = mesmo[0].d;
    const nota = { t, d, n }; if (e != null) nota.e = e;
    pt.notas.push(nota);
    return nota;
  }
  function soa(inst, n, d = 4) {
    if (!ctx || E.tocando) return;
    const { motor, A } = ctx; OV.carregaInst(A, inst);
    motor.notaOn('ptr', inst, n, 88, 0.9); clearTimeout(soa.t); soa.t = setTimeout(() => motor.notaOff('ptr'), Math.min(700, d * 60000 / E.p.bpm / 4));
  }

  /* =================== LAYOUT =================== */
  // uma nota de qualquer duração vira figuras escritas ligadas: corta na barra e, dentro do compasso,
  // em figuras que existem (de preferência começando no tempo)
  function pedacos(x) {
    const out = []; let t = x.t; const fim = x.t + x.d;
    while (t < fim) {
      const c = compassoDe(t), tempo = tempoDoCompasso(E.p, c), ini = inicioCompasso(c), ate = Math.min(fim, inicioCompasso(c + 1));
      let r = t;
      while (r < ate) {
        let v;
        // fora do tempo: completa até o próximo tempo primeiro (escrita "limpa", como se aprende)
        const fase = (r - ini) % tempo;
        if (fase && ate - r > tempo - fase) v = figuras(tempo - fase)[0];
        else v = figuras(ate - r)[0];
        out.push({ t: r, d: v }); r += v;
      }
      t = ate;
    }
    out.forEach((q, i) => { q.i = i; q.primeiro = i === 0; q.ultimo = i === out.length - 1; q.x = x; });
    return out;
  }
  let PED = new Map();
  const pedDe = x => { let l = PED.get(x); if (!l || l.d !== x.d || l.t !== x.t || l.medidas !== E.p.medidas || l.mudancas !== E.p.mudancas || l.comp !== E.p.comp) { l = pedacos(x); l.d = x.d; l.t = x.t; l.medidas = E.p.medidas; l.mudancas = E.p.mudancas; l.comp = E.p.comp; PED.set(x, l); } return l; };
  // pausas de uma pauta num compasso: [{ t, d, inteira }]
  function pausasDe(pt, c) {
    const ini = inicioCompasso(c), fim = inicioCompasso(c + 1), tempo = tempoDoCompasso(E.p, c), out = [];
    const ocup = pt.notas.filter(x => x.t < fim && x.t + x.d > ini);
    if (!ocup.length && !(pt.pausasOcultas || []).some(r => r.t < fim && r.fim > ini)) return [{ t: ini, d: fim - ini, inteira: true }];
    let p = ini;
    const buracos = [];
    for (const x of ocup) { if (x.t > p) buracos.push([p, x.t]); p = Math.max(p, x.t + x.d); }
    if (p < fim) buracos.push([p, fim]);
    const visiveis = buracos.flatMap(([a, b]) => intervalosPausa(pt, a, b).filter(r => !r.oculta));
    for (const { t: a, fim: b } of visiveis) {
      // pausas alinhadas aos tempos, como se escreve à mão
      let q = a;
      while (q < b) {
        let v;
        const fase = (q - ini) % tempo;
        if (fase) v = figuras(Math.min(b - q, tempo - fase))[0];
        else v = [16, 8, 4].find(f => f >= tempo && f <= b - q && f % tempo === 0 && (q - ini) % f === 0)
          || figuras(Math.min(b - q, tempo))[0];
        out.push({ t: q, d: v }); q += v;
      }
    }
    return out;
  }
  function intervalosPausa(pt, a, b) {
    const out = [];
    for (const r of pt.pausasOcultas || []) {
      if (r.fim <= a || r.t >= b) continue;
      if (r.t > a) out.push({ t: a, fim: r.t });
      out.push({ t: Math.max(a, r.t), fim: Math.min(b, r.fim), oculta: true });
      a = Math.min(b, r.fim);
    }
    if (a < b) out.push({ t: a, fim: b });
    return out;
  }
  // acidentes de um compasso: Map(nota -> glifo ou null), lembrando o que já foi alterado dentro do compasso
  function acidentesDe(pt, c) {
    const ini = inicioCompasso(c), fim = inicioCompasso(c + 1), k = tonalidade(ini), arm = alteraArmadura(k), estado = new Map(), out = new Map();
    for (const x of pt.notas) {
      if (x.t < ini || x.t >= fim) continue; // nota que só passa por aqui ligada não leva acidente
      const g = grafia(x.n, x.e, k), chave = g.dd, atual = estado.has(chave) ? estado.get(chave) : arm[g.letra];
      out.set(x, g.alt !== atual ? (g.alt === 1 ? G.sust : g.alt === -1 ? G.bemol : G.bequadro) : null);
      estado.set(chave, g.alt);
    }
    return out;
  }
  const larguraCol = g => (12 + 23 * Math.pow(g / 4, 0.58)) * 1.08;

  function letrasDaPauta(pt, ini, fim) {
    return pt.notas.filter(n => n.t >= ini && n.t < fim).flatMap(n => (n.letras || []).map(l => ({ ...l, t: n.t })));
  }
  const letraVisivel = l => l.texto + (l.silaba === 'begin' || l.silaba === 'middle' ? '‐' : '');

  function layout() {
    const p = E.p, nc = p.compassos, np = p.pautas.length;
    const med = [];
    for (let c = 0; c < nc; c++) {
      const ini = inicioCompasso(c), fim = inicioCompasso(c + 1), T = fim - ini, cols = new Set([0]), pontuadas = new Set(), espacos = new Map(), pausas = [], acids = [];
      p.pautas.forEach((pt, pi) => {
        const ps = pausasDe(pt, c); pausas[pi] = ps; for (const r of ps) if (!r.inteira) cols.add(r.t - ini);
        const ac = acidentesDe(pt, c); acids[pi] = ac;
        for (const x of pt.notas) {
          if (x.t >= ini + T || x.t + x.d <= ini) continue;
          for (const q of pedDe(x)) if (q.t >= ini && q.t < fim) {
            cols.add(q.t - ini);
            if (pontuada(q.d)) pontuadas.add(q.t - ini);
          }
          if (x.t >= ini) {
            const t = x.t - ini;
            const espaco = (ac.get(x) ? 11 : 0) + (x.marcas?.ornamento === 'apogiatura' ? 18 : 0);
            if (espaco) espacos.set(t, Math.max(espaco, espacos.get(t) || 0));
          }
        }
      });
      const letras = new Map();
      for (const pt of p.pautas) for (const l of letrasDaPauta(pt, ini, fim)) {
        const t = l.t - ini;
        letras.set(t, Math.max(letras.get(t) || 0, letraVisivel(l).length * 6 + 5));
      }
      const lista = [...cols].sort((a, b) => a - b);
      const ws = lista.map((t, i) => Math.max(larguraCol((lista[i + 1] ?? T) - t) + (pontuadas.has(t) ? 0.8 * SP : 0), letras.get(t) || 0) + (espacos.get(t) || 0));
      const mudanca = p.mudancas?.[c];
      const mostra = c > 0 && (mudanca?.formula || mudanca?.armadura != null);
      const margem = mostra ? 10 + Math.max(18, Math.abs(mudanca.armadura ?? 0) * SP)
        + (mudanca.formula ? 22 : 0) : 0;
      med.push({ c, ini, fim, margem, cols: lista, ws, espacos, pausas, acids,
        nat: 14 + margem + ws.reduce((a, b) => a + b, 0) });
    }
    // empacota em sistemas
    const cabecalho = (primeiro, ini) => 12 + 3.4 * SP + Math.abs(tonalidade(ini, p)) * 1.05 * SP + (primeiro ? 3.2 * SP : 0.6 * SP);
    const nomes = np > 1 || p.pautas[0].inst !== 'acoustic_grand_piano';
    const sistemas = [];
    let i = 0;
    while (i < nc) {
      const primeiro = !sistemas.length, xIni = MARG_E + (nomes ? (primeiro ? 64 : 34) : 0), cab = cabecalho(primeiro, med[i].ini), util = LARG - MARG_D - xIni - cab;
      const ms = []; let soma = 0;
      while (i < nc && (soma + med[i].nat <= util || !ms.length)) { soma += med[i].nat; ms.push(med[i]); i++; }
      let f = util / soma; const ultimo = i >= nc;
      if (ultimo && f > 1.35) f = Math.max(1, Math.min(f, 1.35));
      let x = xIni + cab;
      for (const m of ms) {
        m.x0 = x; m.larg = m.nat * f; m.xs = []; let cx = x + (10 + m.margem) * f;
        m.cols.forEach((t, j) => { m.xs.push(cx + (m.espacos.get(t) || 0) * f); cx += m.ws[j] * f; });
        x += m.larg;
      }
      sistemas.push({ ms, xIni, xCab: xIni, xFim: x, primeiro });
    }
    // alturas: espaço entre pautas conforme as notas pedem (linhas suplementares, hastes)
    let y = TOPO;
    for (const s of sistemas) {
      s.pautas = p.pautas.map((pt, pi) => {
        const base = BASE[pt.clave], ini = s.ms[0].ini, fim = s.ms.at(-1).fim;
        let cima = 2.6 * SP, baixo = 2.6 * SP;
        for (const x of pt.notas) {
          if (x.t + x.d <= ini || x.t >= fim) continue;
          const dd = grafia(x.n, x.e, tonalidade(x.t, p)).dd, off = (dd - base) * SP / 2; // acima da linha de baixo
          cima = Math.max(cima, off - ALT + 4 * SP); baixo = Math.max(baixo, -off + 4 * SP);
        }
        const notas = pt.notas.filter(x => x.t >= ini && x.t < fim);
        const temTrecho = cat => EX.porCategoria(pt, cat).some(r => r.t < fim && r.fim > ini);
        const marcas = notas.some(x => Object.entries(x.marcas || {}).some(([cat, tipo]) => cat !== 'dinamica' && tipo !== 'apogiatura'));
        const dinamica = notas.some(x => x.marcas?.dinamica);
        const estrofes = [...new Set(letrasDaPauta(pt, ini, fim).map(l => l.estrofe))].sort((a, b) => a - b);
        const barras = pi === 0 && s.ms.some(m => p.barras?.[m.c]?.casa?.length);
        const andamento = pi === 0 && (p.andamentos || []).some(a => a.t >= ini && a.t < fim);
        const faixaCima = Math.min(cima, 12 * SP), faixaBaixo = Math.min(baixo, 12 * SP);
        return { faixaCima, faixaBaixo, estrofes,
          cima: (barras ? 3 * SP : 0) + (andamento ? 2 * SP : 0) + faixaCima + (temTrecho('andamento') ? 6 * SP : temTrecho('frase') ? 5 * SP : marcas ? 5 * SP : 0),
          baixo: faixaBaixo + estrofes.length * 1.65 * SP + (dinamica ? 2 * SP : 0) + (temTrecho('volume') ? 2 * SP : 0) };
      });
      s.y = [];
      s.pautas.forEach((q, pi) => { y += pi === 0 ? q.cima : Math.max(5 * SP, s.pautas[pi - 1].baixo + q.cima); s.y.push(y); y += ALT; });
      s.topo = s.y[0] - s.pautas[0].cima; s.fundo = y + s.pautas[s.pautas.length - 1].baixo;
      y = s.fundo + 3.5 * SP;
    }
    const porC = []; sistemas.forEach((s, si) => s.ms.forEach(m => { m.s = si; porC[m.c] = m; }));
    return { med, sistemas, porC, altura: y + 50 };
  }
  // tempo -> x (dentro do compasso, entre as colunas)
  function xDe(t) {
    const L = E.lay, c = Math.min(E.p.compassos - 1, compassoDe(t)), m = L.porC[c], r = t - m.ini, T = m.fim - m.ini;
    let j = 0; while (j + 1 < m.cols.length && m.cols[j + 1] <= r) j++;
    const t0 = m.cols[j], t1 = m.cols[j + 1] ?? T, x0 = m.xs[j], x1 = j + 1 < m.xs.length ? m.xs[j + 1] : m.x0 + m.larg - 6;
    return x0 + (t1 > t0 ? (r - t0) / (t1 - t0) : 0) * (x1 - x0);
  }
  // x -> tempo (encaixado na grade)
  function tDe(x, s, grade, vies = 0.35) {
    const L = E.lay, sis = L.sistemas[s];
    let m = sis.ms.find(q => x < q.x0 + q.larg) || sis.ms[sis.ms.length - 1];
    if (x < sis.ms[0].x0) m = sis.ms[0];
    const T = m.fim - m.ini;
    let r = 0;
    const xs = [...m.xs, m.x0 + m.larg - 6], ts = [...m.cols, T];
    if (x <= xs[0]) r = 0;
    else { let j = 0; while (j + 1 < xs.length - 1 && xs[j + 1] <= x) j++; r = ts[j] + Math.min(1, (x - xs[j]) / Math.max(1, xs[j + 1] - xs[j])) * (ts[j + 1] - ts[j]); }
    r = Math.round((r - grade * vies) / grade) * grade; // um pouco pra trás: clicar em cima de uma nota cai nela
    r = Math.max(0, Math.min(T - grade, r));
    return m.ini + r;
  }
  const yLinha = (s, pi) => E.lay.sistemas[s].y[pi];
  const yDe = (s, pi, dd) => yLinha(s, pi) + ALT - (dd - BASE[E.p.pautas[pi].clave]) * SP / 2;
  function ponto(ev) { const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY; const m = svg.getScreenCTM(); return m ? pt.matrixTransform(m.inverse()) : { x: 0, y: 0 }; }
  // onde caiu o ponteiro: sistema, pauta, altura (diatônica) e tempo
  function alvo(p, grade = Math.min(baseFig(durAtual()), 2)) {
    const L = E.lay; if (!L) return null;
    const s = L.sistemas.findIndex(q => p.y >= q.topo - 2 * SP && p.y <= q.fundo + 2 * SP);
    if (s < 0 || p.x < L.sistemas[s].xIni - 10 || p.x > L.sistemas[s].xFim + 10) return null;
    let pi = 0, melhor = Infinity;
    L.sistemas[s].y.forEach((y0, i) => { const d = Math.abs(p.y - (y0 + ALT / 2)); if (d < melhor) { melhor = d; pi = i; } });
    const dd = Math.round((yLinha(s, pi) + ALT - p.y) / (SP / 2)) + BASE[E.p.pautas[pi].clave];
    return { s, pi, dd, t: tDe(p.x, s, grade) };
  }

  /* =================== DESENHO =================== */
  const NS = 'http://www.w3.org/2000/svg';
  function el(nome, at, pai) { const e = document.createElementNS(NS, nome); for (const k in at) if (at[k] != null) e.setAttribute(k, at[k]); if (pai) pai.appendChild(e); return e; }
  function gl(pai, x, y, s, cls = 'g', extra) { const e = el('text', Object.assign({ x, y, class: cls }, extra), pai); e.textContent = s; return e; }
  const ELS = new Map(); // nota -> elemento da cabeça (pra acender ao tocar)
  let alvosNotas = [];

  function desenha() {
    if (!svg || !E.p) return;
    const p = E.p, L = E.lay = layout();
    ELS.clear(); alvosNotas = []; if (PED.size > 20000) PED = new Map();
    svg.innerHTML = '';
    svg.setAttribute('viewBox', `0 0 ${LARG} ${L.altura}`);
    svg.setAttribute('width', Math.round(LARG * E.zoom)); svg.setAttribute('height', Math.round(L.altura * E.zoom));
    // cabeçalho da página
    gl(svg, LARG / 2, 70, p.titulo || 'Partitura sem nome', 'titulo', { 'text-anchor': 'middle' });
    if (p.autor) gl(svg, LARG - MARG_D, 104, p.autor, 'autor', { 'text-anchor': 'end' });
    const met = el('g', { transform: `translate(${L.sistemas[0].xIni + 6},${TOPO - 26})` }, svg);
    gl(met, 0, 0, G.metro, 'g metro'); gl(met, 13, 0, '= ' + p.bpm, 'andamento');

    const fundo = el('g', {}, svg), corpo = el('g', {}, svg), topo = el('g', {}, svg);
    L.sistemas.forEach((s, si) => {
      const k = tonalidade(s.ms[0].ini, p), [numerador, denominador] = formulaDaPartitura(p, s.ms[0].c);
      // pautas
      p.pautas.forEach((pt, pi) => {
        const y0 = s.y[pi];
        for (let l = 0; l < 5; l++) el('line', { x1: s.xIni, x2: s.xFim, y1: y0 + l * SP, y2: y0 + l * SP, class: 'linha' }, fundo);
        const nome = OV.nomeInst(pt.inst);
        if (p.pautas.length > 1 || pt.inst !== 'acoustic_grand_piano') gl(fundo, s.xIni - 10, y0 + ALT / 2 + 4, s.primeiro ? nome : abrevia(nome), 'nome-inst' + (pt.mudo ? ' mudo' : ''), { 'text-anchor': 'end' });
        let x = s.xIni + 8;
        gl(fundo, x, y0 + (pt.clave === 'sol' ? 3 : 1) * SP, G[pt.clave], 'g');
        x += 3.4 * SP;
        const pos = k > 0 ? POS_SUST : POS_BEM, desl = pt.clave === 'fa' ? -14 : 0;
        for (let i = 0; i < Math.abs(k); i++) gl(fundo, x + i * 1.05 * SP, yDe(si, pi, pos[i] + desl), k > 0 ? G.sust : G.bemol, 'g');
        x += Math.abs(k) * 1.05 * SP + 4;
        if (s.primeiro) { gl(fundo, x + 2, y0 + SP, G.num(numerador), 'g'); gl(fundo, x + 2, y0 + 3 * SP, G.num(denominador), 'g'); }
      });
      // barras
      const yA = s.y[0], yB = s.y[s.y.length - 1] + ALT;
      el('line', { x1: s.xIni, x2: s.xIni, y1: yA, y2: yB, class: 'barra' }, fundo);
      if (p.pautas.length > 1) el('path', { d: `M${s.xIni - 5},${yA - 3} v${yB - yA + 6}`, class: 'chave' }, fundo);
      for (const m of s.ms) {
        const xf = m.x0 + m.larg, ult = m.c === p.compassos - 1;
        if (ult) { el('line', { x1: xf - 6, x2: xf - 6, y1: yA, y2: yB, class: 'barra' }, fundo); el('rect', { x: xf - 3, y: yA, width: 3.5, height: yB - yA, class: 'barra-fim' }, fundo); }
        else el('line', { x1: xf, x2: xf, y1: yA, y2: yB, class: 'barra' }, fundo);
        if (m.margem) {
          const mudanca = p.mudancas[m.c];
          p.pautas.forEach((pt, pi) => {
            let x = m.x0 + 5;
            if (mudanca.armadura != null) {
              const k = mudanca.armadura, pos = k > 0 ? POS_SUST : POS_BEM, desl = pt.clave === 'fa' ? -14 : 0;
              if (!k) { gl(fundo, x, s.y[pi] + 2 * SP, G.bequadro, 'g'); x += 13; }
              for (let i = 0; i < Math.abs(k); i++) {
                gl(fundo, x, yDe(si, pi, pos[i] + desl), k > 0 ? G.sust : G.bemol, 'g'); x += SP;
              }
            }
            if (mudanca.formula) {
              const [n, d] = mudanca.formula;
              gl(fundo, x + 2, s.y[pi] + SP, G.num(n), 'g');
              gl(fundo, x + 2, s.y[pi] + 3 * SP, G.num(d), 'g');
            }
          });
        }
        // área do compasso (pra realçar ao passar o mouse e pro menu)
        el('rect', { x: m.x0, y: s.topo, width: m.larg, height: s.fundo - s.topo, class: 'area-comp', 'data-c': m.c }, fundo);
      }
      desenhaBarras(fundo, s, p);
      gl(fundo, s.ms[0].x0 + 2, yA - 1.4 * SP, String(s.ms[0].c + 1), 'num-comp');
      // conteúdo
      p.pautas.forEach((pt, pi) => desenhaPauta(corpo, si, pi, s));
    });
    // cursor de escrita
    if (E.modo === 'esc' && E.cursor.t < inicioCompasso(p.compassos)) {
      const c = compassoDe(E.cursor.t), m = L.porC[c], si = m.s, y0 = yLinha(si, E.cursor.pauta);
      el('rect', { x: xDe(E.cursor.t) - 4, y: y0 - 1.6 * SP, width: CAB + 8, height: ALT + 3.2 * SP, rx: 3, class: 'cursor' }, topo);
    }
    E.camadaTopo = topo;
    desenhaFantasma(); desenhaLaco();
    atualizaStatus();
  }
  function desenhaBarras(g, s, p) {
    const y = s.y[0], yb = s.y.at(-1) + ALT;
    for (const m of s.ms) {
      const repeticao = p.barras?.[m.c];
      if (!repeticao) continue;
      for (const [tipo, x, lado] of [['inicio', m.x0, 1], ['repetir', m.x0 + m.larg, -1]]) {
        if (!repeticao[tipo]) continue;
        el('line', { x1: x + lado * 3, x2: x + lado * 3, y1: y, y2: yb, class: 'barra-fim', 'stroke-width': 3 }, g);
        for (const py of s.y) for (const off of [1.5, 2.5]) el('circle', { cx: x + lado * 8, cy: py + SP * off,
          r: 1.5, class: 'expr-texto', 'data-repeticao': tipo }, g);
      }
      if (repeticao.casa?.length) {
        const yy = s.topo + 10, direita = m.x0 + m.larg;
        const anterior = p.barras?.[m.c - 1]?.casa, proxima = p.barras?.[m.c + 1]?.casa;
        const igual = casa => casa?.join(',') === repeticao.casa.join(',');
        const comeca = !igual(anterior) || m === s.ms[0], termina = !igual(proxima);
        const d = `M${m.x0},${yy + (comeca ? 7 : 0)} V${yy} H${direita}` + (termina ? ' v7' : '');
        el('path', { d, class: 'expr-traco', 'data-casa': repeticao.casa.join(',') }, g);
        if (comeca) gl(g, m.x0 + 4, yy + 12, repeticao.casa.join(', ') + '.', 'letra-nota');
      }
    }
    for (const a of p.andamentos || []) if (a.t >= s.ms[0].ini && a.t < s.ms.at(-1).fim) {
      gl(g, xDe(a.t), y - s.pautas[0].faixaCima - SP, '♩ = ' + a.bpm, 'andamento', { 'data-bpm': a.bpm });
    }
  }
  const abrevia = n => n.split(' ').map(w => w.length > 4 ? w.slice(0, 3) + '.' : w).join(' ');

  function desenhaPauta(g, si, pi, s) {
    const p = E.p, pt = p.pautas[pi], base = BASE[pt.clave], meio = base + 4, y0 = s.y[pi], yB = y0 + ALT;
    const ini = s.ms[0].ini, fim = s.ms.at(-1).fim;
    // cada nota vira os pedaços escritos (ligados); acorde = pedaços que começam juntos
    const porT = new Map();
    for (const x of pt.notas) {
      if (x.t >= fim || x.t + x.d <= ini) continue;
      for (const q of pedDe(x)) {
        if (q.t < ini || q.t >= fim) continue;
        let gr = porT.get(q.t); if (!gr) { gr = { t: q.t, d: q.d, ns: [], qs: [] }; porT.set(q.t, gr); }
        gr.ns.push(x); gr.qs.push(q); gr.d = Math.min(gr.d, q.d);
      }
    }
    const grupos = [...porT.values()].sort((a, b) => a.t - b.t);
    const posPedaco = new Map(); // pedaço -> {x, y} (pras ligaduras)
    // pausas
    for (const m of s.ms) for (const r of E.lay.med[m.c].pausas[pi]) {
      if (r.inteira) { gl(g, m.x0 + m.larg / 2 - CAB / 2, y0 + SP, G.pInt, 'g pausa'); continue; }
      const f = baseFig(r.d), x = xDe(r.t);
      gl(g, x, y0 + (f === 16 ? SP : 2 * SP), pausas[f], 'g pausa');
      if (pontuada(r.d)) gl(g, x + 1.5 * SP, y0 + 1.5 * SP, G.ponto, 'g pausa');
    }
    // figuras curtas ligadas por barras dentro de cada tempo
    const barras = []; let atual = null;
    for (const gr of grupos) {
      const f = baseFig(gr.d), c = compassoDe(gr.t), inicio = inicioCompasso(c), passos = tempoDoCompasso(p, c);
      const tempo = inicio + Math.floor((gr.t - inicio) / passos) * passos;
      if (f <= 2) {
        if (atual && atual.tempo === tempo && atual.fim === gr.t) { atual.gs.push(gr); atual.fim = gr.t + gr.d; }
        else { atual = { tempo, fim: gr.t + gr.d, gs: [gr] }; barras.push(atual); }
      } else atual = null;
    }
    const emBarra = new Map();
    for (const b of barras) if (b.gs.length > 1) {
      const dds = b.gs.flatMap(gr => gr.ns.map(x => grafia(x.n, x.e, tonalidade(x.t, p)).dd)), media = dds.reduce((a, v) => a + v, 0) / dds.length;
      b.dir = media >= meio ? 'baixo' : 'cima';
      for (const gr of b.gs) emBarra.set(gr, b);
    }
    for (const gr of grupos) {
      const d = gr.d, fig = baseFig(d), xBase = xDe(gr.t), ac = E.lay.med[compassoDe(gr.t)].acids[pi];
      const ds = gr.ns.map(x => grafia(x.n, x.e, tonalidade(x.t, p)).dd), media = ds.reduce((a, v) => a + v, 0) / ds.length;
      const barra = emBarra.get(gr), dir = fig === 16 ? null : barra ? barra.dir : (media >= meio ? 'baixo' : 'cima');
      const ordem = ds.map((dd, i) => [dd, i]).sort((a, b) => a[0] - b[0]), desloca = new Set();
      for (let q = 1; q < ordem.length; q++) if (ordem[q][0] - ordem[q - 1][0] === 1 && !desloca.has(ordem[q - 1][1])) desloca.add(dir === 'baixo' ? ordem[q - 1][1] : ordem[q][1]);
      const ys = ds.map(dd => yB - (dd - base) * SP / 2);
      gr.pos = { x: xBase + CAB / 2, dir, cima: Math.min(...ys), baixo: Math.max(...ys) };
      let nAcid = 0;
      gr.ns.forEach((x, i) => {
        const dd = ds[i], y = ys[i], xn = xBase + (desloca.has(i) ? (dir === 'baixo' ? -CAB : CAB) : 0);
        for (let l = base - 2; l >= dd; l -= 2) el('line', { x1: xn - 0.4 * SP, x2: xn + CAB + 0.4 * SP, y1: yB - (l - base) * SP / 2, y2: yB - (l - base) * SP / 2, class: 'linha sup' }, g);
        for (let l = base + 10; l <= dd; l += 2) el('line', { x1: xn - 0.4 * SP, x2: xn + CAB + 0.4 * SP, y1: yB - (l - base) * SP / 2, y2: yB - (l - base) * SP / 2, class: 'linha sup' }, g);
        const q = gr.qs[i], a = q.primeiro ? ac.get(x) : null;
        if (a) { gl(g, xBase - 1.25 * SP - (nAcid % 2) * 0.9 * SP - (desloca.size && dir === 'baixo' ? CAB : 0), y, a, 'g acid' + (E.sel.has(x) ? ' sel' : '')); nAcid++; }
        const cab = gl(g, xn, y, fig === 16 ? G.inteira : fig === 8 ? G.minima : G.preta, 'g cabeca' + (E.sel.has(x) ? ' sel' : ''));
        if (!ELS.has(x)) ELS.set(x, []); ELS.get(x).push(cab); alvosNotas.push({ x: xn + CAB / 2, y, nota: x, pi });
        posPedaco.set(q, { x: xn, y, dir });
      });
      if (pontuada(d)) desenhaPontos(g, gr.qs.map(q => ({ ...posPedaco.get(q), selecionada: E.sel.has(q.x) })), y0);
      if (!dir) continue;
      const yTop = Math.min(...ys), yBot = Math.max(...ys), xh = dir === 'cima' ? xBase + CAB - 0.6 : xBase + 0.6;
      if (barra) { gr.haste = { xh, yTop, yBot, dir }; continue; }
      const comp = 3.5 * SP + extrasHaste(fig), y1 = dir === 'cima' ? yBot : yTop, y2 = dir === 'cima' ? Math.min(yTop - comp, y0 + 2 * SP) : Math.max(yBot + comp, y0 + 2 * SP);
      gr.pos.ponta = y2;
      el('line', { x1: xh, x2: xh, y1, y2, class: 'haste' }, g);
      if (fig <= 2) gl(g, xh - 0.5, y2, bandeiras[fig][dir === 'cima' ? 0 : 1], 'g');
    }
    // barras de colcheia
    for (const b of barras) {
      if (b.gs.length < 2) continue;
      const hs = b.gs.map(gr => gr.haste), cima = b.dir === 'cima', comp = 3.25 * SP;
      const xa = hs[0].xh, xb = hs[hs.length - 1].xh;
      let ya = cima ? hs[0].yTop - comp : hs[0].yBot + comp, yb = cima ? hs[hs.length - 1].yTop - comp : hs[hs.length - 1].yBot + comp;
      const incl = Math.max(-SP, Math.min(SP, yb - ya)); yb = ya + incl * 0.5;
      const yEm = x => ya + (xb > xa ? (x - xa) / (xb - xa) : 0) * (yb - ya);
      // nenhuma haste curta demais
      let ajuste = 0;
      hs.forEach((h, i) => {
        const y = yEm(h.xh), folga = cima ? h.yTop - y : y - h.yBot;
        ajuste = Math.max(ajuste, 2.5 * SP + extrasHaste(baseFig(b.gs[i].d)) - folga);
      });
      ya += cima ? -ajuste : ajuste; yb += cima ? -ajuste : ajuste;
      hs.forEach((h, i) => {
        const ponta = yEm(h.xh);
        b.gs[i].pos.ponta = ponta;
        el('line', { x1: h.xh, x2: h.xh, y1: cima ? h.yBot : h.yTop, y2: ponta, class: 'haste' }, g);
      });
      const esp = 0.5 * SP, lado = cima ? 1 : -1;
      const viga = (x1, x2, nivel) => { const off = nivel * 0.8 * SP * lado; el('path', { d: `M${x1},${yEm(x1) + off} L${x2},${yEm(x2) + off} L${x2},${yEm(x2) + off + esp * lado} L${x1},${yEm(x1) + off + esp * lado} Z`, class: 'viga' }, g); };
      viga(xa, xb, 0);
      for (let nivel = 1; nivel <= 3; nivel++) {
        const limite = 2 / 2 ** nivel;
        b.gs.forEach((gr, i) => {
          if (baseFig(gr.d) > limite) return;
          const prox = b.gs[i + 1], ant = b.gs[i - 1], h = hs[i];
          if (prox && baseFig(prox.d) <= limite) viga(h.xh, hs[i + 1].xh, nivel);
          else if (!(ant && baseFig(ant.d) <= limite)) {
            const lado = prox ? 1 : -1, vizinho = hs[i + lado];
            const ponta = h.xh + lado * Math.min(SP, Math.abs(vizinho.xh - h.xh) / 2);
            viga(Math.min(h.xh, ponta), Math.max(h.xh, ponta), nivel);
          }
        });
      }
    }
    // ligaduras de valor: do pedaço até o seguinte da mesma nota (curva do lado oposto à haste)
    const curva = (x1, x2, y, baixo, cls) => {
      if (x2 <= x1) return;
      const h = Math.min(SP * 1.1, Math.max(SP * 0.5, (x2 - x1) * 0.12)), s2 = baixo ? 1 : -1, yb = y + s2 * SP * 0.55;
      el('path', { d: `M${x1},${yb} C${x1 + (x2 - x1) * 0.25},${yb + s2 * h} ${x2 - (x2 - x1) * 0.25},${yb + s2 * h} ${x2},${yb} C${x2 - (x2 - x1) * 0.25},${yb + s2 * (h + 1.4)} ${x1 + (x2 - x1) * 0.25},${yb + s2 * (h + 1.4)} ${x1},${yb} Z`, class: 'ligadura' + (cls || '') }, g);
    };
    for (const [q, pp] of posPedaco) {
      const lista = pedDe(q.x), sel = E.sel.has(q.x) ? ' sel' : '', baixo = pp.dir !== 'baixo';
      const bordaDireita = pp.x + CAB + (pontuada(q.d) ? 0.7 * SP : 1);
      if (!q.ultimo) {
        const prox = lista[q.i + 1], pn = posPedaco.get(prox);
        if (pn) curva(bordaDireita, pn.x - 1, pp.y, baixo, sel);
        else curva(bordaDireita, s.xFim - 4, pp.y, baixo, sel);
      }
      if (!q.primeiro && !posPedaco.has(lista[q.i - 1])) curva(s.ms[0].x0 - 8, pp.x - 1, pp.y, baixo, sel);
    }
    desenhaExpressao(g, s, pt, pi, grupos);
    const { estrofes } = s.pautas[pi];
    const impressas = new Set();
    letrasDaPauta(pt, ini, fim).forEach(l => {
      const chave = l.t + ':' + l.estrofe + ':' + l.texto;
      if (impressas.has(chave)) return;
      impressas.add(chave);
      gl(g, xDe(l.t), yB + s.pautas[pi].faixaBaixo + (3 + estrofes.indexOf(l.estrofe) * 1.65) * SP,
        letraVisivel(l), 'letra-nota', { 'data-estrofe': l.estrofe });
    });
  }

  function desenhaPontos(g, pontos, y0) {
    // Em acordes, os pontos dividem a coluna e usam espaços distintos.
    const x = Math.max(...pontos.map(pp => pp.x)) + CAB + 0.25 * SP;
    const usada = new Set(), linha = y => Math.abs((y - y0) / SP - Math.round((y - y0) / SP)) < 0.01;
    const alturas = new Map();
    for (const pp of pontos) alturas.set(pp.y, pp.selecionada || alturas.get(pp.y));
    const ordenadas = [...alturas].sort(([a], [b]) => Number(linha(a)) - Number(linha(b)) || a - b);
    for (const [y, selecionada] of ordenadas) {
      const base = linha(y) ? y - SP / 2 : y;
      const escolhas = [base, base + SP, base - SP];
      let ponto = escolhas.find(v => !usada.has(v));
      if (ponto == null) {
        ponto = base - 2 * SP;
        while (usada.has(ponto)) ponto -= SP;
      }
      usada.add(ponto);
      gl(g, x, ponto, G.ponto, 'g ponto-aumento' + (selecionada ? ' sel' : ''));
    }
  }

  function desenhaLigaduraFrase(g, s, r, grupos, ini, fim, ocupadoEmbaixo) {
    const trecho = grupos.filter(gr => gr.t < r.fim && gr.t + gr.d > r.t);
    if (!trecho.length) return;
    const primeira = trecho[0].pos, ultima = trecho.at(-1).pos;
    const ladoOriginal = r.lado;
    const embaixo = ladoOriginal ? ladoOriginal === 'below'
      : !ocupadoEmbaixo && primeira.dir === 'cima' && ultima.dir === 'cima';
    const lado = embaixo ? 1 : -1, campo = embaixo ? 'baixo' : 'cima';
    const x1 = r.t < ini ? s.ms[0].x0 : primeira.x;
    const x2 = r.fim > fim ? s.xFim - 4 : ultima.x;
    if (x2 <= x1) return;
    const marca = embaixo ? 'marcaBaixo' : 'marcaCima';
    const ponta = pos => pos[marca] == null ? pos[campo] + lado * SP : pos[marca] + lado * 0.65 * SP;
    const y1 = ponta(primeira), y2 = ponta(ultima);
    const dx = x2 - x1;
    let arqueamento = Math.max(0.9 * SP, Math.min(2.2 * SP, dx * 0.12));
    for (const { pos } of trecho.slice(1, -1)) {
      const f = (pos.x - x1) / dx;
      const linha = y1 + (y2 - y1) * f;
      const ys = [pos[campo], pos.ponta ?? pos[campo], pos[marca] ?? pos[campo]];
      const extremo = embaixo ? Math.max(...ys) : Math.min(...ys);
      arqueamento = Math.max(arqueamento, (SP + lado * (extremo - linha)) / Math.max(0.35, 3 * f * (1 - f)));
    }
    el('path', { class: 'expr-traco', 'data-expressao': 'frase',
      d: `M${x1},${y1} C${x1 + dx / 3},${y1 + lado * arqueamento} ${x2 - dx / 3},${y2 + lado * arqueamento} ${x2},${y2}` }, g);
  }

  function desenhaExpressao(g, s, pt, pi, grupos) {
    const ini = s.ms[0].ini, fim = s.ms.at(-1).fim;
    const { faixaCima, faixaBaixo } = s.pautas[pi], y = s.y[pi];
    const topo = y - faixaCima, baixo = y + ALT + faixaBaixo - SP;
    const desenhados = new Set(), base = BASE[pt.clave];
    const porTempo = new Map(grupos.map(gr => [gr.t, gr.pos]));
    const marcasLocais = new Map();
    for (const n of pt.notas) {
      if (n.t < ini || n.t >= fim) continue;
      Object.entries(n.marcas || {}).forEach(([categoria, tipo]) => {
        if (tipo === 'apogiatura') {
          const k = tonalidade(n.t), dd = grafia(vizinha(n, 1, k), undefined, k).dd;
          const ay = y + ALT - (dd - base) * SP / 2, ax = xDe(n.t) - 20;
          for (let l = base - 2; l >= dd; l -= 2) {
            const linha = y + ALT - (l - base) * SP / 2;
            el('line', { x1: ax - 2, x2: ax + 9, y1: linha, y2: linha, class: 'linha sup' }, g);
          }
          for (let l = base + 10; l <= dd; l += 2) {
            const linha = y + ALT - (l - base) * SP / 2;
            el('line', { x1: ax - 2, x2: ax + 9, y1: linha, y2: linha, class: 'linha sup' }, g);
          }
          gl(g, ax, ay, '\uE1D7', 'g expr-graca', { 'data-expressao': tipo });
          return;
        }
        const marca = EX.marcas[tipo], chave = n.t + ':' + tipo;
        if (!marca || desenhados.has(chave)) return;
        desenhados.add(chave);
        const pos = porTempo.get(n.t), local = pos && (categoria === 'articulacao' || tipo === 'acento');
        let ey = { dinamica: baixo, ataque: topo + SP, articulacao: topo + 2.2 * SP,
          pausa: topo - 0.4 * SP, respiracao: topo, tecnica: topo - 3.5 * SP, ornamento: topo - 2 * SP }[categoria];
        let simbolo = marca[1];
        if (local) {
          const embaixo = pos.dir === 'cima', lado = embaixo ? 1 : -1;
          const ordem = marcasLocais.get(n.t) || 0;
          marcasLocais.set(n.t, ordem + 1);
          ey = (embaixo ? pos.baixo : pos.cima) + lado * (0.6 + ordem * 0.8) * SP;
          const linha = (ey - y) / SP;
          if (linha >= -0.2 && linha <= 4.2 && Math.abs(linha - Math.round(linha)) < 0.2) ey += lado * 0.4 * SP;
          pos[embaixo ? 'marcaBaixo' : 'marcaCima'] = ey;
          if (embaixo) simbolo = String.fromCodePoint(simbolo.codePointAt(0) + 1);
        }
        const classe = tipo === 'sfz' || categoria === 'dinamica' || tipo === 'arco' || tipo === 'pizzicato' ? 'expr-texto' : 'g expr-glifo';
        const e = gl(g, local ? pos.x : xDe(n.t) + CAB / 2, ey, simbolo, classe, { 'text-anchor': 'middle', 'data-expressao': tipo });
        el('title', {}, e).textContent = marca[0];
      });
    }
    for (const cat of ['volume', 'frase', 'andamento']) for (const r of EX.porCategoria(pt, cat)) {
      if (r.t >= fim || r.fim <= ini) continue;
      const a = r.t < ini ? s.ms[0].x0 : xDe(r.t) + CAB / 2;
      const b = Math.max(a + 3, r.fim >= fim ? s.xFim - 4 : xDe(r.fim));
      const at = { class: 'expr-traco', 'data-expressao': r.tipo };
      if (cat === 'volume') {
        const ey = baixo + 2 * SP, abre = t => 6 * (r.tipo === 'crescendo' ? t : 1 - t);
        const d1 = abre((Math.max(ini, r.t) - r.t) / (r.fim - r.t));
        const d2 = abre((Math.min(fim, r.fim) - r.t) / (r.fim - r.t));
        el('path', { ...at, d: `M${a},${ey - d1} L${b},${ey - d2} M${a},${ey + d1} L${b},${ey + d2}` }, g);
      } else if (cat === 'frase') {
        const ocupadoEmbaixo = s.pautas[pi].estrofes.length || pt.notas.some(n => n.t >= ini && n.t < fim && n.marcas?.dinamica)
          || EX.porCategoria(pt, 'volume').some(v => v.t < fim && v.fim > ini);
        const origem = pt.notas.find(n => n.t === r.t && n.trechos?.frase === r.fim - r.t);
        desenhaLigaduraFrase(g, s, { ...r, lado: origem?.ladoFrase }, grupos, ini, fim, ocupadoEmbaixo);
      } else {
        const ey = topo - 5 * SP;
        const texto = r.t >= ini ? EX.trechos[r.tipo][1] : '';
        if (texto) gl(g, a, ey, texto, 'expr-texto', { 'data-expressao': r.tipo });
        const de = a + (texto ? 5 * texto.length + 5 : 0);
        if (de < b) el('path', { ...at, 'stroke-dasharray': '4 4', d: `M${de},${ey - 3} H${b}` }, g);
      }
    }
  }

  // nota fantasma (modo escrever): mostra onde a nota vai cair antes de clicar
  function desenhaFantasma() {
    const L = E.lay, top = E.camadaTopo; if (!L || !top) return;
    top.querySelectorAll('.fantasma').forEach(e => e.remove());
    const f = E.fantasma; if (!f || E.modo !== 'esc' || E.arrasto) return;
    const g = el('g', { class: 'fantasma' }, top), pt = E.p.pautas[f.pi], base = BASE[pt.clave], y0 = yLinha(f.s, f.pi), yB = y0 + ALT, x = xDe(f.t), y = yB - (f.dd - base) * SP / 2;
    el('rect', { x: x - 3, y: y0 - 2 * SP, width: CAB + 6, height: ALT + 4 * SP, rx: 3, class: 'coluna' }, g);
    for (let l = base - 2; l >= f.dd; l -= 2) el('line', { x1: x - 0.4 * SP, x2: x + CAB + 0.4 * SP, y1: yB - (l - base) * SP / 2, y2: yB - (l - base) * SP / 2, class: 'linha' }, g);
    for (let l = base + 10; l <= f.dd; l += 2) el('line', { x1: x - 0.4 * SP, x2: x + CAB + 0.4 * SP, y1: yB - (l - base) * SP / 2, y2: yB - (l - base) * SP / 2, class: 'linha' }, g);
    const fig = baseFig(durAtual());
    gl(g, x, y, fig === 16 ? G.inteira : fig === 8 ? G.minima : G.preta, 'g');
    const n = notaDe(f.dd, f.t);
    if (E.acid != null || grafia(n.n, n.e, tonalidade(f.t)).alt !== 0 && E.acid != null) gl(g, x - 1.25 * SP, y, E.acid === 1 ? G.sust : E.acid === -1 ? G.bemol : G.bequadro, 'g');
    gl(g, x + CAB / 2, y0 - 2.6 * SP, nomeNota(n.n, n.e, tonalidade(f.t)), 'rotulo-nota', { 'text-anchor': 'middle' });
  }
  // altura escolhida no modo escrever: a linha/espaço + armadura (ou o acidente escolhido)
  function notaDe(dd, t = E.cursor.t) {
    const nat = naturalDe(dd), arm = alteraArmadura(tonalidade(t))[nat.letra], alt = E.acid != null ? E.acid : arm;
    return { n: nat.n + alt, e: alt === 0 ? undefined : alt };
  }
  function desenhaLaco() {
    const top = E.camadaTopo; if (!top) return;
    top.querySelectorAll('.laco').forEach(e => e.remove());
    const a = E.arrasto; if (!a || a.tipo !== 'laco') return;
    el('rect', { x: Math.min(a.x0, a.x1), y: Math.min(a.y0, a.y1), width: Math.abs(a.x1 - a.x0), height: Math.abs(a.y1 - a.y0), class: 'laco' }, top);
  }
  const acendeSel = () => { for (const [x, es] of ELS) for (const e of es) e.classList.toggle('sel', E.sel.has(x)); };

  /* =================== MOUSE =================== */
  function aoApertar(ev) {
    if (!E.p || ev.button === 1) return;
    const p = ponto(ev), perto = notaPerto(p);
    menuFecha();
    if (ev.button === 2) {
      if (perto) { editar(() => { E.p.pautas[perto.pi].notas = E.p.pautas[perto.pi].notas.filter(x => x !== perto.nota); E.sel.delete(perto.nota); }); return; }
      const a = alvo(p, 1); if (a) menuCompasso(ev, compassoDe(a.t), a);
      return;
    }
    svg.setPointerCapture(ev.pointerId);
    if (perto) {
      // clicou numa nota: escolhe (shift soma) e prepara pra arrastar
      if (ev.shiftKey || ev.ctrlKey) { if (E.sel.has(perto.nota)) E.sel.delete(perto.nota); else E.sel.add(perto.nota); }
      else if (!E.sel.has(perto.nota)) { E.sel.clear(); E.sel.add(perto.nota); }
      const pt = E.p.pautas[perto.pi]; soa(pt.inst, perto.nota.n, perto.nota.d);
      E.cursor = { pauta: perto.pi, t: perto.nota.t + perto.nota.d }; E.ultimoN = perto.nota.n;
      const a = alvo(p, 1);
      E.arrasto = { tipo: 'move', p0: p, a0: a, lay: E.lay, dx: p.x - xDe(perto.nota.t), ref: perto.nota, orig: [...E.sel].map(x => ({ x, t: x.t, n: x.n, e: x.e, dd: grafia(x.n, x.e, tonalidade(x.t)).dd, pi: pautaDe(x) })), mexeu: false, ultimoSom: perto.nota.n };
      acendeSel(); sincronizaPainel(); atualizaStatus();
      return;
    }
    const a = alvo(p);
    if (E.modo === 'esc' && a) {
      const n = notaDe(a.dd, a.t), d = durAtual();
      editar(() => {
        const nota = escreve(a.pi, a.t, n.n, d, n.e);
        E.sel.clear(); E.sel.add(nota); E.cursor = { pauta: a.pi, t: a.t + nota.d }; E.ultimoN = n.n;
      }, { som: [E.p.pautas[a.pi].inst, n.n, d] });
      garanteCompassos(true);
      return;
    }
    // vazio: começa a seleção por retângulo (e, se não arrastar, só posiciona o cursor)
    if (!ev.shiftKey) E.sel.clear();
    E.arrasto = { tipo: 'laco', x0: p.x, y0: p.y, x1: p.x, y1: p.y, base: new Set(E.sel), a };
    acendeSel(); sincronizaPainel();
  }
  function aoMover(ev) {
    if (!E.p) return;
    const p = ponto(ev), a = E.arrasto;
    if (!a) {
      if (E.modo === 'esc') { const al = notaPerto(p) ? null : alvo(p); const f = al && { s: al.s, pi: al.pi, dd: al.dd, t: al.t }; if (JSON.stringify(f) !== JSON.stringify(E.fantasma)) { E.fantasma = f; desenhaFantasma(); } }
      svg.classList.toggle('sobre-nota', !!notaPerto(p));
      return;
    }
    if (a.tipo === 'laco') {
      a.x1 = p.x; a.y1 = p.y; desenhaLaco();
      const x0 = Math.min(a.x0, a.x1), x1 = Math.max(a.x0, a.x1), y0 = Math.min(a.y0, a.y1), y1 = Math.max(a.y0, a.y1);
      E.sel = new Set(a.base); for (const q of alvosNotas) if (q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1) E.sel.add(q.nota);
      acendeSel(); return;
    }
    if (a.tipo === 'move') {
      // mede no desenho de quando começou a arrastar (senão a folha "foge" enquanto a nota anda)
      const agora = E.lay; E.lay = a.lay;
      const ref = a.orig.find(o => o.x === a.ref) || a.orig[0];
      const grade = Math.min(baseFig(durAtual()), baseFig(ref.x.d), 2);
      const b = alvo(p);
      const tNovo0 = b && Math.abs(p.x - a.p0.x) >= 6
        ? tDe(p.x - a.dx, b.s, grade, 0)
        : ref.t;
      E.lay = agora;
      if (!b || !a.a0) return;
      const passos = Math.round((a.p0.y - p.y) / (SP / 2));
      const dtG = tNovo0 - ref.t;
      if (!a.mexeu && Math.abs(passos) < 1 && Math.abs(p.x - a.p0.x) < 6) return;
      if (!a.mexeu) { guarda(); a.mexeu = true; }
      const minT = Math.min(...a.orig.map(o => o.t));
      const dT = Math.max(-minT, dtG);
      for (const o of a.orig) {
        const dd = o.dd + passos, nat = naturalDe(dd), alt = passos === 0 ? null : alteraArmadura(tonalidade(o.t + dT))[nat.letra];
        if (passos === 0) { o.x.n = o.n; if (o.e != null) o.x.e = o.e; else delete o.x.e; }
        else { o.x.n = nat.n + alt; if (alt) o.x.e = alt; else delete o.x.e; }
        o.x.t = o.t + dT;
      }
      if (ref.x.n !== a.ultimoSom) { a.ultimoSom = ref.x.n; soa(E.p.pautas[ref.pi].inst, ref.x.n, 2); }
      desenha();
    }
  }
  function aoSoltar(ev) {
    const a = E.arrasto; if (!a) return;
    E.arrasto = null;
    if (a.tipo === 'move' && a.mexeu) { normalizaTudo(); garanteCompassos(); mudou(); E.sel = new Set([...E.sel].filter(x => pautaDe(x) >= 0)); sincronizaPainel(); desenha(); return; }
    if (a.tipo === 'laco') {
      const moveu = Math.abs(a.x1 - a.x0) > 4 || Math.abs(a.y1 - a.y0) > 4;
      if (!moveu && a.a) { E.cursor = { pauta: a.a.pi, t: a.a.t }; E.sel.clear(); }
      desenha(); sincronizaPainel();
    }
  }
  function notaPerto(p) {
    let melhor = null, dist = 0.9 * SP;
    for (const q of alvosNotas) { const d = Math.hypot((q.x - p.x) * 0.8, q.y - p.y); if (d < dist) { dist = d; melhor = q; } }
    return melhor;
  }

  /* ---------- menu do compasso (botão direito) ---------- */
  let menuEl = null;
  function menuFecha() { if (menuEl) { menuEl.remove(); menuEl = null; } }
  function menuCompasso(ev, c, a) {
    menuFecha();
    const ini = inicioCompasso(c), fim = inicioCompasso(c + 1), itens = [
      ['Colar aqui', () => { E.cursor = { pauta: a.pi, t: ini }; colar(); }, !E.clip],
      ['Início de repetição', () => alternaBarra(c, 'inicio', true)],
      ['Fim de repetição (2 voltas)', () => alternaBarra(c, 'repetir', 2)],
      ['Casa de 1ª volta', () => alternaBarra(c, 'casa', [1])],
      ['Casa de 2ª volta', () => alternaBarra(c, 'casa', [2])],
      ['Mudança de andamento…', () => mudaAndamento(c)],
      ['Mudança de tonalidade…', () => mudaTonalidade(c)],
      ['Mudança de fórmula de compasso…', () => mudaFormula(c)],
      ['Inserir compasso antes', () => insereCompasso(c)],
      ['Inserir compasso depois', () => insereCompasso(c + 1)],
      ['Limpar compasso', () => editar(() => { for (const pt of E.p.pautas) pt.notas = pt.notas.filter(x => x.t < ini || x.t >= fim); E.sel.clear(); })],
      ['Apagar compasso', () => apagaCompasso(c), E.p.compassos <= 1]
    ];
    menuEl = document.createElement('div'); menuEl.className = 'menu-ctx';
    menuEl.innerHTML = `<div class="menu-tit">Compasso ${c + 1}</div>` + itens.map((it, i) => `<button data-i="${i}" ${it[2] ? 'disabled' : ''}>${it[0]}</button>`).join('');
    document.body.appendChild(menuEl);
    const r = menuEl.getBoundingClientRect();
    menuEl.style.left = Math.min(ev.clientX, innerWidth - r.width - 8) + 'px'; menuEl.style.top = Math.min(ev.clientY, innerHeight - r.height - 8) + 'px';
    menuEl.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const f = itens[+b.dataset.i][1]; menuFecha(); f(); });
  }
  function alternaBarra(c, campo, valor) {
    editar(() => {
      const barras = E.p.barras || [], barra = { ...barras[c] };
      if (String(barra[campo]) === String(valor)) delete barra[campo]; else barra[campo] = valor;
      E.p.barras = Array.from({ length: Math.max(barras.length, c + 1) }, (_, i) => i === c ? barra : barras[i] || null);
    });
  }
  function mudaAndamento(c) {
    const t = inicioCompasso(c), andamentos = E.p.andamentos || [];
    const atual = t === 0 ? E.p.bpm : andamentos.find(a => a.t === t)?.bpm;
    const valor = prompt('Andamento em semínimas por minuto. Deixe vazio para retirar a mudança.', atual ?? '');
    if (valor == null) return;
    const n = Number(valor);
    if (valor.trim() && (!Number.isFinite(n) || n < 20 || n > 300)) return aviso('Use um andamento entre 20 e 300.');
    editar(() => {
      E.p.andamentos = andamentos.filter(a => a.t !== t);
      if (valor.trim() && t === 0) E.p.bpm = n;
      else if (valor.trim()) E.p.andamentos.push({ t, bpm: n });
      E.p.andamentos.sort((a, b) => a.t - b.t);
    });
  }
  function mudaTonalidade(c) {
    if (c === 0) return aviso('Use Tonalidade no painel para mudar a armadura inicial.');
    const atual = E.p.mudancas?.[c]?.armadura;
    const valor = prompt('Armadura: de −7 bemóis a 7 sustenidos. Use 0 para Dó maior ou deixe vazio para retirar a mudança.', atual ?? '');
    if (valor == null) return;
    const n = Number(valor);
    if (valor.trim() && (!Number.isInteger(n) || n < -7 || n > 7)) return aviso('Use um inteiro de -7 a 7.');
    editar(() => registraMudanca(E.p, c, { armadura: valor.trim() ? n : null }));
  }
  function mudaFormula(c) {
    const p = E.p, atual = formulaDaPartitura(p, c);
    const valor = prompt('Digite a fórmula do compasso, como 3/4 ou 6/8. Deixe vazio para retirar a mudança.', atual.join('/'));
    if (valor == null) return;
    const m = /^(\d+)\/(1|2|4|8|16|32|64)$/.exec(valor.trim());
    if (valor.trim() && (!m || +m[1] < 1 || +m[1] > 32)) return aviso('Use uma fórmula como 3/4, 6/8 ou 9/8.');
    if (!c && !m) return aviso('Escolha uma fórmula para o primeiro compasso.');
    const medidas = Array.from({ length: p.compassos }, (_, i) => {
      const d = inicioCompasso(i + 1) - inicioCompasso(i);
      return d === duracaoDaFormula(p, i) ? null : d;
    });
    editar(() => {
      const formula = m ? [+m[1], +m[2]] : null;
      if (c) registraMudanca(p, c, { formula });
      else { p.formula = formula; p.comp = formula[0] * 4 / formula[1]; }
      p.medidas = medidas;
    });
  }
  function insereCompasso(c) {
    const p = E.p, ini = inicioCompasso(c), d = duracaoDaFormula(p, Math.max(0, c - 1));
    editar(() => {
      for (const pt of p.pautas) {
        for (const x of pt.notas) if (x.t >= ini) x.t += d;
        if (pt.pausasOcultas) pt.pausasOcultas = pt.pausasOcultas.flatMap(r => {
          if (r.t >= ini) return [{ t: r.t + d, fim: r.fim + d }];
          if (r.fim <= ini) return [r];
          return [{ t: r.t, fim: ini }, { t: ini + d, fim: r.fim + d }];
        });
      }
      if (p.medidas && c < p.medidas.length) p.medidas = [...p.medidas.slice(0, c), d, ...p.medidas.slice(c)];
      if (p.barras && c < p.barras.length) p.barras = [...p.barras.slice(0, c), null, ...p.barras.slice(c)];
      if (p.mudancas && c < p.mudancas.length) p.mudancas = [...p.mudancas.slice(0, c), null, ...p.mudancas.slice(c)];
      if (p.andamentos) p.andamentos = p.andamentos.map(a => a.t >= ini ? { ...a, t: a.t + d } : a);
      p.compassos++;
    });
  }
  function apagaCompasso(c) {
    const p = E.p; if (p.compassos <= 1) return;
    const ini = inicioCompasso(c), fim = inicioCompasso(c + 1), d = fim - ini;
    editar(() => {
      for (const pt of p.pautas) {
        pt.notas = pt.notas.filter(x => x.t < ini || x.t >= fim);
        for (const x of pt.notas) if (x.t >= fim) x.t -= d;
        if (pt.pausasOcultas) {
          const move = t => t < ini ? t : Math.max(ini, t - d);
          pt.pausasOcultas = pt.pausasOcultas.map(r => ({ t: move(r.t), fim: move(r.fim) })).filter(r => r.fim > r.t);
        }
      }
      if (p.medidas && c < p.medidas.length) p.medidas = p.medidas.filter((_, i) => i !== c);
      if (p.barras) p.barras = p.barras.filter((_, i) => i !== c);
      if (p.mudancas) p.mudancas = p.mudancas.filter((_, i) => i !== c);
      if (p.andamentos) p.andamentos = p.andamentos.filter(a => a.t < ini || a.t >= fim)
        .map(a => a.t >= fim ? { ...a, t: a.t - d } : a);
      p.compassos--; E.sel.clear();
      if (E.cursor.t >= inicioCompasso(p.compassos)) E.cursor.t = 0;
    });
  }

  /* =================== AÇÕES =================== */
  function apagaSel() { if (!E.sel.size) return; editar(() => { for (const pt of E.p.pautas) pt.notas = pt.notas.filter(x => !E.sel.has(x)); E.sel.clear(); }); }
  function transpoe(semis, diatonico) {
    if (!E.sel.size) return;
    editar(() => {
      for (const x of E.sel) {
        if (diatonico) { const g = grafia(x.n, x.e, tonalidade(x.t)), nat = naturalDe(g.dd + diatonico), alt = alteraArmadura(tonalidade(x.t))[nat.letra]; x.n = nat.n + alt; if (alt) x.e = alt; else delete x.e; }
        else { x.n = Math.max(12, Math.min(115, x.n + semis)); if (Math.abs(semis) === 1) x.e = semis; else delete x.e; }
      }
    });
    const x = [...E.sel][0]; if (x) soa(E.p.pautas[pautaDe(x)].inst, x.n, x.d);
  }
  function escolheFigura(d) {
    E.dur = d;
    if (d === PASSO_MIN) E.ponto = false;
    renderBarra(); mudaDuracao(); desenhaFantasma();
  }
  function alternaPonto() {
    if (E.dur === PASSO_MIN) return;
    E.ponto = !E.ponto;
    renderBarra(); mudaDuracao();
  }
  function mudaDuracao() {
    if (!E.sel.size || E.modo !== 'sel') return; // escrevendo, a figura vale pra próxima nota
    const d = durAtual();
    editar(() => {
      // a figura nova vale pro acorde inteiro; o que vier depois e ficar por baixo é empurrado pra fora
      const porPauta = new Map();
      for (const x of E.sel) { const pi = pautaDe(x); if (!porPauta.has(pi)) porPauta.set(pi, new Set()); porPauta.get(pi).add(x.t); }
      for (const [pi, ts] of porPauta) {
        const pt = E.p.pautas[pi];
        for (const t of ts) {
          const dd = d;
          pt.notas = pt.notas.filter(x => !(x.t > t && x.t < t + dd));
          for (const x of pt.notas) if (x.t === t) x.d = dd;
        }
      }
    });
  }
  function mudaAcidente(a) {
    // com notas escolhidas, altera elas; senão vale pra próxima nota escrita
    if (E.sel.size) {
      editar(() => { for (const x of E.sel) { const g = grafia(x.n, x.e, tonalidade(x.t)), nat = naturalDe(g.dd); x.n = nat.n + a; if (a) x.e = a; else delete x.e; } });
      const x = [...E.sel][0]; soa(E.p.pautas[pautaDe(x)].inst, x.n, x.d);
    } else { E.acid = E.acid === a ? null : a; renderBarra(); desenhaFantasma(); }
  }
  function copia(cortar) {
    if (!E.sel.size) return aviso('Escolha as notas primeiro (clique, Shift+clique ou arraste um retângulo).');
    const ns = [...E.sel].map(x => ({ x, pi: pautaDe(x) })), t0 = Math.min(...ns.map(q => q.x.t)), p0 = Math.min(...ns.map(q => q.pi));
    const fim = Math.max(...ns.map(q => q.x.t + q.x.d));
    E.clip = { notas: ns.map(q => ({ t: q.x.t - t0, d: q.x.d, n: q.x.n, e: q.x.e, ladoFrase: q.x.ladoFrase, letras: q.x.letras, marcas: q.x.marcas && { ...q.x.marcas }, trechos: q.x.trechos && { ...q.x.trechos }, dp: q.pi - p0 })), dur: fim - t0 };
    if (cortar) apagaSel(); else aviso(ns.length + ' nota' + (ns.length > 1 ? 's copiadas' : ' copiada') + '.');
    E.cursor = { pauta: p0, t: fim };
  }
  function colar() {
    if (!E.clip) return aviso('Nada copiado ainda (Ctrl+C).');
    const { pauta, t } = E.cursor, cl = E.clip;
    editar(() => {
      const pautas = new Set(cl.notas.map(q => pauta + q.dp).filter(pi => pi < E.p.pautas.length));
      for (const pi of pautas) E.p.pautas[pi].notas = E.p.pautas[pi].notas.filter(x => x.t < t || x.t >= t + cl.dur);
      E.sel.clear();
      for (const q of cl.notas) { const pi = pauta + q.dp; if (pi >= E.p.pautas.length) continue; const x = { t: t + q.t, d: q.d, n: q.n }; if (q.e != null) x.e = q.e; if (q.ladoFrase) x.ladoFrase = q.ladoFrase; if (q.letras) x.letras = q.letras.map(l => ({ ...l })); if (q.marcas) x.marcas = { ...q.marcas }; if (q.trechos) x.trechos = { ...q.trechos }; E.p.pautas[pi].notas.push(x); E.sel.add(x); }
      E.cursor = { pauta, t: t + cl.dur };
    });
  }
  function moveSelTempo(dir) {
    if (!E.sel.size) return;
    const g = Math.min(baseFig(durAtual()), 4), minT = Math.min(...[...E.sel].map(x => x.t));
    if (dir < 0 && minT - g < 0) return;
    editar(() => { for (const x of E.sel) x.t += dir * g; });
  }
  function pausaNoCursor() { if (E.modo !== 'esc') return; E.cursor.t += durAtual(); E.ultimaEntrada = 0; garanteCompassos(true); desenha(); }
  function voltaCursor() {
    // Backspace no modo escrever: apaga o que estiver logo antes do cursor
    const pt = E.p.pautas[E.cursor.pauta], antes = pt.notas.filter(x => x.t < E.cursor.t);
    if (!antes.length) { E.cursor.t = Math.max(0, E.cursor.t - durAtual()); desenha(); return; }
    const ult = Math.max(...antes.map(x => x.t));
    editar(() => { pt.notas = pt.notas.filter(x => x.t !== ult); E.cursor.t = ult; E.sel.clear(); });
  }
  function selecionaTudo() { E.sel = new Set(E.p.pautas.flatMap(pt => pt.notas)); acendeSel(); sincronizaPainel(); atualizaStatus(); }
  // nota por letra (A-G), na oitava mais perto da última
  function porLetra(letra) {
    const l = LETRAS.indexOf(letra); if (l < 0) return;
    let melhor = null;
    for (let o = 1; o <= 7; o++) { const dd = o * 7 + l, n = notaDe(dd); if (!melhor || Math.abs(n.n - E.ultimoN) < Math.abs(melhor.n - E.ultimoN)) melhor = n; }
    insereNoCursor(melhor.n, melhor.e, false, true);
  }
  function insereNoCursor(n, e, acordeForcado, semAcorde) {
    const agora = performance.now(), acorde = acordeForcado || (!semAcorde && agora - E.ultimaEntrada < 70);
    E.ultimaEntrada = agora;
    const t = acorde ? E.ultimoT : E.cursor.t, d = durAtual(), pi = E.cursor.pauta;
    editar(() => {
      const nota = escreve(pi, t, n, d, e);
      if (!acorde) { E.sel.clear(); E.ultimoT = t; E.cursor = { pauta: pi, t: t + nota.d }; }
      E.sel.add(nota); E.ultimoN = n;
    }, { som: [E.p.pautas[pi].inst, n, d] });
    garanteCompassos(true); rolaAte(E.cursor.t);
  }

  /* =================== TOCAR =================== */
  // Agenda as notas aos poucos (0,8 s à frente), não a peça inteira de uma vez: uma partitura grande
  // viraria milhares de sons agendados, e parar não teria como cancelar. Cada "tocar" ganha um número;
  // se parar enquanto os sons carregam, o pedido velho é ignorado.
  function planoDaPartitura(p, opcoes = {}) {
    const { inicio = 0 } = opcoes;
    const { tempo, lista } = EX.eventos(p, { ...opcoes, inicio: 0, vizinha: (n, dir) => vizinha(n, dir, tonalidade(n.t, p)) });
    if (!p.barras?.some(b => b?.repetir || b?.casa?.length)) {
      const desde = tempo.segundos(inicio), fim = lista.reduce((m, n) => Math.max(m, n.t + n.dur), desde);
      return { fim: fim - desde, posicao: dec => tempo.posicao(desde + dec),
        lista: lista.filter(n => n.x.t >= inicio).map(n => ({ ...n, t: n.t - desde })) };
    }
    const ordem = EX.ordemCompassos(p), de = ordem.indexOf(compassoDe(inicio, p)), trechos = [];
    let pos = 0;
    for (let i = Math.max(0, de); i < ordem.length; i++) {
      const c = ordem[i], ini = i === de ? inicio : inicioCompasso(c, p), fim = inicioCompasso(c + 1, p);
      const orig = tempo.segundos(ini), ate = tempo.segundos(fim), ultimo = trechos.at(-1);
      if (ultimo && ultimo.ate === orig) ultimo.ate = ate;
      else trechos.push({ orig, ate, pos });
      pos += ate - orig;
    }
    const execucao = trechos.flatMap(seg => lista.filter(x => x.t >= seg.orig && x.t < seg.ate)
      .map(x => ({ ...x, t: seg.pos + x.t - seg.orig, dur: Math.min(x.dur, seg.ate - x.t) })));
    return { lista: execucao, fim: pos, posicao(dec) {
      const s = trechos.findLast(x => x.pos <= dec) || trechos[0];
      return s ? tempo.posicao(Math.min(s.ate, s.orig + dec - s.pos)) : inicio;
    } };
  }

  let geracao = 0;
  function tocar(deOnde) {
    if (!ctx || !E.p) return;
    if (E.tocando) return parar();
    ctx.antesDeTocar && ctx.antesDeTocar();
    const { motor, A } = ctx, minha = ++geracao;
    const ini = deOnde != null ? deOnde : E.sel.size ? Math.min(...[...E.sel].map(x => x.t)) : E.cursor.t > 0 && E.cursor.t < fimNotas() ? inicioCompasso(compassoDe(E.cursor.t)) : 0;
    E.tocando = { pendente: true }; renderBarra(); ctx.aoMudarTocando && ctx.aoMudarTocando();
    Promise.all(E.p.pautas.map(pt => OV.carregaInst(A, pt.inst))).then(() => {
      if (minha !== geracao || !E.tocando) return;
      const plano = planoDaPartitura(E.p, { respeitaMudo: true, inicio: ini });
      const bus = motor.busMidi(), t0 = A.currentTime + 0.12;
      E.tocando = { ...plano, t0, bus, soando: new Set(), i: 0, timer: setInterval(agenda, 50) };
      agenda(); anima();
    });
  }
  function agenda() {
    const tk = E.tocando; if (!tk || tk.pendente) return;
    const { motor, A } = ctx, ate = A.currentTime + 0.8;
    while (tk.i < tk.lista.length) {
      const it = tk.lista[tk.i], q = tk.t0 + it.t;
      if (q > ate) break;
      tk.i++;
      if (q < A.currentTime - 0.03) continue;
      const tecnica = { pizzicato: 'pizz', tremolo: 'trem', arco: 'sus' }[it.tecnica];
      const art = tecnica || (it.curto ? 'curto' : it.op.legato || it.op.sustenta ? 'sus' : undefined);
      motor.agendarNota(it.inst, it.n, q, it.dur, it.vel, tk.bus.entrada, -4, null, art, it.op);
    }
  }
  function parar() {
    const tk = E.tocando; if (!tk) return;
    E.tocando = null; geracao++;
    if (tk.timer) clearInterval(tk.timer);
    if (tk.bus) {
      const g = tk.bus.saida.gain, t = ctx.A.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + 0.08);
      setTimeout(() => { try { tk.bus.saida.disconnect(); } catch (e) { } }, 300);
    }
    if (svg) { svg.querySelectorAll('.cabeca.soando').forEach(e => e.classList.remove('soando')); const c = svg.querySelector('.agulha'); if (c) c.remove(); }
    renderBarra(); atualizaStatus(); ctx.aoMudarTocando && ctx.aoMudarTocando();
  }
  function anima() {
    const tk = E.tocando; if (!tk || tk.pendente || !svg) return;
    const dec = ctx.A.currentTime - tk.t0;
    if (dec > tk.fim + 0.25) { parar(); return; }
    const t = tk.posicao(Math.max(0, dec)), c = Math.min(E.p.compassos - 1, compassoDe(t)), m = E.lay.porC[c], s = E.lay.sistemas[m.s];
    let ag = svg.querySelector('.agulha'); if (!ag) ag = el('rect', { class: 'agulha', width: 2, rx: 1 }, svg);
    const x = xDe(Math.min(t, inicioCompasso(E.p.compassos) - 0.01));
    ag.setAttribute('x', x); ag.setAttribute('y', s.topo + SP); ag.setAttribute('height', s.fundo - s.topo - 2 * SP);
    const soando = new Set();
    for (let k = Math.max(0, tk.i - 200); k < tk.i; k++) {
      const n = tk.lista[k];
      if (dec >= n.t && dec < n.t + n.dur) soando.add(n.x);
    }
    for (const n of new Set([...tk.soando, ...soando])) for (const e of ELS.get(n) || []) e.classList.toggle('soando', soando.has(n));
    tk.soando = soando;
    const r = folhaEl.getBoundingClientRect(), ya = (s.topo - 20) * E.zoom, yb = (s.fundo + 20) * E.zoom, topoVis = folhaEl.scrollTop, fundoVis = topoVis + r.height - 40;
    if (ya < topoVis || yb > fundoVis) folhaEl.scrollTo({ top: Math.max(0, ya - 40 + paginaOffset()), behavior: 'smooth' });
    atualizaStatus(t);
    requestAnimationFrame(anima);
  }
  const paginaOffset = () => svg ? svg.parentElement.offsetTop : 0;
  function rolaAte(t) {
    if (!E.lay || !folhaEl) return;
    const c = Math.min(E.p.compassos - 1, compassoDe(t)), m = E.lay.porC[c]; if (!m) return;
    const s = E.lay.sistemas[m.s], ya = s.topo * E.zoom + paginaOffset(), yb = s.fundo * E.zoom + paginaOffset();
    if (ya < folhaEl.scrollTop || yb > folhaEl.scrollTop + folhaEl.clientHeight) folhaEl.scrollTo({ top: Math.max(0, ya - 60), behavior: 'smooth' });
  }

  /* =================== IMPORTAR / EXPORTAR =================== */
  function deNotas(notas, { bpm = 100, titulo = 'Partitura', comp = 4 } = {}) {
    const p = nova(titulo); p.bpm = Math.round(bpm); p.comp = comp; p.pautas = [];
    const spt = 60 / bpm / 4, T = comp * 4, porInst = new Map();
    for (const x of notas) { if (!OV.INST[x.inst]) continue; if (!porInst.has(x.inst)) porInst.set(x.inst, []); porInst.get(x.inst).push(x); }
    for (const [inst, xs] of porInst) {
      const pt = { inst, clave: claveDe(inst), mudo: false, notas: [] };
      for (const x of xs) {
        const t = Math.max(0, quantiza(x.t / spt)), d = Math.max(PASSO_MIN, quantiza(x.dur / spt));
        pt.notas.push({ t, d, n: x.n });
      }
      if (pt.notas.length) pt.clave = pt.notas.reduce((s, x) => s + x.n, 0) / pt.notas.length < 58 ? 'fa' : 'sol';
      p.pautas.push(pt);
    }
    if (!p.pautas.length) p.pautas.push({ inst: 'acoustic_grand_piano', clave: 'sol', mudo: false, notas: [] });
    p.pautas.forEach(pt => { const old = E.p; E.p = p; normaliza(pt); E.p = old; });
    p.compassos = Math.max(4, Math.ceil(Math.max(...p.pautas.map(pt => pt.notas.reduce((m, x) => Math.max(m, x.t + x.d), 0))) / T));
    return p;
  }
  /* ---------- abrir MusicXML (.musicxml, .xml e .mxl compactado: MuseScore, Sibelius, Finale, Dorico) ---------- */
  // MusicXML e MuseScore compactados guardam a partitura dentro de um ZIP.
  async function lePartituraZip(buf, formato) {
    const u = new Uint8Array(buf), dv = new DataView(buf);
    let fimDir = -1; for (let i = u.length - 22; i >= Math.max(0, u.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { fimDir = i; break; }
    if (fimDir < 0) throw new Error('Esse arquivo de partitura compactado é inválido.');
    const n = dv.getUint16(fimDir + 10, true); let p = dv.getUint32(fimDir + 16, true);
    const ents = new Map();
    for (let i = 0; i < n; i++) {
      const met = dv.getUint16(p + 10, true), tam = dv.getUint32(p + 20, true), ln = dv.getUint16(p + 28, true), le = dv.getUint16(p + 30, true), lc = dv.getUint16(p + 32, true), loc = dv.getUint32(p + 42, true);
      ents.set(new TextDecoder().decode(u.subarray(p + 46, p + 46 + ln)), { met, tam, loc }); p += 46 + ln + le + lc;
    }
    const le = async nome => {
      const e = ents.get(nome); if (!e) return null;
      const ini = e.loc + 30 + dv.getUint16(e.loc + 26, true) + dv.getUint16(e.loc + 28, true), dados = u.subarray(ini, ini + e.tam);
      if (e.met === 0) return new TextDecoder().decode(dados);
      if (e.met !== 8 || typeof DecompressionStream === 'undefined') throw new Error('Não consigo descompactar esse arquivo de partitura aqui.');
      return await new Response(new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    };
    const cont = await le('META-INF/container.xml');
    const arquivos = [...ents.keys()];
    const aceita = formato === 'mscz' ? k => /\.mscx$/i.test(k) : k => /\.(musicxml|xml)$/i.test(k) && !/^META-INF\//i.test(k);
    const raizes = cont ? [...new DOMParser().parseFromString(cont, 'application/xml').getElementsByTagNameNS('*', 'rootfile')] : [];
    const indicada = raizes.map(r => r.getAttribute('full-path')).find(k => k && aceita(k) && ents.has(k));
    const alvo = indicada || arquivos.find(k => aceita(k) && (formato !== 'mscz' || !k.includes('/')));
    if (!alvo) throw new Error('Não achei a partitura dentro desse .' + formato + '.');
    return le(alvo);
  }
  const NOME_INST = [
    [/piccolo|flautim/i, 'piccolo'], [/alto flute|flute|flauta(?! doce)|fl\./i, 'flute'], [/recorder|flauta doce/i, 'recorder'], [/english horn|cor anglais|corne/i, 'english_horn'], [/oboe|oboé/i, 'oboe'],
    [/clarinet|clarinete|cl\./i, 'clarinet'], [/bassoon|fagote|fagott/i, 'bassoon'], [/horn|trompa|corno/i, 'french_horn'], [/trumpet|trompete|tromba|cornet/i, 'trumpet'],
    [/trombone|tbn/i, 'trombone'], [/tuba|euphonium/i, 'tuba'], [/timpani|tímpano|pauken/i, 'timpani'], [/glocken/i, 'glockenspiel'], [/xylo/i, 'xylophone'], [/marimba/i, 'marimba'], [/vibra/i, 'vibraphone'],
    [/tubular|chimes|sinos/i, 'tubular_bells'], [/celesta/i, 'celesta'], [/harpsichord|cravo/i, 'harpsichord'], [/organ|órgão|orgao/i, 'church_organ'], [/harp|harpa/i, 'orchestral_harp'],
    [/soprano|alto\b|contralto|tenor|baritone|barítono|bass voice|voice|voz|choir|coro|coral/i, 'choir_aahs'],
    [/viola|vla|bratsche/i, 'viola'], [/violoncell|cello|vc\.|vlc/i, 'cello'], [/contrabass|double bass|contrabaixo|kontrabass|cb\./i, 'contrabass'], [/violin|violino|vln|vl\./i, 'violin'],
    [/strings|cordas/i, 'string_ensemble_1'], [/electric bass|baixo elétrico/i, 'electric_bass_finger'], [/bass guitar|baixo/i, 'electric_bass_finger'], [/electric guitar|guitarra/i, 'electric_guitar_clean'], [/guitar|violão|violao/i, 'acoustic_guitar_nylon'],
    [/piano|keyboard|teclado/i, 'acoustic_grand_piano']
  ];
  function instDe(nome, prog) {
    const r = NOME_INST.find(([re]) => re.test(nome || ''));
    if (r && OV.INST[r[1]]) return r[1];
    if (prog) { const k = Object.keys(OV.INST).find(k => !k.startsWith('sfz_') && OV.INST[k][8] === prog - 1); if (k) return k; }
    return 'acoustic_grand_piano';
  }
  const ART_XML = { staccato: 'staccato', tenuto: 'tenuto', acento: 'accent' };
  const ORN_XML = { trilo: 'trill-mark', mordente: 'mordent' };
  const marcaXML = (x, tipo) => { x.marcas = { ...x.marcas, [EX.marcas[tipo][2]]: tipo }; };
  const trechoXML = (x, tipo, ate) => {
    if (x && ate > x.t) x.trechos = { ...x.trechos, [tipo]: ate - x.t };
  };

  function leExpressoesXML(pp) {
    const ns = pp.notas.sort((a, b) => a.t - b.t || a.n - b.n);
    const abertas = new Map();
    for (const { t, tipo, numero } of pp.direcoes.sort((a, b) => a.t - b.t)) {
      if (Object.hasOwn(EX.marcas, tipo)) {
        const n = ns.find(x => x.t >= t);
        if (n) marcaXML(n, tipo);
      } else if (Object.hasOwn(EX.trechos, tipo)) {
        const n = ns.find(x => x.t >= t);
        if (n) abertas.set(numero, { n, tipo });
      } else {
        const r = abertas.get(numero);
        if (r) { trechoXML(r.n, r.tipo, t); abertas.delete(numero); }
      }
    }
    for (const { n, tipo } of abertas.values()) {
      if (ns.length) trechoXML(n, tipo, ns.at(-1).t + ns.at(-1).d);
    }
    const frases = new Map();
    for (const n of ns) {
      for (const [tipo, numero, lado] of n.slurs || []) {
        const chave = n.v + ':' + numero;
        if (tipo === 'start') frases.set(chave, { nota: n, lado });
        if (tipo === 'stop') {
          const aberta = frases.get(chave);
          if (aberta) {
            trechoXML(aberta.nota, 'frase', n.t + n.d);
            if (aberta.lado === 'above' || aberta.lado === 'below') aberta.nota.ladoFrase = aberta.lado;
          }
          frases.delete(chave);
        }
      }
      delete n.slurs;
    }
  }

  function leCasas(texto) {
    return [...new Set((texto.match(/\d+/g) || []).map(Number).filter(n => n >= 1 && n <= 8))];
  }
  function marcaBarra(p, c, campos) {
    if (!Number.isInteger(c) || c < 0 || c >= 100000 || !Object.keys(campos).length) return;
    p.barras ||= [];
    p.barras[c] = { ...p.barras[c], ...campos };
  }
  function registraMudanca(p, c, campos) {
    const ls = p.mudancas || [];
    p.mudancas = Array.from({ length: Math.max(ls.length, c + 1) }, (_, i) =>
      i === c ? { ...ls[i], ...campos } : ls[i] || null);
  }
  function guardaAndamentos(p, mapa) {
    const eventos = [...mapa.entries()].sort(([a], [b]) => a - b);
    const primeiro = eventos[0]?.[1];
    const alteracoes = eventos.filter(([t], i) => t > 0 && (i > 0 || primeiro !== p.bpm))
      .filter(([, bpm], i, l) => bpm !== (i ? l[i - 1][1] : p.bpm));
    if (alteracoes.length) p.andamentos = alteracoes.map(([t, bpm]) => ({ t, bpm }));
  }
  const ANDAMENTO_XML = s => `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${s.bpm}</per-minute></metronome></direction-type>${s.offset ? `<offset>${s.offset}</offset>` : ''}<sound tempo="${s.bpm}"/></direction>`;

  async function deMusicXML(entrada, nomeArq = 'Partitura') {
    const texto = typeof entrada === 'string' ? entrada : (new Uint8Array(entrada.slice(0, 2))[0] === 0x50 ? await lePartituraZip(entrada, 'mxl') : new TextDecoder().decode(entrada));
    const doc = new DOMParser().parseFromString(texto, 'application/xml');
    if (doc.querySelector('parsererror')) throw new Error('Esse arquivo não é um MusicXML válido.');
    const raiz = doc.documentElement;
    if (raiz.nodeName === 'score-timewise') throw new Error('Essa partitura está no formato "timewise", que quase ninguém usa. Exporte de novo como MusicXML normal.');
    if (raiz.nodeName !== 'score-partwise') throw new Error('Esse arquivo não é um MusicXML.');
    const filho = (el, nome) => el && [...el.children].find(c => c.nodeName === nome);
    const txt = (el, sel) => { const e = el && el.querySelector(sel); return e ? e.textContent.trim() : ''; };
    const p = nova(txt(raiz, 'work > work-title') || txt(raiz, 'movement-title') || nomeArq.replace(/\.(musicxml|mxl|xml)$/i, ''));
    p.autor = txt(raiz, 'identification > creator[type="composer"]'); p.pautas = [];
    const info = new Map();
    for (const sp of raiz.querySelectorAll('part-list > score-part')) info.set(sp.getAttribute('id'), { nome: txt(sp, 'part-name') + ' ' + txt(sp, 'instrument-name'), prog: +txt(sp, 'midi-program') || 0 });
    const pautasImportadas = [];
    let compDef = null, armDef = null, bpm = null;
    const comprimentos = [], andamentos = new Map();
    for (const parte of raiz.querySelectorAll(':scope > part')) {
      const inf = info.get(parte.getAttribute('id')) || { nome: '', prog: 0 }, inst = instDe(inf.nome, inf.prog);
      const pautas = new Map(); // staff -> { notas, clave }
      const pautaDe = st => { if (!pautas.has(st)) pautas.set(st, { notas: [], clave: null, direcoes: [], pausas: [] }); return pautas.get(st); };
      let div = 1, transp = 0, base = 0, nominal = null, casa;
      [...parte.children].filter(c => c.nodeName === 'measure').forEach((med, mi) => {
        let pos = 0, maxPos = 0, ultIni = 0;
        const notasDoComp = [], direcoes = [], pausasOcultas = [], gracas = new Map();
        const barras = {};
        for (const barra of med.querySelectorAll(':scope > barline')) {
          const repeticao = filho(barra, 'repeat'), ending = filho(barra, 'ending');
          if (repeticao?.getAttribute('direction') === 'forward') barras.inicio = true;
          if (repeticao?.getAttribute('direction') === 'backward') barras.repetir = Math.max(2, Math.min(8, +repeticao.getAttribute('times') || 2));
          if (ending?.getAttribute('type') === 'start') casa = leCasas(ending.getAttribute('number') || '');
        }
        if (casa?.length) barras.casa = casa;
        if (med.querySelector(':scope > barline > ending[type="stop"], :scope > barline > ending[type="discontinue"]')) casa = undefined;
        marcaBarra(p, mi, barras);
        for (const el of med.children) {
          if (el.nodeName === 'attributes') {
            const d = +txt(el, 'divisions'); if (d) div = d;
            const fifths = txt(el, 'key > fifths');
            if (fifths !== '') {
              const arm = Math.max(-7, Math.min(7, +fifths));
              if (mi === 0 && armDef == null) armDef = arm;
              else if (mi > 0 && Number.isFinite(arm) && p.mudancas?.[mi]?.armadura == null) registraMudanca(p, mi, { armadura: arm });
            }
            const bt = +txt(el, 'time > beats'), bty = +txt(el, 'time > beat-type');
            if (bt > 0 && bty > 0) {
              nominal = bt * 16 / bty;
              if (compDef == null) { compDef = nominal / 4; p.formula = [bt, bty]; }
              else if (mi > 0 && !p.mudancas?.[mi]?.formula) registraMudanca(p, mi, { formula: [bt, bty] });
            }
            const ch = el.querySelector('transpose'); if (ch) transp = (+txt(ch, 'chromatic') || 0) + 12 * (+txt(ch, 'octave-change') || 0);
            for (const cl of el.querySelectorAll('clef')) { const st = +cl.getAttribute('number') || 1, sg = txt(cl, 'sign'); if (sg === 'G' || sg === 'F') { const pp = pautaDe(st); if (!pp.clave) pp.clave = sg === 'G' ? 'sol' : 'fa'; } }
          } else if (el.nodeName === 'backup') pos -= (+txt(el, 'duration') || 0) * 4 / div;
          else if (el.nodeName === 'forward') { pos += (+txt(el, 'duration') || 0) * 4 / div; maxPos = Math.max(maxPos, pos); }
          else if (el.nodeName === 'direction' || el.nodeName === 'sound') {
            const so = el.nodeName === 'sound' ? el : el.querySelector('sound');
            const tp = so && +so.getAttribute('tempo');
            const pm = +txt(el, 'metronome > per-minute'), un = txt(el, 'metronome > beat-unit');
            const andamento = tp || pm * ({ half: 2, eighth: 0.5, whole: 4 }[un] || 1) * (el.querySelector('metronome > beat-unit-dot') ? 1.5 : 1);
            if (Number.isFinite(andamento) && andamento > 0) {
              const ponto = base + quantiza(pos + (+txt(el, ':scope > offset') || 0) * 4 / div);
              if (!andamentos.has(ponto)) andamentos.set(ponto, andamento);
              if (ponto === 0 && bpm == null) bpm = andamento;
            }
            if (el.nodeName === 'direction') {
              const dinamica = el.querySelector('direction-type > dynamics')?.firstElementChild?.localName;
              const wedge = el.querySelector('direction-type > wedge');
              const palavras = txt(el, 'direction-type > words');
              const tipo = Object.hasOwn(EX.velocidades, dinamica) || dinamica === 'sfz' ? dinamica
                : wedge ? ({ crescendo: 'crescendo', diminuendo: 'diminuendo', stop: 'stop' })[wedge.getAttribute('type')]
                : /^(rit\.|ritardando)$/i.test(palavras) ? 'ritardando'
                : /^(accel\.|accelerando)$/i.test(palavras) ? 'accelerando'
                : /^a tempo$/i.test(palavras) ? 'stop' : null;
              if (tipo) direcoes.push({ tipo, numero: wedge ? 'w' + (wedge.getAttribute('number') || '1') : 'tempo',
                pos: pos + (+txt(el, ':scope > offset') || 0) * 4 / div, pp: pautaDe(+txt(el, ':scope > staff') || 1) });
            }

          } else if (el.nodeName === 'note') {
            const voz = txt(el, ':scope > voice') || '1', st = +txt(el, ':scope > staff') || 1;
            const graca = filho(el, 'grace'), chaveGraca = st + ':' + voz;
            if (filho(el, 'cue')) continue;
            const dur = (+txt(el, ':scope > duration') || 0) * 4 / div, acorde = !!filho(el, 'chord');
            const ini = acorde ? ultIni : pos;
            if (!graca && !acorde) { ultIni = pos; pos += dur; maxPos = Math.max(maxPos, pos); }
            const pit = filho(el, 'pitch');
            if (!pit) {
              if (filho(el, 'rest') && el.getAttribute('print-object') === 'no') pausasOcultas.push({ pp: pautaDe(st), ini, dur, v: voz });
              continue;
            }
            const step = txt(pit, 'step'), alter = Math.round(+txt(pit, 'alter') || 0), oit = +txt(pit, 'octave');
            const n = (oit + 1) * 12 + { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[step] + alter + transp;
            if (graca) {
              if (graca.getAttribute('slash') !== 'yes') {
                const notas = gracas.get(chaveGraca + ':' + pos) || [];
                notas.push(n); gracas.set(chaveGraca + ':' + pos, notas);
              }
              continue;
            }
            const pp = pautaDe(st), marcas = {};
            for (const grupo of [ART_XML, ORN_XML]) for (const [tipo, tag] of Object.entries(grupo)) {
              if (el.querySelector('notations ' + tag)) marcas[EX.marcas[tipo][2]] = tipo;
            }
            if (el.querySelector('notations breath-mark')) marcas.respiracao = 'respiracao';
            if (el.querySelector('notations tremolo')) marcas.tecnica = 'tremolo';
            const som = el.querySelector(':scope > play > other-play[type="tecnica"]')?.textContent;
            if (som === 'arco' || som === 'pizzicato') marcas.tecnica = som;
            const letras = [...el.querySelectorAll(':scope > lyric')].map((l, i) => ({
              estrofe: +l.getAttribute('number') || i + 1, texto: [...l.querySelectorAll(':scope > text')].map(x => x.textContent).join(' '),
              silaba: txt(l, 'syllabic') || 'single'
            })).filter(l => l.texto);
            if (el.querySelector('notations > fermata')) marcas.pausa = 'fermata';
            const notasGraca = gracas.get(chaveGraca + ':' + ini);
            if (notasGraca?.includes(vizinha({ n, e: Math.sign(alter) || undefined }, 1, armDef || 0))) marcas.ornamento ||= 'apogiatura';
            const slurs = [...el.querySelectorAll('notations > slur')].map(s => [s.getAttribute('type'), s.getAttribute('number') || '1', s.getAttribute('placement')]);
            const ties = [...el.querySelectorAll(':scope > tie')].map(t => t.getAttribute('type'));
            notasDoComp.push({ pp, ini, dur, n, alter, st, ties, voz, marcas, slurs, letras });
          }
        }
        const padrao = nominal || (compDef || 4) * 4;
        const tamanho = med.getAttribute('implicit') === 'yes' && maxPos > 0
          ? quantiza(maxPos) : quantiza(Math.max(padrao, maxPos));
        comprimentos[mi] ??= tamanho || padrao;
        for (const r of pausasOcultas) r.pp.pausas.push({ t: base + quantiza(r.ini), fim: base + quantiza(r.ini + r.dur), v: r.v });
        for (const d of direcoes) d.pp.direcoes.push({ t: base + quantiza(d.pos), tipo: d.tipo, numero: d.numero });
        for (const x of notasDoComp) {
          const t = base + quantiza(x.ini), d = Math.max(PASSO_MIN, base + quantiza(x.ini + x.dur) - t);
          const nota = { t, d, n: Math.max(0, Math.min(127, x.n)), v: x.voz,
            ligaInicio: x.ties.includes('start'), ligaFim: x.ties.includes('stop') };
          if (x.alter) nota.e = x.alter > 0 ? 1 : -1;
          if (Object.keys(x.marcas).length) nota.marcas = x.marcas;
          if (x.slurs.length) nota.slurs = x.slurs;
          if (x.letras.length) nota.letras = x.letras;
          x.pp.notas.push(nota);
        }
        base += comprimentos[mi];
      });
      for (const st of [...pautas.keys()].sort((a, b) => a - b)) pautasImportadas.push({ ...pautas.get(st), inst });
    }
    guardaCompassosImportados(p, comprimentos, compDef || 4);
    montaPartitura(p, pautasImportadas, { comp: compDef, armadura: armDef, bpm, compassos: comprimentos.length });
    guardaAndamentos(p, andamentos);
    return p;
  }

  function juntaLigaduras(eventos) {
    const abertas = new Map(), notas = [];
    for (const x of eventos.sort((a, b) => a.t - b.t || a.n - b.n)) {
      const { ligaInicio, ligaFim, ligaAntiga, ...nota } = x, chave = nota.v + ':' + nota.n;
      const ab = abertas.get(chave);
      if (ab && (ligaFim || ab.antiga) && Math.abs(ab.nota.t + ab.nota.d - nota.t) <= PASSO_MIN) {
        const anterior = ab.nota;
        anterior.d = nota.t + nota.d - anterior.t;
        if (nota.marcas) anterior.marcas = { ...anterior.marcas, ...nota.marcas };
        if (nota.letras?.length && !anterior.letras?.length) anterior.letras = nota.letras;
        if (nota.slurs) anterior.slurs = [...(anterior.slurs || []), ...nota.slurs];
        if (ligaInicio) ab.antiga = ligaAntiga; else abertas.delete(chave);
      } else {
        notas.push(nota);
        if (ligaInicio) abertas.set(chave, { nota, antiga: ligaAntiga }); else abertas.delete(chave);
      }
    }
    return notas;
  }

  function guardaCompassosImportados(p, comprimentos, comp) {
    const ls = comprimentos.map((d, c) => {
      const formula = mudancaNoCompasso(p, c, 'formula') || p.formula;
      const nominal = formula ? formula[0] * 16 / formula[1] : comp * 4;
      return d === nominal || d < PASSO_MIN ? null : d;
    });
    while (ls.length && ls.at(-1) === null) ls.pop();
    if (ls.length) p.medidas = ls;
  }

  function montaPartitura(p, pautas, { comp, armadura, bpm, compassos }) {
    p.comp = comp || 4; p.armadura = armadura || 0;
    p.bpm = Math.round(Math.max(20, Math.min(300, bpm || 100)) * 100) / 100;
    // Uma pauta do editor comporta acordes e notas sucessivas. Vozes sobrepostas ganham pautas próprias.
    const cabe = ns => {
      const l = [...ns].sort((a, b) => a.t - b.t);
      return l.every((x, i) => !l[i + 1] || l[i + 1].t >= x.t + x.d || (l[i + 1].t === x.t && l[i + 1].d === x.d));
    };
    for (const pp of pautas) {
      const notas = juntaLigaduras(pp.notas);
      if (!notas.length) continue;
      leExpressoesXML({ notas, direcoes: pp.direcoes || [] });
      const vozes = new Map();
      for (const x of notas) {
        if (!vozes.has(x.v)) vozes.set(x.v, []);
        vozes.get(x.v).push(x); delete x.v;
      }
      const grupos = [];
      for (const [v, ns] of vozes) {
        const grupo = grupos.find(g => cabe(g.ns.concat(ns)));
        if (grupo) { grupo.ns.push(...ns); grupo.vozes.add(v); }
        else grupos.push({ ns, vozes: new Set([v]) });
      }
      for (const { ns, vozes } of grupos) {
        const media = ns.reduce((s, x) => s + x.n, 0) / ns.length;
        const clave = pp.clave && grupos.length === 1 ? pp.clave : (media < 58 ? 'fa' : pp.clave || 'sol');
        const pt = { inst: pp.inst, clave, mudo: false, notas: ns };
        normaliza(pt);
        const pausas = (pp.pausas || []).filter(r => vozes.has(r.v) && r.fim > r.t);
        if (pp.pausasDeVoz && grupos.length > 1) {
          // Quando uma voz ganha pauta própria, seus trechos inativos não criam pausas escritas.
          const visiveis = pausas.filter(r => r.visivel);
          const ocupacao = pt.notas.map(x => ({ t: x.t, fim: x.t + x.d })).concat(visiveis);
          let pos = 0;
          const ocultas = [];
          for (const r of ocupacao.sort((a, b) => a.t - b.t)) {
            if (r.t > pos) ocultas.push({ t: pos, fim: r.t });
            pos = Math.max(pos, r.fim);
          }
          const fim = inicioCompasso(compassos, p);
          if (fim > pos) ocultas.push({ t: pos, fim });
          if (ocultas.length) pt.pausasOcultas = ocultas;
        } else {
          const unidas = [];
          for (const { t, fim } of pausas.filter(r => !r.visivel).sort((a, b) => a.t - b.t)) {
            const ultima = unidas.at(-1);
            if (ultima && t <= ultima.fim) ultima.fim = Math.max(ultima.fim, fim);
            else unidas.push({ t, fim });
          }
          if (unidas.length) pt.pausasOcultas = unidas;
        }
        p.pautas.push(pt);
      }
    }
    if (!p.pautas.length) throw new Error('Não achei nenhuma nota com altura nessa partitura (só percussão?).');
    const fim = p.pautas.reduce((f, pt) => pt.notas.reduce((m, x) => Math.max(m, x.t + x.d), f), 0);
    p.compassos = Math.max(compassos, fim > 0 ? compassoDe(fim - PASSO_MIN, p) + 1 : 1);
    return p;
  }

  // MuseScore guarda alturas de concerto e durações em frações de semibreve.
  const FIG_MUSESCORE = {
    long: 16, longa: 16, breve: 8, whole: 4, half: 2, quarter: 1, eighth: 0.5,
    '16th': 1 / 4, '32nd': 1 / 8, '64th': 1 / 16, '128th': 1 / 32, '256th': 1 / 64
  };
  const filhoXML = (el, nome) => el && [...el.children].find(c => c.localName === nome);
  const textoXML = (el, nome) => filhoXML(el, nome)?.textContent.trim() || '';
  const numeroXML = (el, nome) => {
    const valor = textoXML(el, nome);
    return valor ? Number(valor) : NaN;
  };
  function fracaoMuseScore(s) {
    const m = /^(-?\d+)\s*\/\s*(\d+)$/.exec(s);
    return m && +m[2] ? +m[1] / +m[2] : null;
  }
  function formulaMuseScore(el) {
    const n = numeroXML(el, 'sigN'), d = numeroXML(el, 'sigD');
    return n > 0 && d > 0 ? n * 4 / d : null;
  }
  function duracaoMuseScore(el, div, medida, proporcao) {
    const tipo = textoXML(el, 'durationType');
    const explicita = fracaoMuseScore(textoXML(el, 'duration'));
    if (tipo === 'measure') return explicita > 0 ? explicita * 4 * div : medida;
    const dur = explicita > 0 ? explicita * 4 : FIG_MUSESCORE[tipo];
    const pontos = Math.max(0, Math.min(4, numeroXML(el, 'dots') || 0));
    return dur > 0 ? dur * (2 - 2 ** -pontos) * div * proporcao : 0;
  }
  const claveMuseScore = s => /^G/i.test(s) ? 'sol' : /^F/i.test(s) ? 'fa' : null;

  async function deMuseScore(entrada, nomeArq = 'Partitura') {
    const texto = typeof entrada === 'string' ? entrada
      : new Uint8Array(entrada, 0, Math.min(2, entrada.byteLength))[0] === 0x50
        ? await lePartituraZip(entrada, 'mscz') : new TextDecoder().decode(entrada);
    const doc = new DOMParser().parseFromString(texto, 'application/xml'), raiz = doc.documentElement;
    const score = filhoXML(raiz, 'Score');
    if (doc.querySelector('parsererror') || raiz.localName !== 'museScore' || !score) {
      throw new Error('Esse arquivo não é uma partitura MuseScore válida.');
    }
    const versao = raiz.getAttribute('version') || '';
    const legado = /^2(?:\.|$)/.test(versao);
    if (/^1(?:\.|$)/.test(versao)) throw new Error('Partituras do MuseScore 1 precisam ser convertidas para MusicXML.');
    const meta = nome => score.querySelector(`:scope > metaTag[name="${nome}"]`)?.textContent.trim();
    const textos = [...score.querySelectorAll(':scope > Staff > VBox > Text')];
    const textoVbox = estilo => textoXML(textos.find(el => textoXML(el, 'style').toLowerCase() === estilo), 'text');
    const p = nova(meta('workTitle') || textoVbox('title') || nomeArq.replace(/\.msc[zx]$/i, ''));
    p.autor = meta('composer') || textoVbox('composer'); p.pautas = [];
    const divisao = numeroXML(score, 'Division') || numeroXML(raiz, 'Division');
    const div = Number.isFinite(divisao) && divisao > 0 ? divisao : 480;
    const partes = new Map(), pautas = [...score.querySelectorAll(':scope > Staff')];
    for (const parte of score.querySelectorAll(':scope > Part')) {
      const instrumento = filhoXML(parte, 'Instrument');
      const id = textoXML(instrumento, 'instrumentId');
      const nome = [textoXML(parte, 'trackName'), textoXML(instrumento, 'longName')].join(' ');
      const programa = instrumento?.querySelector('Channel > program')?.getAttribute('value');
      const prog = programa != null && /^\d+$/.test(programa) ? +programa + 1 : undefined;
      const inst = instDe(id ? id.split('.').at(-1) + ' ' + nome : nome, prog);
      for (const st of parte.querySelectorAll(':scope > Staff')) partes.set(st.getAttribute('id'), {
        inst, clave: claveMuseScore(textoXML(st, 'defaultClef')),
        percussao: st.querySelector('StaffType[group="percussion"]') !== null
      });
    }
    const primeiraFormula = [...score.querySelectorAll(':scope > Staff > Measure TimeSig')].find(formulaMuseScore);
    const comp = formulaMuseScore(primeiraFormula) || 4;
    if (primeiraFormula) p.formula = [numeroXML(primeiraFormula, 'sigN'), numeroXML(primeiraFormula, 'sigD')];
    const claves = [...score.querySelectorAll(':scope > Staff > Measure KeySig')];
    const armadura = claves.map(el => textoXML(el, 'accidental') ? numeroXML(el, 'accidental') : numeroXML(el, 'concertKey'))
      .find(k => Number.isInteger(k) && k >= -7 && k <= 7);
    const andamentos = new Map();
    // A duração de um compasso é comum às pautas, mesmo quando a indicação aparece em uma só.
    const medidas = pautas.map(st => [...st.querySelectorAll(':scope > Measure')]);
    const total = medidas.reduce((n, m) => Math.max(n, m.length), 0);
    const tempos = [];
    let formula = comp, base = 0;
    for (let i = 0; i < total; i++) {
      const mesmo = medidas.map(m => m[i]).filter(Boolean);
      const sig = mesmo.map(m => m.querySelector('TimeSig')).find(formulaMuseScore);
      formula = formulaMuseScore(sig) || formula;
      if (i > 0 && sig) registraMudanca(p, i, { formula: [numeroXML(sig, 'sigN'), numeroXML(sig, 'sigD')] });
      const key = mesmo.map(m => m.querySelector('KeySig')).find(Boolean);
      if (i > 0 && key) {
        const k = textoXML(key, 'accidental') ? numeroXML(key, 'accidental') : numeroXML(key, 'concertKey');
        if (Number.isInteger(k) && k >= -7 && k <= 7) registraMudanca(p, i, { armadura: k });
      }
      const len = mesmo.map(m => fracaoMuseScore(m.getAttribute('len') || '')).find(v => v > 0);
      const tamanho = (len ? len * 4 : formula) * div;
      tempos.push({ t: base, tamanho });
      base += tamanho;
    }
    const emPassos = t => quantiza(t * 4 / div);
    guardaCompassosImportados(p, tempos.map(m => emPassos(m.t + m.tamanho) - emPassos(m.t)), comp);
    // Repetições podem ser duplicadas entre pautas. A primeira pauta que as contém define o percurso.
    const mapaBarras = medidas.find(ms => ms.some(m => m.querySelector('startRepeat, endRepeat, Volta, Spanner[type="Volta"]'))) || [];
    const casasAbertas = new Map();
    for (const [mi, med] of mapaBarras.entries()) {
      const inicio = med.querySelector('startRepeat'), repetir = med.querySelector('endRepeat');
      if (inicio) marcaBarra(p, mi, { inicio: true });
      if (repetir) marcaBarra(p, mi, { repetir: Math.max(2, Math.min(8, Number(repetir.textContent) || 2)) });
      for (const fim of med.querySelectorAll('endSpanner[id]')) {
        const anterior = casasAbertas.get(fim.getAttribute('id'));
        if (anterior) {
          for (let c = anterior.c; c < mi; c++) marcaBarra(p, c, { casa: anterior.casa });
          casasAbertas.delete(fim.getAttribute('id'));
        }
      }
      for (const volta of med.querySelectorAll('Volta, Spanner[type="Volta"]')) {
        const casa = leCasas(volta.querySelector('endings')?.textContent || '');
        if (!casa.length) continue;
        marcaBarra(p, mi, { casa });
        if (volta.hasAttribute('id')) casasAbertas.set(volta.getAttribute('id'), { c: mi, casa });
        const tamanho = +volta.querySelector('next > location > measures')?.textContent || 0;
        for (let c = mi + 1; c < Math.min(total, mi + tamanho); c++) marcaBarra(p, c, { casa });
      }
    }
    const importadas = [];
    for (const [si, st] of pautas.entries()) {
      const info = partes.get(st.getAttribute('id')) || { inst: 'acoustic_grand_piano' };
      if (info.percussao || st.querySelector(':scope > StaffType[group="percussion"]')) continue;
      const pp = { inst: info.inst, clave: null, notas: [], pausas: [], pausasDeVoz: true };
      for (const [mi, med] of medidas[si].entries()) {
        const { t: inicio, tamanho } = tempos[mi];
        const vozes = [...med.querySelectorAll(':scope > voice')];
        if (legado && !vozes.length) vozes.push(med);
        for (const [iv, voz] of vozes.entries()) {
          let pos = inicio, dinamica, tecnica;
          const tuplet = [], tupletLegado = new Map(), ultimas = new Map();
          for (const el of voz.children) {
            const trilha = numeroXML(el, 'track');
            const v = legado && Number.isFinite(trilha) ? trilha % 4 : iv;
            switch (el.localName) {
              case 'Clef':
                pp.clave ||= claveMuseScore(textoXML(el, 'concertClefType') || textoXML(el, 'transposingClefType'));
                break;
              case 'Tempo': {
                const bpm = numeroXML(el, 'tempo') * 60, t = emPassos(pos);
                if (Number.isFinite(bpm) && bpm > 0 && !andamentos.has(t)) andamentos.set(t, bpm);
                break;
              }
              case 'Breath': {
                const n = ultimas.get(v);
                if (n) marcaXML(n, 'respiracao');
                break;
              }
              case 'StaffText':
              case 'SystemText': {
                const tipo = textoXML(el, 'text').toLowerCase().replace(/\.$/, '');
                if (/^pizz(?:icato)?$/.test(tipo)) tecnica = 'pizzicato';
                else if (tipo === 'arco') tecnica = 'arco';
                break;
              }
              case 'Dynamic': {
                const tipo = textoXML(el, 'subtype');
                if (Object.hasOwn(EX.velocidades, tipo)) dinamica = tipo;
                break;
              }
              case 'tick': {
                const tick = Number(el.textContent.trim());
                if (legado && Number.isFinite(tick) && tick >= 0) pos = tick;
                break;
              }
              case 'location': {
                const avanco = fracaoMuseScore(textoXML(el, 'fractions'));
                if (avanco != null) pos += avanco * 4 * div;
                break;
              }
              case 'Tuplet': {
                const normal = numeroXML(el, 'normalNotes'), atual = numeroXML(el, 'actualNotes');
                const proporcao = normal > 0 && atual > 0 ? normal / atual : 1;
                if (legado && el.hasAttribute('id')) tupletLegado.set(el.getAttribute('id'), proporcao);
                else tuplet.push(proporcao);
                break;
              }
              case 'endTuplet':
                tuplet.pop();
                break;
              case 'Chord':
              case 'Rest': {
                if (el.localName === 'Chord' && [...el.children].some(c => /^(?:acciaccatura|appoggiatura|grace)/i.test(c.localName))) break;
                const proporcao = tupletLegado.get(textoXML(el, 'Tuplet')) || tuplet.reduce((a, b) => a * b, 1);
                const ticks = duracaoMuseScore(el, div, tamanho, proporcao);
                if (!ticks) break;
                const t = emPassos(pos), d = Math.max(PASSO_MIN, emPassos(pos + ticks) - t);
                if (el.localName === 'Rest') pp.pausas.push({ t, fim: t + d, v, visivel: textoXML(el, 'visible') !== '0' });
                const letras = [...el.querySelectorAll(':scope > Lyrics')].map(l => ({
                  estrofe: (+textoXML(l, 'no') || 0) + 1, texto: textoXML(l, 'text'),
                  silaba: textoXML(l, 'syllabic') || 'single'
                })).filter(l => l.texto);
                const articulacoes = [...el.querySelectorAll(':scope > Articulation > subtype')].map(a => a.textContent.trim());
                let primeira = true;
                if (el.localName === 'Chord') for (const no of el.querySelectorAll(':scope > Note')) {
                  const n = numeroXML(no, 'pitch'), tpc = numeroXML(no, 'tpc');
                  if (!Number.isInteger(n) || n < 0 || n > 127) continue;
                  const spanners = [...no.querySelectorAll(':scope > Spanner[type="Tie"]')];
                  const ligaAntiga = !!filhoXML(no, 'Tie');
                  const nota = { t, d, n, v, ligaAntiga,
                    ligaInicio: ligaAntiga || spanners.some(s => filhoXML(s, 'next')),
                    ligaFim: spanners.some(s => filhoXML(s, 'prev')) };
                  if (Number.isFinite(tpc) && (tpc < 13 || tpc > 19)) nota.e = tpc < 13 ? -1 : 1;
                  if (articulacoes.some(a => /fermata/i.test(a))) marcaXML(nota, 'fermata');
                  if (articulacoes.some(a => /staccato/i.test(a))) marcaXML(nota, 'staccato');
                  if (articulacoes.some(a => /tenuto/i.test(a))) marcaXML(nota, 'tenuto');
                  if (filhoXML(el, 'Tremolo') || filhoXML(el, 'TremoloSingleChord')) marcaXML(nota, 'tremolo');
                  if (dinamica) { marcaXML(nota, dinamica); dinamica = undefined; }
                  if (primeira) {
                    if (letras.length) nota.letras = letras;
                    if (tecnica) { marcaXML(nota, tecnica); tecnica = undefined; }
                    ultimas.set(v, nota);
                    primeira = false;
                  }
                  pp.notas.push(nota);
                }
                pos += ticks;
                break;
              }
            }
          }
        }
      }
      pp.clave ||= info.clave;
      importadas.push(pp);
    }
    montaPartitura(p, importadas, { comp, armadura, bpm: andamentos.get(0), compassos: tempos.length });
    guardaAndamentos(p, andamentos);
    return p;
  }

  const paraNotas = p => planoDaPartitura(p, { exportando: true }).lista
    .map(({ inst, n, t, dur, vel }) => ({ inst, n, t, dur, vel }));
  function expressoesDaPautaXML(pt) {
    const direcoes = [], slurs = new Map();
    for (const n of pt.notas) {
      for (const cat of ['dinamica', 'ataque']) {
        const tipo = n.marcas?.[cat];
        if (Object.hasOwn(EX.velocidades, tipo) || tipo === 'sfz') {
          const xml = `<dynamics><${tipo}/></dynamics>`;
          if (!direcoes.some(d => d.t === n.t && d.xml === xml)) direcoes.push({ t: n.t, xml });
        }
      }
    }
    EX.porCategoria(pt, 'volume').forEach((r, i) => {
      const numero = i + 1;
      direcoes.push({ t: r.t, xml: `<wedge type="${r.tipo}" number="${numero}"/>` },
        { t: r.fim, xml: `<wedge type="stop" number="${numero}"/>` });
    });
    for (const r of EX.porCategoria(pt, 'andamento')) {
      direcoes.push({ t: r.t, xml: `<words>${EX.trechos[r.tipo][1]}</words>` },
        { t: r.fim, xml: '<words>a tempo</words>' });
    }
    EX.porCategoria(pt, 'frase').forEach((r, i) => {
      const inicio = pt.notas.find(n => n.t === r.t);
      const fim = pt.notas.findLast(n => n.t < r.fim && n.t > r.t);
      if (!inicio || !fim) return;
      for (const [n, tipo] of [[inicio, 'start'], [fim, 'stop']]) {
        const f = slurs.get(n) || {};
        const origem = pt.notas.find(n => n.t === r.t && n.trechos?.frase === r.fim - r.t);
        const lado = origem?.ladoFrase;
        const placement = tipo === 'start' && (lado === 'above' || lado === 'below') ? ` placement="${lado}"` : '';
        f[tipo] = (f[tipo] || '') + `<slur type="${tipo}" number="${i + 1}"${placement}/>`;
        slurs.set(n, f);
      }
    });
    return { direcoes: direcoes.sort((a, b) => a.t - b.t), slurs };
  }

  function musicXML(p) {
    const e = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    let partes = '', lista = '';
    p.pautas.forEach((pt, pi) => {
      lista += `<score-part id="P${pi + 1}"><part-name>${e(OV.nomeInst(pt.inst))}</part-name><score-instrument id="P${pi + 1}-I1"><instrument-name>${e(OV.nomeInst(pt.inst))}</instrument-name></score-instrument><midi-instrument id="P${pi + 1}-I1"><midi-channel>${pi >= 9 ? pi + 2 : pi + 1}</midi-channel><midi-program>${((OV.INST[pt.inst] || [])[8] || 0) + 1}</midi-program></midi-instrument></score-part>`;
      let medidas = '';
      const { direcoes, slurs } = expressoesDaPautaXML(pt);
      const old = E.p; E.p = p;
      for (let c = 0; c < p.compassos; c++) {
        const ini = inicioCompasso(c), fim = inicioCompasso(c + 1), ac = acidentesDe(pt, c);
        const [tempos, unidade] = formulaDaPartitura(p, c), k = tonalidade(ini, p), mudanca = p.mudancas?.[c];
        const irregular = fim - ini !== tempos * 16 / unidade;
        let m = `<measure number="${c + 1}"${irregular ? ' implicit="yes"' : ''}>`;
        if (c === 0) m += `<attributes><divisions>${DIVISOES_XML}</divisions><key><fifths>${k}</fifths></key><time><beats>${tempos}</beats><beat-type>${unidade}</beat-type></time><clef><sign>${pt.clave === 'sol' ? 'G' : 'F'}</sign><line>${pt.clave === 'sol' ? 2 : 4}</line></clef></attributes>${pi === 0 ? `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${p.bpm}</per-minute></metronome></direction-type><sound tempo="${p.bpm}"/></direction>` : ''}`;
        if (c > 0 && (mudanca?.armadura != null || mudanca?.formula)) {
          m += `<attributes>${mudanca.armadura != null ? `<key><fifths>${k}</fifths></key>` : ''}${mudanca.formula ? `<time><beats>${tempos}</beats><beat-type>${unidade}</beat-type></time>` : ''}</attributes>`;
        }
        const barra = p.barras?.[c], casa = barra?.casa?.join(',');
        const comeca = casa && p.barras?.[c - 1]?.casa?.join(',') !== casa;
        const termina = casa && p.barras?.[c + 1]?.casa?.join(',') !== casa;
        if (pi === 0 && (barra?.inicio || comeca)) m += `<barline location="left">${comeca ? `<ending number="${casa}" type="start"/>` : ''}${barra?.inicio ? '<repeat direction="forward"/>' : ''}</barline>`;
        if (pi === 0) for (const a of p.andamentos || []) if (a.t >= ini && a.t < fim) m += ANDAMENTO_XML({ ...a, offset:(a.t - ini) / PASSO_MIN });
        for (const dir of direcoes) if (dir.t >= ini && (dir.t < fim || (dir.t === fim && c === p.compassos - 1))) {
          const acima = dir.xml.startsWith('<words>');
          m += `<direction placement="${acima ? 'above' : 'below'}"><direction-type>${dir.xml}</direction-type><offset>${(dir.t - ini) / PASSO_MIN}</offset></direction>`;
        }
        const grupos = new Map();
        for (const x of pt.notas) { if (x.t >= fim || x.t + x.d <= ini) continue; for (const pq of pedacos(x)) if (pq.t >= ini && pq.t < fim) { if (!grupos.has(pq.t)) grupos.set(pq.t, []); grupos.get(pq.t).push(pq); } }
        let q = ini;
        const pausa = (a, b) => {
          for (const r of intervalosPausa(pt, a, b)) for (const v of figuras(r.fim - r.t)) m += `<note${r.oculta ? ' print-object="no"' : ''}><rest/><duration>${v / PASSO_MIN}</duration><type>${NOMES_FIG[baseFig(v)]}</type>${pontuada(v) ? '<dot/>' : ''}</note>`; };
        for (const t of [...grupos.keys()].sort((a, b) => a - b)) {
          if (t < q) continue; if (t > q) pausa(q, t);
          const ps = grupos.get(t).sort((a, b) => a.x.n - b.x.n), v = Math.min(...ps.map(pq => pq.d));
          ps.filter(pq => pq.primeiro && pq.x.marcas?.ornamento === 'apogiatura').forEach((pq, i) => {
            const g = grafia(vizinha(pq.x, 1, k), undefined, k);
            m += `<note><grace steal-time-following="50"/>${i ? '<chord/>' : ''}<pitch><step>${LETRAS[g.letra]}</step>${g.alt ? `<alter>${g.alt}</alter>` : ''}<octave>${Math.floor(g.dd / 7)}</octave></pitch><type>eighth</type></note>`;
          });
          ps.forEach((pq, i) => {
            const x = pq.x, g = grafia(x.n, x.e, k), a = pq.primeiro ? ac.get(x) : null;
            const tie = (pq.primeiro ? '' : '<tie type="stop"/>') + (pq.ultimo ? '' : '<tie type="start"/>');
            let tied = (pq.primeiro ? '' : '<tied type="stop"/>') + (pq.ultimo ? '' : '<tied type="start"/>');
            if (pq.primeiro) {
              tied += slurs.get(x)?.start || '';
              const arts = [x.marcas?.articulacao, x.marcas?.ataque].map(tipo => ART_XML[tipo]).filter(Boolean);
              if (x.marcas?.respiracao && pq.ultimo) arts.push('breath-mark');
              if (arts.length) tied += '<articulations>' + arts.map(a => `<${a}/>`).join('') + '</articulations>';
              const orn = ORN_XML[x.marcas?.ornamento];
              if (orn || x.marcas?.tecnica === 'tremolo') tied += `<ornaments>${orn ? `<${orn}/>` : ''}${x.marcas?.tecnica === 'tremolo' ? '<tremolo type="single">3</tremolo>' : ''}</ornaments>`;
            }
            if (pq.ultimo) {
              tied += slurs.get(x)?.stop || '';
              if (!pq.primeiro && x.marcas?.respiracao) tied += '<articulations><breath-mark/></articulations>';
              if (x.marcas?.pausa === 'fermata') tied += '<fermata/>';
            }
            const letra = pq.primeiro ? (x.letras || []).map(l => {
              const silaba = ['single', 'begin', 'middle', 'end'].includes(l.silaba) ? l.silaba : 'single';
              return `<lyric number="${+l.estrofe || 1}"><syllabic>${silaba}</syllabic><text>${e(l.texto)}</text></lyric>`;
            }).join('') : '';
            const tecnica = pq.primeiro && ['arco', 'pizzicato'].includes(x.marcas?.tecnica)
              ? `<play><other-play type="tecnica">${x.marcas.tecnica}</other-play></play>` : '';
            m += `<note>${i ? '<chord/>' : ''}<pitch><step>${LETRAS[g.letra]}</step>${g.alt ? `<alter>${g.alt}</alter>` : ''}<octave>${Math.floor(g.dd / 7)}</octave></pitch><duration>${v / PASSO_MIN}</duration>${tie}<type>${NOMES_FIG[baseFig(v)]}</type>${pontuada(v) ? '<dot/>' : ''}${a ? `<accidental>${a === G.sust ? 'sharp' : a === G.bemol ? 'flat' : 'natural'}</accidental>` : ''}${tied ? `<notations>${tied}</notations>` : ''}${letra}${tecnica}</note>`;
          });
          q = t + v;
        }
        if (q < fim) pausa(q, fim);
        if (pi === 0 && (barra?.repetir || termina)) m += `<barline location="right">${termina ? `<ending number="${casa}" type="stop"/>` : ''}${barra?.repetir ? `<repeat direction="backward" times="${barra.repetir}"/>` : ''}</barline>`;
        medidas += m + '</measure>';
      }
      E.p = old;
      partes += `<part id="P${pi + 1}">${medidas}</part>`;
    });
    return `<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n<score-partwise version="4.0"><work><work-title>${e(p.titulo)}</work-title></work><identification>${p.autor ? `<creator type="composer">${e(p.autor)}</creator>` : ''}<encoding><software>Orquestra Viva</software></encoding></identification><part-list>${lista}</part-list>${partes}</score-partwise>\n`;
  }

  /* =================== TELA =================== */
  // símbolos de nota completos (com haste e bandeira) pros botões da barra
  const MET = { 16: '\uECA2', 8: '\uECA3', 4: '\uECA5', 2: '\uECA7', 1: '\uECA9', 0.5: '\uECAB', 0.25: '\uECAD' };
  const glifo = (c, y) => `<svg class="glifo" viewBox="0 0 24 32" aria-hidden="true"><text x="12" y="${y}" text-anchor="middle">${c}</text></svg>`;
  const ic = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  function montar(raiz, opcoes) {
    ctx = opcoes; raizEl = raiz;
    raiz.innerHTML = `
      <div class="ed-barra" id="pt-barra">
        <div class="seg" role="group" aria-label="Ferramenta">
          <button data-modo="sel" title="Selecionar e arrastar (V / Esc)">${ic('cursor')}<span>Selecionar</span></button>
          <button data-modo="esc" title="Escrever notas (N)">${ic('lapis')}<span>Escrever</span></button>
        </div>
        <span class="sep"></span>
        <div class="grupo" role="group" aria-label="Figura">${FIGS.map(([v, nm, k]) => `<button class="fig" data-fig="${v}" title="${nm} (${k})">${glifo(MET[v], 25)}</button>`).join('')}
          <button class="fig" id="pt-ponto" title="Ponto de aumento (.)">${glifo('\uECB7', 25)}</button></div>
        <span class="sep"></span>
        <div class="grupo" role="group" aria-label="Acidente">
          <button class="fig" data-acid="-1" title="Bemol (-)">${glifo(G.bemol, 18)}</button>
          <button class="fig" data-acid="0" title="Bequadro (=)">${glifo(G.bequadro, 17)}</button>
          <button class="fig" data-acid="1" title="Sustenido (+)">${glifo(G.sust, 17)}</button></div>
        <span class="sep"></span>
        <div class="grupo"><button class="ico" id="pt-desfaz" title="Desfazer (Ctrl+Z)">${ic('desfaz')}</button><button class="ico" id="pt-refaz" title="Refazer (Ctrl+Y)">${ic('refaz')}</button>
          <button class="ico" id="pt-apaga" title="Apagar seleção (Delete)">${ic('lixo')}</button></div>
        <span class="sep"></span>
        <div class="grupo zoom"><button class="ico" id="pt-menos" title="Diminuir (Ctrl -)">${ic('menos')}</button><span id="pt-zoom">100%</span><button class="ico" id="pt-mais" title="Aumentar (Ctrl +)">${ic('mais')}</button></div>
        <div class="dir">
          <button class="btn" id="pt-abrir" title="Abrir MusicXML, MIDI ou partitura em PDF">${ic('pasta')}<span>Abrir</span></button>
          <button class="btn" id="pt-tocar">${ic('play')}<span>Tocar</span></button>
          <div class="menu-btn"><button class="btn" id="pt-mais-acoes">${ic('exportar')}<span>Exportar</span>${ic('seta')}</button>
            <div class="menu" id="pt-menu" hidden><button data-acao="xml">MusicXML (MuseScore, Finale, Sibelius)</button><button data-acao="mid">Arquivo MIDI</button><hr><button data-acao="estudio">Abrir no estúdio</button><button data-acao="tema">Desenvolver a pauta escolhida como tema</button></div></div>
          <button class="ico" id="pt-painel" title="Mostrar/esconder o painel">${ic('painel')}</button>
        </div>
      </div>
      <div class="ed-corpo">
        <div class="ed-folha" id="pt-folha"><div class="pagina"><svg id="pt-svg" xmlns="${NS}"></svg></div></div>
        <aside class="ed-painel" id="pt-painel-lado"></aside>
      </div>
      <div class="ed-status" id="pt-status"></div>`;
    svg = raiz.querySelector('#pt-svg'); folhaEl = raiz.querySelector('#pt-folha');
    svg.addEventListener('pointerdown', aoApertar);
    svg.addEventListener('pointermove', aoMover);
    svg.addEventListener('pointerup', aoSoltar); svg.addEventListener('pointercancel', aoSoltar);
    svg.addEventListener('pointerleave', () => { if (E.fantasma) { E.fantasma = null; desenhaFantasma(); } });
    svg.addEventListener('contextmenu', e => e.preventDefault());
    svg.addEventListener('dblclick', ev => { if (E.modo === 'sel' && !notaPerto(ponto(ev))) { const a = alvo(ponto(ev)); if (a) { E.modo = 'esc'; E.cursor = { pauta: a.pi, t: a.t }; renderBarra(); desenha(); } } });
    folhaEl.addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); zoom(e.deltaY < 0 ? 0.1 : -0.1); } }, { passive: false });
    document.addEventListener('pointerdown', e => { if (menuEl && !menuEl.contains(e.target)) menuFecha(); if (!e.target.closest('.menu-btn')) { const m = raiz.querySelector('#pt-menu'); if (m) m.hidden = true; } });
    raiz.addEventListener('click', clique);
    raiz.addEventListener('change', trocaCampo);
    raiz.addEventListener('input', digita);
    new ResizeObserver(() => ajustaZoomInicial()).observe(folhaEl);
  }
  let zoomAuto = true;
  function ajustaZoomInicial() { if (!zoomAuto || !folhaEl.clientWidth) return; const z = Math.max(0.6, Math.min(1.15, (folhaEl.clientWidth - 48) / LARG)); if (Math.abs(z - E.zoom) > 0.01) { E.zoom = z; desenha(); renderBarra(); } }
  function zoom(d) { zoomAuto = false; E.zoom = Math.max(0.5, Math.min(2, Math.round((E.zoom + d) * 10) / 10)); desenha(); renderBarra(); }

  function clique(ev) {
    const b = ev.target.closest('button'); if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.modo) { E.modo = d.modo; E.fantasma = null; renderBarra(); desenha(); return; }
    if (d.fig) return escolheFigura(+d.fig);
    if (d.acid !== undefined) { mudaAcidente(+d.acid); return; }
    if (d.expressao) return aplicaExpressao(d.expressao);
    if (d.acao) { raizEl.querySelector('#pt-menu').hidden = true; return exporta(d.acao); }
    if (d.pauta !== undefined && d.op) return opPauta(+d.pauta, d.op);
    switch (b.id) {
      case 'pt-ponto': return alternaPonto();
      case 'pt-desfaz': return desfaz();
      case 'pt-refaz': return refaz();
      case 'pt-apaga': return apagaSel();
      case 'pt-menos': return zoom(-0.1);
      case 'pt-mais': return zoom(0.1);
      case 'pt-tocar': return tocar();
      case 'pt-abrir': return ctx.abrirArquivo && ctx.abrirArquivo();
      case 'pt-mais-acoes': { const m = raizEl.querySelector('#pt-menu'); m.hidden = !m.hidden; return; }
      case 'pt-painel': E.painel = !E.painel; raizEl.querySelector('#pt-painel-lado').hidden = !E.painel; requestAnimationFrame(ajustaZoomInicial); return;
      case 'pt-nova-pauta': return editar(() => { const inst = 'string_ensemble_1'; E.p.pautas.push({ inst, clave: claveDe(inst), mudo: false, notas: [] }); });
      case 'pt-comp-mais': return editar(() => { E.p.compassos++; });
      case 'pt-comp-menos': { const c = E.p.compassos - 1; if (c < 1) return; if (E.p.pautas.some(pt => pt.notas.some(x => x.t >= inicioCompasso(c))) && !confirm('O último compasso tem notas. Apagar mesmo?')) return; return apagaCompasso(c); }
      case 'pt-sel-sobe': return transpoe(1);
      case 'pt-sel-desce': return transpoe(-1);
      case 'pt-sel-oit-sobe': return transpoe(12);
      case 'pt-sel-oit-desce': return transpoe(-12);
      case 'pt-sel-copia': return copia();
      case 'pt-sel-apaga': return apagaSel();
    }
  }
  function aplicaExpressao(tipo) {
    const sel = E.p.pautas.map(pt => pt.notas.filter(x => E.sel.has(x))).filter(ns => ns.length);
    if (!sel.length) return aviso('Selecione as notas que vão receber a expressão.');
    const trecho = EX.trechos[tipo];
    if (trecho && !sel.some(ns => ns[0].t !== ns.at(-1).t)) {
      return aviso('Selecione pelo menos duas entradas de notas na mesma pauta.');
    }
    editar(() => {
      for (const ns of sel) {
        const primeiro = ns[0], ultimo = ns.at(-1);
        if (trecho && primeiro.t !== ultimo.t) {
          const dur = ultimo.t + ultimo.d - primeiro.t;
          const apagar = primeiro.trechos?.[tipo] === dur;
          for (const x of ns) for (const k of Object.keys(x.trechos || {})) {
            if (EX.trechos[k]?.[2] === trecho[2]) delete x.trechos[k];
          }
          if (!apagar) primeiro.trechos = { ...primeiro.trechos, [tipo]: dur };
        } else if (tipo === 'limpar') {
          for (const x of ns) { delete x.marcas; delete x.trechos; }
        } else if (EX.marcas[tipo]) {
          const cat = EX.marcas[tipo][2];
          const alvos = cat === 'dinamica' ? [primeiro] : ns;
          const apagar = alvos.every(x => x.marcas?.[cat] === tipo);
          if (cat === 'dinamica') for (const x of ns) if (x.t === primeiro.t && x.marcas) delete x.marcas[cat];
          for (const x of alvos) {
            if (apagar) delete x.marcas[cat]; else x.marcas = { ...x.marcas, [cat]: tipo };
          }
        }
      }
    });
  }
  function opPauta(pi, op) {
    const pts = E.p.pautas;
    if (op === 'mudo') { pts[pi].mudo = !pts[pi].mudo; mudou(); sincronizaPainel(); desenha(); return; }
    if (op === 'sobe' && pi > 0) return editar(() => { [pts[pi - 1], pts[pi]] = [pts[pi], pts[pi - 1]]; });
    if (op === 'desce' && pi < pts.length - 1) return editar(() => { [pts[pi + 1], pts[pi]] = [pts[pi], pts[pi + 1]]; });
    if (op === 'tira') { if (pts.length < 2) return; if (pts[pi].notas.length && !confirm('Tirar a pauta de ' + OV.nomeInst(pts[pi].inst) + ' com todas as notas?')) return; editar(() => { pts.splice(pi, 1); E.sel.clear(); E.cursor.pauta = Math.min(E.cursor.pauta, pts.length - 1); }); }
  }
  function exporta(a) {
    const p = E.p;
    if (a === 'xml') return ctx.baixar(new Blob([musicXML(p)], { type: 'application/vnd.recordare.musicxml+xml' }), p.titulo + '.musicxml');
    if (a === 'mid') return ctx.baixar(new Blob([MIDI.escrever(paraNotas(p), { bpm: p.bpm, nome: p.titulo })], { type: 'audio/midi' }), p.titulo + '.mid');
    if (a === 'estudio') { const ns = paraNotas(p); if (!ns.length) return aviso('A partitura está vazia.'); return ctx.paraEstudio(ns, p.bpm, p.titulo, p.comp, PASSO_MIN); }
    if (a === 'tema') {
      const pt = p.pautas[E.cursor.pauta] || p.pautas[0];
      if (pt.notas.length < 2) return aviso('Escreva pelo menos duas notas na pauta escolhida.');
      const porT = new Map(); for (const x of pt.notas) if (!porT.has(x.t) || porT.get(x.t).n < x.n) porT.set(x.t, x);
      return ctx.virarMusica([...porT.values()].map(x => ({ b: x.t / 4, d: x.d / 4, n: x.n })), p.bpm, p.titulo === 'Partitura sem nome' ? null : p.titulo);
    }
  }
  function trocaCampo(ev) {
    const t = ev.target, d = t.dataset;
    if (d.estrofeEditar && E.sel.size === 1) {
      const [n] = E.sel, estrofe = +d.estrofeEditar, texto = t.value.trim(), anterior = n.letras?.find(l => l.estrofe === estrofe);
      return editar(() => {
        n.letras = (n.letras || []).filter(l => l.estrofe !== estrofe);
        if (texto) n.letras.push({ ...anterior, estrofe, texto });
        if (!n.letras.length) delete n.letras;
      });
    }
    if (d.campo === 'bpm') { E.p.bpm = Math.max(30, Math.min(260, +t.value || 100)); t.value = E.p.bpm; mudou(); desenha(); return; }
    if (d.campo === 'comp') return editar(() => {
      E.p.comp = +t.value; E.p.formula = null; E.p.medidas = null;
      if (E.p.mudancas) E.p.mudancas = E.p.mudancas.map(m => m && ({ ...m, formula: null }));
    });
    if (d.campo === 'armadura') return editar(() => { E.p.armadura = +t.value; for (const pt of E.p.pautas) for (const x of pt.notas) delete x.e; });
    if (d.inst !== undefined) { const pt = E.p.pautas[+d.inst]; return editar(() => { pt.inst = t.value; pt.clave = claveDe(t.value); OV.carregaInst(ctx.A, t.value); }); }
    if (d.clave !== undefined) return editar(() => { E.p.pautas[+d.clave].clave = t.value; });
  }
  function digita(ev) {
    const t = ev.target, d = t.dataset;
    if (d.campo === 'titulo') { E.p.titulo = t.value || 'Partitura sem nome'; mudou(); desenhaTitulo(); }
    if (d.campo === 'autor') { E.p.autor = t.value; mudou(); desenhaTitulo(); }
  }
  let tTit = 0; function desenhaTitulo() { clearTimeout(tTit); tTit = setTimeout(desenha, 150); }

  const instOpts = sel => Object.entries(OV.FAMILIAS).map(([f, nf]) => `<optgroup label="${nf}">${Object.entries(OV.INST).filter(([, v]) => v[3] === f && v[8] >= 0).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${v[2]}</option>`).join('')}</optgroup>`).join('');
  const rotuloDur = d => valida(d) && d <= 24 ? FIGS.find(f => f[0] === baseFig(d))[1].toLowerCase() + (pontuada(d) ? ' pontuada' : '') : (d / 4).toLocaleString('pt-BR') + ' tempos (ligada)';
  const escH = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function sincronizaPainel() {
    const lado = raizEl && raizEl.querySelector('#pt-painel-lado'); if (!lado || !E.p) return;
    const p = E.p, sel = [...E.sel], foco = document.activeElement && lado.contains(document.activeElement) ? document.activeElement.dataset.campo : null;
    let selHtml = '';
    if (sel.length) {
      const um = sel.length === 1 ? sel[0] : null, k = tonalidade(um?.t ?? E.cursor.t, p);
      const letras = um ? Array.from({ length: Math.min(12, Math.max(2, ...(um.letras || []).map(l => l.estrofe + 1))) }, (_, i) => {
        const l = um.letras?.find(l => l.estrofe === i + 1);
        return `<label class="ins-campo"><span>Estrofe ${i + 1}</span><input data-estrofe-editar="${i + 1}" value="${escH(l?.texto)}" maxlength="120"></label>`;
      }).join('') : '';
      selHtml = `<section class="ins"><h3>Seleção</h3>
        <p class="ins-info">${um ? `<b>${nomeNota(um.n, um.e, k)}</b> · ${rotuloDur(um.d)} · compasso ${compassoDe(um.t) + 1}` : `<b>${sel.length} notas</b>`}</p>
        <div class="ins-grade"><button class="btn mini" id="pt-sel-sobe" title="Meio tom acima (↑)">+½ tom</button><button class="btn mini" id="pt-sel-desce" title="Meio tom abaixo (↓)">−½ tom</button>
          <button class="btn mini" id="pt-sel-oit-sobe" title="Oitava acima (Ctrl+↑)">+8ª</button><button class="btn mini" id="pt-sel-oit-desce" title="Oitava abaixo (Ctrl+↓)">−8ª</button>
          <button class="btn mini" id="pt-sel-copia" title="Copiar (Ctrl+C)">Copiar</button><button class="btn mini perigo" id="pt-sel-apaga">Apagar</button></div>
        </section>${letras ? `<section class="ins"><h3>Letra</h3>${letras}</section>` : ''}
        <section class="ins"><h3>Expressão</h3>
          <p class="ins-dica">Para ligar uma frase ou mudar a intensidade ou o andamento ao longo dela, selecione o trecho com Shift+clique ou arraste um retângulo.</p>
          <div class="ins-grade">${Object.entries({ ...EX.marcas, ...EX.trechos }).map(([tipo, [nome, , cat]]) => {
            const ativo = sel.some(x => x.marcas?.[cat] === tipo || x.trechos?.[tipo]);
            return `<button class="btn mini" data-expressao="${tipo}" aria-pressed="${ativo}">${nome}</button>`;
          }).join('')}</div>
          <button class="btn mini" data-expressao="limpar">Limpar expressão</button>
        </section>`;
    }
    const [num, den] = formulaDaPartitura(p);
    const opcoesComp = [2, 3, 4, 5, 6, 7].map(n => `<option value="${n}" ${den === 4 && n === p.comp ? 'selected' : ''}>${n}/4</option>`).join('');
    const compImportado = den !== 4 || ![2, 3, 4, 5, 6, 7].includes(p.comp)
      ? `<option value="${p.comp}" selected>${num}/${den}</option>` : '';
    lado.innerHTML = selHtml + `
      <section class="ins"><h3>Partitura</h3>
        <label class="ins-campo"><span>Título</span><input data-campo="titulo" value="${escH(p.titulo)}" maxlength="80"></label>
        <label class="ins-campo"><span>Compositor</span><input data-campo="autor" value="${escH(p.autor || '')}" maxlength="60" placeholder="opcional"></label>
        <div class="ins-linha"><label class="ins-campo"><span>Andamento</span><input type="number" data-campo="bpm" min="30" max="260" value="${p.bpm}"></label>
          <label class="ins-campo"><span>Compasso</span><select data-campo="comp">${compImportado}${opcoesComp}</select></label></div>
        <label class="ins-campo"><span>Tonalidade</span><select data-campo="armadura">${ARMADURAS.map(([v, n]) => `<option value="${v}" ${v === (p.armadura || 0) ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <div class="ins-linha ins-comp"><span>${p.compassos} compassos</span><button class="ico" id="pt-comp-menos" title="Tirar o último compasso">${ic('menos')}</button><button class="ico" id="pt-comp-mais" title="Mais um compasso no fim">${ic('mais')}</button></div>
      </section>
      <section class="ins"><h3>Pautas</h3>
        <div class="ins-pautas">${p.pautas.map((pt, i) => `<div class="ins-pauta ${i === E.cursor.pauta ? 'ativa' : ''}">
          <select data-inst="${i}" aria-label="Instrumento">${instOpts(pt.inst)}</select>
          <div class="ins-pauta-acoes"><select data-clave="${i}" aria-label="Clave" title="Clave"><option value="sol" ${pt.clave === 'sol' ? 'selected' : ''}>Sol</option><option value="fa" ${pt.clave === 'fa' ? 'selected' : ''}>Fá</option></select>
            <button class="ico ${pt.mudo ? 'on' : ''}" data-pauta="${i}" data-op="mudo" title="${pt.mudo ? 'Soltar' : 'Calar'} na reprodução">${ic(pt.mudo ? 'mudo' : 'som')}</button>
            <button class="ico" data-pauta="${i}" data-op="sobe" title="Subir" ${i === 0 ? 'disabled' : ''}>${ic('cima')}</button>
            <button class="ico" data-pauta="${i}" data-op="desce" title="Descer" ${i === p.pautas.length - 1 ? 'disabled' : ''}>${ic('baixo')}</button>
            <button class="ico" data-pauta="${i}" data-op="tira" title="Tirar pauta" ${p.pautas.length < 2 ? 'disabled' : ''}>${ic('fechar')}</button></div></div>`).join('')}</div>
        <button class="btn largo" id="pt-nova-pauta">${ic('mais')}<span>Adicionar pauta</span></button>
      </section>
      <section class="ins atalhos"><h3>Atalhos</h3><dl>
        <dt>N / V</dt><dd>escrever / selecionar</dd><dt>A–G</dt><dd>nota pela letra</dd><dt>2–6</dt><dd>semicolcheia a semibreve</dd><dt>7 / 8</dt><dd>fusa / semifusa</dd>
        <dt>↑ ↓</dt><dd>meio tom (Ctrl: oitava, Alt: na escala)</dd><dt>← →</dt><dd>anda (com seleção: move)</dd>
        <dt>Ctrl+Z / Y</dt><dd>desfazer / refazer</dd><dt>Ctrl+C / X / V</dt><dd>copiar / cortar / colar</dd><dt>Ctrl+A</dt><dd>tudo</dd><dt>0</dt><dd>pausa</dd><dt>Botão direito</dt><dd>apaga nota · menu do compasso</dd><dt>Espaço</dt><dd>tocar / parar</dd></dl></section>`;
    if (foco) { const f = lado.querySelector(`[data-campo="${foco}"]`); if (f) { f.focus(); if (f.setSelectionRange && f.type !== 'number') f.setSelectionRange(f.value.length, f.value.length); } }
  }
  function renderBarra() {
    const b = raizEl && raizEl.querySelector('#pt-barra'); if (!b || !E.p) return;
    b.querySelectorAll('[data-modo]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.modo === E.modo)));
    b.querySelectorAll('[data-fig]').forEach(x => x.setAttribute('aria-pressed', String(+x.dataset.fig === E.dur)));
    b.querySelector('#pt-ponto').disabled = E.dur === PASSO_MIN;
    b.querySelector('#pt-ponto').setAttribute('aria-pressed', String(E.ponto));
    b.querySelectorAll('[data-acid]').forEach(x => x.setAttribute('aria-pressed', String(E.acid === +x.dataset.acid)));
    b.querySelector('#pt-desfaz').disabled = !E.hist.length; b.querySelector('#pt-refaz').disabled = !E.fut.length;
    b.querySelector('#pt-apaga').disabled = !E.sel.size;
    b.querySelector('#pt-zoom').textContent = Math.round(E.zoom * 100) + '%';
    b.querySelector('#pt-tocar').innerHTML = E.tocando ? ic('parar') + '<span>Parar</span>' : ic('play') + '<span>Tocar</span>';
    b.querySelector('#pt-tocar').classList.toggle('on', !!E.tocando);
    svg && svg.classList.toggle('escrevendo', E.modo === 'esc');
  }
  function atualizaStatus(tTocando) {
    const s = raizEl && raizEl.querySelector('#pt-status'); if (!s || !E.p) return;
    const t = tTocando != null ? tTocando : E.cursor.t, c = compassoDe(t) + 1, tempo = Math.floor((t - inicioCompasso(c - 1)) / tempoDoCompasso(E.p, c - 1)) + 1;
    const dica = E.modo === 'esc' ? 'Escrever: clique na pauta pra pôr a nota · arraste uma nota pra mexer · botão direito apaga · Esc volta a selecionar'
      : 'Selecionar: clique numa nota (Shift soma), arraste pra mudar altura e lugar, ou puxe um retângulo · duplo clique escreve ali';
    s.innerHTML = `<span class="st-pos">Compasso ${c} · tempo ${tempo}</span><span class="st-sel">${E.sel.size ? E.sel.size + ' selecionada' + (E.sel.size > 1 ? 's' : '') : ''}</span><span class="st-dica">${dica}</span>`;
    renderBarra();
  }

  /* =================== TECLADO =================== */
  function tecla(ev) {
    if (!E.p) return false;
    const k = ev.key, ctrl = ev.ctrlKey || ev.metaKey;
    if (ctrl) {
      const kl = k.toLowerCase();
      if (kl === 'z' && !ev.shiftKey) { desfaz(); return true; }
      if (kl === 'y' || (kl === 'z' && ev.shiftKey)) { refaz(); return true; }
      if (kl === 'c') { copia(); return true; }
      if (kl === 'x') { copia(true); return true; }
      if (kl === 'v') { colar(); return true; }
      if (kl === 'a') { selecionaTudo(); return true; }
      if (k === '=' || k === '+') { zoom(0.1); return true; }
      if (k === '-') { zoom(-0.1); return true; }
      if (k === 'ArrowUp' || k === 'ArrowDown') { if (!E.sel.size) return false; transpoe(k === 'ArrowUp' ? 12 : -12); return true; }
      return false;
    }
    if (ev.altKey && (k === 'ArrowUp' || k === 'ArrowDown')) { transpoe(0, k === 'ArrowUp' ? 1 : -1); return true; }
    const figura = FIGS.find(f => f[2] === k);
    if (figura) { escolheFigura(figura[0]); return true; }
    if (k === '.') { alternaPonto(); return true; }
    if (k === '+') { mudaAcidente(1); return true; }
    if (k === '-') { mudaAcidente(-1); return true; }
    if (k === '=') { mudaAcidente(0); return true; }
    if (k === 'n' || k === 'N') { E.modo = 'esc'; renderBarra(); desenha(); return true; }
    if (k === 'v' || k === 'V') { if (ctx.tecladoPC && ctx.tecladoPC()) return false; E.modo = 'sel'; E.fantasma = null; renderBarra(); desenha(); return true; }
    if (k === 'Escape') { if (E.modo === 'esc') { E.modo = 'sel'; E.fantasma = null; } else E.sel.clear(); renderBarra(); desenha(); sincronizaPainel(); return true; }
    if (k === 'ArrowUp' || k === 'ArrowDown') { if (!E.sel.size) return false; transpoe(k === 'ArrowUp' ? 1 : -1); return true; }
    if (k === 'ArrowLeft' || k === 'ArrowRight') {
      const dir = k === 'ArrowRight' ? 1 : -1;
      if (E.sel.size && E.modo === 'sel') { moveSelTempo(dir); return true; }
      E.cursor.t = Math.max(0, E.cursor.t + dir * Math.min(baseFig(durAtual()), 4)); E.sel.clear(); garanteCompassos(true); desenha(); sincronizaPainel(); rolaAte(E.cursor.t); return true;
    }
    if (k === 'Delete') { apagaSel(); return true; }
    if (k === 'Backspace') { if (E.sel.size) apagaSel(); else if (E.modo === 'esc') voltaCursor(); return true; }
    if (k === '0' && E.modo === 'esc') { pausaNoCursor(); return true; }
    if (k === ' ') { tocar(); return true; }
    if (E.modo === 'esc' && /^[a-gA-G]$/.test(k) && !(ctx.tecladoPC && ctx.tecladoPC())) { porLetra(k.toUpperCase()); return true; }
    return false;
  }
  // teclado MIDI, do PC ou da tela: no modo escrever, entra no cursor
  function entrada(n) {
    if (!E.p || E.modo !== 'esc') return false;
    const nat = grafia(n, undefined, tonalidade(E.cursor.t));
    insereNoCursor(n, nat.alt ? nat.alt : undefined);
    return true;
  }
  function abrir(p) {
    parar();
    p.armadura = p.armadura || 0; p.autor = p.autor || ''; for (const pt of p.pautas) pt.mudo = !!pt.mudo;
    E.p = p; E.sel.clear(); E.cursor = { pauta: 0, t: 0 }; E.hist = []; E.fut = []; E.modo = p.pautas.some(pt => pt.notas.length) ? 'sel' : 'esc';
    normalizaTudo(); garanteCompassos(); sincronizaPainel(); desenha(); renderBarra();
    if (folhaEl) folhaEl.scrollTop = 0;
  }
  return { deMusicXML, deMuseScore,
    montar, abrir, nova, desenha, entrada, tecla, tocar, parar, deNotas, paraNotas, musicXML,
    get instAtual() { return E.p && E.modo === 'esc' && E.p.pautas[E.cursor.pauta] ? E.p.pautas[E.cursor.pauta].inst : null; },
    get aberta() { return E.p; }, get escrevendo() { return !!E.p && E.modo === 'esc'; }, get tocando() { return !!E.tocando; },
    // pros testes
    _plano: planoDaPartitura, _E: E, _layout: () => E.lay, _xDe: t => xDe(t), _yDe: (s, pi, dd) => yDe(s, pi, dd), _grafia: grafia, _desfaz: desfaz, _refaz: refaz
  };
})();
if (typeof module !== 'undefined') module.exports = PARTITURA;
