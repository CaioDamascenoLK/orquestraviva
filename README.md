# Orquestra Viva

Uma orquestra inteira no seu PC, tocando música que nunca acaba e muda na hora: você mexe na **tensão** e os instrumentos vão entrando, do contrabaixo sozinho até coral, tímpanos e metais.

Os sons são **instrumentos gravados de verdade**: naipes de cordas com sustentado, spiccato, pizzicato e trêmulo, metais e madeiras com nota longa e staccato, piano de concerto, harpa, tímpanos, pratos e gongo, além de coral, instrumentos do mundo e sintetizadores. O motor escolhe a articulação pela duração da nota, troca a gravação conforme a força e varia um pouquinho cada nota, como músico de verdade.

## Baixar

Na página de [Releases](https://github.com/CaioDamascenoLK/orquestraviva/releases/latest), baixe **OrquestraViva-Setup.exe**. Ele instala com um clique e se atualiza sozinho.

Também roda no navegador: `node servidor.js` e abra http://localhost:47900.

## Como o app é organizado

Uma barra à esquerda com quatro lugares: **Biblioteca** (tudo que você tem: composições, partituras, projetos e MIDIs, com busca), **Palco** (o que está tocando, com os controles ao vivo), **Partitura** e **Estúdio**. Em cima ficam o transporte, a gravação, o loop pra jogo, o teclado ao vivo (que abre e fecha) e o volume.

## O que dá pra fazer

- **Compor uma música nova:** escolha um humor (Épico, Aventura, Sombrio, Alegre, Misterioso, Melancólico, Calmo, Oriental, Ficção científica, Medieval) ou deixe em Qualquer, e toque em **Compor**. Ele sorteia escala, andamento, acordes e instrumentos dentro de regras que sempre combinam. Gostou? A estrela guarda na Biblioteca.
- **Compor a partir do seu tema:** toque uma melodia curta (teclado MIDI, do PC ou o piano da tela) e a orquestra descobre a tonalidade, escolhe acordes que abraçam as suas notas e desenvolve o tema com variações: original, transposto, invertido, aumentado, em sequência e em cânone com uma resposta. Na partitura, **Exportar → Desenvolver como tema** faz o mesmo com o que você escreveu.
- **Música com sentimento:** a melodia anda em frases de 4 compassos com um arco (sobe até o ponto alto e volta pra casa), apojaturas que resolvem, cadências que respiram, o último compasso da frase segura um pouquinho, e no clímax as cordas, madeiras e metais dobram uma oitava abaixo. O fim da frase não corta seco: a nota fica e vai esvaindo.
- **Músicos que tocam com intenção:** legato de verdade (a nota seguinte nasce de dentro da anterior), portamento nos saltos das cordas e vozes, vibrato que chega depois do ataque, nota longa que cresce e relaxa, gravação diferente a cada nota repetida (round robin), cor que muda com a força, e cada naipe no seu lugar do palco (perto ou no fundo, esquerda ou direita). O coral e as cordas de sintetizador ganham **efeito de naipe**: soam como várias pessoas juntas, não uma gravação só.
- **A sala:** câmara, concerto, estúdio ou catedral, ou **a sua sala gravada** (.wav de resposta ao impulso, como o que o Sonar exporta). Fica no botão de áudio, no topo.
- **Bancos de som SFZ:** importe a pasta de um banco que você baixou (VSCO 2, Sonatina, Virtual Playing Orchestra, Pianobook...) e cada .sfz vira um instrumento novo nas listas, com camadas de força e round robin. Os sons ficam guardados no app.
- **8 músicas prontas** (as mesmas climas da Mesa Viva).
- **Mexer ao vivo:**
  - **Tensão:** quantos instrumentos entram.
  - **Energia:** andamento e agitação.
  - **Brilho:** som mais escuro ou mais brilhante.
  - **Pads:** **Virada** (prato, golpe e 4 compassos mais intensos), **Silêncio** (um compasso mudo e volta com tudo) e **Final** (termina com um acorde). Teclas **V**, **B** e **N**.
  - **Camadas:** clique pra calar ou soltar cada uma e troque o instrumento no menu.
- **Tocar por cima** com teclado MIDI, teclado do PC (**A S D F G H J K** e **W E T Y U**, **Z/X** oitava, **espaço** segura) ou o piano na tela. "Corrigir pra escala" deixa qualquer nota afinada com a música.
- **Tocar arquivos MIDI (.mid):** abra ou arraste um .mid e a orquestra toca, trocando cada instrumento pelo mais parecido que a gente tem. Nas **camadas** dá pra calar cada instrumento do arquivo ou trocar por outro (o kalimba vira marimba, o piano vira coral…), e a escolha fica guardada com a peça.
- **Partitura**, um editor de verdade numa folha que cresce com a música:
  - **Selecionar** (V): clique numa nota, Shift+clique soma, ou puxe um retângulo. **Arraste** pra mudar a altura (na escala) e o lugar; a nota segue o ponteiro.
  - **Escrever** (N): uma nota fantasma mostra onde e qual nota vai cair; clique pra pôr. Também dá pra escrever pelas letras **A–G** ou tocando no teclado MIDI, no do PC ou no piano da tela (acordes inclusive).
  - **Ctrl+Z / Ctrl+Y** desfazem e refazem tudo; **Ctrl+C / X / V** copiam, cortam e colam (por cima, como no MuseScore); **Ctrl+A** seleciona tudo; **↑ ↓** meio tom, **Ctrl** oitava, **Alt** um grau da escala; **← →** movem a seleção.
  - **Lê partitura em PDF ou imagem** (escaneada, do IMSLP, exportada de outro programa): com o [Audiveris](https://github.com/Audiveris/audiveris) instalado no PC (grátis), a Orquestra Viva transforma o PDF em partitura editável e já toca. Na primeira vez ela oferece o download. A leitura automática erra às vezes, então confira e corrija no editor.
  - **Abre arquivo do MuseScore** (.mscz e .mscx): abre diretamente arquivos do MuseScore 2, 3 e 4, sem precisar instalar o MuseScore. Preserva compassos incompletos e pausas ocultas.
  - **Repetições e casas**: o menu do compasso permite marcar o início, o fim e as casas de 1ª e 2ª volta. A reprodução e o MIDI seguem esse percurso.
  - **Letras e interpretação**: selecione uma nota para editar as estrofes e aplicar respiração, arco, pizzicato ou trêmulo. As técnicas usam as amostras disponíveis no instrumento.
  - **Mudanças no meio da partitura**: clique com o botão direito no compasso para editar andamento, armadura ou fórmula. As mudanças também são lidas e exportadas em MusicXML.
  - **Abre MusicXML** (.musicxml, .xml e .mxl do MuseScore, Sibelius, Finale e Dorico): pautas, claves, tonalidade, compasso, andamento, instrumentos (inclusive os transpositores), anacruse e ligaduras. Quando duas vozes dividem uma pauta e uma segura nota enquanto a outra anda, cada uma ganha pauta própria pra nada perder duração.
  - **Ligadura de valor:** a nota pode durar o quanto quiser, atravessando a barra de compasso; no desenho ela vira notas ligadas, e o MusicXML sai ligado também.
  - Figuras de semibreve a semicolcheia (**2–6**), ponto, bemol, bequadro e sustenido, **tonalidade** com armadura e acidentes que respeitam o compasso, colcheias e semicolcheias unidas por barra, espaçamento proporcional como na gravura de verdade.
  - Botão direito apaga a nota; no compasso, abre o menu pra inserir, limpar ou apagar compassos.
  - Painel do lado com título, compositor, andamento, compasso, tonalidade e as pautas (instrumento, clave, calar, ordem).
  - Toca com a orquestra, com agulha e as notas acendendo; exporta **MusicXML** (MuseScore, Finale, Sibelius) e **MIDI**, abre no estúdio e vira música com o tema. Peças MIDI, gravações e músicas compostas abrem como partitura.
- **Estúdio (como no FL Studio):** rack de canais com sequenciador de passos, **piano roll** (clique põe nota, arrasta move, puxa a ponta estica, botão direito apaga), **playlist** pra montar a música com os padrões e **mixer** com volume, panorama, eco, corte de agudos, mudo e solo, com medidor. Toca o padrão em loop ou a música inteira, grava o que você tocar no canal escolhido e exporta WAV, MIDI e partitura. Música composta, tema, MIDI, partitura e gravação abrem no estúdio pra editar.
- **Gravar (F9):** salva o que tocou em **WAV**, **MP3** e **MIDI** (uma trilha por instrumento, abre no FL Studio, Reaper e MuseScore).
- **Exportar pra jogo:** gera um arquivo que **repete sem emenda** (o fim encaixa no começo), pronto pra deixar em loop.
- **Saída de áudio:** escolha pra onde vai o som (ex.: um cabo virtual pra mandar pro Discord ou pro OBS).

## Trilha adaptativa pros seus jogos

Com a Orquestra Viva aberta, o jogo manda na música ao vivo pelo endereço `http://localhost:47900/api/controle`: troca de clima, sobe a tensão, dá uma virada, termina. Dá pra mandar de JavaScript (Rune Engine, Phaser, navegador), Godot, Unity ou qualquer coisa que faça um pedido HTTP. No app, o botão **Jogos** (na barra da esquerda) tem os exemplos prontos e a biblioteca `orquestra-viva.js`:

```js
OrquestraViva.musica('Exploração', { tensao: 20 });
OrquestraViva.tensao(100 - jogador.vida);   // pode chamar todo quadro
OrquestraViva.virada();
OrquestraViva.musica('Combate', { tensao: 70, energia: 80 });
OrquestraViva.final();
```

Campos: `musica` (nome ou id, `compor:epico` pra compor uma nova, `null` pra parar), `tensao`, `energia`, `brilho`, `volume` (0 a 100), `pad` (`virada`, `silencio`, `final`) e `semente`. O estado atual sai em `/api/estado`. O servidor só escuta o próprio computador.

## Para desenvolver

- `npm install` e `npm start` abrem o app; `node servidor.js` só a página.
- `app/motor.js` é o motor (instrumentos, teoria, agendamento, loop); `app/compositor.js` as músicas prontas e o compositor; `app/midi.js` lê e escreve MIDI; `app/gravar.js` grava; `app/partitura.js` é o editor de partitura (layout, gravura em SVG com Bravura, edição); `app/estudio.js` o estúdio; `app/app.js` a casca.
- `node scripts/teste.js` é o teste rápido (inclui grafia, armadura e regras da partitura). O GitHub publica uma versão nova quando o número do `package.json` muda.
- `scripts/preparar-sons-hq.py` gera `app/sons/` e o `indice.json` a partir dos bancos de sons acima (tira o silêncio do começo, corta, normaliza e converte); depois `scripts/nivelar-sons.py` mede o volume percebido de cada gravação e grava o ganho no índice.

## Créditos

- Orquestra (cordas, madeiras, metais, harpa, órgão, percussão): [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) da Versilian Studios, domínio público (CC0). Órgão gravado por Simon Dalzell (Ivy Audio).
- Piano: [Salamander Grand Piano](https://archive.org/details/SalamanderGrandPianoV3) de Alexander Holm, licença CC BY 3.0 (versão do [Tonejs/audio](https://github.com/Tonejs/audio)).
- Coral, instrumentos do mundo e sintetizadores: banco **MusyngKite** de [gleitz/midi-js-soundfonts](https://github.com/gleitz/midi-js-soundfonts), licença CC BY-SA 3.0.
- Símbolos musicais da partitura: fonte [Bravura](https://github.com/steinbergmedia/bravura) da Steinberg, licença SIL OFL 1.1 (em `app/vendor/`).
- MP3: [lamejs](https://github.com/zhuker/lamejs), baseado no [LAME](https://lame.sourceforge.io), licença LGPL (em `app/vendor/`).
