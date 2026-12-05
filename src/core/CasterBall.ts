import {
  CombatLoadout,
  ElementId,
  MobEntity,
  MobWeaponKind,
  Side,
  StatusEffect,
  StatusKind,
} from './types';
import { ElementConfig, getElement } from './ElementData';

export interface SpinningWeaponHitbox {
  index: number;
  kind: 'blade' | 'shield' | 'staff';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  angle: number;
  halfWidth: number;
  damageMult: number;
  knockback: number;
  canDamageBody: boolean;
  poisonOnHit?: boolean;
}

export function getMobWeaponBaseLength(weaponKind: MobWeaponKind): { length: number; halfWidth: number; canDamageBody: boolean } {
  switch (weaponKind) {
    case 'dagger':
      return { length: 16, halfWidth: 4.5, canDamageBody: true };
    case 'claws':
      return { length: 15, halfWidth: 6.5, canDamageBody: true };
    case 'spike':
      return { length: 15, halfWidth: 4.5, canDamageBody: true };
    case 'crystal':
      return { length: 13, halfWidth: 4.5, canDamageBody: true };
    case 'axe':
      return { length: 22, halfWidth: 7.5, canDamageBody: true };
    case 'hammer':
      return { length: 23, halfWidth: 8.0, canDamageBody: true };
    case 'trident':
      return { length: 22, halfWidth: 6.0, canDamageBody: true };
    case 'bow':
      return { length: 14, halfWidth: 5.5, canDamageBody: false };
    case 'staff':
      return { length: 17, halfWidth: 4.5, canDamageBody: false };
    case 'scythe':
      return { length: 27, halfWidth: 8.0, canDamageBody: true };
    case 'greatsword':
      return { length: 29, halfWidth: 7.5, canDamageBody: true };
  }
}

export function getMobWeaponHitbox(mob: MobEntity): SpinningWeaponHitbox {
  const base = getMobWeaponBaseLength(mob.weaponKind);
  const scale = mob.weaponScale || 1;
  const len = Math.round(base.length * scale);
  const hw = base.halfWidth * (0.85 + scale * 0.18);
  const c = Math.cos(mob.aimAngle);
  const s = Math.sin(mob.aimAngle);
  const rStart = mob.radius + 1;
  const rEnd = mob.radius + len;
  return {
    index: 0,
    kind: base.canDamageBody ? 'blade' : 'staff',
    x1: mob.x + c * rStart,
    y1: mob.y + s * rStart,
    x2: mob.x + c * rEnd,
    y2: mob.y + s * rEnd,
    angle: mob.aimAngle,
    halfWidth: hw,
    damageMult: 1,
    knockback: mob.kind === 'boss' ? 120 : mob.kind === 'orc' || mob.kind === 'golem' ? 100 : 75,
    canDamageBody: base.canDamageBody,
  };
}

export class CasterBall {
  public readonly side: Side;
  public element: ElementConfig;
  public loadout: CombatLoadout;

  public x: number;
  public y: number;
  public vx: number;
  public vy: number;
  public readonly radius = 15;

  public hp: number;
  public maxHp: number;
  public shield: number;
  public maxShield: number;
  public alive = true;

  public castProgress = 0;
  public ultCharge = 0;
  public castFlash = 0;
  public hitFlash = 0;

  public scaleX = 1;
  public scaleY = 1;
  public trailTimer = 0;
  public aimAngle = -Math.PI * 0.5;
  public spinDir: 1 | -1 = 1;
  public spinRecoil = 0;

  public statuses: StatusEffect[] = [];

