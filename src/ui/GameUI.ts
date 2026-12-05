import {
  getAscensionsForClass,
  getHeroAscension,
  getHeroClass,
  getHeroSkin,
  HERO_CLASSES,
  HERO_SKINS,
  MAX_LEVEL_FOR_REBORN,
  SKILL_SLOT_UNLOCK_LEVELS,
} from '../core/ClassSkinData';
import { DUNGEON_MAPS, DungeonMapId, getDungeonMap } from '../core/DungeonMapData';
import { getElement } from '../core/ElementData';
import { resolveClassSynergy } from '../core/ElementSynergy';
import { GameEngine } from '../core/GameEngine';
import {
  CHEST_CATALOG,
  formatGemBonus,
  GEM_CATALOG,
  GEM_TIER_NAMES,
  getEffectiveItemStats,
  getItemBattlePower,
  getLootUnlockTier,
  getMaxUpgradeForHeroLevel,
  getNextLootUnlockTier,
  getRequiredHeroLevelForUpgrade,
  getSellValue,
  getSkillCost,
  getSkillNode,
  getTemplate,
  getUpgradeCost,
  isChestUnlockedForLevel,
  LOOT_UNLOCK_TIERS,
  MAX_WEAPON_UPGRADE,
  RARITY_META,
} from '../core/ItemDatabase';
import {
  COLISEUM_ROUNDS,
  GEM_CRAFT_COST,
  getXpForNextLevel,
  ProgressStore,
} from '../core/ProgressStore';
import {
  SkillUpgradeNodeId,
  computeSkillModifiers,
  getSkillPointsSpent,
  getSkillUpgradeNode,
  isSkillUpgradeNodeUnlocked,
} from '../core/SkillUpgradeTree';
import {
  ChestCategory,
  EquipSlot,
  GemKind,
  HeroAscensionId,
  HeroClassId,
  HeroSkinId,
  OwnedGem,
  OwnedItem,
  Rarity,
  Side,
  SkillId,
} from '../core/types';
import { PixelAudio } from '../audio/PixelAudio';
import { ArenaRenderer } from '../render/ArenaRenderer';
import {
  activeSkillIco,
  chestIco,
  classIco,
  elemIco,
  gemIco,
  getActiveSkillIconUrl,
  getUiIconUrl,
  itemIco,
  skinIco,
  slotPlaceholderIco,
  talentIco,
  uiIco,
} from '../render/PixelIcons';
import { mountBootSequence } from './BootOverlay';

type DrawerKind = null | 'status' | 'build' | 'map' | 'shop' | 'coliseum';

export class GameUI {
  private readonly root: HTMLElement;
  private readonly audio = new PixelAudio();
  private readonly store = new ProgressStore();
  private readonly engine: GameEngine;
  private renderer!: ArenaRenderer;

  private openDrawer: DrawerKind = null;
  private profileSubTab: 'profile' | 'classes' | 'ascension' | 'skins' = 'profile';
  private buildSubTab: 'equip' | 'gems' | 'skills' | 'tiers' = 'equip';
  private invCategoryFilter: 'all' | 'weapons' | 'armor' | 'boots' | 'accessories' | 'gems' = 'all';
  private selectedMapId: DungeonMapId = 'floresta_sombria';
  private editingName = false;
  private buildSlotFilter: EquipSlot = 'weapon';
  private selectedItemUid: string | null = null;
  private selectedGemUid: string | null = null;
  private selectedSkillId: SkillId = 'cdr_mastery';
  private skillsViewMode: 'per_skill' | 'general' = 'per_skill';
  private selectedActiveSkillSlot: 0 | 1 | 2 = 0;
  private selectedSkillUpgradeNode: SkillUpgradeNodeId = 'focus';
  private shopSubTab: 'chests' | 'weapons' = 'chests';

  private rafId: number | null = null;
  private lastTs = 0;
  private toastTimer: number | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.selectedItemUid = this.store.data.equipped.weaponUid;

    this.engine = new GameEngine(this.store, this.audio, {
      onLootNotify: (txt) => this.showToast(txt),
      onGemMineFinish: (dust, gems) => {
        this.showToast(`Mina: +${dust} frag. e +${gems} gema(s)`);
        if (this.openDrawer) this.renderDrawer();
      },
      onColiseumFinish: (winner) => {
        window.setTimeout(() => this.showColiseumResultModal(winner), 780);
      },
    });

    this.store.onChange(() => {
      this.syncTopHud();
      this.renderSkillHotbar();
      if (this.openDrawer && !this.editingName) this.renderDrawer();
    });

