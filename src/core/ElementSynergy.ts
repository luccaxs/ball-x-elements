import { ElementId, HeroClassId, OffhandKind, OwnedItem } from './types';
import { SynergyFxStyle } from './SpellSystem';

export type SynergyProcKind =
  | 'thermal_burst'
  | 'chain_arc'
  | 'frost_bind'
  | 'vampiric_curse'
  | 'runic_aegis'
  | 'solar_nova';

export type SynergySkillStyle =
  | 'geyser_ring'
  | 'magma_meteor'
  | 'fire_tornado'
  | 'plasma_beam'
  | 'storm_deluge'
  | 'blizzard_spiral'
  | 'crystal_prison'
  | 'eclipse_judgment'
  | 'plague_vortex'
  | 'magnetic_collapse'
  | 'abyssal_pyre'
  | 'phoenix_nova';

export interface SynergyTransformedSlot {
  id: string;
  name: string;
  shortName: string;
  cooldown: number;
  description: string;
  fxStyle: SynergyFxStyle;
}

export interface ElementSynergyDef {
  id: string;
  isPureResonance: boolean;
  elements: [ElementId, ElementId];
  name: string;
  shortName: string;
  color: string;
  secondaryColor: string;
  subAbilityName: string;
  subAbilityDesc: string;
  procKind: SynergyProcKind;
  fxStyle: SynergyFxStyle;
  bonusDamageMult: number;
  bonusCastSpeed: number;
  bonusCrit: number;
  bonusShield?: number;
  bonusLifesteal?: number;
  bonusExtraProjectiles?: number;
  /** Rework Sinergia: transforma as 3 habilidades ativas [1], [2] e [3]! */
  slot1Skill?: SynergyTransformedSlot;
  slot2Skill?: SynergyTransformedSlot;
  fusedSkill: {
    id: string;
    name: string;
    shortName: string;
    cooldown: number;
    description: string;
    style: SynergySkillStyle;
  };
}

export function getSynergyFxForStyle(style: SynergySkillStyle): SynergyFxStyle {
  switch (style) {
    case 'geyser_ring':
    case 'storm_deluge':
      return 'steam_crest';
    case 'magma_meteor':
    case 'fire_tornado':
    case 'phoenix_nova':
      return 'magma_core';
    case 'plasma_beam':
    case 'magnetic_collapse':
      return 'plasma_spear';
    case 'blizzard_spiral':
    case 'crystal_prison':
      return 'frost_star';
    case 'eclipse_judgment':
    case 'abyssal_pyre':
      return 'eclipse_crescent';
    case 'plague_vortex':
    default:
      return 'toxic_vortex';
  }
}

function buildSynergySlot1(spec: PairSpec, fxStyle: SynergyFxStyle): SynergyTransformedSlot {
  const byFx: Record<SynergyFxStyle, { prefix: string; desc: string }> = {
    steam_crest: {
      prefix: 'Rajada de',
      desc: `Dispara ondas fundidas de ${spec.name} que empurram e aplicam ambos os elementos.`,
    },
    magma_core: {
      prefix: 'Núcleo de',
      desc: `Lança esferas vulcânicas de ${spec.name} com explosão dupla em área.`,
    },
    plasma_spear: {
      prefix: 'Lança de',
      desc: `Dispara lança energética de ${spec.name} com arco elétrico perfurante.`,
    },
    frost_star: {
      prefix: 'Estrela de',
      desc: `Arremessa estrelas cristalinas de ${spec.name} que congelam e ricocheteiam.`,
    },
    eclipse_crescent: {
      prefix: 'Crescente de',
      desc: `Corte crescente bicolor de ${spec.name} com projétil sombrio que drena vida.`,
    },
    toxic_vortex: {
      prefix: 'Espiral de',
      desc: `Dispara vórtices corrosivos de ${spec.name} que dissolvem escudos e envenenam.`,
    },
  };
  const cfg = byFx[fxStyle];
  const baseShort = spec.shortName.length <= 8 ? spec.shortName : `${spec.shortName.slice(0, 6)}.`;
  return {
    id: `syn1_${spec.id}`,
    name: `${cfg.prefix} ${spec.shortName}`,
    shortName: `${baseShort} I`,
    cooldown: 6.0,
    description: `[SINERGIA ${spec.name}] ${cfg.desc}`,
    fxStyle,
  };
}

