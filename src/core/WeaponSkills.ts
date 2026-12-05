import { ActiveSkillDef, ElementId, HeroAscensionId, HeroClassId, OffhandKind, WeaponArchetype } from './types';
import { SKILL_SLOT_UNLOCK_LEVELS } from './ClassSkinData';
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

const ASCENSION_SKILL_KITS: Record<HeroAscensionId, SkillTriple> = {
  necromante: [
    {
      id: 'asc_nec_1',
      name: 'Lança Cadavérica',
      shortName: 'Cadáver',
      icon: 'asc_nec_1',
      cooldown: 4.8,
      description: '[NECROMANTE] Dispara lança necrótica que corrompe, explode em área e drena vida.',
      color: '#c475ff',
      secondaryColor: '#63e078',
      isSynergy: true,
    },
    {
      id: 'asc_nec_2',
      name: 'Pacto de Ossos',
      shortName: 'Pacto',
      icon: 'asc_nec_2',
      cooldown: 8.8,
      description: '[NECROMANTE] Ergue escudo de ossos + invoca 3 Espectros Orbitais drenadores.',
      color: '#63e078',
      secondaryColor: '#c475ff',
      isSynergy: true,
    },
    {
      id: 'asc_nec_3',
      name: 'Exército do Abismo',
      shortName: 'Exército',
      icon: 'asc_nec_3',
      cooldown: 13.0,
      description: '[NECROMANTE] Abre vórtice abissal + 4 Espectros + rajada sombria vampírica!',
      color: '#c475ff',
      secondaryColor: '#63e078',
      isSynergy: true,
    },
  ],
  feiticeiro: [
    {
      id: 'asc_fei_1',
      name: 'Tornado de Fogo',
      shortName: 'Tornado',
      icon: 'asc_fei_1',
      cooldown: 4.5,
      description: '[FEITICEIRO · TAOÍSTA] Dispara tornados flamejantes em leque com explosão dupla.',
      color: '#ff8a3d',
      secondaryColor: '#63d2ff',
      isSynergy: true,
    },
    {
      id: 'asc_fei_2',
      name: 'Estigma & Cura Celestial',
      shortName: 'Estigma',
      icon: 'asc_fei_2',
      cooldown: 8.6,
      description: '[FEITICEIRO · TAOÍSTA] Cura 18% HP, purifica, concede escudo e acelera conjuração.',
      color: '#63d2ff',
      secondaryColor: '#ffe07d',
      isSynergy: true,
    },
    {
      id: 'asc_fei_3',
      name: 'Julgamento Elemental',
      shortName: 'Julgam.',
      icon: 'asc_fei_3',
      cooldown: 13.0,
      description: '[FEITICEIRO · TAOÍSTA] Chuva de 3 Meteoros + 3 Relâmpagos em cadeia celeste!',
      color: '#ff8a3d',
      secondaryColor: '#ffe07d',
      isSynergy: true,
    },
  ],
  trojan: [
    {
      id: 'asc_tro_1',
      name: 'Scent Sword',
      shortName: 'Scent',
      icon: 'asc_tro_1',
      cooldown: 4.0,
      description: '[TROJAN] Corte sônico perfurante em arco + onda de choque em linha reta!',
      color: '#ff5233',
      secondaryColor: '#ffe07d',
      isSynergy: true,
    },
    {
      id: 'asc_tro_2',
      name: 'Ciclone Trojan',
      shortName: 'Ciclone',
      icon: 'asc_tro_2',
      cooldown: 7.4,
      description: '[TROJAN] Investida furiosa teleguiada + Haste extrema + corte 360° duplo.',
      color: '#ffe07d',
      secondaryColor: '#ff5233',
      isSynergy: true,
    },
    {
      id: 'asc_tro_3',
      name: 'Fúria de Hércules',
      shortName: 'Hércules',
      icon: 'asc_tro_3',
      cooldown: 11.8,
      description: '[TROJAN] Salto esmagador com Pilar Rubro + 5 Espadas Orbitais em alta rotação!',
      color: '#ff5233',
      secondaryColor: '#ffe07d',
      isSynergy: true,
    },
  ],
  paladino: [
    {
      id: 'asc_pal_1',
      name: 'Corte Sagrado Colossal',
      shortName: 'Sagrado',
      icon: 'asc_pal_1',
      cooldown: 4.5,
      description: '[PALADINO] Golpe amplo de Espada Grande que repele hordas e gera escudo.',
      color: '#f0c85d',
      secondaryColor: '#73eff7',
      isSynergy: true,
    },
    {
      id: 'asc_pal_2',
      name: 'Escudo da Fé',
      shortName: 'Fé',
      icon: 'asc_pal_2',
      cooldown: 8.0,
      description: '[PALADINO] Investida blindada + Escudo massivo (22% HP) + Purificação total.',
      color: '#73eff7',
      secondaryColor: '#f0c85d',
      isSynergy: true,
    },
    {
      id: 'asc_pal_3',
      name: 'Julgamento do Superman',
      shortName: 'Superman',
      icon: 'asc_pal_3',
      cooldown: 12.2,
      description: '[PALADINO] Pilar Divino + Haste sagrada + 4 Escudos Rúnicos Orbitais!',
      color: '#f0c85d',
      secondaryColor: '#ffffff',
      isSynergy: true,
    },
  ],
  arqueiro_celeste: [
    {
      id: 'asc_arq_1',
      name: 'Scatter Shot',
      shortName: 'Scatter',
      icon: 'asc_arq_1',
      cooldown: 3.2,
      description: '[ARQUEIRO CELESTE] Dispara 5 flechas em leque amplo atravessando a arena!',
      color: '#63e078',
      secondaryColor: '#fee761',
      isSynergy: true,
    },
    {
      id: 'asc_arq_2',
      name: 'Voo Celestial (Fly)',
      shortName: 'Voo',
      icon: 'asc_arq_2',
      cooldown: 6.0,
      description: '[ARQUEIRO CELESTE] Salto aéreo evasivo + Velocidade + saraivada de cobertura.',
      color: '#6be3ff',
      secondaryColor: '#63e078',
      isSynergy: true,
    },
    {
      id: 'asc_arq_3',
      name: 'Rapid Fire Celeste',
      shortName: 'Rapid',
      icon: 'asc_arq_3',
      cooldown: 10.2,
      description: '[ARQUEIRO CELESTE] Chuva implacável de 14 flechas explosivas do céu!',
      color: '#63e078',
      secondaryColor: '#fee761',
      isSynergy: true,
    },
  ],
  corsario: [
    {
      id: 'asc_cor_1',
      name: 'Tiro de Canhão',
      shortName: 'Canhão',
      icon: 'asc_cor_1',
      cooldown: 3.6,
      description: '[CORSÁRIO] Disparo perfurante de alto impacto + explosão em área crítica.',
      color: '#ffe07d',
      secondaryColor: '#ff5277',
      isSynergy: true,
    },
    {
      id: 'asc_cor_2',
      name: 'Dash do Corsário',
      shortName: 'Corsário',
      icon: 'asc_cor_2',
      cooldown: 6.2,
      description: '[CORSÁRIO] Reposicionamento relâmpago + aceleração + disparo sniper duplo.',
      color: '#ff5277',
      secondaryColor: '#ffe07d',
      isSynergy: true,
    },
    {
      id: 'asc_cor_3',
      name: 'Bombardeio Orbital',
      shortName: 'Bombard.',
      icon: 'asc_cor_3',
      cooldown: 10.8,
      description: '[CORSÁRIO] Pilar Laser Orbital gigante + 4 tiros de canhão em leque!',
      color: '#ffe07d',
      secondaryColor: '#ff5277',
      isSynergy: true,
    },
  ],
  ninja: [
    {
      id: 'asc_nin_1',
      name: 'Twofold Blades',
      shortName: 'Twofold',
      icon: 'asc_nin_1',
      cooldown: 3.8,
      description: '[NINJA] Teleporte relâmpago + corte duplo supersônico de Katana!',
      color: '#5ad8eb',
      secondaryColor: '#ff4778',
      isSynergy: true,
    },
    {
      id: 'asc_nin_2',
      name: 'Névoa Ninja',
      shortName: 'Névoa',
      icon: 'asc_nin_2',
      cooldown: 7.5,
      description: '[NINJA] Cura 14% HP + 4 Shurikens/Adagas Orbitais + Velocidade Ninja.',
      color: '#ff4778',
      secondaryColor: '#5ad8eb',
      isSynergy: true,
    },
    {
      id: 'asc_nin_3',
      name: 'Toxic Fog & Clones',
      shortName: 'Clones',
      icon: 'asc_nin_3',
      cooldown: 11.4,
      description: '[NINJA] 4 teleportes com clones fantasma deixando névoa letal + pilar final!',
      color: '#5ad8eb',
      secondaryColor: '#ff4778',
      isSynergy: true,
    },
  ],
  renegado: [
    {
      id: 'asc_ren_1',
      name: 'Golpe Traiçoeiro',
      shortName: 'Traição',
      icon: 'asc_ren_1',
      cooldown: 4.0,
      description: '[RENEGADO] Teleporte crítico nas costas deixando poça corrosiva + dreno.',
      color: '#d16ba5',
      secondaryColor: '#82f068',
      isSynergy: true,
    },
    {
      id: 'asc_ren_2',
      name: 'Manto das Sombras',
      shortName: 'Manto',
      icon: 'asc_ren_2',
      cooldown: 7.8,
      description: '[RENEGADO] Purificação + 16% Cura + 3 Adagas Tóxicas Orbitais.',
      color: '#82f068',
      secondaryColor: '#d16ba5',
      isSynergy: true,
    },
    {
      id: 'asc_ren_3',
      name: 'Sentença do Renegado',
      shortName: 'Sentença',
      icon: 'asc_ren_3',
      cooldown: 11.6,
      description: '[RENEGADO] 3 execuções venenosas + explosão sombria + Pilar Necrótico!',
      color: '#d16ba5',
      secondaryColor: '#82f068',
      isSynergy: true,
    },
  ],
};

