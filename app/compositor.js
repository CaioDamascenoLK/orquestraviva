'use strict';
/*
 * Orquestra Viva: a biblioteca de músicas prontas e o compositor aleatório.
 * Uma "música" é uma receita que o motor toca (veja motor.js).
 */
const COMPOSITOR = (() => {
  const { rng, INST, MODOS } = OV;

  const BIBLIOTECA = {
    exploracao: {
      ganho: 1.1, nome: 'Exploração', desc: 'viagem, estrada, descoberta', raiz: 50, modo: 'dorico', bpm: 84, comp: 4, prog: [0, 6, 3, 0], porAcorde: 2,
      camadas: [
        { tipo: 'pad', inst: 'string_ensemble_1', oit: 0, de: 0, vol: 0.55 },
        { tipo: 'baixo', inst: 'contrabass', oit: -2, de: 0.05, vol: 0.6, ritmo: [0, 2.5] },
        { tipo: 'arpejo', inst: 'orchestral_harp', oit: 0, de: 0.15, vol: 0.6, div: 2 },
        { tipo: 'melodia', inst: 'flute', oit: 1, de: 0.3, vol: 0.5, dens: 0.6 },
        { tipo: 'ostinato', inst: 'cello', oit: -1, de: 0.55, vol: 0.55, padrao: [0, 2, 1, 2, 0, 2, 1, 2] },
        { tipo: 'pulso', inst: 'timpani', oit: -1, de: 0.72, vol: 0.55, ritmo: [0, 2] },
        { tipo: 'melodia', inst: 'french_horn', oit: 0, de: 0.85, vol: 0.5, dens: 0.4, longa: true }
      ]
    },
    misterio: {
      ganho: 1.6, nome: 'Mistério', desc: 'investigação, pistas, segredos', raiz: 52, modo: 'harmonica', bpm: 66, comp: 4, prog: [0, 5, 3, 4], porAcorde: 2,
      camadas: [
        { tipo: 'drone', inst: 'contrabass', oit: -2, de: 0, vol: 0.5 },
        { tipo: 'pad', inst: 'pad_2_warm', oit: 0, de: 0, vol: 0.45 },
        { tipo: 'arpejo', inst: 'celesta', oit: 1, de: 0.12, vol: 0.4, div: 2, esparso: 0.7 },
        { tipo: 'baixo', inst: 'pizzicato_strings', oit: -1, de: 0.35, vol: 0.6, ritmo: [0, 1, 2, 3] },
        { tipo: 'melodia', inst: 'oboe', oit: 0, de: 0.5, vol: 0.45, dens: 0.45, longa: true },
        { tipo: 'tremolo', inst: 'tremolo_strings', oit: 1, de: 0.72, vol: 0.35 },
        { tipo: 'pulso', inst: 'timpani', oit: -1, de: 0.85, vol: 0.45, ritmo: [0] }
      ]
    },
    tensao: {
      ganho: 1.0, nome: 'Tensão', desc: 'perseguição, algo está errado', raiz: 48, modo: 'menor', bpm: 96, comp: 4, prog: [0, 0, 5, 4], porAcorde: 2,
      camadas: [
        { tipo: 'drone', inst: 'contrabass', oit: -2, de: 0, vol: 0.6 },
        { tipo: 'ostinato', inst: 'cello', oit: -1, de: 0.12, vol: 0.75, padrao: [0, 0, 1, 0, 0, 0, 2, 0], curto: true },
        { tipo: 'ostinato', inst: 'viola', oit: 0, de: 0.4, vol: 0.5, padrao: [-1, 2, -1, 2, -1, 2, -1, 1], curto: true },
        { tipo: 'tremolo', inst: 'tremolo_strings', oit: 1, de: 0.58, vol: 0.4 },
        { tipo: 'pulso', inst: 'timpani', oit: -1, de: 0.68, vol: 0.7, ritmo: [0, 1.5, 3] },
        { tipo: 'golpe', inst: 'trombone', oit: -1, de: 0.82, vol: 0.55 },
        { tipo: 'pad', inst: 'choir_aahs', oit: 0, de: 0.9, vol: 0.5 }
      ]
    },
    combate: {
      ganho: 0.55, nome: 'Combate', desc: 'luta, iniciativa, ação', raiz: 45, modo: 'menor', bpm: 138, comp: 4, prog: [0, 5, 6, 4], porAcorde: 1,
      camadas: [
        { tipo: 'ostinato', inst: 'cello', oit: -1, de: 0, vol: 0.8, padrao: [0, 0, 1, 0, 2, 0, 1, 0], curto: true },
        { tipo: 'baixo', inst: 'contrabass', oit: -2, de: 0, vol: 0.7, ritmo: [0, 2] },
        { tipo: 'pulso', inst: 'taiko_drum', oit: -1, de: 0.1, vol: 0.8, ritmo: [0, 1, 2, 2.5, 3] },
        { tipo: 'ostinato', inst: 'viola', oit: 0, de: 0.3, vol: 0.5, padrao: [2, 1, 2, 1, 2, 1, 2, 1], curto: true },
        { tipo: 'melodia', inst: 'french_horn', oit: 0, de: 0.4, vol: 0.6, dens: 0.6, longa: true },
        { tipo: 'pulso', inst: 'timpani', oit: -1, de: 0.55, vol: 0.6, ritmo: [0, 3.5] },
        { tipo: 'pad', inst: 'choir_aahs', oit: 0, de: 0.65, vol: 0.5 },
        { tipo: 'golpe', inst: 'trombone', oit: -1, de: 0.75, vol: 0.6 },
        { tipo: 'melodia', inst: 'violin', oit: 1, de: 0.88, vol: 0.45, dens: 0.8 }
      ]
    },
    horror: {
      ganho: 1.1, nome: 'Horror', desc: 'medo, o desconhecido, Ordem Paranormal', raiz: 47, modo: 'frigio', bpm: 52, comp: 4, prog: [0, 1, 0, 1], porAcorde: 2,
      camadas: [
        { tipo: 'drone', inst: 'contrabass', oit: -2, de: 0, vol: 0.6, cluster: true },
        { tipo: 'melodia', inst: 'music_box', oit: 1, de: 0.08, ate: 0.6, vol: 0.4, dens: 0.55 },
        { tipo: 'baixo', inst: 'pizzicato_strings', oit: -1, de: 0.25, vol: 0.4, ritmo: [0, 1.75], esparso: 0.5 },
        { tipo: 'tremolo', inst: 'tremolo_strings', oit: 1, de: 0.4, vol: 0.35, cluster: true },
        { tipo: 'pad', inst: 'church_organ', oit: -1, de: 0.55, vol: 0.3, cluster: true },
        { tipo: 'pulso', inst: 'taiko_drum', oit: -1, de: 0.65, vol: 0.6, ritmo: [0, 0.4], coracao: true },
        { tipo: 'pad', inst: 'choir_aahs', oit: 0, de: 0.8, vol: 0.45, cluster: true },
        { tipo: 'golpe', inst: 'trombone', oit: -1, de: 0.92, vol: 0.5, cluster: true }
      ]
    },
    taverna: {
      ganho: 0.85, nome: 'Taverna', desc: 'cidade, festa, descanso animado', raiz: 55, modo: 'mixolidio', bpm: 120, comp: 3, prog: [0, 6, 3, 0], porAcorde: 2,
      camadas: [
        { tipo: 'arpejo', inst: 'acoustic_guitar_nylon', oit: -1, de: 0, vol: 0.75, div: 2 },
        { tipo: 'baixo', inst: 'pizzicato_strings', oit: -1, de: 0, vol: 0.6, ritmo: [0] },
        { tipo: 'pulso', inst: 'taiko_drum', oit: 0, de: 0.15, vol: 0.35, ritmo: [0, 1, 2], leve: true },
        { tipo: 'melodia', inst: 'fiddle', oit: 0, de: 0.25, vol: 0.55, dens: 0.85 },
        { tipo: 'melodia', inst: 'flute', oit: 1, de: 0.6, vol: 0.4, dens: 0.7 },
        { tipo: 'pad', inst: 'string_ensemble_1', oit: 0, de: 0.75, vol: 0.35 }
      ]
    },
    nordico: {
      ganho: 0.7, nome: 'Épico nórdico', desc: 'Hilhain, neve, vikings, juramentos', raiz: 50, modo: 'menor', bpm: 72, comp: 4, prog: [0, 5, 6, 0], porAcorde: 2,
      camadas: [
        { tipo: 'drone', inst: 'contrabass', oit: -2, de: 0, vol: 0.6, quinta: true },
        { tipo: 'drone', inst: 'cello', oit: -1, de: 0.05, vol: 0.45, quinta: true },
        { tipo: 'pad', inst: 'voice_oohs', oit: -1, de: 0.15, vol: 0.5 },
        { tipo: 'pulso', inst: 'taiko_drum', oit: -1, de: 0.3, vol: 0.75, ritmo: [0, 1.5, 2] },
        { tipo: 'melodia', inst: 'fiddle', oit: 0, de: 0.42, vol: 0.5, dens: 0.55, longa: true },
        { tipo: 'melodia', inst: 'french_horn', oit: 0, de: 0.6, vol: 0.55, dens: 0.45, longa: true },
        { tipo: 'pulso', inst: 'timpani', oit: -1, de: 0.7, vol: 0.6, ritmo: [0, 3] },
        { tipo: 'golpe', inst: 'trombone', oit: -1, de: 0.8, vol: 0.55 },
        { tipo: 'pad', inst: 'choir_aahs', oit: 0, de: 0.86, vol: 0.55 }
      ]
    },
    descanso: {
      ganho: 1.5, nome: 'Descanso', desc: 'fogueira, acampamento, conversa', raiz: 53, modo: 'maior', bpm: 68, comp: 4, prog: [0, 4, 5, 3], porAcorde: 2,
      camadas: [
        { tipo: 'arpejo', inst: 'orchestral_harp', oit: 0, de: 0, vol: 0.55, div: 2 },
        { tipo: 'pad', inst: 'string_ensemble_1', oit: 0, de: 0.1, vol: 0.4 },
        { tipo: 'melodia', inst: 'acoustic_grand_piano', oit: 1, de: 0.2, vol: 0.45, dens: 0.5 },
        { tipo: 'baixo', inst: 'cello', oit: -1, de: 0.35, vol: 0.45, ritmo: [0], longo: true },
        { tipo: 'melodia', inst: 'flute', oit: 1, de: 0.6, vol: 0.4, dens: 0.4, longa: true },
        { tipo: 'pad', inst: 'voice_oohs', oit: 0, de: 0.8, vol: 0.35 }
      ]
    }
  };

  for (const [id, m] of Object.entries(BIBLIOTECA)) { m.id = id; m.pronta = true; }

  /* ---------- compor uma música nova ----------
     Cada humor tem as escalas, andamentos, sequências de acordes e instrumentos que combinam.
     A partir de uma semente, sorteia dentro dessas regras: o resultado sempre "dá certo". */
  const PROG = {
    menor: [[0, 5, 2, 6], [0, 5, 6, 0], [0, 6, 5, 6], [0, 3, 5, 4], [0, 0, 5, 5], [0, 2, 5, 4], [0, 3, 0, 4], [0, 5, 3, 4], [0, 3, 6, 2]],
    harmonica: [[0, 3, 4, 0], [0, 5, 3, 4], [0, 3, 0, 4], [0, 5, 1, 4]],
    dorico: [[0, 3, 0, 3], [0, 6, 3, 0], [0, 2, 3, 0], [0, 3, 6, 0]],
    frigio: [[0, 1, 0, 1], [0, 1, 6, 0], [0, 6, 5, 1], [0, 0, 1, 0]],
    hijaz: [[0, 1, 0, 1], [0, 6, 5, 1], [0, 3, 1, 0]],
    maior: [[0, 4, 5, 3], [0, 3, 4, 0], [0, 5, 3, 4], [5, 3, 0, 4], [0, 3, 5, 4], [0, 1, 3, 4], [0, 5, 1, 4]],
    lidio: [[0, 1, 0, 1], [0, 1, 4, 0], [0, 1, 5, 4]],
    mixolidio: [[0, 6, 3, 0], [0, 3, 6, 0], [0, 6, 0, 3]],
    japones: [[0, 1, 0, 3], [0, 3, 1, 0], [0, 4, 3, 1]],
    pentatonica: [[0, 3, 4, 0], [0, 2, 3, 0], [0, 4, 0, 3]]
  };
  const HUMORES = {
    epico: {
      nome: 'Épico', modos: ['menor', 'menor', 'dorico', 'harmonica'], bpm: [68, 96], comp: [4], ganho: 0.75,
      base: [['drone', ['contrabass', 'cello']], ['baixo', ['contrabass', 'tuba']]],
      harmonia: [['pad', ['string_ensemble_1', 'choir_aahs', 'voice_oohs']]],
      movimento: [['ostinato', ['cello', 'viola', 'string_ensemble_1']]],
      melodia: [['french_horn', true], ['violin', false], ['trumpet', true], ['brass_section', true]],
      ritmo: [['pulso', ['taiko_drum', 'timpani']]],
      topo: [['golpe', ['trombone', 'brass_section']], ['pad', ['choir_aahs']]],
      titulos: ['Hino', 'Marcha', 'Juramento', 'Batalha', 'Saga', 'Coroação'], lugares: ['dos Reis Caídos', 'da Última Muralha', 'do Trono de Ferro', 'das Espadas Partidas', 'do Dragão Adormecido', 'de Mil Estandartes']
    },
    aventura: {
      nome: 'Aventura', modos: ['maior', 'mixolidio', 'dorico'], bpm: [100, 132], comp: [4], ganho: 0.8,
      base: [['baixo', ['contrabass', 'pizzicato_strings', 'acoustic_bass']]],
      harmonia: [['pad', ['string_ensemble_1', 'brass_section']], ['acordes', ['acoustic_guitar_steel', 'acoustic_grand_piano']]],
      movimento: [['ostinato', ['viola', 'cello', 'pizzicato_strings']], ['arpejo', ['orchestral_harp', 'marimba']]],
      melodia: [['flute', false], ['trumpet', true], ['violin', false], ['clarinet', false], ['french_horn', true]],
      ritmo: [['bateria', ['marcha', 'rock']], ['pulso', ['timpani']]],
      topo: [['melodia2', ['piccolo', 'glockenspiel', 'violin']], ['golpe', ['brass_section']]],
      titulos: ['Rumo', 'Jornada', 'Travessia', 'Voo', 'Expedição', 'Partida'], lugares: ['às Ilhas do Sul', 'pelas Montanhas Azuis', 'ao Mapa Perdido', 'sobre as Nuvens', 'do Navio Errante', 'ao Horizonte']
    },
    sombrio: {
      nome: 'Sombrio', modos: ['frigio', 'menor', 'harmonica'], bpm: [48, 76], comp: [4], ganho: 1.1,
      base: [['drone', ['contrabass', 'church_organ', 'bassoon']]],
      harmonia: [['pad', ['pad_8_sweep', 'choir_aahs', 'church_organ', 'synth_choir']]],
      movimento: [['tremolo', ['tremolo_strings']], ['baixo', ['pizzicato_strings']]],
      melodia: [['english_horn', true], ['music_box', false], ['cello', true], ['bassoon', true]],
      ritmo: [['pulso', ['taiko_drum', 'timpani']]],
      topo: [['golpe', ['trombone', 'tuba']], ['pad', ['voice_oohs']]],
      titulos: ['Lamento', 'Vigília', 'Réquiem', 'Sombra', 'Sussurros', 'Ritual'], lugares: ['da Cripta', 'do Poço sem Fundo', 'dos Nomes Ausentes', 'da Casa Vazia', 'sob a Lua Morta', 'do Último Sino']
    },
    alegre: {
      nome: 'Alegre', modos: ['maior', 'lidio', 'mixolidio'], bpm: [100, 136], comp: [4, 3], ganho: 0.95,
      base: [['baixo', ['acoustic_bass', 'pizzicato_strings']]],
      harmonia: [['acordes', ['acoustic_guitar_nylon', 'acoustic_grand_piano', 'electric_piano_1']]],
      movimento: [['arpejo', ['orchestral_harp', 'marimba', 'glockenspiel', 'kalimba']]],
      melodia: [['flute', false], ['clarinet', false], ['whistle', false], ['marimba', false], ['xylophone', false]],
      ritmo: [['bateria', ['suave', 'rock']]],
      topo: [['melodia2', ['violin', 'glockenspiel', 'piccolo']], ['pad', ['string_ensemble_2']]],
      titulos: ['Dança', 'Feira', 'Manhã', 'Festa', 'Piquenique', 'Domingo'], lugares: ['no Vilarejo', 'das Abelhas', 'de Primavera', 'no Jardim', 'da Praça', 'à Beira-Rio']
    },
    misterioso: {
      nome: 'Misterioso', modos: ['harmonica', 'dorico', 'frigio'], bpm: [60, 88], comp: [4], ganho: 1.4,
      base: [['drone', ['contrabass', 'bassoon']], ['baixo', ['pizzicato_strings']]],
      harmonia: [['pad', ['pad_2_warm', 'string_ensemble_2', 'fx_4_atmosphere']]],
      movimento: [['arpejo', ['celesta', 'vibraphone', 'orchestral_harp']]],
      melodia: [['oboe', true], ['clarinet', true], ['flute', true], ['english_horn', true]],
      ritmo: [['pulso', ['timpani', 'woodblock']]],
      topo: [['tremolo', ['tremolo_strings']], ['melodia2', ['celesta', 'glockenspiel']]],
      titulos: ['Enigma', 'Segredo', 'Pista', 'Labirinto', 'Relíquia', 'Cartas'], lugares: ['da Biblioteca Proibida', 'do Relojoeiro', 'da Mansão Hale', 'sob o Assoalho', 'do Mapa Rasgado', 'da Torre Trancada']
    },
    melancolico: {
      nome: 'Melancólico', modos: ['menor', 'dorico'], bpm: [56, 82], comp: [4, 3], ganho: 1.3,
      base: [['baixo', ['cello', 'contrabass']]],
      harmonia: [['arpejo', ['acoustic_grand_piano', 'orchestral_harp']], ['pad', ['string_ensemble_2']]],
      movimento: [['pad', ['string_ensemble_2', 'voice_oohs']]],
      melodia: [['cello', true], ['oboe', true], ['violin', true], ['acoustic_grand_piano', false]],
      ritmo: [['pulso', ['timpani']]],
      topo: [['melodia2', ['flute', 'clarinet']]],
      titulos: ['Carta', 'Saudade', 'Despedida', 'Chuva', 'Retrato', 'Inverno'], lugares: ['a Quem Partiu', 'na Janela', 'de Setembro', 'da Estação Vazia', 'em Preto e Branco', 'que Não Voltou']
    },
    calmo: {
      nome: 'Calmo', modos: ['maior', 'lidio', 'pentatonica'], bpm: [56, 78], comp: [4], ganho: 1.45,
      base: [['drone', ['pad_1_new_age', 'cello']]],
      harmonia: [['pad', ['pad_7_halo', 'pad_1_new_age', 'string_ensemble_2', 'pad_2_warm']]],
      movimento: [['arpejo', ['orchestral_harp', 'kalimba', 'acoustic_grand_piano', 'vibraphone']]],
      melodia: [['acoustic_grand_piano', false], ['flute', true], ['pan_flute', true], ['ocarina', true]],
      ritmo: [['baixo', ['acoustic_bass', 'cello']]],
      topo: [['melodia2', ['celesta', 'fx_3_crystal', 'glockenspiel']], ['pad', ['voice_oohs']]],
      titulos: ['Respiro', 'Maré', 'Brisa', 'Clareira', 'Nuvens', 'Remanso'], lugares: ['do Fim de Tarde', 'Lenta', 'entre os Pinheiros', 'de Algodão', 'na Varanda', 'do Lago Parado']
    },
    oriental: {
      nome: 'Oriental', modos: ['japones', 'hijaz', 'pentatonica'], bpm: [64, 104], comp: [4], ganho: 1,
      base: [['drone', ['contrabass', 'cello']], ['baixo', ['shamisen']]],
      harmonia: [['pad', ['string_ensemble_2', 'pad_2_warm']], ['arpejo', ['koto', 'dulcimer']]],
      movimento: [['arpejo', ['koto', 'shamisen', 'sitar', 'dulcimer']]],
      melodia: [['shakuhachi', true], ['pan_flute', true], ['sitar', false], ['flute', true]],
      ritmo: [['pulso', ['taiko_drum', 'melodic_tom']]],
      topo: [['melodia2', ['koto', 'celesta']], ['pad', ['voice_oohs']]],
      titulos: ['Jardim', 'Templo', 'Caravana', 'Lanterna', 'Areias', 'Neblina'], lugares: ['das Cerejeiras', 'da Montanha Silenciosa', 'do Sol Poente', 'de Papel', 'do Oásis', 'do Rio de Jade']
    },
    scifi: {
      nome: 'Ficção científica', modos: ['menor', 'lidio', 'frigio', 'dorico'], bpm: [88, 128], comp: [4], ganho: 0.9,
      base: [['baixo', ['synth_bass_1', 'electric_bass_finger']]],
      harmonia: [['pad', ['pad_3_polysynth', 'synth_strings_1', 'fx_4_atmosphere', 'pad_8_sweep']]],
      movimento: [['arpejo', ['fx_3_crystal', 'electric_piano_1', 'lead_1_square']], ['ostinato', ['synth_bass_1']]],
      melodia: [['lead_2_sawtooth', false], ['lead_1_square', false], ['synth_choir', true], ['electric_guitar_clean', false]],
      ritmo: [['bateria', ['eletro']]],
      topo: [['pad', ['synth_choir']], ['melodia2', ['fx_3_crystal', 'vibraphone']]],
      titulos: ['Órbita', 'Sinal', 'Protocolo', 'Neon', 'Hiperespaço', 'Estação'], lugares: ['de Saturno', 'Perdido', '7', 'na Chuva', 'Além da Nebulosa', 'Fantasma']
    },
    medieval: {
      nome: 'Medieval', modos: ['mixolidio', 'dorico', 'maior'], bpm: [92, 124], comp: [3, 4], ganho: 0.9,
      base: [['drone', ['bagpipe', 'cello']], ['baixo', ['pizzicato_strings', 'acoustic_bass']]],
      harmonia: [['acordes', ['acoustic_guitar_nylon', 'harpsichord', 'dulcimer']]],
      movimento: [['arpejo', ['orchestral_harp', 'dulcimer']]],
      melodia: [['fiddle', false], ['recorder', false], ['bagpipe', true], ['whistle', false]],
      ritmo: [['pulso', ['taiko_drum', 'melodic_tom']]],
      topo: [['melodia2', ['flute', 'recorder']], ['pad', ['voice_oohs']]],
      titulos: ['Balada', 'Taverna', 'Mercado', 'Festim', 'Torneio', 'Estalagem'], lugares: ['do Bardo Bêbado', 'do Javali Dourado', 'da Colheita', 'do Rei Mendigo', 'de São Jorge', 'da Estrada Real']
    }
  };
  const HUMOR_IDS = Object.keys(HUMORES);
  const OSTINATOS = [[0, 0, 1, 0, 2, 0, 1, 0], [0, 2, 1, 2, 0, 2, 1, 2], [0, 0, 2, 0, 0, 0, 1, 0], [0, 1, 2, 1, 0, 1, 2, 1], [2, 1, 2, 1, 2, 1, 2, 1], [0, -1, 0, 2, -1, 2, 1, -1]];
  const RITMOS_BAIXO = [[0, 2], [0, 2.5], [0, 1, 2, 3], [0, 1.5, 2], [0], [0, 1.75]];
  const RITMOS_PULSO = [[0, 2], [0, 1.5, 3], [0, 1, 2, 2.5, 3], [0, 3], [0]];
  const RITMOS_ACORDES = [[0, 1.5, 2.5], [0, 1, 2, 3], [0, 0.5, 1.5, 2, 3], [0, 2]];
  const OIT = { drone: -2, baixo: -2, pad: 0, acordes: -1, ostinato: -1, arpejo: 0, melodia: 0, melodia2: 1, pulso: -1, golpe: -1, tremolo: 1 };

  function compor(semente, humorId) {
    semente = (semente >>> 0) || ((Math.random() * 4294967295) >>> 0) || 1;
    const r = rng(semente, 4242), pega = l => l[Math.floor(r() * l.length)], entre = (a, b) => Math.round(a + r() * (b - a));
    const hid = HUMORES[humorId] ? humorId : pega(HUMOR_IDS), H = HUMORES[hid];
    const modo = pega(H.modos), comp = pega(H.comp), bpm = entre(H.bpm[0], H.bpm[1]);
    const prog = pega(PROG[modo] || PROG.menor).slice();
    const camadas = [], usados = new Set();
    const novo = l => { const x = l.filter(i => !usados.has(i)); const i = pega(x.length ? x : l); usados.add(i); return i; };
    const papel = (tipo, inst, de, extra = {}) => {
      const c = { tipo: tipo === 'melodia2' ? 'melodia' : tipo, inst, oit: OIT[tipo] != null ? OIT[tipo] : 0, de: Math.round(de * 100) / 100, vol: 0.5, ...extra };
      if (c.tipo === 'pad') c.vol = 0.45;
      if (c.tipo === 'drone') c.vol = 0.55;
      if (c.tipo === 'baixo') { c.ritmo = pega(RITMOS_BAIXO).filter(b => b < comp); c.vol = 0.6; }
      if (c.tipo === 'ostinato') { c.padrao = pega(OSTINATOS).slice(0, comp === 3 ? 6 : 8); c.curto = r() < 0.6; c.vol = 0.6; }
      if (c.tipo === 'arpejo') { c.div = 2; c.vol = 0.5; if (r() < 0.3) c.esparso = 0.5; }
      if (c.tipo === 'acordes') { c.ritmo = comp === 3 ? [0, 1, 2] : pega(RITMOS_ACORDES); c.vol = 0.55; }
      if (c.tipo === 'pulso') { c.ritmo = comp === 3 ? [0, 1, 2] : pega(RITMOS_PULSO); c.vol = 0.6; }
      if (c.tipo === 'melodia') { c.dens = 0.4 + r() * 0.45; c.vol = tipo === 'melodia2' ? 0.4 : 0.5; }
      if (c.tipo === 'golpe') c.vol = 0.5;
      if (c.tipo === 'tremolo') c.vol = 0.35;
      if (c.tipo === 'bateria') { c.estilo = comp === 3 ? 'valsa' : inst; delete c.inst; c.vol = 0.5; }
      if (modo === 'frigio' || modo === 'hijaz') { if (c.tipo === 'drone' && r() < 0.4) c.cluster = true; }
      if (c.tipo === 'drone' && r() < 0.5) c.quinta = true;
      camadas.push(c);
    };
    const escolhe = (lista, de) => { const [tipo, op] = pega(lista); if (tipo === 'bateria') papel('bateria', pega(op), de); else papel(tipo, novo(op), de); };
    escolhe(H.base, 0);
    escolhe(H.harmonia, r() < 0.5 ? 0 : 0.1);
    escolhe(H.movimento, 0.22 + r() * 0.2);
    const [mInst, longa] = pega(H.melodia); usados.add(mInst); papel('melodia', mInst, 0.3 + r() * 0.2, { longa });
    escolhe(H.ritmo, 0.5 + r() * 0.15);
    escolhe(H.topo, 0.75 + r() * 0.12);
    if (r() < 0.5) { const [mi2, lg2] = pega(H.melodia.filter(x => x[0] !== mInst)); papel('melodia', mi2, 0.86 + r() * 0.08, { longa: lg2, dens: 0.35 }); }
    const nome = pega(H.titulos) + ' ' + pega(H.lugares);
    return {
      id: 'c' + semente.toString(36), nome, desc: H.nome,
      humor: hid, semente, raiz: 45 + Math.floor(r() * 10), modo, bpm, comp, prog, porAcorde: r() < 0.6 ? 2 : 1, ganho: H.ganho, camadas, composta: true
    };
  }
  // descrição bonitinha: "Épico · Ré menor · 84 bpm"
  function resumo(m) {
    const h = m.humor && HUMORES[m.humor] ? HUMORES[m.humor].nome : null;
    return [h || m.desc, OV.NOTAS[m.raiz % 12] + ' ' + (OV.NOMES_MODO[m.modo] || m.modo), Math.round(m.bpm) + ' bpm' + (m.comp === 3 ? ' · 3/4' : '')].filter(Boolean).join(' · ');
  }
  return { BIBLIOTECA, HUMORES, HUMOR_IDS, compor, resumo };
})();
if (typeof module !== 'undefined') module.exports = COMPOSITOR;