function buildSynergySlot2(spec: PairSpec, fxStyle: SynergyFxStyle): SynergyTransformedSlot {
  const byProc: Record<SynergyProcKind, { prefix: string; desc: string }> = {
    thermal_burst: {
      prefix: 'Pulso de',
      desc: `Anel explosivo de ${spec.name} que repele hordas, acelera e gera escudo ígneo.`,
    },
    chain_arc: {
      prefix: 'Sobrecarga de',
      desc: `Aceleração voltaica de ${spec.name} + descarga em anel e carga do Supremo.`,
    },
    frost_bind: {
      prefix: 'Véu de',
      desc: `Barreira cristalina de ${spec.name} que congela inimigos próximos e purifica debuffs.`,
    },
    vampiric_curse: {
      prefix: 'Pacto de',
      desc: `Pulso vampírico de ${spec.name} que drena inimigos ao redor e cura o conjurador.`,
    },
    runic_aegis: {
      prefix: 'Égide de',
      desc: `Escudo massivo de ${spec.name} + 2 orbes orbitais protetores por 3.5s.`,
    },
    solar_nova: {
      prefix: 'Aura de',
      desc: `Cura 14% HP, purifica debuffs e dispara onda radiante de ${spec.name}.`,
    },
  };
  const cfg = byProc[spec.procKind];
  const baseShort = spec.shortName.length <= 8 ? spec.shortName : `${spec.shortName.slice(0, 6)}.`;
  return {
    id: `syn2_${spec.id}`,
    name: `${cfg.prefix} ${spec.shortName}`,
    shortName: `${baseShort} II`,
    cooldown: 10.2,
    description: `[SINERGIA ${spec.name}] ${cfg.desc}`,
    fxStyle,
  };
}

function pairKey(a: ElementId, b: ElementId): string {
  return a < b ? `${a}+${b}` : `${b}+${a}`;
}

interface PairSpec {
  id: string;
  name: string;
  shortName: string;
  color: string;
  secondaryColor: string;
  subAbilityName: string;
  subAbilityDesc: string;
  procKind: SynergyProcKind;
  skillName: string;
  skillShort: string;
  skillDesc: string;
  skillStyle: SynergySkillStyle;
}

