# Orquestra Viva

Uma orquestra inteira no seu PC, tocando música que nunca acaba e muda na hora: você mexe na **tensão** e os instrumentos vão entrando, do contrabaixo sozinho até coral, tímpanos e metais.

Os sons são **instrumentos gravados de verdade** (71 deles, de violoncelo a koto, gaita de fole e sintetizadores), não bipes de computador.

## Baixar

Na página de [Releases](https://github.com/CaioDamascenoLK/orquestraviva/releases/latest), baixe **OrquestraViva-Setup.exe**. Ele instala com um clique e se atualiza sozinho.

Também roda no navegador: `node servidor.js` e abra http://localhost:47900.

## O que dá pra fazer

- **Compor uma música nova:** escolha um humor (Épico, Aventura, Sombrio, Alegre, Misterioso, Melancólico, Calmo, Oriental, Ficção científica, Medieval) ou deixe em Qualquer, e toque em **Compor**. Ele sorteia escala, andamento, acordes e instrumentos dentro de regras que sempre combinam. Gostou? **★** guarda nas Minhas músicas.
- **8 músicas prontas** (as mesmas climas da Mesa Viva).
- **Mexer ao vivo:**
  - **Tensão:** quantos instrumentos entram.
  - **Energia:** andamento e agitação.
  - **Brilho:** som mais escuro ou mais brilhante.
  - **Pads:** **Virada** (prato, golpe e 4 compassos mais intensos), **Silêncio** (um compasso mudo e volta com tudo) e **Final** (termina com um acorde). Teclas **V**, **B** e **N**.
  - **Camadas:** clique pra calar ou soltar cada uma e troque o instrumento no menu.
- **Tocar por cima** com teclado MIDI, teclado do PC (**A S D F G H J K** e **W E T Y U**, **Z/X** oitava, **espaço** segura) ou o piano na tela. "Corrigir pra escala" deixa qualquer nota afinada com a música.
- **Tocar arquivos MIDI (.mid):** abra ou arraste um .mid e a orquestra toca, trocando cada instrumento pelo mais parecido que a gente tem. Nas **camadas** dá pra calar cada instrumento do arquivo ou trocar por outro (o kalimba vira marimba, o piano vira coral…), e a escolha fica guardada com a peça.
- **Partitura:** escreva nota por nota numa pauta, como no MuseScore. Clique pra pôr ou tirar notas, ou ligue **Escrever** e toque no teclado MIDI, no do PC ou no piano da tela, que as notas entram no cursor. Tem figuras de semibreve a semicolcheia, ponto, sustenido e bemol, pausas e várias pautas, cada uma com seu instrumento. A partitura toca com a orquestra e exporta em **MusicXML** (abre no MuseScore, Finale e Sibelius) e **MIDI**. Peças MIDI e gravações também abrem como partitura.
- **Gravar (F9):** salva o que tocou em **WAV**, **MP3** e **MIDI** (uma trilha por instrumento, abre no FL Studio, Reaper e MuseScore).
- **Exportar pra jogo:** gera um arquivo que **repete sem emenda** (o fim encaixa no começo), pronto pra deixar em loop.
- **Saída de áudio:** escolha pra onde vai o som (ex.: um cabo virtual pra mandar pro Discord ou pro OBS).

## Para desenvolver

- `npm install` e `npm start` abrem o app; `node servidor.js` só a página.
- `app/motor.js` é o motor (instrumentos, teoria, agendamento, loop); `app/compositor.js` as músicas prontas e o compositor; `app/midi.js` lê e escreve MIDI; `app/gravar.js` grava.
- `node scripts/teste.js` é o teste rápido. O GitHub publica uma versão nova quando o número do `package.json` muda.
- `scripts/preparar-sons.sh` gera `app/sons/` a partir do banco de sons (lista em `scripts/instrumentos.txt`).

## Créditos

- Instrumentos: banco **FluidR3_GM** de Frank Wen, convertido por [gleitz/midi-js-soundfonts](https://github.com/gleitz/midi-js-soundfonts), licença [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
- Símbolos musicais da partitura: fonte [Bravura](https://github.com/steinbergmedia/bravura) da Steinberg, licença SIL OFL 1.1 (em `app/vendor/`).
- MP3: [lamejs](https://github.com/zhuker/lamejs), baseado no [LAME](https://lame.sourceforge.io), licença LGPL (em `app/vendor/`).
