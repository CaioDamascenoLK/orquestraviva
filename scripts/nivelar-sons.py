#!/usr/bin/env python3
"""
Mede o volume percebido (RMS com peso parecido com o do ouvido) de cada instrumento e articulação
em app/sons e grava no indice.json um ganho que deixa todos no mesmo nível.
O pico engana: um prato tem pico altíssimo e pouca energia; um coral tem pico baixo e muita.
Uso: scripts/nivelar-sons.py
"""
import json, os, subprocess, numpy as np
SONS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app', 'sons')
IND = os.path.join(SONS, 'indice.json')
ind = json.load(open(IND))
ALVO = {'sus': -20.0, 'trem': -20.0, 'curto': -17.0, 'pizz': -17.0}

def nivel(arq, janela):
    # filtro K simplificado (corta grave abaixo de ~100 Hz e realça um pouco o agudo), como o ouvido
    raw = subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-i', os.path.join(SONS, arq), '-af', 'highpass=f=100,highshelf=f=1500:g=4',
                          '-ac', '1', '-ar', '22050', '-f', 'f32le', '-'], capture_output=True).stdout
    x = np.frombuffer(raw, dtype=np.float32)[: int(janela * 22050)]
    if not len(x): return None
    return float(20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-9))

# cada gravação ganha o seu ganho: assim todas as notas de um instrumento (graves e agudas) e todos
# os instrumentos ficam no mesmo volume percebido. A camada fraca fica 6 dB abaixo da forte.
from concurrent.futures import ThreadPoolExecutor
tarefas = []
for inst, arts in ind.items():
    if inst.startswith('_'): continue
    arts.pop('_g', None)
    for art, lista in arts.items():
        for item in lista: tarefas.append((inst, art, item))
def mede(t):
    inst, art, item = t
    return t, nivel(item[2], 1.5 if art in ('sus', 'trem') else 0.35)
with ThreadPoolExecutor(8) as ex:
    for (inst, art, item), n in ex.map(mede, tarefas):
        if n is None: continue
        alvo = ALVO.get(art, -20) - (6 if item[1] == 0 and any(x[1] == 1 for x in ind[inst][art]) else 0)
        g = float(max(-15, min(15, alvo - n)))
        del item[3:]; item.append(round(10 ** (g / 20), 3))
json.dump(ind, open(IND, 'w'), ensure_ascii=False, separators=(',', ':'))
print('nivelado:', len(tarefas), 'gravações')
