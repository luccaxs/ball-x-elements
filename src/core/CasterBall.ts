import {
  CombatLoadout,
  ElementId,
  Side,
  StatusEffect,
  StatusKind,
} from './types';
import { ElementConfig, getElement } from './ElementData';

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
    let spd = this.element.moveSpeed * this.loadout.moveSpeedMult;
    if (this.hasStatus('haste')) spd *= 1.24;
    if (this.hasStatus('wet')) spd *= 0.88;
    if (this.hasStatus('freeze')) spd = 0;
    return spd;
  }

  public get effectiveCastInterval(): number {
    let interval = this.element.castInterval / Math.max(0.5, this.loadout.castSpeedMult);
    if (this.hasStatus('haste')) interval *= 0.8;
    if (this.hasStatus('corrupt')) interval *= 1.18;
    if (this.hasStatus('freeze')) interval *= 2.2;
    return Math.max(0.42, interval);
  }

  public get scaledPrimaryDamage(): number {
    return Math.max(5, Math.round(this.element.baseDamage * this.loadout.damageMult));
  }

  public get scaledUltDamage(): number {
    return Math.max(8, Math.round(this.element.ultDamage * this.loadout.damageMult));
  }

  public get isTelegraphingCast(): boolean {
    return this.alive && this.castProgress >= 0.8;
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
}
