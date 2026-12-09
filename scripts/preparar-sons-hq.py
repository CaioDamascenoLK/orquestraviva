#!/usr/bin/env python3
"""
Gera app/sons/ (instrumentos de alta qualidade) e app/sons/indice.json.

Fontes:
  - VSCO 2 Community Edition (Versilian Studios, CC0): cordas, madeiras, metais, harpa, órgão, percussão.
    https://github.com/sgossner/VSCO-2-CE
  - Salamander Grand Piano (Alexander Holm, CC BY 3.0), versão do Tonejs/audio.
  - MusyngKite (gleitz/midi-js-soundfonts, CC BY-SA 3.0) pro resto (coral, instrumentos do mundo, sintetizadores).

Uso: scripts/preparar-sons-hq.py /tmp/vsco /tmp/tjs /caminho/midi-js-soundfonts

O que ele faz com cada amostra: tira o silêncio do começo (senão a nota entra atrasada),
corta num tamanho bom (nota longa 7 s, curta 2 s), faz um fade no fim, normaliza o pico de cada gravação
e grava em MP3. Depois rode o nivelar-sons.py, que acerta o volume percebido de cada uma.
"""
import json, os, re, subprocess, sys, shutil
import numpy as np

VSCO, TJS, MUSYNG = sys.argv[1], sys.argv[2], os.path.join(sys.argv[3], 'MusyngKite')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app', 'sons')
SR = 44100
NOTAS = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Ds': 3, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'Fs': 6, 'Gb': 6, 'G': 7, 'G#': 8, 'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11}

def le(path):
    raw = subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-i', path, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).copy()

def prepara(x, maxs):
    amp = np.abs(x).max(axis=1)
    lim = max(amp.max() * 10 ** (-48 / 20), 1e-5)
    ini = int(np.argmax(amp > lim)) if (amp > lim).any() else 0
    ini = max(0, ini - int(0.002 * SR))  # deixa 2 ms antes do ataque
    x = x[ini:ini + int(maxs * SR)]
    f = min(len(x), int(0.25 * SR))
    if f > 0: x[-f:] *= np.linspace(1, 0, f)[:, None]
    return x

def grava(x, path, mono=False, kbps=112):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if mono: x = x.mean(axis=1, keepdims=True)
    subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(x.shape[1]), '-i', '-', '-b:a', f'{kbps}k', path],
                   input=np.ascontiguousarray(x, dtype=np.float32).tobytes(), check=True)

INDICE = {}

def grupo(inst, art, itens, maxs, mono=False, kbps=112):
    """itens: [(raiz MIDI, camada 0=fraco/1=forte, caminho)]"""
    dados = []
    for raiz, cam, p in itens:
        try: dados.append((raiz, cam, prepara(le(p), maxs)))
        except Exception as e: print('  pulei', p, e)
    if not dados: return
    lista = []
    for raiz, cam, x in sorted(dados, key=lambda d: (d[0], d[1])):
        # cada gravação no pico dela (uma gravação muito alta não deixa as outras no chão);
        # o volume percebido de cada uma é acertado depois pelo nivelar-sons.py
        nome = f'{art}_{raiz}_{cam}.mp3'
        grava(x * (0.89 / (np.abs(x).max() or 1)), os.path.join(OUT, inst, nome), mono, kbps)
        lista.append([raiz, cam, f'{inst}/{nome}'])
    INDICE.setdefault(inst, {})[art] = lista
    print(f'{inst}/{art}: {len(lista)} amostras')

def vsco(pasta, padrao_extra=None, oitava=2, camadas=True):
    """Lê uma pasta do VSCO e devolve [(raiz, camada, caminho)]. O VSCO chama o Dó central de C3 (oitava + 2)."""
    out = {}
    d = os.path.join(VSCO, pasta)
    for f in sorted(os.listdir(d)):
        if not f.endswith('.wav'): continue
        m = re.search(r'(?:^|_)([A-G]#?)(-?\d)(?:_|\.wav)', f)
        if not m: continue
        raiz = (int(m.group(2)) + oitava) * 12 + NOTAS[m.group(1)]
        v = re.search(r'_v(\d)', f); v = int(v.group(1)) if v else 1
        out.setdefault(raiz, []).append((v, os.path.join(d, f)))
    itens = []
    for raiz, vs in out.items():
        vs.sort()
        itens.append((raiz, 0, vs[0][1]))
        if camadas and len(vs) > 1: itens.append((raiz, 1, vs[-1][1]))
    return itens

