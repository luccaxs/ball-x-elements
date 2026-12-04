import { ActiveSkillDef, ElementId, WeaponArchetype } from './types';

/**
 * 3 Habilidades Ativas Balanceadas determinadas pela Arma equipada:
 * - Slot 1 (5.5s): Técnica Ofensiva do Elemento da Arma
 * - Slot 2 (9.5s): Postura / Utilidade do Arquétipo da Arma (Cajado/Grimório/Cetro/Relíquia)
 * - Slot 3 (14.5s): Técnica Signature de Controle/Área do Elemento
 *
 * Balanceadas para complementar o combate sem virar meta quebrada.
 */

const SKILL1_BY_ELEMENT: Record<ElementId, Omit<ActiveSkillDef, 'slot' | 'kind'>> = {
  fogo: {
    id: 'sk1_fogo',
    name: 'Chama Concentrada',
    shortName: 'Chama',
    icon: '🔥',
    cooldown: 5.5,
    description: 'Dispara 2 projéteis flamejantes rápidos que aplicam Queimadura.',
    color: '#e43b44',
  },
  agua: {
    id: 'sk1_agua',
    name: 'Onda Repulsora',
    shortName: 'Onda',
    icon: '🌊',
    cooldown: 5.5,
    description: 'Lança onda ampla que empurra inimigos e aplica Molhado.',
    color: '#0095e9',
  },
  terra: {
    id: 'sk1_terra',
    name: 'Impacto Sísmico',
    shortName: 'Sismo',
    icon: '🪨',
    cooldown: 6.0,
    description: 'Onda de choque rochosa próxima + pequeno reforço de escudo.',
    color: '#e4a672',
  },
  vento: {
    id: 'sk1_vento',
    name: 'Corte Gêmeo',
    shortName: 'Corte',
    icon: '🌪️',
    cooldown: 5.0,
    description: 'Dispara 2 lâminas sônicas que ricocheteiam pelas bordas.',
    color: '#63c74d',
  },
  raio: {
    id: 'sk1_raio',
    name: 'Centelha Dupla',
    shortName: 'Centelha',
    icon: '⚡',
    cooldown: 5.5,
    description: 'Atinge até 2 alvos próximos com arcos voltaicos rápidos.',
    color: '#fee761',
  },
  luz: {
    id: 'sk1_luz',
    name: 'Lança Solar',
    shortName: 'Lança',
    icon: '☀️',
    cooldown: 5.5,
    description: 'Dispara feixe solar perfurante de alta precisão.',
    color: '#ffcd75',
  },
  sombra: {
    id: 'sk1_sombra',
    name: 'Seta do Vácuo',
    shortName: 'Seta',
    icon: '🌑',
    cooldown: 5.5,
    description: 'Projétil sombrio teleguiado que drena parte da vida.',
    color: '#b567d4',
  },
  veneno: {
    id: 'sk1_veneno',
    name: 'Bomba Ácida',
    shortName: 'Ácido',
    icon: '🧪',
    cooldown: 5.5,
    description: 'Esfera corrosiva que enfraquece escudos e envenena.',
    color: '#a7f070',
  },
};

const SKILL2_BY_ARCHETYPE: Record<WeaponArchetype, Omit<ActiveSkillDef, 'slot' | 'kind'>> = {
  cajado: {
    id: 'sk2_cajado',
    name: 'Barreira Rúnica',
    shortName: 'Escudo',
    icon: '🛡️',
    cooldown: 9.5,
    description: 'Concede escudo rúnico temporário e repele inimigos próximos.',
    color: '#73eff7',
  },
  grimorio: {
    id: 'sk2_grimorio',
    name: 'Ritmo Arcano',
    shortName: 'Ritmo',
    icon: '📖',
    cooldown: 9.5,
    description: 'Acelera conjuração e movimento por 3.2s + carrega Supremo.',
    color: '#4990e2',
  },
  cetro: {
    id: 'sk2_cetro',
    name: 'Impulso Cinético',
    shortName: 'Impulso',
    icon: '💨',
    cooldown: 8.5,
    description: 'Arrancada ágil que limpa status negativos e gera pulso.',
    color: '#a7f070',
  },
  reliquia: {
    id: 'sk2_reliquia',
    name: 'Sifão Vital',
    shortName: 'Sifão',
    icon: '✨',
    cooldown: 10.5,
    description: 'Restaura 12% da vida máxima e concede +16% de carga Ult.',
    color: '#dfbe82',
  },
};

const SKILL3_BY_ELEMENT: Record<ElementId, Omit<ActiveSkillDef, 'slot' | 'kind'>> = {
  fogo: {
    id: 'sk3_fogo',
    name: 'Anel de Brasas',
    shortName: 'Brasas',
    icon: '☄️',
    cooldown: 14.5,
    description: 'Cria zona incendiária e dispara 3 bolas de fogo em leque.',
    color: '#feae34',
  },
  agua: {
    id: 'sk3_agua',
    name: 'Prisão Glacial',
    shortName: 'Glacial',
    icon: '❄️',
    cooldown: 14.5,
    description: 'Dispara 3 estilhaços de gelo que congelam alvos atingidos.',
    color: '#73eff7',
  },
  terra: {
    id: 'sk3_terra',
    name: 'Bastilha Cristalina',
    shortName: 'Cristal',
    icon: '💎',
    cooldown: 15.0,
    description: 'Gera escudo firme e lança 4 cristais em ângulo fechado.',
    color: '#2ce8f5',
  },
  vento: {
    id: 'sk3_vento',
    name: 'Vórtice Sônico',
    shortName: 'Vórtice',
    icon: '🌀',
    cooldown: 14.5,
    description: 'Abre poço gravitacional que puxa inimigos ao centro.',
    color: '#7cf0a8',
  },
  raio: {
    id: 'sk3_raio',
    name: 'Campo Voltaico',
    shortName: 'Voltaico',
    icon: '🌩️',
    cooldown: 14.5,
    description: 'Chama 3 descargas elétricas rápidas em cadeia.',
    color: '#fee761',
  },
  luz: {
    id: 'sk3_luz',
    name: 'Halo Purificador',
    shortName: 'Halo',
    icon: '🌟',
    cooldown: 14.5,
    description: 'Cura 10% HP e dispara 3 feixes prismáticos radiantes.',
    color: '#fff2b2',
  },
  sombra: {
    id: 'sk3_sombra',
    name: 'Véu Abissal',
    shortName: 'Abismo',
    icon: '🔮',
    cooldown: 15.0,
    description: 'Orbe gravitacional lento que puxa e drena inimigos.',
    color: '#d16ba5',
  },
  veneno: {
    id: 'sk3_veneno',
    name: 'Névoa Tóxica',
    shortName: 'Névoa',
    icon: '🍄',
    cooldown: 14.5,
    description: 'Lança 2 cápsulas ácidas criando poças corrosivas na arena.',
    color: '#63c74d',
  },
};

export function getWeaponActiveSkills(
  element: ElementId,
  archetype: WeaponArchetype
): [ActiveSkillDef, ActiveSkillDef, ActiveSkillDef] {
  return [
    { ...SKILL1_BY_ELEMENT[element], slot: 0, kind: 'offensive' },
    { ...SKILL2_BY_ARCHETYPE[archetype], slot: 1, kind: 'utility' },
    { ...SKILL3_BY_ELEMENT[element], slot: 2, kind: 'signature' },
  ];
}
