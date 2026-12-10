// Teste rápido: o compositor só gera notas dentro do alcance de cada instrumento, todo instrumento
// tem som, e o MIDI vai e volta igual. Uso: node scripts/teste.js
const fs = require('fs'), path = require('path'), assert = require('assert');
global.OV = require('../app/motor.js');
const C = require('../app/compositor.js'), MIDI = require('../app/midi.js');
let notas = 0;
for (let s = 1; s <= 300; s++) {
  const m = C.compor(s);
  for (const t of [0, 0.5, 1]) for (let k = 0; k < 8; k++) for (const e of OV.compasso(m, s, k, { tensao: t, energia: 0.9, brilho: 0.9, mudas: new Set() })) {
    if (!e[0].startsWith('bateria:')) { const [lo, hi] = OV.INST[e[0]]; assert(e[1] >= lo && e[1] <= hi, m.nome + ': nota fora ' + e); }
    assert(e[3] > 0 && !isNaN(e[2])); notas++;
  }
}
for (const m of Object.values(C.BIBLIOTECA)) OV.compasso(m, 1, 0, { tensao: 1, mudas: new Set() });
const IND = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'app', 'sons', 'indice.json'), 'utf8'));
for (const i of Object.keys(OV.INST)) {
  const refs = IND._compostos[i] ? Object.values(IND._compostos[i]).filter(Array.isArray).flat().map(r => r.split(':')[0]) : [i];
  for (const r of refs) { assert(IND[r], 'falta som de ' + i); for (const l of Object.values(IND[r])) for (const [, , arq] of l) assert(fs.existsSync(path.join(__dirname, '..', 'app', 'sons', arq)), 'falta arquivo ' + arq); }
}
for (const inst of MIDI.GM) assert(!inst || OV.INST[inst], 'GM aponta pra instrumento que não existe: ' + inst);
const ida = [{ inst: 'cello', n: 48, t: 0, dur: 1, vel: 90 }, { inst: 'flute', n: 72, t: 0.5, dur: 0.5, vel: 80 }, { inst: 'bateria', n: 36, t: 1, dur: 0.1, vel: 100 }];
const volta = MIDI.ler(MIDI.escrever(ida, { bpm: 100 }).buffer);
assert.strictEqual(volta.notas.length, 3); assert.deepStrictEqual(volta.insts.sort(), ['cello', 'flute']);
// sysex no meio da trilha não pode desalinhar a leitura (bug da 0.2.0)
{
  const trk = [0x00, 0xF0, 0x05, 0x7E, 0x7F, 0x09, 0x01, 0xF7, 0x00, 0x90, 60, 100, 0x83, 0x00, 0x80, 60, 0];
  const b = [...Buffer.from('MThd'), 0, 0, 0, 6, 0, 0, 0, 1, 0, 96, ...Buffer.from('MTrk'), 0, 0, 0, trk.length + 4, ...trk, 0, 0xFF, 0x2F, 0];
  const r = MIDI.ler(new Uint8Array(b).buffer);
  assert.strictEqual(r.notas.length, 1); assert(Math.abs(r.notas[0].dur - 2) < 0.01, 'duração errada depois de sysex: ' + r.notas[0].dur);
}
// partitura: grafia, regras da pauta e MusicXML
{
  global.MIDI = MIDI; const P = require('../app/partitura.js');
  const g = (n, e, k) => { const r = P._grafia(n, e, k); return 'CDEFGAB'[r.letra] + (r.alt > 0 ? '#' : r.alt < 0 ? 'b' : '') + Math.floor(r.dd / 7); };
  assert.strictEqual(g(61, undefined, 0), 'C#4'); assert.strictEqual(g(61, undefined, -2), 'Db4'); assert.strictEqual(g(70, -1, 0), 'Bb4');
  assert.strictEqual(g(60, undefined, 0), 'C4'); assert.strictEqual(g(71, undefined, -7), 'Cb5'); assert.strictEqual(g(71, undefined, 0), 'B4'); assert.strictEqual(g(65, 1, 0), 'E#4'); assert.strictEqual(g(59, -1, -7), 'Cb4');
  // acorde com durações diferentes vira um acorde só; nota que invade a próxima é cortada; nada passa da barra
  const p = P.deNotas([{ inst: 'flute', n: 72, t: 0, dur: 0.6 }, { inst: 'flute', n: 76, t: 0, dur: 0.3 }, { inst: 'flute', n: 74, t: 0.3, dur: 5 }], { bpm: 100 });
  const ns = p.pautas[0].notas.map(x => [x.t, x.d, x.n]);
  assert.deepStrictEqual(ns, [[0, 2, 72], [0, 2, 76], [2, 33.25, 74]], 'regras da pauta: ' + JSON.stringify(ns)); // a nota longa atravessa a barra (ligadura)
  p.armadura = -1; p.pautas[0].notas.push({ t: 48, d: 4, n: 70 }); p.compassos = 4;
  const xml = P.musicXML(p);
  assert(xml.includes('<fifths>-1</fifths>') && xml.includes('<step>B</step><alter>-1</alter>'), 'MusicXML sem a armadura/bemol');
  assert(!/<accidental>flat<\/accidental>/.test(xml.split('<measure number="4">')[1]), 'Si bemol em Fá maior não leva acidente');
  assert((xml.match(/<tie type="start"\/>/g) || []).length >= 2 && xml.includes('<tied type="stop"/>'), 'a nota longa sai ligada no MusicXML');
  const curtas = P.deNotas([
    { inst: 'flute', n: 72, t: 0, dur: 0.075 },
    { inst: 'flute', n: 74, t: 0.1125, dur: 0.0375 }
  ], { bpm: 100 });
  assert.deepStrictEqual(curtas.pautas[0].notas, [{ t: 0, d: 0.5, n: 72 }, { t: 0.75, d: 0.25, n: 74 }]);
  const xmlCurtas = P.musicXML(curtas);
  assert(xmlCurtas.includes('<divisions>16</divisions>'));
  assert(xmlCurtas.includes('<duration>2</duration><type>32nd</type>'));
  assert(xmlCurtas.includes('<duration>1</duration><type>64th</type>'));
  assert(xmlCurtas.includes('<rest/><duration>1</duration><type>64th</type>'));
  const midiCurtas = MIDI.ler(MIDI.escrever(P.paraNotas(curtas), { bpm: 100 }).buffer);
  assert.deepStrictEqual(P.deNotas(midiCurtas.notas, { bpm: 100 }).pautas[0].notas, curtas.pautas[0].notas);
}
// Expressão na partitura: andamento, rampas, ornamentação e MusicXML.
{
  const X = require('../app/expressao.js'), P = require('../app/partitura.js');
  const p = P.nova(); p.bpm = 120;
  p.pautas[0].notas = [
    { t: 0, d: 4, n: 60, marcas: { dinamica: 'p', articulacao: 'tenuto' }, trechos: { crescendo: 8, frase: 8 } },
    { t: 4, d: 4, n: 62, marcas: { ataque: 'acento', articulacao: 'staccato' } },
    { t: 8, d: 4, n: 64, marcas: { dinamica: 'f', ornamento: 'trilo' }, trechos: { diminuendo: 12, ritardando: 12 } },
    { t: 12, d: 4, n: 65, marcas: { ornamento: 'mordente' } },
    { t: 16, d: 4, n: 67, marcas: { ornamento: 'apogiatura', pausa: 'fermata', ataque: 'sfz' } },
    { t: 20, d: 4, n: 69, marcas: { dinamica: 'mf' }, trechos: { accelerando: 4 } }
  ];
  const { tempo, lista } = X.eventos(p);
  for (const t of [0, 4, 8, 10, 12, 16, 18, 20, 22, 24, 32]) assert(Math.abs(tempo.posicao(tempo.segundos(t)) - t) < 1e-8);
  assert.strictEqual(lista[0].vel, 53);
  assert.strictEqual(lista[0].op.legato, true);
  assert(lista[0].op.curva.at(-1)[1] > 1, 'crescendo também muda o volume durante a nota');
  assert(lista[1].dur < 0.25 && lista[1].vel > lista[0].vel);
  assert(lista.find(n => n.x.t === 8).vel > lista.find(n => n.x.t === 12).vel);
  assert(lista.filter(n => n.x.t === 8).length > 2);
  assert.deepStrictEqual(lista.filter(n => n.x.t === 12).map(n => n.n), [65, 63, 65]);
  assert.deepStrictEqual(lista.filter(n => n.x.t === 16).map(n => n.n), [69, 67]);
  assert(tempo.segundos(20) - tempo.segundos(16) > tempo.segundos(12) - tempo.segundos(8));
  assert(tempo.segundos(24) - tempo.segundos(20) < 0.5);
  assert.strictEqual(P.paraNotas(p).length, lista.length);
  const xml = P.musicXML(p);
  for (const marca of ['<p/>', '<f/>', '<mf/>', '<sfz/>', '<tenuto/>', '<staccato/>', '<accent/>',
    '<fermata/>', '<trill-mark/>', '<mordent/>', '<grace ', '<slur type="start"', '<slur type="stop"',
    '<wedge type="crescendo"', '<wedge type="diminuendo"', '<words>rit.</words>', '<words>accel.</words>']) {
    assert(xml.includes(marca), 'MusicXML sem ' + marca);
  }
}
// Compassos curtos e pausas invisíveis devem sobreviver à exportação.
{
  const P = require('../app/partitura.js'), p = P.nova();
  p.comp = 4.5; p.formula = [9, 8]; p.compassos = 2; p.medidas = [6];
  p.pautas[0].notas = [{ t: 0, d: 6, n: 60 }, { t: 6, d: 12, n: 62 }];
  p.pautas[0].pausasOcultas = [{ t: 18, fim: 24 }];
  const xml = P.musicXML(p);
  assert(xml.includes('<measure number="1" implicit="yes">'));
  assert(xml.includes('<time><beats>9</beats><beat-type>8</beat-type></time>'));
  assert(xml.includes('<note print-object="no"><rest/><duration>24</duration>'));
  assert(!xml.includes('<note><rest/>'));
}
// A primeira casa toca antes do retorno, e a segunda substitui a primeira na volta.
{
  const X = require('../app/expressao.js'), P = require('../app/partitura.js'), p = P.nova();
  p.bpm = 120; p.compassos = 4;
  p.barras = [{ inicio: true }, { repetir: 2, casa: [1] }, { casa: [2] }];
  p.andamentos = [{ t: 32, bpm: 60 }];
  p.pautas[0].notas = [
    { t: 0, d: 4, n: 60, letras: [{ estrofe: 1, silaba: 'begin', texto: 'Ou&' }], marcas: { tecnica: 'pizzicato', respiracao: 'respiracao' } },
    { t: 16, d: 4, n: 62 }, { t: 32, d: 4, n: 64, marcas: { tecnica: 'arco' } }, { t: 48, d: 4, n: 65 }
  ];
  assert.deepStrictEqual(X.ordemCompassos(p), [0, 1, 0, 2, 3]);
  const plano = P._plano(p);
  assert.deepStrictEqual(plano.lista.map(n => n.n), [60, 62, 60, 64, 65]);
  assert.deepStrictEqual(plano.lista.map(n => n.t), [0, 2, 4, 6, 10]);
  assert.deepStrictEqual(plano.lista.map(n => n.tecnica), ['pizzicato', 'pizzicato', 'pizzicato', 'arco', 'arco']);
  assert(plano.lista[0].dur < 0.5);
  assert.strictEqual(plano.posicao(4), 0);
  assert.deepStrictEqual(P._plano(p, { inicio: 16 }).lista.map(n => n.n), [62, 60, 64, 65]);
  const xml = P.musicXML(p);
  for (const tag of ['<repeat direction="forward"', '<repeat direction="backward"', '<ending number="1"', '<ending number="2"',
    '<lyric number="1"><syllabic>begin</syllabic><text>Ou&amp;</text>', '<breath-mark/>', '<sound tempo="60"/>']) assert(xml.includes(tag), tag);
}
console.log('tudo certo: ' + notas + ' notas compostas, ' + Object.keys(OV.INST).length + ' instrumentos');
process.exit(0);