def musyng(inst, lo, hi, nome_gm=None):
    itens = []
    nomes = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
    for n in range(lo, hi + 1, 3):
        p = os.path.join(MUSYNG, f'{nome_gm or inst}-mp3', f'{nomes[n % 12]}{n // 12 - 1}.mp3')
        if os.path.exists(p): itens.append((n, 0, p))
    return itens

if os.path.exists(OUT): shutil.rmtree(OUT)
os.makedirs(OUT)

# ---------- cordas ----------
for inst, base, arts in [
    ('violin', 'Strings/Violin Section', {'sus': 'susVib', 'curto': 'Spic', 'pizz': 'Pizz', 'trem': 'Trem'}),
    ('viola', 'Strings/Viola Section', {'sus': 'susvib', 'curto': 'spic', 'pizz': 'pizz', 'trem': 'trem'}),
    ('cello', 'Strings/Cello Section', {'sus': 'susvib', 'curto': 'spic', 'pizz': 'pizzT', 'trem': 'trem'}),
    ('contrabass', 'Strings/Solo Contrabass', {'sus': 'SusVib', 'curto': 'Spic', 'pizz': 'Pizz', 'trem': 'Trem'})]:
    for art, sub in arts.items():
        grupo(inst, art, vsco(f'{base}/{sub}', camadas=art in ('sus', 'curto')), {'sus': 7, 'trem': 6, 'curto': 1.6, 'pizz': 2.5}[art])
grupo('orchestral_harp', 'sus', vsco('Strings/Harp', oitava=1, camadas=False), 6)

# ---------- metais ----------
for inst, base, sus, stac in [('french_horn', 'Brass/F Horn', 'sus', 'stac'), ('trumpet', 'Brass/Trumpet', 'sus', 'stac'),
                              ('trombone', 'Brass/Tenor Trombone', 'sus', 'stac'), ('tuba', 'Brass/Tuba', 'sus', 'stac')]:
    grupo(inst, 'sus', vsco(f'{base}/{sus}'), 7)
    grupo(inst, 'curto', vsco(f'{base}/{stac}', camadas=False), 1.6)

# ---------- madeiras ----------
for inst, base, sus, stac in [('flute', 'Woodwinds/Flute', 'susvib', 'stac'), ('oboe', 'Woodwinds/Oboe', 'Vib', 'Stacc'),
                              ('clarinet', 'Woodwinds/Clarinet', 'susLong', 'stac'), ('bassoon', 'Woodwinds/Bassoon', 'sus', 'stac'),
                              ('piccolo', 'Woodwinds/Piccolo', 'Sus', 'Stac')]:
    grupo(inst, 'sus', vsco(f'{base}/{sus}', camadas=inst not in ('flute', 'oboe')), 7)
    grupo(inst, 'curto', vsco(f'{base}/{stac}', camadas=False), 1.6)

# ---------- teclas e percussão afinada ----------
grupo('acoustic_grand_piano', 'sus', [((int(m.group(2)) + 1) * 12 + NOTAS[m.group(1)], 0, os.path.join(TJS, 'salamander', f))
                                      for f in sorted(os.listdir(os.path.join(TJS, 'salamander'))) if (m := re.match(r'([A-G]s?)(\d)\.mp3$', f))], 10)
organ = os.path.join(VSCO, 'Keys/Organ/Loud')
grupo('church_organ', 'sus', [(35 + int(m.group(1)), 0, os.path.join(organ, f)) for f in sorted(os.listdir(organ)) if (m := re.match(r'Rode_Man3Open_(\d+)\.wav$', f))], 7)
grupo('glockenspiel', 'sus', vsco('Percussion/Glock', camadas=False), 4)
grupo('marimba', 'sus', vsco('Percussion/Marimba', camadas=False), 3)
grupo('xylophone', 'sus', vsco('Percussion/Xylo', camadas=False), 2.5)

# ---------- tímpanos e percussão ----------
timp = os.path.join(VSCO, 'Percussion/Timpani')
raizes = {1: 41, 2: 45, 5: 48, 3: 50, 4: 53}  # cada tambor afinado numa nota (medido pelo pico do espectro)
itens = []
for t, r in raizes.items():
    vs = sorted(f for f in os.listdir(timp) if f.startswith(f'Timpani{t}_Hit_'))
    itens.append((r, 0, os.path.join(timp, vs[0])))
    if len(vs) > 1: itens.append((r, 1, os.path.join(timp, vs[-1])))