const PAIR_MAP: Record<string, PairSpec> = {
  // === COMBINAÇÕES ICÔNICAS (TODAS AS 28 COMBINAÇÕES DOS 8 ELEMENTOS) ===
  [pairKey('fogo', 'agua')]: {
    id: 'vapor',
    name: 'Vapor Escaldante',
    shortName: 'Vapor',
    color: '#ff944d',
    secondaryColor: '#6be3ff',
    subAbilityName: 'Névoa Escaldante',
    subAbilityDesc: 'A cada 3 acertos, libera explosão de vapor fervente em área.',
    procKind: 'thermal_burst',
    skillName: 'Gêiser Escaldante',
    skillShort: 'Gêiser',
    skillDesc: 'Erupção de vapor em anel duplo que queima e empurra inimigos.',
    skillStyle: 'geyser_ring',
  },
  [pairKey('fogo', 'terra')]: {
    id: 'magma',
    name: 'Magma Vulcânico',
    shortName: 'Magma',
    color: '#ff5233',
    secondaryColor: '#e4a672',
    subAbilityName: 'Crosta de Lava',
    subAbilityDesc: 'Concede escudo ígneo periódico e incinera inimigos próximos.',
    procKind: 'runic_aegis',
    skillName: 'Erupção de Magma',
    skillShort: 'Magma',
    skillDesc: 'Invoca meteoros vulcânicos e abre cratera de magma incandescente.',
    skillStyle: 'magma_meteor',
  },
  [pairKey('fogo', 'vento')]: {
    id: 'incendio',
    name: 'Tormenta Ígnea',
    shortName: 'Incêndio',
    color: '#ff7b29',
    secondaryColor: '#82f078',
    subAbilityName: 'Brasas Cortantes',
    subAbilityDesc: 'Explosões flamejantes rápidas que aceleram a cadência.',
    procKind: 'thermal_burst',
    skillName: 'Tornado de Chamas',
    skillShort: 'Tornado',
    skillDesc: 'Vórtice flamejante que puxa inimigos e dispara lâminas de fogo.',
    skillStyle: 'fire_tornado',
  },
  [pairKey('fogo', 'raio')]: {
    id: 'plasma',
    name: 'Plasma Celestial',
    shortName: 'Plasma',
    color: '#ff4f7b',
    secondaryColor: '#fee761',
    subAbilityName: 'Arco de Plasma',
    subAbilityDesc: 'Dispara raios de plasma saltando para inimigos próximos.',
    procKind: 'chain_arc',
    skillName: 'Ruptura de Plasma',
    skillShort: 'Plasma',
    skillDesc: 'Feixe superaquecido de plasma + 3 descargas voltaicas em cadeia.',
    skillStyle: 'plasma_beam',
  },
  [pairKey('fogo', 'luz')]: {
    id: 'fenix',
    name: 'Chama da Fênix',
    shortName: 'Fênix',
    color: '#ffaa3b',
    secondaryColor: '#fff4b8',
    subAbilityName: 'Renascimento Solar',
    subAbilityDesc: 'Restaura vida periodicamente com pulso radiante ao redor.',
    procKind: 'solar_nova',
    skillName: 'Supernova da Fênix',
    skillShort: 'Fênix',
    skillDesc: 'Cura 12% HP e dispara leque radiante de chamas solares.',
    skillStyle: 'phoenix_nova',
  },
  [pairKey('fogo', 'sombra')]: {
    id: 'chama_negra',
    name: 'Chamas Negras',
    shortName: 'Abismo',
    color: '#d93654',
    secondaryColor: '#b567d4',
    subAbilityName: 'Cinzas Amaldiçoadas',
    subAbilityDesc: 'Drena vida dos inimigos queimados por fogo sombrio.',
    procKind: 'vampiric_curse',
    skillName: 'Pira do Abismo',
    skillShort: 'Pira',
    skillDesc: 'Cria singularidade flamejante que puxa, queima e drena vida.',
    skillStyle: 'abyssal_pyre',
  },
  [pairKey('fogo', 'veneno')]: {
    id: 'combustao',
    name: 'Combustão Tóxica',
    shortName: 'Gás',
    color: '#ff6e30',
    secondaryColor: '#a7f070',
    subAbilityName: 'Detonação Ácida',
    subAbilityDesc: 'Explode vapores corrosivos causando dano em área.',
    procKind: 'thermal_burst',
    skillName: 'Chuva de Enxofre',
    skillShort: 'Enxofre',
    skillDesc: 'Bombardeia a arena com poças flamejantes e corrosivas.',
    skillStyle: 'magma_meteor',
  },
  [pairKey('agua', 'terra')]: {
    id: 'cristal',
    name: 'Cristal Abissal',
    shortName: 'Cristal',
    color: '#38c8f5',
    secondaryColor: '#e4a672',
    subAbilityName: 'Égide Cristalina',
    subAbilityDesc: 'Gera escudo rúnico periódico e reflete estilhaços.',
    procKind: 'runic_aegis',
    skillName: 'Prisão de Cristal',
    skillShort: 'Cristal',
    skillDesc: 'Ergue barreira cristalina e lança 5 estilhaços perfurantes.',
    skillStyle: 'crystal_prison',
  },
  [pairKey('agua', 'vento')]: {
    id: 'nevasca',
    name: 'Nevasca Ártica',
    shortName: 'Nevasca',
    color: '#6be3ff',
    secondaryColor: '#a7f0c8',
    subAbilityName: 'Brisa Glacial',
    subAbilityDesc: 'Congela alvos periodicamente com estilhaços de gelo.',
    procKind: 'frost_bind',
    skillName: 'Tempestade Glacial',
    skillShort: 'Nevasca',
    skillDesc: 'Espiral de 5 lanças de gelo que congelam todos os atingidos.',
    skillStyle: 'blizzard_spiral',
  },
  [pairKey('agua', 'raio')]: {
    id: 'tempestade',
    name: 'Tormenta Elétrica',
    shortName: 'Tormenta',
    color: '#2ca9ff',
    secondaryColor: '#fee761',
    subAbilityName: 'Condutividade',
    subAbilityDesc: 'Relâmpagos saltam entre inimigos encharcados.',
    procKind: 'chain_arc',
    skillName: 'Dilúvio Voltaico',
    skillShort: 'Dilúvio',
    skillDesc: 'Onda condutora seguida de 3 raios em cadeia de alta voltagem.',
    skillStyle: 'storm_deluge',
  },
  [pairKey('agua', 'luz')]: {
    id: 'aurora',
    name: 'Aurora Boreal',
    shortName: 'Aurora',
    color: '#5ce1ff',
    secondaryColor: '#fff2b2',
    subAbilityName: 'Véu da Aurora',
    subAbilityDesc: 'Pulso curativo periódico que purifica e fortalece.',
    procKind: 'solar_nova',
    skillName: 'Catarata Prismática',
    skillShort: 'Aurora',
    skillDesc: 'Cura o conjurador e dispara feixes aquáticos prismáticos.',
    skillStyle: 'phoenix_nova',
  },
  [pairKey('agua', 'sombra')]: {
    id: 'mar_abissal',
    name: 'Maré Abissal',
    shortName: 'Abissal',
    color: '#2c7ce0',
    secondaryColor: '#b567d4',
    subAbilityName: 'Correntes Sombrias',
    subAbilityDesc: 'Drena vitalidade e congela parcialmente os inimigos.',
    procKind: 'vampiric_curse',
    skillName: 'Redemoinho Abissal',
    skillShort: 'Abissal',
    skillDesc: 'Vórtice profundo que puxa, congela e drena inimigos.',
    skillStyle: 'plague_vortex',
  },
  [pairKey('agua', 'veneno')]: {
    id: 'pantano',
    name: 'Pântano Tóxico',
    shortName: 'Pântano',
    color: '#34b8a8',
    secondaryColor: '#88e65a',
    subAbilityName: 'Águas Turvas',
    subAbilityDesc: 'Retarda e corrói armaduras com ácido gelado.',
    procKind: 'frost_bind',
    skillName: 'Maré Corrosiva',
    skillShort: 'Corrosão',
    skillDesc: 'Onda tóxica dupla que cria poças ácidas persistentes.',
    skillStyle: 'geyser_ring',
  },
  [pairKey('terra', 'vento')]: {
    id: 'areia',
    name: 'Tempestade de Areia',
    shortName: 'Areia',
    color: '#e4b368',
    secondaryColor: '#88e090',
    subAbilityName: 'Escudo de Dunas',
    subAbilityDesc: 'Cria barreira de areia e acelera lâminas cortantes.',
    procKind: 'runic_aegis',
    skillName: 'Ciclone de Areia',
    skillShort: 'Ciclone',
    skillDesc: 'Tornado abrasivo que puxa inimigos e dispara fragmentos.',
    skillStyle: 'fire_tornado',
  },
  [pairKey('terra', 'raio')]: {
    id: 'magnetismo',
    name: 'Magnetismo Rúnico',
    shortName: 'Magno',
    color: '#d99a4e',
    secondaryColor: '#fee761',
    subAbilityName: 'Pulso Magnético',
    subAbilityDesc: 'Arcos magnéticos saltam entre alvos blindados.',
    procKind: 'chain_arc',
    skillName: 'Colapso Magnético',
    skillShort: 'Colapso',
    skillDesc: 'Atrai todos os inimigos ao centro e detona descarga elétrica.',
    skillStyle: 'magnetic_collapse',
  },
  [pairKey('terra', 'luz')]: {
    id: 'bastiao_dourado',
    name: 'Bastião Dourado',
    shortName: 'Ouro',
    color: '#e8b85a',
    secondaryColor: '#ffffff',
    subAbilityName: 'Armadura Sagrada',
    subAbilityDesc: 'Gera escudo dourado constante e contra-ataque de luz.',
    procKind: 'runic_aegis',
    skillName: 'Égide Dourada',
    skillShort: 'Égide',
    skillDesc: 'Escudo massivo + 5 lanças douradas em formação.',
    skillStyle: 'crystal_prison',
  },
  [pairKey('terra', 'sombra')]: {
    id: 'obsidiana',
    name: 'Obsidiana Maldita',
    shortName: 'Obsidiana',
    color: '#8f6b58',
    secondaryColor: '#b567d4',
    subAbilityName: 'Espinhos de Obsidiana',
    subAbilityDesc: 'Escudo sombrio que drena vida ao impactar.',
    procKind: 'vampiric_curse',
    skillName: 'Lança de Obsidiana',
    skillShort: 'Obsidiana',
    skillDesc: 'Dispara 4 estilhaços de obsidiana + zona gravitacional.',
    skillStyle: 'abyssal_pyre',
  },
  [pairKey('terra', 'veneno')]: {
    id: 'esporo',
    name: 'Esporos de Pedra',
    shortName: 'Esporos',
    color: '#a88c52',
    secondaryColor: '#a7f070',
    subAbilityName: 'Raízes Tóxicas',
    subAbilityDesc: 'Enraíza e envenena inimigos periodicamente.',
    procKind: 'frost_bind',
    skillName: 'Jardim Venenoso',
    skillShort: 'Esporos',
    skillDesc: 'Abre poças de esporos e dispara fragmentos corrosivos.',
    skillStyle: 'plague_vortex',
  },
  [pairKey('vento', 'raio')]: {
    id: 'furacao',
    name: 'Furacão Voltaico',
    shortName: 'Furacão',
    color: '#7cf0a8',
    secondaryColor: '#fee761',
    subAbilityName: 'Vendaval Elétrico',
    subAbilityDesc: 'Arcos elétricos rápidos impulsionados pelo vento.',
    procKind: 'chain_arc',
    skillName: 'Olho do Furacão',
    skillShort: 'Furacão',
    skillDesc: 'Vórtice veloz que atrai inimigos e dispara 3 relâmpagos.',
    skillStyle: 'storm_deluge',
  },
  [pairKey('vento', 'luz')]: {
    id: 'serafim',
    name: 'Asas do Serafim',
    shortName: 'Serafim',
    color: '#8ff5b8',
    secondaryColor: '#fff4b8',
    subAbilityName: 'Brisa Sagrada',
    subAbilityDesc: 'Cura periódica e impulso de velocidade radiante.',
    procKind: 'solar_nova',
    skillName: 'Rajada Seráfica',
    skillShort: 'Serafim',
    skillDesc: 'Dispara lâminas solares velozes e restaura vitalidade.',
    skillStyle: 'phoenix_nova',
  },
  [pairKey('vento', 'sombra')]: {
    id: 'espectro',
    name: 'Vendaval Espectral',
    shortName: 'Espectro',
    color: '#5ec99a',
    secondaryColor: '#c47cf0',
    subAbilityName: 'Corte Fantasma',
    subAbilityDesc: 'Lâminas espectrais drenam vida ao perfurar.',
    procKind: 'vampiric_curse',
    skillName: 'Tempestade Espectral',
    skillShort: 'Espectro',
    skillDesc: 'Vórtice sombrio com lâminas teleguiadas que drenam HP.',
    skillStyle: 'fire_tornado',
  },
  [pairKey('vento', 'veneno')]: {
    id: 'miasma',
    name: 'Miasma Cortante',
    shortName: 'Miasma',
    color: '#63d970',
    secondaryColor: '#b9ff70',
    subAbilityName: 'Brisa Venenosa',
    subAbilityDesc: 'Explosão tóxica rápida ao atingir inimigos.',
    procKind: 'thermal_burst',
    skillName: 'Ciclone de Miasma',
    skillShort: 'Miasma',
    skillDesc: 'Puxa inimigos para nuvem ácida giratória.',
    skillStyle: 'plague_vortex',
  },
  [pairKey('raio', 'luz')]: {
    id: 'pulsar',
    name: 'Pulsar Estelar',
    shortName: 'Pulsar',
    color: '#fee761',
    secondaryColor: '#ffffff',
    subAbilityName: 'Sobrecarga Estelar',
    subAbilityDesc: 'Raios de luz saltam com altíssima chance crítica.',
    procKind: 'chain_arc',
    skillName: 'Juízo Estelar',
    skillShort: 'Pulsar',
    skillDesc: 'Feixe estelar perfurante + relâmpagos dourados em cadeia.',
    skillStyle: 'plasma_beam',
  },
  [pairKey('raio', 'sombra')]: {
    id: 'trovao_negro',
    name: 'Trovão do Vazio',
    shortName: 'Vazio',
    color: '#c978ff',
    secondaryColor: '#fee761',
    subAbilityName: 'Descarga Abissal',
    subAbilityDesc: 'Relâmpagos sombrios saltam e drenam vida.',
    procKind: 'chain_arc',
    skillName: 'Ruptura do Vazio',
    skillShort: 'Ruptura',
    skillDesc: 'Colapso gravitacional seguido de raios violáceos.',
    skillStyle: 'magnetic_collapse',
  },
  [pairKey('raio', 'veneno')]: {
    id: 'biochoque',
    name: 'Biochoque Ácido',
    shortName: 'Biochoque',
    color: '#d9f052',
    secondaryColor: '#63e05c',
    subAbilityName: 'Neurotoxina',
    subAbilityDesc: 'Paralisa brevemente com descargas corrosivas.',
    procKind: 'frost_bind',
    skillName: 'Descarga Corrosiva',
    skillShort: 'Biochoque',
    skillDesc: '3 raios ácidos em cadeia que criam poças tóxicas.',
    skillStyle: 'storm_deluge',
  },
  [pairKey('luz', 'sombra')]: {
    id: 'eclipse',
    name: 'Eclipse Crepuscular',
    shortName: 'Eclipse',
    color: '#ffe285',
    secondaryColor: '#b567d4',
    subAbilityName: 'Dualidade Cósmica',
    subAbilityDesc: 'Alterna cura radiante e dreno sombrio em pulso duplo.',
    procKind: 'solar_nova',
    skillName: 'Juízo do Eclipse',
    skillShort: 'Eclipse',
    skillDesc: 'Singularidade sombria cruzada por feixes solares gêmeos.',
    skillStyle: 'eclipse_judgment',
  },
  [pairKey('luz', 'veneno')]: {
    id: 'alquimia',
    name: 'Alquimia Radiante',
    shortName: 'Alquimia',
    color: '#ffe278',
    secondaryColor: '#8ef068',
    subAbilityName: 'Elixir Solar',
    subAbilityDesc: 'Converte toxinas em cura e explosões purificadoras.',
    procKind: 'solar_nova',
    skillName: 'Transmutação Solar',
    skillShort: 'Elixir',
    skillDesc: 'Cura 12% HP e dispara bombas alquímicas radiantes.',
    skillStyle: 'phoenix_nova',
  },
  [pairKey('sombra', 'veneno')]: {
    id: 'praga',
    name: 'Praga Abissal',
    shortName: 'Praga',
    color: '#b567d4',
    secondaryColor: '#76e85a',
    subAbilityName: 'Necrose Vital',
    subAbilityDesc: 'Veneno abissal drena vida continuamente dos alvos.',
    procKind: 'vampiric_curse',
    skillName: 'Miasma da Peste',
    skillShort: 'Peste',
    skillDesc: 'Vórtice necrótico que puxa, envenena e drena inimigos.',
    skillStyle: 'plague_vortex',
  },
};

