'use strict';
/*
 * Orquestra Viva: gravar o que está tocando (WAV, MP3 e MIDI).
 * O áudio é capturado direto da saída do motor por um AudioWorklet (sem perder qualidade);
 * as notas vêm do próprio motor, então o MIDI sai exato, uma trilha por instrumento.
 */
const GRAVAR = (() => {
  const CODIGO_WORKLET = `
    class Gravador extends AudioWorkletProcessor {
      constructor() { super(); this.on = true; this.port.onmessage = e => { if (e.data === 'parar') this.on = false; }; }
      process(ins) {
        const i = ins[0];
        if (i && i.length) this.port.postMessage([i[0].slice(0), (i[1] || i[0]).slice(0)]);
        return this.on;
      }
    }
    registerProcessor('gravador-ov', Gravador);`;
  let moduloOk = null;
  function modulo(a) {
    if (!moduloOk) moduloOk = a.audioWorklet.addModule(URL.createObjectURL(new Blob([CODIGO_WORKLET], { type: 'text/javascript' })));
    return moduloOk;
  }

  class Gravacao {
    constructor(motor) { this.m = motor; this.partes = [[], []]; this.notas = []; this.amostras = 0; }
    async comecar() {
      const a = this.m.a;
      await modulo(a);
      this.node = new AudioWorkletNode(a, 'gravador-ov', { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit' });
      this.node.port.onmessage = e => { this.partes[0].push(e.data[0]); this.partes[1].push(e.data[1]); this.amostras += e.data[0].length; };
      this.m.saida.connect(this.node);
      this.t0 = a.currentTime; this.taxa = a.sampleRate;
      this.bpm = this.m.musica ? Math.round(this.m.bpm) : 120;
      this.nome = this.m.musica ? this.m.musica.nome : 'Gravação';
      this.solta = this.m.on(ev => { if (ev.tipo === 'nota' && ev.t >= this.t0 - 0.05) this.notas.push({ inst: ev.bateria ? 'bateria' : ev.inst, n: ev.n, t: ev.t - this.t0, dur: ev.dur, vel: ev.vel }); });
    }
    parar() {
      try { this.m.saida.disconnect(this.node); } catch {}
      this.node.port.postMessage('parar'); this.solta();
      this.dur = this.amostras / this.taxa;
      this.notas = this.notas.filter(x => x.t < this.dur);
      return this;
    }
    canais() {
      return this.partes.map(lista => { const o = new Float32Array(this.amostras); let p = 0; for (const b of lista) { o.set(b.subarray(0, Math.min(b.length, this.amostras - p)), p); p += b.length; } return o; });
    }
    wav() { return wav(this.canais(), this.taxa); }
    mp3(prog) { return mp3(this.canais(), this.taxa, prog); }
    mid() { return MIDI.escrever(this.notas, { bpm: this.bpm, nome: this.nome }); }
  }

  function wav(canais, taxa) {
    const n = canais[0].length, nc = canais.length, b = new ArrayBuffer(44 + n * nc * 2), d = new DataView(b);
    const s = (o, t) => { for (let i = 0; i < t.length; i++) d.setUint8(o + i, t.charCodeAt(i)); };
    s(0, 'RIFF'); d.setUint32(4, 36 + n * nc * 2, true); s(8, 'WAVE'); s(12, 'fmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true);
    d.setUint16(22, nc, true); d.setUint32(24, taxa, true); d.setUint32(28, taxa * nc * 2, true); d.setUint16(32, nc * 2, true); d.setUint16(34, 16, true);
    s(36, 'data'); d.setUint32(40, n * nc * 2, true);
    let p = 44;
    for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++) { const v = Math.max(-1, Math.min(1, canais[c][i])); d.setInt16(p, v < 0 ? v * 0x8000 : v * 0x7fff, true); p += 2; }
    return new Blob([b], { type: 'audio/wav' });
  }
  // MP3 num worker (lamejs), pra não travar a tela
  function mp3(canais, taxa, prog) {
    return new Promise((ok, falhou) => {
      const base = new URL('vendor/lame.min.js', location.href).href;
      const cod = `importScripts(${JSON.stringify(base)});
        onmessage = e => {
          const [l, r, taxa] = e.data, enc = new lamejs.Mp3Encoder(2, taxa, 192), out = [], N = 1152 * 20;
          const i16 = f => { const o = new Int16Array(f.length); for (let i = 0; i < f.length; i++) { const v = Math.max(-1, Math.min(1, f[i])); o[i] = v < 0 ? v * 0x8000 : v * 0x7fff; } return o; };
          const L = i16(l), R = i16(r);
          for (let i = 0; i < L.length; i += N) { const b = enc.encodeBuffer(L.subarray(i, i + N), R.subarray(i, i + N)); if (b.length) out.push(new Uint8Array(b)); if ((i / N) % 20 === 0) postMessage({ p: i / L.length }); }
          const f = enc.flush(); if (f.length) out.push(new Uint8Array(f));
          postMessage({ fim: out });
        };`;
      const w = new Worker(URL.createObjectURL(new Blob([cod], { type: 'text/javascript' })));
      w.onmessage = e => { if (e.data.fim) { w.terminate(); ok(new Blob(e.data.fim, { type: 'audio/mpeg' })); } else if (prog) prog(e.data.p); };
      w.onerror = e => { w.terminate(); falhou(new Error(e.message || 'Não consegui gerar o MP3.')); };
      w.postMessage([canais[0], canais[1], taxa]);
    });
  }
  function baixar(blob, nome) {
    const u = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = u; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 60000);
  }
  const nomeArquivo = s => String(s || 'Orquestra Viva').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 _.-]+/g, '').trim().slice(0, 60) || 'Orquestra Viva';
  return { Gravacao, wav, mp3, baixar, nomeArquivo };
})();
