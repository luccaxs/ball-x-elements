import { ActiveSkillDef, ElementId, HeroClassId, OffhandKind, WeaponArchetype } from './types';
import { resolveElementSynergy } from './ElementSynergy';
import { computeSkillModifiers, SkillUpgradeAllocation } from './SkillUpgradeTree';

type SkillTriple = [
  Omit<ActiveSkillDef, 'slot' | 'kind'>,
  Omit<ActiveSkillDef, 'slot' | 'kind'>,
  Omit<ActiveSkillDef, 'slot' | 'kind'>,
];

const CLASS_SYNERGY_KITS: Record<string, SkillTriple> = {
  // GUERREIRO: Espada + Escudo (Guardião da Égide)
  war_shield: [
    {
      id: 'cls_war_1',
      name: 'Corte Colossal',
      shortName: 'Corte',
      icon: 'cls_war_1',
      cooldown: 4.8,
      description: 'Desfere um arco gigante de 150° à frente rasgando inimigos.',
      color: '#e8cfa0',
      secondaryColor: '#63d2ff',
    },
    {
      id: 'cls_war_2',
      name: 'Muralha de Aço',
      shortName: 'Muralha',
      icon: 'cls_war_2',
      cooldown: 8.5,
      description: 'Investida blindada que concede Escudo massivo e empurra hordas.',
      color: '#63d2ff',
      secondaryColor: '#ffffff',
    },
    {
      id: 'cls_war_sh_3',
      name: 'Julgamento da Égide',
      shortName: 'Égide',
      icon: 'cls_war_sh_3',
      cooldown: 13.0,
      description: '[GUARDIÃO DA ÉGIDE] 3 Escudos Rúnicos orbitais + Pilar Dourado de impacto.',
      color: '#63d2ff',
      secondaryColor: '#ffe07d',
      isSynergy: true,
    },
  ],
  // GUERREIRO: Duas Espadas (Fúria das Duas Lâminas)
  war_dual: [
    {
      id: 'cls_war_dw_1',
      name: 'Corte Duplo Cruzado',
      shortName: 'Duplo',
      icon: 'cls_war_dw_1',
      cooldown: 4.4,
      description: 'Desfere dois arcos de espada cruzados em alta velocidade.',
      color: '#ff6e3a',
      secondaryColor: '#ffe37d',
    },
    {
      id: 'cls_war_dw_2',
      name: 'Investida Furiosa',
      shortName: 'Fúria',
      icon: 'cls_war_dw_2',
      cooldown: 7.8,
      description: 'Dash flamejante com rastros rubros + aceleração de ataque.',
      color: '#ff4f5e',
      secondaryColor: '#feae34',
    },
    {
      id: 'cls_war_dw_3',
      name: 'Tempestade de Lâminas',
      shortName: 'Tempest.',
      icon: 'cls_war_dw_3',
      cooldown: 12.5,
      description: '[DUAS LÂMINAS] 4 Espadas Orbitais em alta rotação + Corte 360° duplo!',
      color: '#ff6e3a',
      secondaryColor: '#ffe37d',
      isSynergy: true,
    },
  ],
  // ATIRADOR: Arco + Aljava (Rajada Infinita)
  rng_quiver: [
    {
      id: 'cls_rng_qv_1',
      name: 'Saraivada Tripla',
      shortName: 'Saraiv.',
      icon: 'cls_rng_qv_1',
      cooldown: 3.4,
      description: 'Dispara 3 flechas perfurantes em leque na direção do giro.',
      color: '#63e078',
      secondaryColor: '#fee761',
    },
    {
      id: 'cls_rng_2',
      name: 'Salto Tático',
      shortName: 'Salto',
      icon: 'cls_rng_2',
      cooldown: 6.5,
      description: 'Reposiciona com rastros ágeis, ativa Velocidade e dispara cobertura.',
      color: '#6be3ff',
      secondaryColor: '#a7f070',
    },
    {
      id: 'cls_rng_qv_3',
      name: 'Chuva de 10 Flechas',
      shortName: 'Chuva',
      icon: 'cls_rng_qv_3',
      cooldown: 10.5,
      description: '[RAJADA INFINITA] Faz chover 10 flechas à frente com explosões em área!',
      color: '#63e078',
      secondaryColor: '#fee761',
      isSynergy: true,
    },
  ],
  // ATIRADOR: Arco + Luneta (Atirador de Elite)
  rng_scope: [
    {
      id: 'cls_rng_1',
      name: 'Disparo Perfurante',
      shortName: 'Sniper',
      icon: 'cls_rng_1',
      cooldown: 3.6,
      description: 'Feixe sniper supersônico na direção do giro com crítico alto.',
      color: '#ffe07d',
      secondaryColor: '#ff5277',
    },
    {
      id: 'cls_rng_sc_2',
      name: 'Marca do Caçador',
      shortName: 'Marca',
      icon: 'cls_rng_sc_2',
      cooldown: 6.5,
      description: 'Salto evasivo + aceleração de giro e disparo sniper leve.',
      color: '#ff5277',
      secondaryColor: '#ffe07d',
    },
    {
      id: 'cls_rng_sc_3',
      name: 'Disparo Orbital',
      shortName: 'Orbital',
      icon: 'cls_rng_sc_3',
      cooldown: 11.0,
      description: '[ATIRADOR DE ELITE] Pilar Laser Orbital à frente + 3 raios sniper!',
      color: '#ffe07d',
      secondaryColor: '#ff5277',
      isSynergy: true,
    },
  ],
  // ASSASSINO: Duas Adagas (Lâminas Gêmeas)
  asn_dual: [
    {
      id: 'cls_asn_1',
      name: 'Corte em X',
      shortName: 'Corte X',
      icon: 'cls_asn_1',
      cooldown: 4.4,
      description: 'Flash dash + corte cruzado duplo em X de crítico garantido.',
      color: '#ff4778',
      secondaryColor: '#d182ff',
    },
    {
      id: 'cls_asn_2',
      name: 'Véu das Lâminas',
      shortName: 'Adagas',
      icon: 'cls_asn_2',
      cooldown: 8.2,
      description: 'Invoca 3 Adagas Sombrias Orbitais + cura 10% HP e Velocidade.',
      color: '#b567d4',
      secondaryColor: '#73eff7',
    },
    {
      id: 'cls_asn_dw_3',
      name: 'Execução Fantasma',
      shortName: 'Execução',
      icon: 'cls_asn_dw_3',
      cooldown: 12.0,
      description: '[LÂMINAS GÊMEAS] 3 teleportes com clones fantasma + cortes em X!',
      color: '#ff4778',
      secondaryColor: '#f2b8ff',
      isSynergy: true,
    },
  ],
  // ASSASSINO: Adaga + Frasco de Veneno (Ceifador Tóxico)
  asn_poison: [
    {
      id: 'cls_asn_ps_1',
      name: 'Estocada Tóxica',
      shortName: 'Tóxico',
      icon: 'cls_asn_ps_1',
      cooldown: 4.5,
      description: 'Dash venenoso com corte ácido que cria poça corrosiva.',
      color: '#82f068',
      secondaryColor: '#b567d4',
    },
    {
      id: 'cls_asn_ps_2',
      name: 'Névoa das Sombras',
      shortName: 'Névoa',
      icon: 'cls_asn_ps_2',
      cooldown: 8.5,
      description: 'Cura 14% HP + 2 Adagas Tóxicas Orbitais + remove debuffs.',
      color: '#63c74d',
      secondaryColor: '#a7f070',
    },
    {
      id: 'cls_asn_ps_3',
      name: 'Dança da Praga',
      shortName: 'Praga',
      icon: 'cls_asn_ps_3',
      cooldown: 12.5,
      description: '[CEIFADOR TÓXICO] 3 dashes deixando poças ácidas + Pilar Necrótico!',
      color: '#82f068',
      secondaryColor: '#b567d4',
      isSynergy: true,
    },
  ],
};

