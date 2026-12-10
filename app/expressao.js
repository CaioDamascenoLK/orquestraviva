'use strict';

const EXPRESSAO = (() => {
  const marcas = {
    p: ['Piano', 'p', 'dinamica'], mf: ['Mezzo-forte', 'mf', 'dinamica'],
    f: ['Forte', 'f', 'dinamica'], sfz: ['Sforzando', 'sfz', 'ataque'],
    staccato: ['Staccato', '\uE4A2', 'articulacao'], tenuto: ['Tenuto', '\uE4A4', 'articulacao'],
    acento: ['Acento', '\uE4A0', 'ataque'], fermata: ['Fermata', '\uE4C0', 'pausa'],
    trilo: ['Trilo', '\uE566', 'ornamento'], mordente: ['Mordente', '\uE56D', 'ornamento'],
    apogiatura: ['Apogiatura', '\uE1D7', 'ornamento']
  };
  const trechos = {
    crescendo: ['Crescendo', '<', 'volume'], diminuendo: ['Diminuendo', '>', 'volume'],
    frase: ['Ligadura de frase', '⌒', 'frase'],
    ritardando: ['Ritardando', 'rit.', 'andamento'], accelerando: ['Accelerando', 'accel.', 'andamento']
  };
  const velocidades = { p: 53, mf: 82, f: 108 };
  const limita = (v, a, b) => Math.max(a, Math.min(b, v));
  const fracao = (r, t) => limita((t - r.t) / (r.fim - r.t), 0, 1);
  const porCategoria = (pt, categoria) => pt.notas.flatMap(n => Object.entries(n.trechos || {})
    .filter(([tipo, d]) => trechos[tipo]?.[2] === categoria && Number.isFinite(d) && d > 0)
    .map(([tipo, d]) => ({ tipo, t: n.t, fim: n.t + d })));

  function relogio(p) {
    const base = 60 / p.bpm / 4, ritmos = p.pautas.flatMap(pt => porCategoria(pt, 'andamento'));
    const fermatas = p.pautas.flatMap(pt => pt.notas.filter(n => n.marcas?.pausa === 'fermata')
      .map(n => ({ t: n.t, fim: n.t + n.d })));
    const pontos = [...new Set([0, ...[...ritmos, ...fermatas].flatMap(r => [r.t, r.fim])])].sort((a, b) => a - b);
    let segundos = 0;
    const partes = pontos.map((t, i) => {
      const fim = pontos[i + 1] ?? Infinity;
      const ritmo = ritmos.filter(r => r.t <= t && r.fim > t).sort((a, b) => b.t - a.t)[0];
      const sustem = fermatas.some(r => r.t <= t && r.fim > t) ? 1.6 : 1;
      const fator = ritmo?.tipo === 'ritardando' ? 0.65 : ritmo ? -0.35 : 0;
      const velocidade = base * sustem * (1 + (ritmo ? fator * fracao(ritmo, t) : 0));
      const aceleracao = ritmo ? base * sustem * fator / (ritmo.fim - ritmo.t) : 0;
      const parte = { t, segundos, velocidade, aceleracao };
      if (Number.isFinite(fim)) segundos += velocidade * (fim - t) + aceleracao * (fim - t) ** 2 / 2;
      return parte;
    });
    const ultima = (valor, campo) => {
      let a = 0, b = partes.length;
      while (a + 1 < b) { const m = (a + b) >> 1; if (partes[m][campo] <= valor) a = m; else b = m; }
      return partes[a];
    };
    return {
      segundos(t) {
        const s = ultima(t, 't'), d = t - s.t;
        return s.segundos + s.velocidade * d + s.aceleracao * d * d / 2;
      },
      posicao(seg) {
        const s = ultima(seg, 'segundos'), d = seg - s.segundos;
        return s.t + 2 * d / (s.velocidade + Math.sqrt(s.velocidade ** 2 + 2 * s.aceleracao * d));
      }
    };
  }

  function volumeDaPauta(pt) {
    const niveis = pt.notas.filter(n => Object.hasOwn(velocidades, n.marcas?.dinamica))
      .map(n => ({ t: n.t, v: velocidades[n.marcas.dinamica], fixa: true }));
    for (const r of porCategoria(pt, 'volume').sort((a, b) => a.t - b.t)) {
      const anterior = niveis.filter(n => n.t <= r.t).sort((a, b) => b.t - a.t || Number(b.fixa) - Number(a.fixa))[0];
      const inicio = anterior?.v ?? 90;
      r.inicio = inicio;
      r.alvo = limita(inicio + (r.tipo === 'crescendo' ? 28 : -28), 20, 125);
      niveis.push({ t: r.fim, v: r.alvo, trecho: r });
    }
    niveis.sort((a, b) => a.t - b.t || Number(!!a.fixa) - Number(!!b.fixa));
    const rampas = niveis.flatMap(n => n.trecho ? [n.trecho] : []);
    return {
      nivel(t) {
        const fixo = niveis.findLast(n => n.t <= t);
        const rampa = rampas.findLast(r => r.t <= t && r.fim > t && (!fixo || fixo.t <= r.t));
        return rampa ? rampa.inicio + (rampa.alvo - rampa.inicio) * fracao(rampa, t) : fixo?.v ?? 90;
      },
      rampas
    };
  }

  function eventos(p, { respeitaMudo = false, inicio = 0, vizinha, exportando = false } = {}) {
    const tempo = relogio(p), lista = [];
    for (const pt of p.pautas) {
      if (respeitaMudo && pt.mudo) continue;
      const volume = volumeDaPauta(pt), frases = porCategoria(pt, 'frase');
      let proxima = 0;
      pt.notas.forEach((x, i) => {
        if (x.t < inicio) return;
        if (proxima <= i) {
          proxima = i + 1;
          while (pt.notas[proxima]?.t === x.t) proxima++;
        }
        const marcasNota = x.marcas || {}, prox = pt.notas[proxima], fim = x.t + x.d;
        const staccato = marcasNota.articulacao === 'staccato';
        const legato = frases.some(r => r.t <= x.t && r.fim > x.t);
        const respira = !staccato && (!prox || prox.t - fim >= 2) ? 1.1 : 0;
        const sustentada = respira || legato || marcasNota.articulacao === 'tenuto' || marcasNota.pausa === 'fermata';
        const ate = x.t + x.d * (staccato ? 0.48 : sustentada || exportando ? 1 : 0.99);
        const t = tempo.segundos(x.t), dur = tempo.segundos(ate) - t;
        const v = volume.nivel(x.t);
        const forte = marcasNota.ataque === 'sfz' ? 32 : marcasNota.ataque === 'acento' ? 17 : 0;
        const vel = limita(Math.round(v + forte), 1, 127);
        const op = { respira, legato: legato && !staccato ? true : undefined, sustenta: marcasNota.articulacao === 'tenuto' || marcasNota.pausa === 'fermata' };
        const rampas = volume.rampas.filter(r => r.t < ate && r.fim > x.t);
        if (rampas.length && !marcasNota.ornamento) {
          const pontos = [...new Set(rampas.flatMap(r => [Math.max(x.t, r.t), Math.min(ate, r.fim)]))].sort((a, b) => a - b);
          op.curva = pontos.map(q => [tempo.segundos(q) - t, volume.nivel(q - 1e-8) / v]);
        }
        const superior = vizinha ? vizinha(x, 1, p.armadura) : limita(x.n + 2, 0, 127);
        const inferior = vizinha ? vizinha(x, -1, p.armadura) : limita(x.n - 2, 0, 127);
        let alturas = [x.n], proporcoes = [1];
        if (marcasNota.ornamento === 'trilo') {
          const pares = limita(Math.floor(dur / 0.12), 1, 32);
          alturas = Array.from({ length: pares * 2 + 1 }, (_, j) => j % 2 ? superior : x.n);
          proporcoes = alturas.map(() => 1 / alturas.length);
        } else if (marcasNota.ornamento === 'mordente') {
          // mordente é rápido em qualquer andamento: ~70 ms por notinha (no máximo um quarto da nota)
          const r = Math.min(0.07, dur / 4) / dur;
          alturas = [x.n, inferior, x.n]; proporcoes = [r, r, 1 - 2 * r];
        } else if (marcasNota.ornamento === 'apogiatura') {
          alturas = [superior, x.n]; proporcoes = [0.5, 0.5];
        }
        let desloc = 0;
        alturas.forEach((n, j) => {
          const d = dur * proporcoes[j];
          lista.push({ x, inst: pt.inst, n, t: t + desloc, dur: d, vel,
            curto: staccato || j < alturas.length - 1, op: j === alturas.length - 1 ? op : {} });
          desloc += d;
        });
      });
    }
    return { tempo, lista: lista.sort((a, b) => a.t - b.t) };
  }

  return { marcas, trechos, velocidades, porCategoria, relogio, eventos };
})();
if (typeof module !== 'undefined') module.exports = EXPRESSAO;