export function getWeaponActiveSkills(
  element: ElementId,
  archetype: WeaponArchetype,
  grimoireElement?: ElementId | null,
  heroClass: HeroClassId = 'conjurador',
  offhandKind?: OffhandKind,
  cooldownMult = 1.0,
  skillUpgrades?: Record<string, SkillUpgradeAllocation>,
  ascension?: HeroAscensionId | null
): [ActiveSkillDef, ActiveSkillDef, ActiveSkillDef] {
  // Cooldowns mais cadenciados por padrão (reduzidos pela árvore geral + árvore individual de cada skill!)
  const cdScale = (heroClass === 'atirador' ? 1.48 : 1.38) * Math.max(0.55, cooldownMult);
  const scaleCd = (id: string, base: number) => {
    const mod = computeSkillModifiers(skillUpgrades?.[id]);
    return Number(Math.max(2.2, base * cdScale * mod.cooldownMult).toFixed(1));
  };

  // === SKILLS EXCLUSIVAS DE ASCENSÃO (REBORN NO NV. 20!) ===
  if (ascension && ASCENSION_SKILL_KITS[ascension]) {
    const kit = ASCENSION_SKILL_KITS[ascension];
    const elSyn = resolveElementSynergy(element, grimoireElement);
    const c1 = elSyn && !elSyn.isPureResonance ? elSyn.color : kit[0].color;
    const c2 = elSyn && !elSyn.isPureResonance ? elSyn.secondaryColor : kit[0].secondaryColor;
    return [
      { ...kit[0], color: c1, secondaryColor: c2, cooldown: scaleCd(kit[0].id, kit[0].cooldown), slot: 0, unlockLevel: 1, kind: 'offensive' },
      { ...kit[1], color: c2 ?? kit[1].color, secondaryColor: c1, cooldown: scaleCd(kit[1].id, kit[1].cooldown), slot: 1, unlockLevel: 1, kind: 'utility' },
      { ...kit[2], color: c1, secondaryColor: c2, cooldown: scaleCd(kit[2].id, kit[2].cooldown), slot: 2, unlockLevel: 1, kind: 'signature' },
    ];
  }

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
    const hasOffhandSynergy = Boolean(offhandKind);
    const elSyn = resolveElementSynergy(element, grimoireElement);
    const dynColor = elSyn?.color;
    const dynColor2 = elSyn?.secondaryColor;
    const elPrefix = elSyn && !elSyn.isPureResonance ? `[${elSyn.shortName}] ` : '';
    return [
      {
        ...kit[0],
        color: dynColor ?? kit[0].color,
        secondaryColor: dynColor2 ?? kit[0].secondaryColor,
        description: `${elPrefix}${kit[0].description}`,
        isSynergy: hasOffhandSynergy,
        cooldown: scaleCd(kit[0].id, kit[0].cooldown),
        slot: 0,
        unlockLevel: SKILL_SLOT_UNLOCK_LEVELS[0],
        kind: 'offensive',
      },
      {
        ...kit[1],
        color: dynColor2 ?? kit[1].color,
        secondaryColor: dynColor ?? kit[1].secondaryColor,
        description: `${elPrefix}${kit[1].description}`,
        isSynergy: hasOffhandSynergy,
        cooldown: scaleCd(kit[1].id, kit[1].cooldown),
        slot: 1,
        unlockLevel: SKILL_SLOT_UNLOCK_LEVELS[1],
        kind: 'utility',
      },
      {
        ...kit[2],
        color: dynColor ?? kit[2].color,
        secondaryColor: dynColor2 ?? kit[2].secondaryColor,
        description: `${elPrefix}${kit[2].description}`,
        isSynergy: hasOffhandSynergy,
        cooldown: scaleCd(kit[2].id, kit[2].cooldown),
        slot: 2,
        unlockLevel: SKILL_SLOT_UNLOCK_LEVELS[2],
        kind: 'signature',
      },
    ];
  }

  const synergy = resolveElementSynergy(element, grimoireElement);
  // REWORK SINERGIA: Quando há Sinergia Elemental ativa, TODAS AS 3 SKILLS são transformadas!
  if (synergy && !synergy.isPureResonance && synergy.slot1Skill && synergy.slot2Skill) {
    const s1 = synergy.slot1Skill;
    const s2 = synergy.slot2Skill;
    const s3 = synergy.fusedSkill;
    return [
      {
        slot: 0,
        unlockLevel: SKILL_SLOT_UNLOCK_LEVELS[0],
        id: s1.id,
        name: s1.name,
        shortName: s1.shortName,
        icon: s1.id,
        cooldown: scaleCd(s1.id, s1.cooldown),
        description: s1.description,
        color: synergy.color,
        secondaryColor: synergy.secondaryColor,
        isSynergy: true,
        kind: 'offensive',
      },
      {
        slot: 1,
        unlockLevel: SKILL_SLOT_UNLOCK_LEVELS[1],
        id: s2.id,
        name: s2.name,
        shortName: s2.shortName,
        icon: s2.id,
        cooldown: scaleCd(s2.id, s2.cooldown),
        description: s2.description,
        color: synergy.secondaryColor,
        secondaryColor: synergy.color,
        isSynergy: true,
        kind: 'utility',
      },
      {
        slot: 2,
        unlockLevel: SKILL_SLOT_UNLOCK_LEVELS[2],
        id: s3.id,
        name: s3.name,
        shortName: s3.shortName,
        icon: s3.id,
        cooldown: scaleCd(s3.id, Math.max(15.0, s3.cooldown)),
        description: `[SINERGIA ${synergy.name}] ${s3.description}`,
        color: synergy.color,
        secondaryColor: synergy.secondaryColor,
        isSynergy: true,
        kind: 'signature',
      },
    ];
  }

  const slot3: ActiveSkillDef = {
    ...SKILL3_BY_ELEMENT[element],
    cooldown: scaleCd(SKILL3_BY_ELEMENT[element].id, SKILL3_BY_ELEMENT[element].cooldown),
    slot: 2,
    unlockLevel: SKILL_SLOT_UNLOCK_LEVELS[2],
    kind: 'signature',
  };

  const sk1 = SKILL1_BY_ELEMENT[element];
  const sk2 = SKILL2_BY_ARCHETYPE[archetype] ?? SKILL2_BY_ARCHETYPE.cajado!;
  return [
    { ...sk1, cooldown: scaleCd(sk1.id, sk1.cooldown), slot: 0, unlockLevel: SKILL_SLOT_UNLOCK_LEVELS[0], kind: 'offensive' },
    { ...sk2, cooldown: scaleCd(sk2.id, sk2.cooldown), slot: 1, unlockLevel: SKILL_SLOT_UNLOCK_LEVELS[1], kind: 'utility' },
    slot3,
  ];
}
