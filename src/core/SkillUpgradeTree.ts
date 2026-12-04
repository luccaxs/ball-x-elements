import { ActiveSkillDef } from './types';

/**
 * SISTEMA DE ÁRVORE DE ESPECIALIZAÇÃO POR SKILL ATIVA
 * ---------------------------------------------------
 * Cada uma das 3 skills ativas (independente da classe, arma ou sinergia)
 * possui sua própria árvore balanceada de 7 nós em 2 ramos + raiz, com
 * teto de pontos (maxBudget) e trade-offs reais para evitar builds quebradas:
 *
 *              [focus] Maestria (Raiz, 0/2)
 *               /                        \
 *   [rapid_cast] Recarga Ágil (0/3)    [colossal] Colossal (0/3)
 *         |                                    |
 *   [multicast] Múltiplos (0/2)        [ricochet] Ricochete/Duração (0/2)
 *         |                                    |
 *   [double_cast] Eco Duplo (0/1)      [overcharge] Sobrecarga (0/1)
 */

export type SkillUpgradeNodeId =
  | 'focus'
  | 'rapid_cast'
  | 'multicast'
  | 'double_cast'
  | 'colossal'
  | 'ricochet'
  | 'overcharge';

export type SkillUpgradeAllocation = Partial<Record<SkillUpgradeNodeId, number>>;

export interface SkillUpgradeNodeDef {
  id: SkillUpgradeNodeId;
  name: string;
  shortName: string;
  branch: 'root' | 'tempo' | 'impact';
  maxRank: number;
  requires?: { id: SkillUpgradeNodeId; minRank: number };
  color: string;
  iconKey:
    | 'root_awaken'
    | 'cdr_mastery'
    | 'multishot'
    | 'arcane_surge'
    | 'weapon_reach'
    | 'parry_guard'
    | 'skill_power';
  descForKind: (kind: ActiveSkillDef['kind']) => string;
  tradeoffText?: string;
}

export interface ComputedSkillModifiers {
  /** Multiplicador final de Cooldown desta skill específica (ex: 0.72 = -28% CD) */
  cooldownMult: number;
  /** Multiplicador de dano/cura/escudo por instância (inclui trade-off do multicast!) */
  powerMult: number;
  /** Escala visual e física de projétil / raio de área / arco de corte (1.0 .. 1.66) */
  sizeMult: number;
  /** Projéteis / raios / lâminas / quedas extras (+0 .. +2) */
  extraCount: number;
  /** Ricochetes extras em paredes (+0 .. +2) ou +25% duração/escudo em utilitárias */
  extraBounces: number;
  /** Bônus de empurrão / duração para skills de área e utilidade (1.0 .. 1.5) */
  utilityMult: number;
  /** Se true, a cada 2ª conjuração dispara um Eco Fantasma (60% poder) após 0.34s! */
  hasEchoCast: boolean;
  /** Se true, aplica crítico garantido / status elemental reforçado */
  hasOvercharge: boolean;
  /** Pontos gastos nesta skill */
  pointsSpent: number;
}

export const SKILL_UPGRADE_NODES: SkillUpgradeNodeDef[] = [
  {
    id: 'focus',
    name: 'Maestria da Técnica',
    shortName: 'Maestria',
    branch: 'root',
    maxRank: 2,
    color: '#dfbe82',
    iconKey: 'root_awaken',
    descForKind: (k) =>
      k === 'utility'
        ? '+8% Escudo/Cura & -4% Recarga por nível (libera ambos os ramos).'
        : '+8% Dano Base & -4% Recarga por nível (libera ambos os ramos).',
  },
  // === RAMO ESQUERDO: CADÊNCIA & MULTIPLICAÇÃO ===
  {
    id: 'rapid_cast',
    name: 'Recarga Ágil',
    shortName: 'Mais Cast',
    branch: 'tempo',
    maxRank: 3,
    requires: { id: 'focus', minRank: 1 },
    color: '#63d2ff',
    iconKey: 'cdr_mastery',
    descForKind: () => '-10% Tempo de Recarga por nível (até -30% só nesta skill!).',
    tradeoffText: 'Equilíbrio: -3% dano por instância por nível.',
  },
  {
    id: 'multicast',
    name: 'Disparo Múltiplo',
    shortName: 'Múltiplos',
    branch: 'tempo',
    maxRank: 2,
    requires: { id: 'rapid_cast', minRank: 1 },
    color: '#ffe07d',
    iconKey: 'multishot',
    descForKind: (k) =>
      k === 'utility'
        ? '+1 Pulso / Lâmina Orbital / Cobertura extra por nível.'
        : '+1 Projétil / Raio / Impacto extra em leque por nível (até +2).',
    tradeoffText: 'Equilíbrio: cada projétil causa 72% (Nv.1) ou 58% (Nv.2) do dano base.',
  },
  {
    id: 'double_cast',
    name: 'Eco de Conjuração',
    shortName: 'Eco 2x',
    branch: 'tempo',
    maxRank: 1,
    requires: { id: 'multicast', minRank: 1 },
    color: '#7cf0a8',
    iconKey: 'arcane_surge',
    descForKind: () => 'A cada 2º uso desta skill, conjura um Eco Fantasma 0.34s depois (60% poder)!',
    tradeoffText: 'Equilíbrio: +8% Tempo de Recarga.',
  },
  // === RAMO DIREITO: IMPACTO, TAMANHO & RICOCHETE ===
  {
    id: 'colossal',
    name: 'Forma Colossal',
    shortName: 'Maior Área',
    branch: 'impact',
    maxRank: 3,
    requires: { id: 'focus', minRank: 1 },
    color: '#ff7b47',
    iconKey: 'weapon_reach',
    descForKind: (k) =>
      k === 'utility'
        ? '+20% Raio de Repulsão/Dash & +10% Escudo/Cura por nível.'
        : '+22% Tamanho do Projétil / Área de Explosão & +6% Dano por nível.',
    tradeoffText: 'Equilíbrio: +5% Tempo de Recarga por nível.',
  },
  {
    id: 'ricochet',
    name: 'Ricochete & Inércia',
    shortName: 'Ricochete',
    branch: 'impact',
    maxRank: 2,
    requires: { id: 'colossal', minRank: 1 },
    color: '#5ea3f2',
    iconKey: 'parry_guard',
    descForKind: (k) =>
      k === 'utility'
        ? '+25% Duração de Buffs/Lâminas & +25% Empurrão por nível.'
        : '+1 Ricochete em paredes (projéteis) & +20% Empurrão/Duração por nível.',
  },
  {
    id: 'overcharge',
    name: 'Sobrecarga Crítica',
    shortName: 'Sobrecarga',
    branch: 'impact',
    maxRank: 1,
    requires: { id: 'ricochet', minRank: 1 },
    color: '#d182ff',
    iconKey: 'skill_power',
    descForKind: (k) =>
      k === 'utility'
        ? '+32% Escudo/Cura & purifica debuffs elementais ao conjurar!'
        : '+32% Potência Final & aplica impacto crítico/status elemental reforçado!',
    tradeoffText: 'Equilíbrio: +16% Tempo de Recarga.',
  },
];