/**
 * 3 Habilidades Ativas Balanceadas determinadas pela Classe + Arma + Grimório (Sinergia!)
 */

const SKILL1_BY_ELEMENT: Record<ElementId, Omit<ActiveSkillDef, 'slot' | 'kind'>> = {
  fogo: {
    id: 'sk1_fogo',
    name: 'Meteoro Escarlate',
    shortName: 'Meteoro',
    icon: 'sk1_fogo',
    cooldown: 6.2,
    description: 'Invoca um meteoro flamejante caindo do céu sobre o alvo com Queimadura.',
    color: '#e43b44',
  },
  agua: {
    id: 'sk1_agua',
    name: 'Lança de Maré',
    shortName: 'Maré',
    icon: 'sk1_agua',
    cooldown: 6.2,
    description: 'Onda cristalina ampla que desliza empurrando inimigos e aplica Molhado.',
    color: '#0095e9',
  },
  terra: {
    id: 'sk1_terra',
    name: 'Pilar Tectônico',
    shortName: 'Pilar',
    icon: 'sk1_terra',
    cooldown: 6.8,
    description: 'Impacto rochoso concêntrico sobre o alvo + reforço de Escudo de Pedra.',
    color: '#e4a672',
  },
  vento: {
    id: 'sk1_vento',
    name: 'Lâmina Ciclônica',
    shortName: 'Ciclone',
    icon: 'sk1_vento',
    cooldown: 5.8,
    description: 'Arco cortante de vento à frente + lâmina sônica ricocheteante.',
    color: '#63c74d',
  },
  raio: {
    id: 'sk1_raio',
    name: 'Relâmpago Fulminante',
    shortName: 'Raio',
    icon: 'sk1_raio',
    cooldown: 6.2,
    description: 'Descarga voltaica precisa que salta para um segundo inimigo próximo.',
    color: '#fee761',
  },
  luz: {
    id: 'sk1_luz',
    name: 'Lança Radiante',
    shortName: 'Lança',
    icon: 'sk1_luz',
    cooldown: 6.2,
    description: 'Feixe solar perfurante cristalino atravessando alvos em linha.',
    color: '#ffcd75',
  },
  sombra: {
    id: 'sk1_sombra',
    name: 'Foice do Vácuo',
    shortName: 'Foice',
    icon: 'sk1_sombra',
    cooldown: 6.2,
    description: 'Corte sombrio crescente sobre o alvo que drena parte da vida.',
    color: '#b567d4',
  },
  veneno: {
    id: 'sk1_veneno',
    name: 'Dardo Corrosivo',
    shortName: 'Ácido',
    icon: 'sk1_veneno',
    cooldown: 6.2,
    description: 'Projétil ácido concentrado que dissolve escudos e envenena.',
    color: '#a7f070',
  },
};