export function resolveElementSynergy(
  weaponEl: ElementId,
  grimoireEl?: ElementId | null
): ElementSynergyDef | null {
  if (!grimoireEl) return null;

  if (weaponEl === grimoireEl) {
    const pureNames: Record<ElementId, [string, string, string]> = {
      fogo: ['Chama Suprema', '#ff5e3a', '#ffe07d'],
      agua: ['Maré Suprema', '#1ea8ff', '#9ef5ff'],
      terra: ['Rocha Suprema', '#d99352', '#ffe0b3'],
      vento: ['Vendaval Supremo', '#4cd97b', '#c8ff9e'],
      raio: ['Tempestade Suprema', '#fee761', '#ffffff'],
      luz: ['Radiância Suprema', '#ffe485', '#ffffff'],
      sombra: ['Abismo Supremo', '#b567d4', '#f2b8ff'],
      veneno: ['Peste Suprema', '#7be858', '#d6ff9e'],
    };
    const [nm, c1, c2] = pureNames[weaponEl];
    return {
      id: `pure_${weaponEl}`,
      isPureResonance: true,
      elements: [weaponEl, grimoireEl],
      name: nm,
      shortName: 'Puro',
      color: c1,
      secondaryColor: c2,
      subAbilityName: 'Ressonância Pura',
      subAbilityDesc: '+14% Dano Elemental e +8% Vel. Conjuração (mesmo elemento).',
      procKind: 'thermal_burst',
      fxStyle: 'magma_core',
      bonusDamageMult: 0.14,
      bonusCastSpeed: 0.08,
      bonusCrit: 0.03,
      fusedSkill: {
        id: `sk3_${weaponEl}`,
        name: `Fúria de ${nm}`,
        shortName: 'Suprema',
        cooldown: 13.5,
        description: 'Versão amplificada da habilidade assinatura do seu elemento.',
        style: 'geyser_ring',
      },
    };
  }

  const spec = PAIR_MAP[pairKey(weaponEl, grimoireEl)];
  if (!spec) return null;
  const fxStyle = getSynergyFxForStyle(spec.skillStyle);

  return {
    id: spec.id,
    isPureResonance: false,
    elements: [weaponEl, grimoireEl],
    name: spec.name,
    shortName: spec.shortName,
    color: spec.color,
    secondaryColor: spec.secondaryColor,
    subAbilityName: spec.subAbilityName,
    subAbilityDesc: spec.subAbilityDesc,
    procKind: spec.procKind,
    fxStyle,
    bonusDamageMult: 0.1,
    bonusCastSpeed: 0.05,
    bonusCrit: 0.05,
    slot1Skill: buildSynergySlot1(spec, fxStyle),
    slot2Skill: buildSynergySlot2(spec, fxStyle),
    fusedSkill: {
      id: `syn_${spec.id}`,
      name: spec.skillName,
      shortName: spec.skillShort,
      cooldown: 13.5,
      description: spec.skillDesc,
      style: spec.skillStyle,
    },
  };
}