  constructor(params: {
    side: Side;
    loadout: CombatLoadout;
    x: number;
    y: number;
  }) {
    this.side = params.side;
    this.loadout = params.loadout;
    this.element = getElement(params.loadout.elementId);

    this.x = params.x;
    this.y = params.y;

    const launchAngle =
      params.side === 'p1'
        ? -Math.PI * 0.5 + (Math.random() - 0.5) * 1.15
        : Math.PI * 0.5 + (Math.random() - 0.5) * 1.15;
    const spd = this.targetSpeed;
    this.vx = Math.cos(launchAngle) * spd;
    this.vy = Math.sin(launchAngle) * spd;

    this.maxHp = Math.max(100, Math.round(this.element.maxHp + this.loadout.bonusHp));
    this.hp = this.maxHp;
    const startSh = Math.max(0, Math.round(this.element.startShield + this.loadout.bonusShield));
    this.maxShield = Math.max(40, startSh + 24);
    this.shield = startSh;

    this.castProgress = params.side === 'p1' ? 0.4 : 0.2;
    this.aimAngle = Math.random() * Math.PI * 2;
    this.spinDir = params.side === 'p1' ? 1 : -1;
  }

  /**
   * Atualiza arma/elemento/gemas/skills AO VIVO sem reiniciar a arena de farm!
   */
  public applyLiveLoadout(next: CombatLoadout): void {
    const ratio = this.maxHp > 0 ? this.hp / this.maxHp : 1;
    this.loadout = next;
    this.element = getElement(next.elementId);
    this.maxHp = Math.max(100, Math.round(this.element.maxHp + next.bonusHp));
    this.hp = Math.min(this.maxHp, Math.max(1, Math.round(this.maxHp * Math.max(0.65, ratio))));
    const startSh = Math.max(0, Math.round(this.element.startShield + next.bonusShield));
    this.maxShield = Math.max(40, startSh + 24);
    this.shield = Math.max(this.shield, startSh);
    this.castFlash = 0.25;
  }

  public get elementId(): ElementId {
    return this.element.id;
  }

  public get mass(): number {
    return this.element.mass;
  }

  public get bounciness(): number {
    return this.element.bounciness;
  }

  public get targetSpeed(): number {
    // Ritmo mais calmo, pesado e tático (progressivo conforme build)
    let spd = this.element.moveSpeed * 0.62 * this.loadout.moveSpeedMult;
    if (this.hasStatus('haste')) spd *= 1.22;
    if (this.hasStatus('wet')) spd *= 0.88;
    if (this.hasStatus('freeze')) spd = 0;
    return spd;
  }

  public get effectiveCastInterval(): number {
    let interval = (this.element.castInterval * 1.28) / Math.max(0.5, this.loadout.castSpeedMult);
    if (this.hasStatus('haste')) interval *= 0.82;
    if (this.hasStatus('corrupt')) interval *= 1.18;
    if (this.hasStatus('freeze')) interval *= 2.2;
    return Math.max(0.68, interval);
  }

  public get scaledPrimaryDamage(): number {
    return Math.max(5, Math.round(this.element.baseDamage * this.loadout.damageMult));
  }

  public get scaledUltDamage(): number {
    return Math.max(8, Math.round(this.element.ultDamage * this.loadout.damageMult));
  }

  /**
   * Velocidade angular (rad/s) de giro do personagem e da arma, ligada diretamente à Velocidade de Ataque!
   */
  public get spinSpeed(): number {
    if (this.hasStatus('freeze')) return 0;
    const cls = this.loadout.heroClass ?? 'conjurador';
    const classMult =
      cls === 'assassino' ? 1.32 : cls === 'guerreiro' ? 1.08 : cls === 'atirador' ? 1.02 : 0.96;
    // Quanto menor o effectiveCastInterval (maior vel. de ataque), mais rápido gira!
    const atkFactor = 1.25 / Math.max(0.45, this.effectiveCastInterval);
    return Math.min(7.5, Math.max(1.4, 2.35 * classMult * atkFactor));
  }

  public get isTelegraphingCast(): boolean {
    const cls = this.loadout.heroClass ?? 'conjurador';
    return cls === 'conjurador' && this.alive && this.castProgress >= 0.8;
  }

