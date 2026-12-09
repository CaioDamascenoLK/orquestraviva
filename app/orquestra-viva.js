/*
 * Orquestra Viva: biblioteca pro seu jogo mandar na trilha.
 * Funciona em qualquer jogo que rode JavaScript (Rune Engine, Phaser, navegador, Electron...).
 * Precisa da Orquestra Viva aberta no mesmo computador.
 *
 *   <script src="http://localhost:47900/orquestra-viva.js"></script>   (ou copie este arquivo pro jogo)
 *
 *   OrquestraViva.musica('combate', { tensao: 40 });   // troca de música (nome ou id; 'compor:epico' compõe uma nova)
 *   OrquestraViva.tensao(85);                          // 0 a 100: quantos instrumentos entram
 *   OrquestraViva.energia(70);                         // 0 a 100: andamento e agitação
 *   OrquestraViva.brilho(30);                          // 0 a 100: escuro ou brilhante
 *   OrquestraViva.virada();  OrquestraViva.silencio();  OrquestraViva.final();
 *   OrquestraViva.parar();
 *
 * Nada aqui trava o jogo: se a orquestra estiver fechada, os pedidos só não fazem nada.
 */
(function (raiz) {
  const OV = {
    url: 'http://localhost:47900',
    ultimo: null,
    // Pode chamar tensao() todo quadro do jogo: os pedidos se juntam (no máximo ~12 por segundo)
    // e valor repetido nem sai.
    _fila: {}, _enviados: {}, _timer: 0,
    enviar(o) {
      Object.assign(this._fila, o);
      const imediato = 'musica' in o || 'pad' in o;
      if (imediato) return this._despacha();
      if (!this._timer) this._timer = setTimeout(() => this._despacha(), 80);
      return Promise.resolve(this.ultimo);
    },
    _despacha() {
      clearTimeout(this._timer); this._timer = 0;
      const o = {};
      for (const [k, v] of Object.entries(this._fila)) if (k === 'musica' || k === 'pad' || this._enviados[k] !== Math.round(v)) o[k] = typeof v === 'number' ? Math.round(v) : v;
      this._fila = {};
      if (!Object.keys(o).length) return Promise.resolve(this.ultimo);
      for (const k of ['tensao', 'energia', 'brilho', 'volume']) if (k in o) this._enviados[k] = o[k];
      // text/plain evita a "pergunta prévia" (preflight) do navegador: o pedido sai na hora
      return fetch(this.url + '/api/controle', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify(o) })
        .then(r => r.json()).then(j => (this.ultimo = j)).catch(() => null);
    },
    musica(nome, extra) { return this.enviar(Object.assign({ musica: nome }, extra || {})); },
    tensao(v) { return this.enviar({ tensao: v }); },
    energia(v) { return this.enviar({ energia: v }); },
    brilho(v) { return this.enviar({ brilho: v }); },
    volume(v) { return this.enviar({ volume: v }); },
    virada() { return this.enviar({ pad: 'virada' }); },
    silencio() { return this.enviar({ pad: 'silencio' }); },
    final() { return this.enviar({ pad: 'final' }); },
    parar() { return this.enviar({ musica: null }); },
    estado() { return fetch(this.url + '/api/estado').then(r => r.json()).catch(() => null); }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = OV; else raiz.OrquestraViva = OV;
})(typeof window !== 'undefined' ? window : globalThis);
