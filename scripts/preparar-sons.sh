#!/usr/bin/env bash
# Gera app/sons/ a partir do FluidR3_GM (gleitz/midi-js-soundfonts, CC BY 3.0).
# Uma nota a cada 3 semitons (o resto o app afina na hora), mono 48 kbps.
# Uso: scripts/preparar-sons.sh /caminho/do/midi-js-soundfonts
set -euo pipefail
SRC="$1/FluidR3_GM"; OUT="$(cd "$(dirname "$0")/.." && pwd)/app/sons"
NOMES=(C Db D Eb E F Gb G Ab A Bb B)
rm -rf "$OUT"; mkdir -p "$OUT"
grep -v '^#' "$(dirname "$0")/instrumentos.txt" | while read -r nome lo hi _; do
  [ -z "$nome" ] && continue
  mkdir -p "$OUT/$nome"; n_ok=0
  for ((n=lo; n<=hi; n+=3)); do
    arq="${NOMES[$((n%12))]}$((n/12-1)).mp3"
    [ -f "$SRC/$nome-mp3/$arq" ] || continue
    ffmpeg -nostdin -loglevel error -y -i "$SRC/$nome-mp3/$arq" -ac 1 -b:a 48k "$OUT/$nome/$n.mp3"; n_ok=$((n_ok+1))
  done
  echo "$nome: $n_ok notas"
done