const SKILL2_BY_ARCHETYPE: Partial<Record<WeaponArchetype, Omit<ActiveSkillDef, 'slot' | 'kind'>>> = {
  cajado: {
    id: 'sk2_cajado',
    name: 'Barreira Rúnica',
    shortName: 'Escudo',
    icon: 'sk2_cajado',
    cooldown: 10.5,
    description: 'Concede escudo rúnico firme e repele inimigos próximos.',
    color: '#73eff7',
  },
  grimorio: {
    id: 'sk2_grimorio',
    name: 'Ritmo Arcano',
    shortName: 'Ritmo',
    icon: 'sk2_grimorio',
    cooldown: 10.5,
    description: 'Acelera conjuração por 3.2s e carrega energia do Supremo.',
    color: '#4990e2',
  },
  cetro: {
    id: 'sk2_cetro',
    name: 'Impulso Cinético',
    shortName: 'Impulso',
    icon: 'sk2_cetro',
    cooldown: 9.8,
    description: 'Deslizamento ágil que purifica debuffs e concede velocidade.',
    color: '#a7f070',
  },
  reliquia: {
    id: 'sk2_reliquia',
    name: 'Sifão Vital',
    shortName: 'Sifão',
    icon: 'sk2_reliquia',
    cooldown: 11.5,
    description: 'Restaura 12% da vida máxima e concede +16% de carga Ult.',
    color: '#dfbe82',
  },
};

const SKILL3_BY_ELEMENT: Record<ElementId, Omit<ActiveSkillDef, 'slot' | 'kind'>> = {
  fogo: {
    id: 'sk3_fogo',
    name: 'Chama Purgatória',
    shortName: 'Purgat.',
    icon: 'sk3_fogo',
    cooldown: 15.5,
    description: 'Arco crescente de chamas + grande esfera flamejante de alto impacto.',
    color: '#feae34',
  },
  agua: {
    id: 'sk3_agua',
    name: 'Prisão Glacial',
    shortName: 'Glacial',
    icon: 'sk3_agua',
    cooldown: 15.5,
    description: 'Invoca 3 lanças de gelo cadenciadas do céu que congelam os alvos.',
    color: '#73eff7',
  },
  terra: {
    id: 'sk3_terra',
    name: 'Égide de Cristal',
    shortName: 'Cristal',
    icon: 'sk3_terra',
    cooldown: 16.0,
    description: 'Conjura 2 cristais orbitais protetores por 5s + escudo reforçado.',
    color: '#2ce8f5',
  },
  vento: {
    id: 'sk3_vento',
    name: 'Olho do Furacão',
    shortName: 'Furacão',
    icon: 'sk3_vento',
    cooldown: 15.5,
    description: 'Vórtice elegante que atrai inimigos seguido de 2 cortes aéreos.',
    color: '#7cf0a8',
  },
  raio: {
    id: 'sk3_raio',
    name: 'Julgamento Voltaico',
    shortName: 'Trovão',
    icon: 'sk3_raio',
    cooldown: 15.5,
    description: 'Descarrega 3 relâmpagos cadenciados com altíssima chance crítica.',
    color: '#fee761',
  },
  luz: {
    id: 'sk3_luz',
    name: 'Pilar Celestial',
    shortName: 'Pilar',
    icon: 'sk3_luz',
    cooldown: 15.5,
    description: 'Invoca um pilar de luz celestial sobre o inimigo e cura 10% do HP.',
    color: '#fff2b2',
  },
  sombra: {
    id: 'sk3_sombra',
    name: 'Eclipse Silencioso',
    shortName: 'Eclipse',
    icon: 'sk3_sombra',
    cooldown: 16.0,
    description: 'Dispara singularidade lenta que puxa inimigos e drena vitalidade.',
    color: '#d16ba5',
  },
  veneno: {
    id: 'sk3_veneno',
    name: 'Poço de Esporos',
    shortName: 'Esporos',
    icon: 'sk3_veneno',
    cooldown: 15.5,
    description: 'Abre poça corrosiva sob o alvo e lança 2 orbes tóxicos lentos.',
    color: '#63c74d',
  },
};