export function getSkillUpgradeNode(id: SkillUpgradeNodeId): SkillUpgradeNodeDef {
  return SKILL_UPGRADE_NODES.find((n) => n.id === id) ?? SKILL_UPGRADE_NODES[0];
}

export function getSkillPointsSpent(alloc?: SkillUpgradeAllocation): number {
  if (!alloc) return 0;
  let sum = 0;
  for (const n of SKILL_UPGRADE_NODES) {
    sum += alloc[n.id] ?? 0;
  }
  return sum;
}

/**
 * Orçamento máximo de pontos de especialização POR SKILL (cresce com o Nível do Herói + Potência Arcana).
 * Começa com 2 pontos grátis no Nível 1 e cresce até 8 pontos por skill (de um total de 14 possíveis),
 * forçando escolhas táticas reais em vez de maximizar tudo!
 */
export function getMaxSkillUpgradeBudget(heroLevel: number, skillPowerTalentLvl = 0): number {
  return Math.min(8, 2 + Math.floor(Math.max(0, heroLevel - 1) / 2) + Math.floor(skillPowerTalentLvl / 2));
}

export function isSkillUpgradeNodeUnlocked(
  nodeId: SkillUpgradeNodeId,
  alloc?: SkillUpgradeAllocation
): boolean {
  const def = getSkillUpgradeNode(nodeId);
  if (!def.requires) return true;
  return (alloc?.[def.requires.id] ?? 0) >= def.requires.minRank;
}

export function computeSkillModifiers(alloc?: SkillUpgradeAllocation): ComputedSkillModifiers {
  const focus = alloc?.focus ?? 0;
  const rapid = alloc?.rapid_cast ?? 0;
  const multi = alloc?.multicast ?? 0;
  const echo = alloc?.double_cast ?? 0;
  const colossal = alloc?.colossal ?? 0;
  const ricochet = alloc?.ricochet ?? 0;
  const overcharge = alloc?.overcharge ?? 0;

  // Cooldown: reduzido por Maestria + Recarga Ágil; aumentado levemente por Colossal / Eco / Sobrecarga
  const rawCd =
    1.0 -
    focus * 0.04 -
    rapid * 0.1 +
    colossal * 0.05 +
    echo * 0.08 +
    overcharge * 0.16;
  const cooldownMult = Number(Math.max(0.55, Math.min(1.4, rawCd)).toFixed(2));

  // Dano/Efeito por instância: trade-off matemático real para Multicast não quebrar o DPS!
  const multiPerProj = multi >= 2 ? 0.58 : multi === 1 ? 0.72 : 1.0;
  const rawPower =
    (1.0 + focus * 0.08 - rapid * 0.03 + colossal * 0.06 + overcharge * 0.32) * multiPerProj;
  const powerMult = Number(Math.max(0.45, rawPower).toFixed(2));

  const sizeMult = Number((1.0 + colossal * 0.22).toFixed(2));
  const utilityMult = Number((1.0 + colossal * 0.14 + ricochet * 0.25).toFixed(2));

  return {
    cooldownMult,
    powerMult,
    sizeMult,
    extraCount: multi,
    extraBounces: ricochet,
    utilityMult,
    hasEchoCast: echo > 0,
    hasOvercharge: overcharge > 0,
    pointsSpent: getSkillPointsSpent(alloc),
  };
}

/**
 * Gera uma especialização equilibrada automática para oponentes do Coliseu conforme a Dificuldade!
 */
export function buildColiseumSkillUpgrades(difficulty: number, seed: number): SkillUpgradeAllocation {
  if (difficulty <= 1) return { focus: 1 };
  const budget = Math.min(5, difficulty);
  if (seed % 2 === 0) {
    // Ramo Cadência & Múltiplos
    return {
      focus: 1,
      rapid_cast: Math.min(2, Math.max(1, budget - 1)),
      multicast: budget >= 3 ? 1 : 0,
      double_cast: budget >= 5 ? 1 : 0,
    };
  }
  // Ramo Colossal & Ricochete
  return {
    focus: 1,
    colossal: Math.min(2, Math.max(1, budget - 1)),
    ricochet: budget >= 3 ? 1 : 0,
    overcharge: budget >= 5 ? 1 : 0,
  };
}