  public get isUltReady(): boolean {
    return this.ultCharge >= 100;
  }

  public triggerSquash(nx: number, ny: number, intensity = 0.24): void {
    if (Math.abs(nx) >= Math.abs(ny)) {
      this.scaleX = 1 - intensity;
      this.scaleY = 1 + intensity;
    } else {
      this.scaleX = 1 + intensity;
      this.scaleY = 1 - intensity;
    }
  }

  public updateVisualTimers(dt: number): void {
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);
    if (this.castFlash > 0) this.castFlash = Math.max(0, this.castFlash - dt);
    if (Math.abs(this.spinRecoil) > 0.002) {
      this.spinRecoil *= Math.exp(-14 * dt);
    } else {
      this.spinRecoil = 0;
    }
    const lerp = Math.min(1, dt * 14);
    this.scaleX += (1 - this.scaleX) * lerp;
    this.scaleY += (1 - this.scaleY) * lerp;
  }

  public hasStatus(kind: StatusKind): boolean {
    return this.statuses.some((s) => s.kind === kind && s.duration > 0);
  }

  public addStatus(kind: StatusKind, duration: number): void {
    if (!this.alive) return;
    const existing = this.statuses.find((s) => s.kind === kind);
    if (existing) {
      existing.duration = Math.max(existing.duration, duration);
      existing.stacks = Math.min(3, existing.stacks + 1);
    } else {
      this.statuses.push({ kind, duration, tickTimer: 0.65, stacks: 1 });
    }
  }

  public clearStatus(kind: StatusKind): void {
    this.statuses = this.statuses.filter((s) => s.kind !== kind);
  }

  public addUltCharge(amount: number): void {
    if (!this.alive) return;
    this.ultCharge = Math.min(100, this.ultCharge + amount * this.loadout.ultChargeMult);
  }

  public addShield(amount: number): number {
    if (!this.alive || amount <= 0) return 0;
    const before = this.shield;
    this.shield = Math.min(this.maxShield, this.shield + Math.round(amount));
    return this.shield - before;
  }

  public heal(amount: number): number {
    if (!this.alive || amount <= 0) return 0;
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + Math.round(amount));
    return this.hp - before;
  }

  public fullRestore(): void {
    this.alive = true;
    this.hp = this.maxHp;
    this.shield = Math.max(0, Math.round(this.element.startShield + this.loadout.bonusShield));
    this.statuses = [];
  }

  public takeDamage(
    rawAmount: number,
    ignoreShield = false
  ): { totalLost: number; defeated: boolean } {
    if (!this.alive || rawAmount <= 0) {
      return { totalLost: 0, defeated: false };
    }
    let rem = Math.max(1, Math.round(rawAmount));
    let shieldLost = 0;

    if (!ignoreShield && this.shield > 0) {
      shieldLost = Math.min(this.shield, rem);
      this.shield -= shieldLost;
      rem -= shieldLost;
    }

    const hpLost = Math.min(this.hp, rem);
    this.hp -= hpLost;
    this.hitFlash = 0.14;
    this.addUltCharge(7);

    let defeated = false;
    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
      this.vx = 0;
      this.vy = 0;
      defeated = true;
    }

    return { totalLost: hpLost + shieldLost, defeated };
  }

  /**
   * Retorna os segmentos de colisão das armas giratórias (inclui o Cajado do Conjurador para choque arma-com-arma!).
   * Apenas armas físicas (canDamageBody=true) causam dano direto no corpo do inimigo; Conjurador usa projéteis.
   */
  public getSpinningWeaponHitboxes(): SpinningWeaponHitbox[] {
    const cls = this.loadout.heroClass ?? 'conjurador';
    const scale = this.loadout.weaponScale ?? 1;
    const arch = this.loadout.archetype;
    const off = this.loadout.offhandKind;
    const aim = this.aimAngle;
    const out: SpinningWeaponHitbox[] = [];

    const makeSeg = (
      index: number,
      kind: 'blade' | 'shield' | 'staff',
      ang: number,
      rStart: number,
      rEnd: number,
      halfWidth: number,
      damageMult: number,
      knockback: number,
      canDamageBody: boolean,
      poisonOnHit = false
    ): SpinningWeaponHitbox => {
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      return {
        index,
        kind,
        x1: this.x + c * rStart,
        y1: this.y + s * rStart,
        x2: this.x + c * rEnd,
        y2: this.y + s * rEnd,
        angle: ang,
        halfWidth,
        damageMult,
        knockback,
        canDamageBody,
        poisonOnHit,
      };
    };

    if (cls === 'conjurador') {
      // Cajado/Cetro participa do choque arma-com-arma (rebate lâminas inimigas sem dano!)
      out.push(
        makeSeg(0, 'staff', aim, this.radius + 1, this.radius + Math.round(18 * scale), 5.0, 0, 50, false)
      );
      return out;
    }

    if (cls === 'guerreiro') {
      const baseLen =
        arch === 'alabarda'
          ? 39
          : arch === 'espada_grande'
          ? 37
          : arch === 'sabre'
          ? 34
          : arch === 'clava'
          ? 30
          : arch === 'machado'
          ? 31
          : 33;
      const baseWidth =
        arch === 'espada_grande' || arch === 'clava' || arch === 'machado' ? 9.8 : 8.2;
      const dmgMult =
        arch === 'espada_grande'
          ? 1.24
          : arch === 'clava' || arch === 'machado'
          ? 1.18
          : arch === 'alabarda'
          ? 1.14
          : 1.08;
      const kb = arch === 'clava' ? 148 : arch === 'espada_grande' || arch === 'machado' ? 124 : 98;
      out.push(
        makeSeg(
          0,
          'blade',
          aim,
          this.radius + 1,
          this.radius + Math.round(baseLen * scale),
          baseWidth * (0.88 + scale * 0.14),
          dmgMult,
          kb,
          true
        )
      );
      if (off === 'espada_sec') {
        out.push(
          makeSeg(
            1,
            'blade',
            aim + Math.PI,
            this.radius + 1,
            this.radius + Math.round(29 * scale),
            7.2 * (0.88 + scale * 0.14),
            0.92,
            82,
            true
          )
        );
      } else if (off === 'escudo') {
        out.push(
          makeSeg(
            1,
            'shield',
            aim + Math.PI,
            this.radius + 4,
            this.radius + Math.round(16 * scale),
            9.5 * (0.88 + scale * 0.14),
            0.65,
            145,
            true
          )
        );
      }
      return out;
    }

    if (cls === 'assassino') {
      const toxic = off === 'veneno';
      const isKatana = arch === 'katana';
      out.push(
        makeSeg(
          0,
          'blade',
          aim,
          this.radius + 1,
          this.radius + Math.round((isKatana ? 31 : toxic ? 27 : 25) * scale),
          (isKatana ? 7.0 : 6.5) * (0.88 + scale * 0.14),
          isKatana ? 1.06 : 0.96,
          isKatana ? 72 : 60,
          true,
          toxic
        )
      );
      if (off === 'adaga_sec') {
        out.push(
          makeSeg(
            1,
            'blade',
            aim + Math.PI,
            this.radius + 1,
            this.radius + Math.round((isKatana ? 26 : 23) * scale),
            6.2 * (0.88 + scale * 0.14),
            0.88,
            58,
            true,
            false
          )
        );
      }
      return out;
    }

    // Atirador: arco/besta com lâmina frontal de contato próximo; disparos vêm das 3 Skills!
    out.push(
      makeSeg(
        0,
        'blade',
        aim,
        this.radius + 2,
        this.radius + Math.round(22 * scale),
        7.0 * (0.88 + scale * 0.14),
        0.82,
        70,
        true
      )
    );
    return out;
  }
}