    this.mountShell();
    this.bindKeyboardHotkeys();
    this.startLoop();
    mountBootSequence(this.shell, this.audio, () => {
      this.syncTopHud();
      this.renderSkillHotbar();
    });
  }

  private get shell(): HTMLElement {
    return document.getElementById('phone-shell')!;
  }

  private bindKeyboardHotkeys(): void {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;
      if (e.key === '1' || e.key === '2' || e.key === '3') {
        const slot = (Number(e.key) - 1) as 0 | 1 | 2;
        if (!this.store.isSkillSlotUnlocked(slot)) {
          this.audio.unlock();
          this.audio.playClick();
          this.showToast(`Skill [${slot + 1}] desbloqueia no Nível ${SKILL_SLOT_UNLOCK_LEVELS[slot]} (ganhe XP no Coliseu)!`);
          return;
        }
        this.engine.triggerActiveSkill(slot);
        this.syncSkillCooldowns();
      } else if (e.key === '4' || e.key === 'a' || e.key === 'A') {
        const active = this.store.toggleAutoCast();
        this.audio.unlock();
        this.audio.playClick();
        this.showToast(active ? 'Auto-Cast ATIVADO' : 'Auto-Cast DESATIVADO');
      }
    });
  }

  private mountShell(): void {
    this.selectedMapId = this.store.getActiveMap().id;
    this.root.innerHTML = `
      <div class="phone-shell" id="phone-shell">
        <div class="top-hud gothic-hud">
          <div class="hud-main-row">
            <div class="portrait-cluster">
              <button class="lvl-medallion" id="btn-portrait-status" title="Abrir Perfil, Classes e Skins">
                <span class="lvl-medallion-num" id="hud-hero-lvl-num">1</span>
                <span class="lvl-medallion-tag" id="hud-hero-lvl">NV. 1</span>
                <span class="red-dot hidden" id="portrait-red-dot"></span>
              </button>
              <div class="tapered-bars gothic-bars">
                <div class="tbar-track w-hp"><div class="tbar-fill hp" id="bar-hp" style="width:100%"></div></div>
                <div class="tbar-track w-mana"><div class="tbar-fill mana" id="bar-ult" style="width:0%"></div></div>
                <div class="tbar-track w-xp"><div class="tbar-fill xp" id="bar-xp" style="width:0%"></div></div>
              </div>
            </div>

            <div class="hud-right-col">
              <button class="stage-title-btn" id="hud-stage-plaque" title="Abrir Mapa das Masmorras">FLORESTA · ANDAR 1</button>
              <div class="hud-sub-tools gothic-tools">
                <span class="res-chip gold" id="hud-gold">${uiIco('gold', 12)}<span id="hud-gold-val">0</span></span>
                <span class="res-chip gem" id="hud-dust">${uiIco('shard', 12)}<span id="hud-dust-val">0</span></span>
                <button class="gothic-tool" id="btn-speed" title="Velocidade do Combate">1X</button>
                <button class="gothic-tool" id="btn-settings" title="Configurações e Áudio">${uiIco('settings', 13)}</button>
                <button class="gothic-tool exit hidden" id="btn-exit-mode" title="Voltar ao Farm PvE">${uiIco('return', 12)}</button>
              </div>
            </div>
          </div>

          <div class="hud-meta-strip gothic-meta" id="hud-meta-strip"></div>
        </div>

        <!-- FAIXA DISCRETA DE PRÓXIMO PASSO (OCULTA NO COLISEU PARA TELA LIMPA) -->
        <button class="guide-strip" id="guide-strip" title="Toque para ir direto à atualização">
          <span class="guide-strip-left">
            <span class="red-dot-inline" id="guide-strip-dot"></span>
            <span class="guide-strip-text" id="guide-strip-text">Carregando objetivo...</span>
          </span>
          <span class="guide-strip-go" id="guide-strip-go">ABRIR &gt;</span>
        </button>

        <div class="arena-stage">
          <canvas id="live-canvas"></canvas>
        </div>

        <!-- SKILL CASTING HOTBAR GÓTICA (1, 2, 3 + AUTO) -->
        <div class="skill-hotbar gothic-hotbar" id="skill-hotbar"></div>

        <div class="drawer-sheet hidden" id="drawer-sheet">
          <div class="drawer-header">
            <span class="drawer-title" id="drawer-title">PERFIL</span>
            <button class="df-btn small crimson" id="btn-close-drawer">X</button>
          </div>
          <div class="drawer-body" id="drawer-body"></div>
        </div>

        <!-- DOCK REDUZIDO (5 ABAS LIMPAS — GEMAS E SKILLS AGORA DENTRO DE BUILD!) -->
        <div class="bottom-dock gothic-dock">
          <button class="dock-btn" data-drawer="status" id="dock-status">
            <span class="ico">${uiIco('profile', 17)}</span><span>PERFIL</span>
          </button>
          <button class="dock-btn" data-drawer="build" id="dock-build">
            <span class="ico">${uiIco('tab_build', 17)}</span><span>BUILD</span>
          </button>
          <button class="dock-btn" data-drawer="map" id="dock-map">
            <span class="ico">${uiIco('tab_map', 17)}</span><span>MAPA</span>
          </button>
          <button class="dock-btn" data-drawer="shop" id="dock-shop">
            <span class="ico">${uiIco('tab_shop', 17)}</span><span>LOJA</span>
          </button>
          <button class="dock-btn" data-drawer="coliseum" id="dock-coliseum">
            <span class="ico">${uiIco('tab_coliseum', 17)}</span><span>COLISEU</span>
          </button>
        </div>
      </div>
    `;

    const canvas = document.getElementById('live-canvas') as HTMLCanvasElement;
    this.renderer = new ArenaRenderer(canvas);

    document.getElementById('btn-portrait-status')?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playClick();
      this.toggleDrawer(this.openDrawer === 'status' ? null : 'status');
    });

    document.getElementById('hud-stage-plaque')?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playClick();
      if (this.engine.mode === 'coliseum') {
        this.toggleDrawer(this.openDrawer === 'coliseum' ? null : 'coliseum');
      } else {
        this.toggleDrawer(this.openDrawer === 'map' ? null : 'map');
      }
    });

    document.getElementById('btn-speed')?.addEventListener('click', () => {
      const next =
        this.engine.speedMultiplier === 1 ? 1.5 : this.engine.speedMultiplier === 1.5 ? 2 : 1;
      this.engine.speedMultiplier = next;
      const b = document.getElementById('btn-speed');
      if (b) b.textContent = `${next}X`;
    });

    document.getElementById('btn-settings')?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playClick();
      this.showSettingsModal();
    });

    document.getElementById('btn-exit-mode')?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playClick();
      this.engine.startInfiniteFarm();
      this.syncTopHud();
    });

    document.getElementById('btn-close-drawer')?.addEventListener('click', () => {
      this.toggleDrawer(null);
    });

    document.getElementById('guide-strip')?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playClick();
      const guide = this.computeNextGuide();
      if (guide.preselectProfileTab) {
        this.profileSubTab = guide.preselectProfileTab;
      }
      if (guide.preselectBuildTab) {
        this.buildSubTab = guide.preselectBuildTab;
      }
      if (guide.preselectSlot) {
        this.buildSlotFilter = guide.preselectSlot;
        this.selectedItemUid = guide.preselectItemUid ?? null;
      }
      if (guide.preselectSkill) {
        this.selectedSkillId = guide.preselectSkill;
        this.skillsViewMode = 'general';
      }
      this.toggleDrawer(guide.targetDrawer);
    });

    this.shell.querySelectorAll<HTMLButtonElement>('[data-drawer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.drawer as DrawerKind;
        this.audio.unlock();
        this.audio.playClick();
        this.toggleDrawer(this.openDrawer === target ? null : target);
      });
    });

    this.renderSkillHotbar();
    this.syncTopHud();
  }

  // === REFERÊNCIA #2: BARRA DE 3 HABILIDADES ATIVAS PIXEL ART + AUTO ===

  private renderSkillHotbar(): void {
    const bar = document.getElementById('skill-hotbar');
    if (!bar) return;

    const skills = this.engine.getActiveSkills();
    const autoOn = this.store.data.autoCastSkills;

    bar.innerHTML = `
      ${skills
        .map((sk, idx) => {
          const unlocked = this.store.isSkillSlotUnlocked(idx as 0 | 1 | 2);
          const reqLvl = sk.unlockLevel ?? SKILL_SLOT_UNLOCK_LEVELS[idx];
          return `
            <div class="skill-slot-wrap">
              <button
                class="active-skill-btn ${unlocked ? 'ready' : 'locked-skill'} ${unlocked && sk.isSynergy ? 'synergy-glow' : ''}"
                id="sk-btn-${idx}"
                data-cast-skill="${idx}"
                title="${unlocked ? `${sk.name}: ${sk.description}` : `Bloqueada — Desbloqueia no Nível ${reqLvl}`}"
              >
                <div class="skill-art-clip">
                  <img class="skill-art-img" src="${getActiveSkillIconUrl(sk.id)}" alt="${sk.shortName}" draggable="false" />
                  <div class="skill-cd-mask" id="sk-mask-${idx}" style="height:0%"></div>
                  <span class="skill-cd-big" id="sk-cd-${idx}"></span>
                  ${
                    !unlocked
                      ? `<div class="skill-lock-overlay">${uiIco('lock', 13)}<span>NV.${reqLvl}</span></div>`
                      : ''
                  }
                </div>
                <span class="skill-keybind" style="color:${!unlocked ? '#9a8e7f' : sk.isSynergy ? '#ffe885' : '#ffffff'}">${idx + 1}</span>
              </button>
              <span class="skill-slot-lbl ${!unlocked ? 'locked' : ''}" style="${unlocked ? `color:${sk.color}` : ''}">${unlocked ? sk.shortName : `NV. ${reqLvl}`}</span>
            </div>
          `;
        })
        .join('')}
      <div class="skill-slot-wrap">
        <button class="auto-cast-btn ${autoOn ? 'on' : ''}" id="btn-auto-cast" title="Ativar/Desativar Auto-Cast (Tecla A)">
          <div class="skill-art-clip">
            <img class="skill-art-img" src="${getUiIconUrl(autoOn ? 'auto_on' : 'auto_off')}" alt="AUTO" draggable="false" />
          </div>
          <span class="skill-keybind" style="color:${autoOn ? '#82f5a0' : '#cfc6b8'}">A</span>
        </button>
        <span class="skill-slot-lbl" style="color:${autoOn ? '#56c473' : '#9e9384'}">${autoOn ? 'AUTO ON' : 'AUTO'}</span>
      </div>
    `;

    bar.querySelectorAll<HTMLButtonElement>('[data-cast-skill]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = Number(btn.dataset.castSkill) as 0 | 1 | 2;
        if (!this.store.isSkillSlotUnlocked(slot)) {
          this.audio.unlock();
          this.audio.playClick();
          this.showToast(`Skill [${slot + 1}] desbloqueia no Nível ${SKILL_SLOT_UNLOCK_LEVELS[slot]} (ganhe XP no Coliseu)!`);
          return;
        }
        this.engine.triggerActiveSkill(slot);
        this.syncSkillCooldowns();
      });
    });

    bar.querySelector('#btn-auto-cast')?.addEventListener('click', () => {
      const active = this.store.toggleAutoCast();
      this.audio.unlock();
      this.audio.playClick();
      this.showToast(active ? 'Auto-Cast ATIVADO' : 'Auto-Cast DESATIVADO');
    });

    this.syncSkillCooldowns();
  }

  private syncSkillCooldowns(): void {
    const skills = this.engine.getActiveSkills();
    for (let i = 0; i < 3; i++) {
      if (!this.store.isSkillSlotUnlocked(i as 0 | 1 | 2)) continue;
      const rem = this.engine.skillCooldowns[i];
      const max = skills[i].cooldown;
      const btn = document.getElementById(`sk-btn-${i}`);
      const mask = document.getElementById(`sk-mask-${i}`);
      const cdTxt = document.getElementById(`sk-cd-${i}`);
      if (!btn || !mask || !cdTxt) continue;

      if (rem > 0.05) {
        btn.classList.remove('ready');
        btn.classList.add('on-cd');
        mask.style.height = `${Math.min(100, Math.round((rem / max) * 100))}%`;
        cdTxt.textContent = rem >= 1 ? `${Math.ceil(rem)}` : rem.toFixed(1);
      } else {
        btn.classList.add('ready');
        btn.classList.remove('on-cd');
        mask.style.height = '0%';
        cdTxt.textContent = '';
      }
    }
  }

  private toggleDrawer(kind: DrawerKind): void {
    this.openDrawer = kind;
    const sheet = document.getElementById('drawer-sheet')!;
    this.shell.querySelectorAll<HTMLButtonElement>('[data-drawer]').forEach((b) => {
      b.classList.toggle('active', b.dataset.drawer === kind);
    });

    if (!kind) {
      sheet.classList.add('hidden');
      this.syncNotificationsAndGuide();
      return;
    }

    if (kind === 'shop') this.store.markShopVisited();
    if (kind === 'coliseum') this.store.markColiseumVisited();

    sheet.classList.remove('hidden');
    this.renderDrawer();
    this.syncNotificationsAndGuide();
  }

  private computeNextGuide(): {
    urgent: boolean;
    text: string;
    cta: string;
    targetDrawer: DrawerKind;
    preselectProfileTab?: 'profile' | 'classes' | 'ascension' | 'skins';
    preselectBuildTab?: 'equip' | 'gems' | 'skills';
    preselectSlot?: EquipSlot;
    preselectItemUid?: string;
    preselectSkill?: SkillId;
  } {
    const d = this.store.data;
    const b = this.store.getBadgeState();

    // 0. Reborn & Ascensão disponíveis no Nível Máximo!
    if (this.store.canReborn()) {
      return {
        urgent: true,
        text: `Nv. ${MAX_LEVEL_FOR_REBORN}! Reborn e Ascensão prontos`,
        cta: 'ASCENDER',
        targetDrawer: 'status',
        preselectProfileTab: 'ascension',
      };
    }

    // 1. Nova Alma Lendária ou item novo no inventário
    const unseenSoul = d.inventory.find((i) => i.slot === 'soul' && this.store.unseenItemUids.has(i.uid));
    if (unseenSoul) {
      return {
        urgent: true,
        text: `Nova Alma: ${unseenSoul.name}`,
        cta: 'EQUIPAR',
        targetDrawer: 'build',
        preselectBuildTab: 'equip',
        preselectSlot: 'soul',
        preselectItemUid: unseenSoul.uid,
      };
    }

    // 2. Desbloquear Ouro PvE se ainda bloqueado e tiver pontos
    if ((d.skills.gold_harvest ?? 0) === 0 && d.skillPoints > 0) {
      if ((d.skills.vitality ?? 0) === 0) {
        return {
          urgent: true,
          text: `${d.skillPoints} pt(s)! Upe Vitalidade p/ Ouro PvE`,
          cta: 'SKILLS',
          targetDrawer: 'build',
          preselectBuildTab: 'skills',
          preselectSkill: 'vitality',
        };
      }
      return {
        urgent: true,
        text: 'Libere Ouro PvE nos Talentos!',
        cta: 'SKILLS',
        targetDrawer: 'build',
        preselectBuildTab: 'skills',
        preselectSkill: 'gold_harvest',
      };
    }

    // 3. Gema livre pronta para encaixar em slot vazio da arma
    if (b.gemsEmptySocketWithFreeGem) {
      return {
        urgent: true,
        text: 'Gema livre! Encaixe na Arma',
        cta: 'GEMAS',
        targetDrawer: 'build',
        preselectBuildTab: 'gems',
      };
    }

    // 4. Fusão de 3 gemas pronta
    if (b.gemsCanFuse) {
      return {
        urgent: true,
        text: '3 Gemas iguais prontas p/ Fusão!',
        cta: 'FUNDIR',
        targetDrawer: 'build',
        preselectBuildTab: 'gems',
      };
    }

    // 5. Novo item obtido ou slot vazio equipável
    if (b.build > 0) {
      const slotOrder: EquipSlot[] = ['soul', 'grimoire', 'weapon', 'helmet', 'armor', 'boots', 'ring', 'amulet'];
      const slot = slotOrder.find((s) => b.buildSlots[s] > 0) ?? 'weapon';
      const firstUnseen = d.inventory.find((i) => i.slot === slot && this.store.unseenItemUids.has(i.uid));
      return {
        urgent: true,
        text: firstUnseen ? `Novo item: ${firstUnseen.name}` : 'Item pronto para equipar',
        cta: 'BUILD',
        targetDrawer: 'build',
        preselectBuildTab: 'equip',
        preselectSlot: slot,
        preselectItemUid: firstUnseen?.uid,
      };
    }

    // 6. Pontos de Talento livres
    if (d.skillPoints > 0) {
      return {
        urgent: true,
        text: `${d.skillPoints} pt(s) de Talento livres`,
        cta: 'SKILLS',
        targetDrawer: 'build',
        preselectBuildTab: 'skills',
      };
    }

    // 7. Fragmentos para lapidar gema
    if (b.gemsCanCraft) {
      return {
        urgent: true,
        text: `${d.gemDust} Fragmentos! Lapide uma Gema`,
        cta: 'GEMAS',
        targetDrawer: 'build',
        preselectBuildTab: 'gems',
      };
    }

    // 8. Ouro suficiente para novo Baú na loja
    if (b.shop > 0) {
      return {
        urgent: true,
        text: `${d.gold} Ouro! Abra um Baú`,
        cta: 'LOJA',
        targetDrawer: 'shop',
      };
    }

    // 9. Boss Final do Coliseu ou dica de XP
    if (d.tournament.currentRound >= COLISEUM_ROUNDS) {
      return {
        urgent: true,
        text: `Chefe do Coliseu D${d.tournament.difficulty} pronto!`,
        cta: 'COLISEU',
        targetDrawer: 'coliseum',
      };
    }

    return {
      urgent: b.coliseum > 0,
      text: `Coliseu D${d.tournament.difficulty} (${d.tournament.currentRound}/5) · Ganhe XP e Almas`,
      cta: 'COLISEU',
      targetDrawer: 'coliseum',
    };
  }

  private syncNotificationsAndGuide(): void {
    const b = this.store.getBadgeState();

    const applyDockBadge = (id: string, count: number, showNumber: boolean) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.querySelectorAll('.red-dot, .red-badge-num, .dock-dot').forEach((el) => el.remove());
      if (count <= 0) return;

      const badge = document.createElement('span');
      if (showNumber) {
        badge.className = 'red-badge-num';
        badge.textContent = count > 9 ? '9+' : `${count}`;
      } else {
        badge.className = 'red-dot';
        badge.style.top = '3px';
        badge.style.right = '6px';
      }
      btn.appendChild(badge);
    };

    // BUILD agrega badges de Equipamentos + Gemas + Skills!
    const buildTotal = b.build + b.gems + b.skills;
    applyDockBadge('dock-status', b.status, false);
    applyDockBadge('dock-build', buildTotal, true);
    applyDockBadge('dock-shop', b.shop, false);
    applyDockBadge('dock-coliseum', b.coliseum, false);

    const portraitDot = document.getElementById('portrait-red-dot');
    if (portraitDot) portraitDot.classList.toggle('hidden', b.status <= 0);

    // Faixa interativa oculta durante o Coliseu para tela limpa fiel à referência!
    const gStrip = document.getElementById('guide-strip');
    if (gStrip) gStrip.classList.toggle('hidden', this.engine.mode === 'coliseum');

    const guide = this.computeNextGuide();
    const gDot = document.getElementById('guide-strip-dot');
    const gTxt = document.getElementById('guide-strip-text');
    const gGo = document.getElementById('guide-strip-go');
    if (gDot) gDot.style.display = guide.urgent ? 'inline-block' : 'none';
    if (gTxt) gTxt.textContent = guide.text;
    if (gGo) gGo.textContent = `${guide.cta} >`;
  }

  private showToast(msg: string): void {
    const old = this.shell.querySelector('.toast-bar');
    if (old) old.remove();
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);

    const el = document.createElement('div');
    el.className = 'toast-bar';
    el.textContent = msg;
    this.shell.appendChild(el);
    this.toastTimer = window.setTimeout(() => el.remove(), 2200);
  }

  // === TOP HUD SYNC ===

  private syncTopHud(): void {
    const d = this.store.data;
    const p1 = this.engine.p1;
    const activeMap = this.store.getActiveMap();

    const setTxt = (id: string, txt: string) => {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    };
    const setW = (id: string, pct: number) => {
      const el = document.getElementById(id);
      if (el) el.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    };

    const rb = d.rebornCount ?? 0;
    setTxt('hud-hero-lvl-num', `${d.heroLevel}`);
    setTxt('hud-hero-lvl', rb > 0 ? `R${rb}·NV.${d.heroLevel}` : `NV. ${d.heroLevel}`);
    setTxt('hud-gold-val', `${d.gold}`);
    setTxt('hud-dust-val', `${d.gemDust}`);

    setW('bar-hp', (p1.hp / p1.maxHp) * 100);
    const bluePct =
      (p1.loadout.heroClass ?? 'conjurador') === 'conjurador'
        ? p1.ultCharge
        : p1.maxShield > 0
        ? (p1.shield / p1.maxShield) * 100
        : 0;
    setW('bar-ult', bluePct);
    setW('bar-xp', d.heroLevel >= MAX_LEVEL_FOR_REBORN ? 100 : (d.heroXp / getXpForNextLevel(d.heroLevel)) * 100);

    const plaque = document.getElementById('hud-stage-plaque');
    const exitBtn = document.getElementById('btn-exit-mode');
    if (plaque) {
      if (this.engine.mode === 'coliseum') {
        const t = d.tournament;
        plaque.textContent = `COLISEU D${t.difficulty} · ${t.currentRound}/${COLISEUM_ROUNDS}`;
      } else if (this.engine.mode === 'gem_mine') {
        plaque.textContent = `MINA · ${Math.ceil(Math.max(0, this.engine.gemMineTimer))}s`;
      } else {
        plaque.textContent = `${activeMap.shortName.toUpperCase()} · ANDAR ${d.floor}`;
      }
    }
    if (exitBtn) exitBtn.classList.toggle('hidden', this.engine.mode === 'farm');
    this.syncNotificationsAndGuide();

    const meta = document.getElementById('hud-meta-strip');
    if (!meta) return;

    if (this.engine.mode === 'coliseum' && this.engine.p2) {
      const p2 = this.engine.p2;
      const p2Pct = Math.max(0, Math.min(100, Math.round((p2.hp / p2.maxHp) * 100)));
      meta.innerHTML = `
        <div class="boss-hud-banner">
          <div class="boss-hud-name">${this.engine.coliseumOpponentName.toUpperCase()} (${p2.hp})</div>
          <div class="boss-hp-bar">
            <div class="boss-hp-fill" style="width:${p2Pct}%"></div>
          </div>
        </div>
      `;
    } else if (this.engine.mode === 'farm' && this.engine.waveInFloor === 4) {
      const boss = this.engine.mobs.find((m) => m.kind === 'boss');
      const bPct = boss ? Math.max(0, Math.min(100, Math.round((boss.hp / boss.maxHp) * 100))) : 0;
      meta.innerHTML = `
        <div class="boss-hud-banner">
          <div class="boss-hud-name">${(boss?.name ?? activeMap.bossName).toUpperCase()} (${boss?.hp ?? 0})</div>
          <div class="boss-hp-bar">
            <div class="boss-hp-fill" style="width:${bPct}%"></div>
          </div>
        </div>
      `;
    } else {
      const w = this.engine.waveInFloor;
      const pips = [1, 2, 3, 4]
        .map((n) => `<span class="wave-pip ${n === 4 ? 'boss' : ''} ${w >= n ? 'done' : ''}"></span>`)
        .join('');
      const synTag = p1.loadout.synergyName
        ? ` · <span style="color:${p1.loadout.synergyColor}">${p1.loadout.synergyName.split(' ')[0]}</span>`
        : '';
      meta.innerHTML = `
        <div class="pve-meta-line">
          <span class="pve-meta-left" style="color:${activeMap.theme.accentHex}">
            ${elemIco(p1.elementId, 11)} ${p1.loadout.weaponName} +${p1.loadout.weaponUpgrade}${synTag} · ${uiIco('power', 10)} ${this.store.getBuildPower()}
          </span>
          <div class="wave-pips">
            <span>${this.engine.mode === 'gem_mine' ? 'GEODOS' : `SALA ${w}/4`}</span>
            ${this.engine.mode === 'farm' ? pips : ''}
          </div>
        </div>
      `;
    }
  }

  // === GAVETAS ===

  private renderDrawer(): void {
    const titleEl = document.getElementById('drawer-title')!;
    const body = document.getElementById('drawer-body')!;

    if (this.openDrawer === 'status') {
      titleEl.innerHTML = `${uiIco('profile', 14)} PERFIL, CLASSES & ASCENSÃO`;
      this.renderStatusDrawer(body);
    } else if (this.openDrawer === 'build') {
      const subTitle =
        this.buildSubTab === 'gems'
          ? `${uiIco('tab_gems', 14)} BUILD · GEMAS & FUSÃO`
          : this.buildSubTab === 'skills'
          ? `${uiIco('tab_skills', 14)} BUILD · ÁRVORE DE SKILLS`
          : this.buildSubTab === 'tiers'
          ? `${uiIco('tab_coliseum', 14)} BUILD · TIERS DE DESBLOQUEIO`
          : `${uiIco('tab_build', 14)} BUILD · ARSENAL & INVENTÁRIO`;
      titleEl.innerHTML = subTitle;
      this.renderBuildDrawer(body);
    } else if (this.openDrawer === 'map') {
      titleEl.innerHTML = `${uiIco('tab_map', 14)} MAPA DAS MASMORRAS`;
      this.renderMapDrawer(body);
    } else if (this.openDrawer === 'shop') {
      titleEl.innerHTML = `${uiIco('tab_shop', 14)} MERCADOR & BAÚS`;
      this.renderShopDrawer(body);
    } else if (this.openDrawer === 'coliseum') {
      titleEl.innerHTML = `${uiIco('tab_coliseum', 14)} TORNEIO DO COLISEU`;
      this.renderColiseumDrawer(body);
    }
  }

  // --- GAVETA 1: PERFIL DO JOGADOR (NOME + SOMA EXATA DE BP + SINERGIA) & EQUIPAMENTOS 6 SLOTS ---

  private renderStatusDrawer(body: HTMLElement): void {
    const d = this.store.data;
    const l = this.store.computePlayerLoadout();
    const el = getElement(l.elementId);
    const eq = d.equipped;
    const bpData = this.store.getBattlePowerBreakdown();
    const synergy = this.store.getActiveSynergy();
    const badges = this.store.getBadgeState();

    const canRebornNow = this.store.canReborn();
    const rawAsc = getHeroAscension(d.ascension);
    const activeAsc = rawAsc && rawAsc.baseClass === d.heroClass ? rawAsc : null;
    const subTabsHtml = `
      <div class="subtabs-4">
        <button class="df-btn small ${this.profileSubTab === 'profile' ? 'gold' : ''}" data-prof-tab="profile">
          ${uiIco('profile', 11)} PERFIL
        </button>
        <button class="df-btn small ${this.profileSubTab === 'classes' ? 'gold' : ''}" data-prof-tab="classes">
          ${uiIco('tab_build', 11)} CLASSES
        </button>
        <button class="df-btn small ${this.profileSubTab === 'ascension' ? 'gold' : ''} ${canRebornNow ? 'attn-btn' : ''}" data-prof-tab="ascension">
          ${canRebornNow ? `<span class="red-dot"></span>` : ''}
          ${uiIco('synergy', 11)} ASCENSÃO
        </button>
        <button class="df-btn small ${this.profileSubTab === 'skins' ? 'gold' : ''}" data-prof-tab="skins">
          ${uiIco('skins', 11)} SKINS
        </button>
      </div>
    `;

    const bindProfileSubTabs = () => {
      body.querySelectorAll<HTMLButtonElement>('[data-prof-tab]').forEach((b) => {
        b.addEventListener('click', () => {
          this.profileSubTab = b.dataset.profTab as 'profile' | 'classes' | 'ascension' | 'skins';
          this.editingName = false;
          this.audio.playClick();
          this.renderDrawer();
        });
      });
    };

    // === SUB-ABA: ASCENSÃO & REBORN ===
    if (this.profileSubTab === 'ascension') {
      const curClsDef = getHeroClass(d.heroClass);
      const ascOptions = getAscensionsForClass(d.heroClass);
      const lvlPct = Math.min(100, Math.round((d.heroLevel / MAX_LEVEL_FOR_REBORN) * 100));

      body.innerHTML = `
        ${subTabsHtml}

        <div class="df-frame ascension-banner" style="border-color:${canRebornNow ? '#ffe07d' : curClsDef.color}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
            <div>
              <div class="df-serif" style="font-size:11px;color:${canRebornNow ? '#ffe07d' : '#f4dfb0'};font-weight:700">
                ${canRebornNow ? 'REBORN PRONTO!' : `ASCENSÃO · ${curClsDef.name.toUpperCase()}`}
              </div>
              <div style="font-size:10.5px;color:#cfc6b8;margin-top:2px">
                Nv. <strong style="color:#ffe07d">${d.heroLevel}/${MAX_LEVEL_FOR_REBORN}</strong> · Reborns: <strong style="color:#7cf0a8">${d.rebornCount ?? 0}</strong>${activeAsc ? ` · <strong style="color:${activeAsc.color}">${activeAsc.name}</strong>` : ''}
              </div>
            </div>
            <button class="df-btn small" id="btn-asc-classes" style="flex-shrink:0">CLASSES</button>
          </div>
          <div class="tier-prog-track"><div class="tier-prog-fill" style="width:${lvlPct}%;background:${canRebornNow ? '#ffe07d' : curClsDef.color}"></div></div>
          <div class="asc-reborn-rules">
            <strong>Nv. ${MAX_LEVEL_FOR_REBORN}:</strong> volta ao Nv. 1 mantendo itens, ouro e gemas · <strong>+22% HP · +16% Dano · +8% Giro · +4 pts · Relíquia +3</strong>
          </div>
        </div>

        <div class="list-stack">
          ${ascOptions
            .map((asc) => {
              const isCurrent = d.ascension === asc.id;
              return `
                <div class="df-frame ascension-card ${isCurrent ? 'active' : ''}" style="border-color:${isCurrent ? asc.color : '#5a4a38'}">
                  <div class="class-head">
                    <div style="display:flex;align-items:center;gap:8px;min-width:0">
                      <div class="skin-preview-box" style="width:36px;height:36px;border-color:${asc.color}">
                        ${classIco(asc.baseClass, 26)}
                      </div>
                      <div style="min-width:0">
                        <div class="df-serif" style="font-size:11.5px;color:${asc.color};font-weight:700">
                          ${asc.name} <span style="font-size:10px;color:#cfc6b8;font-weight:600">· ${asc.title}</span>
                        </div>
                        <span class="asc-ref-tag">${asc.archetypeTag}</span>
                      </div>
                    </div>
                    ${isCurrent ? `<span class="reborn-pill">ATIVA</span>` : ''}
                  </div>

                  <div style="font-size:10.5px;color:#dfd5c5;line-height:1.35">${asc.description}</div>

                  <div class="asc-meta-box">
                    <div><strong style="color:#dfbe82">Armas:</strong> ${asc.weaponsText}</div>
                    <div><strong style="color:#7cf0a8">Bônus:</strong> ${asc.bonusesText}</div>
                  </div>

                  <div class="asc-skills-list">
                    ${asc.skillPreview
                      .map(
                        (s, idx) => `
                          <div class="asc-skill-row">
                            <span class="asc-sk-num" style="border-color:${asc.color};color:${asc.color}">[${idx + 1}]</span>
                            <span>${s}</span>
                          </div>
                        `
                      )
                      .join('')}
                  </div>

                  <button
                    class="df-btn ${canRebornNow ? 'gold attn-btn' : isCurrent ? 'emerald' : ''}"
                    data-reborn-asc="${asc.id}"
                    ${!canRebornNow ? 'disabled' : ''}
                  >
                    ${
                      canRebornNow
                        ? `${uiIco('synergy', 13)} ${isCurrent ? `REBORN +1 · ${asc.name.toUpperCase()}` : `ASCENDER: ${asc.name.toUpperCase()}`}`
                        : isCurrent
                        ? `ATIVA · PRÓXIMO REBORN NV. ${MAX_LEVEL_FOR_REBORN}`
                        : `${uiIco('lock', 12)} BLOQUEADO · NV. ${MAX_LEVEL_FOR_REBORN} (${d.heroLevel}/${MAX_LEVEL_FOR_REBORN})`
                    }
                  </button>
                </div>
              `;
            })
            .join('')}
        </div>
      `;

      bindProfileSubTabs();
      body.querySelector('#btn-asc-classes')?.addEventListener('click', () => {
        this.profileSubTab = 'classes';
        this.audio.playClick();
        this.renderDrawer();
      });
      body.querySelectorAll<HTMLButtonElement>('[data-reborn-asc]').forEach((b) => {
        b.addEventListener('click', () => {
          const ascId = b.dataset.rebornAsc as HeroAscensionId;
          const res = this.store.performReborn(ascId);
          if (res.ok) {
            this.selectedItemUid = this.store.data.equipped.weaponUid;
            this.engine.syncLiveBuild();
            this.renderSkillHotbar();
            this.audio.playUltimate();
          }
          this.showToast(res.msg);
        });
      });
      return;
    }

    // === SUB-ABA: CLASSES (CONJURADOR, GUERREIRO, ATIRADOR, ASSASSINO) ===
    if (this.profileSubTab === 'classes') {
      const curCls = d.heroClass;
      body.innerHTML = `
        ${subTabsHtml}
        <div class="drawer-hint">Troque de classe livremente — itens e BP permanecem intactos.</div>
        <div class="list-stack">
          ${HERO_CLASSES.map((c) => {
            const active = c.id === curCls;
            return `
              <div class="df-frame class-card ${active ? 'active' : ''}" style="border-color:${active ? c.color : '#4c3f30'}">
                <div class="class-head">
                  <div style="display:flex;align-items:center;gap:8px;min-width:0">
                    <div class="skin-preview-box" style="width:36px;height:36px;border-color:${c.color}">
                      ${classIco(c.id, 28)}
                    </div>
                    <div style="min-width:0">
                      <div class="df-serif" style="font-size:10px;color:${c.color};font-weight:700">${c.name} · <span style="font-size:10.5px;color:#cfc6b8">${c.title}</span></div>
                      <div style="font-size:10px;color:#ffe37d">${c.bonusesText}</div>
                    </div>
                  </div>
                  <button class="df-btn small ${active ? 'emerald' : 'gold'}" data-pick-class="${c.id}" ${active ? 'disabled' : ''}>
                    ${active ? 'ATIVA' : 'USAR'}
                  </button>
                </div>
                <div style="font-size:10px;color:#cfc6b8;line-height:1.35">${c.description}</div>
                <div class="class-skills-mini">
                  ${c.skillSummary.map((s, idx) => `<span class="class-skill-pill">[${idx + 1}] ${s}</span>`).join('')}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;

      bindProfileSubTabs();
      body.querySelectorAll<HTMLButtonElement>('[data-pick-class]').forEach((b) => {
        b.addEventListener('click', () => {
          const nextCls = b.dataset.pickClass as HeroClassId;
          this.selectedItemUid = null;
          this.store.setHeroClass(nextCls);
          this.engine.syncLiveBuild();
          this.renderSkillHotbar();
          this.audio.playUltimate();
          this.showToast(`Classe alterada para ${getHeroClass(nextCls).name.toUpperCase()}!`);
        });
      });
      return;
    }

    // === SUB-ABA: SKINS DO JOGADOR ===
    if (this.profileSubTab === 'skins') {
      const gold = d.gold;
      body.innerHTML = `
        ${subTabsHtml}
        <div class="drawer-hint">Personalize o visual do herói na arena.</div>
        <div class="skin-grid">
          ${HERO_SKINS.map((sk) => {
            const unlocked = this.store.isSkinUnlocked(sk.id);
            const eqSkin = d.activeSkin === sk.id;
            const canBuy = !unlocked && gold >= sk.costGold;
            return `
              <div class="df-frame skin-card ${eqSkin ? 'equipped' : ''}" style="border-color:${eqSkin ? sk.color : '#4c3f30'}">
                <div class="skin-preview-box" style="border-color:${sk.color}">
                  ${skinIco(sk.id, 34)}
                </div>
                <div class="df-serif" style="font-size:8.5px;color:${sk.color};font-weight:700">${sk.name}</div>
                <div style="font-size:10px;color:#bdb2a2">${sk.rarityLabel.toUpperCase()}</div>
                <div style="font-size:10px;color:#cfc6b8;line-height:1.3;flex:1">${sk.description}</div>
                ${sk.freeUnlockHint && !unlocked ? `<div style="font-size:6px;color:#dfbe82">${sk.freeUnlockHint}</div>` : ''}
                <button
                  class="df-btn small ${eqSkin ? '' : unlocked ? 'emerald' : 'gold'}"
                  style="width:100%"
                  data-pick-skin="${sk.id}"
                  ${eqSkin || (!unlocked && !canBuy) ? 'disabled' : ''}
                >
                  ${eqSkin ? 'EQUIPADA' : unlocked ? 'EQUIPAR' : `${uiIco('gold', 10)} ${sk.costGold}`}
                </button>
              </div>
            `;
          }).join('')}
        </div>
      `;

      bindProfileSubTabs();
      body.querySelectorAll<HTMLButtonElement>('[data-pick-skin]').forEach((b) => {
        b.addEventListener('click', () => {
          const skinId = b.dataset.pickSkin as HeroSkinId;
          const res = this.store.buyOrEquipSkin(skinId);
          if (res.ok) {
            this.engine.syncLiveBuild();
            this.audio.playUltimate();
          }
          this.showToast(res.msg);
        });
      });
      return;
    }

    if (this.profileSubTab === 'profile') {
      const curClsDef = getHeroClass(d.heroClass);
      const curSkinDef = getHeroSkin(d.activeSkin);
      const skinPal = curSkinDef.bodyPalette;
      const nextXp = getXpForNextLevel(d.heroLevel);
      const wItem = this.store.getEquippedWeapon();
      const grimItem = this.store.getItem(eq.grimoireUid);
      const grimEl = grimItem?.element ? getElement(grimItem.element) : null;
      const offLabel =
        d.heroClass === 'guerreiro'
          ? 'MÃO SEC.'
          : d.heroClass === 'atirador'
          ? 'ALJAVA / LUN.'
          : d.heroClass === 'assassino'
          ? 'SECUNDÁRIA'
          : 'GRIMÓRIO';

      const synergyHtml = synergy
        ? `
          <div class="df-frame synergy-card" style="border-color:${synergy.color}">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span class="df-serif" style="font-size:9px;color:${synergy.color};font-weight:700;display:inline-flex;align-items:center;gap:5px">
                ${uiIco('synergy', 14)} SINERGIA: ${synergy.name.toUpperCase()}
              </span>
              <button class="df-btn small" id="btn-jump-grimoire" style="padding:2px 6px;font-size:10.5px">TROCAR</button>
            </div>
            <div class="synergy-formula">
              <span class="synergy-pill" style="border-color:${el.palette.mid}">
                ${d.heroClass === 'conjurador' ? elemIco(l.elementId, 12) : itemIco(wItem, 13)} ${d.heroClass === 'conjurador' ? el.shortName : (wItem.archetype ?? 'Arma').toUpperCase()}
              </span>
              <span style="color:#dfbe82">+</span>
              <span class="synergy-pill" style="border-color:${grimEl?.palette.mid ?? '#594b3b'}">
                ${grimItem ? (d.heroClass === 'conjurador' && grimItem.element ? elemIco(grimItem.element, 12) : itemIco(grimItem, 13)) : ''} ${d.heroClass === 'conjurador' ? (grimEl?.shortName ?? '—') : (grimItem?.name.split(' ')[0] ?? '—')}
              </span>
              <span style="color:#dfbe82">=</span>
              <span class="synergy-pill" style="border-color:${synergy.color};color:${synergy.color}">
                ${synergy.shortName.toUpperCase()}
              </span>
            </div>
            <div style="font-size:10.5px;color:#e8cfa0">
              <strong style="color:${synergy.secondaryColor}">${synergy.subAbilityName}:</strong> <span style="color:#cfc6b8">${synergy.subAbilityDesc}</span>
            </div>
          </div>
        `
        : `
          <div class="df-frame synergy-card">
            <div class="df-serif" style="font-size:9px;color:#dfbe82;font-weight:700">SINERGIA INATIVA</div>
            <div style="font-size:10.5px;color:#bdb2a2">Equipe um item de ${offLabel} na aba BUILD para ativar sua Sinergia de Classe!</div>
            <button class="df-btn small gold" id="btn-jump-grimoire">EQUIPAR ${offLabel}</button>
          </div>
        `;

      const bpRowsHtml = bpData.rows
        .map(
          (r) => `
            <div class="bp-sum-row">
              <span style="display:inline-flex;align-items:center;gap:5px;color:#cfc6b8">
                ${r.item ? itemIco(r.item, 15) : r.slot === 'gems' ? uiIco('tab_gems', 14) : slotPlaceholderIco(r.slot, 14)}
                <span><strong style="color:#e8cfa0">${r.slot === 'grimoire' && d.heroClass !== 'conjurador' ? 'Mão Sec.' : r.label}:</strong> ${r.itemName}</span>
              </span>
              <strong style="color:${r.bp > 0 ? '#ffe37d' : '#6e655c'}">+${r.bp} BP</strong>
            </div>
          `
        )
        .join('');

      const hitDmg = this.engine.p1.scaledPrimaryDamage;
      const cdrPct = Math.round((1 - (l.skillCooldownMult ?? 1)) * 100);
      const critChancePct = Math.round(l.critChance * 100);
      const critDmgPct = Math.round((l.critDamageMult ?? 1.65) * 100);
      const skillPwrPct = Math.round((l.skillPowerMult ?? 1) * 100);
      const reachPct = Math.round((l.weaponScale ?? 1) * 100);
      const statsCardHtml = `
        <div class="df-frame profile-stats-card">
          <div class="df-serif" style="font-size:10.5px;color:#dfbe82;font-weight:700;display:flex;justify-content:space-between;align-items:center">
            <span>STATUS DO PERSONAGEM</span>
            <span style="font-family:'Inter',sans-serif;font-size:9.5px;color:#bdb2a2">Andar ${d.floor}/${d.maxFloor}</span>
          </div>
          <div class="profile-stats-grid">
            <div class="pstat-item"><span class="pstat-lbl">HP Máx</span><strong class="pstat-val" style="color:#7cf0a8">${el.maxHp + l.bonusHp}</strong></div>
            <div class="pstat-item"><span class="pstat-lbl">Escudo</span><strong class="pstat-val" style="color:#73eff7">${el.startShield + l.bonusShield}</strong></div>
            <div class="pstat-item"><span class="pstat-lbl">Dano</span><strong class="pstat-val" style="color:#ff9e68">${hitDmg} (${Math.round(l.damageMult * 100)}%)</strong></div>
            <div class="pstat-item"><span class="pstat-lbl">Redução CD</span><strong class="pstat-val" style="color:#63d2ff">${cdrPct > 0 ? `-${cdrPct}%` : '0%'}</strong></div>
            <div class="pstat-item"><span class="pstat-lbl">Chance Crítica</span><strong class="pstat-val" style="color:#ffe07d">${critChancePct}%</strong></div>
            <div class="pstat-item"><span class="pstat-lbl">Dano Crítico</span><strong class="pstat-val" style="color:#ffd056">${critDmgPct}%</strong></div>
            <div class="pstat-item"><span class="pstat-lbl">Poder Skills</span><strong class="pstat-val" style="color:#d796ff">${skillPwrPct}%</strong></div>
            <div class="pstat-item"><span class="pstat-lbl">Vel. Ataque</span><strong class="pstat-val">${Math.round(l.castSpeedMult * 100)}%</strong></div>
            <div class="pstat-item"><span class="pstat-lbl">Vampirismo</span><strong class="pstat-val" style="color:#ff8a95">${Math.round(l.lifesteal * 100)}%</strong></div>
            <div class="pstat-item"><span class="pstat-lbl">Alcance Arma</span><strong class="pstat-val">${reachPct}%</strong></div>
            <div class="pstat-item"><span class="pstat-lbl">Vel. Arena</span><strong class="pstat-val">${Math.round(l.moveSpeedMult * 100)}%</strong></div>
            <div class="pstat-item"><span class="pstat-lbl">Projéteis</span><strong class="pstat-val">${1 + l.extraProjectiles}x</strong></div>
            <div class="pstat-item"><span class="pstat-lbl">Carga Supremo</span><strong class="pstat-val" style="color:#7cc5f5">${Math.round(l.ultChargeMult * 100)}%</strong></div>
            <div class="pstat-item"><span class="pstat-lbl">Ouro / Baús</span><strong class="pstat-val" style="color:#dfbe82">${l.mobGoldLevel > 0 ? `N${l.mobGoldLevel}` : 'Bloq.'} / ${l.chestHunterLevel > 0 ? `N${l.chestHunterLevel}` : 'Chefe'}</strong></div>
          </div>
        </div>
      `;

      body.innerHTML = `
        ${subTabsHtml}

        <div class="df-frame profile-hero-card">
          <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1">
            <div class="rpg-hero-sphere" style="width:36px;height:36px;flex-shrink:0;background:radial-gradient(circle at 32% 30%,${skinPal.highlight},${skinPal.mid} 55%,${skinPal.dark})"></div>
            <div style="min-width:0;flex:1">
              ${
                this.editingName
                  ? `<div class="profile-name-row">
                       <input class="profile-name-input" id="input-player-name" maxlength="18" value="${d.playerName}" />
                       <button class="df-btn small emerald" id="btn-save-name" style="padding:2px 6px;font-size:10.5px">OK</button>
                     </div>`
                  : `<div class="profile-name-row">
                       <span class="df-serif" style="font-size:12px;color:#fff2d4;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${d.playerName}</span>
                       <button class="tiny-tool" id="btn-edit-name" style="font-size:10px;min-height:16px">EDITAR</button>
                     </div>`
              }
              <div style="font-size:10.5px;color:#a9b8c7;margin-top:2px">
                <strong style="color:${activeAsc ? activeAsc.color : curClsDef.color}">${activeAsc ? `${activeAsc.name} (${curClsDef.name})` : curClsDef.name}</strong> · Nv.<strong style="color:#dfbe82">${d.heroLevel}</strong>${(d.rebornCount ?? 0) > 0 ? ` · <span class="reborn-pill">R${d.rebornCount ?? 0}</span>` : ''} · XP ${d.heroLevel >= MAX_LEVEL_FOR_REBORN ? 'MÁX' : `${d.heroXp}/${nextXp}`}
              </div>
              <div style="font-size:10px;color:#bdb2a2;margin-top:2px">
                Skin: <span style="color:${curSkinDef.color}">${curSkinDef.name}</span> · Abates: ${d.totalKills}
              </div>
            </div>
          </div>

          <div class="profile-bp-crest">
            <div class="profile-bp-label">PODER DE BATALHA</div>
            <div class="profile-bp-val">${bpData.total}</div>
          </div>
        </div>

        <div class="df-frame reborn-callout" style="border-color:${canRebornNow ? '#ffe07d' : activeAsc ? activeAsc.color : '#5a4a38'}">
          <div style="min-width:0">
            <div class="df-serif" style="font-size:10px;color:${canRebornNow ? '#ffe07d' : activeAsc ? activeAsc.color : '#dfbe82'};font-weight:700">
              ${
                canRebornNow
                  ? `REBORN PRONTO (NV. ${MAX_LEVEL_FOR_REBORN})!`
                  : activeAsc
                  ? `${activeAsc.name.toUpperCase()} (${d.rebornCount ?? 0}º REBORN)`
                  : `REBORN & ASCENSÃO`
              }
            </div>
            <div style="font-size:10px;color:#cfc6b8;margin-top:2px">
              ${
                canRebornNow
                  ? 'Escolha sua Ascensão e desbloqueie 3 skills exclusivas!'
                  : `Nv. ${d.heroLevel}/${MAX_LEVEL_FOR_REBORN} · Skills nos Nvs. 1, 5 e 10`
              }
            </div>
          </div>
          <button class="df-btn small ${canRebornNow ? 'gold attn-btn' : 'royal'}" id="btn-jump-ascension" style="flex-shrink:0">
            ${canRebornNow ? 'ASCENDER >' : 'VER >'}
          </button>
        </div>

        ${statsCardHtml}

        ${synergyHtml}

        <div class="df-frame bp-sum-table">
          <div style="font-size:10.5px;color:#dfbe82;margin-bottom:2px;font-family:'Cinzel',serif;font-weight:700">
            SOMA DO PODER DE BATALHA (ITENS EQUIPADOS)
          </div>
          ${bpRowsHtml}
          <div class="bp-sum-row total">
            <strong>PODER DE BATALHA TOTAL</strong>
            <strong>${bpData.total} BP</strong>
          </div>
        </div>
      `;

      bindProfileSubTabs();
      body.querySelector('#btn-edit-name')?.addEventListener('click', () => {
        this.editingName = true;
        this.renderDrawer();
        const inp = body.querySelector<HTMLInputElement>('#input-player-name');
        inp?.focus();
        inp?.select();
      });
      const saveName = () => {
        const inp = body.querySelector<HTMLInputElement>('#input-player-name');
        this.editingName = false;
        if (inp) this.store.setPlayerName(inp.value);
        this.audio.playHeal();
        this.renderDrawer();
        this.showToast(`Nome atualizado: ${this.store.data.playerName}`);
      };
      body.querySelector('#btn-save-name')?.addEventListener('click', saveName);
      body.querySelector<HTMLInputElement>('#input-player-name')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          saveName();
        } else if (e.key === 'Escape') {
          this.editingName = false;
          this.renderDrawer();
        }
      });
      body.querySelector('#btn-jump-ascension')?.addEventListener('click', () => {
        this.profileSubTab = 'ascension';
        this.audio.playClick();
        this.renderDrawer();
      });
      body.querySelector('#btn-jump-grimoire')?.addEventListener('click', () => {
        this.buildSlotFilter = 'grimoire';
        this.selectedItemUid = null;
        this.audio.playClick();
        this.toggleDrawer('build');
      });
      return;
    }
  }

  // --- GAVETA 2: BUILD UNIFICADA (EQUIP · GEMAS · SKILLS · TIERS) ---

  private buildSubTabsHtml(): string {
    const badges = this.store.getBadgeState();
    const specFree = this.store.getUnspentActiveSkillSpecCount();
    const curTier = getLootUnlockTier(this.store.data.heroLevel);
    const tabBadge = (n: number) => (n > 0 ? `<span class="red-badge-num" style="top:-4px;right:-3px">${n > 9 ? '9+' : n}</span>` : '');
    return `
      <div class="subtabs-4 build-subtabs">
        <button class="df-btn small ${this.buildSubTab === 'equip' ? 'gold' : ''}" data-build-sub="equip">
          ${uiIco('tab_build', 11)} EQUIP ${tabBadge(badges.build)}
        </button>
        <button class="df-btn small ${this.buildSubTab === 'gems' ? 'gold' : ''}" data-build-sub="gems">
          ${uiIco('tab_gems', 11)} GEMAS ${tabBadge(badges.gems)}
        </button>
        <button class="df-btn small ${this.buildSubTab === 'skills' ? 'gold' : ''}" data-build-sub="skills">
          ${uiIco('tab_skills', 11)} SKILLS ${tabBadge(badges.skills + (specFree > 0 ? 1 : 0))}
        </button>
        <button class="df-btn small ${this.buildSubTab === 'tiers' ? 'gold' : ''}" data-build-sub="tiers">
          ${uiIco('tab_coliseum', 11)} T${curTier.id}
        </button>
      </div>
    `;
  }

  private bindBuildSubTabs(body: HTMLElement): void {
    body.querySelectorAll<HTMLButtonElement>('[data-build-sub]').forEach((b) => {
      b.addEventListener('click', () => {
        this.buildSubTab = b.dataset.buildSub as 'equip' | 'gems' | 'skills' | 'tiers';
        this.audio.playClick();
        this.renderDrawer();
      });
    });
  }

  private slotLabelPt(slot: EquipSlot): string {
    const cls = this.store.data.heroClass;
    if (slot === 'grimoire') {
      return cls === 'guerreiro' ? 'SEC' : cls === 'atirador' ? 'ALJ' : cls === 'assassino' ? 'SEC' : 'GRIM';
    }
    const map: Record<EquipSlot, string> = {
      weapon: 'ARMA',
      grimoire: 'GRIM',
      helmet: 'ELMO',
      armor: 'ARMAD',
      boots: 'BOTAS',
      ring: 'ANEL',
      amulet: 'AMUL',
      soul: 'ALMA',
    };
    return map[slot];
  }

  private slotToInvCat(slot: EquipSlot): 'weapons' | 'armor' | 'boots' | 'accessories' {
    if (slot === 'weapon' || slot === 'grimoire') return 'weapons';
    if (slot === 'helmet' || slot === 'armor') return 'armor';
    if (slot === 'boots') return 'boots';
    return 'accessories';
  }

  private renderBuildDrawer(body: HTMLElement): void {
    if (this.buildSubTab === 'gems') {
      this.renderGemsDrawer(body);
      return;
    }
    if (this.buildSubTab === 'skills') {
      this.renderSkillsDrawer(body);
      return;
    }
    if (this.buildSubTab === 'tiers') {
      this.renderUnlockTiersDrawer(body);
      return;
    }

    const d = this.store.data;
    const eq = d.equipped;
    const badges = this.store.getBadgeState();
    const bpTotal = this.store.getBattlePowerBreakdown().total;
    const loadout = this.store.computePlayerLoadout();
    const elCfg = getElement(loadout.elementId);
    const synergy = this.store.getActiveSynergy();
    const skinPal = getHeroSkin(d.activeSkin).bodyPalette;
    const curTier = getLootUnlockTier(d.heroLevel);

    const wItem = this.store.getItem(eq.weaponUid);
    const leftSlots: { slot: EquipSlot; item: OwnedItem | null }[] = [
      { slot: 'helmet', item: this.store.getItem(eq.helmetUid) },
      { slot: 'armor', item: this.store.getItem(eq.armorUid) },
      { slot: 'boots', item: this.store.getItem(eq.bootsUid) },
      { slot: 'soul', item: this.store.getItem(eq.soulUid) },
    ];
    const rightSlots: { slot: EquipSlot; item: OwnedItem | null }[] = [
      { slot: 'weapon', item: wItem },
      { slot: 'grimoire', item: this.store.getItem(eq.grimoireUid) },
      { slot: 'ring', item: this.store.getItem(eq.ringUid) },
      { slot: 'amulet', item: this.store.getItem(eq.amuletUid) },
    ];

    const renderPaperdollSlot = (slot: EquipSlot, item: OwnedItem | null) => {
      const col = item ? RARITY_META[item.rarity].color : '#4a3d2e';
      const slotAlert = badges.buildSlots[slot] > 0;
      const isFocused = item ? this.selectedItemUid === item.uid : this.buildSlotFilter === slot;
      return `
        <button
          class="pd-slot ${item ? 'filled' : 'empty'} ${isFocused ? 'focused' : ''}"
          style="border-color:${col}"
          data-drop-slot="${slot}"
          title="${item ? `${item.name} +${item.upgrade}` : `Slot vazio: ${this.slotLabelPt(slot)}`}"
        >
          ${slotAlert ? `<span class="red-dot"></span>` : ''}
          ${item ? itemIco(item, 24) : slotPlaceholderIco(slot, 22)}
          ${item && item.upgrade > 0 ? `<span class="pd-plus">+${item.upgrade}</span>` : ''}
          <span class="pd-lbl">${this.slotLabelPt(slot)}</span>
        </button>
      `;
    };

    const gemSocketsHtml = Array.from({ length: wItem?.gemSlots ?? 1 }, (_, i) => {
      const gUid = wItem?.socketedGemUids[i];
      const g = gUid ? this.store.getGem(gUid) : null;
      return `<span class="pd-soc-dot" style="${g ? `border-color:${GEM_CATALOG[g.kind].color}` : ''}">${g ? gemIco(g.kind, g.tier, 14) : uiIco('socket_empty', 12)}</span>`;
    }).join('');

    // Inventário filtrado por categoria (5 colunas estilo MMORPG clássico!)
    const isGemFilter = this.invCategoryFilter === 'gems';
    const filteredItems =
      this.invCategoryFilter === 'gems'
        ? []
        : this.store.getFilteredInventory(this.invCategoryFilter);
    const filteredGems = isGemFilter ? [...d.gems].sort((a, b) => b.tier - a.tier) : [];

    let inspectorHtml = '';
    if (isGemFilter) {
      let selGem: OwnedGem | null =
        (this.selectedGemUid ? this.store.getGem(this.selectedGemUid) : null) ?? filteredGems[0] ?? null;
      this.selectedGemUid = selGem?.uid ?? null;
      if (selGem) {
        const meta = GEM_CATALOG[selGem.kind];
        const host = this.store.isGemSocketedAnywhere(selGem.uid);
        inspectorHtml = `
          <div class="df-frame inspector compact-insp" style="border-color:${meta.color}">
            <div class="inspector-top">
              <span class="df-serif" style="color:${meta.color};display:inline-flex;align-items:center;gap:6px">
                ${gemIco(selGem.kind, selGem.tier, 20)} ${meta.name} ${GEM_TIER_NAMES[selGem.tier]} (T${selGem.tier})
              </span>
              <span class="bp-chip">${formatGemBonus(selGem)}</span>
            </div>
            <div class="inspector-desc">Arraste esta gema até o slot <strong>ARMA</strong> acima ou clique abaixo para encaixar.</div>
            <div class="inspector-btns">
              ${
                host
                  ? `<button class="df-btn small" disabled>ENCAIXADA EM ${host.name.toUpperCase()}</button>`
                  : `<button class="df-btn small emerald" id="btn-bag-socket-gem">ENCAIXAR NA ARMA</button>`
              }
              <button class="df-btn small royal" id="btn-goto-gems">${uiIco('fuse', 11)} FUNDIR / MINA</button>
            </div>
          </div>
        `;
      } else {
        inspectorHtml = `<div class="df-frame inspector compact-insp"><div class="inspector-desc">Nenhuma gema na mochila. Visite a Mina de Gemas ou lapide fragmentos em GEMAS!</div></div>`;
      }
    } else {
      let selItem = this.selectedItemUid ? this.store.getItem(this.selectedItemUid) : null;
      if (!selItem || !filteredItems.some((i) => i.uid === selItem!.uid)) {
        selItem = filteredItems[0] ?? this.store.getEquippedWeapon();
        this.selectedItemUid = selItem?.uid ?? null;
      }
      inspectorHtml = selItem
        ? this.buildItemInspectorHtml(selItem)
        : `<div class="df-frame inspector compact-insp"><div class="inspector-desc">Sem itens nesta categoria. Abra Baús ou avance andares para saquear!</div></div>`;
    }

    // Células do inventário 5xN (mínimo 20 células para visual fiel à mochila clássica!)
    const entryCount = isGemFilter ? filteredGems.length : filteredItems.length;
    const totalCells = Math.max(20, Math.ceil(entryCount / 5) * 5);
    const bagCellsHtml: string[] = [];

    for (let idx = 0; idx < totalCells; idx++) {
      if (isGemFilter) {
        const g = filteredGems[idx];
        if (!g) {
          bagCellsHtml.push(`<div class="bag-cell empty"></div>`);
          continue;
        }
        const meta = GEM_CATALOG[g.kind];
        const isSock = Boolean(this.store.isGemSocketedAnywhere(g.uid));
        const isSel = this.selectedGemUid === g.uid;
        bagCellsHtml.push(`
          <button
            class="bag-cell filled ${isSel ? 'sel' : ''}"
            style="border-color:${meta.color}"
            data-bag-gem="${g.uid}"
            title="${meta.name} T${g.tier} (${formatGemBonus(g)}) — Arraste p/ ARMA"
          >
            ${isSock ? `<span class="bag-eq">EQ</span>` : ''}
            ${gemIco(g.kind, g.tier, 26)}
            <span class="bag-qty" style="color:${meta.color}">T${g.tier}</span>
          </button>
        `);
      } else {
        const it = filteredItems[idx];
        if (!it) {
          bagCellsHtml.push(`<div class="bag-cell empty"></div>`);
          continue;
        }
        const rar = RARITY_META[it.rarity];
        const isEq = this.store.isEquipped(it.uid);
        const isSel = this.selectedItemUid === it.uid;
        const isNew = this.store.unseenItemUids.has(it.uid);
        bagCellsHtml.push(`
          <button
            class="bag-cell filled ${isSel ? 'sel' : ''}"
            style="border-color:${rar.color}"
            data-bag-item="${it.uid}"
            data-bag-slot="${it.slot}"
            title="${it.name} +${it.upgrade} (${rar.label}) — Arraste p/ ${this.slotLabelPt(it.slot)}"
          >
            ${isNew ? `<span class="red-dot" style="top:2px;right:2px"></span>` : ''}
            ${isEq ? `<span class="bag-eq">EQ</span>` : ''}
            ${itemIco(it, 26)}
            ${it.upgrade > 0 ? `<span class="bag-qty" style="color:#ffe37d">+${it.upgrade}</span>` : `<span class="bag-slot-mini">${this.slotLabelPt(it.slot).slice(0, 3)}</span>`}
          </button>
        `);
      }
    }

    const filterBtns: { id: 'all' | 'weapons' | 'armor' | 'boots' | 'accessories' | 'gems'; lbl: string }[] = [
      { id: 'all', lbl: 'TODOS' },
      { id: 'weapons', lbl: 'ARMAS' },
      { id: 'armor', lbl: 'ARMAD' },
      { id: 'boots', lbl: 'BOTAS' },
      { id: 'accessories', lbl: 'ACESS' },
      { id: 'gems', lbl: 'GEMAS' },
    ];

    body.innerHTML = `
      ${this.buildSubTabsHtml()}

      <!-- REFERÊNCIA #1: PAPERDOLL GÓTICO 8 SLOTS COM BP + PERSONAGEM + SOC -->
      <div class="df-frame gothic-paperdoll">
        <div class="pd-header">
          <span class="bp-emblem">${uiIco('power', 11)} BP ${bpTotal}</span>
          <span class="pd-hero-name">${d.playerName} · Nv.${d.heroLevel}</span>
          <button class="pd-tier-pill" id="btn-pd-tiers" style="border-color:${curTier.color};color:${curTier.color}">
            T${curTier.id} · ${curTier.title}
          </button>
        </div>

        <div class="pd-stage">
          <div class="pd-col">
            ${leftSlots.map((s) => renderPaperdollSlot(s.slot, s.item)).join('')}
          </div>

          <div class="pd-center">
            <div class="pd-altar-ring" style="border-color:${synergy?.color ?? skinPal.light}">
              <div class="rpg-hero-aura" style="background:radial-gradient(circle, ${(synergy?.color ?? skinPal.mid)}55 0%, transparent 72%)">
                <div class="rpg-hero-sphere" style="background:radial-gradient(circle at 32% 30%,${skinPal.highlight},${skinPal.mid} 55%,${skinPal.dark})"></div>
              </div>
              <div class="rpg-pedestal-base"></div>
            </div>

            <div class="pd-syn-badge" style="border-color:${synergy?.color ?? '#6e5c45'}">
              ${uiIco('synergy', 10)}
              <span style="color:${synergy?.color ?? '#dfbe82'}">${synergy ? synergy.shortName : getHeroClass(d.heroClass).name}</span>
            </div>

            <div class="pd-mini-stats">
              <span>HP <strong>${elCfg.maxHp + loadout.bonusHp}</strong></span>
              <span>ATQ <strong>${Math.round(loadout.damageMult * 100)}%</strong></span>
              <span>GIRO <strong>${Math.round(loadout.castSpeedMult * 100)}%</strong></span>
              <span>CH.CRÍT <strong>${Math.round(loadout.critChance * 100)}%</strong></span>
            </div>

            <div class="pd-soc-strip" title="Gemas encaixadas na Arma">
              <span style="font-size:6px;color:#bdb2a2">SOC.</span>
              ${gemSocketsHtml}
            </div>
          </div>

          <div class="pd-col">
            ${rightSlots.map((s) => renderPaperdollSlot(s.slot, s.item)).join('')}
          </div>
        </div>
      </div>

      ${inspectorHtml}

      <!-- REFERÊNCIA #2: MOCHILA EM GRADE 5xN COM FILTROS + ARRASTAR PARA O SLOT -->
      <div class="df-frame gothic-bag-panel">
        <div class="bag-filter-bar">
          ${filterBtns
            .map(
              (f) => `
                <button class="bag-filter-btn ${this.invCategoryFilter === f.id ? 'active' : ''}" data-inv-filter="${f.id}">
                  ${f.lbl}
                </button>
              `
            )
            .join('')}
        </div>

        <div class="bag-grid-5">
          ${bagCellsHtml.join('')}
        </div>

        ${
          !isGemFilter
            ? (() => {
                const sellTiers: { r: Rarity; lbl: string }[] = [
                  { r: 'comum', lbl: 'Comuns' },
                  { r: 'raro', lbl: 'Raros' },
                  { r: 'epico', lbl: 'Épicos' },
                ];
                const bulkBtns = sellTiers
                  .map(({ r, lbl }) => {
                    const prev = this.store.getBulkSellPreview(r);
                    const col = RARITY_META[r].color;
                    return `
                      <button
                        class="bag-sell-btn"
                        style="border-color:${prev.count > 0 ? col : '#332b24'};color:${prev.count > 0 ? col : '#756a5e'}"
                        data-bulk-sell="${r}"
                        ${prev.count === 0 ? 'disabled' : ''}
                      >
                        ${lbl} (${prev.count})${prev.gold > 0 ? ` · +${prev.gold}` : ''}
                      </button>
                    `;
                  })
                  .join('');

                const autoChips = sellTiers
                  .map(({ r }) => {
                    const on = this.store.isAutoSellRarity(r);
                    const col = RARITY_META[r].color;
                    return `
                      <button
                        class="autosell-chip ${on ? 'on' : ''}"
                        style="${on ? `border-color:${col};color:${col}` : ''}"
                        data-toggle-autosell="${r}"
                      >
                        ${on ? 'ON · ' : ''}${RARITY_META[r].label}
                      </button>
                    `;
                  })
                  .join('');

                return `
                  <div class="bag-sell-panel">
                    <div class="bag-sell-row">
                      <span class="bag-sell-lbl">VENDER:</span>
                      <div class="bag-sell-btns">${bulkBtns}</div>
                    </div>
                    <div class="bag-sell-row">
                      <span class="bag-sell-lbl">AUTO:</span>
                      <div class="bag-sell-btns">${autoChips}</div>
                    </div>
                  </div>
                `;
              })()
            : ''
        }

        <div class="bag-footer">
          <div class="bag-currency-pill">${uiIco('gold', 12)} <strong>${d.gold.toLocaleString('pt-BR')}</strong></div>
          <div class="bag-currency-pill">${uiIco('shard', 12)} <strong>${d.gemDust}</strong></div>
          <div class="bag-hint">${entryCount}/${totalCells} · Arraste p/ slot</div>
        </div>
      </div>
    `;

    this.bindBuildSubTabs(body);

    body.querySelector('#btn-pd-tiers')?.addEventListener('click', () => {
      this.buildSubTab = 'tiers';
      this.audio.playClick();
      this.renderDrawer();
    });

    body.querySelectorAll<HTMLButtonElement>('[data-inv-filter]').forEach((b) => {
      b.addEventListener('click', () => {
        this.invCategoryFilter = b.dataset.invFilter as typeof this.invCategoryFilter;
        this.audio.playClick();
        this.renderDrawer();
      });
    });

    body.querySelectorAll<HTMLButtonElement>('[data-bulk-sell]').forEach((b) => {
      b.addEventListener('click', () => {
        const rar = b.dataset.bulkSell as Rarity;
        const res = this.store.sellItemsByRarity(rar);
        if (res.count > 0) {
          this.selectedItemUid = this.store.data.equipped.weaponUid;
          this.audio.playClick();
          this.showToast(`Vendidos ${res.count} ${RARITY_META[rar].label}(s) por +${res.gold} Ouro!`);
        }
      });
    });

    body.querySelectorAll<HTMLButtonElement>('[data-toggle-autosell]').forEach((b) => {
      b.addEventListener('click', () => {
        const rar = b.dataset.toggleAutosell as Rarity;
        const on = this.store.toggleAutoSellRarity(rar);
        this.audio.playClick();
        this.showToast(
          on
            ? `Auto-venda ATIVADA para drops ${RARITY_META[rar].label}!`
            : `Auto-venda desativada para ${RARITY_META[rar].label}.`
        );
      });
    });

    // Clique nos slots do Paperdoll seleciona o item equipado + filtra a categoria correspondente
    body.querySelectorAll<HTMLButtonElement>('[data-drop-slot]').forEach((b) => {
      b.addEventListener('click', () => {
        const slot = b.dataset.dropSlot as EquipSlot;
        this.buildSlotFilter = slot;
        const eqUidMap: Record<EquipSlot, string | null> = {
          weapon: eq.weaponUid,
          grimoire: eq.grimoireUid,
          helmet: eq.helmetUid,
          armor: eq.armorUid,
          boots: eq.bootsUid,
          ring: eq.ringUid,
          amulet: eq.amuletUid,
          soul: eq.soulUid,
        };
        this.invCategoryFilter = this.slotToInvCat(slot);
        this.selectedItemUid = eqUidMap[slot] ?? null;
        this.audio.playClick();
        this.renderDrawer();
      });
    });

    // Drag & Drop fluido via Pointer Events (funciona em Mouse + Touch + Mobile!) + Clique para inspecionar
    this.bindBagDragAndDrop(body);

    body.querySelector('#btn-b-equip')?.addEventListener('click', () => {
      if (!this.selectedItemUid) return;
      this.equipWithFeedback(this.selectedItemUid);
    });

    body.querySelector('#btn-b-upg')?.addEventListener('click', () => {
      if (!this.selectedItemUid) return;
      const res = this.store.upgradeItem(this.selectedItemUid);
      if (res.ok) {
        this.engine.syncLiveBuild();
        this.audio.playUltimate();
      }
      this.showToast(res.msg);
    });

    body.querySelector('#btn-b-sell')?.addEventListener('click', () => {
      if (!this.selectedItemUid) return;
      const res = this.store.sellItem(this.selectedItemUid);
      if (res.ok) {
        this.selectedItemUid = null;
        this.audio.playClick();
        this.showToast(`Vendido por +${res.gold} Ouro`);
      }
    });

    body.querySelector('#btn-bag-socket-gem')?.addEventListener('click', () => {
      if (!this.selectedGemUid) return;
      const res = this.store.socketGemIntoEquippedWeapon(this.selectedGemUid);
      if (res.ok) {
        this.engine.syncLiveBuild();
        this.audio.playHeal();
      }
      this.showToast(res.msg);
    });

    body.querySelector('#btn-goto-gems')?.addEventListener('click', () => {
      this.buildSubTab = 'gems';
      this.audio.playClick();
      this.renderDrawer();
    });
  }

  private equipWithFeedback(uid: string): void {
    const it = this.store.getItem(uid);
    if (!it) return;
    const ok = this.store.equipItem(uid);
    if (!ok) {
      this.showToast('Item incompatível com sua classe atual!');
      return;
    }
    this.selectedItemUid = uid;
    this.engine.syncLiveBuild();
    this.renderSkillHotbar();
    this.audio.playHeal();
    const syn = this.store.getActiveSynergy();
    this.showToast(
      (it.slot === 'weapon' || it.slot === 'grimoire') && syn
        ? `Sinergia ativa: ${syn.name}!`
        : `${it.name} equipado em ${this.slotLabelPt(it.slot)}!`
    );
  }

  private bindBagDragAndDrop(body: HTMLElement): void {
    const startDrag = (
      cell: HTMLElement,
      ev: PointerEvent,
      payload: { kind: 'item'; uid: string; slot: EquipSlot } | { kind: 'gem'; uid: string }
    ) => {
      if (ev.button !== 0) return;
      const startX = ev.clientX;
      const startY = ev.clientY;
      let dragging = false;
      let ghost: HTMLDivElement | null = null;
      const targetSlot: EquipSlot = payload.kind === 'gem' ? 'weapon' : payload.slot;

      const clearHighlights = () => {
        body.querySelectorAll('.pd-slot').forEach((el) => {
          el.classList.remove('drop-valid', 'drop-hover');
        });
      };

      const onMove = (mEv: PointerEvent) => {
        const dist = Math.hypot(mEv.clientX - startX, mEv.clientY - startY);
        if (!dragging && dist >= 7) {
          dragging = true;
          cell.classList.add('dragging-src');
          body.querySelector(`[data-drop-slot="${targetSlot}"]`)?.classList.add('drop-valid');

          ghost = document.createElement('div');
          ghost.className = 'bag-drag-ghost';
          const img = cell.querySelector('img');
          if (img) {
            ghost.innerHTML = img.outerHTML;
          }
          document.body.appendChild(ghost);
        }

        if (dragging && ghost) {
          ghost.style.left = `${mEv.clientX}px`;
          ghost.style.top = `${mEv.clientY}px`;
          body.querySelectorAll('.pd-slot.drop-hover').forEach((el) => el.classList.remove('drop-hover'));
          const hit = document.elementFromPoint(mEv.clientX, mEv.clientY)?.closest<HTMLElement>('[data-drop-slot]');
          if (hit && hit.dataset.dropSlot === targetSlot) {
            hit.classList.add('drop-hover');
          }
        }
      };

      const finish = (uEv: PointerEvent) => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', finish);
        cell.classList.remove('dragging-src');
        if (ghost) ghost.remove();
        clearHighlights();

        if (!dragging) {
          if (payload.kind === 'item') {
            this.selectedItemUid = payload.uid;
            this.store.markItemSeen(payload.uid);
          } else {
            this.selectedGemUid = payload.uid;
          }
          this.audio.playClick();
          this.renderDrawer();
          return;
        }

        const hit = document.elementFromPoint(uEv.clientX, uEv.clientY)?.closest<HTMLElement>('[data-drop-slot]');
        if (!hit) return;
        const droppedSlot = hit.dataset.dropSlot as EquipSlot;

        if (payload.kind === 'gem') {
          if (droppedSlot === 'weapon') {
            const res = this.store.socketGemIntoEquippedWeapon(payload.uid);
            if (res.ok) {
              this.engine.syncLiveBuild();
              this.audio.playHeal();
            }
            this.showToast(res.msg);
          } else {
            this.showToast('Arraste gemas até o slot ARMA para encaixar!');
          }
        } else {
          if (droppedSlot === payload.slot) {
            this.equipWithFeedback(payload.uid);
          } else {
            this.showToast(`Este item pertence ao slot ${this.slotLabelPt(payload.slot)}!`);
          }
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', finish);
    };

    body.querySelectorAll<HTMLElement>('[data-bag-item]').forEach((cell) => {
      const uid = cell.dataset.bagItem!;
      const slot = cell.dataset.bagSlot as EquipSlot;
      cell.addEventListener('pointerdown', (ev) => startDrag(cell, ev, { kind: 'item', uid, slot }));
      cell.addEventListener('dblclick', () => this.equipWithFeedback(uid));
    });

    body.querySelectorAll<HTMLElement>('[data-bag-gem]').forEach((cell) => {
      const uid = cell.dataset.bagGem!;
      cell.addEventListener('pointerdown', (ev) => startDrag(cell, ev, { kind: 'gem', uid }));
    });
  }

  // --- SUB-ABA 4 DE BUILD: TIERS DE DESBLOQUEIO POR NÍVEL ---

  private renderUnlockTiersDrawer(body: HTMLElement): void {
    const lvl = this.store.data.heroLevel;
    const activeTier = getLootUnlockTier(lvl);
    const nextTier = getNextLootUnlockTier(lvl);
    const rarOrder: Rarity[] = ['comum', 'raro', 'epico', 'lendario', 'mitico'];

    const progressPct = nextTier
      ? Math.min(100, Math.round(((lvl - activeTier.minLevel) / Math.max(1, nextTier.minLevel - activeTier.minLevel)) * 100))
      : 100;

    const cardsHtml = LOOT_UNLOCK_TIERS.map((t) => {
      const isActive = t.id === activeTier.id;
      const isUnlocked = lvl >= t.minLevel;
      const rangeLbl = t.maxLevel ? `Nv. ${t.minLevel}–${t.maxLevel}` : `Nv. ${t.minLevel}+`;
      const statusTxt = isActive ? 'ATIVO AGORA' : isUnlocked ? 'DESBLOQUEADO' : `BLOQUEADO · NV. ${t.minLevel}`;

      const rarChips = rarOrder
        .filter((r) => t.weights[r] > 0)
        .map((r) => {
          const meta = RARITY_META[r];
          return `<span class="tier-rar-chip" style="border-color:${meta.color};color:${meta.color}">${meta.label} ${t.weights[r]}%</span>`;
        })
        .join('');

      const chestNames: Record<ChestCategory, string> = {
        padrao: 'Padrão',
        raro: 'Raro',
        epico: 'Épico',
        lendario: 'Lendário',
      };
      const chestTxt = t.unlockedChests.map((c) => chestNames[c]).join(', ');

      return `
        <div class="df-frame tier-card ${isActive ? 'current' : isUnlocked ? 'done' : 'locked'}" style="border-color:${isActive ? t.color : isUnlocked ? '#6e5c45' : '#332b24'}">
          <div class="tier-card-top">
            <span class="df-serif" style="color:${isUnlocked ? t.color : '#877a6b'};font-size:9.5px;font-weight:700">
              ${isUnlocked ? uiIco('tab_coliseum', 11) : uiIco('lock', 11)} TIER ${t.id} · ${t.title.toUpperCase()} (${rangeLbl})
            </span>
            <span class="tier-status-pill ${isActive ? 'active' : isUnlocked ? 'ok' : 'lock'}">${statusTxt}</span>
          </div>
          <div class="tier-card-desc">${t.summary}</div>
          <div class="tier-rar-row">${rarChips}</div>
          <div class="tier-meta-line">
            <span>Baús: <strong>${chestTxt}</strong></span>
            <span>Gemas até: <strong>T${t.maxGemTier}</strong></span>
          </div>
        </div>
      `;
    }).join('');

    const rebornCnt = this.store.data.rebornCount ?? 0;
    const milestonesHtml = [
      { lvl: SKILL_SLOT_UNLOCK_LEVELS[0], label: 'Skill [1]', ok: this.store.isSkillSlotUnlocked(0) },
      { lvl: SKILL_SLOT_UNLOCK_LEVELS[1], label: 'Skill [2]', ok: this.store.isSkillSlotUnlocked(1) },
      { lvl: SKILL_SLOT_UNLOCK_LEVELS[2], label: 'Skill [3]', ok: this.store.isSkillSlotUnlocked(2) },
      { lvl: MAX_LEVEL_FOR_REBORN, label: 'Reborn', ok: lvl >= MAX_LEVEL_FOR_REBORN || rebornCnt > 0 },
    ]
      .map(
        (m) => `
          <div class="tier-milestone ${m.ok ? 'lit' : ''}">
            <span class="tm-lvl">NV. ${m.lvl}</span>
            <span class="tm-lbl">${m.ok ? '' : uiIco('lock', 9)} ${m.label}</span>
          </div>
        `
      )
      .join('');

    body.innerHTML = `
      ${this.buildSubTabsHtml()}

      <div class="df-frame tier-hero-banner" style="border-color:${activeTier.color}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
          <div>
            <div class="df-serif" style="font-size:10px;color:${activeTier.color};font-weight:700">
              SEU PATAMAR: TIER ${activeTier.id} · ${activeTier.title.toUpperCase()}
            </div>
            <div style="font-size:10px;color:#bfb29e;margin-top:2px">
              ${
                nextTier
                  ? `Nv. ${lvl} · Falta(m) ${nextTier.minLevel - lvl} p/ Tier ${nextTier.id} (${nextTier.title})`
                  : `Tier máximo atingido (Nv. ${lvl})`
              }
            </div>
          </div>
          <button class="df-btn small gold" id="btn-tiers-coliseum">${uiIco('tab_coliseum', 11)} XP COLISEU</button>
        </div>
        <div class="tier-prog-track"><div class="tier-prog-fill" style="width:${progressPct}%;background:${activeTier.color}"></div></div>
      </div>

      <div class="tier-milestones-strip">
        ${milestonesHtml}
      </div>

      <div class="list-stack">
        ${cardsHtml}
      </div>
    `;

    this.bindBuildSubTabs(body);

    body.querySelector('#btn-tiers-coliseum')?.addEventListener('click', () => {
      this.audio.playClick();
      this.toggleDrawer('coliseum');
    });
  }

  private buildItemInspectorHtml(it: OwnedItem): string {
    const rar = RARITY_META[it.rarity];
    const st = getEffectiveItemStats(it);
    const isEq = this.store.isEquipped(it.uid);
    const upgCost = getUpgradeCost(it);
    const sellVal = getSellValue(it);

    const parts: string[] = [];
    if (st.bonusHp) parts.push(`+${st.bonusHp} HP`);
    if (st.bonusShield) parts.push(`+${st.bonusShield} Esc`);
    if (st.damageMult) parts.push(`+${Math.round(st.damageMult * 100)}% Dano`);
    if (st.castSpeedMult) parts.push(`+${Math.round(st.castSpeedMult * 100)}% Cast`);
    if (st.ultChargeMult) parts.push(`+${Math.round(st.ultChargeMult * 100)}% Ult`);
    if (st.lifesteal) parts.push(`+${Math.round(st.lifesteal * 100)}% Dreno`);
    if (st.critChance) parts.push(`+${Math.round(st.critChance * 100)}% Chance Crítica`);
    if (st.extraProjectiles) parts.push(`+${st.extraProjectiles} Proj`);

    const bp = getItemBattlePower(it);
    const curCls = this.store.data.heroClass;
    const curWeapon = this.store.getEquippedWeapon();
    const curOff = this.store.getItem(this.store.data.equipped.grimoireUid);
    const previewSyn =
      it.slot === 'grimoire'
        ? resolveClassSynergy(curCls, curWeapon, it)
        : it.slot === 'weapon'
        ? resolveClassSynergy(curCls, it, curOff)
        : null;

    const synPreviewLine = previewSyn
      ? `<span style="color:${previewSyn.color}"><strong>${previewSyn.name}</strong> · ${previewSyn.subAbilityName}</span><br/>`
      : '';

    const subLine =
      it.slot === 'weapon' && it.element
        ? `${(it.archetype ?? 'arma').toUpperCase()} · Gemas ${it.socketedGemUids.length}/${it.gemSlots}<br/>${synPreviewLine}`
        : it.slot === 'grimoire'
        ? `${synPreviewLine}`
        : it.slot === 'soul'
        ? `<strong style="color:#dfbe82">Alma do Coliseu (D${it.soulTier})</strong><br/>`
        : '';

    const isNewOrEmpty =
      !isEq &&
      (this.store.unseenItemUids.has(it.uid) ||
        (it.slot === 'grimoire' && !this.store.data.equipped.grimoireUid) ||
        (it.slot === 'helmet' && !this.store.data.equipped.helmetUid) ||
        (it.slot === 'armor' && !this.store.data.equipped.armorUid) ||
        (it.slot === 'boots' && !this.store.data.equipped.bootsUid) ||
        (it.slot === 'ring' && !this.store.data.equipped.ringUid) ||
        (it.slot === 'amulet' && !this.store.data.equipped.amuletUid) ||
        (it.slot === 'soul' && !this.store.data.equipped.soulUid));

    const maxForgeCap = getMaxUpgradeForHeroLevel(this.store.data.heroLevel, this.store.data.rebornCount ?? 0);
    const isLevelCapped = it.upgrade < MAX_WEAPON_UPGRADE && it.upgrade >= maxForgeCap;
    const reqForgeLvl = getRequiredHeroLevelForUpgrade(it.upgrade + 1);
    const forgeBtnDisabled = it.upgrade >= MAX_WEAPON_UPGRADE || isLevelCapped || this.store.data.gold < upgCost;
    const forgeBtnLabel =
      it.upgrade >= MAX_WEAPON_UPGRADE
        ? `${uiIco('anvil', 12)} FORJA MÁX (+${MAX_WEAPON_UPGRADE})`
        : isLevelCapped
        ? `${uiIco('lock', 12)} FORJA +${it.upgrade + 1} (NV. ${reqForgeLvl})`
        : `${uiIco('anvil', 12)} FORJAR +${it.upgrade + 1} (${upgCost} ${uiIco('gold', 10)})`;

    return `
      <div class="df-frame inspector" style="border-color:${rar.color}">
        <div class="inspector-top">
          <span class="df-serif" style="color:${rar.color};display:inline-flex;align-items:center;gap:6px">
            ${itemIco(it, 20)} ${it.name} +${it.upgrade}/${MAX_WEAPON_UPGRADE}
          </span>
          <span class="bp-chip">BP +${bp}</span>
        </div>
        <div class="inspector-desc">${subLine}${parts.join(' · ')}${isLevelCapped ? `<br/><span style="color:#e6cf9c">Teto de Forja atual: +${maxForgeCap} (Suba p/ Nv. ${reqForgeLvl} p/ +${it.upgrade + 1})</span>` : ''}</div>
        <div class="inspector-btns">
          ${
            !isEq
              ? `<button class="df-btn small emerald ${isNewOrEmpty ? 'attn-btn' : ''}" id="btn-b-equip">EQUIPAR${isNewOrEmpty ? `<span class="red-dot"></span>` : ''}</button>`
              : `<button class="df-btn small" disabled>EQUIPADO</button>`
          }
          <button class="df-btn small ${isLevelCapped ? '' : 'gold'}" id="btn-b-upg" ${forgeBtnDisabled ? 'disabled' : ''}>
            ${forgeBtnLabel}
          </button>
          ${!isEq && it.slot !== 'soul' ? `<button class="df-btn small crimson" id="btn-b-sell">+${sellVal} ${uiIco('gold', 10)}</button>` : ''}
        </div>
      </div>
    `;
  }

  // --- GAVETA 3: GEMAS + FUSÃO (3 -> PRÓXIMO TIER) + MINA ---

  private renderGemsDrawer(body: HTMLElement): void {
    const weapon = this.store.getEquippedWeapon();
    const rar = RARITY_META[weapon.rarity];
    const fusibles = this.store.getFusibleGemGroups();
    const badges = this.store.getBadgeState();

    const socketsHtml: string[] = [];
    for (let i = 0; i < weapon.gemSlots; i++) {
      const gUid = weapon.socketedGemUids[i];
      const gem = gUid ? this.store.getGem(gUid) : null;
      if (gem) {
        const gm = GEM_CATALOG[gem.kind];
        socketsHtml.push(`
          <button class="df-frame gem-socket" style="border-color:${gm.color}" data-unsocket="${i}">
            <div>${gemIco(gem.kind, gem.tier, 22)}</div>
            <div style="color:${gm.color}">${gm.name} T${gem.tier}</div>
            <div style="font-size:10px;color:#bdb2a2">${formatGemBonus(gem)}</div>
          </button>
        `);
      } else {
        socketsHtml.push(`
          <div class="df-frame gem-socket" style="opacity:0.85">
            ${badges.gemsEmptySocketWithFreeGem ? `<span class="red-dot"></span>` : ''}
            <div>${uiIco('socket_empty', 20)}</div>
            <div style="color:#bdb2a2">Slot ${i + 1} (Vazio)</div>
          </div>
        `);
      }
    }

    const fusionHtml =
      fusibles.length > 0
        ? `
          <div class="df-frame row-card" style="border-color:#dfbe82">
            <div class="row-left">
              ${uiIco('fuse', 24)}
              <div>
                <div class="row-title">Fusão de Gemas Disponível!</div>
                <div class="row-sub">Combine 3 gemas iguais para evoluir o Tier</div>
              </div>
            </div>
            <button class="df-btn small gold attn-btn" data-fuse-kind="${fusibles[0].kind}" data-fuse-tier="${fusibles[0].tier}">
              <span class="red-dot"></span>
              3x ${gemIco(fusibles[0].kind, fusibles[0].tier, 13)} &gt; T${fusibles[0].tier + 1}
            </button>
          </div>
        `
        : '';

    const gemsGridHtml = this.store.data.gems
      .map((g) => {
        const gm = GEM_CATALOG[g.kind];
        const host = this.store.isGemSocketedAnywhere(g.uid);
        const isNew = this.store.unseenGemUids.has(g.uid);
        const canSocketFree = !host && badges.gemsEmptySocketWithFreeGem;
        return `
          <button class="df-frame item-card" style="border-color:${gm.color}" data-socket-gem="${g.uid}">
            ${isNew ? `<span class="new-pill">NOVO</span>` : canSocketFree ? `<span class="red-dot"></span>` : ''}
            ${host ? `<span class="eq-tag">${host.uid === weapon.uid ? 'ARMA' : 'OUTRA'}</span>` : ''}
            <div class="item-ico">${gemIco(g.kind, g.tier, 22)}</div>
            <div class="item-info">
              <div class="item-name" style="color:${gm.color}">${gm.name} ${GEM_TIER_NAMES[g.tier]}</div>
              <div class="item-sub">${formatGemBonus(g)}</div>
            </div>
          </button>
        `;
      })
      .join('');

    body.innerHTML = `
      ${this.buildSubTabsHtml()}
      <div class="drawer-hint">Toque na gema para encaixar ou no slot para remover.</div>

      <div class="df-frame row-card">
        <div class="row-left">
          ${uiIco('pickaxe', 24)}
          <div>
            <div class="row-title">Mina Cristalina (20s)</div>
            <div class="row-sub">Farme Geodos para Fragmentos e Gemas</div>
          </div>
        </div>
        <button class="df-btn small royal" id="btn-start-mine" ${this.engine.mode === 'gem_mine' ? 'disabled' : ''}>
          ${this.engine.mode === 'gem_mine' ? 'ATIVO' : 'ENTRAR'}
        </button>
      </div>

      <div class="df-frame row-card">
        <div class="row-left">
          ${uiIco('shard', 24)}
          <div>
            <div class="row-title">Lapidar Gema</div>
            <div class="row-sub">Fragmentos: ${this.store.data.gemDust} · 3 iguais fundem p/ T2/T3</div>
          </div>
        </div>
        <button class="df-btn small gold ${badges.gemsCanCraft ? 'attn-btn' : ''}" id="btn-craft-gem" ${this.store.data.gemDust < GEM_CRAFT_COST ? 'disabled' : ''}>
          ${badges.gemsCanCraft ? `<span class="red-dot"></span>` : ''}
          ${uiIco('shard', 12)} ${GEM_CRAFT_COST}
        </button>
      </div>

      ${fusionHtml}

      <div style="font-size:11px;color:${rar.color};display:flex;align-items:center;gap:5px">
        ${itemIco(weapon, 16)} Slots em ${weapon.name} (${weapon.socketedGemUids.length}/${weapon.gemSlots})
      </div>
      <div class="gem-sockets-row">${socketsHtml.join('')}</div>
      <div class="df-rule"></div>
      <div class="card-grid-2">${gemsGridHtml || '<div class="row-sub">Nenhuma gema ainda.</div>'}</div>
    `;

    this.bindBuildSubTabs(body);
    this.store.unseenGemUids.clear();

    body.querySelector('#btn-start-mine')?.addEventListener('click', () => {
      this.audio.playUltimate();
      this.engine.startGemMine();
      this.toggleDrawer(null);
      this.syncTopHud();
    });

    body.querySelector('#btn-craft-gem')?.addEventListener('click', () => {
      const res = this.store.craftGem();
      this.audio.playHeal();
      this.showToast(res.msg);
    });

    body.querySelectorAll<HTMLButtonElement>('[data-fuse-kind]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = this.store.fuseGems(
          b.dataset.fuseKind as GemKind,
          Number(b.dataset.fuseTier) as 1 | 2
        );
        if (res.ok) {
          this.engine.syncLiveBuild();
          this.audio.playUltimate();
        }
        this.showToast(res.msg);
      });
    });

    body.querySelectorAll<HTMLButtonElement>('[data-unsocket]').forEach((b) => {
      b.addEventListener('click', () => {
        this.store.unsocketGemFromEquippedWeapon(Number(b.dataset.unsocket));
        this.engine.syncLiveBuild();
        this.audio.playClick();
      });
    });

    body.querySelectorAll<HTMLButtonElement>('[data-socket-gem]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = this.store.socketGemIntoEquippedWeapon(b.dataset.socketGem!);
        if (res.ok) {
          this.engine.syncLiveBuild();
          this.audio.playHeal();
        }
        this.showToast(res.msg);
      });
    });
  }

  // --- GAVETA 4: ÁRVORES POR SKILL ATIVA + TALENTOS GERAIS ---

  private renderSkillsDrawer(body: HTMLElement): void {
    const sp = this.store.data.skillPoints;
    const specFree = this.store.getUnspentActiveSkillSpecCount();
    const modeSwitchHtml = `
      <div class="skills-mode-switch">
        <button class="df-btn small ${this.skillsViewMode === 'per_skill' ? 'gold' : ''}" data-skills-mode="per_skill">
          ${specFree > 0 ? `<span class="red-dot"></span>` : ''}
          ${uiIco('sp', 11)} ÁRVORE POR SKILL [1·2·3]
        </button>
        <button class="df-btn small ${this.skillsViewMode === 'general' ? 'gold' : ''}" data-skills-mode="general">
          ${sp > 0 ? `<span class="red-dot"></span>` : ''}
          ${uiIco('tab_skills', 11)} TALENTOS GERAIS
        </button>
      </div>
    `;

    if (this.skillsViewMode === 'per_skill') {
      this.renderPerSkillTreeView(body, modeSwitchHtml);
      return;
    }

    const gold = this.store.data.gold;
    const selected = getSkillNode(this.selectedSkillId);
    const selLvl = this.store.data.skills[selected.id] ?? 0;
    const selUnlocked = this.store.isSkillUnlocked(selected.id);
    const selMaxed = selLvl >= selected.maxLevel;
    const selCost = getSkillCost(selected, selLvl);
    const useFreeSp = sp > 0 && selected.id !== 'multishot' && !selMaxed && selUnlocked;
    const canBuy = selUnlocked && !selMaxed && (useFreeSp || gold >= selCost);

    const renderTalentButton = (id: SkillId, showLabel = true) => {
      const n = getSkillNode(id);
      const lvl = this.store.data.skills[id] ?? 0;
      const unlocked = this.store.isSkillUnlocked(id);
      const isSel = id === selected.id;
      const canPointUp = unlocked && lvl < n.maxLevel && sp > 0 && id !== 'multishot';
      const stateCls = !unlocked ? 'locked' : lvl > 0 ? 'invested' : 'avail';
      return `
        <div style="display:flex;flex-direction:column;align-items:center">
          <button class="talent-node ${stateCls} ${isSel ? 'selected' : ''}" data-pick-skill="${id}" title="${n.name}">
            ${canPointUp ? `<span class="red-dot"></span>` : ''}
            ${talentIco(id, 34)}
            <span class="talent-rank-badge">${lvl}/${n.maxLevel}</span>
          </button>
          ${showLabel ? `<span class="talent-node-lbl">${n.shortName}</span>` : ''}
        </div>
      `;
    };

    const branches: {
      key: 'destruction' | 'arcane' | 'bastion';
      title: string;
      colCls: string;
      nodes: [SkillId, SkillId, SkillId, SkillId];
    }[] = [
      { key: 'destruction', title: 'Fúria', colCls: 'col-destruction', nodes: ['power', 'weapon_reach', 'crit_mastery', 'multishot'] },
      { key: 'arcane', title: 'Arcano', colCls: 'col-arcane', nodes: ['attack_speed', 'cdr_mastery', 'skill_power', 'arcane_surge'] },
      { key: 'bastion', title: 'Bastião', colCls: 'col-bastion', nodes: ['vitality', 'parry_guard', 'gold_harvest', 'chest_hunter'] },
    ];

    const columnsHtml = branches
      .map((b) => {
        const spent = this.store.getBranchPointsSpent(b.key);
        const a1 = this.store.isSkillUnlocked(b.nodes[1]);
        const a2 = this.store.isSkillUnlocked(b.nodes[2]);
        const a3 = this.store.isSkillUnlocked(b.nodes[3]);
        return `
          <div class="talent-col ${b.colCls}">
            <div class="talent-col-head">
              <div>
                <div class="talent-col-title">${b.title}</div>
                <div class="talent-col-pts">${spent} pts</div>
              </div>
              <button class="talent-reset-btn" data-reset-branch="${b.key}" ${spent === 0 ? 'disabled' : ''}>Reset</button>
            </div>
            <div class="talent-col-body compact-4">
              ${renderTalentButton(b.nodes[0])}
              <div class="talent-arrow ${a1 ? 'lit' : ''}"></div>
              ${renderTalentButton(b.nodes[1])}
              <div class="talent-arrow ${a2 ? 'lit' : ''}"></div>
              ${renderTalentButton(b.nodes[2])}
              <div class="talent-arrow ${a3 ? 'lit' : ''}"></div>
              ${renderTalentButton(b.nodes[3])}
            </div>
          </div>
        `;
      })
      .join('');

    const reqText =
      !selUnlocked && selected.requires
        ? `<span style="color:#d94646">Bloqueado — Requer ${getSkillNode(selected.requires.id).shortName} Nv.${selected.requires.minLevel}</span>`
        : selected.descPerLevel;

    const cdrPct = Math.round((this.store.data.skills.cdr_mastery ?? 0) * 6);
    const reachPct = Math.round((this.store.data.skills.weapon_reach ?? 0) * 5);

    body.innerHTML = `
      ${this.buildSubTabsHtml()}
      ${modeSwitchHtml}
      <div class="df-frame talent-apex-bar">
        <div class="talent-apex-left">
          ${renderTalentButton('root_awaken', false)}
          <div>
            <div class="df-serif" style="font-size:9px;color:#f0cf85;font-weight:700">Despertar Rúnico (Raiz)</div>
            <div style="font-size:10px;color:#bdb2a2">CDR: -${cdrPct}% · Alcance: +${reachPct}% · Ouro/Baús no Bastião</div>
          </div>
        </div>
        <div style="text-align:right">
          <div style="font-size:11px;color:#72db8e;display:inline-flex;align-items:center;gap:3px">
            ${uiIco('sp', 12)} <strong>${sp} pts</strong>
          </div>
          <div style="font-size:10px;color:#bdb2a2">via Coliseu</div>
        </div>
      </div>

      <div class="talent-columns-3">
        ${columnsHtml}
      </div>

      <div class="df-frame inspector" style="border-color:${selected.color}">
        <div class="inspector-top">
          <span class="df-serif" style="color:${selected.color};display:inline-flex;align-items:center;gap:6px">
            ${talentIco(selected.id, 20)} ${selected.name}
          </span>
          <span style="color:#e8cfa0">Nv. ${selLvl} / ${selected.maxLevel}</span>
        </div>
        <div class="inspector-desc">${reqText}</div>
        <button class="df-btn ${useFreeSp ? 'emerald attn-btn' : 'gold'}" id="btn-upgrade-skill" ${!canBuy ? 'disabled' : ''}>
          ${useFreeSp ? `<span class="red-dot"></span>` : ''}
          ${
            selMaxed
              ? 'DOMÍNIO MÁXIMO'
              : !selUnlocked
              ? `${uiIco('lock', 12)} BLOQUEADO`
              : useFreeSp
              ? `${uiIco('sp', 12)} EVOLUIR COM PONTO (+1)`
              : `EVOLUIR (${selCost} ${uiIco('gold', 11)})`
          }
        </button>
      </div>
    `;

    this.bindBuildSubTabs(body);
    this.bindSkillsModeSwitch(body);

    body.querySelectorAll<HTMLButtonElement>('[data-pick-skill]').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedSkillId = b.dataset.pickSkill as SkillId;
        this.audio.playClick();
        this.renderDrawer();
      });
    });

    body.querySelectorAll<HTMLButtonElement>('[data-reset-branch]').forEach((b) => {
      b.addEventListener('click', () => {
        const br = b.dataset.resetBranch as 'destruction' | 'arcane' | 'bastion';
        const res = this.store.resetSkillBranch(br);
        if (res.ok) {
          this.engine.syncLiveBuild();
          this.audio.playClick();
        }
        this.showToast(res.msg);
      });
    });

    body.querySelector('#btn-upgrade-skill')?.addEventListener('click', () => {
      const res = this.store.upgradeSkill(this.selectedSkillId);
      if (res.ok) {
        this.engine.syncLiveBuild();
        this.audio.playHeal();
      }
      this.showToast(res.msg);
    });
  }

  private bindSkillsModeSwitch(body: HTMLElement): void {
    body.querySelectorAll<HTMLButtonElement>('[data-skills-mode]').forEach((b) => {
      b.addEventListener('click', () => {
        this.skillsViewMode = b.dataset.skillsMode as 'per_skill' | 'general';
        this.audio.playClick();
        this.renderDrawer();
      });
    });
  }

  private renderPerSkillTreeView(body: HTMLElement, modeSwitchHtml: string): void {
    const skills = this.engine.getActiveSkills();
    const budget = this.store.getSkillUpgradeBudget();
    const slotIdx = Math.min(skills.length - 1, this.selectedActiveSkillSlot) as 0 | 1 | 2;
    const activeSk = skills[slotIdx];
    const alloc = this.store.getSkillUpgradeAlloc(activeSk.id);
    const spent = getSkillPointsSpent(alloc);
    const remaining = Math.max(0, budget - spent);
    const mod = computeSkillModifiers(alloc);

    const selNode = getSkillUpgradeNode(this.selectedSkillUpgradeNode);
    const selRank = alloc[selNode.id] ?? 0;
    const selUnlocked = isSkillUpgradeNodeUnlocked(selNode.id, alloc);
    const selMaxed = selRank >= selNode.maxRank;
    const canUpgrade = selUnlocked && !selMaxed && remaining > 0;

    const slotUnlocked = this.store.isSkillSlotUnlocked(slotIdx);
    const activeReqLvl = activeSk.unlockLevel ?? SKILL_SLOT_UNLOCK_LEVELS[slotIdx];

    const slotsHtml = skills
      .map((sk, idx) => {
        const unlocked = this.store.isSkillSlotUnlocked(idx as 0 | 1 | 2);
        const reqLvl = sk.unlockLevel ?? SKILL_SLOT_UNLOCK_LEVELS[idx];
        const skSpent = getSkillPointsSpent(this.store.getSkillUpgradeAlloc(sk.id));
        const hasFree = unlocked && skSpent < budget;
        const isSel = idx === slotIdx;
        return `
          <button class="df-frame skill-spec-slot ${isSel ? 'selected' : ''} ${!unlocked ? 'locked-slot' : ''}" data-pick-active-slot="${idx}">
            ${hasFree ? `<span class="red-dot"></span>` : ''}
            <span class="skill-spec-key">${idx + 1}</span>
            <div class="skill-spec-ico">${activeSkillIco(sk.id, 24)}</div>
            <div class="skill-spec-name">${unlocked ? sk.shortName : `NV. ${reqLvl}`}</div>
            <div class="skill-spec-meta">
              ${
                unlocked
                  ? `<span style="color:#b8aa95">${sk.cooldown.toFixed(1)}s</span>
                     <span class="skill-spec-pts ${hasFree ? 'free' : ''}">${skSpent}/${budget}</span>`
                  : `<span style="color:#d9796c;display:inline-flex;align-items:center;gap:2px">${uiIco('lock', 9)} Bloq.</span>`
              }
            </div>
          </button>
        `;
      })
      .join('');

    const renderSpecNode = (nodeId: SkillUpgradeNodeId) => {
      const def = getSkillUpgradeNode(nodeId);
      const rank = alloc[nodeId] ?? 0;
      const unlocked = isSkillUpgradeNodeUnlocked(nodeId, alloc);
      const isSel = nodeId === selNode.id;
      const canPointUp = unlocked && rank < def.maxRank && remaining > 0;
      const stateCls = !unlocked ? 'locked' : rank > 0 ? 'invested' : 'avail';
      return `
        <div class="skill-spec-node-wrap">
          <button
            class="talent-node skill-spec-node ${stateCls} ${isSel ? 'selected' : ''}"
            style="--spec-col:${def.color}"
            data-pick-spec-node="${nodeId}"
            title="${def.name}"
          >
            ${canPointUp ? `<span class="red-dot"></span>` : ''}
            ${talentIco(def.iconKey, 30)}
            <span class="talent-rank-badge">${rank}/${def.maxRank}</span>
          </button>
          <span class="talent-node-lbl">${def.shortName}</span>
        </div>
      `;
    };

    const leftUnlocked1 = isSkillUpgradeNodeUnlocked('rapid_cast', alloc);
    const leftUnlocked2 = isSkillUpgradeNodeUnlocked('multicast', alloc);
    const leftUnlocked3 = isSkillUpgradeNodeUnlocked('double_cast', alloc);
    const rightUnlocked1 = isSkillUpgradeNodeUnlocked('colossal', alloc);
    const rightUnlocked2 = isSkillUpgradeNodeUnlocked('ricochet', alloc);
    const rightUnlocked3 = isSkillUpgradeNodeUnlocked('overcharge', alloc);

    const cdDeltaColor = mod.cooldownMult < 0.99 ? '#7cf0a8' : mod.cooldownMult > 1.01 ? '#f2a866' : '#e6d6b8';
    const powerPct = Math.round(mod.powerMult * 100);
    const sizePct = Math.round(mod.sizeMult * 100);

    const reqOrDesc =
      !selUnlocked && selNode.requires
        ? `<span style="color:#df5757">Bloqueado — Requer ${getSkillUpgradeNode(selNode.requires.id).shortName} Nv.${selNode.requires.minRank}</span>`
        : selNode.descForKind(activeSk.kind);

    body.innerHTML = `
      ${this.buildSubTabsHtml()}
      ${modeSwitchHtml}

      <div class="skill-spec-slots">${slotsHtml}</div>

      ${
        !slotUnlocked
          ? `
            <div class="df-frame skill-locked-panel">
              <div style="display:flex;align-items:center;gap:8px">
                ${uiIco('lock', 22)}
                <div>
                  <div class="df-serif" style="font-size:11px;color:#ffe07d;font-weight:700">[${slotIdx + 1}] ${activeSk.name} — BLOQUEADA</div>
                  <div style="font-size:10.5px;color:#cfc6b8;margin-top:2px">
                    Desbloqueia no <strong style="color:#ffe07d">Nível ${activeReqLvl}</strong> (atual: Nv. ${this.store.data.heroLevel}).
                  </div>
                </div>
              </div>
              <div style="font-size:10px;color:#bdb2a2;line-height:1.4">
                <strong>Prévia:</strong> ${activeSk.description} (CD base ${activeSk.cooldown.toFixed(1)}s)
              </div>
              <button class="df-btn small gold" id="btn-locked-skill-coliseum">${uiIco('tab_coliseum', 12)} GANHAR XP NO COLISEU</button>
            </div>
          `
          : `
      <div class="df-frame skill-spec-header">
        <div class="skill-spec-head-top">
          <div style="display:flex;align-items:center;gap:7px">
            ${activeSkillIco(activeSk.id, 24)}
            <div>
              <div class="df-serif" style="font-size:10px;color:#f4dfb0;font-weight:700">[${slotIdx + 1}] ${activeSk.name}</div>
              <div style="font-size:10px;color:#bdb2a2">${activeSk.description}</div>
            </div>
          </div>
          <button class="talent-reset-btn" id="btn-reset-active-skill" ${spent === 0 ? 'disabled' : ''}>Reset</button>
        </div>

        <div class="skill-spec-chips">
          <span class="spec-chip" style="color:${cdDeltaColor}">CD ${activeSk.cooldown.toFixed(1)}s</span>
          <span class="spec-chip">Poder ${powerPct}%</span>
          <span class="spec-chip ${mod.sizeMult > 1 ? 'lit-fire' : ''}">Área ${sizePct}%</span>
          <span class="spec-chip ${mod.extraCount > 0 ? 'lit-gold' : ''}">Extra +${mod.extraCount}</span>
          <span class="spec-chip ${mod.extraBounces > 0 ? 'lit-ice' : ''}">Ricoc. +${mod.extraBounces}</span>
          ${mod.hasEchoCast ? `<span class="spec-chip lit-emerald">Eco 2x</span>` : ''}
          ${mod.hasOvercharge ? `<span class="spec-chip lit-void">Sobrecarga</span>` : ''}
        </div>
      </div>

      <div class="df-frame skill-spec-tree-board">
        <div class="skill-spec-tree-meta">
          <span>Pontos nesta Skill: <strong style="color:${remaining > 0 ? '#7cf0a8' : '#dfbe82'}">${spent}/${budget}</strong></span>
          <span style="color:#8f8474">Teto sobe a cada 2 Níveis (máx. 8)</span>
        </div>

        <div class="skill-spec-root-row">
          ${renderSpecNode('focus')}
        </div>

        <div class="skill-spec-fork">
          <div class="fork-arm left ${leftUnlocked1 ? 'lit' : ''}"></div>
          <div class="fork-arm right ${rightUnlocked1 ? 'lit' : ''}"></div>
        </div>

        <div class="skill-spec-branches">
          <div class="skill-spec-branch branch-tempo">
            <div class="skill-spec-branch-title">CADÊNCIA & MÚLTIPLOS</div>
            ${renderSpecNode('rapid_cast')}
            <div class="talent-arrow ${leftUnlocked2 ? 'lit' : ''}"></div>
            ${renderSpecNode('multicast')}
            <div class="talent-arrow ${leftUnlocked3 ? 'lit' : ''}"></div>
            ${renderSpecNode('double_cast')}
          </div>

          <div class="skill-spec-branch branch-impact">
            <div class="skill-spec-branch-title">COLOSSAL & IMPACTO</div>
            ${renderSpecNode('colossal')}
            <div class="talent-arrow ${rightUnlocked2 ? 'lit' : ''}"></div>
            ${renderSpecNode('ricochet')}
            <div class="talent-arrow ${rightUnlocked3 ? 'lit' : ''}"></div>
            ${renderSpecNode('overcharge')}
          </div>
        </div>
      </div>

      <div class="df-frame inspector" style="border-color:${selNode.color}">
        <div class="inspector-top">
          <span class="df-serif" style="color:${selNode.color};display:inline-flex;align-items:center;gap:6px">
            ${talentIco(selNode.iconKey, 18)} ${selNode.name}
          </span>
          <span style="color:#e8cfa0">Nv. ${selRank} / ${selNode.maxRank}</span>
        </div>
        <div class="inspector-desc">${reqOrDesc}</div>
        ${
          selNode.tradeoffText
            ? `<div class="skill-spec-tradeoff">${selNode.tradeoffText}</div>`
            : ''
        }
        <button class="df-btn ${canUpgrade ? 'emerald attn-btn' : 'gold'}" id="btn-upgrade-active-spec" ${!canUpgrade ? 'disabled' : ''}>
          ${canUpgrade ? `<span class="red-dot"></span>` : ''}
          ${
            selMaxed
              ? 'ESPECIALIZAÇÃO MÁXIMA'
              : !selUnlocked
              ? `${uiIco('lock', 12)} BLOQUEADO`
              : remaining <= 0
              ? `LIMITE DA SKILL (${budget}/${budget}) · SUBA DE NÍVEL`
              : `${uiIco('sp', 12)} EVOLUIR ${selNode.shortName.toUpperCase()} (${remaining} LIVRE${remaining > 1 ? 'S' : ''})`
          }
        </button>
      </div>
      `
      }
    `;

    this.bindBuildSubTabs(body);
    this.bindSkillsModeSwitch(body);

    body.querySelector('#btn-locked-skill-coliseum')?.addEventListener('click', () => {
      this.audio.playClick();
      this.toggleDrawer('coliseum');
    });

    body.querySelectorAll<HTMLButtonElement>('[data-pick-active-slot]').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedActiveSkillSlot = Number(b.dataset.pickActiveSlot) as 0 | 1 | 2;
        this.audio.playClick();
        this.renderDrawer();
      });
    });

    body.querySelectorAll<HTMLButtonElement>('[data-pick-spec-node]').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedSkillUpgradeNode = b.dataset.pickSpecNode as SkillUpgradeNodeId;
        this.audio.playClick();
        this.renderDrawer();
      });
    });

    body.querySelector('#btn-reset-active-skill')?.addEventListener('click', () => {
      const res = this.store.resetActiveSkillTree(activeSk.id);
      if (res.ok) {
        this.engine.syncLiveBuild();
        this.renderSkillHotbar();
        this.audio.playClick();
      }
      this.showToast(res.msg);
    });

    body.querySelector('#btn-upgrade-active-spec')?.addEventListener('click', () => {
      const res = this.store.upgradeActiveSkillNode(activeSk.id, this.selectedSkillUpgradeNode);
      if (res.ok) {
        this.engine.syncLiveBuild();
        this.renderSkillHotbar();
        this.audio.playHeal();
      }
      this.showToast(res.msg);
    });
  }

  // --- GAVETA 3: MAPA INTERATIVO DAS MASMORRAS PVE (6 BIOMAS + MINA CRISTALINA) ---

  private renderMapDrawer(body: HTMLElement): void {
    const activeMap = this.store.getActiveMap();
    const selMap = getDungeonMap(this.selectedMapId);
    const unlocked = this.store.isMapUnlocked(selMap.id);
    const isCurrent = activeMap.id === selMap.id && this.engine.mode === 'farm';
    const d = this.store.data;

    const pathsSvg = DUNGEON_MAPS.slice(0, -1)
      .map((m, idx) => {
        const next = DUNGEON_MAPS[idx + 1];
        const lit = this.store.isMapUnlocked(next.id);
        return `<line x1="${m.mapX}%" y1="${m.mapY}%" x2="${next.mapX}%" y2="${next.mapY}%" stroke="${lit ? '#c9a66b' : '#423830'}" stroke-width="${lit ? 2.2 : 1.5}" stroke-dasharray="${lit ? '0' : '4 4'}" />`;
      })
      .join('');

    const nodesHtml = DUNGEON_MAPS.map((m) => {
      const ok = this.store.isMapUnlocked(m.id);
      const isCur = activeMap.id === m.id && this.engine.mode === 'farm';
      const isSel = selMap.id === m.id;
      return `
        <button
          class="map-node ${ok ? 'unlocked' : 'locked'} ${isCur ? 'active-here' : ''} ${isSel ? 'selected' : ''}"
          style="left:${m.mapX}%;top:${m.mapY}%;--node-col:${m.theme.accentHex}"
          data-pick-map="${m.id}"
          title="${m.name}"
        >
          <span class="map-node-orb">${ok ? elemIco(m.dominantElement, 16) : uiIco('lock', 14)}</span>
          <span class="map-node-lbl">${m.shortName}</span>
          <span class="map-node-flr">A${m.unlockFloor}+</span>
        </button>
      `;
    }).join('');

    const mobTags = selMap.mobPool
      .map((k) => `<span class="map-mob-chip">${k.toUpperCase()}</span>`)
      .join('');

    body.innerHTML = `
      <div class="df-frame map-board">
        <svg class="map-paths-svg" viewBox="0 0 100 100" preserveAspectRatio="none">${pathsSvg}</svg>
        ${nodesHtml}
        <button class="map-mine-pill" id="btn-map-mine" title="Entrar na Mina Cristalina (20s)">
          ${uiIco('pickaxe', 13)} MINA DE GEMAS
        </button>
      </div>

      <div class="df-frame inspector" style="border-color:${selMap.theme.accentHex}">
        <div class="inspector-top">
          <span class="df-serif" style="color:${selMap.theme.accentHex};display:inline-flex;align-items:center;gap:5px">
            ${elemIco(selMap.dominantElement, 16)} ${selMap.name}
          </span>
          <span class="bp-chip" style="border-color:${selMap.theme.accentHex};color:${selMap.theme.accentHex}">
            ${unlocked ? selMap.bonusLabel : `BLOQ. A${selMap.unlockFloor}`}
          </span>
        </div>
        <div class="inspector-desc">
          ${selMap.subtitle}<br/>
          <strong style="color:#dfbe82">Chefe:</strong> ${selMap.bossName} (${selMap.bossRace}) · <strong>Andar Atual:</strong> ${d.floor} (Máx ${d.maxFloor})
        </div>
        <div class="map-mob-row">${mobTags}</div>
        <div class="inspector-btns" style="margin-top:4px">
          <button class="df-btn small" id="btn-map-floor-prev" ${d.floor <= 1 ? 'disabled' : ''}>- ANDAR</button>
          <button class="df-btn small" id="btn-map-floor-next" ${d.floor >= d.maxFloor ? 'disabled' : ''}>+ ANDAR</button>
          <button class="df-btn small ${isCurrent ? '' : unlocked ? 'gold' : ''}" id="btn-map-travel" ${!unlocked || isCurrent ? 'disabled' : ''}>
            ${isCurrent ? 'VOCÊ ESTÁ AQUI' : unlocked ? `${uiIco('tab_map', 12)} VIAJAR` : `${uiIco('lock', 11)} ANDAR ${selMap.unlockFloor}`}
          </button>
        </div>
      </div>
    `;

    body.querySelectorAll<HTMLButtonElement>('[data-pick-map]').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedMapId = b.dataset.pickMap as DungeonMapId;
        this.audio.playClick();
        this.renderDrawer();
      });
    });

    body.querySelector('#btn-map-travel')?.addEventListener('click', () => {
      const res = this.store.setActiveMap(selMap.id);
      if (res.ok) {
        this.engine.travelToActiveMap();
        this.audio.playUltimate();
        this.toggleDrawer(null);
      }
      this.showToast(res.msg);
    });

    body.querySelector('#btn-map-floor-prev')?.addEventListener('click', () => {
      this.store.setFloor(this.store.data.floor - 1);
      this.engine.startInfiniteFarm();
      this.audio.playClick();
    });

    body.querySelector('#btn-map-floor-next')?.addEventListener('click', () => {
      this.store.setFloor(this.store.data.floor + 1);
      this.engine.startInfiniteFarm();
      this.audio.playClick();
    });

    body.querySelector('#btn-map-mine')?.addEventListener('click', () => {
      this.audio.playUltimate();
      this.engine.startGemMine();
      this.toggleDrawer(null);
      this.syncTopHud();
    });
  }

  // --- GAVETA 5: LOJA DE ARMAS & BAÚS ---

  private renderShopDrawer(body: HTMLElement): void {
    const gold = this.store.data.gold;
    const lvl = this.store.data.heroLevel;
    const curTier = getLootUnlockTier(lvl);

    const chestsHtml = CHEST_CATALOG.map((c) => {
      const unlocked = isChestUnlockedForLevel(c.id, lvl);
      const canBuy = unlocked && gold >= c.cost;
      return `
        <div class="df-frame row-card ${unlocked ? '' : 'locked-row'}" style="border-color:${unlocked ? c.color : '#3c342b'}">
          <div class="row-left">
            ${chestIco(c.id, 28)}
            <div>
              <div class="row-title" style="color:${unlocked ? c.color : '#8a7e70'}">${c.name}</div>
              <div class="row-sub">${c.oddsText}</div>
            </div>
          </div>
          <button class="df-btn small ${unlocked ? 'gold' : ''} ${canBuy ? 'attn-btn' : ''}" data-open-chest="${c.id}" data-cost="${c.cost}" ${!canBuy ? 'disabled' : ''}>
            ${canBuy ? `<span class="red-dot"></span>` : ''}
            ${unlocked ? `${uiIco('gold', 11)} ${c.cost}` : `${uiIco('lock', 11)} NV.${c.minHeroLevel}`}
          </button>
        </div>
      `;
    }).join('');

    const offersHtml = this.store.data.shopOffers
      .map((off) => {
        const tpl = getTemplate(off.templateId);
        const rar = RARITY_META[off.rarity];
        const el = tpl.element ? getElement(tpl.element) : null;
        return `
          <div class="df-frame row-card" style="border-color:${rar.color}">
            <div class="row-left">
              ${itemIco({ templateId: tpl.id, slot: tpl.slot, element: tpl.element, archetype: tpl.archetype, offhandKind: tpl.offhandKind }, 26)}
              <div>
                <div class="row-title" style="color:${rar.color}">${tpl.name}</div>
                <div class="row-sub">${rar.label}${el ? ` · ${el.name}` : ''} · ${this.slotLabelPt(tpl.slot)}</div>
              </div>
            </div>
            <button class="df-btn small royal" data-buy-offer="${off.id}" ${off.purchased || gold < off.price ? 'disabled' : ''}>
              ${off.purchased ? 'PAGO' : `${uiIco('gold', 11)} ${off.price}`}
            </button>
          </div>
        `;
      })
      .join('');

    body.innerHTML = `
      <div class="subtabs">
        <button class="df-btn small ${this.shopSubTab === 'chests' ? 'gold' : ''}" id="tab-chests">${chestIco('lendario', 14)} BAÚS</button>
        <button class="df-btn small ${this.shopSubTab === 'weapons' ? 'gold' : ''}" id="tab-weapons">${uiIco('tab_build', 14)} MERCADOR</button>
      </div>
      <div class="df-frame row-card" style="border-color:${curTier.color};padding:5px 8px;margin-bottom:6px">
        <div style="font-size:10px;color:#cfc2ad">
          Patamar <strong style="color:${curTier.color}">Tier ${curTier.id} (${curTier.title})</strong> · Nv.${lvl}
        </div>
        <button class="df-btn small" id="btn-shop-tiers">VER TIERS</button>
      </div>
      ${
        this.shopSubTab === 'chests'
          ? `<div class="list-stack">${chestsHtml}</div>`
          : `
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span style="font-size:11px;color:#bdb2a2">Estoque do Mercador (Tier ${curTier.id})</span>
              <button class="df-btn small" id="btn-refresh-shop" ${gold < 45 ? 'disabled' : ''}>Reabastecer (45 ${uiIco('gold', 10)})</button>
            </div>
            <div class="list-stack">${offersHtml}</div>
          `
      }
    `;

    body.querySelector('#btn-shop-tiers')?.addEventListener('click', () => {
      this.buildSubTab = 'tiers';
      this.audio.playClick();
      this.toggleDrawer('build');
    });

    body.querySelector('#tab-chests')?.addEventListener('click', () => {
      this.shopSubTab = 'chests';
      this.audio.playClick();
      this.renderDrawer();
    });
    body.querySelector('#tab-weapons')?.addEventListener('click', () => {
      this.shopSubTab = 'weapons';
      this.audio.playClick();
      this.renderDrawer();
    });

    body.querySelectorAll<HTMLButtonElement>('[data-open-chest]').forEach((b) => {
      b.addEventListener('click', () => {
        const cat = b.dataset.openChest as ChestCategory;
        const res = this.store.openChest(cat, Number(b.dataset.cost));
        if (res.ok && res.item) {
          this.showItemRevealModal('BAÚ ABERTO!', res.item, cat);
        } else {
          this.showToast(res.msg);
        }
      });
    });

    body.querySelectorAll<HTMLButtonElement>('[data-buy-offer]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = this.store.buyShopOffer(b.dataset.buyOffer!);
        if (res.ok && res.item) {
          this.audio.playUltimate();
          this.showItemRevealModal('ARMA ADQUIRIDA', res.item);
        } else {
          this.showToast(res.msg);
        }
      });
    });

    body.querySelector('#btn-refresh-shop')?.addEventListener('click', () => {
      const res = this.store.refreshShop();
      this.audio.playClick();
      this.showToast(res.msg);
    });
  }

  // --- GAVETA 6: TORNEIO DO COLISEU (5 RODADAS + BOSS + XP + ALMA LENDÁRIA) ---

  private renderColiseumDrawer(body: HTMLElement): void {
    const t = this.store.data.tournament;
    const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'][t.difficulty - 1] ?? `${t.difficulty}`;
    const opp = this.store.buildTournamentOpponent();
    const oppEl = getElement(opp.loadout.elementId);
    const pLoadout = this.store.computePlayerLoadout();
    const pEl = getElement(pLoadout.elementId);

    const estXp = Math.round(
      (42 + t.currentRound * 22) * (1 + (t.difficulty - 1) * 0.45) * (opp.isBoss ? 1.8 : 1)
    );
    const estGold = Math.round(
      (45 + t.currentRound * 24) * (1 + (t.difficulty - 1) * 0.5) * (opp.isBoss ? 2.0 : 1)
    );

    const bracketHtml = t.roundElements
      .map((elId, idx) => {
        const rNum = idx + 1;
        const e = getElement(elId);
        const done = rNum < t.currentRound;
        const current = rNum === t.currentRound;
        const isBoss = rNum === COLISEUM_ROUNDS;
        return `
          <div class="df-frame bracket-node ${done ? 'done' : ''} ${current ? 'current' : ''} ${isBoss ? 'boss-round' : ''}">
            <div style="font-size:10.5px;color:${isBoss ? '#dfbe82' : '#cfc6b8'};display:inline-flex;align-items:center;gap:2px">
              ${isBoss ? uiIco('boss_skull', 11) : ''} ${isBoss ? 'BOSS' : `R${rNum}`}
            </div>
            <div>${elemIco(elId, 18)}</div>
            <div style="font-size:10px;color:${done ? '#56c473' : e.palette.light}">${done ? 'OK' : e.shortName}</div>
          </div>
        `;
      })
      .join('');

    body.innerHTML = `
      <div class="df-frame row-card" style="border-color:#c8ab78">
        <div class="row-left">
          ${uiIco('tab_coliseum', 26)}
          <div>
            <div class="row-title">Torneio do Coliseu · Dificuldade ${roman}</div>
            <div class="row-sub">Fonte exclusiva de <strong>XP</strong> e <strong>Almas Lendárias</strong>!</div>
          </div>
        </div>
        <span style="font-size:11px;color:#dfbe82">Concl.: ${t.completions}</span>
      </div>

      <div class="bracket-row">${bracketHtml}</div>

      <div class="df-frame inspector" style="border-color:${opp.isBoss ? '#df4b4b' : '#c8ab78'}">
        <div class="inspector-top">
          <span class="df-serif" style="color:${opp.isBoss ? '#df4b4b' : '#e8cfa0'};display:inline-flex;align-items:center;gap:5px">
            ${opp.isBoss ? uiIco('boss_skull', 14) : uiIco('tab_build', 14)} ${opp.name} (${oppEl.name})
          </span>
          <span style="font-size:11px;color:#bdb2a2">Rodada ${t.currentRound}/${COLISEUM_ROUNDS}</span>
        </div>
        <div class="inspector-desc">
          Classe Rival: <strong style="color:${opp.loadout.synergyColor ?? oppEl.palette.light}">${getHeroClass(opp.loadout.heroClass ?? 'conjurador').name}</strong> · Sinergia: <strong style="color:${opp.loadout.synergyColor ?? '#dfbe82'}">${opp.loadout.synergyName ?? 'Ressonância'}</strong> (usa as mesmas 3 Skills!)<br/>
          Escala com sua Build (<strong style="color:${pEl.palette.light}">${pLoadout.weaponName} +${pLoadout.weaponUpgrade}</strong>).<br/>
          Prêmio da Rodada: <strong style="color:#56c473">${uiIco('xp', 10)} +${estXp} XP</strong> · <strong style="color:#dfbe82">${uiIco('gold', 10)} +${estGold}</strong><br/>
          <span style="color:#dfbe82">${itemIco({ slot: 'soul', soulTier: t.difficulty }, 12)} Ao vencer o Boss Final (R5): <strong>ALMA LENDÁRIA TIER ${roman}</strong> + Reseta na Dificuldade ${t.difficulty + 1}!</span>
        </div>
        <div class="inspector-btns">
          <button class="df-btn ${opp.isBoss ? 'crimson attn-btn' : 'gold attn-btn'}" id="btn-col-fight" ${this.engine.mode === 'coliseum' ? 'disabled' : ''}>
            ${this.engine.mode !== 'coliseum' ? `<span class="red-dot"></span>` : ''}
            ${opp.isBoss ? `${uiIco('boss_skull', 13)} DESAFIAR BOSS FINAL` : `${uiIco('tab_build', 13)} LUTAR RODADA ${t.currentRound}/5`}
          </button>
          ${
            t.currentRound > 1
              ? `<button class="df-btn small" id="btn-col-reset" style="flex:0 0 auto">Reset</button>`
              : ''
          }
        </div>
      </div>
    `;

    body.querySelector('#btn-col-fight')?.addEventListener('click', () => {
      this.audio.playUltimate();
      this.engine.startColiseumTournament();
      this.toggleDrawer(null);
      this.syncTopHud();
      this.renderSkillHotbar();
    });

    body.querySelector('#btn-col-reset')?.addEventListener('click', () => {
      this.store.resetTournamentRound();
      this.audio.playClick();
      this.showToast('Chave do Torneio reiniciada na Rodada 1');
    });
  }

  // === MODAIS DARK FANTASY ===

  private showSettingsModal(): void {
    const existing = this.shell.querySelector('#settings-modal');
    if (existing) {
      existing.remove();
      return;
    }

    const overlay = document.createElement('div');
    overlay.className = 'modal-backdrop';
    overlay.id = 'settings-modal';

    let cfgTab: 'general' | 'reset' = 'general';
    let confirmingReset = false;

    const renderContent = () => {
      const mPct = Math.round(this.audio.masterVolume * 100);
      const muPct = Math.round(this.audio.musicVolume * 100);
      const sPct = Math.round(this.audio.sfxVolume * 100);
      const muted = this.audio.muted;
      const spd = this.engine.speedMultiplier;
      const autoOn = this.store.data.autoCastSkills;
      const d = this.store.data;

      const tabsHtml = `
        <div class="cfg-tabs">
          <button class="df-btn small ${cfgTab === 'general' ? 'gold' : ''}" data-cfg-tab="general">
            ${uiIco('settings', 11)} GERAL
          </button>
          <button class="df-btn small ${cfgTab === 'reset' ? 'crimson' : ''}" data-cfg-tab="reset">
            ${uiIco('return', 11)} RESETAR
          </button>
        </div>
      `;

      const bodyHtml =
        cfgTab === 'reset'
          ? `
            <div class="cfg-reset-box">
              <div class="cfg-reset-summary">
                <span>Nv. <strong>${d.heroLevel}</strong></span>
                <span>Andar <strong>${d.maxFloor}</strong></span>
                <span>Ouro <strong>${d.gold}</strong></span>
                <span>Reborn <strong>${d.rebornCount ?? 0}</strong></span>
              </div>
              ${
                !confirmingReset
                  ? `
                    <div class="cfg-reset-warn">
                      Apaga todo o progresso atual (nível, itens, gemas, ouro, ascensões e andares) e inicia um novo jogo do zero.
                    </div>
                    <button class="df-btn crimson" id="cfg-ask-reset" style="width:100%">
                      RESETAR PROGRESSO
                    </button>
                  `
                  : `
                    <div class="cfg-reset-warn danger">
                      <strong>TEM CERTEZA?</strong><br/>
                      Esta ação é irreversível e apagará todo o seu save permanentemente!
                    </div>
                    <div style="display:flex;gap:6px;width:100%">
                      <button class="df-btn small" id="cfg-cancel-reset" style="flex:1">CANCELAR</button>
                      <button class="df-btn small crimson" id="cfg-confirm-reset" style="flex:1">SIM, RESETAR</button>
                    </div>
                  `
              }
            </div>
          `
          : `
            <div class="cfg-stack">
              <div class="cfg-row">
                <div class="cfg-row-head">
                  <span>VOLUME GERAL</span>
                  <span class="cfg-pct" id="cfg-master-pct">${muted ? 'MUDO' : `${mPct}%`}</span>
                </div>
                <div class="cfg-slider-row">
                  <button class="cfg-step-btn" data-vol="master" data-delta="-0.1">-</button>
                  <input class="cfg-range" type="range" min="0" max="100" step="5" value="${muted ? 0 : mPct}" id="cfg-master-range" />
                  <button class="cfg-step-btn" data-vol="master" data-delta="0.1">+</button>
                </div>
              </div>

              <div class="cfg-row">
                <div class="cfg-row-head">
                  <span>MÚSICA</span>
                  <span class="cfg-pct" id="cfg-music-pct">${muPct}%</span>
                </div>
                <div class="cfg-slider-row">
                  <button class="cfg-step-btn" data-vol="music" data-delta="-0.1">-</button>
                  <input class="cfg-range" type="range" min="0" max="100" step="5" value="${muPct}" id="cfg-music-range" />
                  <button class="cfg-step-btn" data-vol="music" data-delta="0.1">+</button>
                </div>
              </div>

              <div class="cfg-row">
                <div class="cfg-row-head">
                  <span>EFEITOS (SFX)</span>
                  <span class="cfg-pct" id="cfg-sfx-pct">${sPct}%</span>
                </div>
                <div class="cfg-slider-row">
                  <button class="cfg-step-btn" data-vol="sfx" data-delta="-0.1">-</button>
                  <input class="cfg-range" type="range" min="0" max="100" step="5" value="${sPct}" id="cfg-sfx-range" />
                  <button class="cfg-step-btn" data-vol="sfx" data-delta="0.1">+</button>
                </div>
              </div>

              <div class="df-rule"></div>

              <div class="cfg-row">
                <div class="cfg-row-head"><span>VELOCIDADE</span><span class="cfg-pct">${spd}x</span></div>
                <div class="cfg-pill-row">
                  <button class="df-btn small ${spd === 1 ? 'gold' : ''}" data-cfg-spd="1">1x</button>
                  <button class="df-btn small ${spd === 1.5 ? 'gold' : ''}" data-cfg-spd="1.5">1.5x</button>
                  <button class="df-btn small ${spd === 2 ? 'gold' : ''}" data-cfg-spd="2">2x</button>
                </div>
              </div>

              <div style="display:flex;gap:6px">
                <button class="df-btn small ${muted ? 'crimson' : 'emerald'}" style="flex:1" id="cfg-toggle-mute">
                  ${uiIco(muted ? 'sound_off' : 'sound_on', 12)} ${muted ? 'ATIVAR SOM' : 'SILENCIAR'}
                </button>
                <button class="df-btn small ${autoOn ? 'emerald' : ''}" style="flex:1" id="cfg-toggle-auto">
                  AUTO-CAST: ${autoOn ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
          `;

      overlay.innerHTML = `
        <div class="df-frame modal-card" style="border-color:${cfgTab === 'reset' ? '#c75454' : '#c8ab78'}">
          <h2 class="modal-title">${uiIco('settings', 16)} CONFIGURAÇÕES</h2>
          ${tabsHtml}
          <div class="df-rule"></div>
          ${bodyHtml}
          <div class="df-rule"></div>
          <div style="display:flex;gap:6px;width:100%">
            ${cfgTab === 'general' ? `<button class="df-btn small royal" style="flex:1" id="cfg-test-sfx">TESTAR SOM</button>` : ''}
            <button class="df-btn small gold" style="flex:1" id="cfg-close">FECHAR</button>
          </div>
        </div>
      `;

      overlay.querySelectorAll<HTMLButtonElement>('[data-cfg-tab]').forEach((b) => {
        b.addEventListener('click', () => {
          cfgTab = b.dataset.cfgTab as 'general' | 'reset';
          confirmingReset = false;
          this.audio.playClick();
          renderContent();
        });
      });

      overlay.querySelector('#cfg-ask-reset')?.addEventListener('click', () => {
        confirmingReset = true;
        this.audio.playClick();
        renderContent();
      });

      overlay.querySelector('#cfg-cancel-reset')?.addEventListener('click', () => {
        confirmingReset = false;
        this.audio.playClick();
        renderContent();
      });

      overlay.querySelector('#cfg-confirm-reset')?.addEventListener('click', () => {
        this.store.resetAllProgress();
        this.selectedItemUid = this.store.data.equipped.weaponUid;
        this.selectedGemUid = null;
        this.selectedMapId = this.store.getActiveMap().id;
        this.selectedActiveSkillSlot = 0;
        this.profileSubTab = 'profile';
        this.buildSubTab = 'equip';
        this.engine.startInfiniteFarm();
        this.engine.syncLiveBuild();
        this.renderSkillHotbar();
        this.syncTopHud();
        this.toggleDrawer(null);
        this.audio.playClick();
        overlay.remove();
        this.showToast('Progresso resetado! Novo jogo no Nv. 1.');
      });

      const syncMuteIcon = () => {
        const b = document.getElementById('btn-mute');
        if (b) b.innerHTML = uiIco(this.audio.muted ? 'sound_off' : 'sound_on', 12);
      };

      overlay.querySelector<HTMLInputElement>('#cfg-master-range')?.addEventListener('input', (e) => {
        const v = Number((e.target as HTMLInputElement).value) / 100;
        this.audio.setMasterVolume(v);
        const pct = overlay.querySelector('#cfg-master-pct');
        if (pct) pct.textContent = v <= 0 ? 'MUDO' : `${Math.round(v * 100)}%`;
        syncMuteIcon();
      });

      overlay.querySelector<HTMLInputElement>('#cfg-music-range')?.addEventListener('input', (e) => {
        const v = Number((e.target as HTMLInputElement).value) / 100;
        this.audio.setMusicVolume(v);
        const pct = overlay.querySelector('#cfg-music-pct');
        if (pct) pct.textContent = `${Math.round(v * 100)}%`;
      });

      overlay.querySelector<HTMLInputElement>('#cfg-sfx-range')?.addEventListener('input', (e) => {
        const v = Number((e.target as HTMLInputElement).value) / 100;
        this.audio.setSfxVolume(v);
        const pct = overlay.querySelector('#cfg-sfx-pct');
        if (pct) pct.textContent = `${Math.round(v * 100)}%`;
      });

      overlay.querySelectorAll<HTMLButtonElement>('[data-vol]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const kind = btn.dataset.vol!;
          const delta = Number(btn.dataset.delta);
          if (kind === 'master') this.audio.setMasterVolume(this.audio.masterVolume + delta);
          else if (kind === 'music') this.audio.setMusicVolume(this.audio.musicVolume + delta);
          else this.audio.setSfxVolume(this.audio.sfxVolume + delta);
          this.audio.playClick();
          syncMuteIcon();
          renderContent();
        });
      });

      overlay.querySelectorAll<HTMLButtonElement>('[data-cfg-spd]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const next = Number(btn.dataset.cfgSpd);
          this.engine.speedMultiplier = next;
          const topSpd = document.getElementById('btn-speed');
          if (topSpd) topSpd.textContent = `${next}x`;
          this.audio.playClick();
          renderContent();
        });
      });

      overlay.querySelector('#cfg-toggle-mute')?.addEventListener('click', () => {
        this.audio.setMuted(!this.audio.muted);
        syncMuteIcon();
        renderContent();
      });

      overlay.querySelector('#cfg-toggle-auto')?.addEventListener('click', () => {
        this.store.toggleAutoCast();
        this.audio.playClick();
        renderContent();
      });

      overlay.querySelector('#cfg-test-sfx')?.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playHeal();
      });

      overlay.querySelector('#cfg-close')?.addEventListener('click', () => {
        this.audio.playClick();
        overlay.remove();
      });
    };

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.remove();
    });

    renderContent();
    this.shell.appendChild(overlay);
  }

  private showItemRevealModal(title: string, item: OwnedItem, chestCategory?: ChestCategory): void {
    const rar = RARITY_META[item.rarity];
    const st = getEffectiveItemStats(item);
    const bp = getItemBattlePower(item);
    const sellVal = getSellValue(item);
    const elTxt = item.element ? ` · ${getElement(item.element).name}` : '';

    const statChips: string[] = [];
    if (st.bonusHp) statChips.push(`+${st.bonusHp} HP`);
    if (st.bonusShield) statChips.push(`+${st.bonusShield} Esc`);
    if (st.damageMult) statChips.push(`+${Math.round(st.damageMult * 100)}% Dano`);
    if (st.castSpeedMult) statChips.push(`+${Math.round(st.castSpeedMult * 100)}% Cast`);
    if (st.critChance) statChips.push(`+${Math.round(st.critChance * 100)}% Ch. Crít.`);
    if (st.lifesteal) statChips.push(`+${Math.round(st.lifesteal * 100)}% Dreno`);
    if (st.moveSpeedMult) statChips.push(`+${Math.round(st.moveSpeedMult * 100)}% Vel.`);
    if (st.extraProjectiles) statChips.push(`+${st.extraProjectiles} Proj`);

    const overlay = document.createElement('div');
    overlay.className = 'modal-backdrop';

    const renderRevealStage = () => {
      this.audio.playUltimate();
      overlay.innerHTML = `
        <div class="df-frame modal-card chest-reveal-card" style="border-color:${rar.color};--rar-col:${rar.color}">
          <div class="chest-reveal-flash"></div>
          <div class="chest-rarity-banner" style="color:${rar.color};border-color:${rar.color}">
            ${rar.label.toUpperCase()}${elTxt} · BP +${bp}
          </div>
          <h2 class="modal-title" style="color:${rar.color};margin-top:2px">${title}</h2>
          <div class="df-rule"></div>

          <div class="chest-pedestal-stage">
            <div class="chest-aura-rays" style="background:conic-gradient(from 0deg, transparent 0deg, ${rar.color}55 20deg, transparent 45deg, ${rar.color}44 90deg, transparent 130deg, ${rar.color}55 180deg, transparent 225deg, ${rar.color}44 270deg, transparent 315deg, ${rar.color}55 360deg)"></div>
            <div class="chest-item-glow" style="background:radial-gradient(circle, ${rar.color}66 0%, transparent 72%)"></div>
            <div class="chest-item-pop">${itemIco(item, 56)}</div>
          </div>

          <div class="df-serif" style="font-size:13px;font-weight:800;color:${rar.color};letter-spacing:0.5px">${item.name}</div>
          <div style="font-size:10.5px;color:#cfc6b8;line-height:1.35">${item.description}</div>

          ${
            statChips.length > 0
              ? `<div class="reveal-stats-pills">${statChips.map((c) => `<span>${c}</span>`).join('')}</div>`
              : ''
          }

          <div class="reveal-actions-3">
            <button class="df-btn small emerald" id="rev-equip">EQUIPAR</button>
            <button class="df-btn small" id="rev-ok">GUARDAR</button>
            <button class="df-btn small crimson" id="rev-sell">VENDER +${sellVal} ${uiIco('gold', 10)}</button>
          </div>
        </div>
      `;

      overlay.querySelector('#rev-equip')?.addEventListener('click', () => {
        const ok = this.store.equipItem(item.uid);
        if (!ok) {
          this.showToast('Item de outra classe — guardado no inventário!');
          overlay.remove();
          return;
        }
        this.selectedItemUid = item.uid;
        this.engine.syncLiveBuild();
        this.renderSkillHotbar();
        this.audio.playHeal();
        overlay.remove();
        this.showToast(`${item.name} equipado!`);
      });

      overlay.querySelector('#rev-ok')?.addEventListener('click', () => {
        this.audio.playClick();
        overlay.remove();
      });

      overlay.querySelector('#rev-sell')?.addEventListener('click', () => {
        const res = this.store.sellItem(item.uid);
        this.audio.playClick();
        overlay.remove();
        if (res.ok) {
          this.showToast(`Vendido na hora por +${res.gold} Ouro!`);
        }
      });
    };

    if (chestCategory) {
      let revealed = false;
      const triggerReveal = () => {
        if (revealed) return;
        revealed = true;
        renderRevealStage();
      };

      overlay.innerHTML = `
        <div class="df-frame modal-card chest-opening-card" style="border-color:${rar.color};--rar-col:${rar.color}" id="chest-open-tap">
          <div class="df-serif" style="font-size:12px;color:#ffe07d;font-weight:700;letter-spacing:1.2px">ROMPENDO SELO...</div>
          <div class="chest-pedestal-stage opening">
            <div class="chest-aura-rays fast" style="background:conic-gradient(from 0deg, transparent 0deg, ${rar.color}66 25deg, transparent 60deg, #ffe07d55 120deg, transparent 180deg, ${rar.color}66 240deg, transparent 300deg, #ffe07d55 360deg)"></div>
            <div class="chest-item-glow pulse" style="background:radial-gradient(circle, ${rar.color}88 0%, transparent 72%)"></div>
            <div class="chest-shaking">${chestIco(chestCategory, 68)}</div>
          </div>
          <div style="font-size:10px;color:#bdb2a2">Toque para acelerar</div>
        </div>
      `;

      this.audio.playClick();
      const t1 = window.setTimeout(() => { if (!revealed) this.audio.playClick(); }, 280);
      const t2 = window.setTimeout(() => { if (!revealed) this.audio.playHeal(); }, 580);
      const t3 = window.setTimeout(() => triggerReveal(), 920);

      overlay.querySelector('#chest-open-tap')?.addEventListener('click', () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
        window.clearTimeout(t3);
        triggerReveal();
      });
    } else {
      renderRevealStage();
    }

    this.shell.appendChild(overlay);
  }

  private showColiseumResultModal(winner: Side): void {
    if (this.engine.mode !== 'coliseum') return;
    const won = winner === 'p1';
    const overlay = document.createElement('div');
    overlay.className = 'modal-backdrop';

    if (won) {
      const rew = this.store.recordColiseumRoundVictory();
      const soul = rew.soulAwarded;

      const soulBlock = soul
        ? `
          <div class="df-frame" style="width:100%;padding:9px;border-color:#dfbe82;background:#1c1714">
            <div style="font-size:11px;color:#dfbe82;display:inline-flex;align-items:center;gap:4px">
              ${uiIco('tab_coliseum', 12)} RECOMPENSA DO BOSS FINAL
            </div>
            <div style="margin:6px 0">${itemIco(soul, 44)}</div>
            <div class="df-serif" style="font-size:11px;color:#e8cfa0;font-weight:700">${soul.name}</div>
            <div style="font-size:10.5px;color:#cfc6b8;margin-top:2px">${soul.description}</div>
            <button class="df-btn small emerald" id="col-equip-soul" style="margin-top:6px;width:100%">EQUIPAR ALMA AGORA</button>
          </div>
        `
        : '';

      overlay.innerHTML = `
        <div class="df-frame modal-card" style="border-color:${soul ? '#dfbe82' : '#56c473'}">
          <h2 class="modal-title" style="color:${soul ? '#dfbe82' : '#56c473'}">
            ${soul ? 'TORNEIO CONCLUÍDO!' : 'RODADA VENCIDA!'}
          </h2>
          <div class="df-rule"></div>
          <div style="font-size:9px;color:#cfc6b8;line-height:1.6">
            <strong style="color:#56c473">${uiIco('xp', 11)} +${rew.xpEarned} XP</strong> ·
            <strong style="color:#dfbe82">${uiIco('gold', 11)} +${rew.goldEarned}</strong> ·
            <strong style="color:#7cc5f5">${uiIco('shard', 11)} +${rew.gemDustEarned}</strong>
            ${rew.leveledUp ? `<br/><strong style="color:#e8cfa0">${uiIco('sp', 11)} SUBIU PARA NÍVEL ${rew.newLevel}! (+1 Ponto)</strong>` : ''}
            ${soul ? `<br/><span style="color:#dfbe82">Torneio reiniciado na Dificuldade ${rew.nextDifficulty}!</span>` : ''}
          </div>
          ${soulBlock}
          <div style="display:flex;gap:6px;width:100%;margin-top:4px">
            <button class="df-btn gold" style="flex:1" id="col-next">
              ${soul ? `COLISEU D${rew.nextDifficulty}` : `RODADA ${this.store.data.tournament.currentRound}/5`}
            </button>
            <button class="df-btn royal" style="flex:1" id="col-farm">${uiIco('return', 11)} FARM PVE</button>
          </div>
        </div>
      `;

      if (soul) {
        overlay.querySelector('#col-equip-soul')?.addEventListener('click', (ev) => {
          this.store.equipItem(soul.uid);
          this.engine.syncLiveBuild();
          this.audio.playHeal();
          const btn = ev.currentTarget as HTMLButtonElement;
          btn.textContent = 'ALMA EQUIPADA!';
          btn.disabled = true;
        });
      }

      let autoNextTimer: number | null = null;
      const clearAutoNext = () => {
        if (autoNextTimer !== null) {
          window.clearInterval(autoNextTimer);
          autoNextTimer = null;
        }
      };

      const startNextRound = () => {
        clearAutoNext();
        overlay.remove();
        this.engine.startColiseumTournament();
        this.syncTopHud();
      };

      overlay.querySelector('#col-next')?.addEventListener('click', startNextRound);

      // Avança automaticamente para a próxima rodada do Coliseu (Rodadas 1..4) após 2.5s!
      if (!soul) {
        let secs = 3;
        const nextBtn = overlay.querySelector<HTMLButtonElement>('#col-next');
        const roundLbl = `RODADA ${this.store.data.tournament.currentRound}/5`;
        if (nextBtn) nextBtn.textContent = `${roundLbl} (${secs}s)`;
        autoNextTimer = window.setInterval(() => {
          secs -= 1;
          if (secs <= 0) {
            startNextRound();
          } else if (nextBtn) {
            nextBtn.textContent = `${roundLbl} (${secs}s)`;
          }
        }, 1000);
      }

      overlay.querySelector('#col-farm')?.addEventListener('click', () => {
        clearAutoNext();
        overlay.remove();
        this.engine.startInfiniteFarm();
        this.syncTopHud();
      });
    } else {
      overlay.innerHTML = `
        <div class="df-frame modal-card" style="border-color:#d94646">
          <h2 class="modal-title" style="color:#d94646">DERROTA NO COLISEU</h2>
          <div class="df-rule"></div>
          <div style="font-size:9px;color:#cfc6b8;line-height:1.5">
            O adversário prevaleceu.<br/>
            Use as 3 habilidades da arma no momento certo, troque o elemento para counter ou reforce sua Build!
          </div>
          <div style="display:flex;gap:6px;width:100%;margin-top:4px">
            <button class="df-btn gold" style="flex:1" id="col-retry">TENTAR DE NOVO</button>
            <button class="df-btn royal" style="flex:1" id="col-farm">${uiIco('return', 11)} FARM PVE</button>
          </div>
        </div>
      `;
      overlay.querySelector('#col-retry')?.addEventListener('click', () => {
        overlay.remove();
        this.engine.startColiseumTournament();
        this.syncTopHud();
      });
      overlay.querySelector('#col-farm')?.addEventListener('click', () => {
        overlay.remove();
        this.engine.startInfiniteFarm();
        this.syncTopHud();
      });
    }

    this.shell.appendChild(overlay);
  }

  // === LOOP 60 FPS ===

  private startLoop(): void {
    this.lastTs = performance.now();
    let hudTimer = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - this.lastTs) / 1000);
      this.lastTs = now;

      this.engine.update(dt);
      this.renderer.render(this.engine, dt);

      hudTimer += dt;
      if (hudTimer >= 0.1) {
        hudTimer = 0;
        this.syncTopHud();
        this.syncSkillCooldowns();
      }

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }
}
