import { ARENA_H, ARENA_W, BOUNDS, GameEngine } from '../core/GameEngine';
import { CasterBall, getMobWeaponBaseLength } from '../core/CasterBall';
import { getHeroSkin } from '../core/ClassSkinData';
import { getElement } from '../core/ElementData';
import { SpellProjectile } from '../core/SpellSystem';
import { GroundHazard, MobEntity } from '../core/types';
import {
  drawElementEmblem,
  drawPixelCircleOutline,
  drawPixelDisc,
  drawPixelLine,
  drawShadedOrb,
  px,
} from './PixelArt';
import {
  blitRotated,
  drawImpactSprite,
  drawWeaponOnBody,
  getHeroWeaponSprite,
  getMobWeaponSprite,
  getOrbitSprite,
  getProjectileSprite,
  getSynergyProjectileSprite,
  HeroWeaponSpriteKind,
} from './SpriteAtlas';

/**
 * Renderizador 16-bit de Fantasia Elemental com 3 ambientes vivos:
 * - Santuário (Farm Infinito contra mobs e chefes)
 * - Mina Cristalina (Farm de Gemas)
 * - Coliseu Dourado (Duelo 1x1)
 */
export class ArenaRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private animTime = 0;

  constructor(canvas: HTMLCanvasElement) {
    canvas.width = ARENA_W;
    canvas.height = ARENA_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Falha ao obter contexto 2D.');
    this.ctx = ctx;
    this.ctx.imageSmoothingEnabled = false;
  }

  public render(engine: GameEngine, dt: number): void {
    this.animTime += dt;
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;

    ctx.save();
    if (engine.screenShake > 0) {
      const mag = Math.ceil(engine.screenShake * 10);
      ctx.translate(
        Math.round((Math.random() - 0.5) * 2 * mag),
        Math.round((Math.random() - 0.5) * 2 * mag)
      );
    }

    this.drawArenaBackdrop(ctx, engine);
    this.drawMagicCircles(ctx, engine);
    this.drawHazards(ctx, engine.hazards);
    this.drawAfterimages(ctx, engine);
    for (const mob of engine.mobs) {
      this.drawMob(ctx, mob);
    }
    if (engine.respawnTimer <= 0) {
      this.drawCaster(ctx, engine.p1, false);
    } else if (engine.deathAnimTimer > 0) {
      this.drawHeroDeathFX(ctx, engine);
    }
    if (engine.p2) this.drawCaster(ctx, engine.p2, engine.coliseumIsBoss);

    this.drawOrbitBlades(ctx, engine);
    this.drawProjectiles(ctx, engine.projectiles);
    this.drawSlashArcs(ctx, engine);
    this.drawSkyStrikes(ctx, engine);
    this.drawBeams(ctx, engine);
    this.drawLightningBolts(ctx, engine);
    this.drawImpacts(ctx, engine);
    this.drawShockwaves(ctx, engine);
    this.drawParticles(ctx, engine);
    this.drawFloatingNumbers(ctx, engine);
    this.drawBanner(ctx, engine);

    ctx.restore();
  }

  private drawHeroDeathFX(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const progress = 1 - Math.max(0, engine.deathAnimTimer / Math.max(0.1, engine.deathAnimMax)); // 0 -> 1
    const ix = Math.round(engine.deathX);
    const iy = Math.round(engine.deathY);

    ctx.save();
    // Vinheta carmesim dramática estilo Souls-like pulsando nas bordas da arena
    const vigAlpha = Math.max(0, (1 - progress) * 0.32);
    ctx.fillStyle = `rgba(145, 16, 26, ${vigAlpha.toFixed(3)})`;
    ctx.fillRect(BOUNDS.left, BOUNDS.top, BOUNDS.right - BOUNDS.left, BOUNDS.bottom - BOUNDS.top);

    // 8 estilhaços metálicos e chamas saindo da esfera destruída
    const shardDist = 6 + progress * 44;
    const shardAlpha = Math.max(0, 1 - progress * 1.15);
    if (shardAlpha > 0) {
      ctx.globalAlpha = shardAlpha;
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8 + progress * 1.4;
        const sx = Math.round(ix + Math.cos(a) * shardDist);
        const sy = Math.round(iy + Math.sin(a) * shardDist);
        px(ctx, sx - 2, sy - 2, 4, 4, '#0b090a');
        px(ctx, sx - 1, sy - 1, 2, 2, i % 2 === 0 ? '#e43b44' : '#ffe07d');
      }
      // Anel de choque carmesim expandindo
      drawPixelCircleOutline(ctx, ix, iy, Math.round(10 + progress * 42), '#e43b44', false);
      drawPixelCircleOutline(ctx, ix, iy, Math.round(6 + progress * 26), '#ffe07d', true, progress * 6);
    }

    // Alma espectral subindo suavemente do local da queda
    const spiritY = Math.round(iy - progress * 36);
    const spiritAlpha = Math.sin(progress * Math.PI) * 0.85;
    if (spiritAlpha > 0.04) {
      ctx.globalAlpha = spiritAlpha;
      drawPixelDisc(ctx, ix, spiritY, 5, '#ffe07d', '#5c141c');
      px(ctx, ix - 1, spiritY - 1, 2, 2, '#ffffff');
    }
    ctx.restore();
  }

  private drawAfterimages(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const ai of engine.afterimages) {
      const a = Math.max(0, ai.life / ai.maxLife);
      ctx.save();
      ctx.globalAlpha = a * 0.45;
      drawPixelDisc(ctx, Math.round(ai.x), Math.round(ai.y), Math.round(ai.radius), ai.color);
      ctx.globalAlpha = a * 0.7;
      drawPixelCircleOutline(ctx, Math.round(ai.x), Math.round(ai.y), Math.round(ai.radius), '#ffffff', true, 0);
      ctx.restore();
    }
  }

  private drawOrbitBlades(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const b of engine.orbitBlades) {
      const ownerBall = b.owner === 'p1' ? engine.p1 : engine.p2;
      if (!ownerBall?.alive) continue;
      const bx = ownerBall.x + Math.cos(b.angle) * b.radius;
      const by = ownerBall.y + Math.sin(b.angle) * b.radius;
      const tangent = b.angle + Math.PI * 0.5;
      const spr = getOrbitSprite(b.style, b.element);
      blitRotated(ctx, spr.canvas, bx, by, tangent, Math.floor(spr.canvas.width * 0.5), spr.cy);
    }
  }

  private drawSlashArcs(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const s of engine.slashes) {
      const t = 1 - Math.max(0, s.life / s.maxLife);
      const alpha = Math.max(0, 1 - t * t);
      const r = s.radius * (0.84 + t * 0.22);
      const steps = 14;

      ctx.save();
      for (let i = 0; i < steps; i++) {
        const f1 = i / steps;
        const f2 = (i + 1) / steps;
        const a1 = s.startAngle + (s.endAngle - s.startAngle) * f1;
        const a2 = s.startAngle + (s.endAngle - s.startAngle) * f2;
        const taper = Math.sin(f1 * Math.PI);
        const w = Math.max(1, Math.round(Math.min(5, s.thickness * 0.7) * taper * (1 - t * 0.45)));

        const x1 = s.x + Math.cos(a1) * r;
        const y1 = s.y + Math.sin(a1) * r;
        const x2 = s.x + Math.cos(a2) * r;
        const y2 = s.y + Math.sin(a2) * r;

        ctx.globalAlpha = alpha * 0.85;
        drawPixelLine(ctx, x1, y1, x2, y2, s.color, w);
        if (w >= 2) {
          drawPixelLine(ctx, x1, y1, x2, y2, s.coreColor, 1);
        }
      }
      ctx.restore();
    }
  }

  private drawSkyStrikes(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const st of engine.skyStrikes) {
      const p = 1 - Math.max(0, st.life / st.maxLife); // 0 -> 1
      const ix = Math.round(st.x);
      const iy = Math.round(st.y);

      ctx.save();
      if (st.kind === 'pillar') {
        // Pilar celestial de energia descendo do topo!
        const w = Math.max(2, Math.round(st.radius * 0.65 * (1 - p * 0.65)));
        ctx.globalAlpha = (1 - p) * 0.45;
        px(ctx, ix - w, BOUNDS.top, w * 2, Math.max(4, iy - BOUNDS.top), st.color);
        ctx.globalAlpha = (1 - p) * 0.92;
        px(ctx, ix - Math.max(1, Math.floor(w * 0.5)), BOUNDS.top, Math.max(2, w), Math.max(4, iy - BOUNDS.top), st.secondaryColor);
        drawPixelCircleOutline(ctx, ix, iy, Math.round(st.radius * (0.4 + p * 0.8)), st.color, false);
        drawPixelDisc(ctx, ix, iy, Math.max(3, Math.round(w * 0.9)), '#ffffff');
      } else if (st.kind === 'arrow') {
        // Flecha elemental veloz rasgando do céu ao solo!
        const fall = Math.min(1, p * 2.2);
        const curX = ix + Math.round((1 - fall) * 26);
        const curY = iy - Math.round((1 - fall) * 76);
        ctx.globalAlpha = 1 - p * 0.7;
        drawPixelLine(ctx, curX + 6, curY - 16, curX, curY, st.color, 4);
        drawPixelLine(ctx, curX + 5, curY - 14, curX, curY, '#ffffff', 2);
        if (fall >= 0.85) {
          ctx.globalAlpha = (1 - p) * 0.9;
          drawPixelCircleOutline(ctx, ix, iy, Math.round(st.radius * p), st.secondaryColor, false);
        }
      } else {
        // Meteoro / Lança de Gelo caindo em diagonal com explosão!
        const fall = Math.min(1, p * 2.0);
        const curX = ix - Math.round((1 - fall) * 32);
        const curY = iy - Math.round((1 - fall) * 78);
        ctx.globalAlpha = 1 - p * 0.65;
        drawPixelLine(ctx, curX - 10, curY - 22, curX, curY, st.color, 6);
        drawPixelDisc(ctx, curX, curY, st.kind === 'ice' ? 5 : 7, st.color, '#0b090a');
        drawPixelDisc(ctx, curX, curY, 3, '#ffffff');
        if (fall >= 0.8) {
          ctx.globalAlpha = (1 - p) * 0.85;
          drawPixelDisc(ctx, ix, iy, Math.round(st.radius * p), st.color);
          drawPixelCircleOutline(ctx, ix, iy, Math.round(st.radius * (0.5 + p * 0.7)), st.secondaryColor, false);
        }
      }
      ctx.restore();
    }
  }

  private drawMagicCircles(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const { left, right, top, bottom } = BOUNDS;
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, right - left, bottom - top);
    ctx.clip();

    for (const mc of engine.magicCircles) {
      const ix = Math.round(mc.x);
      const iy = Math.round(mc.y);
      const r = Math.round(mc.radius);
      const alpha = Math.max(0, Math.min(1, mc.life / mc.maxLife));

      ctx.save();
      // Halo discreto e elegante (sem poluir o fundo!)
      ctx.globalAlpha = alpha * 0.1;
      drawPixelDisc(ctx, ix, iy, r, mc.color);
      ctx.globalAlpha = alpha * 0.55;
      drawPixelCircleOutline(ctx, ix, iy, r, mc.color, false);
      if (r > 12) {
        drawPixelCircleOutline(ctx, ix, iy, Math.round(r * 0.72), mc.secondaryColor, true, mc.rotation * 3);
      }
      ctx.globalAlpha = alpha * 0.42;
      for (let tri = 0; tri < 2; tri++) {
        for (let k = 0; k < 3; k++) {
          const a1 = mc.rotation + tri * (Math.PI / 3) + (k * Math.PI * 2) / 3;
          const a2 = mc.rotation + tri * (Math.PI / 3) + (((k + 1) % 3) * Math.PI * 2) / 3;
          drawPixelLine(
            ctx,
            ix + Math.cos(a1) * (r * 0.84),
            iy + Math.sin(a1) * (r * 0.84),
            ix + Math.cos(a2) * (r * 0.84),
            iy + Math.sin(a2) * (r * 0.84),
            tri === 0 ? mc.color : mc.secondaryColor,
            1
          );
        }
      }
      ctx.restore();
    }

    ctx.restore();
  }

  private drawArenaBackdrop(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const { left, right, top, bottom } = BOUNDS;
    const innerW = right - left;
    const innerH = bottom - top;
    const cx = Math.round(ARENA_W * 0.5);
    const cy = Math.round(ARENA_H * 0.5);

    const mapTheme = engine.store.getActiveMap().theme;

    // Moldura de alvenaria de pedra gótica em volta da arena (inspirada na referência!)
    const drawGothicMasonry = (outerCol: string, brickCol: string, trimCol: string) => {
      px(ctx, 0, 0, ARENA_W, ARENA_H, '#0d0b0d');
      px(ctx, left - 11, top - 11, innerW + 22, innerH + 22, outerCol);
      // Tijolos sutis nas bordas superior/inferior e laterais
      for (let x = left - 10; x < right + 8; x += 14) {
        px(ctx, x, top - 10, 12, 4, brickCol);
        px(ctx, x, bottom + 6, 12, 4, brickCol);
      }
      for (let y = top - 6; y < bottom + 6; y += 14) {
        px(ctx, left - 10, y, 4, 12, brickCol);
        px(ctx, right + 6, y, 4, 12, brickCol);
      }
      // Filigrana dourada / metálica dupla interna
      px(ctx, left - 5, top - 5, innerW + 10, innerH + 10, '#141112');
      px(ctx, left - 4, top - 4, innerW + 8, 1, trimCol);
      px(ctx, left - 4, bottom + 3, innerW + 8, 1, trimCol);
      px(ctx, left - 4, top - 4, 1, innerH + 8, trimCol);
      px(ctx, right + 3, top - 4, 1, innerH + 8, trimCol);
      // Pontinhos de canto em ouro antigo
      px(ctx, left - 5, top - 5, 2, 2, '#f0d28b');
      px(ctx, right + 3, top - 5, 2, 2, '#f0d28b');
      px(ctx, left - 5, bottom + 3, 2, 2, '#f0d28b');
      px(ctx, right + 3, bottom + 3, 2, 2, '#f0d28b');
      px(ctx, left - 2, top - 2, innerW + 4, innerH + 4, '#100d0e');
    };

    if (engine.mode === 'coliseum') {
      // === TEMA COLISEU GÓTICO (OBSIDIANA & OURO ANTIGO — FIEL À REFERÊNCIA!) ===
      drawGothicMasonry('#1c191a', '#2b2626', '#9e8253');

      // Piso xadrez escuro de pedra polida
      px(ctx, left, top, innerW, innerH, '#252120');
      const tile = 16;
      for (let y = top; y < bottom; y += tile) {
        for (let x = left; x < right; x += tile) {
          const tx = Math.floor((x - left) / tile);
          const ty = Math.floor((y - top) / tile);
          if ((tx + ty) % 2 === 0) {
            px(ctx, x, y, Math.min(tile, right - x), Math.min(tile, bottom - y), '#2d2826');
          }
        }
      }

      // Círculos rúnicos centrais sutis do Coliseu
      drawPixelCircleOutline(ctx, cx, cy, 52, '#614e36', false);
      drawPixelCircleOutline(ctx, cx, cy, 44, '#473928', true, this.animTime * 1.4);
      drawPixelCircleOutline(ctx, cx, cy, 18, '#614e36', false);
      for (let x = left + 8; x < right - 8; x += 6) {
        if (Math.abs(x - cx) > 56) px(ctx, x, cy, 3, 1, '#4f402e');
      }
    } else if (engine.mode === 'gem_mine') {
      // === TEMA MINA DE GEMAS (CAVERNA CRISTALINA) ===
      drawGothicMasonry('#131930', '#1f2a4f', '#6bcde0');

      px(ctx, left, top, innerW, innerH, '#121630');
      const tile = 16;
      for (let y = top; y < bottom; y += tile) {
        for (let x = left; x < right; x += tile) {
          const tx = Math.floor((x - left) / tile);
          const ty = Math.floor((y - top) / tile);
          if ((tx + ty) % 2 === 0) {
            px(ctx, x, y, Math.min(tile, right - x), Math.min(tile, bottom - y), '#161c3d');
          }
          if ((tx * 3 + ty * 7) % 10 === 0) {
            px(ctx, x + 6, y + 6, 2, 2, '#2ce8f5');
          }
        }
      }
      drawPixelCircleOutline(ctx, cx, cy, 46, '#284578', true, this.animTime * 3);
    } else {
      // === TEMA DINÂMICO DO BIOMA / MASMORRA SELECIONADA NO MAPA! ===
      drawGothicMasonry(mapTheme.borderOuter, mapTheme.borderInner, mapTheme.trimGold);

      px(ctx, left, top, innerW, innerH, mapTheme.floorB);
      const tile = 16;
      for (let y = top; y < bottom; y += tile) {
        for (let x = left; x < right; x += tile) {
          const tx = Math.floor((x - left) / tile);
          const ty = Math.floor((y - top) / tile);
          if ((tx + ty) % 2 === 0) {
            px(ctx, x, y, Math.min(tile, right - x), Math.min(tile, bottom - y), mapTheme.floorA);
          }
          if ((tx * 7 + ty * 13) % 11 === 0) {
            px(ctx, x + 3, y + 4, 3, 1, mapTheme.borderInner);
          }
        }
      }

      drawPixelCircleOutline(ctx, cx, cy, 46, mapTheme.ringColor, false);
      drawPixelCircleOutline(ctx, cx, cy, 38, mapTheme.borderInner, true, this.animTime * 1.8);
      drawPixelCircleOutline(ctx, cx, cy, 18, mapTheme.ringColor, false);
    }

    // 4 Braseiros ou Cristais animados nos cantos (cores adaptadas ao Bioma!)
    const corners = [
      [left + 9, top + 9],
      [right - 10, top + 9],
      [left + 9, bottom - 10],
      [right - 10, bottom - 10],
    ];
    const flicker = Math.floor(this.animTime * 9);
    const tGlow = engine.mode === 'coliseum' ? '#c88032' : mapTheme.torchGlow;
    const tMid = engine.mode === 'coliseum' ? '#feae34' : mapTheme.torchMid;
    const tCore = engine.mode === 'coliseum' ? '#fff3a1' : mapTheme.torchCore;

    for (let i = 0; i < corners.length; i++) {
      const [bx, by] = corners[i];
      if (engine.mode === 'gem_mine') {
        drawPixelDisc(ctx, bx, by, 4, '#1f4e78', '#090b17');
        px(ctx, bx - 1, by - 4, 3, 5, '#2ce8f5');
        px(ctx, bx, by - 3, 1, 2, '#ffffff');
      } else {
        drawPixelDisc(ctx, bx, by, 4, '#3a3028', '#0d0b0d');
        ctx.save();
        ctx.globalAlpha = 0.14 + ((flicker + i) % 2) * 0.04;
        drawPixelDisc(ctx, bx, by, 17, tGlow);
        ctx.globalAlpha = 0.24 + ((flicker + i) % 2) * 0.05;
        drawPixelDisc(ctx, bx, by, 9, tMid);
        ctx.restore();
        const fH = 2 + ((flicker + i) % 3);
        px(ctx, bx - 2, by - 1, 5, 2, tGlow);
        px(ctx, bx - 1, by - fH, 3, fH + 1, tMid);
        px(ctx, bx, by - fH + 1, 1, 2, tCore);
      }
    }

    // Partículas atmosféricas sutis do bioma (brasas, neve, esporos, poeira dourada, faíscas)
    ctx.save();
    for (let i = 0; i < 12; i++) {
      const seed = i * 37.7;
      const speed = 10 + (i % 4) * 4;
      const ex = left + 8 + ((seed * 13 + Math.sin(this.animTime * 0.9 + i) * 14) % (innerW - 16) + (innerW - 16)) % (innerW - 16);
      const ey = bottom - 6 - ((this.animTime * speed + seed * 9) % (innerH - 12));
      ctx.globalAlpha = 0.26 + ((i + flicker) % 3) * 0.12;
      px(
        ctx,
        ex,
        ey,
        i % 3 === 0 ? 2 : 1,
        i % 3 === 0 ? 2 : 1,
        engine.mode === 'gem_mine'
          ? '#73eff7'
          : engine.mode === 'coliseum'
          ? i % 2 === 0
            ? '#feae34'
            : '#c8ab78'
          : i % 2 === 0
          ? mapTheme.moteA
          : mapTheme.moteB
      );
    }
    ctx.restore();
  }

  private drawMob(ctx: CanvasRenderingContext2D, mob: MobEntity): void {
    const ix = Math.round(mob.x);
    const iy = Math.round(mob.y);
    const pal = getElement(mob.element).palette;
    const hit = mob.hitFlash > 0;
    const bob = Math.round(Math.sin(this.animTime * 8 + ix * 0.4) * 1.1);
    const flap = Math.sin(this.animTime * 14 + iy) > 0 ? -2 : 1;

    // Sombra no chão
    ctx.save();
    ctx.globalAlpha = 0.44;
    drawPixelDisc(ctx, ix + 1, iy + mob.radius * 0.55, Math.round(mob.radius * 0.9), '#06060b');
    ctx.restore();

    if (mob.kind === 'boss') {
      const arch = mob.bossArchetype ?? 'dragon';
      // Aura épica de chefe
      drawPixelCircleOutline(ctx, ix, iy, mob.radius + 4, '#e43b44', true, -this.animTime * 7);
      drawPixelCircleOutline(ctx, ix, iy, mob.radius + 2, pal.light, true, this.animTime * 5);

      if (arch === 'dragon') {
        // Asas dracônicas pixeladas
        const wingCol = hit ? '#ffffff' : pal.dark;
        const wingEdge = hit ? '#ffffff' : pal.mid;
        px(ctx, ix - 22, iy - 6 + flap, 10, 8, '#0b090a');
        px(ctx, ix - 21, iy - 5 + flap, 8, 6, wingCol);
        px(ctx, ix - 19, iy - 4 + flap, 6, 3, wingEdge);
        px(ctx, ix + 12, iy - 6 + flap, 10, 8, '#0b090a');
        px(ctx, ix + 13, iy - 5 + flap, 8, 6, wingCol);
        px(ctx, ix + 13, iy - 4 + flap, 6, 3, wingEdge);
        // Corpo + chifres de dragão
        drawShadedOrb(ctx, ix, iy, mob.radius, pal, mob.scaleX, mob.scaleY, hit);
        px(ctx, ix - 11, iy - 16, 4, 7, '#0b090a');
        px(ctx, ix - 10, iy - 15, 2, 5, '#dfbe82');
        px(ctx, ix + 7, iy - 16, 4, 7, '#0b090a');
        px(ctx, ix + 8, iy - 15, 2, 5, '#dfbe82');
        // Olhos ferozes dracônicos
        px(ctx, ix - 7, iy - 4, 5, 3, '#0b090a');
        px(ctx, ix + 2, iy - 4, 5, 3, '#0b090a');
        px(ctx, ix - 6, iy - 3, 3, 2, '#fee761');
        px(ctx, ix + 3, iy - 3, 3, 2, '#fee761');
        px(ctx, ix - 4, iy + 4, 8, 2, '#fff4c2');
      } else if (arch === 'lich') {
        // Manto espectral + crânio coroado
        drawShadedOrb(ctx, ix, iy + 2, mob.radius - 1, { outline: '#0b090a', dark: '#211333', mid: '#4a236b', light: pal.light, highlight: '#ffffff' }, mob.scaleX, mob.scaleY, hit);
        // Crânio central
        px(ctx, ix - 7, iy - 9, 14, 12, '#0b090a');
        px(ctx, ix - 6, iy - 8, 12, 10, hit ? '#ffffff' : '#e6dfd3');
        px(ctx, ix - 4, iy - 4, 3, 3, '#0b090a');
        px(ctx, ix + 1, iy - 4, 3, 3, '#0b090a');
        px(ctx, ix - 3, iy - 3, 2, 2, '#73eff7');
        px(ctx, ix + 2, iy - 3, 2, 2, '#73eff7');
        // Coroa de ferro
        px(ctx, ix - 7, iy - 13, 14, 4, '#dfbe82');
        px(ctx, ix - 1, iy - 15, 3, 3, '#73eff7');
      } else if (arch === 'demon_lord') {
        // Asas de morcego + chifres curvados
        px(ctx, ix - 21, iy - 4 + flap, 9, 7, hit ? '#ffffff' : '#5e1420');
        px(ctx, ix + 12, iy - 4 + flap, 9, 7, hit ? '#ffffff' : '#5e1420');
        drawShadedOrb(ctx, ix, iy, mob.radius, { outline: '#0b090a', dark: '#540f19', mid: '#a81e2c', light: '#ff5e5e', highlight: '#ffe0a8' }, mob.scaleX, mob.scaleY, hit);
        px(ctx, ix - 12, iy - 16, 4, 8, '#1f191a');
        px(ctx, ix + 8, iy - 16, 4, 8, '#1f191a');
        px(ctx, ix - 6, iy - 3, 4, 3, '#fee761');
        px(ctx, ix + 2, iy - 3, 4, 3, '#fee761');
        px(ctx, ix - 4, iy + 5, 8, 2, '#0b090a');
      } else {
        // Rei Orc: pele verde-escura, ombreiras de ferro, presas e coroa
        drawShadedOrb(ctx, ix, iy, mob.radius, { outline: '#0b090a', dark: '#1f4222', mid: '#3a7038', light: '#68a852', highlight: '#c9f0a8' }, mob.scaleX, mob.scaleY, hit);
        px(ctx, ix - 15, iy - 3, 6, 8, '#4a505c');
        px(ctx, ix + 9, iy - 3, 6, 8, '#4a505c');
        px(ctx, ix - 6, iy - 4, 4, 2, '#e43b44');
        px(ctx, ix + 2, iy - 4, 4, 2, '#e43b44');
        // Presas brancas
        px(ctx, ix - 5, iy + 4, 2, 4, '#fff8ea');
        px(ctx, ix + 3, iy + 4, 2, 4, '#fff8ea');
        // Coroa dourada
        px(ctx, ix - 6, iy - mob.radius - 3, 13, 3, '#ffcd75');
        px(ctx, ix - 1, iy - mob.radius - 6, 3, 3, '#fee761');
      }
    } else if (mob.kind === 'geode') {
      const c1 = hit ? '#ffffff' : '#2ce8f5';
      const c2 = hit ? '#ffffff' : '#c062d9';
      drawPixelDisc(ctx, ix, iy, mob.radius, '#262b44', '#090b17');
      px(ctx, ix - 4, iy - 6, 3, 8, c1);
      px(ctx, ix + 1, iy - 5, 3, 7, c2);
      px(ctx, ix - 1, iy - 8, 3, 9, '#ffffff');
    } else if (mob.kind === 'goblin') {
      // Goblin Saqueador: orelhas pontudas verdes, capuz marrom e adaga!
      const skin = hit ? '#ffffff' : '#58a846';
      const dark = hit ? '#ffffff' : '#2c5c26';
      // Orelhas pontudas
      px(ctx, ix - 11, iy - 4 + bob, 4, 3, '#0b090a');
      px(ctx, ix - 10, iy - 3 + bob, 3, 2, skin);
      px(ctx, ix + 7, iy - 4 + bob, 4, 3, '#0b090a');
      px(ctx, ix + 7, iy - 3 + bob, 3, 2, skin);
      // Corpo/Cabeça
      drawPixelDisc(ctx, ix, iy + bob, mob.radius - 1, skin, '#0b090a');
      px(ctx, ix - 6, iy + 2 + bob, 12, 5, dark);
      // Olhos amarelos travessos
      px(ctx, ix - 4, iy - 2 + bob, 2, 2, '#fee761');
      px(ctx, ix + 2, iy - 2 + bob, 2, 2, '#fee761');
      // Adaga brilhante na lateral
      px(ctx, ix + 7, iy + 1 + bob, 2, 6, '#d8e6f2');
      px(ctx, ix + 6, iy + 5 + bob, 4, 2, '#9c6b42');
    } else if (mob.kind === 'skeleton') {
      // Esqueleto Arqueiro: crânio branco, costelas e arco!
      const bone = hit ? '#ffffff' : '#e6dfd3';
      const shade = hit ? '#ffffff' : '#a89f95';
      // Arco ossudo
      px(ctx, ix - 10, iy - 6, 2, 12, '#7d522e');
      px(ctx, ix - 9, iy - 4, 1, 8, '#cfc6b8');
      // Crânio + corpo
      px(ctx, ix - 5, iy - 8, 10, 9, '#0b090a');
      px(ctx, ix - 4, iy - 7, 8, 7, bone);
      px(ctx, ix - 3, iy - 4, 2, 2, '#0b090a');
      px(ctx, ix + 1, iy - 4, 2, 2, '#0b090a');
      px(ctx, ix - 3, iy - 4, 1, 1, pal.light);
      px(ctx, ix + 1, iy - 4, 1, 1, pal.light);
      // Costelas
      px(ctx, ix - 4, iy + 1, 8, 6, '#0b090a');
      px(ctx, ix - 3, iy + 2, 6, 1, shade);
      px(ctx, ix - 3, iy + 4, 6, 1, shade);
      px(ctx, ix - 1, iy + 1, 2, 5, bone);
    } else if (mob.kind === 'orc') {
      // Orc Berserker: grande corpo verde-musgo, ombreiras de aço, presas brancas!
      const skin = hit ? '#ffffff' : '#3d7839';
      drawShadedOrb(ctx, ix, iy, mob.radius, { outline: '#0b090a', dark: '#1e421f', mid: skin, light: '#68ad57', highlight: '#bce89e' }, mob.scaleX, mob.scaleY, hit);
      // Ombreiras metálicas
      px(ctx, ix - 12, iy - 2, 4, 6, '#566070');
      px(ctx, ix + 8, iy - 2, 4, 6, '#566070');
      // Olhos vermelhos + presas
      px(ctx, ix - 5, iy - 3, 3, 2, '#e43b44');
      px(ctx, ix + 2, iy - 3, 3, 2, '#e43b44');
      px(ctx, ix - 4, iy + 3, 2, 3, '#fff9ea');
      px(ctx, ix + 2, iy + 3, 2, 3, '#fff9ea');
    } else if (mob.kind === 'wolf') {
      // Lobo Sombrio (Warg): orelhas pontudas, pelagem cinza-escura e olhos rubros!
      const fur = hit ? '#ffffff' : '#4a4e5c';
      const furLight = hit ? '#ffffff' : '#7b8296';
      px(ctx, ix - 7, iy - 10 + bob, 4, 5, '#0b090a');
      px(ctx, ix - 6, iy - 9 + bob, 2, 3, furLight);
      px(ctx, ix + 3, iy - 10 + bob, 4, 5, '#0b090a');
      px(ctx, ix + 4, iy - 9 + bob, 2, 3, furLight);
      drawPixelDisc(ctx, ix, iy + bob, mob.radius - 1, fur, '#0b090a');
      px(ctx, ix - 4, iy + 1 + bob, 8, 4, furLight);
      px(ctx, ix - 4, iy - 2 + bob, 2, 2, '#ff3b4a');
      px(ctx, ix + 2, iy - 2 + bob, 2, 2, '#ff3b4a');
      px(ctx, ix - 1, iy + 2 + bob, 2, 2, '#0b090a');
    } else if (mob.kind === 'cultist') {
      // Cultista Arcano: capuz pontudo sombrio, manto roxo/elemental e olhos brilhantes!
      const robe = hit ? '#ffffff' : '#3d1c54';
      const trim = hit ? '#ffffff' : pal.light;
      // Capuz triangular
      px(ctx, ix - 2, iy - 11, 4, 3, '#0b090a');
      px(ctx, ix - 5, iy - 8, 10, 4, robe);
      px(ctx, ix - 7, iy - 4, 14, 12, '#0b090a');
      px(ctx, ix - 6, iy - 3, 12, 10, robe);
      // Rosto nas sombras + olhos brilhantes
      px(ctx, ix - 4, iy - 5, 8, 5, '#0b090a');
      px(ctx, ix - 3, iy - 3, 2, 2, trim);
      px(ctx, ix + 1, iy - 3, 2, 2, trim);
      // Runas douradas no manto
      px(ctx, ix - 1, iy + 1, 2, 5, '#dfbe82');
    } else if (mob.kind === 'demon') {
      // Demônio Abissal: asas de morcego, chifres e aura ígnea!
      const body = hit ? '#ffffff' : '#b82532';
      px(ctx, ix - 14, iy - 3 + flap, 5, 6, hit ? '#ffffff' : '#5e1420');
      px(ctx, ix + 9, iy - 3 + flap, 5, 6, hit ? '#ffffff' : '#5e1420');
      drawPixelDisc(ctx, ix, iy, mob.radius - 1, body, '#0b090a');
      // Chifres
      px(ctx, ix - 7, iy - 12, 3, 5, '#1a1517');
      px(ctx, ix + 4, iy - 12, 3, 5, '#1a1517');
      // Olhos amarelos
      px(ctx, ix - 4, iy - 2, 3, 2, '#fee761');
      px(ctx, ix + 1, iy - 2, 3, 2, '#fee761');
      px(ctx, ix - 3, iy + 3, 6, 2, '#0b090a');
    } else if (mob.kind === 'golem') {
      // Golem Rúnico blindado com núcleo cristalino!
      px(ctx, ix - 10, iy - 10, 20, 20, '#0b090a');
      px(ctx, ix - 9, iy - 9, 18, 18, hit ? '#ffffff' : '#4a4e57');
      px(ctx, ix - 8, iy - 8, 16, 4, hit ? '#ffffff' : '#737a87');
      if (mob.shield > 0) drawPixelCircleOutline(ctx, ix, iy, mob.radius + 2, '#73eff7', false);
      // Núcleo elemental no peito + olhos
      px(ctx, ix - 3, iy + 1, 6, 5, pal.mid);
      px(ctx, ix - 1, iy + 2, 2, 3, pal.highlight);
      px(ctx, ix - 5, iy - 4, 3, 2, '#fee761');
      px(ctx, ix + 2, iy - 4, 3, 2, '#fee761');
    } else {
      // Slime Elemental saltitante
      drawShadedOrb(ctx, ix, iy + bob, mob.radius, pal, mob.scaleX * 1.08, mob.scaleY * 0.9, hit);
      px(ctx, ix - 3, iy + bob - 1, 2, 2, '#0d0e16');
      px(ctx, ix + 2, iy + bob - 1, 2, 2, '#0d0e16');
      px(ctx, ix - 3, iy + bob - 1, 1, 1, '#ffffff');
      px(ctx, ix + 2, iy + bob - 1, 1, 1, '#ffffff');
    }

    // Congelamento
    if (mob.statuses.some((s) => s.kind === 'freeze')) {
      ctx.save();
      ctx.globalAlpha = 0.5;
      px(ctx, ix - mob.radius, iy - mob.radius, mob.radius * 2, mob.radius * 2, '#73eff7');
      ctx.restore();
    }

    // Arma giratória única da raça / chefe (escala visualmente com a dificuldade do Andar!)
    this.drawMobWeapon(ctx, mob);

    // Barra de HP do mob
    const barW = mob.kind === 'boss' ? 38 : 18;
    const bx = ix - Math.floor(barW / 2);
    const by = iy + mob.radius + 4;
    px(ctx, bx - 1, by - 1, barW + 2, 4, '#0a0b10');
    const ratio = Math.max(0, mob.hp / mob.maxHp);
    px(ctx, bx, by, Math.ceil(barW * ratio), 2, mob.kind === 'boss' ? '#feae34' : '#e43b44');
    if (mob.shield > 0) {
      px(ctx, bx, by, Math.ceil(barW * Math.min(1, mob.shield / Math.max(10, mob.maxShield))), 1, '#73eff7');
    }
  }

  /**
   * Desenha o sprite pixel-art 16-bit da arma giratória de cada raça de mob e chefe,
   * crescendo proporcionalmente com `mob.weaponScale` (dificuldade do andar)!
   */
  private drawMobWeapon(ctx: CanvasRenderingContext2D, mob: MobEntity): void {
    const pal = getElement(mob.element).palette;
    const base = getMobWeaponBaseLength(mob.weaponKind);
    const scale = mob.weaponScale || 1;
    const len = Math.round(base.length * scale);
    const ang = (mob.aimAngle ?? 0) + (mob.spinRecoil ?? 0);
    const outerR = mob.radius + len;
    const tier = mob.kind === 'boss' ? 2 : scale >= 1.3 ? 1 : 0;

    // Rastro sutil e limpo para armas físicas de mobs/chefes
    if (base.canDamageBody) {
      ctx.save();
      ctx.globalAlpha = (mob.castFlash ?? 0) > 0 ? 0.24 : 0.1;
      ctx.strokeStyle = mob.kind === 'boss' ? '#feae34' : pal.light;
      ctx.lineWidth = mob.kind === 'boss' ? 3 : 2;
      ctx.beginPath();
      const arcLen = 0.5;
      const rArc = outerR - 4;
      if (mob.spinDir > 0) ctx.arc(mob.x, mob.y, rArc, ang - arcLen, ang);
      else ctx.arc(mob.x, mob.y, rArc, ang, ang + arcLen);
      ctx.stroke();
      ctx.restore();
    }

    const spr = getMobWeaponSprite(mob.weaponKind, len, mob.element, tier);
    drawWeaponOnBody(ctx, spr, mob.x, mob.y, ang, outerR, mob.spinDir);
  }

  private drawHazards(ctx: CanvasRenderingContext2D, hazards: GroundHazard[]): void {
    const { left, right, top, bottom } = BOUNDS;
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, right - left, bottom - top);
    ctx.clip();

    for (const h of hazards) {
      const ix = Math.round(h.x);
      const iy = Math.round(h.y);
      const r = Math.round(h.radius);
      const fade = Math.min(1, h.life / 0.6);
      const step = Math.floor(h.pulse * 8);

      const colors: Record<GroundHazard['kind'], [string, string, string]> = {
        fire: ['#9e2835', '#e43b44', '#feae34'],
        water: ['#124e89', '#0095e9', '#73eff7'],
        acid: ['#25562e', '#468232', '#a7f070'],
        spore: ['#1e4a2c', '#5ab552', '#f6757a'],
        gravity: ['#2c1b47', '#7b53ad', '#2ce8f5'],
        void: ['#160a21', '#4a235a', '#d16ba5'],
      };
      const [cDark, cMid, cLight] = colors[h.kind];

      ctx.save();
      ctx.globalAlpha = 0.14 * fade;
      drawPixelDisc(ctx, ix, iy, r, cDark);
      ctx.globalAlpha = 0.2 * fade;
      drawPixelDisc(ctx, ix, iy, Math.max(4, Math.round(r * 0.65)), cMid);
      ctx.globalAlpha = 0.48 * fade;
      drawPixelCircleOutline(ctx, ix, iy, r, cLight, true, h.pulse * 5);
      ctx.restore();

      if (h.kind === 'gravity') {
        const rr = Math.max(4, r - ((step * 2) % Math.max(6, r - 4)));
        ctx.save();
        ctx.globalAlpha = 0.45 * fade;
        drawPixelCircleOutline(ctx, ix, iy, rr, cLight, true, -step);
        ctx.restore();
      }
    }

    ctx.restore();
  }

  private drawCaster(ctx: CanvasRenderingContext2D, ball: CasterBall, isColiseumBoss = false): void {
    if (!ball.alive) return;

    const ix = Math.round(ball.x);
    const iy = Math.round(ball.y);
    const skinDef = ball.side === 'p1' ? getHeroSkin(ball.loadout.skinId ?? 'padrao') : null;
    // P1 usa a paleta própria da SKIN no corpo (elemento não troca mais a cor do corpo!)
    const pal = skinDef ? skinDef.bodyPalette : ball.element.palette;

    if (isColiseumBoss) {
      drawPixelCircleOutline(ctx, ix, iy, ball.radius + 6, '#df4b4b', true, -this.animTime * 9);
    }

    ctx.save();
    ctx.globalAlpha = 0.48;
    drawPixelDisc(ctx, ix + 1, iy + 5, Math.round(ball.radius * ball.scaleX), '#06060b');
    ctx.restore();

    // Visual limpo ao redor do herói: apenas aura de prestígio em +9/+12 ou Supremo pronto
    if (ball.loadout.weaponUpgrade >= 9) {
      const auraCol = ball.loadout.weaponUpgrade >= 12 ? '#ffffff' : '#fee761';
      drawPixelCircleOutline(ctx, ix, iy, ball.radius + 4, auraCol, true, this.animTime * 6);
    }

    if (ball.isUltReady) {
      const pulse = Math.sin(this.animTime * 8) * 1.2;
      drawPixelCircleOutline(ctx, ix, iy, ball.radius + 4 + pulse, '#fee761', false);
    }

    if (ball.side === 'p2') {
      drawPixelCircleOutline(ctx, ix, iy, ball.radius + 2, '#f6757a', true, -this.animTime * 4);
    }

    if (ball.side === 'p1' && (ball.loadout.rebornCount ?? 0) > 0) {
      drawPixelCircleOutline(ctx, ix, iy, ball.radius + 5, '#ffe07d', true, this.animTime * 6);
      drawPixelCircleOutline(ctx, ix, iy, ball.radius + 8, '#c89b44', true, -this.animTime * 3.5);
    }

    if (ball.isTelegraphingCast || ball.castFlash > 0) {
      const rx = Math.round(ball.x + Math.cos(ball.aimAngle) * (ball.radius + 7));
      const ry = Math.round(ball.y + Math.sin(ball.aimAngle) * (ball.radius + 7));
      drawPixelCircleOutline(ctx, rx, ry, ball.castFlash > 0 ? 7 : 5, pal.highlight, false);
      drawPixelDisc(ctx, rx, ry, 2, ball.isUltReady ? '#ffffff' : pal.light);
    }

    drawShadedOrb(ctx, ix, iy, ball.radius, pal, ball.scaleX, ball.scaleY, ball.hitFlash > 0);
    if (ball.side !== 'p1' && ball.hitFlash <= 0) {
      drawElementEmblem(ctx, ix, iy, ball.elementId, pal);
    }

    // === VISUAIS DE SKIN (CORPO PRÓPRIO) & ARMAS EQUIPADAS NAS MÃOS DO JOGADOR (P1) ===
    if (ball.side === 'p1') {
      const skin = ball.loadout.skinId ?? 'padrao';
      const flap = Math.sin(this.animTime * 11) > 0 ? -2 : 1;

      if (skin === 'valquiria') {
        // Asas de cristal prismático + coroa estelar + olhos brilhantes
        px(ctx, ix - 20, iy - 5 + flap, 8, 7, '#0b090a');
        px(ctx, ix - 19, iy - 4 + flap, 6, 5, '#5ad8eb');
        px(ctx, ix - 17, iy - 3 + flap, 4, 2, '#ffffff');
        px(ctx, ix + 12, iy - 5 + flap, 8, 7, '#0b090a');
        px(ctx, ix + 13, iy - 4 + flap, 6, 5, '#5ad8eb');
        px(ctx, ix + 13, iy - 3 + flap, 4, 2, '#ffffff');
        px(ctx, ix - 5, iy - ball.radius - 4, 11, 2, '#73eff7');
        px(ctx, ix - 1, iy - ball.radius - 7, 3, 3, '#ffffff');
        px(ctx, ix - 4, iy - 2, 2, 2, '#ffffff');
        px(ctx, ix + 2, iy - 2, 2, 2, '#ffffff');
      } else if (skin === 'soberano_dragao') {
        // Asas dracônicas flamejantes + chifres imperiais dourados + olhos em brasa
        px(ctx, ix - 22, iy - 6 + flap, 10, 8, '#0b090a');
        px(ctx, ix - 21, iy - 5 + flap, 8, 6, '#b82532');
        px(ctx, ix - 19, iy - 4 + flap, 6, 3, '#ffe07d');
        px(ctx, ix + 12, iy - 6 + flap, 10, 8, '#0b090a');
        px(ctx, ix + 13, iy - 5 + flap, 8, 6, '#b82532');
        px(ctx, ix + 13, iy - 4 + flap, 6, 3, '#ffe07d');
        px(ctx, ix - 10, iy - ball.radius - 5, 3, 6, '#ffe07d');
        px(ctx, ix + 7, iy - ball.radius - 5, 3, 6, '#ffe07d');
        px(ctx, ix - 5, iy - 2, 3, 2, '#fee761');
        px(ctx, ix + 2, iy - 2, 3, 2, '#fee761');
        drawPixelCircleOutline(ctx, ix, iy, ball.radius + 7, '#ff5e3a', true, -this.animTime * 9);
      } else if (skin === 'paladino') {
        // Auréola sagrada flutuante + ombreiras douradas + viseira sagrada
        const haloY = iy - ball.radius - 6 + Math.round(Math.sin(this.animTime * 6));
        px(ctx, ix - 7, haloY, 15, 2, '#ffe885');
        px(ctx, ix - 5, haloY - 1, 11, 1, '#ffffff');
        px(ctx, ix - 14, iy - 2, 3, 6, '#dfbe82');
        px(ctx, ix + 11, iy - 2, 3, 6, '#dfbe82');
        px(ctx, ix - 5, iy - 2, 10, 2, '#2a1d0c');
        px(ctx, ix - 3, iy - 2, 2, 1, '#fff7c7');
        px(ctx, ix + 1, iy - 2, 2, 1, '#fff7c7');
      } else if (skin === 'cavaleiro_cinzas') {
        // Elmo Souls-like com visor em brasa
        px(ctx, ix - 8, iy - ball.radius - 2, 16, 7, '#2d3138');
        px(ctx, ix - 6, iy - ball.radius + 1, 12, 2, '#0b090a');
        px(ctx, ix - 4, iy - ball.radius + 1, 8, 1, '#ff6a2b');
        px(ctx, ix - 1, iy - ball.radius - 6, 3, 4, '#c4312b');
      } else if (skin === 'ceifador') {
        // Capuz sombrio pontudo + olhos violáceos brilhantes
        px(ctx, ix - 3, iy - ball.radius - 6, 6, 4, '#241033');
        px(ctx, ix - 9, iy - ball.radius - 2, 18, 6, '#241033');
        px(ctx, ix - 5, iy - 2, 3, 2, '#e89eff');
        px(ctx, ix + 2, iy - 2, 3, 2, '#e89eff');
      } else {
        // Skin Padrão (Andarilho Rúnico): viseira de aço escuro com olhos dourados
        px(ctx, ix - 6, iy - 3, 12, 4, '#121014');
        px(ctx, ix - 4, iy - 2, 2, 2, '#ffe07d');
        px(ctx, ix + 2, iy - 2, 2, 2, '#ffe07d');
        px(ctx, ix - 7, iy + 5, 14, 3, '#7f6849');
      }
    }

    // === DESENHA ARMA PRINCIPAL E SECUNDÁRIA EQUIPADAS (TANTO P1 QUANTO OPONENTE P2 NO COLISEU!) ===
    this.drawEquippedWeaponsOnHero(ctx, ball);

    // Coroa sutil se arma for +12 ou Boss Final do Coliseu!
    if (ball.loadout.weaponUpgrade >= 12 || isColiseumBoss) {
      px(ctx, ix - 5, iy - ball.radius - 4, 11, 2, isColiseumBoss ? '#df4b4b' : '#fee761');
      px(ctx, ix - 2, iy - ball.radius - 6, 5, 2, '#dfbe82');
    }

    if (ball.shield > 0) {
      drawPixelCircleOutline(ctx, ix, iy, ball.radius + 3, '#73eff7', false);
    }

    if (ball.hasStatus('freeze')) {
      ctx.save();
      ctx.globalAlpha = 0.52;
      px(ctx, ix - ball.radius - 1, iy - ball.radius - 1, ball.radius * 2 + 2, ball.radius * 2 + 2, '#73eff7');
      ctx.restore();
    }

    // Barra de conjuração sob o caster (apenas para Conjurador que dispara magias básicas!)
    if ((ball.loadout.heroClass ?? 'conjurador') === 'conjurador') {
      const barW = 24;
      const bx = ix - Math.floor(barW / 2);
      const by = iy + ball.radius + 5;
      px(ctx, bx - 1, by - 1, barW + 2, 4, '#0d0e16');
      px(ctx, bx, by, Math.round(barW * Math.min(1, ball.castProgress)), 2, ball.isUltReady ? '#fee761' : pal.light);
    }
  }

  /**
   * Desenha a Arma Principal e a Mão Secundária girando em volta do personagem conforme `aimAngle`.
   * Para Guerreiro, Assassino e Atirador, as armas são ampliadas para corresponder à área de corte real!
   */
  private drawEquippedWeaponsOnHero(ctx: CanvasRenderingContext2D, ball: CasterBall): void {
    const cls = ball.loadout.heroClass ?? 'conjurador';
    const scale = ball.loadout.weaponScale ?? 1;
    const arch = ball.loadout.archetype;
    const offKind = ball.loadout.offhandKind;
    const el = ball.elementId;
    const offEl = ball.loadout.grimoireElement ?? el;
    const wCol = ball.loadout.weaponColor ?? '#ffe07d';
    const oCol = ball.loadout.offhandColor ?? '#73eff7';
    const aim = ball.aimAngle + ball.spinRecoil;
    const hitGlow = ball.castFlash > 0;
    const tier = ball.loadout.weaponUpgrade >= 9 ? 2 : ball.loadout.weaponUpgrade >= 4 ? 1 : 0;

    // Rastro sutil e fino atrás das armas físicas ampliadas (nunca polui a arena!)
    const drawSpinTrail = (ang: number, outerR: number, color: string) => {
      ctx.save();
      ctx.globalAlpha = hitGlow ? 0.28 : 0.13;
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      const trailLen = 0.62;
      if (ball.spinDir > 0) ctx.arc(ball.x, ball.y, outerR - 5, ang - trailLen, ang);
      else ctx.arc(ball.x, ball.y, outerR - 5, ang, ang + trailLen);
      ctx.stroke();
      ctx.restore();
    };

    // === 1. GUERREIRO (ESPADA, ESPADA GRANDE, SABRE, MACHADO, CLAVA, ALABARDA) ===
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
      const wKind: HeroWeaponSpriteKind =
        arch === 'espada_grande'
          ? 'greatsword'
          : arch === 'sabre'
          ? 'sabre'
          : arch === 'clava'
          ? 'club'
          : arch === 'alabarda'
          ? 'halberd'
          : arch === 'machado'
          ? 'axe'
          : 'sword';
      const len = Math.round(baseLen * scale);
      const outerR = ball.radius + len;
      drawSpinTrail(aim, outerR, wCol);
      const mainSpr = getHeroWeaponSprite(wKind, len, el, tier);
      drawWeaponOnBody(ctx, mainSpr, ball.x, ball.y, aim, outerR, ball.spinDir);

      const oppA = aim + Math.PI;
      if (offKind === 'espada_sec') {
        const oppLen = Math.round(29 * scale);
        const oppOuterR = ball.radius + oppLen;
        drawSpinTrail(oppA, oppOuterR, oCol);
        const offSpr = getHeroWeaponSprite(arch === 'sabre' ? 'sabre' : 'offsword', oppLen, offEl, tier);
        drawWeaponOnBody(ctx, offSpr, ball.x, ball.y, oppA, oppOuterR, ball.spinDir);
      } else if (offKind === 'escudo') {
        const shieldSpan = Math.round(9 * (0.88 + scale * 0.14));
        const shieldOuterR = ball.radius + Math.round(14 * scale);
        const shSpr = getHeroWeaponSprite('shield', shieldSpan, offEl, tier);
        drawWeaponOnBody(ctx, shSpr, ball.x, ball.y, oppA, shieldOuterR, 1);
      }
      return;
    }

    // === 2. ASSASSINO (ADAGA, KATANA, GARRA) ===
    if (cls === 'assassino') {
      const toxic = offKind === 'veneno';
      const isClaw = arch === 'garra';
      const isKatana = arch === 'katana';
      const len = Math.round((isKatana ? 31 : toxic ? 27 : 25) * scale);
      const outerR = ball.radius + len;
      drawSpinTrail(aim, outerR, toxic ? '#82f068' : wCol);
      const kind: HeroWeaponSpriteKind = isKatana ? 'katana' : isClaw ? 'claws' : toxic ? 'toxic_dagger' : 'dagger';
      const mainSpr = getHeroWeaponSprite(kind, len, el, tier);
      drawWeaponOnBody(ctx, mainSpr, ball.x, ball.y, aim, outerR, ball.spinDir);

      if (offKind === 'adaga_sec') {
        const oppA = aim + Math.PI;
        const oppLen = Math.round((isKatana ? 26 : 23) * scale);
        const oppOuterR = ball.radius + oppLen;
        drawSpinTrail(oppA, oppOuterR, oCol);
        const offSpr = getHeroWeaponSprite(isKatana ? 'katana' : 'dagger', oppLen, offEl, tier);
        drawWeaponOnBody(ctx, offSpr, ball.x, ball.y, oppA, oppOuterR, ball.spinDir);
      } else if (toxic) {
        const vSpr = getHeroWeaponSprite('vial', 10, offEl, tier);
        const vx = ball.x + Math.cos(aim - 1.15) * (ball.radius + 7);
        const vy = ball.y + Math.sin(aim - 1.15) * (ball.radius + 7);
        blitRotated(ctx, vSpr.canvas, vx, vy, 0, Math.floor(vSpr.canvas.width / 2), vSpr.cy);
      }
      return;
    }

    // === 3. ATIRADOR (ARCO, BESTA, PISTOLA RÚNICA) ===
    if (cls === 'atirador') {
      const len = Math.round((arch === 'pistola' ? 20 : 22) * scale);
      const outerR = ball.radius + len;
      drawSpinTrail(aim, outerR, wCol);
      const rngKind: HeroWeaponSpriteKind =
        arch === 'pistola' ? 'pistol' : arch === 'besta' ? 'crossbow' : 'bow';
      const bowSpr = getHeroWeaponSprite(rngKind, len, el, tier);
      drawWeaponOnBody(ctx, bowSpr, ball.x, ball.y, aim, outerR, 1);

      if (offKind === 'aljava' || offKind === 'luneta') {
        const offSpr = getHeroWeaponSprite(offKind === 'aljava' ? 'quiver' : 'scope', 10, offEl, tier);
        const lx = ball.x + Math.cos(aim + Math.PI) * (ball.radius + 7);
        const ly = ball.y + Math.sin(aim + Math.PI) * (ball.radius + 7);
        blitRotated(ctx, offSpr.canvas, lx, ly, 0, Math.floor(offSpr.canvas.width / 2), offSpr.cy);
      }
      return;
    }

    // === 4. CONJURADOR (CAJADO, CETRO, GRIMÓRIO, RELÍQUIA, BACKSWORD) ===
    if (arch === 'grimorio') {
      const gSpr = getHeroWeaponSprite('grimoire', 12, el, tier);
      const gx = ball.x + Math.cos(aim) * (ball.radius + 9);
      const gy = ball.y + Math.sin(aim) * (ball.radius + 9) + Math.sin(this.animTime * 6) * 1.4;
      blitRotated(ctx, gSpr.canvas, gx, gy, 0, Math.floor(gSpr.canvas.width / 2), gSpr.cy);
    } else {
      const staffLen = Math.round((arch === 'espada' ? 25 : 20) * scale);
      const staffOuterR = ball.radius + staffLen;
      const staffKind: HeroWeaponSpriteKind =
        arch === 'espada'
          ? 'sword'
          : arch === 'cetro'
          ? 'scepter'
          : arch === 'reliquia'
          ? 'relic_staff'
          : 'staff';
      const staffSpr = getHeroWeaponSprite(staffKind, staffLen, el, tier);
      drawWeaponOnBody(ctx, staffSpr, ball.x, ball.y, aim, staffOuterR, 1);
    }

    if (offKind === 'grimorio') {
      const gSpr = getHeroWeaponSprite('grimoire', 11, offEl, tier);
      const gx = ball.x + Math.cos(aim - 1.2) * (ball.radius + 8);
      const gy = ball.y + Math.sin(aim - 1.2) * (ball.radius + 8) + Math.sin(this.animTime * 7) * 1.5;
      blitRotated(ctx, gSpr.canvas, gx, gy, 0, Math.floor(gSpr.canvas.width / 2), gSpr.cy);
    }
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D, projectiles: SpellProjectile[]): void {
    const frame = Math.floor(this.animTime * 10) % 2;

    for (const p of projectiles) {
      const spr =
        p.synergyFx && p.secondaryElement
          ? getSynergyProjectileSprite(
              p.synergyFx,
              p.element,
              p.secondaryElement,
              frame,
              p.synergyColor,
              p.synergyColor2
            )
          : getProjectileSprite(p.style, p.element, frame);
      const spinning =
        p.style === 'wind_blade' || p.synergyFx === 'frost_star' || p.synergyFx === 'toxic_vortex';
      const rot = spinning ? p.age * 16 : p.angle;
      blitRotated(ctx, spr.canvas, p.x, p.y, rot, spr.cx, spr.cy, 1, 1, p.visualScale ?? 1);
    }
  }

  private drawImpacts(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const imp of engine.impacts) {
      const t = 1 - Math.max(0, imp.life / imp.maxLife);
      drawImpactSprite(ctx, imp.x, imp.y, imp.kind, imp.color, imp.color2, t);
    }
  }

  private drawBeams(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const b of engine.beams) {
      const a = Math.max(0.15, b.life / b.maxLife);
      ctx.save();
      ctx.globalAlpha = a * 0.35;
      drawPixelLine(ctx, b.x1, b.y1, b.x2, b.y2, b.color, b.width + 7);
      ctx.globalAlpha = a;
      drawPixelLine(ctx, b.x1, b.y1, b.x2, b.y2, b.color, b.width + 2);
      drawPixelLine(ctx, b.x1, b.y1, b.x2, b.y2, b.coreColor, Math.max(1, b.width - 1));
      // Brilho de origem e impacto do feixe
      drawPixelDisc(ctx, Math.round(b.x1), Math.round(b.y1), b.width + 2, b.color);
      drawPixelDisc(ctx, Math.round(b.x1), Math.round(b.y1), Math.max(2, b.width - 1), '#ffffff');
      ctx.restore();
    }
  }

  private drawLightningBolts(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const bolt of engine.lightningBolts) {
      const a = Math.max(0.2, bolt.life / bolt.maxLife);
      ctx.save();
      for (let i = 0; i < bolt.points.length - 1; i++) {
        const pA = bolt.points[i];
        const pB = bolt.points[i + 1];
        ctx.globalAlpha = a * 0.35;
        drawPixelLine(ctx, pA.x, pA.y, pB.x, pB.y, bolt.color, bolt.width + 5);
        ctx.globalAlpha = a;
        drawPixelLine(ctx, pA.x, pA.y, pB.x, pB.y, bolt.color, bolt.width + 2);
        drawPixelLine(ctx, pA.x, pA.y, pB.x, pB.y, bolt.coreColor, Math.max(1, bolt.width - 1));
      }
      ctx.restore();
    }
  }

  private drawShockwaves(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const s of engine.shockwaves) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
      drawPixelCircleOutline(ctx, s.x, s.y, s.radius, s.color, false);
      if (s.secondaryColor && s.radius > 5) {
        drawPixelCircleOutline(ctx, s.x, s.y, s.radius - 2, s.secondaryColor, true, 0);
      }
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const p of engine.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0.2, p.life / p.maxLife);
      if (p.shape === 'diamond') {
        const ix = Math.round(p.x);
        const iy = Math.round(p.y);
        px(ctx, ix, iy - 1, 1, 3, p.color);
        px(ctx, ix - 1, iy, 3, 1, p.color);
      } else {
        px(ctx, p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size, p.color);
      }
      ctx.restore();
    }
  }

  private drawFloatingNumbers(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of engine.floatingNumbers) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life / 0.25));
      ctx.font = `bold ${f.big ? 8 : 6}px "Press Start 2P", monospace`;
      const x = Math.round(f.x);
      const y = Math.round(f.y);
      ctx.fillStyle = '#0a0b10';
      ctx.fillText(f.text, x + 1, y + 1);
      ctx.fillText(f.text, x - 1, y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, x, y);
      ctx.restore();
    }
  }

  private drawBanner(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    if (engine.bannerTimer <= 0 || !engine.bannerText) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, engine.bannerTimer * 2.6) * 0.94;
    px(ctx, 14, 24, ARENA_W - 28, 22, 'rgba(17,15,16,0.88)');
    px(ctx, 24, 24, ARENA_W - 48, 1, '#7a6446');
    px(ctx, 54, 24, ARENA_W - 108, 1, '#dfbe82');
    px(ctx, 24, 45, ARENA_W - 48, 1, '#7a6446');
    px(ctx, 54, 45, ARENA_W - 108, 1, '#dfbe82');
    ctx.font = '700 10px "Cinzel", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#090808';
    ctx.fillText(engine.bannerText, ARENA_W * 0.5 + 1, 36);
    ctx.fillStyle = engine.bannerColor || '#dfbe82';
    ctx.fillText(engine.bannerText, ARENA_W * 0.5, 35);
    ctx.restore();
  }
}
