'use strict';
/*
 * Orquestra Viva: o motor.
 *
 * Toca "músicas" que são receitas: tonalidade, escala, andamento, sequência de acordes e camadas
 * (cada camada é um instrumento fazendo um papel: pedal, acordes, ostinato, arpejo, melodia,
 * percussão...). Cada camada entra quando a tensão passa do ponto dela.
 *
 * Tudo é decidido por números pseudoaleatórios a partir de uma semente, então a mesma música
 * com a mesma semente toca sempre igual. Isso permite renderizar fora do tempo real
 * (exportar loop pra jogo) e tocar ao vivo com o mesmo código.
 *
 * Os sons são do FluidR3_GM (CC BY 3.0): uma nota gravada a cada 3 semitons, o resto é afinado.
 */
const OV = (() => {
  /* ---------- instrumentos ----------
     nome: [grave, agudo, nome, família, sustenta, volume, ataque, soltura, programa GM] */
  const INST = {
    violin: [55, 94, 'Violino', 'cordas', 1, 0.8, 0.05, 0.3, 40],
    viola: [48, 84, 'Viola', 'cordas', 1, 0.9, 0.06, 0.35, 41],
    cello: [36, 75, 'Violoncelo', 'cordas', 1, 1, 0.06, 0.35, 42],
    contrabass: [28, 64, 'Contrabaixo', 'cordas', 1, 1.1, 0.08, 0.4, 43],
    string_ensemble_1: [36, 90, 'Orquestra de cordas', 'cordas', 1, 0.8, 0.25, 0.8, 48],
    string_ensemble_2: [36, 90, 'Cordas suaves', 'cordas', 1, 0.8, 0.4, 1, 49],
    tremolo_strings: [36, 87, 'Cordas em trêmulo', 'cordas', 1, 0.8, 0.12, 0.5, 44],
    pizzicato_strings: [36, 84, 'Cordas pizzicato', 'cordas', 0, 1, 0.003, 0.25, 45],
    orchestral_harp: [36, 96, 'Harpa', 'dedilhadas', 0, 0.9, 0.003, 0.8, 46],
    synth_strings_1: [36, 90, 'Cordas sintéticas', 'sintetizadores', 1, 0.7, 0.3, 0.8, 50],
    choir_aahs: [45, 84, 'Coral (aah)', 'vozes', 1, 0.8, 0.3, 0.9, 52],
    voice_oohs: [48, 84, 'Coral (ooh)', 'vozes', 1, 0.8, 0.3, 0.9, 53],
    synth_choir: [45, 84, 'Coral sintético', 'vozes', 1, 0.7, 0.4, 1, 54],
    french_horn: [41, 77, 'Trompa', 'metais', 1, 0.85, 0.08, 0.4, 60],
    trumpet: [55, 82, 'Trompete', 'metais', 1, 0.7, 0.03, 0.25, 56],
    trombone: [40, 70, 'Trombone', 'metais', 1, 0.8, 0.05, 0.3, 57],
    tuba: [28, 58, 'Tuba', 'metais', 1, 0.9, 0.06, 0.3, 58],
    brass_section: [40, 82, 'Naipe de metais', 'metais', 1, 0.75, 0.05, 0.3, 61],
    muted_trumpet: [55, 82, 'Trompete com surdina', 'metais', 1, 0.7, 0.03, 0.25, 59],
    flute: [60, 96, 'Flauta', 'madeiras', 1, 0.7, 0.04, 0.25, 73],
    piccolo: [72, 102, 'Flautim', 'madeiras', 1, 0.55, 0.03, 0.2, 72],
    oboe: [58, 91, 'Oboé', 'madeiras', 1, 0.7, 0.04, 0.25, 68],
    english_horn: [52, 79, 'Corne inglês', 'madeiras', 1, 0.75, 0.04, 0.25, 69],
    clarinet: [50, 89, 'Clarinete', 'madeiras', 1, 0.75, 0.04, 0.25, 71],
    bassoon: [34, 70, 'Fagote', 'madeiras', 1, 0.85, 0.04, 0.25, 70],
    recorder: [60, 96, 'Flauta doce', 'madeiras', 1, 0.65, 0.03, 0.2, 74],
    pan_flute: [60, 96, 'Flauta de pã', 'madeiras', 1, 0.7, 0.05, 0.3, 75],
    shakuhachi: [55, 88, 'Shakuhachi', 'madeiras', 1, 0.75, 0.05, 0.3, 77],
    ocarina: [60, 90, 'Ocarina', 'madeiras', 1, 0.7, 0.04, 0.25, 79],
    bagpipe: [55, 82, 'Gaita de fole', 'madeiras', 1, 0.55, 0.05, 0.25, 109],
    whistle: [72, 102, 'Apito irlandês', 'madeiras', 1, 0.55, 0.03, 0.2, 78],
    acoustic_grand_piano: [21, 108, 'Piano', 'teclas', 0, 0.9, 0.003, 0.5, 0],
    celesta: [60, 96, 'Celesta', 'teclas', 0, 0.8, 0.003, 0.6, 8],
    music_box: [60, 96, 'Caixinha de música', 'teclas', 0, 0.7, 0.002, 0.8, 10],
    harpsichord: [36, 90, 'Cravo', 'teclas', 0, 0.75, 0.002, 0.4, 6],
    church_organ: [36, 84, 'Órgão de igreja', 'teclas', 1, 0.6, 0.05, 0.5, 19],
    electric_piano_1: [36, 90, 'Piano elétrico', 'teclas', 0, 0.85, 0.003, 0.5, 4],
    glockenspiel: [72, 108, 'Glockenspiel', 'percussao', 0, 0.6, 0.002, 0.6, 9],
    vibraphone: [53, 89, 'Vibrafone', 'percussao', 0, 0.75, 0.003, 0.8, 11],
    marimba: [45, 96, 'Marimba', 'percussao', 0, 0.85, 0.002, 0.4, 12],
    xylophone: [65, 108, 'Xilofone', 'percussao', 0, 0.7, 0.002, 0.3, 13],
    tubular_bells: [60, 78, 'Sinos', 'percussao', 0, 0.7, 0.002, 1.5, 14],
    acoustic_guitar_nylon: [40, 82, 'Violão', 'dedilhadas', 0, 1, 0.003, 0.4, 24],
    acoustic_guitar_steel: [40, 82, 'Violão de aço', 'dedilhadas', 0, 0.9, 0.003, 0.4, 25],
    electric_guitar_clean: [40, 84, 'Guitarra limpa', 'dedilhadas', 0, 0.85, 0.003, 0.4, 27],
    fiddle: [55, 88, 'Rabeca', 'cordas', 1, 0.75, 0.03, 0.25, 110],
    koto: [48, 90, 'Koto', 'dedilhadas', 0, 0.85, 0.002, 0.6, 107],
    shamisen: [50, 86, 'Shamisen', 'dedilhadas', 0, 0.85, 0.002, 0.4, 106],
    sitar: [48, 84, 'Cítara', 'dedilhadas', 0, 0.8, 0.003, 0.8, 104],
    kalimba: [48, 90, 'Kalimba', 'dedilhadas', 0, 0.85, 0.002, 0.5, 108],
    dulcimer: [48, 90, 'Saltério', 'dedilhadas', 0, 0.8, 0.002, 0.6, 15],
    acoustic_bass: [28, 60, 'Baixo acústico', 'baixos', 0, 1.1, 0.005, 0.3, 32],
    electric_bass_finger: [28, 60, 'Baixo elétrico', 'baixos', 0, 1.1, 0.005, 0.3, 33],
    synth_bass_1: [28, 60, 'Baixo sintético', 'baixos', 0, 0.9, 0.005, 0.25, 38],
    pad_1_new_age: [36, 84, 'Pad nova era', 'sintetizadores', 1, 0.6, 0.5, 1.2, 88],
    pad_2_warm: [36, 84, 'Pad quente', 'sintetizadores', 1, 0.7, 0.6, 1.2, 89],
    pad_3_polysynth: [36, 84, 'Pad polissintetizador', 'sintetizadores', 1, 0.6, 0.2, 0.8, 90],
    pad_4_choir: [36, 84, 'Pad de vozes', 'sintetizadores', 1, 0.6, 0.6, 1.2, 91],
    pad_7_halo: [36, 84, 'Pad halo', 'sintetizadores', 1, 0.6, 0.6, 1.4, 94],
    pad_8_sweep: [36, 84, 'Pad varredura', 'sintetizadores', 1, 0.55, 0.6, 1.4, 95],
    lead_1_square: [48, 90, 'Sintetizador quadrado', 'sintetizadores', 1, 0.45, 0.01, 0.15, 80],
    lead_2_sawtooth: [48, 90, 'Sintetizador serrote', 'sintetizadores', 1, 0.4, 0.01, 0.15, 81],
    fx_3_crystal: [48, 96, 'Cristal', 'sintetizadores', 0, 0.6, 0.01, 1, 98],
    fx_4_atmosphere: [36, 84, 'Atmosfera', 'sintetizadores', 1, 0.6, 0.3, 1.2, 99],
    timpani: [36, 60, 'Tímpano', 'percussao', 0, 1.2, 0.003, 0.8, 47],
    taiko_drum: [36, 60, 'Tambor de guerra', 'percussao', 0, 1.3, 0.002, 0.6, 116],
    melodic_tom: [40, 64, 'Tom', 'percussao', 0, 1, 0.002, 0.4, 117],
    woodblock: [60, 84, 'Bloco de madeira', 'percussao', 0, 0.8, 0.001, 0.2, 115],
    steel_drums: [52, 88, 'Steel drum', 'percussao', 0, 0.75, 0.002, 0.5, 114],
    orchestra_hit: [48, 72, 'Golpe de orquestra', 'percussao', 0, 0.8, 0.002, 0.5, 55],
    reverse_cymbal: [60, 60, 'Prato crescendo', 'percussao', 0, 0.8, 0.01, 0.3, 119],
    bumbo: [36, 36, 'Bumbo de orquestra', 'percussao', 0, 1.1, 0.002, 0.6, -1],
    caixa: [38, 38, 'Caixa', 'percussao', 0, 0.9, 0.002, 0.3, -1],
    prato: [49, 49, 'Prato', 'percussao', 0, 0.8, 0.002, 1.5, -1],
    gongo: [40, 40, 'Gongo', 'percussao', 0, 0.9, 0.002, 2, -1],
    triangulo: [81, 81, 'Triângulo', 'percussao', 0, 0.6, 0.002, 1, -1],
    pandeiro: [54, 54, 'Pandeiro', 'percussao', 0, 0.7, 0.002, 0.3, -1]
  };
  const FAMILIAS = { cordas: 'Cordas', vozes: 'Vozes', metais: 'Metais', madeiras: 'Madeiras', teclas: 'Teclas', dedilhadas: 'Dedilhadas', baixos: 'Baixos', sintetizadores: 'Sintetizadores', percussao: 'Percussão' };
  const PASSO = 3;
  const nomeInst = k => (INST[k] || [0, 0, k])[2];

  /* ---------- teoria ---------- */
  const MODOS = {
    maior: [0, 2, 4, 5, 7, 9, 11], lidio: [0, 2, 4, 6, 7, 9, 11], mixolidio: [0, 2, 4, 5, 7, 9, 10], dorico: [0, 2, 3, 5, 7, 9, 10],
    menor: [0, 2, 3, 5, 7, 8, 10], harmonica: [0, 2, 3, 5, 7, 8, 11], frigio: [0, 1, 3, 5, 7, 8, 10],
    hijaz: [0, 1, 4, 5, 7, 8, 10], // frígio com a terça maior: soa "deserto"
    japones: [0, 1, 5, 7, 8], // in-sen: pentatônica com dois semitons
    pentatonica: [0, 2, 4, 7, 9]
  };
  const NOMES_MODO = { maior: 'maior', lidio: 'lídio', mixolidio: 'mixolídio', dorico: 'dórico', menor: 'menor', harmonica: 'menor harmônica', frigio: 'frígio', hijaz: 'hijaz', japones: 'japonês (in-sen)', pentatonica: 'pentatônica' };
  const NOTAS = ['Dó', 'Dó#', 'Ré', 'Mi♭', 'Mi', 'Fá', 'Fá#', 'Sol', 'Lá♭', 'Lá', 'Si♭', 'Si'];

  function hash(...xs) { let h = 2166136261 >>> 0; for (const x of xs) { h ^= x >>> 0; h = Math.imul(h, 16777619) >>> 0; h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995) >>> 0; } return h >>> 0; }
  function rng(...xs) { let a = hash(...xs) || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const strId = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return h >>> 0; };

  function grau(m, g, oit) {
    const md = MODOS[m.modo] || MODOS.menor, l = md.length, o = Math.floor(g / l), i = ((g % l) + l) % l;
    return m.raiz + md[i] + 12 * (o + oit);
  }
  const encaixa = (inst, n) => { const [lo, hi] = INST[inst]; while (n < lo) n += 12; while (n > hi) n -= 12; return n; };
  function naEscala(m, n) {
    if (!m) return n;
    const md = (MODOS[m.modo] || MODOS.menor).map(x => x % 12), rel = ((n - m.raiz) % 12 + 12) % 12;
    if (md.includes(rel)) return n;
    return md.includes((rel + 11) % 12) ? n - 1 : n + 1;
  }

  /* ---------- sons ----------
     app/sons/indice.json diz, pra cada instrumento e articulação (sus = nota longa, curto = staccato/spiccato,
     pizz, trem = trêmulo), quais gravações existem: [nota da gravação, camada (0 fraco, 1 forte), arquivo].
     Alguns instrumentos são montados com os outros (orquestra de cordas = violinos + violas + cellos + baixos). */
  const BUF = new Map(), CARREGANDO = new Map(), AMOS = {};
  let BASE = 'sons/', INDICE = null;
  const GANHO_BASE = 1.9; // as gravações novas já vêm normalizadas

  function indice() {
    if (!INDICE) INDICE = fetch(BASE + 'indice.json').then(r => r.json()).catch(() => ({}));
    return INDICE;
  }
  // listas de gravações de um instrumento: { sus: [{raiz, cam, arq}], curto: [...], ... }
  function listasDe(ind, inst) {
    const comp = (ind._compostos || {})[inst];
    if (!comp) {
      const e = ind[inst]; if (!e) return null;
      const out = {}, g = e._g || {};
      for (const [art, l] of Object.entries(e)) if (!art.startsWith('_')) out[art] = l.map(([raiz, cam, arq, gx]) => ({ raiz, cam, arq, g: gx || g[art] || 1 }));
      return out;
    }
    const out = {};
    for (const [art, refs] of Object.entries(comp)) {
      if (!Array.isArray(refs)) continue;
      const l = [];
      for (const ref of refs) { const [i, a2] = ref.split(':'), e = ind[i], aa = e && e[a2 || art] ? a2 || art : 'sus'; const fonte = e && e[aa]; if (fonte) for (const [raiz, cam, arq, gx] of fonte) l.push({ raiz, cam: comp.fraco ? 0 : cam, arq, g: gx || (e._g || {})[aa] || 1 }); }
      out[art] = l;
    }
    if (comp.fraco) for (const art in out) out[art] = out[art].filter(x => x.cam === 0);
    return out;
  }
  // bancos de fora (SFZ que a pessoa importou): o carregador devolve { listas, buffers: Map(arq -> AudioBuffer) }
  const EXTRA = {};
  function registraBanco(id, cfg, carregador) { INST[id] = cfg; EXTRA[id] = carregador; CARREGANDO.delete(id); delete AMOS[id]; }
  function removeBanco(id) { delete INST[id]; delete EXTRA[id]; CARREGANDO.delete(id); delete AMOS[id]; }
  function carregaInst(ctx, inst) {
    if (!INST[inst]) return Promise.resolve();
    if (CARREGANDO.has(inst)) return CARREGANDO.get(inst);
    if (EXTRA[inst]) {
      const p = Promise.resolve(EXTRA[inst](ctx)).then(r => { if (!r) return; for (const [arq, b] of r.buffers) BUF.set(arq, b); AMOS[inst] = r.listas; }).catch(e => { console.warn('banco', inst, e); CARREGANDO.delete(inst); });
      CARREGANDO.set(inst, p); return p;
    }
    const p = indice().then(ind => {
      const ls = listasDe(ind, inst); if (!ls) return;
      const arqs = new Set(); for (const l of Object.values(ls)) for (const x of l) arqs.add(x.arq);
      return Promise.all([...arqs].map(arq => {
        if (BUF.has(arq)) return BUF.get(arq) instanceof Promise ? BUF.get(arq) : null;
        const pr = fetch(BASE + arq).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
          .then(b => new Promise((ok, falhou) => { const q = ctx.decodeAudioData(b, ok, falhou); if (q && q.then) q.then(ok, falhou); }))
          .then(buf => { BUF.set(arq, buf); }).catch(() => { BUF.delete(arq); });
        BUF.set(arq, pr); return pr;
      })).then(() => {
        for (const art in ls) ls[art] = ls[art].filter(x => BUF.get(x.arq) && !(BUF.get(x.arq) instanceof Promise));
        AMOS[inst] = ls;
      });
    });
    CARREGANDO.set(inst, p); return p;
  }
  const pronto = inst => !!AMOS[inst];
  const temArt = (inst, art) => !!(AMOS[inst] && AMOS[inst][art] && AMOS[inst][art].length);
  // escolhe a gravação mais perto da nota, na camada de força certa
  // Escolhe a gravação: a de raiz mais perto da nota, na camada de força certa. Com "varia", sorteia entre
  // as vizinhas (até 2 semitons) e evita repetir a mesma da vez anterior: nota repetida não vira metralhadora.
  const ULTIMA = new Map();
  function escolhe(inst, n, vel, art, varia) {
    const ls = AMOS[inst]; if (!ls) return null;
    const l = (ls[art] && ls[art].length ? ls[art] : ls.sus) || Object.values(ls)[0]; if (!l || !l.length) return null;
    const dist = x => Math.abs(x.raiz - n) + (x.raiz > n ? 0.1 : 0);
    let melhor = Infinity; for (const x of l) { const d = dist(x); if (d < melhor) melhor = d; }
    const quer = vel >= 62 ? 1 : 0;
    let cand = l.filter(x => dist(x) === melhor);
    let x = cand.find(c => c.cam === quer) || cand[cand.length - 1];
    if (varia) {
      const viz = l.filter(c => dist(c) <= melhor + 2.2 && (c.cam === x.cam || !cand.some(q => q.cam === quer)));
      const chave = inst + ':' + n + ':' + art, ant = ULTIMA.get(chave);
      const op = viz.filter(c => c.arq !== ant);
      if (op.length) x = op[Math.floor(Math.random() * op.length)];
      ULTIMA.set(chave, x.arq);
    }
    return { buf: BUF.get(x.arq), raiz: x.raiz, forte: x.cam === 1, camadas: l.some(c => c.cam !== l[0].cam), g: x.g || 1, orquestral: !!ls.curto };
  }
  const instsDe = m => [...new Set((m.camadas || []).map(c => c.inst).filter(i => INST[i]).concat(['timpani', 'reverse_cymbal', 'prato', 'bumbo', 'caixa', (m.camadas || []).some(c => c.tipo === 'bateria') ? 'bumbo' : 'gongo']))];

  let IR = null, SALA = 'concerto', IR_PROPRIO = null;
  const CONVOLVERS = new Set();
  /* Sala: pré-atraso, reflexões das paredes nos primeiros 80 ms (cada uma de um lado) e a cauda, que perde
     os agudos mais rápido que os graves (o ar e a madeira absorvem o agudo). Ruído branco com o mesmo
     decaimento em tudo soa metálico, de "efeito". */
  const SALAS = {
    camara: { nome: 'Sala de câmara', dur: 1.7, pre: 0.009, grave: 1.25, agudo: 0.55, refl: 10, larg: 0.045 },
    concerto: { nome: 'Sala de concerto', dur: 2.9, pre: 0.018, grave: 2.3, agudo: 0.9, refl: 14, larg: 0.075 },
    estudio: { nome: 'Estúdio de trilha (palco grande)', dur: 3.6, pre: 0.024, grave: 2.8, agudo: 1.25, refl: 18, larg: 0.09 },
    catedral: { nome: 'Catedral', dur: 6.5, pre: 0.035, grave: 5.6, agudo: 2.2, refl: 22, larg: 0.14 }
  };
  function impulso(a, tipo = SALA) {
    if (tipo === 'propria' && IR_PROPRIO) return reamostra(a, IR_PROPRIO);
    const S = SALAS[tipo] || SALAS.concerto;
    const sr = a.sampleRate, len = Math.floor(sr * S.dur), b = a.createBuffer(2, len, sr);
    const pre = Math.floor(S.pre * sr);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c), r = rng(77, c, strId(tipo));
      let lp = 0, lp2 = 0;
      for (let i = pre; i < len; i++) {
        const t = (i - pre) / sr, nn = r() * 2 - 1;
        lp += (nn - lp) * 0.06; lp2 += (lp - lp2) * 0.25;
        const grave = lp2 * Math.exp(-6.9 * t / S.grave) * 2.4, agudo = (nn - lp) * Math.exp(-6.9 * t / S.agudo) * 0.55;
        const entra = Math.min(1, t / (S.larg * 0.8));
        d[i] = (grave + agudo) * entra * 0.6;
      }
      const rr = rng(91, c, strId(tipo));
      for (let k = 0; k < S.refl; k++) {
        const tt = 0.006 + rr() * S.larg, i = pre + Math.floor(tt * sr), g = (0.5 + rr() * 0.5) * Math.exp(-tt * 18) * (k % 2 === c ? 1 : 0.55);
        if (i < len) d[i] += (rr() < 0.5 ? -1 : 1) * g;
      }
    }
    return b;
  }
  // resposta ao impulso gravada (ex.: a do Sonar): mono ou estéreo, qualquer taxa
  function reamostra(a, ir) {
    const { canais, taxa } = ir, f = a.sampleRate / taxa, len = Math.floor(canais[0].length * f), b = a.createBuffer(2, len, a.sampleRate);
    for (let c = 0; c < 2; c++) {
      const src = canais[Math.min(c, canais.length - 1)], d = b.getChannelData(c);
      for (let i = 0; i < len; i++) { const x = i / f, j = Math.floor(x), fr = x - j; d[i] = (src[j] || 0) * (1 - fr) + (src[j + 1] || 0) * fr; }
      // sala mono: o lado direito sai um tiquinho atrasado e invertido nas reflexões, pra abrir o estéreo
      if (canais.length === 1 && c === 1) { const atr = Math.floor(0.011 * a.sampleRate); for (let i = len - 1; i >= atr; i--) d[i] = d[i - atr] * 0.92; for (let i = 0; i < atr; i++) d[i] *= 0.3; }
    }
    // normaliza a energia pra sala gravada não sair mais alta que as nossas
    let e = 0; for (let c = 0; c < 2; c++) for (const v of b.getChannelData(c)) e += v * v;
    const alvo = 400, k = Math.sqrt(alvo / Math.max(1e-9, e)) * (a.sampleRate / 44100) ** 0.5;
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= k; }
    return b;
  }
  function defineSala(tipo, proprio) {
    if (proprio) IR_PROPRIO = proprio;
    SALA = tipo === 'propria' && !IR_PROPRIO ? 'concerto' : tipo;
    IR = null;
    for (const cv of CONVOLVERS) { try { cv.buffer = impulso(cv.context); } catch (e) { CONVOLVERS.delete(cv); } }
  }
  // barramento: entrada -> compressor -> ganho -> saída (+ sala)
  function barramento(a, destino, ganho = 1, sala = 0.27) {
    const entrada = a.createGain(), comp = a.createDynamicsCompressor(), saida = a.createGain();
    comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 2.5; comp.attack.value = 0.03; comp.release.value = 0.3;
    saida.gain.value = GANHO_BASE * ganho;
    if (!IR || IR.sampleRate !== a.sampleRate || IR.tipo !== SALA) { IR = impulso(a); IR.tipo = SALA; }
    const cv = a.createConvolver(), ret = a.createGain(), envio = a.createGain();
    cv.buffer = IR; ret.gain.value = sala * 1.3; envio.gain.value = 0.55;
    entrada.connect(comp); entrada.connect(envio); envio.connect(cv); cv.connect(ret); ret.connect(saida);
    comp.connect(saida); saida.connect(destino);
    if (!(typeof OfflineAudioContext !== 'undefined' && a instanceof OfflineAudioContext)) CONVOLVERS.add(cv);
    // quem está mais no fundo do palco manda mais pra sala (entra direto no eco, sem passar pelo envio geral)
    entrada.envioBus = cv;
    return { entrada, saida, sala: ret, envio: cv };
  }
  /* Uma nota tocada por um músico.
     - Nota longa usa a gravação sustentada; se durar mais que ela, emenda pedaços do meio com fade cruzado.
     - Força muda o timbre: tocar de leve é mais escuro (filtro), não só mais baixo.
     - Vibrato entra devagar nas notas longas (corda, voz, sopro), como músico de verdade.
     - Legato: a nota nova nasce sem o ataque e a velha some por baixo; nas cordas e vozes, às vezes desliza (portamento).
     - Cada um senta num lugar: esquerda/direita e frente/fundo (o fundo é mais escuro e tem mais sala). */
  const XF = 0.45, PICO_CRESC = 3.5;
  const PANORAMA = {
    violin: -0.42, viola: 0.08, cello: 0.32, contrabass: 0.5, orchestral_harp: -0.6, celesta: -0.5, acoustic_grand_piano: -0.3,
    flute: -0.18, piccolo: -0.25, oboe: 0.12, clarinet: -0.12, bassoon: 0.2, english_horn: 0.15,
    french_horn: -0.38, trumpet: 0.12, trombone: 0.32, tuba: 0.42, timpani: -0.05, bumbo: 0.15, caixa: 0.2, prato: 0.28, gongo: 0.3, triangulo: 0.25, pandeiro: 0.2,
    glockenspiel: 0.35, marimba: 0.3, xylophone: 0.32, tubular_bells: 0.25, choir_aahs: 0.02, voice_oohs: -0.02
  };
  // frente (0) a fundo (1) do palco, por família
  const FUNDO = { cordas: 0.12, baixos: 0.2, teclas: 0.25, dedilhadas: 0.25, madeiras: 0.4, vozes: 0.5, metais: 0.6, percussao: 0.7, sintetizadores: 0.2 };
  // vibrato que a gente acrescenta (cents); gravação de orquestra já tem o dela, então ali é só um toque
  const VIBRATO = { cordas: [4, 10], vozes: [3, 8], madeiras: [3, 7], metais: [2, 4] };
  const SEM_VIBRATO = new Set(['clarinet', 'tuba', 'church_organ', 'bagpipe', 'harpsichord']);
  // naipe: coral e cordas de sintetizador são uma gravação só; duas cópias atrasadas que oscilam um pouquinho
  // (cada uma pra um lado) fazem soar como várias pessoas cantando/tocando juntas
  const ENSEMBLE = new Set(['choir_aahs', 'voice_oohs', 'synth_choir', 'synth_strings_1', 'string_ensemble_1', 'string_ensemble_2']);
  class Voz {
    constructor(a, dest, inst, n, t, vel, fim, art = 'sus', opc = {}) {
      const cfg = INST[inst], fam = cfg[3], perc = fam === 'percussao' && !cfg[4];
      const am = escolhe(inst, n, vel, art, perc || art !== 'sus' || opc.varia);
      this.ok = !!(am && am.buf); if (!this.ok) return;
      const desafina = (Math.random() - 0.5) * (perc ? 40 : 8); // ±4 cents (percussão: cada batida sai um pouco diferente)
      this.a = a; this.buf = am.buf; this.rate = Math.pow(2, (n - am.raiz) / 12 + desafina / 1200);
      this.sust = !!cfg[4] && (art === 'sus' || art === 'trem'); this.rel = art === 'curto' ? 0.15 : cfg[7];
      // fim de frase (ou antes de uma pausa): a nota vai esvaindo em vez de cortar
      if (opc.respira && this.sust) this.rel = Math.max(this.rel, opc.respira);
      // tenuto e fermata: segura o som inteiro e solta sem pressa
      if (opc.sustenta) this.rel = Math.max(this.rel, this.sust ? 0.7 : this.rel * 1.3);
      this.iniLoop = Math.max(0.5, this.buf.duration * 0.35);
      this.out = a.createGain();
      // força e distância viram cor: filtro passa-baixa por nota
      const fundo = FUNDO[fam] || 0.25, fv = vel / 127;
      let corte = am.camadas ? 7000 + fv * 13000 : 1600 + Math.pow(fv, 1.5) * 17000;
      corte *= 1 - fundo * 0.38;
      let ult = this.out;
      if (corte < 17500 && a.createBiquadFilter) { const f = a.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.45; f.frequency.value = Math.max(900, corte); this.out.connect(f); ult = f; }
      if (opc.curva?.length) {
        const expressao = a.createGain();
        expressao.gain.setValueAtTime(1, t);
        for (const [atraso, ganho] of opc.curva) if (atraso > 0) expressao.gain.linearRampToValueAtTime(ganho, t + atraso);
        ult.connect(expressao); ult = expressao;
      }
      if (ENSEMBLE.has(inst) && !am.orquestral && this.sust && a.createDelay && a.createStereoPanner && a.createOscillator) {
        const soma = a.createGain(); soma.gain.value = 0.66; ult.connect(soma); this.lfos = [];
        for (const [atraso, freq, lado] of [[0.013, 0.31, -0.6], [0.021, 0.44, 0.6]]) {
          const dl = a.createDelay(0.06), lfo = a.createOscillator(), prof = a.createGain(), gg = a.createGain(), pn = a.createStereoPanner();
          dl.delayTime.value = atraso + Math.random() * 0.004; lfo.frequency.value = freq * (0.85 + Math.random() * 0.3); prof.gain.value = 0.0024;
          lfo.connect(prof); prof.connect(dl.delayTime); lfo.start(t); this.lfos.push(lfo);
          gg.gain.value = 0.45; pn.pan.value = lado; ult.connect(dl); dl.connect(gg); gg.connect(pn); pn.connect(soma);
        }
        ult = soma;
      }
      const pan = PANORAMA[inst];
      if (pan && a.createStereoPanner) { const p = a.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan + (Math.random() - 0.5) * 0.06)); ult.connect(p); ult = p; }
      ult.connect(dest);
      const envio = opc.envio || dest.envioBus;
      if (envio && fundo > 0.15) { const e = a.createGain(); e.gain.value = (fundo - 0.15) * 0.55; ult.connect(e); e.connect(envio); this.envio = e; }
      // com camadas de força, a gravação já tem a cor certa: o volume varia menos
      const curva = am.camadas ? (am.forte ? 0.55 : 0.75) : 1.25;
      const pico = Math.max(0.0001, am.g * 0.9 * Math.pow(vel / 127, curva) * 0.5 * (perc ? 0.88 + Math.random() * 0.24 : 1));
      const leg = opc.legato && this.sust;
      const ata = leg ? 0.075 : art === 'sus' ? Math.min(cfg[6], 0.08) : 0.004, g = this.out.gain;
      g.setValueAtTime(0.0001, t);
      const longa = fim != null ? fim - t : 0;
      if (this.sust && longa > 1.6) {
        // nota longa respira: entra um pouco abaixo, cresce até perto do meio e relaxa (como um arco de verdade)
        const ini = leg ? 0.85 : 0.68;
        g.linearRampToValueAtTime(pico * ini, t + ata); g.linearRampToValueAtTime(pico * 1.06, t + longa * 0.5); g.linearRampToValueAtTime(pico * 0.8, fim);
      } else g.linearRampToValueAtTime(pico, t + ata);
      // vibrato que chega depois
      const vb = VIBRATO[fam];
      if (vb && this.sust && longa > 0.7 && !SEM_VIBRATO.has(inst) && a.createOscillator) {
        const prof = am.orquestral ? vb[0] : vb[1], lfo = a.createOscillator(), lg = a.createGain();
        lfo.frequency.value = 4.9 + Math.random() * 0.9;
        lg.gain.setValueAtTime(0, t); lg.gain.setValueAtTime(0, t + 0.28); lg.gain.linearRampToValueAtTime(prof * (0.75 + fv * 0.5), t + Math.min(1.1, longa * 0.6));
        lfo.connect(lg); lfo.start(t); this.lfo = lfo; this.lfoG = lg;
      }
      this.fontes = []; this.fim = null; this.ate = t;
      // legato: começa depois do ataque da gravação; portamento: escorrega da nota anterior
      this.seg(t, leg ? Math.min(0.09, this.buf.duration * 0.1) : 0, false, leg && opc.legato.rateDe ? opc.legato.rateDe : null);
      if (fim != null) this.soltar(fim);
    }
    seg(t, off, fade, rateDe) {
      const a = this.a, s = a.createBufferSource(), g = a.createGain();
      s.buffer = this.buf; s.connect(g); g.connect(this.out);
      if (rateDe) { s.playbackRate.setValueAtTime(rateDe, t); s.playbackRate.setValueAtTime(rateDe, t + 0.015); s.playbackRate.exponentialRampToValueAtTime(this.rate, t + 0.11); }
      else s.playbackRate.value = this.rate;
      if (this.lfoG && s.detune) this.lfoG.connect(s.detune);
      const real = Math.max(0.1, (this.buf.duration - 0.3 - off) / this.rate);
      // Em notas agudas, a amostra pode terminar antes da sobreposição padrão.
      const sobreposicao = Math.min(XF, real / 2);
      if (fade) {
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(1, t + Math.min(this.sobreposicao, sobreposicao));
      } else g.gain.value = 1;
      if (this.sust) { g.gain.setValueAtTime(1, t + real - sobreposicao); g.gain.linearRampToValueAtTime(0, t + real); }
      s.start(t, off); s.stop(t + (this.sust ? real : this.buf.duration / this.rate) + 0.02);
      this.fontes.push(s); if (this.fontes.length > 4) this.fontes.shift();
      this.ate = t + real - sobreposicao;
      this.sobreposicao = sobreposicao;
    }
    estender(ate) {
      if (!this.ok || !this.sust) return;
      const lim = this.fim != null ? Math.min(ate, this.fim) : ate; let n = 0;
      while (this.ate < lim && n++ < 60) this.seg(this.ate, this.iniLoop * (0.85 + Math.random() * 0.3), true);
    }
    soltar(t) {
      if (!this.ok || this.fim != null) return;
      t = Math.max(t, this.a.currentTime); this.fim = t;
      this.estender(t + 0.05);
      const g = this.out.gain; g.cancelScheduledValues(t); g.setTargetAtTime(0.0001, t, this.rel / 3.5);
      const acaba = t + this.rel * 1.6 + 0.05;
      for (const s of this.fontes) try { s.stop(acaba); } catch {}
      if (this.lfo) try { this.lfo.stop(acaba); } catch {}
      for (const l of this.lfos || []) try { l.stop(acaba + 0.1); } catch {}
    }
    // legato: a nota seguinte já começou, esta some por baixo dela (rápido, sem buraco)
    cortar(t) {
      if (!this.ok) return;
      const g = this.out.gain; g.cancelScheduledValues(t); g.setTargetAtTime(0.0001, t + 0.02, 0.035);
      const acaba = t + 0.25;
      for (const s of this.fontes) try { s.stop(acaba); } catch {}
      if (this.lfo) try { this.lfo.stop(acaba); } catch {}
      for (const l of this.lfos || []) try { l.stop(acaba + 0.1); } catch {}
      this.fim = t;
    }
  }

  /* ---------- tambores sintetizados (bateria simples pra aventura, sci-fi e pop) ---------- */
  let RUIDO = null;
  function ruido(a) { if (!RUIDO || RUIDO.sampleRate !== a.sampleRate) { RUIDO = a.createBuffer(1, a.sampleRate, a.sampleRate); const d = RUIDO.getChannelData(0), r = rng(5); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1; } return RUIDO; }
  function tambor(a, dest, tipo, t, vel) {
    const v = vel / 127, g = a.createGain(); g.connect(dest);
    if (tipo === 'bumbo') {
      const o = a.createOscillator(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      g.gain.setValueAtTime(1.1 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35); o.connect(g); o.start(t); o.stop(t + 0.4);
    } else {
      const s = a.createBufferSource(), f = a.createBiquadFilter(); s.buffer = ruido(a);
      f.type = tipo === 'chimbal' ? 'highpass' : 'bandpass'; f.frequency.value = tipo === 'chimbal' ? 7000 : 1800; f.Q.value = 0.8;
      const d = tipo === 'chimbal' ? 0.05 : 0.18;
      g.gain.setValueAtTime((tipo === 'chimbal' ? 0.25 : 0.6) * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
      s.connect(f); f.connect(g); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.02);
      if (tipo === 'caixa') { const o = a.createOscillator(), g2 = a.createGain(); o.frequency.value = 190; g2.gain.setValueAtTime(0.4 * v, t); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.1); o.connect(g2); g2.connect(dest); o.start(t); o.stop(t + 0.12); }
    }
  }
  const BATERIAS = {
    marcha: { bumbo: [0, 2], caixa: [1, 3, 3.5], chimbal: [] },
    rock: { bumbo: [0, 1.5, 2.5], caixa: [1, 3], chimbal: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5] },
    eletro: { bumbo: [0, 1, 2, 3], caixa: [1, 3], chimbal: [0.5, 1.5, 2.5, 3.5] },
    suave: { bumbo: [0, 2.5], caixa: [], chimbal: [1, 3] },
    valsa: { bumbo: [0], caixa: [1, 2], chimbal: [] }
  };

  /* ---------- o compositor de cada compasso ----------
     devolve [instrumento | 'bateria:tipo', nota, início (tempos), duração (tempos), força, camada] */
  function nivel(c, t) {
    let v = Math.max(0, Math.min(1, (t - (c.de || 0)) / 0.12));
    if (c.ate != null) v *= Math.max(0, Math.min(1, (c.ate + 0.08 - t) / 0.08));
    return v;
  }
  function compasso(m, sem, k, p) {
    const t = p.tensao, e = p.energia == null ? 0.5 : p.energia, br = p.brilho == null ? 0.5 : p.brilho;
    const out = [], B = m.comp, g0 = m.prog[Math.floor(k / m.porAcorde) % m.prog.length], novoAcorde = k % m.porAcorde === 0;
    const tri = d => [0, 2, 4].map(x => g0 + x + d);
    m.camadas.forEach((c, ci) => {
      if (p.mudas && p.mudas.has(ci)) return;
      const lv = nivel(c, t); if (lv <= 0.01) return;
      const r = rng(sem, k, ci, strId(c.tipo)), en = 0.55 + 0.45 * t;
      const v = x => Math.round(Math.max(20, Math.min(127, x * en * (0.88 + r() * 0.2))));
      const oit = c.oit + ((c.tipo === 'melodia' || c.tipo === 'arpejo') && br > 0.8 ? 1 : 0) + (c.tipo === 'pad' && br < 0.2 ? -1 : 0);
      const add = (n, b, d, vel, op) => { if (INST[c.inst]) out.push([c.inst, encaixa(c.inst, n), b, d, v(vel), ci, op]); };
      const sustenta = INST[c.inst] && INST[c.inst][4];
      // dobra em oitava (o som "de cinema" quando a música cresce): só se a oitava de baixo cabe no instrumento
      const dobra = (n, b, d, vel, op) => { const nn = encaixa(c.inst, n); if (INST[c.inst] && nn - 12 >= INST[c.inst][0]) out.push([c.inst, nn - 12, b, d, v(vel * 0.78), ci, op]); };
      const dobrando = t > 0.72 && ['cordas', 'madeiras', 'metais', 'vozes'].includes(INST[c.inst] && INST[c.inst][3]);
      const durAc = B * m.porAcorde;
      switch (c.tipo) {
        case 'drone':
          if (!novoAcorde) break;
          add(grau(m, g0, oit), 0, durAc + 0.3, 90);
          if (c.quinta) add(grau(m, g0 + 4, oit), 0, durAc + 0.3, 70);
          if (c.cluster && t > 0.3) add(grau(m, g0, oit) + 1, 0, durAc + 0.3, 55);
          break;
        case 'pad': {
          if (!novoAcorde) break;
          // às vezes a terça chega atrasada: a quarta segura e resolve (o "suspiro" 4-3 que dá saudade)
          const sus = t > 0.35 && B >= 3 && r() < 0.35;
          for (const gg of tri(0)) {
            if (sus && gg === g0 + 2) { const meio = Math.min(B, 2); add(grau(m, g0 + 3, oit), 0, meio + 0.05, 74); add(grau(m, gg, oit), meio, durAc - meio + 0.4, 70); continue; }
            add(grau(m, gg, oit), 0, durAc + 0.4, 72, { respira: 1.4 });
          }
          if (c.cluster) add(grau(m, g0, oit) + 1, 0, durAc + 0.4, 55);
          break;
        }
        case 'tremolo':
          if (!novoAcorde) break;
          add(grau(m, g0 + 4, oit), 0, durAc + 0.3, 70);
          add(grau(m, g0 + 7, oit), 0, durAc + 0.3, 66);
          if (c.cluster || t > 0.85) add(grau(m, g0 + 7, oit) + 1, 0, durAc + 0.3, 60);
          break;
        case 'ostinato': {
          const pd = c.padrao, dv = B / pd.length;
          pd.forEach((x, i) => {
            if (x < 0) return;
            if ((t < 0.3 || e < 0.3) && i % 2 === 1 && (c.de || 0) < 0.2) return; // com pouca tensão/energia o ostinato fica pela metade
            const n = grau(m, g0 + [0, 2, 4][x % 3], oit) + (x >= 3 ? 12 : 0);
            add(n, i * dv, c.curto ? dv * 0.8 : dv * 1.2, i % 4 === 0 ? 100 : 80);
          });
          break;
        }
        case 'arpejo': {
          const div = (c.div || 2) * (e > 0.78 ? 2 : 1), n = B * div, ordem = r() < 0.5 ? [0, 1, 2, 3, 2, 1] : [0, 2, 1, 3, 1, 2];
          for (let i = 0; i < n; i++) {
            if (c.esparso && r() < c.esparso * (1 - t)) continue;
            const x = ordem[i % ordem.length], gg = x === 3 ? g0 + 7 : g0 + x * 2;
            add(grau(m, gg, oit), i / div, 2.5, i === 0 ? 92 : 70);
          }
          break;
        }
        case 'acordes': { // violão/piano batendo o acorde no ritmo
          for (const b of c.ritmo || [0, 1.5, 2.5]) for (const [j, gg] of tri(0).entries()) add(grau(m, gg, oit), b + j * 0.02, 0.9, b === 0 ? 92 : 74);
          break;
        }
        case 'baixo':
          for (const b of c.ritmo) {
            if (b >= B) continue;
            if (c.esparso && r() < c.esparso) continue;
            const gg = b === 0 || r() < 0.6 ? g0 : g0 + 4;
            add(grau(m, gg, oit), b, c.longo ? B : 0.9, b === 0 ? 100 : 82);
          }
          if (e > 0.7 && r() < 0.5) add(grau(m, g0 + 4, oit), B - 0.5, 0.45, 80);
          // o baixo "anda" até o próximo acorde: nota vizinha no último tempo
          else if (k % m.porAcorde === m.porAcorde - 1 && r() < 0.4 && !c.longo) {
            const prox = m.prog[Math.floor((k + 1) / m.porAcorde) % m.prog.length];
            if (prox !== g0) add(grau(m, prox + (prox > g0 ? -1 : 1), oit), B - 1, 0.95, 78);
          }
          break;
        case 'pulso': {
          if (c.coracao) { add(grau(m, g0, oit), 0, 1, 105); add(grau(m, g0, oit), 0.4, 1, 80); if (t > 0.85) { add(grau(m, g0, oit), 2, 1, 100); add(grau(m, g0, oit), 2.4, 1, 76); } break; }
          for (const b of c.ritmo) if (b < B) add(grau(m, g0, oit), b, 1, (b === 0 ? 112 : 88) * (c.leve ? 0.7 : 1));
          if ((t > 0.8 || e > 0.75) && r() < 0.5) add(grau(m, g0, oit), B - 0.5, 0.5, 90);
          break;
        }
        case 'bateria': {
          const pd = BATERIAS[c.estilo] || BATERIAS.rock;
          for (const tipo of ['bumbo', 'caixa', 'chimbal']) for (const b of pd[tipo]) {
            if (b >= B) continue;
            if (tipo === 'chimbal' && e < 0.35 && b % 1) continue;
            out.push(['bateria:' + tipo, 0, b, 0.2, v(tipo === 'bumbo' ? 110 : 90), ci]);
          }
          if (e > 0.75) for (const b of [B - 0.5, B - 0.25]) out.push(['bateria:caixa', 0, b, 0.2, v(80), ci]);
          break;
        }
        case 'golpe':
          if (!novoAcorde && r() > 0.35) break;
          add(grau(m, g0, oit), 0, 1.4, 108);
          add(grau(m, g0 + 4, oit), 0, 1.4, 96);
          if (c.cluster) add(grau(m, g0, oit) + 1, 0, 1.4, 90);
          break;
        case 'tema': {
          // seções de 2 voltas do tema; cada seção usa uma variação (a primeira é sempre o original)
          const nb = c.compassos, sec = Math.floor(k / (nb * 2)), rs = rng(sem, sec, 313);
          const VAR = ['original', 'acorde', 'invertido', 'aumentado', 'sequencia', 'oitava'];
          let v = sec === 0 ? 'original' : VAR[1 + Math.floor(rs() * (VAR.length - 1))];
          if (c.resposta) { if (t < 0.62 || sec === 0) break; v = ['acorde', 'oitava', 'original'][sec % 3]; }
          const aum = v === 'aumentado' ? 2 : 1, j = Math.floor(k / aum) % nb, sub = k % aum;
          const g1 = c.motivo[0][2], gAc = g0 - m.prog[0];
          let mot = c.motivo;
          if (v === 'sequencia') { const meia = Math.max(1, Math.ceil(c.motivo.length / 2)); const f = c.motivo.slice(0, meia), larg = Math.max(...f.map(x => x[0] + x[1])) || B; mot = []; for (let q = 0; q * larg < nb * B; q++) for (const x of f) mot.push([x[0] + q * larg, x[1], x[2] - q]); }
          // resposta entra meio compasso atrasada, uma terça acima (cânone)
          const atraso = c.resposta ? B / 2 : 0;
          for (const [b0, d0, g] of mot) {
            const b = (b0 + atraso) / aum * 1, bAbs = b0 * aum + atraso, ini = (j * aum + sub) * B, ini2 = ini + B;
            void b;
            if (bAbs < ini || bAbs >= ini2) continue;
            let gg = g;
            if (v === 'acorde') gg = g + gAc;
            if (v === 'invertido') gg = g1 - (g - g1) + gAc;
            if (c.resposta) gg += 2;
            const oitX = (v === 'oitava' ? 1 : 0) + (c.desloca || 0);
            const fimMotivo = b0 + d0 >= Math.max(...mot.map(x => x[0] + x[1])) - 0.01;
            const dd = Math.max(0.3, d0 * aum * (sustenta ? (fimMotivo ? 1.5 : 1.04) : 0.9)), op = fimMotivo && sustenta ? { respira: 1.8 } : undefined;
            add(grau(m, gg, oit + oitX), bAbs - ini, dd, fimMotivo ? 84 : 96, op);
            if (dobrando && !c.resposta) dobra(grau(m, gg, oit + oitX), bAbs - ini, dd, 96, op);
          }
          break;
        }
        case 'melodia': {
          // Frase de 4 compassos (pergunta em 2, resposta em 2). A melodia sobe até um ponto alto perto do
          // 3º compasso e volta; a pergunta termina suspensa numa nota do acorde, a resposta repousa na tônica.
          // O ritmo do 1º compasso volta no 3º (é isso que faz a frase parecer "a mesma ideia").
          const fr = Math.floor(k / 4), q = k % 4, rf = rng(sem, fr, ci, 991);
          const toca = rf() < (c.dens || 0.5) * (0.6 + 0.4 * t) + 0.2;
          if (!toca) break;
          const ritmos = c.longa ? [[0, 2], [0, 1.5, 3], [0, 3], [0, 1, 2]] : (e > 0.7 ? [[0, 0.5, 1, 1.5, 2, 2.5, 3], [0, 0.5, 1, 2, 2.5, 3, 3.5], [0, 0.75, 1.5, 2, 3]] : [[0, 1, 2, 3], [0, 0.5, 1, 2, 3], [0, 1.5, 2, 3], [0, 0.5, 1, 1.5, 2, 3], [0, 2, 2.5, 3]]);
          const ritA = ritmos[Math.floor(rf() * ritmos.length)], ritB = ritmos[Math.floor(rf() * ritmos.length)];
          const cad = c.longa ? [0] : [0, B >= 4 ? 2 : 1];
          let rit = (q === 0 || q === 2 ? ritA : q === 1 ? ritB : cad).filter(b => b < B);
          const centro = 7, pico = centro + 3 + Math.floor(rf() * 3), base = rf() < 0.5 ? 0 : 2;
          const tons = [g0, g0 + 2, g0 + 4];
          const perto = x => { let mlh = x, d = 99; for (let o = -14; o <= 14; o += 7) for (const tt of tons) { const y = tt + o; if (Math.abs(y - x) < d) { d = Math.abs(y - x); mlh = y; } } return mlh; };
          let ant = null;
          rit.forEach((b, i) => {
            const ult = i === rit.length - 1, pos = (q * B + b) / (4 * B);
            // arco: sobe até ~60% da frase, desce até o fim
            const alvo = centro + base + (pos < 0.6 ? pos / 0.6 : (1 - pos) / 0.4) * (pico - centro - base);
            let gg = Math.round(alvo);
            const forte = b === 0 || b === B / 2 || b % 1 === 0 && B % 2 === 1 && b === 1;
            if (forte || ult) gg = perto(gg); // tempo forte: nota do acorde
            else if (ant != null && Math.abs(gg - ant) > 2) gg = ant + Math.sign(gg - ant) * 2; // tempo fraco: anda por grau
            if (ult && q === 3) gg = perto(centro); // repousa perto do centro
            if (ant === gg && !forte && r() < 0.6) gg += r() < 0.5 ? 1 : -1;
            ant = gg;
            const prox = ult ? B : rit[i + 1];
            let d = (prox - b) * (sustenta ? 1.06 : 0.9);
            // força segue o desenho: mais alto mais forte, tempo forte um pouco mais, final mais suave
            let vel = 82 + (gg - centro) * 3 + (forte ? 6 : 0) - i * 1.5;
            const op = {};
            if (ult) {
              vel = q === 3 ? 72 : 80;
              // a última nota da frase segura e vai esvaindo por cima do respiro, em vez de parar seco
              if (sustenta) { d = (B - b) + B * (q === 3 ? 0.9 : 0.35); op.respira = q === 3 ? 2.2 : 1.1; }
            }
            // apojatura: no começo do 2º e do 4º compasso, uma nota de fora do acorde que "dói" e resolve descendo
            if (i === 0 && (q === 1 || q === 3) && t > 0.3 && sustenta && rf() < 0.45 && prox - b >= 1) {
              const meia = (prox - b) / 2;
              add(grau(m, gg + 1, oit), b, meia * 1.05, vel + 8); if (dobrando) dobra(grau(m, gg + 1, oit), b, meia * 1.05, vel + 8);
              add(grau(m, gg, oit), b + meia, d - meia, vel - 6, op); if (dobrando) dobra(grau(m, gg, oit), b + meia, d - meia, vel - 6, op);
              return;
            }
            add(grau(m, gg, oit), b, Math.max(0.4, d), vel, op);
            if (dobrando) dobra(grau(m, gg, oit), b, Math.max(0.4, d), vel, op);
          });
          break;
        }
      }
    });
    return out;
  }

  // saturação suave (tanh): quase linear no volume normal, arredonda os picos como fita
  let CURVA = null;
  function curvaFita() { if (CURVA) return CURVA; const n = 2048; CURVA = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; CURVA[i] = Math.tanh(x * 1.25) / Math.tanh(1.25); } return CURVA; }

  /* ---------- o motor ---------- */
  const ADIANTE = 1.2;
  class Motor {
    constructor(ctx, destino) {
      this.a = ctx; this.offline = typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext;
      // mistura final: música (com filtro de brilho) + ao vivo -> limitador -> destino
      this.mix = ctx.createGain();
      this.lim = ctx.createDynamicsCompressor();
      this.lim.threshold.value = -4; this.lim.knee.value = 2; this.lim.ratio.value = 20; this.lim.attack.value = 0.002; this.lim.release.value = 0.12;
      this.saida = ctx.createGain();
      // a cadeia de mixagem de estúdio: tira o embolado dos médios-graves, dá ar em cima, um tiquinho de saturação de fita
      const eq = (tipo, f, g, q) => { const b = ctx.createBiquadFilter(); b.type = tipo; b.frequency.value = f; b.gain.value = g; if (q) b.Q.value = q; return b; };
      const graves = eq('lowshelf', 95, 1.2), barro = eq('peaking', 320, -1.6, 0.9), ar = eq('highshelf', 9500, 1.4);
      const fita = ctx.createWaveShaper(); fita.curve = curvaFita(); fita.oversample = '2x';
      const pre = ctx.createGain(), pos = ctx.createGain(); pre.gain.value = 0.85; pos.gain.value = 0.88; // (sai ~2,5 dB mais baixo: o legato e as dobras somam volume)
      this.mix.connect(graves); graves.connect(barro); barro.connect(ar); ar.connect(pre); pre.connect(fita); fita.connect(pos); pos.connect(this.lim);
      this.lim.connect(this.saida); this.saida.connect(destino);
      this.legatos = new WeakMap(); // destino -> instrumento -> última nota (pra ligar as notas de uma frase)
      this.filtro = ctx.createBiquadFilter(); this.filtro.type = 'lowpass'; this.filtro.Q.value = 0.5; this.filtro.connect(this.mix);
      this.p = { tensao: 0.3, energia: 0.5, brilho: 0.6, mudas: new Set() };
      this.musica = null; this.bus = null; this.camadas = {}; this.k = 0; this.proxT = 0; this.timer = 0;
      this.ouvintes = new Set(); this.pads = []; this.parando = null;
      this.aoVivo = null; this.vozesVivo = new Map();
      this.brilho(this.p.brilho);
    }
    on(fn) { this.ouvintes.add(fn); return () => this.ouvintes.delete(fn); }
    emite(ev) { for (const f of this.ouvintes) try { f(ev); } catch {} }
    carregar(m) { return Promise.all(instsDe(m).map(i => carregaInst(this.a, i))); }
    get bpm() { return this.musica ? this.musica.bpm * (0.8 + 0.45 * this.p.energia) : 100; }
    get durCompasso() { return this.musica ? this.musica.comp * 60 / this.bpm : 2; }

    tocar(m, semente, quando) {
      const a = this.a;
      if (this.bus) this.desligaBus(2.5);
      this.musica = m; this.semente = semente >>> 0 || 1; this.eletro = m.camadas.some(c => c.tipo === 'bateria' && c.estilo === 'eletro'); this.k = 0; this.parando = null; this.pads = [];
      this.bus = barramento(a, this.filtro, m.ganho || 1, m.sala != null ? m.sala : 0.27);
      this.camadas = {};
      m.camadas.forEach((c, ci) => {
        const g = a.createGain(), v = (c.vol || 0.5) * nivel(c, this.p.tensao); g.gain.value = v; g.connect(this.bus.entrada);
        // o eco de quem está no fundo do palco passa por aqui: calar a camada cala o eco dela também
        const e = a.createGain(); e.gain.value = v; e.connect(this.bus.envio); g.envioBus = e; g.envioG = e;
        this.camadas[ci] = g;
      });
      this.proxT = quando != null ? quando : a.currentTime + 0.15;
      this.emite({ tipo: 'musica', musica: m, semente: this.semente });
      if (!this.offline) { clearInterval(this.timer); this.timer = setInterval(() => this.tick(), 90); this.tick(); }
    }
    desligaBus(fade) {
      const b = this.bus, t = this.a.currentTime; this.bus = null;
      if (!b) return;
      b.saida.gain.cancelScheduledValues(t); b.saida.gain.setTargetAtTime(0.0001, t, fade / 4);
      if (!this.offline) setTimeout(() => { try { b.saida.disconnect(); } catch {} }, fade * 1000 + 500);
    }
    parar(fade = 1.5) { clearInterval(this.timer); this.timer = 0; this.desligaBus(fade); this.musica = null; this.emite({ tipo: 'parou' }); }

    set(k, v) {
      v = Math.max(0, Math.min(1, +v)); this.p[k] = v;
      if (k === 'tensao') this.niveis();
      if (k === 'brilho') this.brilho(v);
    }
    brilho(v) { const f = v >= 0.5 ? 20000 : 900 * Math.pow(2, v * 2 * 4.4); this.filtro.frequency.setTargetAtTime(Math.min(20000, f), this.a.currentTime, 0.3); }
    mudo(ci, on) { if (on) this.p.mudas.add(ci); else this.p.mudas.delete(ci); this.niveis(); }
    niveis(quando) {
      if (!this.musica) return;
      const t = this.tensaoEfetiva(), q = Math.max(this.a.currentTime, quando || 0);
      this.musica.camadas.forEach((c, ci) => { const g = this.camadas[ci]; if (!g) return; const v = this.p.mudas.has(ci) ? 0 : (c.vol || 0.5) * nivel(c, t); g.gain.setTargetAtTime(v, q, quando ? 0.02 : 0.6); if (g.envioG) g.envioG.gain.setTargetAtTime(v, q, quando ? 0.02 : 0.6); });
    }
    tensaoEfetiva() { const vir = this.pads.find(x => x.tipo === 'virada' && this.k < x.ate); return Math.min(1, this.p.tensao + (vir ? 0.25 : 0)); }
    camadaAtiva(ci) { const c = this.musica && this.musica.camadas[ci]; return !!c && !this.p.mudas.has(ci) && nivel(c, this.tensaoEfetiva()) > 0.01; }

    // pads de momento: valem a partir do próximo compasso
    pad(tipo) {
      if (!this.musica || this.parando) return;
      const k = this.k;
      if (tipo === 'virada') { this.pads.push({ tipo, de: k, ate: k + 4 }); this.preparaGolpe(k); }
      else if (tipo === 'silencio') { this.pads.push({ tipo, de: k, ate: k + 1 }); this.pads.push({ tipo: 'volta', de: k + 1, ate: k + 2 }); this.preparaGolpe(k + 1, true); this.camadasSilencio(); }
      else if (tipo === 'final') { this.parando = { k }; }
      this.emite({ tipo: 'pad', pad: tipo });
    }
    camadasSilencio() { const t = this.proxT; for (const g of Object.values(this.camadas)) for (const x of [g.gain, g.envioG && g.envioG.gain]) if (x) { x.cancelScheduledValues(t); x.setTargetAtTime(0.0001, t, 0.03); } this.silAte = this.k + 1; }
    preparaGolpe(k, semPrato) { this.golpes = this.golpes || []; this.golpes.push({ k, semPrato }); }

    agendarNota(inst, n, quando, dur, vel, dest, ci, orig, art, opc) {
      const a = this.a;
      if (inst.startsWith('bateria:')) {
        // bumbo e caixa gravados (de orquestra); chimbal e bateria eletrônica sintetizados
        const tp = inst.slice(8), smp = { bumbo: 'bumbo', caixa: 'caixa', prato: 'prato' }[tp];
        if (smp && pronto(smp) && !this.eletro) { const v = new Voz(a, dest, smp, INST[smp][0], quando, vel, quando + 1.5); void v; }
        else tambor(a, dest, tp, quando, vel); this.emite({ tipo: 'nota', inst: 'bateria', n: { bumbo: 36, caixa: 38, chimbal: 42 }[inst.slice(8)], t: quando, dur: 0.1, vel, ci, bateria: true, orig }); return; }
      if (!pronto(inst)) return;
      // articulação: nota curta de corda, metal ou madeira sai em spiccato/staccato
      if (!art) art = dur < 0.34 && INST[inst][4] && temArt(inst, 'curto') ? 'curto' : 'sus';
      opc = opc || {};
      // legato: se a nota anterior do mesmo instrumento neste destino acaba bem quando esta começa
      // (e não está segurando por baixo, como num acorde), elas se emendam
      let mapa = this.legatos.get(dest); if (!mapa) { mapa = new Map(); this.legatos.set(dest, mapa); }
      const ant = mapa.get(inst), fam = INST[inst][3];
      if (ant && Math.abs(quando - ant.t) < 0.025) ant.acorde = true;
      else if (ant && !ant.acorde && art === 'sus' && INST[inst][4] && ant.voz.ok && ant.voz.sust && quando > ant.t + (opc.legato === true ? 0.025 : 0.08) && quando >= ant.fim - 0.14 && quando <= ant.fim + (opc.legato === true ? 0.14 : 0.07) && opc.legato !== false) {
        const salto = n - ant.n;
        // portamento só em corda e voz, em saltos de terça a oitava, e nem sempre (músico escolhe onde escorregar)
        const escorrega = (fam === 'cordas' || fam === 'vozes') && Math.abs(salto) >= 3 && Math.abs(salto) <= 12 && Math.random() < (Math.abs(salto) >= 5 ? 0.45 : 0.2);
        opc = Object.assign({}, opc, { legato: { rateDe: escorrega ? ant.voz.rate * Math.pow(2, 0) : null } });
        if (escorrega) opc.legato.salto = salto;
        ant.voz.cortar(quando + 0.03);
      }
      const v = new Voz(a, dest, inst, n, quando, vel, quando + dur, art, opc);
      if (v.ok) {
        // portamento: a nota nova começa na altura da anterior e escorrega até a sua
        if (opc.legato && opc.legato.salto) { const s0 = v.fontes[0]; if (s0) { const de = v.rate / Math.pow(2, opc.legato.salto / 12); s0.playbackRate.cancelScheduledValues(quando); s0.playbackRate.setValueAtTime(de, quando); s0.playbackRate.setValueAtTime(de, quando + 0.02); s0.playbackRate.exponentialRampToValueAtTime(v.rate, quando + 0.12); } }
        v.estender(quando + dur + 0.1); mapa.set(inst, { voz: v, t: quando, fim: quando + dur, n, acorde: false });
        this.emite({ tipo: 'nota', inst, n, t: quando, dur, vel, ci, orig });
      }
    }
    // o "golpe" que abre a virada e a volta do silêncio: prato ao contrário chegando + golpe de orquestra + tímpano
    golpe(t0, semPrato) {
      const a = this.a, m = this.musica, raiz = grau(m, m.prog[Math.floor(this.k / m.porAcorde) % m.prog.length], 0);
      const dest = this.bus.entrada;
      // prato suspenso crescendo (o pico da gravação fica a 3,5 s do começo) chegando junto com o golpe
      if (!semPrato && pronto('reverse_cymbal')) { const q = t0 - PICO_CRESC; if (q > a.currentTime || this.offline) this.agendarNota('reverse_cymbal', 60, Math.max(0, q), PICO_CRESC + 1.5, 100, dest, -1); }
      if (pronto('prato')) this.agendarNota('prato', 49, t0, 3, 110, dest, -1);
      if (pronto('bumbo')) this.agendarNota('bumbo', 36, t0, 2, 115, dest, -1);
      const ativa = m.camadas.map((c, ci) => [c, ci]).filter(([c, ci]) => INST[c.inst] && INST[c.inst][4] && this.camadaAtiva(ci));
      for (const [c, ci] of ativa.slice(0, 4)) for (const d of [0, 4]) this.agendarNota(c.inst, encaixa(c.inst, grau(m, m.prog[Math.floor(this.k / m.porAcorde) % m.prog.length] + d, c.oit)), t0, 0.25, 118, this.camadas[ci], ci, null, 'curto');
      this.agendarNota('timpani', encaixa('timpani', raiz - 12), t0, 1.2, 120, dest, -1);
    }

    // agenda compassos até o tempo "ate"; o tick do tempo real chama isso, a exportação também
    agendarAte(ate) {
      const m = this.musica; if (!m || !this.bus) return;
      while (this.proxT < ate) {
        const k = this.k, ini = this.proxT;
        // rubato: o último compasso de cada frase de 8 segura um pouquinho (no tempo real; no loop pra jogo não, que precisa fechar exato)
        const segura = !this.offline && k % 8 === 7 ? 1.045 : 1;
        const beat = 60 / this.bpm * segura, dur = m.comp * beat;
        // a frase respira: em 8 compassos a música cresce até o 6º e relaxa (uns 2 dB pra cada lado)
        if (this.bus && this.bus.entrada) { const f = x => 0.84 + 0.16 * Math.sin(Math.PI * Math.min(1, x / 0.72) * 0.5) * (x <= 0.72 ? 1 : Math.max(0, 1 - (x - 0.72) / 0.28 * 0.6)); this.bus.entrada.gain.linearRampToValueAtTime(f(((k % 8) + 1) / 8), ini + dur); }
        const p = { ...this.p, tensao: this.tensaoEfetiva() };
        for (const g of (this.golpes || []).filter(x => x.k === k)) this.golpe(ini, g.semPrato);
        this.golpes = (this.golpes || []).filter(x => x.k > k);
        const sil = this.pads.find(x => x.tipo === 'silencio' && k >= x.de && k < x.ate);
        if (this.silAte != null && k >= this.silAte) { this.silAte = null; this.niveis(ini); }
        if (this.parando) { this.finaliza(ini, beat); return; }
        if (!sil) {
          for (const [inst, n, b, d, vel, ci, op] of compasso(m, this.semente, k, p)) {
            // ninguém toca exatamente no grid: alguns milissegundos pra frente ou pra trás (menos na percussão)
            const tipo = m.camadas[ci] && m.camadas[ci].tipo, solto = tipo === 'bateria' || tipo === 'pulso' ? 0.004 : tipo === 'pad' || tipo === 'drone' ? 0.03 : 0.014;
            const quando = Math.max(0, ini + b * beat + (b === 0 && tipo !== 'pad' ? 0 : (Math.random() - 0.5) * solto)); // (o loop pra jogo começa no 0: nada pode cair antes)
            if (quando < this.a.currentTime + 0.01 && !this.offline) continue;
            this.agendarNota(inst, n, quando, d * beat, vel, this.camadas[ci], ci, null, null, op);
          }
        }
        this.emite({ tipo: 'compasso', k, t: ini, dur, acorde: m.prog[Math.floor(k / m.porAcorde) % m.prog.length] });
        this.proxT += dur; this.k++;
        this.pads = this.pads.filter(x => x.ate > this.k);
        const vir = this.pads.some(x => x.tipo === 'virada'); if (vir !== this._vir) { this._vir = vir; this.niveis(); }
      }
    }
    // final: acorde da tônica bem longo em quem estiver tocando + tímpano rufando, e acabou
    finaliza(t0, beat) {
      const m = this.musica, dest = this.bus.entrada, t = this.tensaoEfetiva();
      const dur = m.comp * beat * 2;
      // rufo de tímpano entrando no acorde final, e o gongo
      this.agendarNota('timpani', encaixa('timpani', m.raiz - 12), t0 - beat * 2, beat * 2 + 1.5, 90, dest, -1, null, 'trem');
      if (pronto('gongo')) this.agendarNota('gongo', 40, t0, 6, 100, dest, -1);
      this.golpe(t0, true);
      m.camadas.forEach((c, ci) => {
        if (this.p.mudas.has(ci) || nivel(c, t) < 0.01 || !INST[c.inst] || c.tipo === 'bateria') return;
        for (const g of [0, 2, 4]) this.agendarNota(c.inst, encaixa(c.inst, grau(m, g, c.oit)), t0, INST[c.inst][4] ? dur : 2, 95, this.camadas[ci], ci);
      });
      clearInterval(this.timer); this.timer = 0;
      const b = this.bus; this.bus = null; this.musica = null; this.parando = null;
      const fim = t0 + dur;
      if (!this.offline) setTimeout(() => { try { b.saida.disconnect(); } catch {} this.emite({ tipo: 'parou' }); }, (fim - this.a.currentTime + 4) * 1000);
      this.emite({ tipo: 'final', t: t0, fim });
    }
    tick() { this.agendarAte(this.a.currentTime + ADIANTE); }

    // barramento novo pro tocador de MIDI (passa pelo limitador, mas não pelo filtro de brilho)
    busMidi() { return barramento(this.a, this.mix, 0.8, 0.25); }

    /* ---------- tocar ao vivo ---------- */
    vivoBus() { if (!this.aoVivo) this.aoVivo = barramento(this.a, this.mix, 1, 0.3); return this.aoVivo; }
    // ajusta: no palco, nota fora da extensão vai pra oitava do instrumento (tuba no Dó central ficava fina e baixinha);
    // na partitura e no estúdio a prévia toca a altura exata, como na reprodução
    notaOn(chave, inst, n, vel, vol = 1, ajusta = false) {
      const a = this.a; if (!INST[inst]) return;
      this.notaOff(chave);
      if (!pronto(inst)) { carregaInst(a, inst); return; }
      const g = a.createGain(); g.gain.value = vol; g.connect(this.vivoBus().entrada);
      // A prévia e o teclado usam a altura da nota, como a reprodução da partitura.
      let nn = Math.max(0, Math.min(127, n));
      if (ajusta) { const [lo, hi] = INST[inst]; if (hi - lo >= 12) { while (nn < lo - 2) nn += 12; while (nn > hi + 2) nn -= 12; } else nn = Math.max(lo - 5, Math.min(hi + 5, nn)); }
      const v = new Voz(a, g, inst, nn, a.currentTime + 0.005, vel, null);
      if (!v.ok) return;
      v.estender(a.currentTime + 1.2); v.g = g; v.criada = Date.now(); v.inst = inst; v.n = nn; v.t = a.currentTime; v.vel = vel;
      this.vozesVivo.set(chave, v);
      if (!this.timerVivo) this.timerVivo = setInterval(() => { for (const [k, x] of this.vozesVivo) { if (Date.now() - x.criada > 60000) this.notaOff(k); else x.estender(this.a.currentTime + 1.2); } }, 300);
    }
    notaOff(chave) {
      const v = this.vozesVivo.get(chave); if (!v) return;
      this.vozesVivo.delete(chave); v.soltar(this.a.currentTime);
      this.emite({ tipo: 'nota', inst: v.inst, n: v.n, t: v.t, dur: this.a.currentTime - v.t, vel: v.vel, ci: -2, vivo: true });
      setTimeout(() => { try { v.g.disconnect(); } catch {} }, 5000);
    }
    soltaTudo() { for (const k of [...this.vozesVivo.keys()]) this.notaOff(k); }
  }

  /* ---------- exportar um loop perfeito ----------
     Renderiza N compassos fora do tempo real, mais a "cauda" (eco e notas soando depois do fim),
     e soma a cauda no começo: quando o arquivo repete, o fim emenda no começo sem corte. */
  async function renderizarLoop(m, { compassos, semente, tensao = 0.5, energia = 0.5, brilho = 0.6, mudas = [], taxa = 44100, cauda = 4, progresso }) {
    const bpm = m.bpm * (0.8 + 0.45 * energia), dur = compassos * m.comp * 60 / bpm;
    const len = Math.ceil((dur + cauda) * taxa), oc = new OfflineAudioContext(2, len, taxa);
    const mt = new Motor(oc, oc.destination);
    mt.set('tensao', tensao); mt.set('energia', energia); mt.set('brilho', brilho); for (const ci of mudas) mt.mudo(ci, true);
    mt.tocar(m, semente, 0);
    mt.k = 0; mt.agendarAte(dur - 1e-6);
    if (progresso) { let p = 0; const iv = setInterval(() => progresso(Math.min(0.99, (p += 0.02))), 200); oc.oncomplete = () => clearInterval(iv); }
    const buf = await oc.startRendering();
    const n = Math.round(dur * taxa), out = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: taxa });
    for (let c = 0; c < 2; c++) {
      const src = buf.getChannelData(c), dst = out.getChannelData(c);
      dst.set(src.subarray(0, n));
      for (let i = n; i < src.length; i++) dst[i - n] += src[i];
    }
    return { buf: out, dur, bpm };
  }

  return { registraBanco, removeBanco, impulso, defineSala, SALAS, get sala() { return SALA; }, GANHO_BASE, INST, FAMILIAS, MODOS, NOMES_MODO, NOTAS, nomeInst, carregaInst, pronto, instsDe, Motor, compasso, grau, naEscala, renderizarLoop, rng, hash, BATERIAS, set base(v) { BASE = v; } };
})();
if (typeof module !== 'undefined') module.exports = OV;
