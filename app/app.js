'use strict';
/* Orquestra Viva: a tela. */
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LS = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } } };
  let toastT = 0;
  function toast(msg, ruim) { const t = $('#toast'); t.textContent = msg; t.className = 'toast on' + (ruim ? ' ruim' : ''); clearTimeout(toastT); toastT = setTimeout(() => t.className = 'toast', 3500); }
  const fmt = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const COR = { cordas: '#e8a33d', vozes: '#c9b6ff', metais: '#ff7a45', madeiras: '#7fd6a3', teclas: '#7ab8ff', dedilhadas: '#f2d16b', baixos: '#b07cff', sintetizadores: '#4fe0e0', percussao: '#ff4d6d', bateria: '#ff4d6d' };
  const corDe = inst => COR[inst === 'bateria' ? 'bateria' : (OV.INST[inst] || [])[3]] || '#ddd';

  /* ---------- áudio ---------- */
  const A = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
  const mestre = A.createGain(); mestre.gain.value = Math.pow(LS.get('ov.vol', 85) / 100, 1.6); mestre.connect(A.destination);
  const analisador = A.createAnalyser(); analisador.fftSize = 2048;
  const motor = new OV.Motor(A, mestre); motor.saida.connect(analisador);
  const tocador = new MIDI.Tocador(motor);
  const acorda = () => { if (A.state !== 'running') A.resume().catch(() => {}); };
  ['pointerdown', 'keydown'].forEach(t => document.addEventListener(t, acorda, true));

  /* ---------- estado ---------- */
  const S = {
    atual: null, // { tipo: 'musica' | 'midi', m (receita) | peca, semente }
    humor: LS.get('ov.humor', ''), minhas: LS.get('ov.minhas', []), recentes: [], pecas: [],
    modo: 'palco', partituras: LS.get('ov.partituras', []), projetos: LS.get('ov.projetos', []),
    p: Object.assign({ tensao: 30, energia: 50, brilho: 60 }, LS.get('ov.p', {})),
    av: Object.assign({ inst: 'acoustic_grand_piano', vol: 80, pc: true, escala: false, oit: 4, forca: 100 }, LS.get('ov.av', {}))
  };
  for (const k of ['tensao', 'energia', 'brilho']) motor.set(k, S.p[k] / 100);

  /* ---------- lista lateral ---------- */
  function renderHumores() {
    $('#humores').innerHTML = `<button data-humor="" aria-pressed="${!S.humor}">Qualquer</button>` + COMPOSITOR.HUMOR_IDS.map(h => `<button data-humor="${h}" aria-pressed="${S.humor === h}">${esc(COMPOSITOR.HUMORES[h].nome)}</button>`).join('');
  }
  const itemHTML = (m, onde) => {
    const ativo = S.atual && S.atual.tipo === 'musica' && S.atual.m.id === m.id;
    return `<div class="item ${ativo ? 'on' : ''}"><button class="item-abre" data-abre="${onde}:${esc(m.id)}"><b>${esc(m.nome)}</b><small>${esc(COMPOSITOR.resumo(m))}</small></button>${onde === 'minha' ? `<button class="x" data-apaga="${esc(m.id)}" title="Apagar">✕</button>` : ''}</div>`;
  };
  function renderListas() {
    $('#prontas').innerHTML = Object.values(COMPOSITOR.BIBLIOTECA).map(m => itemHTML(m, 'pronta')).join('');
    $('#minhas').innerHTML = S.minhas.length ? S.minhas.map(m => itemHTML(m, 'minha')).join('') : '<p class="dica">Componha uma música e toque em ★ pra guardar aqui.</p>';
    $('#bloco-recentes').hidden = !S.recentes.length;
    $('#recentes').innerHTML = S.recentes.map(m => itemHTML(m, 'recente')).join('');
    $('#projetos').innerHTML = S.projetos.length ? S.projetos.map(p => `<div class="item ${S.modo === 'estudio' && ESTUDIO.aberto && ESTUDIO.aberto.id === p.id ? 'on' : ''}"><button class="item-abre" data-proj="${esc(p.id)}"><b>${esc(p.nome)}</b><small>${p.canais.length} canais · ${p.padroes.length} padrões · ${p.bpm} bpm</small></button><button class="x" data-apaga-proj="${esc(p.id)}" title="Apagar">✕</button></div>`).join('') : '<p class="dica">Monte uma música no rack, no piano roll e na playlist, como no FL Studio.</p>';
    $('#partituras').innerHTML = S.partituras.length ? S.partituras.map(p => `<div class="item ${S.modo === 'partitura' && PARTITURA.aberta && PARTITURA.aberta.id === p.id ? 'on' : ''}"><button class="item-abre" data-ptr="${esc(p.id)}"><b>${esc(p.titulo)}</b><small>${p.pautas.length} pauta${p.pautas.length === 1 ? '' : 's'} · ${p.compassos} compassos · ${p.bpm} bpm</small></button><button class="x" data-apaga-ptr="${esc(p.id)}" title="Apagar">✕</button></div>`).join('') : '<p class="dica">Escreva nota por nota, ou abra um MIDI ou uma gravação como partitura.</p>';
    $('#pecas').innerHTML = S.pecas.length ? S.pecas.map((p, i) => `<div class="item ${S.atual && S.atual.tipo === 'midi' && S.atual.peca === p ? 'on' : ''}"><button class="item-abre" data-peca="${i}"><b>${esc(p.nome)}</b><small>${fmt(p.dur)} · ${p.insts.length} instrumento${p.insts.length === 1 ? '' : 's'}</small></button><button class="x" data-apaga-peca="${i}" title="Tirar da lista">✕</button></div>`).join('') : '<p class="dica">Abra um arquivo .mid e a orquestra toca.</p>';
  }
  function acha(ref) {
    const [onde, id] = ref.split(':');
    if (onde === 'pronta') return COMPOSITOR.BIBLIOTECA[id];
    if (onde === 'minha') return S.minhas.find(m => m.id === id);
    return S.recentes.find(m => m.id === id);
  }

  /* ---------- tocar uma receita ---------- */
  async function tocarMusica(m, semente) {
    tocador.parar(true); PARTITURA.parar(); ESTUDIO.parar();
    S.atual = { tipo: 'musica', m, semente: semente || m.semente || ((Math.random() * 4294967295) >>> 0) };
    renderTudo();
    acorda();
    const faltam = OV.instsDe(m).filter(i => !OV.pronto(i));
    if (faltam.length) { $('#carregando').hidden = false; await motor.carregar(m); $('#carregando').hidden = true; }
    if (S.atual.m !== m) return;
    motor.p.mudas.clear();
    motor.tocar(m, S.atual.semente);
    renderTudo();
  }
  /* ---------- compor a partir do seu tema ---------- */
  const TEMA = { on: false, notas: [] };
  function alternaTema() {
    if (!TEMA.on) {
      TEMA.on = true; TEMA.notas = [];
      $('#tema').classList.add('on'); $('#tema-txt').textContent = 'Gravando… toque e clique pra terminar';
      if (!S.av.pc && !$('#av-midi').textContent.includes('🎹')) toast('Toque no piano lá embaixo, ligue o teclado do PC ou use um teclado MIDI.');
      return;
    }
    TEMA.on = false; $('#tema').classList.remove('on'); $('#tema-txt').textContent = 'Compor a partir do meu tema';
    for (const x of TEMA.notas) if (x.dur == null) x.dur = A.currentTime - x.t;
    if (TEMA.notas.length < 2) return toast('Toque pelo menos duas notas pro tema.', true);
    const q = COMPOSITOR.quantiza(TEMA.notas);
    temaParaMusica(q.notas, q.bpm);
  }
  function temaParaMusica(notas, bpm, nome) {
    try {
      const m = COMPOSITOR.desenvolverTema(notas, { bpm, humor: S.humor || null, nome });
      S.recentes.unshift(m); S.recentes = S.recentes.slice(0, 8);
      if (S.modo !== 'palco') trocaModo('palco');
      tocarMusica(m, m.semente);
      toast('Tema em ' + COMPOSITOR.resumo(m).split(' · ').slice(1).join(' · ') + '. Suba a tensão pra ouvir as variações!');
    } catch (e) { toast(e.message, true); }
  }
  function compor() {
    const m = COMPOSITOR.compor(0, S.humor || null);
    S.recentes.unshift(m); S.recentes = S.recentes.slice(0, 8);
    tocarMusica(m, m.semente);
  }

  /* ---------- palco ---------- */
  function renderTopo() {
    const at = S.atual, mus = at && at.tipo === 'musica' ? at.m : null, pec = at && at.tipo === 'midi' ? at.peca : null;
    $('#nome').textContent = mus ? mus.nome : pec ? pec.nome : 'Escolha uma música';
    $('#resumo').textContent = mus ? COMPOSITOR.resumo(mus) + (mus.composta ? ' · semente ' + mus.semente : '') : pec ? `Arquivo MIDI · ${fmt(pec.dur)} · ${pec.insts.map(OV.nomeInst).join(', ')}` : 'Ou toque em Compor pra ganhar uma nova.';
    const salva = mus && S.minhas.some(x => x.id === mus.id);
    $('#salvar').hidden = !mus || mus.pronta; $('#salvar').classList.toggle('on', !!salva); $('#salvar').title = salva ? 'Já está nas Minhas músicas' : 'Salvar nas Minhas músicas';
    $('#renomear').hidden = !mus || mus.pronta;
    const tocando = !!motor.musica;
    $('#tocar').hidden = !mus || tocando; $('#parar').hidden = !mus || !tocando;
    $('#tocador').hidden = !pec; $('#controles').hidden = !!pec; $('#na-partitura').hidden = !pec; $('#no-estudio').hidden = !(pec || mus);
    $$('.pad').forEach(b => b.disabled = !tocando);
  }
  function renderCamadas() {
    const at = S.atual, box = $('#camadas');
    if (!at) { box.innerHTML = ''; return; }
    if (at.tipo === 'midi') {
      const pc = at.peca, mudos = pc.mudos || new Set(), temBateria = pc.notas.some(x => x.inst.startsWith('bateria:'));
      const todos = Object.entries(OV.FAMILIAS).map(([f, nf]) => [f, nf, Object.entries(OV.INST).filter(([, v]) => v[3] === f)]);
      box.innerHTML = pc.insts.map(i => {
        const agora = (pc.troca && pc.troca[i]) || i;
        return `<div class="camada ${mudos.has(i) ? 'muda' : ''}" style="--cor:${corDe(agora)}">
          <button class="c-liga" data-mudamidi="${esc(i)}" title="${mudos.has(i) ? 'Soltar' : 'Calar'}"><i class="luz" data-luz="i:${esc(i)}"></i></button>
          <select class="c-inst" data-trocamidi="${esc(i)}" aria-label="Instrumento">${todos.map(([, nf, l]) => `<optgroup label="${nf}">${l.map(([k, v]) => `<option value="${k}" ${k === agora ? 'selected' : ''}>${esc(v[2])}</option>`).join('')}</optgroup>`).join('')}</select>
          <span class="c-papel">${agora === i ? 'original' : 'no lugar de ' + esc(OV.nomeInst(i).toLowerCase())}</span></div>`;
      }).join('') + (temBateria ? `<div class="camada ${mudos.has('bateria') ? 'muda' : ''}" style="--cor:${corDe('bateria')}"><button class="c-liga" data-mudamidi="bateria" title="Calar ou soltar"><i class="luz" data-luz="i:bateria"></i></button><span class="c-nome">Bateria</span><span class="c-papel">canal 10</span></div>` : '');
      return;
    }
    const m = at.m, t = S.p.tensao / 100;
    box.innerHTML = m.camadas.map((c, ci) => {
      const inst = c.tipo === 'bateria' ? 'bateria' : c.inst, muda = motor.p.mudas.has(ci), dentro = t >= (c.de || 0) && (c.ate == null || t <= c.ate);
      const fam = c.tipo === 'bateria' ? null : OV.INST[c.inst][3];
      const opcoes = c.tipo === 'bateria' ? Object.keys(OV.BATERIAS).map(e => `<option value="${e}" ${c.estilo === e ? 'selected' : ''}>Bateria: ${e}</option>`).join('')
        : Object.entries(OV.INST).filter(([, v]) => v[3] === fam || (['drone', 'pad'].includes(c.tipo) && v[4])).map(([k, v]) => `<option value="${k}" ${k === c.inst ? 'selected' : ''}>${esc(v[2])}</option>`).join('');
      return `<div class="camada ${muda ? 'muda' : ''} ${dentro ? '' : 'fora'}" style="--cor:${corDe(inst)}">
        <button class="c-liga" data-muda="${ci}" title="${muda ? 'Soltar' : 'Calar'}"><i class="luz" data-luz="c:${ci}"></i></button>
        <select class="c-inst" data-troca="${ci}" aria-label="Instrumento">${opcoes}</select>
        <span class="c-papel">${esc(PAPEIS[c.tipo] || c.tipo)}${dentro ? '' : ` · entra em ${Math.ceil((c.de || 0) * 100)}`}</span></div>`;
    }).join('');
  }
  const PAPEIS = { tema: 'seu tema', drone: 'nota de fundo', pad: 'acordes longos', tremolo: 'trêmulo', ostinato: 'ostinato', arpejo: 'arpejo', acordes: 'ritmo de acordes', baixo: 'baixo', pulso: 'percussão', bateria: 'bateria', golpe: 'golpes', melodia: 'melodia' };
  function renderTudo() { renderListas(); renderTopo(); renderCamadas(); }

  // sliders
  function ligaSlider(id, k) {
    const r = $('#' + id), o = r.parentElement.querySelector('output');
    r.value = S.p[k]; o.textContent = S.p[k];
    r.addEventListener('input', () => { S.p[k] = +r.value; o.textContent = r.value; motor.set(k, S.p[k] / 100); LS.set('ov.p', S.p); if (k === 'tensao') renderCamadas(); mandaEstado(); });
  }
  ligaSlider('p-tensao', 'tensao'); ligaSlider('p-energia', 'energia'); ligaSlider('p-brilho', 'brilho');

  /* ---------- visual ---------- */
  const cv = $('#tela'), cx = cv.getContext('2d'), parts = [];
  const LUZES = new Map(); // chave -> até quando acende
  motor.on(ev => {
    if (ev.tipo === 'nota') {
      const quando = (ev.t - A.currentTime) * 1000;
      setTimeout(() => {
        const k = ev.ci >= 0 ? 'c:' + ev.ci : ev.ci === -3 ? 'i:' + (ev.orig || (ev.bateria ? 'bateria' : ev.inst)) : null;
        if (k) LUZES.set(k, performance.now() + Math.max(120, Math.min(600, ev.dur * 1000)));
        if (parts.length < 400) parts.push({ x: ((ev.n - 24) / 84), vida: 1, dur: Math.max(0.25, Math.min(3, ev.dur)), cor: corDe(ev.bateria ? 'bateria' : ev.inst), tam: 2 + ev.vel / 18, y: 0.92, vy: 0.12 + Math.random() * 0.1, bat: ev.bateria });
      }, Math.max(0, quando));
    } else if (ev.tipo === 'compasso') {
      const m = motor.musica; if (!m) return;
      setTimeout(() => { $('#acorde').textContent = nomeAcorde(m, ev.acorde) + ' · compasso ' + (ev.k + 1); }, Math.max(0, (ev.t - A.currentTime) * 1000));
    } else if (ev.tipo === 'parou' || ev.tipo === 'final') {
      setTimeout(() => { renderTopo(); if (ev.tipo === 'parou') $('#acorde').textContent = ''; }, ev.tipo === 'final' ? 300 : 0);
    } else if (ev.tipo === 'midi') { renderMidiBotao(); }
  });
  function nomeAcorde(m, g) {
    const raiz = OV.grau(m, g, 0), terca = OV.grau(m, g + 2, 0) - raiz, quinta = OV.grau(m, g + 4, 0) - raiz;
    const tipo = terca === 3 && quinta === 6 ? '°' : terca === 3 ? 'm' : quinta === 8 ? '+' : '';
    return OV.NOTAS[((raiz % 12) + 12) % 12] + tipo;
  }
  const ondas = new Uint8Array(analisador.fftSize);
  function desenha() {
    const dpr = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.fillStyle = 'rgba(10,9,14,0.22)'; cx.fillRect(0, 0, w, h);
    // onda do som
    analisador.getByteTimeDomainData(ondas);
    cx.beginPath(); cx.strokeStyle = 'rgba(232,163,61,0.35)'; cx.lineWidth = 1.5;
    for (let i = 0; i < ondas.length; i += 4) { const x = i / ondas.length * w, y = h * 0.5 + (ondas[i] - 128) / 128 * h * 0.35; i ? cx.lineTo(x, y) : cx.moveTo(x, y); }
    cx.stroke();
    // notas subindo como brasas
    const dt = 1 / 60;
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.vida -= dt / (p.dur + 0.6); p.y -= p.vy * dt;
      if (p.vida <= 0) { parts.splice(i, 1); continue; }
      cx.globalAlpha = Math.max(0, p.vida); cx.fillStyle = p.cor; cx.shadowColor = p.cor; cx.shadowBlur = 14;
      cx.beginPath(); cx.arc(p.bat ? (0.04 + Math.random() * 0.02) * w : p.x * w, p.y * h, p.tam * (0.6 + p.vida * 0.4), 0, Math.PI * 2); cx.fill();
    }
    cx.globalAlpha = 1; cx.shadowBlur = 0;
    // luzes das camadas
    const agora = performance.now();
    $$('[data-luz]').forEach(el => el.classList.toggle('acesa', (LUZES.get(el.dataset.luz) || 0) > agora));
    if (tocador.peca && S.atual && S.atual.tipo === 'midi') atualizaBarra();
    requestAnimationFrame(desenha);
  }
  requestAnimationFrame(desenha);

  /* ---------- tocador de MIDI ---------- */
  async function abrirMidis(files) {
    for (const f of files) {
      try {
        const peca = MIDI.ler(await f.arrayBuffer());
        peca.nome = peca.nome || f.name.replace(/\.midi?$/i, '');
        if (!peca.notas.length) { toast('"' + f.name + '" não tem notas que eu saiba tocar.', true); continue; }
        S.pecas.unshift(peca);
        guardaPecas(f, peca);
        abrirPeca(peca);
      } catch (e) { toast('Não consegui abrir "' + f.name + '": ' + e.message, true); }
    }
  }
  // guarda os .mid no aparelho (são pequenos) pra estarem lá da próxima vez
  async function guardaPecas(f, peca) {
    try {
      const b = new Uint8Array(await f.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
      const lista = LS.get('ov.pecas', []).filter(x => x.nome !== peca.nome); lista.unshift({ nome: peca.nome, b64: btoa(s) });
      while (lista.length && !LS.set('ov.pecas', lista)) lista.pop();
    } catch {}
  }
  function carregaPecasGuardadas() {
    for (const x of LS.get('ov.pecas', [])) {
      try { const bin = atob(x.b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const p = MIDI.ler(u.buffer); p.nome = x.nome; p.troca = x.troca || {}; p.mudos = new Set(x.mudos || []); S.pecas.push(p); } catch {}
    }
  }
  // as trocas de instrumento e as camadas caladas ficam guardadas junto com a peça
  function guardaAjustes(pc) {
    const lista = LS.get('ov.pecas', []), x = lista.find(y => y.nome === pc.nome);
    if (x) { x.troca = pc.troca || {}; x.mudos = [...(pc.mudos || [])]; LS.set('ov.pecas', lista); }
  }
  async function abrirPeca(peca) {
    if (motor.musica) motor.parar(0.8);
    S.atual = { tipo: 'midi', peca };
    renderTudo();
    $('#mp-dur').textContent = fmt(peca.dur); $('#mp-barra').value = 0; $('#mp-pos').textContent = '0:00';
    $('#carregando').hidden = false; await tocador.carregar(peca); $('#carregando').hidden = true;
    if (S.atual.peca !== peca) return;
    acorda(); PARTITURA.parar(); ESTUDIO.parar(); tocador.tocar(0); renderMidiBotao();
  }
  function renderMidiBotao() { $('#mp-tocar').textContent = tocador.tocando ? '❚❚' : '▶'; }
  let arrastando = false;
  function atualizaBarra() {
    if (arrastando) return;
    const pos = tocador.tocando ? tocador.posicao : (tocador.pausa || 0), d = tocador.peca.dur || 1;
    $('#mp-barra').value = Math.round(pos / d * 1000); $('#mp-pos').textContent = fmt(pos);
  }
  $('#mp-tocar').addEventListener('click', () => {
    if (!tocador.peca) return;
    if (tocador.tocando) { tocador.pausa = tocador.posicao; tocador.parar(); }
    else { acorda(); PARTITURA.parar(); tocador.tocar(tocador.pausa && tocador.pausa < tocador.peca.dur - 0.5 ? tocador.pausa : 0); tocador.pausa = 0; }
    renderMidiBotao();
  });
  $('#mp-barra').addEventListener('input', () => { arrastando = true; $('#mp-pos').textContent = fmt($('#mp-barra').value / 1000 * tocador.peca.dur); });
  $('#mp-barra').addEventListener('change', () => { arrastando = false; const de = $('#mp-barra').value / 1000 * tocador.peca.dur; if (tocador.tocando) tocador.tocar(de); else tocador.pausa = de; });
  $('#mp-vel').addEventListener('change', () => { const pos = tocador.posicao; tocador.vel = +$('#mp-vel').value; if (tocador.tocando) tocador.tocar(pos); });

  /* ---------- gravar ---------- */
  let grav = null, gravT = 0, ultima = null;
  async function alternaGravar() {
    acorda();
    if (!grav) {
      grav = new GRAVAR.Gravacao(motor);
      try { await grav.comecar(); } catch (e) { grav = null; toast('Não consegui gravar: ' + e.message, true); return; }
      $('#gravar').classList.add('on');
      gravT = setInterval(() => { $('#gravar span').textContent = fmt(A.currentTime - grav.t0); }, 250);
      $('#gravar span').textContent = '0:00';
    } else {
      clearInterval(gravT); ultima = grav.parar(); grav = null;
      $('#gravar').classList.remove('on'); $('#gravar span').textContent = 'Gravar';
      $('#g-info').textContent = `${ultima.nome} · ${fmt(ultima.dur)} · ${ultima.notas.length} notas`;
      $('#m-gravacao').hidden = false;
    }
  }
  async function baixarGravacao(tipo, botao) {
    if (!ultima) return;
    const nome = GRAVAR.nomeArquivo(ultima.nome);
    if (tipo === 'wav') GRAVAR.baixar(ultima.wav(), nome + '.wav');
    else if (tipo === 'mid') { if (!ultima.notas.length) return toast('Não teve nenhuma nota nessa gravação.', true); GRAVAR.baixar(new Blob([ultima.mid()], { type: 'audio/midi' }), nome + '.mid'); }
    else {
      const txt = botao.textContent; botao.disabled = true;
      try { GRAVAR.baixar(await ultima.mp3(p => { botao.textContent = 'Gerando… ' + Math.round(p * 100) + '%'; }), nome + '.mp3'); }
      catch (e) { toast(e.message, true); }
      botao.textContent = txt; botao.disabled = false;
    }
  }

  /* ---------- exportar loop pra jogo ---------- */
  function abrirExportar() {
    const m = S.atual && S.atual.tipo === 'musica' ? S.atual.m : null;
    if (!m) return toast('Escolha ou componha uma música primeiro.', true);
    $('#e-musica').textContent = m.nome;
    for (const k of ['tensao', 'energia', 'brilho']) { const r = $('#e-' + k); r.value = S.p[k]; r.nextElementSibling.textContent = S.p[k]; }
    $('#e-barra').hidden = true; $('#e-ir').disabled = false;
    duracaoExport(); $('#m-exportar').hidden = false;
  }
  function compassosExport() { const m = S.atual.m, ciclo = m.prog.length * m.porAcorde; return ciclo * Math.max(1, Math.round(8 / ciclo)) * +$('#e-voltas').value; }
  function duracaoExport() {
    const m = S.atual.m, bpm = m.bpm * (0.8 + 0.45 * $('#e-energia').value / 100), c = compassosExport();
    $('#e-dur').textContent = fmt(c * m.comp * 60 / bpm) + ` (${c} compassos)`;
  }
  async function exportar() {
    const m = S.atual.m, fmtSel = $('input[name=e-fmt]:checked').value, barra = $('#e-barra');
    $('#e-ir').disabled = true; barra.hidden = false; barra.firstElementChild.style.width = '5%';
    try {
      await motor.carregar(m);
      const r = await OV.renderizarLoop(m, {
        compassos: compassosExport(), semente: S.atual.semente,
        tensao: $('#e-tensao').value / 100, energia: $('#e-energia').value / 100, brilho: $('#e-brilho').value / 100,
        mudas: [...motor.p.mudas], progresso: p => { barra.firstElementChild.style.width = Math.round(5 + p * 80) + '%'; }
      });
      const canais = [r.buf.getChannelData(0), r.buf.getChannelData(1)], nome = GRAVAR.nomeArquivo(m.nome) + ' (loop)';
      const blob = fmtSel === 'wav' ? GRAVAR.wav(canais, r.buf.sampleRate) : await GRAVAR.mp3(canais, r.buf.sampleRate, p => { barra.firstElementChild.style.width = Math.round(85 + p * 15) + '%'; });
      barra.firstElementChild.style.width = '100%';
      GRAVAR.baixar(blob, nome + '.' + fmtSel);
      toast('Pronto! ' + fmt(r.dur) + ' que repetem sem corte.');
      $('#m-exportar').hidden = true;
    } catch (e) { toast('Não deu certo: ' + e.message, true); }
    $('#e-ir').disabled = false;
  }
  for (const k of ['tensao', 'energia', 'brilho']) $('#e-' + k).addEventListener('input', e => { e.target.nextElementSibling.textContent = e.target.value; duracaoExport(); });
  $('#e-voltas').addEventListener('input', duracaoExport);

  /* ---------- saída de áudio ---------- */
  async function listarSaidas() {
    if (!navigator.mediaDevices || !A.setSinkId) { $('#saida').closest('label').hidden = true; return; }
    let ds = await navigator.mediaDevices.enumerateDevices();
    if (ds.some(d => d.kind === 'audiooutput' && !d.label)) { try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach(t => t.stop()); ds = await navigator.mediaDevices.enumerateDevices(); } catch {} }
    const outs = ds.filter(d => d.kind === 'audiooutput' && d.deviceId !== 'default' && d.deviceId !== 'communications');
    const atual = LS.get('ov.saida', '');
    $('#saida').innerHTML = '<option value="">Padrão do sistema</option>' + outs.map(d => `<option value="${esc(d.deviceId)}" ${d.deviceId === atual ? 'selected' : ''}>${esc(d.label || 'Saída de áudio')}</option>`).join('');
    if (atual && outs.some(d => d.deviceId === atual)) A.setSinkId(atual).catch(() => {});
  }
  $('#saida').addEventListener('change', async e => {
    try { await A.setSinkId(e.target.value || ''); LS.set('ov.saida', e.target.value); toast(e.target.value ? 'Som indo pra ' + e.target.selectedOptions[0].textContent : 'Som na saída padrão.'); }
    catch (er) { toast('Não consegui trocar a saída: ' + er.message, true); }
  });
  if (navigator.mediaDevices) navigator.mediaDevices.addEventListener('devicechange', listarSaidas);

  /* ---------- tocar ao vivo ---------- */
  const salvaAv = () => LS.set('ov.av', S.av);
  $('#av-inst').innerHTML = Object.entries(OV.FAMILIAS).map(([f, nf]) => `<optgroup label="${nf}">${Object.entries(OV.INST).filter(([, v]) => v[3] === f).map(([k, v]) => `<option value="${k}">${esc(v[2])}</option>`).join('')}</optgroup>`).join('');
  $('#av-inst').value = S.av.inst; $('#av-vol').value = S.av.vol; $('#av-pc').checked = S.av.pc; $('#av-escala').checked = S.av.escala;
  const SEG = new Map(), PEDAL = { on: false, presas: new Set() };
  const musicaAtual = () => motor.musica || (S.atual && S.atual.tipo === 'musica' ? S.atual.m : null);
  function on(orig, n, vel) {
    const k = orig + ':' + n; if (SEG.has(k)) offAgora(k);
    const soa = S.av.escala ? OV.naEscala(musicaAtual(), n) : n;
    SEG.set(k, soa); PEDAL.presas.delete(k); acorda();
    if (TEMA.on) TEMA.notas.push({ k, n: soa, t: A.currentTime, dur: null });
    const instVivo = S.modo === 'estudio' && ESTUDIO.instCanal ? ESTUDIO.instCanal : S.av.inst;
    motor.notaOn(k, instVivo, soa, vel, S.av.vol / 100); pinta(n, true);
    if (S.modo === 'partitura') PARTITURA.entrada(soa);
    if (S.modo === 'estudio') ESTUDIO.entrada(soa, vel, false);
  }
  function offAgora(k) { if (!SEG.has(k)) return; if (S.modo === 'estudio') ESTUDIO.entrada(SEG.get(k), 0, true); SEG.delete(k); motor.notaOff(k); if (TEMA.on) { const x = [...TEMA.notas].reverse().find(y => y.k === k && y.dur == null); if (x) x.dur = A.currentTime - x.t; } }
  function off(orig, n) { const k = orig + ':' + n; pinta(n, false); if (PEDAL.on) { PEDAL.presas.add(k); return; } offAgora(k); }
  function pedal(v) { PEDAL.on = v; if (!v) { for (const k of PEDAL.presas) offAgora(k); PEDAL.presas.clear(); } }
  function soltaTudo() { PEDAL.on = false; PEDAL.presas.clear(); for (const k of [...SEG.keys()]) offAgora(k); $$('#piano .on').forEach(e => e.classList.remove('on')); }
  const TECLAS = { KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16 };
  const PRETAS = new Set([1, 3, 6, 8, 10]), NOMES = ['Dó', 'Dó#', 'Ré', 'Ré#', 'Mi', 'Fá', 'Fá#', 'Sol', 'Sol#', 'Lá', 'Lá#', 'Si'];
  const base = () => 12 * (S.av.oit + 1);
  function pinta(n, v) { const e = $(`#piano [data-pn="${n}"]`); if (e) e.classList.toggle('on', v); }
  function renderPiano() {
    const b0 = base() - 12, letras = Object.fromEntries(Object.entries(TECLAS).map(([c, i]) => [i + 12, c === 'Semicolon' ? 'Ç' : c.slice(3)]));
    let h = '';
    for (let i = 0; i < 36; i++) { const n = b0 + i, preta = PRETAS.has(i % 12); h += `<button class="pk ${preta ? 'preta' : 'branca'}" data-pn="${n}" aria-label="${NOMES[i % 12]} ${Math.floor(n / 12) - 1}">${S.av.pc && letras[i] ? `<kbd>${letras[i]}</kbd>` : ''}${i % 12 === 0 ? `<i>Dó${Math.floor(n / 12) - 1}</i>` : ''}</button>`; }
    $('#piano').innerHTML = h;
    $('#av-dica').innerHTML = S.av.pc ? `Teclado do PC: <b>A S D F G H J K</b> brancas, <b>W E T Y U</b> pretas · <b>Z/X</b> oitava (${S.av.oit}) · <b>C</b>/<b>Shift+C</b> força (${S.av.forca}) · <b>espaço</b> segura · <b>V B N</b> virada, silêncio, final · <b>F9</b> grava` : 'Toque nas teclas, ligue o teclado do PC ou conecte um teclado MIDI.';
    OV.carregaInst(A, S.av.inst);
  }
  const emCampo = el => el && el.closest && el.closest('input:not([type=range]):not([type=checkbox]):not([type=radio]),textarea,select,[contenteditable]');
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { $$('.modal').forEach(m => m.hidden = true); return; }
    if (e.code === 'F9') { e.preventDefault(); alternaGravar(); return; }
    if (S.modo === 'partitura' && !emCampo(e.target) && !$('.modal:not([hidden])') && PARTITURA.tecla(e)) { e.preventDefault(); return; }
    if (S.modo === 'estudio' && !emCampo(e.target) && !$('.modal:not([hidden])') && ESTUDIO.tecla(e)) { e.preventDefault(); return; }
    if (emCampo(e.target) || e.ctrlKey || e.metaKey || e.altKey || $('.modal:not([hidden])')) return;
    const padTecla = { KeyV: 'virada', KeyB: 'silencio', KeyN: 'final' }[e.code];
    if (padTecla && !e.repeat && S.modo === 'palco') { e.preventDefault(); motor.pad(padTecla); flashPad(padTecla); return; }
    if (!S.av.pc) return;
    if (e.code in TECLAS) { e.preventDefault(); if (!e.repeat) on('k', base() + TECLAS[e.code], S.av.forca); return; }
    if (e.code === 'KeyZ' || e.code === 'KeyX') { e.preventDefault(); soltaTudo(); S.av.oit = Math.max(1, Math.min(7, S.av.oit + (e.code === 'KeyX' ? 1 : -1))); salvaAv(); renderPiano(); }
    else if (e.code === 'KeyC' || e.code === 'KeyV') { e.preventDefault(); }
    else if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) pedal(true); }
  });
  // C e V da força: V já é a virada, então força fica em C (menos) e Shift+C (mais)
  document.addEventListener('keydown', e => { if (S.av.pc && e.code === 'KeyC' && !emCampo(e.target) && !e.ctrlKey) { S.av.forca = Math.max(20, Math.min(127, S.av.forca + (e.shiftKey ? 20 : -20))); salvaAv(); renderPiano(); } });
  document.addEventListener('keyup', e => {
    if (!S.av.pc) return;
    if (e.code === 'Space' && PEDAL.on) { pedal(false); return; }
    if (e.code in TECLAS) off('k', base() + TECLAS[e.code]);
  });
  window.addEventListener('blur', soltaTudo);
  let dedo = null;
  $('#piano').addEventListener('pointerdown', e => { const k = e.target.closest('[data-pn]'); if (!k) return; e.preventDefault(); dedo = +k.dataset.pn; on('t', dedo, S.av.forca); try { k.releasePointerCapture(e.pointerId); } catch {} });
  $('#piano').addEventListener('pointerover', e => { if (dedo == null || !(e.buttons & 1)) return; const k = e.target.closest('[data-pn]'); if (!k || +k.dataset.pn === dedo) return; off('t', dedo); dedo = +k.dataset.pn; on('t', dedo, S.av.forca); });
  document.addEventListener('pointerup', () => { if (dedo != null) { off('t', dedo); dedo = null; } });
  // teclado MIDI
  const MIDI_IN = { nomes: [] };
  if (navigator.requestMIDIAccess) navigator.requestMIDIAccess().then(acc => {
    const liga = () => {
      MIDI_IN.nomes = [];
      for (const inp of acc.inputs.values()) {
        MIDI_IN.nomes.push(inp.name || 'Teclado MIDI');
        inp.onmidimessage = ev => {
          const [st, a, b] = ev.data, tp = st & 0xf0;
          if (tp === 0x90 && b > 0) on('m', a, b);
          else if (tp === 0x80 || (tp === 0x90 && b === 0)) off('m', a);
          else if (tp === 0xb0 && a === 64) pedal(b >= 64);
          else if (tp === 0xb0 && (a === 120 || a === 123)) soltaTudo();
        };
      }
      $('#av-midi').innerHTML = MIDI_IN.nomes.length ? '🎹 ' + MIDI_IN.nomes.map(esc).join(', ') : 'Nenhum teclado MIDI (se plugar um, aparece aqui)';
    };
    acc.onstatechange = liga; liga();
  }).catch(() => { $('#av-midi').textContent = 'O MIDI foi bloqueado.'; });
  else $('#av-midi').textContent = '';

  /* ---------- eventos ---------- */
  function flashPad(p) { const b = $(`[data-pad="${p}"]`); if (b) { b.classList.add('bateu'); setTimeout(() => b.classList.remove('bateu'), 400); } }
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) { if (e.target.classList.contains('modal')) e.target.hidden = true; return; }
    const d = b.dataset;
    if (d.humor !== undefined) { S.humor = d.humor; LS.set('ov.humor', S.humor); renderHumores(); return; }
    if (d.abre) { const m = acha(d.abre); if (m) tocarMusica(m); return; }
    if (d.apaga) { S.minhas = S.minhas.filter(m => m.id !== d.apaga); LS.set('ov.minhas', S.minhas); renderTudo(); return; }
    if (d.peca) { abrirPeca(S.pecas[+d.peca]); return; }
    if (d.apagaPeca) { const p = S.pecas.splice(+d.apagaPeca, 1)[0]; LS.set('ov.pecas', LS.get('ov.pecas', []).filter(x => x.nome !== p.nome)); if (S.atual && S.atual.peca === p) { tocador.parar(); S.atual = null; } renderTudo(); return; }
    if (d.mudamidi) { const pc = S.atual.peca; pc.mudos = pc.mudos || new Set(); if (pc.mudos.has(d.mudamidi)) pc.mudos.delete(d.mudamidi); else pc.mudos.add(d.mudamidi); guardaAjustes(pc); renderCamadas(); return; }
    if (d.muda) { const ci = +d.muda; motor.mudo(ci, !motor.p.mudas.has(ci)); renderCamadas(); return; }
    if (d.pad) { motor.pad(d.pad); flashPad(d.pad); return; }
    if (d.baixar === 'est') { if (ultima && ultima.notas.length) { abrirEstudio(ESTUDIO.deNotas(ultima.notas, { bpm: ultima.bpm, nome: ultima.nome })); b.closest('.modal').hidden = true; } else toast('Não teve nenhuma nota nessa gravação.', true); return; }
    if (d.proj) { const p = S.projetos.find(x => x.id === d.proj); if (p) abrirEstudio(JSON.parse(JSON.stringify(p))); return; }
    if (d.apagaProj) { if (!confirm('Apagar este projeto?')) return; S.projetos = S.projetos.filter(x => x.id !== d.apagaProj); LS.set('ov.projetos', S.projetos); renderListas(); return; }
    if (d.baixar === 'ptr') { if (ultima && ultima.notas.length) { abrirPartitura(PARTITURA.deNotas(ultima.notas, { bpm: ultima.bpm, titulo: ultima.nome })); b.closest('.modal').hidden = true; } else toast('Não teve nenhuma nota nessa gravação.', true); return; }
    if (d.baixar) { baixarGravacao(d.baixar, b); return; }
    if (d.modo) { trocaModo(d.modo); return; }
    if (d.ptr) { const p = S.partituras.find(x => x.id === d.ptr); if (p) abrirPartitura(p, true); return; }
    if (d.apagaPtr) { if (!confirm('Apagar esta partitura?')) return; S.partituras = S.partituras.filter(x => x.id !== d.apagaPtr); LS.set('ov.partituras', S.partituras); if (PARTITURA.aberta && PARTITURA.aberta.id === d.apagaPtr) abrirPartitura(PARTITURA.nova()); renderListas(); return; }
    if (d.fechar !== undefined) { b.closest('.modal').hidden = true; return; }
    switch (b.id) {
      case 'compor': return compor();
      case 'parar': motor.parar(); renderTopo(); return;
      case 'tocar': if (S.atual && S.atual.tipo === 'musica') tocarMusica(S.atual.m, S.atual.semente); return;
      case 'salvar': {
        const m = S.atual.m; if (S.minhas.some(x => x.id === m.id)) return toast('Já está nas Minhas músicas.');
        S.minhas.unshift(JSON.parse(JSON.stringify(m))); LS.set('ov.minhas', S.minhas); renderTudo(); return toast('Guardada! ★');
      }
      case 'renomear': {
        const m = S.atual.m, n = prompt('Nome da música', m.nome); if (!n || !n.trim()) return;
        m.nome = n.trim().slice(0, 60); const mi = S.minhas.find(x => x.id === m.id); if (mi) { mi.nome = m.nome; LS.set('ov.minhas', S.minhas); }
        renderTudo(); return;
      }
      case 'gravar': return alternaGravar();
      case 'exportar': return abrirExportar();
      case 'e-ir': return exportar();
      case 'tema': return alternaTema();
      case 'novo-proj': return abrirEstudio(ESTUDIO.novo());
      case 'no-estudio': {
        const at = S.atual;
        if (at.tipo === 'musica') return abrirEstudio(ESTUDIO.deMusica(at.m, at.semente, { tensao: S.p.tensao / 100, energia: S.p.energia / 100, brilho: S.p.brilho / 100 }));
        const pc = at.peca, mud = pc.mudos || new Set();
        return abrirEstudio(ESTUDIO.deNotas(pc.notas.filter(x => !mud.has(x.inst.startsWith('bateria:') ? 'bateria' : x.inst)).map(x => ({ ...x, inst: x.inst.startsWith('bateria:') ? (x.inst === 'bateria:caixa' ? 'caixa' : 'bumbo') : ((pc.troca && pc.troca[x.inst]) || x.inst), dur: x.dur, vel: x.vel })), { bpm: pc.bpm, nome: pc.nome }));
      }
      case 'nova-ptr': return abrirPartitura(PARTITURA.nova());
      case 'na-partitura': { const pc = S.atual.peca, mud = pc.mudos || new Set(); return abrirPartitura(PARTITURA.deNotas(pc.notas.filter(x => !x.inst.startsWith('bateria:') && !mud.has(x.inst)).map(x => ({ ...x, inst: (pc.troca && pc.troca[x.inst]) || x.inst })), { bpm: pc.bpm, titulo: pc.nome })); }
      case 'abrir-midi': $('#arq-midi').value = ''; $('#arq-midi').click(); return;
    }
  });
  $('#arq-midi').addEventListener('change', e => abrirMidis([...e.target.files]));
  // arrastar .mid pra janela
  document.addEventListener('dragover', e => e.preventDefault());
  document.addEventListener('drop', e => { e.preventDefault(); const fs = [...e.dataTransfer.files].filter(f => /\.midi?$/i.test(f.name)); if (fs.length) abrirMidis(fs); });
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.trocamidi) {
      const pc = S.atual.peca, orig = t.dataset.trocamidi; pc.troca = pc.troca || {};
      if (t.value === orig) delete pc.troca[orig]; else pc.troca[orig] = t.value;
      OV.carregaInst(A, t.value); guardaAjustes(pc); renderCamadas(); return;
    }
    if (t.dataset.troca !== undefined) {
      const ci = +t.dataset.troca, m = S.atual.m, c = m.camadas[ci];
      if (c.tipo === 'bateria') c.estilo = t.value; else { c.inst = t.value; OV.carregaInst(A, t.value); }
      const mi = S.minhas.find(x => x.id === m.id); if (mi) { mi.camadas = JSON.parse(JSON.stringify(m.camadas)); LS.set('ov.minhas', S.minhas); }
      return;
    }
    if (t.id === 'av-inst') { soltaTudo(); S.av.inst = t.value; salvaAv(); OV.carregaInst(A, t.value); }
    if (t.id === 'av-pc') { S.av.pc = t.checked; salvaAv(); soltaTudo(); renderPiano(); }
    if (t.id === 'av-escala') { S.av.escala = t.checked; salvaAv(); }
  });
  $('#av-vol').addEventListener('input', e => { S.av.vol = +e.target.value; salvaAv(); });
  $('#volume').value = LS.get('ov.vol', 85);
  $('#volume').addEventListener('input', e => { LS.set('ov.vol', +e.target.value); mestre.gain.setTargetAtTime(Math.pow(e.target.value / 100, 1.6), A.currentTime, 0.05); });
  // o motor pode trocar a receita (instrumento) e o resto da tela precisa saber
  motor.on(ev => { if (ev.tipo === 'musica') renderTopo(); });

  /* ---------- partitura ---------- */
  PARTITURA.montar($('#partitura'), {
    motor, A, toast,
    // a partitura vai tocar: para a música e o MIDI que estiverem tocando
    virarMusica: (notas, bpm, titulo) => temaParaMusica(notas, bpm, titulo),
    paraEstudio: (notas, bpm, nome, comp) => abrirEstudio(ESTUDIO.deNotas(notas, { bpm, nome, comp })),
    antesDeTocar: () => { if (motor.musica) motor.parar(0.4); if (tocador.tocando) { tocador.pausa = tocador.posicao; tocador.parar(); } ESTUDIO.parar(); renderTopo(); }, baixar: (blob, nome) => GRAVAR.baixar(blob, GRAVAR.nomeArquivo(nome.replace(/\.[a-z]+$/, '')) + nome.match(/\.[a-z]+$/)[0]),
    salvar: p => { const i = S.partituras.findIndex(x => x.id === p.id), c = JSON.parse(JSON.stringify(p)); if (i >= 0) S.partituras[i] = c; else S.partituras.unshift(c); if (!LS.set('ov.partituras', S.partituras)) toast('Sem espaço pra guardar mais partituras.', true); renderListas(); }
  });
  ESTUDIO.montar($('#estudio'), {
    motor, A, toast, baixar: (blob, nome) => GRAVAR.baixar(blob, GRAVAR.nomeArquivo(nome.replace(/\.[a-z]+$/, '')) + nome.match(/\.[a-z]+$/)[0]),
    salvar: p => { const i = S.projetos.findIndex(x => x.id === p.id), c = JSON.parse(JSON.stringify(p)); if (i >= 0) S.projetos[i] = c; else S.projetos.unshift(c); if (!LS.set('ov.projetos', S.projetos)) toast('Sem espaço pra guardar mais projetos. Apague algum antigo.', true); renderListas(); },
    antesDeTocar: () => { if (motor.musica) motor.parar(0.4); if (tocador.tocando) { tocador.pausa = tocador.posicao; tocador.parar(); } PARTITURA.parar(); renderTopo(); },
    paraPartitura: (notas, bpm, nome) => abrirPartitura(PARTITURA.deNotas(notas, { bpm, titulo: nome }))
  });
  function abrirEstudio(p) { ESTUDIO.abrir(p); trocaModo('estudio'); if (!S.projetos.some(x => x.id === p.id)) { S.projetos.unshift(JSON.parse(JSON.stringify(p))); LS.set('ov.projetos', S.projetos); renderListas(); } }
  function trocaModo(m) {
    S.modo = m;
    $$('[data-modo]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.modo === m)));
    $('.palco').hidden = m !== 'palco'; $('#partitura').hidden = m !== 'partitura'; $('#estudio').hidden = m !== 'estudio';
    $('#av-inst').disabled = m === 'estudio'; $('#av-inst').title = m === 'estudio' ? 'No estúdio o teclado toca o canal escolhido no rack' : '';
    if (m === 'estudio') { if (!ESTUDIO.aberto) ESTUDIO.abrir(S.projetos[0] ? JSON.parse(JSON.stringify(S.projetos[0])) : ESTUDIO.novo()); else ESTUDIO.desenhaTudo(); }
    if (m === 'partitura') { if (!PARTITURA.aberta) PARTITURA.abrir(S.partituras[0] ? JSON.parse(JSON.stringify(S.partituras[0])) : PARTITURA.nova()); else PARTITURA.desenha(); }
    else PARTITURA.parar();
    renderListas();
  }
  function abrirPartitura(p, existente) {
    PARTITURA.abrir(existente ? JSON.parse(JSON.stringify(p)) : p);
    trocaModo('partitura');
  }
  document.addEventListener('ptr-tocando', () => {});

  /* ---------- trilha adaptativa: o jogo manda ---------- */
  const semAcento = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  function achaMusica(nome) {
    const q = semAcento(nome), todas = [...Object.values(COMPOSITOR.BIBLIOTECA), ...S.minhas, ...S.recentes];
    return todas.find(m => semAcento(m.id) === q) || todas.find(m => semAcento(m.nome) === q) || todas.find(m => semAcento(m.nome).includes(q));
  }
  let ultimoJogo = 0;
  function aplicaControle(c) {
    ultimoJogo = Date.now();
    const b = $('#jogos'); b.classList.add('vivo', 'bateu'); setTimeout(() => b.classList.remove('bateu'), 250);
    for (const k of ['tensao', 'energia', 'brilho']) if (c[k] !== undefined) { S.p[k] = Math.round(c[k]); const r = $('#p-' + k); r.value = S.p[k]; r.parentElement.querySelector('output').textContent = S.p[k]; motor.set(k, S.p[k] / 100); }
    if (c.tensao !== undefined) renderCamadas();
    if (c.volume !== undefined) { $('#volume').value = c.volume; mestre.gain.setTargetAtTime(Math.pow(c.volume / 100, 1.6), A.currentTime, 0.1); }
    if (c.musica === null) { motor.parar(1.5); renderTopo(); }
    else if (c.musica !== undefined) {
      const q = semAcento(c.musica);
      if (q === 'compor' || q.startsWith('compor:')) { const h = q.split(':')[1]; const m = COMPOSITOR.compor(c.semente || 0, COMPOSITOR.HUMORES[h] ? h : null); S.recentes.unshift(m); S.recentes = S.recentes.slice(0, 8); tocarMusica(m, m.semente); }
      else {
        const m = achaMusica(c.musica);
        if (!m) toast('O jogo pediu "' + c.musica + '", mas não achei essa música.', true);
        else if (!(motor.musica && motor.musica.id === m.id)) tocarMusica(m, c.semente);
      }
    }
    if (c.pad) { motor.pad(c.pad); flashPad(c.pad); }
    $('#j-status').textContent = 'Último pedido do jogo: ' + JSON.stringify(c) + ' (agora há pouco)';
    mandaEstado();
  }
  let estadoT = 0;
  function mandaEstado() {
    clearTimeout(estadoT);
    estadoT = setTimeout(() => {
      const m = motor.musica;
      fetch('/api/estado', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tocando: !!m, musica: m ? m.nome : null, id: m ? m.id : null, tensao: S.p.tensao, energia: S.p.energia, brilho: S.p.brilho }) }).catch(() => {});
    }, 200);
  }
  motor.on(ev => { if (ev.tipo === 'musica' || ev.tipo === 'parou') mandaEstado(); });
  if (window.EventSource && /^https?:/.test(location.protocol)) {
    const es = new EventSource('/api/eventos');
    es.onmessage = e => { try { aplicaControle(JSON.parse(e.data)); } catch {} };
  }
  const CODIGOS = {
    js: u => `// Coloque o orquestra-viva.js no jogo (botão abaixo) ou carregue direto da orquestra:
// <script src="${u}/orquestra-viva.js"></script>

OrquestraViva.musica('Exploração', { tensao: 20 });   // começou a fase

// no seu loop: a vida do jogador vira tensão
OrquestraViva.tensao(100 - jogador.vida);

// o chefe apareceu!
OrquestraViva.virada();
OrquestraViva.musica('Combate', { tensao: 70, energia: 80 });

// ganhou
OrquestraViva.final();`,
    godot: u => `# Godot 4 (GDScript): um HTTPRequest como filho do nó
func orquestra(dados: Dictionary) -> void:
	$HTTPRequest.request("${u}/api/controle", ["Content-Type: application/json"],
		HTTPClient.METHOD_POST, JSON.stringify(dados))

func _on_chefe_apareceu():
	orquestra({"pad": "virada"})
	orquestra({"musica": "Combate", "tensao": 70})`,
    unity: u => `// Unity (C#)
using UnityEngine.Networking;
IEnumerator Orquestra(string json) {
  var r = new UnityWebRequest("${u}/api/controle", "POST");
  r.uploadHandler = new UploadHandlerRaw(System.Text.Encoding.UTF8.GetBytes(json));
  r.SetRequestHeader("Content-Type", "application/json");
  yield return r.SendWebRequest();
}
// StartCoroutine(Orquestra("{\"musica\":\"Combate\",\"tensao\":70}"));`,
    curl: u => `# Do terminal, de um script, do Stream Deck/DeckFriend, de qualquer lugar:
curl "${u}/api/controle?musica=Horror&tensao=40"
curl "${u}/api/controle?tensao=90"
curl "${u}/api/controle?pad=virada"
curl -X POST ${u}/api/controle -d '{"musica":"compor:epico","semente":42}'
curl ${u}/api/estado`
  };
  let codAtual = 'js';
  function renderJogos() {
    const u = location.origin;
    $('#j-url').textContent = u; $('#j-codigo').textContent = CODIGOS[codAtual](u);
    $$('[data-cod]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cod === codAtual)));
    if (!ultimoJogo) $('#j-status').textContent = 'Nenhum jogo mandou nada ainda. Quando mandar, a bolinha do botão 🎮 acende.';
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.cod) { codAtual = b.dataset.cod; renderJogos(); }
    else if (b.id === 'jogos') { renderJogos(); $('#m-jogos').hidden = false; }
    else if (b.id === 'j-copiar') { navigator.clipboard.writeText($('#j-codigo').textContent).then(() => toast('Copiado!')).catch(() => toast('Não consegui copiar.', true)); }
    else if (b.id === 'j-baixar') { fetch('orquestra-viva.js').then(r => r.blob()).then(bl => GRAVAR.baixar(bl, 'orquestra-viva.js')); }
    else if (b.id === 'j-testar') {
      if (!motor.musica) return toast('Toque uma música primeiro.', true);
      fetch('/api/controle', { method: 'POST', body: JSON.stringify({ tensao: 90, pad: 'virada' }) }).catch(() => toast('O servidor não respondeu.', true));
    }
  });

  carregaPecasGuardadas();
  renderHumores(); renderTudo(); renderPiano(); listarSaidas();
})();