/**
 * Resolve a Sinergia ativa conforme a Classe do Jogador:
 * - Conjurador: Arma Elemental + Grimório Elemental (28 Elementos Híbridos!)
 * - Guerreiro: Espada/Machado + Escudo (Guardião da Égide) OU Espada Secundária (Fúria das Duas Lâminas)
 * - Atirador: Arco/Besta + Aljava (Rajada Infinita) OU Luneta (Atirador de Elite)
 * - Assassino: Adaga/Garra + Adaga Secundária (Lâminas Gêmeas) OU Frasco de Veneno (Ceifador Tóxico)
 */
export function resolveClassSynergy(
  heroClass: HeroClassId,
  weapon: OwnedItem | null,
  offhand: OwnedItem | null
): ElementSynergyDef | null {
  const wEl: ElementId = weapon?.element ?? 'fogo';
  if (heroClass === 'conjurador') {
    return resolveElementSynergy(wEl, offhand?.element ?? null);
  }
  if (!offhand) return null;
  const oKind: OffhandKind = offhand.offhandKind ?? 'grimorio';
  const oEl: ElementId = offhand.element ?? wEl;
  const elSyn = resolveElementSynergy(wEl, oEl);
  const synCol1 = elSyn?.color;
  const synCol2 = elSyn?.secondaryColor;
  const synFx = elSyn?.fxStyle;
  const elTag = elSyn && !elSyn.isPureResonance ? ` · ${elSyn.shortName}` : '';

  if (heroClass === 'guerreiro') {
    if (oKind === 'escudo') {
      return {
        id: 'war_shield',
        isPureResonance: false,
        elements: [wEl, oEl],
        name: `Guardião da Égide${elTag}`,
        shortName: elSyn && !elSyn.isPureResonance ? `Égide ${elSyn.shortName}` : 'Égide',
        color: synCol1 ?? '#63d2ff',
        secondaryColor: synCol2 ?? '#e8cfa0',
        subAbilityName: 'Contra-Golpe do Escudo',
        subAbilityDesc: '+35 Escudo · Modifica as 3 skills com a fusão elemental da Arma + Escudo.',
        procKind: 'runic_aegis',
        fxStyle: synFx ?? 'frost_star',
        bonusDamageMult: 0.06,
        bonusCastSpeed: 0,
        bonusCrit: 0.02,
        bonusShield: 35,
        fusedSkill: {
          id: 'cls_war_sh_3',
          name: 'Julgamento da Égide',
          shortName: 'Égide',
          cooldown: 13.0,
          description: 'Invoca 3 Escudos Rúnicos orbitais + Pilar elemental de impacto.',
          style: 'crystal_prison',
        },
      };
    }
    return {
      id: 'war_dual',
      isPureResonance: false,
      elements: [wEl, oEl],
      name: `Fúria das Duas Lâminas${elTag}`,
      shortName: elSyn && !elSyn.isPureResonance ? `Dupla ${elSyn.shortName}` : 'Duas Lâminas',
      color: synCol1 ?? '#ff6e3a',
      secondaryColor: synCol2 ?? '#ffe37d',
      subAbilityName: 'Dança das Lâminas',
      subAbilityDesc: '+20% Vel. Ataque e +10% Crítico · Modifica as 3 skills com cortes bicolores.',
      procKind: 'thermal_burst',
      fxStyle: synFx ?? 'magma_core',
      bonusDamageMult: 0.12,
      bonusCastSpeed: 0.2,
      bonusCrit: 0.1,
      fusedSkill: {
        id: 'cls_war_dw_3',
        name: 'Tempestade de Lâminas',
        shortName: 'Tempestade',
        cooldown: 12.5,
        description: '4 Espadas Orbitais em alta rotação + Corte 360° duplo devastador!',
        style: 'fire_tornado',
      },
    };
  }

  if (heroClass === 'atirador') {
    if (oKind === 'luneta') {
      return {
        id: 'rng_scope',
        isPureResonance: false,
        elements: [wEl, oEl],
        name: `Atirador de Elite${elTag}`,
        shortName: elSyn && !elSyn.isPureResonance ? `Sniper ${elSyn.shortName}` : 'Sniper',
        color: synCol1 ?? '#ffe07d',
        secondaryColor: synCol2 ?? '#ff5277',
        subAbilityName: 'Mira Letal',
        subAbilityDesc: '+22% Crítico e +18% Dano · Modifica as 3 skills com feixes da sinergia.',
        procKind: 'chain_arc',
        fxStyle: synFx ?? 'plasma_spear',
        bonusDamageMult: 0.18,
        bonusCastSpeed: 0.04,
        bonusCrit: 0.22,
        fusedSkill: {
          id: 'cls_rng_sc_3',
          name: 'Disparo Orbital',
          shortName: 'Orbital',
          cooldown: 13.0,
          description: 'Marca o alvo e dispara Pilar Laser Orbital + 3 raios de precisão.',
          style: 'plasma_beam',
        },
      };
    }
    return {
      id: 'rng_quiver',
      isPureResonance: false,
      elements: [wEl, oEl],
      name: `Rajada Infinita${elTag}`,
      shortName: elSyn && !elSyn.isPureResonance ? `Rajada ${elSyn.shortName}` : 'Rajada',
      color: synCol1 ?? '#63e078',
      secondaryColor: synCol2 ?? '#fee761',
      subAbilityName: 'Aljava Sem Fim',
      subAbilityDesc: '+1 Flecha Extra e +14% Vel. Ataque · Modifica as 3 skills com flechas fundidas.',
      procKind: 'frost_bind',
      fxStyle: synFx ?? 'steam_crest',
      bonusDamageMult: 0.06,
      bonusCastSpeed: 0.14,
      bonusCrit: 0.06,
      bonusExtraProjectiles: 1,
      fusedSkill: {
        id: 'cls_rng_qv_3',
        name: 'Chuva de 10 Flechas',
        shortName: 'Chuva',
        cooldown: 12.5,
        description: 'Faz chover 10 flechas elementais fundidas do céu em rajada rápida!',
        style: 'blizzard_spiral',
      },
    };
  }

  // Assassino
  if (oKind === 'veneno') {
    return {
      id: 'asn_poison',
      isPureResonance: false,
      elements: [wEl, oEl],
      name: `Ceifador Tóxico${elTag}`,
      shortName: elSyn && !elSyn.isPureResonance ? `Tóxico ${elSyn.shortName}` : 'Tóxico',
      color: synCol1 ?? '#82f068',
      secondaryColor: synCol2 ?? '#b567d4',
      subAbilityName: 'Lâminas Envenenadas',
      subAbilityDesc: '+12% Vampirismo · Modifica as 3 skills com cortes e adagas da sinergia.',
      procKind: 'vampiric_curse',
      fxStyle: synFx ?? 'toxic_vortex',
      bonusDamageMult: 0.1,
      bonusCastSpeed: 0.08,
      bonusCrit: 0.08,
      bonusLifesteal: 0.12,
      fusedSkill: {
        id: 'cls_asn_ps_3',
        name: 'Dança da Praga',
        shortName: 'Praga',
        cooldown: 12.5,
        description: '3 dashes relâmpago deixando poças corrosivas + Pilar Necrótico.',
        style: 'plague_vortex',
      },
    };
  }

  return {
    id: 'asn_dual',
    isPureResonance: false,
    elements: [wEl, oEl],
    name: `Lâminas Gêmeas${elTag}`,
    shortName: elSyn && !elSyn.isPureResonance ? `Gêmeas ${elSyn.shortName}` : 'Gêmeas',
    color: synCol1 ?? '#ff4778',
    secondaryColor: synCol2 ?? '#d182ff',
    subAbilityName: 'Golpe Duplo Letal',
    subAbilityDesc: '+18% Crítico e +14% Vel. Ataque · Modifica as 3 skills com cortes bicolores.',
    procKind: 'thermal_burst',
    fxStyle: synFx ?? 'eclipse_crescent',
    bonusDamageMult: 0.12,
    bonusCastSpeed: 0.14,
    bonusCrit: 0.18,
    fusedSkill: {
      id: 'cls_asn_dw_3',
      name: 'Execução Fantasma',
      shortName: 'Execução',
      cooldown: 12.0,
      description: '3 teleportes com clones fantasma rasgando inimigos com cortes em X.',
      style: 'eclipse_judgment',
    },
  };
}