grupo('timpani', 'sus', itens, 5)
rol = os.path.join(timp, 'Rolls')
grupo('timpani', 'trem', [(raizes[int(m.group(1))], 0, os.path.join(rol, f)) for f in sorted(os.listdir(rol)) if (m := re.match(r'Timpani(\d)_Roll_v3', f))], 5)
P = os.path.join(VSCO, 'Percussion')
grupo('bumbo', 'sus', [(36, 0, f'{P}/BDrumNewhit_v3_rr1_Sum.wav'), (36, 1, f'{P}/BDrumNewhit_v7_rr1_Sum.wav')], 3)
grupo('caixa', 'sus', [(38, 0, f'{P}/Snare2-HitSN_v3_rr1_Sum.wav'), (38, 1, f'{P}/Snare2-HitSN_v9_rr1_Sum.wav')], 1.5)
grupo('prato', 'sus', [(49, 0, f'{P}/cymbal-crash1_mf_rr1.wav'), (49, 1, f'{P}/cymbal-crash1_ff_rr1.wav')], 5)
grupo('gongo', 'sus', [(40, 0, f'{P}/gongHit_f.wav'), (40, 1, f'{P}/gongHit_fff.wav')], 7)
grupo('triangulo', 'sus', [(81, 0, f'{P}/Triangle3-Hit_v2_rr1_Sum.wav')], 3)
grupo('pandeiro', 'sus', [(54, 0, f'{P}/Tamb1-Hit_v2_rr1_Sum.wav')], 1)
# o "prato ao contrário" vira prato suspenso crescendo com baqueta de feltro (o de verdade, de orquestra)
grupo('reverse_cymbal', 'sus', [(60, 0, f'{P}/susCymb1-cresc-Median_v1.wav')], 8)

# ---------- MusyngKite: o resto ----------
for inst, lo, hi in [('choir_aahs', 45, 84), ('voice_oohs', 48, 84), ('synth_choir', 45, 84), ('muted_trumpet', 55, 82), ('english_horn', 52, 79),
                     ('recorder', 60, 96), ('pan_flute', 60, 96), ('shakuhachi', 55, 88), ('ocarina', 60, 90), ('bagpipe', 55, 82), ('whistle', 72, 102),
                     ('celesta', 60, 96), ('music_box', 60, 96), ('harpsichord', 36, 90), ('electric_piano_1', 36, 90), ('vibraphone', 53, 89), ('tubular_bells', 60, 78),
                     ('acoustic_guitar_nylon', 40, 82), ('acoustic_guitar_steel', 40, 82), ('electric_guitar_clean', 40, 84), ('fiddle', 55, 88),
                     ('koto', 48, 90), ('shamisen', 50, 86), ('sitar', 48, 84), ('kalimba', 48, 90), ('dulcimer', 48, 90),
                     ('acoustic_bass', 28, 60), ('electric_bass_finger', 28, 60), ('synth_bass_1', 28, 60),
                     ('pad_1_new_age', 36, 84), ('pad_2_warm', 36, 84), ('pad_3_polysynth', 36, 84), ('pad_4_choir', 36, 84), ('pad_7_halo', 36, 84), ('pad_8_sweep', 36, 84),
                     ('lead_1_square', 48, 90), ('lead_2_sawtooth', 48, 90), ('fx_3_crystal', 48, 96), ('fx_4_atmosphere', 36, 84), ('synth_strings_1', 36, 90),
                     ('taiko_drum', 36, 60), ('melodic_tom', 40, 64), ('woodblock', 60, 84), ('steel_drums', 52, 88), ('orchestra_hit', 48, 72)]:
    grupo(inst, 'sus', musyng(inst, lo, hi), 3.2, mono=True, kbps=64)

# ---------- instrumentos montados com os outros (sem arquivo próprio) ----------
COMPOSTOS = {
    'string_ensemble_1': {'sus': ['violin', 'viola', 'cello', 'contrabass'], 'curto': ['violin', 'viola', 'cello', 'contrabass']},
    'string_ensemble_2': {'sus': ['violin', 'viola', 'cello', 'contrabass'], 'fraco': True},
    'tremolo_strings': {'sus': ['violin:trem', 'viola:trem', 'cello:trem', 'contrabass:trem']},
    'pizzicato_strings': {'sus': ['violin:pizz', 'viola:pizz', 'cello:pizz', 'contrabass:pizz']},
    'brass_section': {'sus': ['trumpet', 'french_horn', 'trombone', 'tuba'], 'curto': ['trumpet', 'french_horn', 'trombone', 'tuba']},
}
INDICE['_compostos'] = COMPOSTOS
INDICE['_creditos'] = 'VSCO 2 CE (CC0), Salamander Grand Piano (CC BY 3.0), MusyngKite (CC BY-SA 3.0)'
json.dump(INDICE, open(os.path.join(OUT, 'indice.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('pronto:', sum(len(a) for k, v in INDICE.items() if not k.startswith('_') for a in v.values()), 'amostras')
