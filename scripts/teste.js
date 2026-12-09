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
console.log('tudo certo: ' + notas + ' notas compostas, ' + Object.keys(OV.INST).length + ' instrumentos');
process.exit(0);
