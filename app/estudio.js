'use strict';
/*
 * Orquestra Viva: o estúdio (rack de canais, piano roll, playlist e mixer, no jeito do FL Studio).
 *
 * Projeto:
 *   canais:   [{ id, nome, inst, vol, pan, sala, corte, mudo, solo, nota }]
 *   padroes:  [{ id, nome, cor, compassos, notas: { idCanal: [{ t, d, n, v }] } }]   t e d em passos (semicolcheias)
 *   playlist: [{ p: idPadrao, c: compasso de início, f: faixa }]
 * O som de cada canal passa por: volume -> filtro (corte) -> panorama -> mix, com envio pra sala (eco).
 */
const ESTUDIO = (() => {
  const PPT = 4; // passos por tempo
  const CORES = ['#e8a33d', '#7ab8ff', '#7fd6a3', '#ff7a45', '#c9b6ff', '#4fe0e0', '#f2d16b', '#ff4d6d', '#b07cff', '#9be36b'];
  const uid = () => Math.random().toString(36).slice(2, 9);
  let ctx = null; // { motor, A, toast, baixar, salvar, paraPartitura }
  const E = {
    p: null, padrao: 0, canal: 0, aba: 'piano', modo: 'padrao', durNota: 2, rolo: { topo: 84, alt: 14, larg: 22 }, faixas: 8,
    tocando: null, gravando: false, segurando: new Map(), sel: null
  };
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const notaMeio = inst => { const r = OV.INST[inst]; if (!r) return 60; let n = 60; while (n < r[0]) n += 12; while (n > r[1]) n -= 12; return n; };
  const NOMES = ['Dó', 'Dó#', 'Ré', 'Ré#', 'Mi', 'Fá', 'Fá#', 'Sol', 'Sol#', 'Lá', 'Lá#', 'Si'];
  const nomeNota = n => NOMES[n % 12] + (Math.floor(n / 12) - 1);

  /* ---------- projeto ---------- */
  function novoCanal(inst, nome) { return { id: uid(), nome: nome || OV.nomeInst(inst), inst, vol: 0.8, pan: 0, sala: 0.3, corte: 1, mudo: false, solo: false, nota: notaMeio(inst) }; }
  function novoPadrao(nome, compassos = 1) { return { id: uid(), nome, cor: CORES[Math.floor(Math.random() * CORES.length)], compassos, notas: {} }; }
  function novo(nome = 'Projeto sem nome') {
    const p = { id: 'e' + Date.now().toString(36), nome, bpm: 110, comp: 4, canais: [], padroes: [], playlist: [] };
    // começa com um kit que dá pra sair batucando
    p.canais.push(novoCanal('bumbo', 'Bumbo'), novoCanal('caixa', 'Caixa'), novoCanal('timpani'), novoCanal('pizzicato_strings'), novoCanal('string_ensemble_1'), novoCanal('french_horn'));
    p.padroes.push(novoPadrao('Padrão 1', 1));
    p.playlist.push({ p: p.padroes[0].id, c: 0, f: 0 });
    return p;
  }
  const passosCompasso = () => E.p.comp * PPT;
  const padraoAtual = () => E.p.padroes[E.padrao];
  const canalAtual = () => E.p.canais[E.canal];
  const notasDe = (pd, cid) => (pd.notas[cid] = pd.notas[cid] || []);
  const fimMusica = () => E.p.playlist.reduce((m, x) => { const pd = E.p.padroes.find(q => q.id === x.p); return Math.max(m, x.c + (pd ? pd.compassos : 1)); }, 0);
  let salvarT = 0;
  function mudou() { clearTimeout(salvarT); salvarT = setTimeout(() => ctx && ctx.salvar && ctx.salvar(E.p), 500); }

  /* ---------- som ---------- */
  // monta a cadeia de cada canal num contexto de áudio (o do app ou um offline, pra exportar)
  function grafo(a, destino) {
    const g = { canais: {}, a };
    const sala = a.createConvolver(); sala.buffer = OV.impulso(a);
    const ret = a.createGain(); ret.gain.value = 0.45; sala.connect(ret); ret.connect(destino);
    const algumSolo = E.p.canais.some(c => c.solo);
    for (const c of E.p.canais) {
      const ent = a.createGain(), vol = a.createGain(), filtro = a.createBiquadFilter(), pan = a.createStereoPanner(), envio = a.createGain(), med = a.createAnalyser();
      filtro.type = 'lowpass'; filtro.Q.value = 0.5; med.fftSize = 512;
      ent.connect(vol); vol.connect(filtro); filtro.connect(pan); pan.connect(destino); pan.connect(med); pan.connect(envio); envio.connect(sala);
      ent.gain.value = OV.GANHO_BASE * 0.9;
      g.canais[c.id] = { ent, vol, filtro, pan, envio, med };
      ajustaCanal(g, c, algumSolo);
    }
    return g;
  }
  function ajustaCanal(g, c, algumSolo) {
    const n = g && g.canais[c.id]; if (!n) return;
    const t = g.a.currentTime, cala = c.mudo || (algumSolo && !c.solo);
    n.vol.gain.setTargetAtTime(cala ? 0 : Math.pow(c.vol, 1.6), t, 0.02);
    n.pan.pan.setTargetAtTime(c.pan, t, 0.02);
    n.envio.gain.setTargetAtTime(c.sala, t, 0.02);
    n.filtro.frequency.setTargetAtTime(c.corte >= 0.99 ? 20000 : 300 * Math.pow(2, c.corte * 6), t, 0.02);
  }
  function ajustaTodos() { if (!E.tocando) return; const s = E.p.canais.some(c => c.solo); for (const c of E.p.canais) ajustaCanal(E.tocando.g, c, s); }
  // tudo que toca numa faixa de passos [de, ate) do modo atual: [{ canal, t (passo absoluto), d, n, v }]
  function eventos(de, ate, modo = E.modo) {
    const out = [], pc = passosCompasso();
    const add = (pd, base) => {
      for (const c of E.p.canais) for (const x of pd.notas[c.id] || []) { const t = base + x.t; if (t >= de && t < ate) out.push({ canal: c, t, d: x.d, n: x.n, v: x.v || 100 }); }
    };
    if (modo === 'padrao') {
      const pd = padraoAtual(), len = pd.compassos * pc;
      for (let volta = Math.floor(de / len); volta * len < ate; volta++) add(pd, volta * len);
    } else for (const cl of E.p.playlist) { const pd = E.p.padroes.find(q => q.id === cl.p); if (pd && cl.c * pc < ate && (cl.c + pd.compassos) * pc > de) add(pd, cl.c * pc); }
    return out;
  }
  // cada "tocar" ganha um número: se parar (ou tocar de novo) enquanto os sons carregam, o pedido velho é ignorado
  let geracao = 0, carregando = false;
  const estaTocando = () => !!E.tocando || carregando;
  function tocar(de = 0) {
    if (!ctx || !E.p) return;
    parar(true);
    const { A, motor } = ctx, minha = ++geracao;
    if (ctx.antesDeTocar) ctx.antesDeTocar();
    carregando = true; renderTopo(); if (ctx.aoMudarTocando) setTimeout(ctx.aoMudarTocando, 0);
    Promise.all(E.p.canais.map(c => OV.carregaInst(A, c.inst))).then(() => {
      if (minha !== geracao) return;
      carregando = false;
      const g = grafo(A, motor.mix), spp = 60 / E.p.bpm / PPT;
      E.tocando = { g, t0: A.currentTime + 0.1 - de * spp, prox: de, spp, timer: setInterval(tick, 25) };
      if (ctx.aoMudarTocando) setTimeout(ctx.aoMudarTocando, 0);
      tick(); desenhaTudo(); anima();
    });
  }
  function tick() {
    const tk = E.tocando; if (!tk) return;
    const { A, motor } = ctx, ate = Math.floor((A.currentTime + 0.25 - tk.t0) / tk.spp);
    if (ate <= tk.prox) return;
    if (E.modo === 'musica') { const fim = fimMusica() * passosCompasso(); if (tk.prox >= fim) { if (A.currentTime > tk.t0 + fim * tk.spp + 1) parar(); return; } }
    for (const x of eventos(tk.prox, ate)) {
      const nos = tk.g.canais[x.canal.id]; if (!nos) continue;
      motor.agendarNota(x.canal.inst, x.n, tk.t0 + x.t * tk.spp, x.d * tk.spp * 0.98, x.v, nos.ent, -5);
    }
    tk.prox = ate;
  }
  function parar(quieto) {
    if (carregando) { carregando = false; geracao++; if (ctx.aoMudarTocando) setTimeout(ctx.aoMudarTocando, 0); if (!quieto) desenhaTudo(); }
    const tk = E.tocando; if (!tk) return;
    clearInterval(tk.timer); E.tocando = null; if (ctx.aoMudarTocando) setTimeout(ctx.aoMudarTocando, 0);
    for (const n of Object.values(tk.g.canais)) { n.vol.gain.cancelScheduledValues(0); n.vol.gain.setTargetAtTime(0, ctx.A.currentTime, 0.05); }
    setTimeout(() => { for (const n of Object.values(tk.g.canais)) try { n.pan.disconnect(); } catch {} }, 1500);
    if (!quieto) desenhaTudo();
  }
  const posAtual = () => E.tocando ? Math.max(0, (ctx.A.currentTime - E.tocando.t0) / E.tocando.spp) : 0;

  /* ---------- gravar tocando (teclado MIDI, do PC ou piano da tela) ---------- */
  function entrada(n, vel, solta) {
    if (!E.p || !E.gravando || !E.tocando) return false;
    const pos = posAtual(), pc = passosCompasso();
    const len = E.modo === 'padrao' ? padraoAtual().compassos * pc : Infinity;
    if (!solta) { E.segurando.set(n, { t: Math.round(pos) % len, v: vel }); return true; }
    const s = E.segurando.get(n); if (!s) return true; E.segurando.delete(n);
    const d = Math.max(1, Math.round(pos) % len - s.t || 1);
    notasDe(padraoAtual(), canalAtual().id).push({ t: s.t, d: d > 0 ? d : 1, n, v: s.v });
    mudou(); desenhaRolo(); renderRack();
    return true;
  }

  /* ---------- exportar ---------- */
  function paraNotas(modo = 'musica') {
    const pc = passosCompasso(), fim = (modo === 'musica' ? Math.max(1, fimMusica()) : padraoAtual().compassos) * pc, spp = 60 / E.p.bpm / PPT, alg = E.p.canais.some(c => c.solo);
    return eventos(0, fim, modo).filter(x => !x.canal.mudo && (!alg || x.canal.solo)).map(x => ({ inst: x.canal.inst, n: x.n, t: x.t * spp, dur: x.d * spp, vel: x.v }));
  }
  async function renderizar(modo = 'musica') {
    const pc = passosCompasso(), fimP = (modo === 'musica' ? Math.max(1, fimMusica()) : padraoAtual().compassos) * pc, spp = 60 / E.p.bpm / PPT;
    const dur = fimP * spp + 3, oc = new OfflineAudioContext(2, Math.ceil(dur * 44100), 44100);
    await Promise.all(E.p.canais.map(c => OV.carregaInst(ctx.A, c.inst)));
    const mt = new OV.Motor(oc, oc.destination), g = grafo(oc, mt.mix);
    for (const x of eventos(0, fimP, modo)) mt.agendarNota(x.canal.inst, x.n, x.t * spp, x.d * spp * 0.98, x.v, g.canais[x.canal.id].ent, -5);
    return oc.startRendering();
  }

  /* ---------- importar ---------- */
  // notas em segundos (MIDI, gravação, partitura) -> projeto com padrões de 8 compassos
  function deNotas(notas, { bpm = 110, nome = 'Projeto', comp = 4, passoMin = 1 } = {}) {
    const p = { id: 'e' + Date.now().toString(36), nome, bpm: Math.round(bpm), comp, canais: [], padroes: [], playlist: [] };
    const spp = 60 / bpm / PPT, pc = comp * PPT, BLOCO = 8, porInst = new Map();
    for (const x of notas) { const k = x.inst === 'bateria' ? 'bumbo' : x.inst; if (!OV.INST[k]) continue; if (!porInst.has(k)) porInst.set(k, novoCanal(k)); }
    p.canais = [...porInst.values()];
    const fim = notas.reduce((m, x) => Math.max(m, x.t + x.dur), 0), blocos = Math.max(1, Math.ceil(fim / spp / (BLOCO * pc)));
    for (let b = 0; b < blocos; b++) p.padroes.push(Object.assign(novoPadrao(blocos > 1 ? `Parte ${b + 1}` : 'Padrão 1', BLOCO), { cor: CORES[b % CORES.length] }));
    const quantiza = t => Math.round(t / spp / passoMin) * passoMin;
    for (const x of notas) {
      const inst = x.inst === 'bateria' ? 'bumbo' : x.inst, c = porInst.get(inst); if (!c) continue;
      const t = quantiza(x.t), b = Math.min(blocos - 1, Math.floor(t / (BLOCO * pc))), pd = p.padroes[b];
      (pd.notas[c.id] = pd.notas[c.id] || []).push({ t: t - b * BLOCO * pc, d: Math.max(passoMin, quantiza(x.dur)), n: x.n, v: x.vel || 100 });
    }
    // a última parte fica do tamanho que a música tem de verdade
    const ult = p.padroes[blocos - 1], usado = Math.max(1, ...Object.values(ult.notas).flat().map(x => Math.ceil((x.t + x.d) / pc)));
    ult.compassos = Math.min(BLOCO, usado);
    p.padroes.forEach((pd, i) => p.playlist.push({ p: pd.id, c: i * BLOCO, f: 0 }));
    return p;
  }
  // uma receita da orquestra (composta, tema, pronta) -> 16 compassos, A e B, com cada camada num canal
  function deMusica(m, semente, params) {
    const p = { id: 'e' + Date.now().toString(36), nome: m.nome, bpm: Math.round(m.bpm * (0.8 + 0.45 * (params.energia ?? 0.5))), comp: m.comp, canais: [], padroes: [], playlist: [] };
    const pc = m.comp * PPT, canalDe = {};
    m.camadas.forEach((c, ci) => {
      const inst = c.tipo === 'bateria' ? 'bumbo' : c.inst; if (!OV.INST[inst]) return;
      const cn = novoCanal(inst, OV.nomeInst(inst) + (Object.values(canalDe).some(x => x.inst === inst) ? ' 2' : ''));
      cn.vol = Math.min(1.2, (c.vol || 0.5) * 1.5); canalDe[ci] = cn; p.canais.push(cn);
      if (c.tipo === 'bateria') { const cx = novoCanal('caixa', 'Caixa'); cx.vol = cn.vol; canalDe[ci + ':caixa'] = cx; p.canais.push(cx); }
    });
    const A_ = novoPadrao('A', 8), B_ = novoPadrao('B', 8); A_.cor = CORES[0]; B_.cor = CORES[1];
    for (let k = 0; k < 16; k++) {
      // A: a tensão de agora (pelo menos média), B: tudo tocando, pra todo canal ter o que editar
      const pd = k < 8 ? A_ : B_, t = k < 8 ? Math.max(0.5, params.tensao ?? 0.5) : 0.95;
      for (const [inst, n, b, d, vel, ci] of OV.compasso(m, semente, k, { tensao: t, energia: params.energia ?? 0.5, brilho: params.brilho ?? 0.6, mudas: new Set() })) {
        let cn = canalDe[ci]; if (inst === 'bateria:caixa') cn = canalDe[ci + ':caixa']; if (!cn || inst === 'bateria:chimbal') continue;
        (pd.notas[cn.id] = pd.notas[cn.id] || []).push({ t: (k % 8) * pc + Math.round(b * PPT), d: Math.max(1, Math.round(d * PPT)), n: inst.startsWith('bateria:') ? cn.nota : n, v: vel });
      }
    }
    p.padroes.push(A_, B_);
    p.playlist.push({ p: A_.id, c: 0, f: 0 }, { p: B_.id, c: 8, f: 0 });
    return p;
  }

  /* ---------- tela ---------- */
  function montar(raiz, opcoes) {
    ctx = opcoes;
    const ic = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;
    raiz.innerHTML = `
      <div class="es-topo">
        <input class="es-nome" id="es-nome" maxlength="80" aria-label="Nome do projeto">
        <div class="es-transporte">
          <button class="btn" id="es-tocar" title="Tocar/parar (espaço)">${ic('play')}<span>Tocar</span></button>
          <div class="seg" role="group"><button data-esmodo="padrao" title="Tocar só o padrão escolhido, repetindo">Padrão</button><button data-esmodo="musica" title="Tocar a playlist inteira">Música</button></div>
          <button class="btn grav" id="es-gravar" title="Gravar o que você tocar no canal escolhido">${ic('gravar')}<span>Gravar</span></button>
          <label class="campo inline"><span>BPM</span><input type="number" id="es-bpm" min="40" max="240"></label>
          <span class="es-pos" id="es-pos">1.1</span>
        </div>
        <div class="es-acoes"><button class="btn" id="es-wav">${ic('exportar')}<span>WAV</span></button><button class="btn" id="es-mid">${ic('arquivo')}<span>MIDI</span></button><button class="btn" id="es-ptr">${ic('partitura')}<span>Partitura</span></button></div>
      </div>
      <div class="es-corpo">
        <section class="es-rack">
          <div class="es-cab"><label class="campo inline"><span>Padrão</span><select id="es-padrao"></select></label><button class="ico" id="es-npadrao" title="Padrão novo">${ic('mais')}</button><button class="ico" id="es-clone" title="Duplicar padrão"><svg class="ic" aria-hidden="true"><use href="#i-biblioteca"/></svg></button><select id="es-tam" aria-label="Tamanho do padrão" title="Compassos do padrão"></select></div>
          <div class="es-canais" id="es-canais"></div>
          <div class="es-cab"><select id="es-ninst" aria-label="Instrumento do canal novo"></select><button class="btn" id="es-ncanal">${ic('mais')}<span>Canal</span></button></div>
        </section>
        <section class="es-area">
          <div class="abas" role="tablist"><button data-esaba="piano">Piano roll</button><button data-esaba="playlist">Playlist</button><button data-esaba="mixer">Mixer</button>
            <span class="es-dicas" id="es-dicas"></span></div>
          <div class="es-painel" id="es-painel-piano"><div class="es-rolo-caixa" id="es-rolo-caixa"><canvas id="es-rolo"></canvas></div></div>
          <div class="es-painel" id="es-painel-playlist" hidden><div class="es-pl-lado" id="es-pl-lado"></div><div class="es-rolo-caixa"><canvas id="es-pl"></canvas></div></div>
          <div class="es-painel es-mixer" id="es-painel-mixer" hidden></div>
        </section>
      </div>`;
    const instOpts = Object.entries(OV.FAMILIAS).map(([f, nf]) => `<optgroup label="${nf}">${Object.entries(OV.INST).filter(([, v]) => v[3] === f).map(([k, v]) => `<option value="${k}">${esc(v[2])}</option>`).join('')}</optgroup>`).join('');
    $('#es-ninst').innerHTML = instOpts; $('#es-ninst').value = 'cello';
    $('#es-tam').innerHTML = [1, 2, 4, 8].map(n => `<option value="${n}">${n} comp.</option>`).join('');
    E.instOpts = instOpts;
    raiz.addEventListener('click', clique);
    raiz.addEventListener('input', mexe);
    raiz.addEventListener('change', troca);
    ligaRolo(); ligaPlaylist();
    new ResizeObserver(() => desenhaTudo()).observe(raiz);
  }
  function clique(ev) {
    const b = ev.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.passo !== undefined) { // quadradinho do sequenciador
      const c = E.p.canais[+d.canal], l = notasDe(padraoAtual(), c.id), t = +d.passo, i = l.findIndex(x => x.t === t);
      if (i >= 0) l.splice(i, 1); else { l.push({ t, d: 1, n: c.nota, v: 100 }); previa(c, c.nota); }
      mudou(); renderRack(); desenhaRolo(); return;
    }
    if (d.escanal !== undefined) { E.canal = +d.escanal; renderRack(); desenhaRolo(); return; }
    if (d.esmudo !== undefined) { const c = E.p.canais[+d.esmudo]; c.mudo = !c.mudo; ajustaTodos(); mudou(); renderRack(); renderMixer(); return; }
    if (d.essolo !== undefined) { const c = E.p.canais[+d.essolo]; c.solo = !c.solo; ajustaTodos(); mudou(); renderRack(); renderMixer(); return; }
    if (d.estira !== undefined) { if (E.p.canais.length > 1 && confirm('Tirar o canal ' + E.p.canais[+d.estira].nome + '?')) { const c = E.p.canais.splice(+d.estira, 1)[0]; for (const pd of E.p.padroes) delete pd.notas[c.id]; E.canal = Math.max(0, Math.min(E.canal, E.p.canais.length - 1)); mudou(); desenhaTudo(); } return; }
    if (d.esaba) { E.aba = d.esaba; desenhaTudo(); return; }
    if (d.esmodo) { E.modo = d.esmodo; if (E.tocando) tocar(0); desenhaTudo(); return; }
    if (d.espl !== undefined) { E.padrao = +d.espl; desenhaTudo(); return; }
    switch (b.id) {
      case 'es-tocar': if (estaTocando()) parar(); else tocar(0); return;
      case 'es-gravar': E.gravando = !E.gravando; if (E.gravando && !E.tocando) tocar(0); renderTopo(); return;
      case 'es-npadrao': { const pd = novoPadrao('Padrão ' + (E.p.padroes.length + 1), padraoAtual() ? padraoAtual().compassos : 1); E.p.padroes.push(pd); E.padrao = E.p.padroes.length - 1; mudou(); desenhaTudo(); return; }
      case 'es-clone': { const o = padraoAtual(), pd = JSON.parse(JSON.stringify(o)); pd.id = uid(); pd.nome = o.nome + ' (cópia)'; E.p.padroes.push(pd); E.padrao = E.p.padroes.length - 1; mudou(); desenhaTudo(); return; }
      case 'es-ncanal': { const c = novoCanal($('#es-ninst').value); E.p.canais.push(c); E.canal = E.p.canais.length - 1; OV.carregaInst(ctx.A, c.inst); mudou(); desenhaTudo(); return; }
      case 'es-wav': exportaWav(b); return;
      case 'es-mid': { const ns = paraNotas(E.modo); if (!ns.length) return ctx.toast('Não tem nenhuma nota pra exportar.', true); ctx.baixar(new Blob([MIDI.escrever(ns, { bpm: E.p.bpm, nome: E.p.nome })], { type: 'audio/midi' }), E.p.nome + '.mid'); return; }
      case 'es-ptr': { const ns = paraNotas(E.modo); if (!ns.length) return ctx.toast('Não tem nenhuma nota.', true); ctx.paraPartitura(ns, E.p.bpm, E.p.nome); return; }
    }
  }
  async function exportaWav(b) {
    const sp = b.querySelector('span'), txt = sp.textContent; b.disabled = true; sp.textContent = 'Gerando…';
    try {
      const buf = await renderizar(E.modo);
      ctx.baixar(GRAVAR.wav([buf.getChannelData(0), buf.getChannelData(1)], buf.sampleRate), E.p.nome + '.wav');
    } catch (e) { ctx.toast('Não deu: ' + e.message, true); }
    sp.textContent = txt; b.disabled = false;
  }
  function mexe(ev) {
    const t = ev.target, d = t.dataset;
    if (t.id === 'es-nome') { E.p.nome = t.value || 'Projeto sem nome'; mudou(); return; }
    if (d.esmix) { const c = E.p.canais[+d.canal]; c[d.esmix] = +t.value; ajustaTodos(); mudou(); const o = t.parentElement.querySelector('output'); if (o) o.textContent = fmtMix(d.esmix, c[d.esmix]); return; }
  }
  function troca(ev) {
    const t = ev.target, d = t.dataset;
    if (t.id === 'es-bpm') { E.p.bpm = Math.max(40, Math.min(240, +t.value || 110)); t.value = E.p.bpm; if (E.tocando) tocar(posAtual()); mudou(); return; }
    if (t.id === 'es-padrao') { E.padrao = +t.value; desenhaTudo(); return; }
    if (t.id === 'es-tam') { padraoAtual().compassos = +t.value; mudou(); desenhaTudo(); return; }
    if (d.esinst !== undefined) { const c = E.p.canais[+d.esinst]; const velho = OV.nomeInst(c.inst); c.inst = t.value; if (c.nome === velho) c.nome = OV.nomeInst(c.inst); c.nota = notaMeio(c.inst); OV.carregaInst(ctx.A, c.inst); mudou(); if (E.tocando) tocar(posAtual()); desenhaTudo(); return; }
  }
  const fmtMix = (k, v) => k === 'pan' ? (Math.abs(v) < 0.05 ? 'C' : (v < 0 ? 'E' : 'D') + Math.round(Math.abs(v) * 100)) : Math.round(v * 100);
  function previa(c, n) { const { motor, A } = ctx; OV.carregaInst(A, c.inst); motor.notaOn('es', c.inst, n, 100, c.vol); setTimeout(() => motor.notaOff('es'), 260); }

  function renderTopo() {
    if (document.activeElement !== $('#es-nome')) $('#es-nome').value = E.p.nome;
    $('#es-bpm').value = E.p.bpm;
    const tc = estaTocando();
    $('#es-tocar').innerHTML = `<svg class="ic" aria-hidden="true"><use href="#i-${tc ? 'parar' : 'play'}"/></svg><span>${tc ? 'Parar' : 'Tocar'}</span>`; $('#es-tocar').classList.toggle('on', tc);
    $('#es-gravar').classList.toggle('on', E.gravando);
    $$('[data-esmodo]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.esmodo === E.modo)));
    $$('[data-esaba]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.esaba === E.aba)));
    for (const a of ['piano', 'playlist', 'mixer']) $('#es-painel-' + a).hidden = a !== E.aba;
    $('#es-padrao').innerHTML = E.p.padroes.map((pd, i) => `<option value="${i}">${esc(pd.nome)}</option>`).join(''); $('#es-padrao').value = E.padrao;
    $('#es-tam').value = padraoAtual().compassos;
    $('#es-dicas').textContent = E.aba === 'piano' ? 'Clique: põe nota · arraste: move · arraste a ponta: estica · botão direito: apaga · roda: sobe/desce' : E.aba === 'playlist' ? 'Escolha um padrão à esquerda · clique: coloca · arraste: move · botão direito: tira' : 'Volume, panorama, eco e corte de agudos de cada canal';
  }
  function renderRack() {
    const pd = padraoAtual(), passos = pd.compassos * passosCompasso(), pc = passosCompasso();
    $('#es-canais').innerHTML = E.p.canais.map((c, i) => {
      const l = pd.notas[c.id] || [], tem = new Set(l.map(x => x.t)), cor = corDe(c.inst);
      const quadros = passos <= 128 ? Array.from({ length: passos }, (_, s) => `<button class="pq ${tem.has(s) ? 'on' : ''} ${Math.floor(s / PPT) % 2 ? 'imp' : ''} ${s % pc === 0 ? 'barra' : ''}" data-canal="${i}" data-passo="${s}" aria-label="Passo ${s + 1}"></button>`).join('') : `<span class="dica">${l.length} notas (use o piano roll)</span>`;
      return `<div class="es-canal ${i === E.canal ? 'sel' : ''} ${c.mudo ? 'mudo' : ''}" style="--cor:${cor}">
        <button class="es-led ${c.mudo ? '' : 'on'}" data-esmudo="${i}" title="Ligar/calar"></button>
        <button class="es-cnome" data-escanal="${i}" title="Escolher (piano roll e gravação)">${esc(c.nome)}</button>
        <div class="es-passos">${quadros}</div></div>`;
    }).join('');
  }
  function renderMixer() {
    const p = $('#es-painel-mixer'); if (!p || p.hidden) return;
    p.innerHTML = E.p.canais.map((c, i) => `<div class="es-tira ${c.mudo ? 'mudo' : ''}" style="--cor:${corDe(c.inst)}">
      <div class="es-tira-nome" title="${esc(c.nome)}">${esc(c.nome)}</div>
      <select class="es-tira-inst" data-esinst="${i}" aria-label="Instrumento">${E.instOpts}</select>
      <canvas class="es-medidor" data-med="${c.id}" width="10" height="120"></canvas>
      <label class="es-fader"><input type="range" orient="vertical" min="0" max="1.25" step="0.01" value="${c.vol}" data-esmix="vol" data-canal="${i}" aria-label="Volume"><output>${fmtMix('vol', c.vol)}</output></label>
      <label class="es-knob"><span>Pan</span><input type="range" min="-1" max="1" step="0.01" value="${c.pan}" data-esmix="pan" data-canal="${i}"><output>${fmtMix('pan', c.pan)}</output></label>
      <label class="es-knob"><span>Eco</span><input type="range" min="0" max="1" step="0.01" value="${c.sala}" data-esmix="sala" data-canal="${i}"><output>${fmtMix('sala', c.sala)}</output></label>
      <label class="es-knob"><span>Agudo</span><input type="range" min="0" max="1" step="0.01" value="${c.corte}" data-esmix="corte" data-canal="${i}"><output>${fmtMix('corte', c.corte)}</output></label>
      <div class="es-ms"><button class="${c.mudo ? 'on' : ''}" data-esmudo="${i}">M</button><button class="${c.solo ? 'on' : ''}" data-essolo="${i}">S</button><button data-estira="${i}" title="Tirar canal"><svg class="ic" aria-hidden="true"><use href="#i-fechar"/></svg></button></div>
    </div>`).join('');
    $$('[data-esinst]', p).forEach(s => { s.value = E.p.canais[+s.dataset.esinst].inst; });
  }
  const COR = { cordas: '#e8a33d', vozes: '#c9b6ff', metais: '#ff7a45', madeiras: '#7fd6a3', teclas: '#7ab8ff', dedilhadas: '#f2d16b', baixos: '#b07cff', sintetizadores: '#4fe0e0', percussao: '#ff4d6d' };
  const corDe = inst => COR[(OV.INST[inst] || [])[3]] || '#ddd';

  /* ---------- piano roll (canvas) ---------- */
  let arrasto = null;
  function geoRolo() { const cv = $('#es-rolo'), r = E.rolo, pd = padraoAtual(), passos = pd.compassos * passosCompasso(), teclas = 120 - 20; return { cv, r, pd, passos, W: 54 + passos * r.larg, H: teclas * r.alt, teclado: 54 }; }
  function desenhaRolo() {
    const g = geoRolo(), { cv, r, pd, passos } = g; if (!cv || $('#es-painel-piano').hidden) return;
    const dpr = devicePixelRatio || 1; cv.width = g.W * dpr; cv.height = g.H * dpr; cv.style.width = g.W + 'px'; cv.style.height = g.H + 'px';
    const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
    const c = canalAtual(), pc = passosCompasso(), [lo, hi] = OV.INST[c.inst] || [0, 127];
    for (let n = 119; n >= 20; n--) {
      const y = (119 - n) * r.alt, preta = [1, 3, 6, 8, 10].includes(n % 12), fora = n < lo || n > hi;
      x.fillStyle = preta ? (fora ? '#100e14' : '#16131c') : (fora ? '#14121a' : '#1c1924'); x.fillRect(g.teclado, y, g.W, r.alt);
      x.fillStyle = preta ? '#2a2530' : '#d9d2c4'; x.fillRect(0, y, g.teclado - 4, r.alt - 1);
      if (n % 12 === 0) { x.fillStyle = '#3a3440'; x.font = '10px system-ui'; x.fillText(nomeNota(n), 6, y + r.alt - 3); x.fillStyle = '#4b4254'; x.fillRect(g.teclado, y + r.alt - 1, g.W, 1); }
    }
    for (let s = 0; s <= passos; s++) { x.fillStyle = s % pc === 0 ? '#5a5166' : s % PPT === 0 ? '#332e3c' : '#241f2b'; x.fillRect(g.teclado + s * r.larg, 0, 1, g.H); }
    // notas dos outros canais, apagadinhas (pra ver a harmonia)
    for (const oc of E.p.canais) if (oc !== c) for (const nt of pd.notas[oc.id] || []) { x.fillStyle = 'rgba(255,255,255,0.07)'; x.fillRect(g.teclado + nt.t * r.larg, (119 - nt.n) * r.alt, nt.d * r.larg - 1, r.alt - 1); }
    const cor = corDe(c.inst);
    for (const nt of pd.notas[c.id] || []) {
      const nx = g.teclado + nt.t * r.larg, ny = (119 - nt.n) * r.alt, sel = E.sel === nt;
      const largura = Math.max(1, nt.d * r.larg - 2);
      x.fillStyle = cor; x.globalAlpha = 0.45 + 0.55 * (nt.v || 100) / 127; x.fillRect(nx + 1, ny + 1, largura, r.alt - 2); x.globalAlpha = 1;
      if (sel) { x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.strokeRect(nx + 1, ny + 1, largura, r.alt - 2); }
      if (nt.d * r.larg > 30) { x.fillStyle = 'rgba(0,0,0,.6)'; x.font = '9px system-ui'; x.fillText(nomeNota(nt.n), nx + 4, ny + r.alt - 4); }
    }
  }
  function posRolo(ev) {
    const g = geoRolo(), b = g.cv.getBoundingClientRect(), px = ev.clientX - b.left, py = ev.clientY - b.top;
    return { g, px, py, passo: Math.floor((px - g.teclado) / g.r.larg), n: 119 - Math.floor(py / g.r.alt), naTecla: px < g.teclado };
  }
  function ligaRolo() {
    const cv = $('#es-rolo');
    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('pointerdown', ev => {
      const { g, px, passo, n, naTecla } = posRolo(ev), pd = g.pd, c = canalAtual(), l = notasDe(pd, c.id);
      if (naTecla) { previa(c, n); return; }
      if (passo < 0 || passo >= g.passos) return;
      const t = (px - g.teclado) / g.r.larg;
      const acha = l.find(x => x.n === n && t >= x.t && t < x.t + x.d);
      if (ev.button === 2) { if (acha) { l.splice(l.indexOf(acha), 1); E.sel = null; mudou(); desenhaRolo(); renderRack(); } return; }
      cv.setPointerCapture(ev.pointerId);
      if (acha) {
        E.sel = acha; E.durNota = acha.d;
        const naPonta = px > g.teclado + (acha.t + acha.d) * g.r.larg - Math.min(7, acha.d * g.r.larg / 2);
        arrasto = { modo: naPonta ? 'estica' : 'move', nota: acha, dx: passo - acha.t, n0: acha.n };
      } else {
        const nova = { t: passo, d: Math.min(E.durNota, g.passos - passo), n, v: 100 };
        l.push(nova); E.sel = nova; arrasto = { modo: 'estica', nota: nova }; previa(c, n); mudou();
      }
      desenhaRolo();
    });
    cv.addEventListener('pointermove', ev => {
      if (!arrasto) return;
      const { g, passo, n } = posRolo(ev), nt = arrasto.nota;
      if (arrasto.modo === 'estica') nt.d = Math.max(1, Math.min(g.passos - nt.t, passo - nt.t + 1));
      else { nt.t = Math.max(0, Math.min(g.passos - nt.d, passo - arrasto.dx)); if (n !== nt.n && n >= 20 && n <= 119) { nt.n = n; previa(canalAtual(), n); } }
      desenhaRolo();
    });
    cv.addEventListener('pointerup', () => { if (arrasto) { E.durNota = arrasto.nota.d; arrasto = null; mudou(); renderRack(); } });
  }

  /* ---------- playlist (canvas) ---------- */
  const PL = { larg: 26, alt: 34 };
  let plArrasto = null;
  function desenhaPlaylist() {
    const cv = $('#es-pl'); if (!cv || $('#es-painel-playlist').hidden) return;
    $('#es-pl-lado').innerHTML = E.p.padroes.map((pd, i) => `<button class="es-pl-pd ${i === E.padrao ? 'sel' : ''}" data-espl="${i}" style="--cor:${pd.cor}"><b>${esc(pd.nome)}</b><small>${pd.compassos} comp.</small></button>`).join('');
    const comps = Math.max(32, fimMusica() + 8), W = 30 + comps * PL.larg, H = 20 + E.faixas * PL.alt, dpr = devicePixelRatio || 1;
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.fillStyle = '#13111a'; x.fillRect(0, 0, W, H);
    for (let f = 0; f < E.faixas; f++) { x.fillStyle = f % 2 ? '#17141e' : '#1b1824'; x.fillRect(30, 20 + f * PL.alt, W, PL.alt); x.fillStyle = '#6e6778'; x.font = '11px system-ui'; x.fillText(String(f + 1), 10, 20 + f * PL.alt + 21); }
    for (let c = 0; c <= comps; c++) { x.fillStyle = c % 4 === 0 ? '#433c51' : '#2b2735'; x.fillRect(30 + c * PL.larg, 0, 1, H); if (c % 4 === 0) { x.fillStyle = '#a39cab'; x.fillText(String(c + 1), 33 + c * PL.larg, 14); } }
    for (const cl of E.p.playlist) {
      const pd = E.p.padroes.find(q => q.id === cl.p); if (!pd) continue;
      const bx = 30 + cl.c * PL.larg, by = 20 + cl.f * PL.alt, bw = pd.compassos * PL.larg;
      x.fillStyle = pd.cor; x.globalAlpha = 0.85; x.fillRect(bx + 1, by + 2, bw - 2, PL.alt - 4); x.globalAlpha = 1;
      x.fillStyle = '#120f16'; x.font = '600 11px system-ui'; x.save(); x.beginPath(); x.rect(bx, by, bw, PL.alt); x.clip(); x.fillText(pd.nome, bx + 5, by + 14);
      // miniatura das notas
      const tot = pd.compassos * passosCompasso(), todas = Object.values(pd.notas).flat();
      if (todas.length) { const mn = Math.min(...todas.map(q => q.n)), mx = Math.max(...todas.map(q => q.n)) + 1; x.fillStyle = 'rgba(0,0,0,.45)'; for (const q of todas) x.fillRect(bx + 2 + q.t / tot * (bw - 4), by + 18 + (1 - (q.n - mn) / (mx - mn)) * (PL.alt - 24), Math.max(1, q.d / tot * (bw - 4)), 2); }
      x.restore();
    }
  }
  function ligaPlaylist() {
    const cv = $('#es-pl');
    cv.addEventListener('contextmenu', e => e.preventDefault());
    const pos = ev => { const b = cv.getBoundingClientRect(); return { c: Math.floor((ev.clientX - b.left - 30) / PL.larg), f: Math.floor((ev.clientY - b.top - 20) / PL.alt) }; };
    const acha = ({ c, f }) => E.p.playlist.find(cl => { const pd = E.p.padroes.find(q => q.id === cl.p); return cl.f === f && c >= cl.c && c < cl.c + (pd ? pd.compassos : 1); });
    cv.addEventListener('pointerdown', ev => {
      const q = pos(ev); if (q.c < 0 || q.f < 0 || q.f >= E.faixas) return;
      const cl = acha(q);
      if (ev.button === 2) { if (cl) { E.p.playlist.splice(E.p.playlist.indexOf(cl), 1); mudou(); desenhaPlaylist(); } return; }
      cv.setPointerCapture(ev.pointerId);
      if (cl) { plArrasto = { cl, dx: q.c - cl.c }; E.padrao = E.p.padroes.findIndex(p => p.id === cl.p); renderTopo(); renderRack(); }
      else { const nc = { p: padraoAtual().id, c: q.c, f: q.f }; E.p.playlist.push(nc); plArrasto = { cl: nc, dx: 0 }; mudou(); }
      desenhaPlaylist();
    });
    cv.addEventListener('pointermove', ev => { if (!plArrasto) return; const q = pos(ev); plArrasto.cl.c = Math.max(0, q.c - plArrasto.dx); plArrasto.cl.f = Math.max(0, Math.min(E.faixas - 1, q.f)); desenhaPlaylist(); });
    cv.addEventListener('pointerup', () => { if (plArrasto) { plArrasto = null; mudou(); } });
  }

  /* ---------- tocando: cursor e medidores ---------- */
  function anima() {
    if (!E.tocando) { $$('.pq.agora').forEach(e => e.classList.remove('agora')); return; }
    const pos = posAtual(), pc = passosCompasso();
    $('#es-pos').textContent = (Math.floor(pos / pc) + 1) + '.' + (Math.floor((pos % pc) / PPT) + 1);
    const len = padraoAtual().compassos * pc, passo = E.modo === 'padrao' ? Math.floor(pos) % len : -1;
    $$('.pq.agora').forEach(e => { if (+e.dataset.passo !== passo) e.classList.remove('agora'); });
    if (passo >= 0) $$(`.pq[data-passo="${passo}"]`).forEach(e => e.classList.add('agora'));
    const desenhaLinha = (cv, x0, larg, emComp) => { if (!cv || cv.offsetParent === null) return; const c2 = cv.getContext('2d'), p = emComp ? pos / pc : (E.modo === 'padrao' ? pos % len : -1); if (p < 0) return; const dpr = devicePixelRatio || 1; c2.setTransform(dpr, 0, 0, dpr, 0, 0); c2.fillStyle = '#ff3b55'; c2.fillRect(x0 + p * larg, 0, 2, cv.height / dpr); };
    if (E.aba === 'piano') { desenhaRolo(); desenhaLinha($('#es-rolo'), 54, E.rolo.larg, false); }
    if (E.aba === 'playlist' && E.modo === 'musica') { desenhaPlaylist(); desenhaLinha($('#es-pl'), 30, PL.larg, true); }
    if (E.aba === 'mixer') for (const cv of $$('[data-med]')) {
      const n = E.tocando.g.canais[cv.dataset.med]; if (!n) continue;
      const b = new Float32Array(n.med.fftSize); n.med.getFloatTimeDomainData(b); let pk = 0; for (const v of b) pk = Math.max(pk, Math.abs(v));
      const c2 = cv.getContext('2d'), h = Math.min(1, pk * 1.4) * cv.height; c2.clearRect(0, 0, cv.width, cv.height); c2.fillStyle = pk > 0.9 ? '#ff3b55' : '#3ddc84'; c2.fillRect(0, cv.height - h, cv.width, h);
    }
    requestAnimationFrame(anima);
  }
  function desenhaTudo() { if (!E.p || !$('#es-canais')) return; renderTopo(); renderRack(); renderMixer(); desenhaRolo(); desenhaPlaylist(); }
  // teclas do estúdio (quando ele está aberto)
  function tecla(ev) {
    if (!E.p) return false;
    if (ev.key === ' ') { if (estaTocando()) parar(); else tocar(0); return true; }
    if ((ev.key === 'Delete' || ev.key === 'Backspace') && E.sel) { const l = notasDe(padraoAtual(), canalAtual().id), i = l.indexOf(E.sel); if (i >= 0) l.splice(i, 1); E.sel = null; mudou(); desenhaRolo(); renderRack(); return true; }
    if ((ev.key === 'ArrowUp' || ev.key === 'ArrowDown') && E.sel) { E.sel.n += (ev.key === 'ArrowUp' ? 1 : -1) * (ev.ctrlKey ? 12 : 1); previa(canalAtual(), E.sel.n); mudou(); desenhaRolo(); return true; }
    return false;
  }
  function abrir(p) {
    parar(true); E.p = p; E.padrao = 0; E.canal = 0; E.sel = null;
    for (const c of p.canais) OV.carregaInst(ctx.A, c.inst);
    desenhaTudo();
    // rola o piano roll pra mostrar as notas (ou o meio do instrumento)
    setTimeout(() => { const cx = $('#es-rolo-caixa'); if (!cx) return; const ns = Object.values(padraoAtual().notas).flat(); const alvo = ns.length ? ns.reduce((s, x) => s + x.n, 0) / ns.length : canalAtual().nota; cx.scrollTop = Math.max(0, (119 - alvo) * E.rolo.alt - cx.clientHeight / 2); }, 30);
  }
  // notas (em segundos) de um projeto qualquer, sem abrir ele
  function notasDoProjeto(p) { const velho = E.p, vp = E.padrao; E.p = p; E.padrao = 0; try { return paraNotas('musica'); } finally { E.p = velho; E.padrao = vp; } }
  return { notasDoProjeto, get instCanal() { return E.p && E.p.canais[E.canal] ? E.p.canais[E.canal].inst : null; }, montar, abrir, novo, deNotas, deMusica, entrada, tecla, parar, desenhaTudo, get aberto() { return E.p; }, get tocando() { return estaTocando(); } };
})();
if (typeof module !== 'undefined') module.exports = ESTUDIO;
