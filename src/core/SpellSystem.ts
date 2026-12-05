import { ElementId, Side } from './types';

export type ProjectileStyle =
  | 'fireball'
  | 'plasma_orb'
  | 'water_wave'
  | 'ice_shard'
  | 'rock_lance'
  | 'crystal_shard'
  | 'wind_blade'
  | 'solar_bolt'
  | 'void_orb'
  | 'singularity'
  | 'acid_glob'
  | 'spore_pod';

export type SynergyFxStyle =
  | 'steam_crest'
  | 'magma_core'
  | 'plasma_spear'
  | 'frost_star'
  | 'eclipse_crescent'
  | 'toxic_vortex';

let nextProjId = 1;

export interface SpellProjectileParams {
  owner: Side;
  element: ElementId;
  secondaryElement?: ElementId;
  style: ProjectileStyle;
  synergyFx?: SynergyFxStyle;
  synergyColor?: string;
  synergyColor2?: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  bouncesLeft?: number;
  homingStrength?: number;
  pierce?: boolean;
  clashPower?: number;
  knockback?: number;
  isUltimate?: boolean;
  visualScale?: number;
  forceCrit?: boolean;
  bonusCritChance?: number;
  aoeBlastRadius?: number;
  shieldShredMult?: number;
}

export class SpellProjectile {
  public readonly id: number;
  public readonly owner: Side;
  public readonly element: ElementId;
  public readonly secondaryElement?: ElementId;
  public readonly style: ProjectileStyle;
  public readonly synergyFx?: SynergyFxStyle;
  public readonly synergyColor?: string;
  public readonly synergyColor2?: string;

  public x: number;
  public y: number;
  public vx: number;
  public vy: number;
  public radius: number;
  public damage: number;
  public life: number;
  public readonly maxLife: number;
  public bouncesLeft: number;
  public homingStrength: number;
  public pierce: boolean;
  public clashPower: number;
  public knockback: number;
  public isUltimate: boolean;
  public visualScale: number;
  public forceCrit: boolean;
  public bonusCritChance: number;
  public aoeBlastRadius: number;
  public shieldShredMult: number;

  public age = 0;
  public angle: number;
  public trailAccum = 0;
  public hitTargetIds: Set<string> = new Set();

  constructor(p: SpellProjectileParams) {
    this.id = nextProjId++;
    this.owner = p.owner;
    this.element = p.element;
    this.secondaryElement = p.secondaryElement;
    this.style = p.style;
    this.synergyFx = p.synergyFx;
    this.synergyColor = p.synergyColor;
    this.synergyColor2 = p.synergyColor2;
    this.x = p.x;
    this.y = p.y;
    this.vx = p.vx;
    this.vy = p.vy;
    this.radius = p.radius;
    this.damage = p.damage;
    this.life = p.life;
    this.maxLife = p.life;
    this.bouncesLeft = p.bouncesLeft ?? 0;
    this.homingStrength = p.homingStrength ?? 0;
    this.pierce = p.pierce ?? false;
    this.clashPower = p.clashPower ?? 1;
    this.knockback = p.knockback ?? 75;
    this.isUltimate = p.isUltimate ?? false;
    this.visualScale = p.visualScale ?? 1.0;
    this.forceCrit = p.forceCrit ?? false;
    this.bonusCritChance = p.bonusCritChance ?? 0;
    this.aoeBlastRadius = p.aoeBlastRadius ?? 0;
    this.shieldShredMult = p.shieldShredMult ?? 1.0;
    this.angle = Math.atan2(p.vy, p.vx);
  }
}