export function getWeaponActiveSkills(
  element: ElementId,
  archetype: WeaponArchetype,
  grimoireElement?: ElementId | null,
  heroClass: HeroClassId = 'conjurador',
  offhandKind?: OffhandKind,
  cooldownMult = 1.0,
  skillUpgrades?: Record<string, SkillUpgradeAllocation>
): [ActiveSkillDef, ActiveSkillDef, ActiveSkillDef] {
  // Cooldowns mais cadenciados por padrão (reduzidos pela árvore geral + árvore individual de cada skill!)
  const cdScale = (heroClass === 'atirador' ? 1.48 : 1.38) * Math.max(0.55, cooldownMult);
  const scaleCd = (id: string, base: number) => {
    const mod = computeSkillModifiers(skillUpgrades?.[id]);
    return Number(Math.max(2.2, base * cdScale * mod.cooldownMult).toFixed(1));
  };

  if (heroClass !== 'conjurador') {
    const kitKey =
      heroClass === 'guerreiro'
        ? offhandKind === 'espada_sec'
          ? 'war_dual'
          : 'war_shield'
        : heroClass === 'atirador'
        ? offhandKind === 'luneta'
          ? 'rng_scope'
          : 'rng_quiver'
        : offhandKind === 'veneno'
        ? 'asn_poison'
        : 'asn_dual';
    const kit = CLASS_SYNERGY_KITS[kitKey];
    return [
      { ...kit[0], cooldown: scaleCd(kit[0].id, kit[0].cooldown), slot: 0, kind: 'offensive' },
      { ...kit[1], cooldown: scaleCd(kit[1].id, kit[1].cooldown), slot: 1, kind: 'utility' },
      { ...kit[2], cooldown: scaleCd(kit[2].id, kit[2].cooldown), slot: 2, kind: 'signature' },
    ];
  }

  const synergy = resolveElementSynergy(element, grimoireElement);
  const slot3: ActiveSkillDef =
    synergy && !synergy.isPureResonance
      ? {
          slot: 2,
          id: synergy.fusedSkill.id,
          name: synergy.fusedSkill.name,
          shortName: synergy.fusedSkill.shortName,
          icon: 'syn',
          cooldown: scaleCd(synergy.fusedSkill.id, Math.max(15.0, synergy.fusedSkill.cooldown)),
          description: `[SINERGIA ${synergy.name}] ${synergy.fusedSkill.description}`,
          color: synergy.color,
          secondaryColor: synergy.secondaryColor,
          isSynergy: true,
          kind: 'signature',
        }
      : {
          ...SKILL3_BY_ELEMENT[element],
          cooldown: scaleCd(SKILL3_BY_ELEMENT[element].id, SKILL3_BY_ELEMENT[element].cooldown),
          slot: 2,
          kind: 'signature',
        };

  const sk1 = SKILL1_BY_ELEMENT[element];
  const sk2 = SKILL2_BY_ARCHETYPE[archetype] ?? SKILL2_BY_ARCHETYPE.cajado!;
  return [
    { ...sk1, cooldown: scaleCd(sk1.id, sk1.cooldown), slot: 0, kind: 'offensive' },
    { ...sk2, cooldown: scaleCd(sk2.id, sk2.cooldown), slot: 1, kind: 'utility' },
    slot3,
  ];
}
