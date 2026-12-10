'use strict';
/* Orquestra Viva: a casca do app (navegação, biblioteca, palco, transporte, teclado ao vivo, gravação e jogos). */
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LS = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } } };
  const ic = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  let toastT = 0;
  function toast(msg, ruim) { const t = $('#toast'); t.textContent = msg; t.className = 'toast on' + (ruim ? ' ruim' : ''); clearTimeout(toastT); toastT = setTimeout(() => t.className = 'toast', 3500); }
  const fmt = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const COR = { cordas: '#d99a4e', vozes: '#a99be0', metais: '#df7b52', madeiras: '#6fbf91', teclas: '#6f9fe0', dedilhadas: '#d6bd5e', baixos: '#9b7fd6', sintetizadores: '#57bcbc', percussao: '#d86070', bateria: '#d86070' };
  const corDe = inst => COR[inst === 'bateria' ? 'bateria' : (OV.INST[inst] || [])[3]] || '#9aa0a9';

  // sliders mostram o preenchimento até o valor
  const pinta = r => r.style.setProperty('--v', ((r.value - r.min) / (r.max - r.min) * 100) + '%');
  document.addEventListener('input', e => { if (e.target.type === 'range') pinta(e.target); });
  const pintaTodos = () => $$('input[type=range]').forEach(pinta);

  // pergunta com campo (o Electron não tem prompt())
  function pergunta(titulo, valor) {
    return new Promise(ok => {
      const m = document.createElement('div'); m.className = 'modal';
      m.innerHTML = `<form class="caixa"><div class="caixa-cab"><h2>${esc(titulo)}</h2></div><input value="${esc(valor)}" maxlength="80"><div class="linha fim"><button type="button" class="btn" data-n>Cancelar</button><button class="btn pri">OK</button></div></form>`;
      document.body.appendChild(m); const i = $('input', m); i.focus(); i.select();
      const fim = v => { m.remove(); ok(v); };
      $('[data-n]', m).onclick = () => fim(null); m.onclick = e => { if (e.target === m) fim(null); };
      $('form', m).onsubmit = e => { e.preventDefault(); fim(i.value.trim() || null); };
      m.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); fim(null); } };
    });
  }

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
    atual: null, // { tipo: 'musica', m, semente } | { tipo: 'midi', peca }
    humor: LS.get('ov.humor', ''), minhas: LS.get('ov.minhas', []), recentes: [], pecas: [],
    vista: 'biblioteca', aba: LS.get('ov.aba', 'musicas'), busca: '',
    partituras: LS.get('ov.partituras', []), projetos: LS.get('ov.projetos', []),
    p: Object.assign({ tensao: 30, energia: 50, brilho: 60 }, LS.get('ov.p', {})),
    av: Object.assign({ inst: 'acoustic_grand_piano', vol: 80, pc: true, escala: false, oit: 4, forca: 100 }, LS.get('ov.av', {})),
    teclado: LS.get('ov.teclado', false)
  };
  for (const k of ['tensao', 'energia', 'brilho']) motor.set(k, S.p[k] / 100);

  /* =================== BIBLIOTECA =================== */
  $('#humor').innerHTML = '<option value="">Qualquer clima</option>' + COMPOSITOR.HUMOR_IDS.map(h => `<option value="${h}">${esc(COMPOSITOR.HUMORES[h].nome)}</option>`).join('');
  $('#humor').value = S.humor;
  const semAcento = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const bate = (...t) => !S.busca || semAcento(t.join(' ')).includes(semAcento(S.busca));
  const fila = ({ on, tipo, nome, info, acoes, dados }) => `<div class="fila ${on ? 'on' : ''}" ${dados}><span class="tipo">${ic(tipo)}</span><div class="nome"><b>${esc(nome)}</b><small>${esc(info)}</small></div><div class="acoes">${acoes || ''}</div></div>`;
  const acao = (icone, titulo, dados) => `<button class="ico" title="${titulo}" ${dados}>${ic(icone)}</button>`;
  function renderBiblioteca() {
    $$('#bib-abas button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.aba === S.aba)));
    $('#c-musicas').textContent = S.minhas.length + S.recentes.length + Object.keys(COMPOSITOR.BIBLIOTECA).length;
    $('#c-partituras').textContent = S.partituras.length; $('#c-projetos').textContent = S.projetos.length; $('#c-midi').textContent = S.pecas.length;
    const tocandoId = S.atual && S.atual.tipo === 'musica' ? S.atual.m.id : null;
    let h = '';
    if (S.aba === 'musicas') {
      const linha = (m, onde) => bate(m.nome, COMPOSITOR.resumo(m)) ? fila({
        on: m.id === tocandoId, tipo: 'palco', nome: m.nome, info: COMPOSITOR.resumo(m), dados: `data-abre="${onde}:${esc(m.id)}"`,
        acoes: acao('play', 'Tocar', `data-abre="${onde}:${esc(m.id)}"`) + (onde === 'recente' ? acao('estrela', 'Guardar', `data-guarda="${esc(m.id)}"`) : '') + (onde === 'minha' ? acao('lapis', 'Renomear', `data-renomeia="${esc(m.id)}"`) + acao('lixo', 'Apagar', `data-apaga="${esc(m.id)}"`) : '')
      }) : '';
      const bloco = (tit, l, onde, vazio) => { const c = l.map(m => linha(m, onde)).join(''); return (c || vazio) ? `<div class="grupo-tit"><h3>${tit}</h3><span class="sub">${l.length}</span></div>${c || `<p class="vazio">${vazio}</p>`}` : ''; };
      h = bloco('Compostas agora', S.recentes, 'recente', '') + bloco('Guardadas', S.minhas, 'minha', S.busca ? '' : 'Componha uma música e toque na estrela pra guardar aqui.') + bloco('Prontas', Object.values(COMPOSITOR.BIBLIOTECA), 'pronta', '');
    } else if (S.aba === 'partituras') {
      h = S.partituras.filter(p => bate(p.titulo)).map(p => fila({
        on: S.vista === 'partitura' && PARTITURA.aberta && PARTITURA.aberta.id === p.id, tipo: 'partitura', nome: p.titulo,
        info: `${p.pautas.map(pt => OV.nomeInst(pt.inst)).join(', ')} · ${p.compassos} compassos · ${p.bpm} bpm`, dados: `data-ptr="${esc(p.id)}"`,
        acoes: acao('lixo', 'Apagar', `data-apaga-ptr="${esc(p.id)}"`)
      })).join('') || `<p class="vazio">${S.busca ? 'Nada encontrado.' : 'Nenhuma partitura ainda. Crie uma em "Nova partitura", ou abra um MIDI ou uma gravação como partitura.'}</p>`;
    } else if (S.aba === 'projetos') {
      h = S.projetos.filter(p => bate(p.nome)).map(p => fila({
        on: S.vista === 'estudio' && ESTUDIO.aberto && ESTUDIO.aberto.id === p.id, tipo: 'estudio', nome: p.nome,
        info: `${p.canais.length} canais · ${p.padroes.length} padrões · ${p.bpm} bpm`, dados: `data-proj="${esc(p.id)}"`,
        acoes: acao('lixo', 'Apagar', `data-apaga-proj="${esc(p.id)}"`)
      })).join('') || `<p class="vazio">${S.busca ? 'Nada encontrado.' : 'Nenhum projeto ainda. Monte um no rack de canais, no piano roll e na playlist do Estúdio.'}</p>`;
    } else {
      h = S.pecas.map((p, i) => bate(p.nome) ? fila({
        on: S.atual && S.atual.tipo === 'midi' && S.atual.peca === p, tipo: 'arquivo', nome: p.nome,
        info: `${fmt(p.dur)} · ${p.insts.length} instrumento${p.insts.length === 1 ? '' : 's'}`, dados: `data-peca="${i}"`,
        acoes: acao('play', 'Tocar', `data-peca="${i}"`) + acao('partitura', 'Abrir como partitura', `data-peca-ptr="${i}"`) + acao('lixo', 'Tirar da lista', `data-apaga-peca="${i}"`)
      }) : '').join('') || `<p class="vazio">${S.busca ? 'Nada encontrado.' : 'Abra um arquivo MIDI ou MusicXML (ou arraste pra janela) e a orquestra toca.'}</p>`;
    }
    $('#bib-lista').innerHTML = h;
  }
  function acha(ref) {
    const [onde, id] = ref.split(':');
    if (onde === 'pronta') return COMPOSITOR.BIBLIOTECA[id];
    if (onde === 'minha') return S.minhas.find(m => m.id === id);
    return S.recentes.find(m => m.id === id);
  }

  /* =================== TOCAR =================== */
  // cada pedido de tocar ganha um número: parar (ou trocar de música) durante o carregamento cancela o velho
  let pedido = 0, carregandoMusica = false;
  async function tocarMusica(m, semente) {
    tocador.parar(true); PARTITURA.parar(); ESTUDIO.parar();
    const meu = ++pedido;
    S.atual = { tipo: 'musica', m, semente: semente || m.semente || ((Math.random() * 4294967295) >>> 0) };
    trocaVista('palco'); acorda();
    const faltam = OV.instsDe(m).filter(i => !OV.pronto(i));
    if (faltam.length) { carregandoMusica = true; renderTudo(); $('#carregando').hidden = false; await motor.carregar(m); }
    if (meu !== pedido) return;
    carregandoMusica = false; $('#carregando').hidden = true;
    motor.p.mudas.clear(); motor.tocar(m, S.atual.semente);
    renderTudo();
  }
  function cancelaCarregamento() { if (!carregandoMusica) return false; pedido++; carregandoMusica = false; $('#carregando').hidden = true; renderTudo(); return true; }
  const TEMA = { on: false, notas: [] };
  function alternaTema() {
    if (!TEMA.on) {
      TEMA.on = true; TEMA.notas = [];
      $('#tema').classList.add('on'); $('#tema-txt').textContent = 'Gravando: toque e clique pra terminar';
      if (!S.teclado) mostraTeclado(true);
      return;
    }
    TEMA.on = false; $('#tema').classList.remove('on'); $('#tema-txt').textContent = 'A partir de um tema';
    for (const x of TEMA.notas) if (x.dur == null) x.dur = A.currentTime - x.t;
    if (TEMA.notas.length < 2) return toast('Toque pelo menos duas notas pro tema.', true);
    const q = COMPOSITOR.quantiza(TEMA.notas);
    temaParaMusica(q.notas, q.bpm);
  }
  function temaParaMusica(notas, bpm, nome) {
    try {
      const m = COMPOSITOR.desenvolverTema(notas, { bpm, humor: S.humor || null, nome });
      S.recentes.unshift(m); S.recentes = S.recentes.slice(0, 8);
      tocarMusica(m, m.semente);
      toast('Tema desenvolvido em ' + COMPOSITOR.resumo(m).split(' · ').slice(1).join(' · ') + '. Suba a tensão pra ouvir as variações.');
    } catch (e) { toast(e.message, true); }
  }
  function compor() {
    const m = COMPOSITOR.compor(0, S.humor || null);
    S.recentes.unshift(m); S.recentes = S.recentes.slice(0, 8);
    tocarMusica(m, m.semente);
  }

  /* =================== PALCO =================== */
  function renderPalco() {
    const at = S.atual, mus = at && at.tipo === 'musica' ? at.m : null, pec = at && at.tipo === 'midi' ? at.peca : null;
    $('#palco-vazio').hidden = !!at; $('#palco').hidden = !at;
    if (!at) return;
    $('#nome').textContent = mus ? mus.nome : pec.nome;
    $('#resumo').textContent = mus ? COMPOSITOR.resumo(mus) + (mus.composta ? ' · semente ' + mus.semente : '') : `Arquivo MIDI · ${fmt(pec.dur)} · ${pec.insts.map(OV.nomeInst).join(', ')}`;
    const salva = mus && S.minhas.some(x => x.id === mus.id);
    $('#salvar').hidden = !mus || mus.pronta; $('#salvar').classList.toggle('on', !!salva); $('#salvar').title = salva ? 'Já está guardada' : 'Guardar na Biblioteca';
    $('#renomear').hidden = !mus || mus.pronta;
    $('#tocador').hidden = !pec; $('#controles').hidden = !!pec;
    $$('.pad').forEach(b => b.disabled = !motor.musica);
  }
  function renderCamadas() {
    const at = S.atual, box = $('#camadas');
    if (!at) { box.innerHTML = ''; return; }
    const opcoesTodas = sel => Object.entries(OV.FAMILIAS).map(([f, nf]) => `<optgroup label="${nf}">${Object.entries(OV.INST).filter(([, v]) => v[3] === f).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(v[2])}</option>`).join('')}</optgroup>`).join('');
    if (at.tipo === 'midi') {
      const pc = at.peca, mudos = pc.mudos || new Set(), temBateria = pc.notas.some(x => x.inst.startsWith('bateria:'));
      box.innerHTML = pc.insts.map(i => {
        const agora = (pc.troca && pc.troca[i]) || i;
        return `<div class="camada ${mudos.has(i) ? 'muda' : ''}" style="--cor:${corDe(agora)}">
          <button class="c-liga" data-mudamidi="${esc(i)}" title="${mudos.has(i) ? 'Soltar' : 'Calar'}"><i class="luz" data-luz="i:${esc(i)}"></i></button>
          <select data-trocamidi="${esc(i)}" aria-label="Instrumento">${opcoesTodas(agora)}</select>
          <span class="c-papel">${agora === i ? 'original' : 'no lugar de ' + esc(OV.nomeInst(i).toLowerCase())}</span></div>`;
      }).join('') + (temBateria ? `<div class="camada ${mudos.has('bateria') ? 'muda' : ''}" style="--cor:${corDe('bateria')}"><button class="c-liga" data-mudamidi="bateria" title="Calar ou soltar"><i class="luz" data-luz="i:bateria"></i></button><span class="c-nome">Bateria</span><span class="c-papel">canal 10</span></div>` : '');
      return;
    }
    const m = at.m, t = S.p.tensao / 100;
    box.innerHTML = m.camadas.map((c, ci) => {
      const inst = c.tipo === 'bateria' ? 'bateria' : c.inst, muda = motor.p.mudas.has(ci), dentro = t >= (c.de || 0) && (c.ate == null || t <= c.ate);
      const fam = c.tipo === 'bateria' ? null : (OV.INST[c.inst] || OV.INST.acoustic_grand_piano)[3];
      const opcoes = c.tipo === 'bateria' ? Object.keys(OV.BATERIAS).map(e => `<option value="${e}" ${c.estilo === e ? 'selected' : ''}>Bateria: ${e}</option>`).join('')
        : Object.entries(OV.INST).filter(([, v]) => v[3] === fam || (['drone', 'pad'].includes(c.tipo) && v[4])).map(([k, v]) => `<option value="${k}" ${k === c.inst ? 'selected' : ''}>${esc(v[2])}</option>`).join('');
      return `<div class="camada ${muda ? 'muda' : ''} ${dentro ? '' : 'fora'}" style="--cor:${corDe(inst)}">
        <button class="c-liga" data-muda="${ci}" title="${muda ? 'Soltar' : 'Calar'}"><i class="luz" data-luz="c:${ci}"></i></button>
        <select data-troca="${ci}" aria-label="Instrumento">${opcoes}</select>
        <span class="c-papel">${esc(PAPEIS[c.tipo] || c.tipo)}${dentro ? '' : ` · entra com tensão ${Math.ceil((c.de || 0) * 100)}`}</span></div>`;
    }).join('');
  }
  const PAPEIS = { tema: 'seu tema', drone: 'nota de fundo', pad: 'acordes longos', tremolo: 'trêmulo', ostinato: 'ostinato', arpejo: 'arpejo', acordes: 'ritmo de acordes', baixo: 'baixo', pulso: 'percussão', bateria: 'bateria', golpe: 'golpes', melodia: 'melodia' };
  function renderTudo() { renderBiblioteca(); renderPalco(); renderCamadas(); renderTopo(); }

  function ligaSlider(id, k) {
    const r = $('#' + id), o = r.parentElement.querySelector('output');
    r.value = S.p[k]; o.textContent = S.p[k];
    r.addEventListener('input', () => { S.p[k] = +r.value; o.textContent = r.value; motor.set(k, S.p[k] / 100); LS.set('ov.p', S.p); if (k === 'tensao') renderCamadas(); mandaEstado(); });
  }
  ligaSlider('p-tensao', 'tensao'); ligaSlider('p-energia', 'energia'); ligaSlider('p-brilho', 'brilho');

  /* =================== TOPO / TRANSPORTE =================== */
  const NOMES_VISTA = { biblioteca: 'Biblioteca', palco: 'Palco', partitura: 'Partitura', estudio: 'Estúdio' };
  function renderTopo() {
    const at = S.atual, tocando = !!motor.musica || tocador.tocando || carregandoMusica;
    let tipo = NOMES_VISTA[S.vista], nome = '';
    if (S.vista === 'partitura' && PARTITURA.aberta) nome = PARTITURA.aberta.titulo;
    else if (S.vista === 'estudio' && ESTUDIO.aberto) nome = ESTUDIO.aberto.nome;
    else if (at) { tipo = at.tipo === 'musica' ? (tocando ? 'Tocando' : 'Composição') : 'Arquivo MIDI'; nome = at.tipo === 'musica' ? at.m.nome : at.peca.nome; }
    else nome = 'Nada tocando';
    $('#ctx-tipo').textContent = tipo; $('#ctx-nome').textContent = nome;
    const emEditor = S.vista === 'partitura' || S.vista === 'estudio';
    document.querySelector('.app').classList.toggle('editando', emEditor); // os editores têm o próprio transporte
    const ligado = emEditor ? (S.vista === 'partitura' ? PARTITURA.tocando : ESTUDIO.tocando) : tocando;
    const b = $('#t-tocar'); b.disabled = !emEditor && !at; b.classList.toggle('on', ligado);
    b.innerHTML = ic(ligado ? 'parar' : 'play'); b.title = ligado ? 'Parar (espaço)' : 'Tocar (espaço)';
    if (!tocando && !emEditor) { $('#t-pos').textContent = at && at.tipo === 'midi' ? fmt(tocador.pausa || 0) : '--'; if (!motor.musica) $('#t-acorde').textContent = ''; }
  }
  function transporte() {
    acorda();
    if (S.vista === 'partitura') { PARTITURA.tecla({ key: ' ' }); setTimeout(renderTopo, 50); return; }
    if (S.vista === 'estudio') { ESTUDIO.tecla({ key: ' ' }); setTimeout(renderTopo, 50); return; }
    const at = S.atual; if (!at) return;
    if (at.tipo === 'musica') { if (cancelaCarregamento()) return; if (motor.musica) { motor.parar(0.4); renderTudo(); } else tocarMusica(at.m, at.semente); return; }
    alternaMidi();
  }

  /* =================== VISUAL =================== */
  const cv = $('#tela'), cx = cv.getContext('2d'), parts = [];
  const LUZES = new Map();
  motor.on(ev => {
    if (ev.tipo === 'nota') {
      const quando = (ev.t - A.currentTime) * 1000;
      setTimeout(() => {
        const k = ev.ci >= 0 ? 'c:' + ev.ci : ev.ci === -3 ? 'i:' + (ev.orig || (ev.bateria ? 'bateria' : ev.inst)) : null;
        if (k) LUZES.set(k, performance.now() + Math.max(120, Math.min(600, ev.dur * 1000)));
        if (S.vista === 'palco' && parts.length < 300) parts.push({ x: (ev.n - 24) / 84, vida: 1, dur: Math.max(0.3, Math.min(3, ev.dur)), cor: corDe(ev.bateria ? 'bateria' : ev.inst), larg: Math.max(2, ev.dur * 40), y: 0.5 + (Math.random() - 0.5) * 0.1, bat: ev.bateria, alt: 2 + ev.vel / 40 });
      }, Math.max(0, quando));
    } else if (ev.tipo === 'compasso') {
      const m = motor.musica; if (!m) return;
      setTimeout(() => { $('#t-pos').textContent = 'compasso ' + (ev.k + 1); $('#t-acorde').textContent = nomeAcorde(m, ev.acorde); }, Math.max(0, (ev.t - A.currentTime) * 1000));
    } else if (ev.tipo === 'parou' || ev.tipo === 'final') {
      setTimeout(() => { renderPalco(); renderTopo(); }, ev.tipo === 'final' ? 300 : 0);
    } else if (ev.tipo === 'midi') renderTopo();
    else if (ev.tipo === 'musica') { renderPalco(); renderTopo(); }
  });
  function nomeAcorde(m, g) {
    const raiz = OV.grau(m, g, 0), terca = OV.grau(m, g + 2, 0) - raiz, quinta = OV.grau(m, g + 4, 0) - raiz;
    const tipo = terca === 3 && quinta === 6 ? '°' : terca === 3 ? 'm' : quinta === 8 ? '+' : '';
    return OV.NOTAS[((raiz % 12) + 12) % 12] + tipo;
  }
  const ondas = new Uint8Array(analisador.fftSize), med = $('#medidor'), mx = med.getContext('2d');
  let pico = 0;
  function desenha() {
    analisador.getByteTimeDomainData(ondas);
    let p = 0; for (let i = 0; i < ondas.length; i += 8) p = Math.max(p, Math.abs(ondas[i] - 128) / 128);
    pico = Math.max(p, pico * 0.92);
    mx.clearRect(0, 0, 6, 22); const h = Math.min(1, pico * 1.3) * 22; mx.fillStyle = pico > 0.9 ? '#e5484d' : '#46b37f'; mx.fillRect(0, 22 - h, 6, h);
    if (S.vista === 'palco' && !$('#palco').hidden) {
      const dpr = devicePixelRatio || 1, w = cv.clientWidth, hh = cv.clientHeight;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(hh * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr); }
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx.fillStyle = 'rgba(10,11,13,0.25)'; cx.fillRect(0, 0, w, hh);
      // linha de base e onda
      cx.beginPath(); cx.strokeStyle = 'rgba(226,165,79,0.5)'; cx.lineWidth = 1.2;
      for (let i = 0; i < ondas.length; i += 4) { const x = i / ondas.length * w, y = hh * 0.5 + (ondas[i] - 128) / 128 * hh * 0.4; i ? cx.lineTo(x, y) : cx.moveTo(x, y); }
      cx.stroke();
      // notas como traços horizontais que se espalham (altura = registro)
      const dt = 1 / 60;
      for (let i = parts.length - 1; i >= 0; i--) {
        const q = parts[i]; q.vida -= dt / (q.dur + 0.5);
        if (q.vida <= 0) { parts.splice(i, 1); continue; }
        cx.globalAlpha = Math.max(0, q.vida) * 0.9; cx.fillStyle = q.cor;
        const x = q.bat ? 0.03 * w : q.x * w, y = (1 - (q.bat ? 0.1 : q.x)) * hh * 0.8 + hh * 0.1;
        cx.fillRect(x - q.larg * (1.4 - q.vida) / 2, y, q.larg * (1.4 - q.vida), q.alt);
      }
      cx.globalAlpha = 1;
    }
    const agora = performance.now();
    $$('[data-luz]').forEach(el => el.classList.toggle('acesa', (LUZES.get(el.dataset.luz) || 0) > agora));
    if (tocador.peca && S.atual && S.atual.tipo === 'midi') atualizaBarra();
    requestAnimationFrame(desenha);
  }
  requestAnimationFrame(desenha);

  /* =================== MIDI =================== */
  async function abrirMidis(files) {
    for (const f of files) {
      try {
        const peca = MIDI.ler(await f.arrayBuffer());
        peca.nome = peca.nome || f.name.replace(/\.midi?$/i, '');
        if (!peca.notas.length) { toast('"' + f.name + '" não tem notas que eu saiba tocar.', true); continue; }
        S.pecas.unshift(peca); guardaPecas(f, peca);
        S.aba = 'midi'; abrirPeca(peca);
      } catch (e) { toast('Não consegui abrir "' + f.name + '": ' + e.message, true); }
    }
  }
  const ehXml = f => /\.(musicxml|mxl|xml)$/i.test(f.name), ehMidi = f => /\.midi?$/i.test(f.name);
  const ehImg = f => /\.(pdf|png|jpe?g|tiff?)$/i.test(f.name);
  async function abreXml(dados, nome) {
    try {
      const p = await PARTITURA.deMusicXML(await dados(), nome);
      S.partituras.unshift(JSON.parse(JSON.stringify(p))); if (!LS.set('ov.partituras', S.partituras)) toast('Abri, mas não coube pra guardar na biblioteca.', true);
      abrirPartitura(p);
      const n = p.pautas.reduce((s, pt) => s + pt.notas.length, 0);
      toast(`"${p.titulo}": ${p.pautas.length} ${p.pautas.length > 1 ? 'pautas' : 'pauta'}, ${p.compassos} compassos, ${n} notas.`);
    } catch (e) { toast('Não consegui abrir "' + nome + '": ' + e.message, true); }
  }
  // PDF ou foto de partitura: o Audiveris (instalado no PC) lê e devolve MusicXML
  async function lerImagem(f) {
    const st = await fetch('/api/omr').then(r => r.json()).catch(() => null);
    if (!st) return toast('Ler partitura de PDF só funciona no app do PC.', true);
    if (!st.instalado) {
      if (confirm('Pra ler partitura em PDF eu uso o Audiveris, um programa gratuito. Ele ainda não está no seu PC.\n\nAbrir a página de download? (Instale com as opções padrão e tente de novo.)')) window.open('https://github.com/Audiveris/audiveris/releases/latest');
      return;
    }
    toast('Lendo "' + f.name + '"... uma página leva uns 30 segundos, um livro pode levar minutos.');
    try {
      const r = await fetch('/api/omr', { method: 'POST', headers: { 'x-nome': encodeURIComponent(f.name) }, body: f });
      if (!r.ok) { const e = await r.json().catch(() => ({})); return toast('Não consegui ler "' + f.name + '": ' + (e.erro || 'erro ' + r.status), true); }
      const partes = +r.headers.get('x-partes') || 1, buf = await r.arrayBuffer();
      await abreXml(() => buf, f.name.replace(/\.[^.]+$/, ''));
      toast((partes > 1 ? `Abri o 1º de ${partes} movimentos. ` : '') + 'A leitura automática erra às vezes: confira e corrija na partitura.');
    } catch (e) { toast('Não consegui ler "' + f.name + '": ' + e.message, true); }
  }
  const ehMscz = f => /\.msc[zx]$/i.test(f.name);
  async function lerMuseScore(f) {
    const st = await fetch('/api/musescore').then(r => r.json()).catch(() => null);
    if (!st) return toast('Abrir arquivo do MuseScore só funciona no app do PC.', true);
    if (!st.instalado) {
      if (confirm('Pra abrir arquivo do MuseScore (.mscz/.mscx) eu uso o próprio MuseScore, que é gratuito, e ele não está no seu PC.\n\nAbrir a página de download? (Ou, no MuseScore, use Arquivo > Exportar > MusicXML e abra aqui.)')) window.open('https://musescore.org/download');
      return;
    }
    toast('Convertendo "' + f.name + '" com o MuseScore...');
    try {
      const r = await fetch('/api/musescore', { method: 'POST', headers: { 'x-nome': encodeURIComponent(f.name) }, body: f });
      if (!r.ok) { const e = await r.json().catch(() => ({})); return toast('Não consegui abrir "' + f.name + '": ' + (e.erro || 'erro ' + r.status), true); }
      const buf = await r.arrayBuffer();
      await abreXml(() => buf, f.name.replace(/\.[^.]+$/, ''));
    } catch (e) { toast('Não consegui abrir "' + f.name + '": ' + e.message, true); }
  }
  async function abrirArquivos(files) {
    const xmls = files.filter(ehXml), mids = files.filter(ehMidi), imgs = files.filter(ehImg), mss = files.filter(ehMscz);
    for (const f of xmls) await abreXml(() => f.arrayBuffer(), f.name);
    for (const f of imgs) await lerImagem(f);
    for (const f of mss) await lerMuseScore(f);
    if (mids.length) await abrirMidis(mids);
    if (!xmls.length && !mids.length && !imgs.length && !mss.length && files.length) toast('Eu abro MIDI, MusicXML, MuseScore (.mscz) e partitura em PDF ou imagem.', true);
  }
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
  function guardaAjustes(pc) { const lista = LS.get('ov.pecas', []), x = lista.find(y => y.nome === pc.nome); if (x) { x.troca = pc.troca || {}; x.mudos = [...(pc.mudos || [])]; LS.set('ov.pecas', lista); } }
  async function abrirPeca(peca) {
    if (motor.musica) motor.parar(0.8);
    cancelaCarregamento(); const meu = ++pedido;
    S.atual = { tipo: 'midi', peca }; trocaVista('palco'); renderTudo();
    $('#mp-dur').textContent = fmt(peca.dur); $('#mp-barra').value = 0; $('#mp-pos').textContent = '0:00'; pinta($('#mp-barra'));
    $('#carregando').hidden = false; await tocador.carregar(peca); $('#carregando').hidden = true;
    if (meu !== pedido || S.atual.peca !== peca) return;
    acorda(); PARTITURA.parar(); ESTUDIO.parar(); tocador.tocar(0); renderTopo();
  }
  function alternaMidi() {
    if (!tocador.peca || !$('#carregando').hidden) return;
    if (tocador.tocando) { tocador.pausa = tocador.posicao; tocador.parar(); }
    else { acorda(); PARTITURA.parar(); ESTUDIO.parar(); tocador.tocar(tocador.pausa && tocador.pausa < tocador.peca.dur - 0.5 ? tocador.pausa : 0); tocador.pausa = 0; }
    renderTopo();
  }
  let arrastando = false;
  function atualizaBarra() {
    if (arrastando) return;
    const pos = tocador.tocando ? tocador.posicao : (tocador.pausa || 0), d = tocador.peca.dur || 1;
    $('#mp-barra').value = Math.round(pos / d * 1000); pinta($('#mp-barra')); $('#mp-pos').textContent = fmt(pos);
    if (tocador.tocando) $('#t-pos').textContent = fmt(pos) + ' / ' + fmt(d);
  }
  $('#mp-barra').addEventListener('input', () => { arrastando = true; $('#mp-pos').textContent = fmt($('#mp-barra').value / 1000 * tocador.peca.dur); });
  $('#mp-barra').addEventListener('change', () => { arrastando = false; const de = $('#mp-barra').value / 1000 * tocador.peca.dur; if (tocador.tocando) tocador.tocar(de); else tocador.pausa = de; });
  $('#mp-vel').addEventListener('change', () => { const pos = tocador.posicao; tocador.vel = +$('#mp-vel').value; if (tocador.tocando) tocador.tocar(pos); });

  /* =================== GRAVAR =================== */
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
      const sp = $('span', botao), txt = sp.textContent; botao.disabled = true;
      try { GRAVAR.baixar(await ultima.mp3(p => { sp.textContent = 'Gerando ' + Math.round(p * 100) + '%'; }), nome + '.mp3'); }
      catch (e) { toast(e.message, true); }
      sp.textContent = txt; botao.disabled = false;
    }
  }

  /* =================== LOOP PRA JOGO =================== */
  function abrirExportar() {
    const m = S.atual && S.atual.tipo === 'musica' ? S.atual.m : null;
    if (!m) return toast('Escolha ou componha uma música primeiro.', true);
    $('#e-musica').textContent = m.nome;
    for (const k of ['tensao', 'energia', 'brilho']) { const r = $('#e-' + k); r.value = S.p[k]; r.nextElementSibling.textContent = S.p[k]; }
    $('#e-barra').hidden = true; $('#e-ir').disabled = false;
    duracaoExport(); $('#m-exportar').hidden = false; pintaTodos();
  }
  function compassosExport() { const m = S.atual.m, ciclo = m.prog.length * m.porAcorde; return ciclo * Math.max(1, Math.round(8 / ciclo)) * +$('#e-voltas').value; }
  function duracaoExport() { const m = S.atual.m, bpm = m.bpm * (0.8 + 0.45 * $('#e-energia').value / 100), c = compassosExport(); $('#e-dur').textContent = fmt(c * m.comp * 60 / bpm) + ` (${c} comp.)`; }
  async function exportar() {
    const m = S.atual.m, fmtSel = $('input[name=e-fmt]:checked').value, barra = $('#e-barra');
    $('#e-ir').disabled = true; barra.hidden = false; barra.firstElementChild.style.width = '5%';
    try {
      await motor.carregar(m);
      const r = await OV.renderizarLoop(m, { compassos: compassosExport(), semente: S.atual.semente, tensao: $('#e-tensao').value / 100, energia: $('#e-energia').value / 100, brilho: $('#e-brilho').value / 100, mudas: [...motor.p.mudas], progresso: p => { barra.firstElementChild.style.width = Math.round(5 + p * 80) + '%'; } });
      const canais = [r.buf.getChannelData(0), r.buf.getChannelData(1)], nome = GRAVAR.nomeArquivo(m.nome) + ' (loop)';
      const blob = fmtSel === 'wav' ? GRAVAR.wav(canais, r.buf.sampleRate) : await GRAVAR.mp3(canais, r.buf.sampleRate, p => { barra.firstElementChild.style.width = Math.round(85 + p * 15) + '%'; });
      barra.firstElementChild.style.width = '100%';
      GRAVAR.baixar(blob, nome + '.' + fmtSel);
      toast('Pronto: ' + fmt(r.dur) + ' que repetem sem corte.');
      $('#m-exportar').hidden = true;
    } catch (e) { toast('Não deu certo: ' + e.message, true); }
    $('#e-ir').disabled = false;
  }
  for (const k of ['tensao', 'energia', 'brilho']) $('#e-' + k).addEventListener('input', e => { e.target.nextElementSibling.textContent = e.target.value; duracaoExport(); });
  $('#e-voltas').addEventListener('input', duracaoExport);

  /* =================== SAÍDA DE ÁUDIO =================== */
  async function listarSaidas() {
    if (!navigator.mediaDevices || !A.setSinkId) { $('#b-audio').hidden = true; return; }
    let ds = await navigator.mediaDevices.enumerateDevices();
    if (ds.some(d => d.kind === 'audiooutput' && !d.label)) { try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach(t => t.stop()); ds = await navigator.mediaDevices.enumerateDevices(); } catch {} }
    const outs = ds.filter(d => d.kind === 'audiooutput' && d.deviceId !== 'default' && d.deviceId !== 'communications'), atual = LS.get('ov.saida', '');
    $('#saida').innerHTML = '<option value="">Padrão do sistema</option>' + outs.map(d => `<option value="${esc(d.deviceId)}" ${d.deviceId === atual ? 'selected' : ''}>${esc(d.label || 'Saída de áudio')}</option>`).join('');
    if (atual && outs.some(d => d.deviceId === atual)) A.setSinkId(atual).catch(() => {});
  }
  $('#saida').addEventListener('change', async e => {
    try { await A.setSinkId(e.target.value || ''); LS.set('ov.saida', e.target.value); toast(e.target.value ? 'Som indo pra ' + e.target.selectedOptions[0].textContent : 'Som na saída padrão.'); }
    catch (er) { toast('Não consegui trocar a saída: ' + er.message, true); }
  });
  if (navigator.mediaDevices) navigator.mediaDevices.addEventListener('devicechange', listarSaidas);

  /* =================== SALA =================== */
  function renderSala() {
    const temPropria = !!LS.get('ov.salaPropria', null);
    $('#sala').innerHTML = Object.entries(OV.SALAS).map(([k, v]) => `<option value="${k}">${esc(v.nome)}</option>`).join('') + (temPropria ? `<option value="propria">Gravada: ${esc(LS.get('ov.salaPropria').nome)}</option>` : '');
    $('#sala').value = OV.sala;
  }
  function carregaSala() {
    const pr = LS.get('ov.salaPropria', null);
    let ir = null;
    if (pr) { try { const bin = atob(pr.b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); ir = { canais: [new Float32Array(u.buffer)], taxa: pr.taxa, nome: pr.nome }; } catch {} }
    OV.defineSala(LS.get('ov.sala', 'concerto'), ir);
    renderSala();
  }
  $('#sala').addEventListener('change', e => { OV.defineSala(e.target.value); LS.set('ov.sala', e.target.value); toast('Sala: ' + e.target.selectedOptions[0].textContent + '. Vale já pro que está tocando.'); });
  $('#arq-sala').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const buf = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await f.arrayBuffer());
      // mono pra guardar (até 4 s, 24 kHz basta pra sala)
      const taxa = Math.min(buf.sampleRate, 24000), passo = buf.sampleRate / taxa, len = Math.min(Math.floor(buf.length / passo), taxa * 4), mono = new Float32Array(len);
      for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) mono[i] += d[Math.floor(i * passo)] / buf.numberOfChannels; }
      // começa no pico (o som direto), como o Sonar exporta
      let pico = 0, ip = 0; for (let i = 0; i < Math.min(len, taxa); i++) if (Math.abs(mono[i]) > pico) { pico = Math.abs(mono[i]); ip = i; }
      const ir = mono.slice(ip), nome = f.name.replace(/\.[a-z0-9]+$/i, '').replace(/^Sonar /, '').slice(0, 40);
      const u = new Uint8Array(ir.buffer); let st = ''; for (let i = 0; i < u.length; i += 32768) st += String.fromCharCode(...u.subarray(i, i + 32768));
      if (!LS.set('ov.salaPropria', { nome, taxa, b64: btoa(st) })) toast('A sala ficou valendo, mas não coube pra guardar até a próxima vez.', true);
      OV.defineSala('propria', { canais: [ir], taxa, nome }); LS.set('ov.sala', 'propria');
      renderSala(); toast('A orquestra agora toca em "' + nome + '".');
    } catch (er) { toast('Não consegui ler esse arquivo de sala: ' + er.message, true); }
  });

  /* =================== BANCOS SFZ =================== */
  function renderBancos() {
    $('#bancos-lista').innerHTML = BANCOS.lista.map(b => `<div class="banco"><b title="${esc(b.origem)}">${esc(b.nome)}</b>
      <select data-bancofam="${esc(b.id)}" title="Família (decide onde ele aparece)">${Object.entries(OV.FAMILIAS).map(([f, nf]) => `<option value="${f}" ${f === b.familia ? 'selected' : ''}>${nf}</option>`).join('')}</select>
      <button class="ico" data-bancotira="${esc(b.id)}" title="Tirar esse banco"><svg class="ic"><use href="#i-lixo"/></svg></button></div>`).join('');
  }
  $('#arq-banco').addEventListener('change', async e => {
    const fs = [...e.target.files]; if (!fs.length) return;
    try {
      const novos = await BANCOS.importa(fs, t => toast(t));
      renderBancos(); renderTudo();
      toast(novos.length === 1 ? `"${novos[0].nome}" entrou na orquestra (${OV.FAMILIAS[novos[0].familia]}).` : `${novos.length} instrumentos novos: ${novos.map(b => b.nome).slice(0, 4).join(', ')}${novos.length > 4 ? '...' : ''}`);
    } catch (er) { toast(er.message, true); }
  });
  document.addEventListener('change', async e => {
    const id = e.target.dataset && e.target.dataset.bancofam; if (!id) return;
    await BANCOS.muda(id, { familia: e.target.value }); renderTudo();
  });

  /* =================== TECLADO AO VIVO =================== */
  const salvaAv = () => LS.set('ov.av', S.av);
  $('#av-inst').innerHTML = Object.entries(OV.FAMILIAS).map(([f, nf]) => `<optgroup label="${nf}">${Object.entries(OV.INST).filter(([, v]) => v[3] === f).map(([k, v]) => `<option value="${k}">${esc(v[2])}</option>`).join('')}</optgroup>`).join('');
  $('#av-inst').value = S.av.inst; $('#av-vol').value = S.av.vol; $('#av-pc').checked = S.av.pc; $('#av-escala').checked = S.av.escala;
  function mostraTeclado(v) { S.teclado = v; LS.set('ov.teclado', v); $('#teclado').hidden = !v; $('#b-teclado').classList.toggle('on', v); if (v) { renderPiano(); pintaTodos(); } }
  const SEG = new Map(), PEDAL = { on: false, presas: new Set() };
  const musicaAtual = () => motor.musica || (S.atual && S.atual.tipo === 'musica' ? S.atual.m : null);
  function on(orig, n, vel) {
    const k = orig + ':' + n; if (SEG.has(k)) offAgora(k);
    const soa = S.av.escala ? OV.naEscala(musicaAtual(), n) : n;
    SEG.set(k, soa); PEDAL.presas.delete(k); acorda();
    if (TEMA.on) TEMA.notas.push({ k, n: soa, t: A.currentTime, dur: null });
    const instVivo = S.vista === 'estudio' && ESTUDIO.instCanal ? ESTUDIO.instCanal : S.vista === 'partitura' && PARTITURA.instAtual ? PARTITURA.instAtual : S.av.inst;
    motor.notaOn(k, instVivo, soa, vel, S.av.vol / 100); pintaTecla(n, true);
    if (S.vista === 'partitura') PARTITURA.entrada(soa);
    if (S.vista === 'estudio') ESTUDIO.entrada(soa, vel, false);
  }
  function offAgora(k) { if (!SEG.has(k)) return; if (S.vista === 'estudio') ESTUDIO.entrada(SEG.get(k), 0, true); SEG.delete(k); motor.notaOff(k); if (TEMA.on) { const x = [...TEMA.notas].reverse().find(y => y.k === k && y.dur == null); if (x) x.dur = A.currentTime - x.t; } }
  function off(orig, n) { const k = orig + ':' + n; pintaTecla(n, false); if (PEDAL.on) { PEDAL.presas.add(k); return; } offAgora(k); }
  function pedal(v) { PEDAL.on = v; if (!v) { for (const k of PEDAL.presas) offAgora(k); PEDAL.presas.clear(); } }
  function soltaTudo() { PEDAL.on = false; PEDAL.presas.clear(); for (const k of [...SEG.keys()]) offAgora(k); $$('#piano .on').forEach(e => e.classList.remove('on')); }
  const TECLAS = { KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16 };
  const PRETAS = new Set([1, 3, 6, 8, 10]), NOMES = ['Dó', 'Dó♯', 'Ré', 'Ré♯', 'Mi', 'Fá', 'Fá♯', 'Sol', 'Sol♯', 'Lá', 'Lá♯', 'Si'];
  const base = () => 12 * (S.av.oit + 1);
  function pintaTecla(n, v) { const e = $(`#piano [data-pn="${n}"]`); if (e) e.classList.toggle('on', v); }
  function renderPiano() {
    const b0 = base() - 12, letras = Object.fromEntries(Object.entries(TECLAS).map(([c, i]) => [i + 12, c === 'Semicolon' ? 'Ç' : c.slice(3)]));
    let h = '';
    for (let i = 0; i < 36; i++) { const n = b0 + i, preta = PRETAS.has(i % 12); h += `<button class="pk ${preta ? 'preta' : 'branca'}" data-pn="${n}" aria-label="${NOMES[i % 12]} ${Math.floor(n / 12) - 1}">${S.av.pc && letras[i] ? `<kbd>${letras[i]}</kbd>` : ''}${i % 12 === 0 ? `<i>Dó${Math.floor(n / 12) - 1}</i>` : ''}</button>`; }
    $('#piano').innerHTML = h;
    $('#av-dica').innerHTML = S.av.pc ? `<b>A–K</b> brancas · <b>W E T Y U</b> pretas · <b>Z X</b> oitava (${S.av.oit}) · <b>C</b> / <b>Shift+C</b> força (${S.av.forca}) · <b>Espaço</b> pedal` : 'Toque nas teclas ou use um teclado MIDI.';
    OV.carregaInst(A, S.av.inst);
  }
  const emCampo = el => el && el.closest && el.closest('input:not([type=range]):not([type=checkbox]):not([type=radio]),textarea,select,[contenteditable]');
  const modalAberto = () => $('.modal:not([hidden])');
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && modalAberto()) { $$('.modal').forEach(m => m.hidden = true); return; }
    if (e.code === 'F9') { e.preventDefault(); alternaGravar(); return; }
    if (emCampo(e.target) || modalAberto()) return;
    if (S.vista === 'partitura' && PARTITURA.tecla(e)) { e.preventDefault(); renderTopo(); return; }
    if (S.vista === 'estudio' && ESTUDIO.tecla(e)) { e.preventDefault(); renderTopo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const padTecla = { KeyV: 'virada', KeyB: 'silencio', KeyN: 'final' }[e.code];
    if (padTecla && !e.repeat && S.vista === 'palco' && motor.musica) { e.preventDefault(); motor.pad(padTecla); flashPad(padTecla); return; }
    if (e.code === 'Space' && !S.av.pc && (S.vista === 'palco' || S.vista === 'biblioteca')) { e.preventDefault(); transporte(); return; }
    if (!S.av.pc || !S.teclado) return;
    if (e.code in TECLAS) { e.preventDefault(); if (!e.repeat) on('k', base() + TECLAS[e.code], S.av.forca); return; }
    if (e.code === 'KeyZ' || e.code === 'KeyX') { e.preventDefault(); soltaTudo(); S.av.oit = Math.max(1, Math.min(7, S.av.oit + (e.code === 'KeyX' ? 1 : -1))); salvaAv(); renderPiano(); }
    else if (e.code === 'KeyC') { e.preventDefault(); S.av.forca = Math.max(20, Math.min(127, S.av.forca + (e.shiftKey ? 20 : -20))); salvaAv(); renderPiano(); }
    else if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) pedal(true); }
  });
  document.addEventListener('keyup', e => {
    if (!S.av.pc || !S.teclado) return;
    if (e.code === 'Space' && PEDAL.on) { pedal(false); return; }
    if (e.code in TECLAS) off('k', base() + TECLAS[e.code]);
  });
  window.addEventListener('blur', soltaTudo);
  let dedo = null;
  $('#piano').addEventListener('pointerdown', e => { const k = e.target.closest('[data-pn]'); if (!k) return; e.preventDefault(); dedo = +k.dataset.pn; on('t', dedo, S.av.forca); try { k.releasePointerCapture(e.pointerId); } catch {} });
  $('#piano').addEventListener('pointerover', e => { if (dedo == null || !(e.buttons & 1)) return; const k = e.target.closest('[data-pn]'); if (!k || +k.dataset.pn === dedo) return; off('t', dedo); dedo = +k.dataset.pn; on('t', dedo, S.av.forca); });
  document.addEventListener('pointerup', () => { if (dedo != null) { off('t', dedo); dedo = null; } });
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
      $('#av-midi').textContent = MIDI_IN.nomes.length ? 'MIDI: ' + MIDI_IN.nomes.join(', ') : 'Nenhum teclado MIDI conectado';
    };
    acc.onstatechange = liga; liga();
  }).catch(() => { $('#av-midi').textContent = 'MIDI bloqueado'; });

  /* =================== NAVEGAÇÃO =================== */
  function trocaVista(v) {
    if (S.vista === v) { renderTopo(); return; }
    S.vista = v;
    $$('.trilho [data-vista]').forEach(b => b.setAttribute('aria-current', String(b.dataset.vista === v)));
    $('#v-biblioteca').hidden = v !== 'biblioteca'; $('#v-palco').hidden = v !== 'palco'; $('#partitura').hidden = v !== 'partitura'; $('#estudio').hidden = v !== 'estudio';
    if (v === 'estudio') { if (!ESTUDIO.aberto) ESTUDIO.abrir(S.projetos[0] ? JSON.parse(JSON.stringify(S.projetos[0])) : ESTUDIO.novo()); else ESTUDIO.desenhaTudo(); }
    if (v === 'partitura') { if (!PARTITURA.aberta) PARTITURA.abrir(S.partituras[0] ? JSON.parse(JSON.stringify(S.partituras[0])) : PARTITURA.nova()); else PARTITURA.desenha(); }
    else PARTITURA.parar();
    if (v !== 'estudio') ESTUDIO.parar && ESTUDIO.tocando && ESTUDIO.parar();
    renderTudo(); pintaTodos();
  }
  function abrirEstudio(p) { ESTUDIO.abrir(p); if (!S.projetos.some(x => x.id === p.id)) { S.projetos.unshift(JSON.parse(JSON.stringify(p))); LS.set('ov.projetos', S.projetos); } S.vista = ''; trocaVista('estudio'); }
  function abrirPartitura(p, existente) { PARTITURA.abrir(existente ? JSON.parse(JSON.stringify(p)) : p); S.vista = ''; trocaVista('partitura'); }

  /* =================== CLIQUES =================== */
  function flashPad(p) { const b = $(`[data-pad="${p}"]`); if (b) { b.classList.add('bateu'); setTimeout(() => b.classList.remove('bateu'), 400); } }
  document.addEventListener('click', async e => {
    const alvo = e.target.closest('button, .fila');
    if (!alvo) { if (e.target.classList.contains('modal')) e.target.hidden = true; return; }
    if (!e.target.closest('.menu-btn')) $$('.topo .menu').forEach(m => m.hidden = true);
    // um botão dentro da fila tem prioridade sobre a fila
    const b = e.target.closest('button') || alvo, d = b.dataset;
    if (d.vista) return trocaVista(d.vista);
    if (d.aba) { S.aba = d.aba; LS.set('ov.aba', S.aba); return renderBiblioteca(); }
    if (d.ir === 'compor') return compor();
    if (d.abre) { const m = acha(d.abre); if (m) tocarMusica(m); return; }
    if (d.guarda) { const m = S.recentes.find(x => x.id === d.guarda); if (m && !S.minhas.some(x => x.id === m.id)) { S.minhas.unshift(JSON.parse(JSON.stringify(m))); LS.set('ov.minhas', S.minhas); toast('Guardada na Biblioteca.'); } return renderTudo(); }
    if (d.renomeia) { const m = S.minhas.find(x => x.id === d.renomeia); const n = m && await pergunta('Nome da música', m.nome); if (n) { m.nome = n.slice(0, 60); LS.set('ov.minhas', S.minhas); if (S.atual && S.atual.m && S.atual.m.id === m.id) S.atual.m.nome = m.nome; renderTudo(); } return; }
    if (d.apaga) { if (!confirm('Apagar esta música da Biblioteca?')) return; S.minhas = S.minhas.filter(m => m.id !== d.apaga); LS.set('ov.minhas', S.minhas); return renderTudo(); }
    if (d.pecaPtr !== undefined) { const pc = S.pecas[+d.pecaPtr]; return abrirPartitura(pecaParaPartitura(pc)); }
    if (d.peca !== undefined) return abrirPeca(S.pecas[+d.peca]);
    if (d.apagaPeca !== undefined) { const p = S.pecas.splice(+d.apagaPeca, 1)[0]; LS.set('ov.pecas', LS.get('ov.pecas', []).filter(x => x.nome !== p.nome)); if (S.atual && S.atual.peca === p) { tocador.parar(); S.atual = null; } return renderTudo(); }
    if (d.mudamidi) { const pc = S.atual.peca; pc.mudos = pc.mudos || new Set(); if (pc.mudos.has(d.mudamidi)) pc.mudos.delete(d.mudamidi); else pc.mudos.add(d.mudamidi); guardaAjustes(pc); return renderCamadas(); }
    if (d.muda) { const ci = +d.muda; motor.mudo(ci, !motor.p.mudas.has(ci)); return renderCamadas(); }
    if (d.pad) { motor.pad(d.pad); return flashPad(d.pad); }
    if (d.proj) { const p = S.projetos.find(x => x.id === d.proj); if (p) abrirEstudio(JSON.parse(JSON.stringify(p))); return; }
    if (d.apagaProj) { if (!confirm('Apagar este projeto?')) return; S.projetos = S.projetos.filter(x => x.id !== d.apagaProj); LS.set('ov.projetos', S.projetos); return renderBiblioteca(); }
    if (d.bancotira) { const b = BANCOS.lista.find(x => x.id === d.bancotira); if (b && confirm('Tirar o banco "' + b.nome + '"? As partes que usam ele ficam em silêncio até você trocar o instrumento.')) { BANCOS.remove(d.bancotira).then(() => { renderBancos(); renderTudo(); }); } return; }
    if (d.ptr) { const p = S.partituras.find(x => x.id === d.ptr); if (p) abrirPartitura(p, true); return; }
    if (d.apagaPtr) { if (!confirm('Apagar esta partitura?')) return; S.partituras = S.partituras.filter(x => x.id !== d.apagaPtr); LS.set('ov.partituras', S.partituras); if (PARTITURA.aberta && PARTITURA.aberta.id === d.apagaPtr) PARTITURA.abrir(PARTITURA.nova()); return renderBiblioteca(); }
    if (d.baixar === 'est') { if (ultima && ultima.notas.length) { $('#m-gravacao').hidden = true; abrirEstudio(ESTUDIO.deNotas(ultima.notas, { bpm: ultima.bpm, nome: ultima.nome })); } else toast('Não teve nenhuma nota nessa gravação.', true); return; }
    if (d.baixar === 'ptr') { if (ultima && ultima.notas.length) { $('#m-gravacao').hidden = true; abrirPartitura(PARTITURA.deNotas(ultima.notas, { bpm: ultima.bpm, titulo: ultima.nome })); } else toast('Não teve nenhuma nota nessa gravação.', true); return; }
    if (d.baixar) return baixarGravacao(d.baixar, b);
    if (d.fechar !== undefined) { b.closest('.modal').hidden = true; return; }
    if (d.cod) { codAtual = d.cod; return renderJogos(); }
    switch (b.id) {
      case 't-tocar': return transporte();
      case 'compor': return compor();
      case 'tema': return alternaTema();
      case 'salvar': {
        const m = S.atual.m; if (S.minhas.some(x => x.id === m.id)) return toast('Já está guardada.');
        S.minhas.unshift(JSON.parse(JSON.stringify(m))); LS.set('ov.minhas', S.minhas); renderTudo(); return toast('Guardada na Biblioteca.');
      }
      case 'renomear': {
        const m = S.atual.m, n = await pergunta('Nome da música', m.nome); if (!n) return;
        m.nome = n.slice(0, 60); const mi = S.minhas.find(x => x.id === m.id); if (mi) { mi.nome = m.nome; LS.set('ov.minhas', S.minhas); }
        return renderTudo();
      }
      case 'gravar': return alternaGravar();
      case 'exportar': return abrirExportar();
      case 'e-ir': return exportar();
      case 'b-teclado': return mostraTeclado(!S.teclado);
      case 'b-audio': { const m = $('#m-audio'); m.hidden = !m.hidden; if (!m.hidden) { listarSaidas(); renderSala(); renderBancos(); } return; }
      case 'banco-arq': $('#arq-banco').value = ''; $('#arq-banco').click(); return;
      case 'sala-arq': $('#arq-sala').value = ''; $('#arq-sala').click(); return;
      case 'novo-proj': return abrirEstudio(ESTUDIO.novo());
      case 'nova-ptr': return abrirPartitura(PARTITURA.nova());
      case 'abrir-midi': $('#arq-midi').value = ''; $('#arq-midi').click(); return;
      case 'no-estudio': {
        const at = S.atual;
        if (at.tipo === 'musica') return abrirEstudio(ESTUDIO.deMusica(at.m, at.semente, { tensao: S.p.tensao / 100, energia: S.p.energia / 100, brilho: S.p.brilho / 100 }));
        const pc = at.peca, mud = pc.mudos || new Set();
        return abrirEstudio(ESTUDIO.deNotas(pc.notas.filter(x => !mud.has(x.inst.startsWith('bateria:') ? 'bateria' : x.inst)).map(x => ({ ...x, inst: x.inst.startsWith('bateria:') ? (x.inst === 'bateria:caixa' ? 'caixa' : 'bumbo') : ((pc.troca && pc.troca[x.inst]) || x.inst) })), { bpm: pc.bpm, nome: pc.nome }));
      }
      case 'na-partitura': {
        const at = S.atual;
        if (at.tipo === 'midi') return abrirPartitura(pecaParaPartitura(at.peca));
        // música composta: grava 8 compassos "no papel" e abre como partitura
        const est = ESTUDIO.deMusica(at.m, at.semente, { tensao: S.p.tensao / 100, energia: S.p.energia / 100, brilho: S.p.brilho / 100 });
        const ns = ESTUDIO.notasDoProjeto(est);
        if (!ns || !ns.length) return toast('Não consegui escrever essa música como partitura.', true);
        return abrirPartitura(PARTITURA.deNotas(ns.filter(x => OV.INST[x.inst] && OV.INST[x.inst][8] >= 0), { bpm: est.bpm, titulo: at.m.nome, comp: est.comp }));
      }
      case 'jogos': renderJogos(); $('#m-jogos').hidden = false; return;
      case 'j-copiar': navigator.clipboard.writeText($('#j-codigo').textContent).then(() => toast('Copiado.')).catch(() => toast('Não consegui copiar.', true)); return;
      case 'j-baixar': fetch('orquestra-viva.js').then(r => r.blob()).then(bl => GRAVAR.baixar(bl, 'orquestra-viva.js')); return;
      case 'j-testar': if (!motor.musica) return toast('Toque uma música primeiro.', true); fetch('/api/controle', { method: 'POST', body: JSON.stringify({ tensao: 90, pad: 'virada' }) }).catch(() => toast('O servidor não respondeu.', true)); return;
    }
  });
  const pecaParaPartitura = pc => { const mud = pc.mudos || new Set(); return PARTITURA.deNotas(pc.notas.filter(x => !x.inst.startsWith('bateria:') && !mud.has(x.inst)).map(x => ({ ...x, inst: (pc.troca && pc.troca[x.inst]) || x.inst })), { bpm: pc.bpm, titulo: pc.nome }); };
  $('#arq-midi').addEventListener('change', e => abrirArquivos([...e.target.files]));
  document.addEventListener('dragover', e => e.preventDefault());
  document.addEventListener('drop', e => { e.preventDefault(); const fs = [...e.dataTransfer.files].filter(f => ehMidi(f) || ehXml(f) || ehImg(f) || ehMscz(f)); if (fs.length) abrirArquivos(fs); });
  $('#busca').addEventListener('input', e => { S.busca = e.target.value; renderBiblioteca(); });
  $('#humor').addEventListener('change', e => { S.humor = e.target.value; LS.set('ov.humor', S.humor); });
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
      renderCamadas(); return;
    }
    if (t.id === 'av-inst') { soltaTudo(); S.av.inst = t.value; salvaAv(); OV.carregaInst(A, t.value); }
    if (t.id === 'av-pc') { S.av.pc = t.checked; salvaAv(); soltaTudo(); renderPiano(); }
    if (t.id === 'av-escala') { S.av.escala = t.checked; salvaAv(); }
  });
  $('#av-vol').addEventListener('input', e => { S.av.vol = +e.target.value; salvaAv(); });
  $('#volume').value = LS.get('ov.vol', 85);
  $('#volume').addEventListener('input', e => { LS.set('ov.vol', +e.target.value); mestre.gain.setTargetAtTime(Math.pow(e.target.value / 100, 1.6), A.currentTime, 0.05); });

  /* =================== EDITORES =================== */
  const baixar = (blob, nome) => GRAVAR.baixar(blob, GRAVAR.nomeArquivo(nome.replace(/\.[a-z]+$/, '')) + nome.match(/\.[a-z]+$/)[0]);
  const paraTudo = () => { if (motor.musica) motor.parar(0.4); if (tocador.tocando) { tocador.pausa = tocador.posicao; tocador.parar(); } };
  PARTITURA.montar($('#partitura'), {
    motor, A, toast, baixar, tecladoPC: () => S.av.pc && S.teclado,
    abrirArquivo: () => { $('#arq-midi').value = ''; $('#arq-midi').click(); },
    virarMusica: (notas, bpm, titulo) => temaParaMusica(notas, bpm, titulo),
    paraEstudio: (notas, bpm, nome, comp, passoMin) => abrirEstudio(ESTUDIO.deNotas(notas, { bpm, nome, comp, passoMin })),
    antesDeTocar: () => { paraTudo(); ESTUDIO.parar(); renderTudo(); },
    aoMudarTocando: () => renderTopo(),
    salvar: p => { const i = S.partituras.findIndex(x => x.id === p.id), c = JSON.parse(JSON.stringify(p)); if (i >= 0) S.partituras[i] = c; else S.partituras.unshift(c); if (!LS.set('ov.partituras', S.partituras)) toast('Sem espaço pra guardar mais partituras.', true); renderTopo(); }
  });
  ESTUDIO.montar($('#estudio'), {
    motor, A, toast, baixar,
    salvar: p => { const i = S.projetos.findIndex(x => x.id === p.id), c = JSON.parse(JSON.stringify(p)); if (i >= 0) S.projetos[i] = c; else S.projetos.unshift(c); if (!LS.set('ov.projetos', S.projetos)) toast('Sem espaço pra guardar mais projetos. Apague algum antigo.', true); renderTopo(); },
    antesDeTocar: () => { paraTudo(); PARTITURA.parar(); renderTudo(); },
    aoMudarTocando: () => renderTopo(),
    paraPartitura: (notas, bpm, nome) => abrirPartitura(PARTITURA.deNotas(notas, { bpm, titulo: nome }))
  });

  /* =================== JOGOS =================== */
  function achaMusica(nome) {
    const q = semAcento(nome), todas = [...Object.values(COMPOSITOR.BIBLIOTECA), ...S.minhas, ...S.recentes];
    return todas.find(m => semAcento(m.id) === q) || todas.find(m => semAcento(m.nome) === q) || todas.find(m => semAcento(m.nome).includes(q));
  }
  let ultimoJogo = 0;
  function aplicaControle(c) {
    ultimoJogo = Date.now();
    const b = $('#jogos'); b.classList.add('vivo', 'bateu'); setTimeout(() => b.classList.remove('bateu'), 250);
    for (const k of ['tensao', 'energia', 'brilho']) if (c[k] !== undefined) { S.p[k] = Math.round(c[k]); const r = $('#p-' + k); r.value = S.p[k]; pinta(r); r.parentElement.querySelector('output').textContent = S.p[k]; motor.set(k, S.p[k] / 100); }
    if (c.tensao !== undefined) renderCamadas();
    if (c.volume !== undefined) { $('#volume').value = c.volume; pinta($('#volume')); mestre.gain.setTargetAtTime(Math.pow(c.volume / 100, 1.6), A.currentTime, 0.1); }
    if (c.musica === null) { motor.parar(1.5); renderTudo(); }
    else if (c.musica !== undefined) {
      const q = semAcento(c.musica);
      if (q === 'compor' || q.startsWith('compor:')) { const h = q.split(':')[1]; const m = COMPOSITOR.compor(c.semente || 0, COMPOSITOR.HUMORES[h] ? h : null); S.recentes.unshift(m); S.recentes = S.recentes.slice(0, 8); tocarMusica(m, m.semente); }
      else { const m = achaMusica(c.musica); if (!m) toast('O jogo pediu "' + c.musica + '", mas não achei essa música.', true); else if (!(motor.musica && motor.musica.id === m.id)) tocarMusica(m, c.semente); }
    }
    if (c.pad) { motor.pad(c.pad); flashPad(c.pad); }
    $('#j-status').textContent = 'Último pedido do jogo: ' + JSON.stringify(c);
    mandaEstado();
  }
  let estadoT = 0;
  function mandaEstado() {
    clearTimeout(estadoT);
    estadoT = setTimeout(() => { const m = motor.musica; fetch('/api/estado', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tocando: !!m, musica: m ? m.nome : null, id: m ? m.id : null, tensao: S.p.tensao, energia: S.p.energia, brilho: S.p.brilho }) }).catch(() => {}); }, 200);
  }
  motor.on(ev => { if (ev.tipo === 'musica' || ev.tipo === 'parou') mandaEstado(); });
  if (window.EventSource && /^https?:/.test(location.protocol)) { const es = new EventSource('/api/eventos'); es.onmessage = e => { try { aplicaControle(JSON.parse(e.data)); } catch {} }; }
  const CODIGOS = {
    js: u => `// Coloque o orquestra-viva.js no jogo (botão abaixo) ou carregue direto da orquestra:
// <script src="${u}/orquestra-viva.js"></script>

OrquestraViva.musica('Exploração', { tensao: 20 });   // começou a fase

// no loop do jogo: a vida do jogador vira tensão
OrquestraViva.tensao(100 - jogador.vida);

// o chefe apareceu
OrquestraViva.virada();
OrquestraViva.musica('Combate', { tensao: 70, energia: 80 });

// venceu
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
// StartCoroutine(Orquestra("{\\"musica\\":\\"Combate\\",\\"tensao\\":70}"));`,
    curl: u => `# De um script, do Stream Deck ou de qualquer lugar:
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
    if (!ultimoJogo) $('#j-status').textContent = 'Nenhum jogo mandou nada ainda. Quando mandar, o ponto verde acende no botão Jogos.';
  }

  /* =================== COMEÇO =================== */
  carregaPecasGuardadas(); carregaSala();
  S.vista = '';
  trocaVista('biblioteca');
  mostraTeclado(S.teclado);
  renderTudo(); pintaTodos(); listarSaidas();
  BANCOS.inicia().then(l => { if (l.length) renderTudo(); });
  // pros testes
  window.__ov = { S, motor, trocaVista, abrirPartitura, PARTITURA, ESTUDIO };
})();
