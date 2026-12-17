import { MapBallPreview } from './mapBallPreview';
import {
  BallSkin,
  COLOR_SKINS,
  FIGURE_SKINS,
  KEYS_PER_REWARD,
  SkinStore
} from './skins';
import {
  getThemeForLevel,
  REGION_THEMES,
  RegionTheme
} from './themes';
import {
  BonusMultiplier,
  MAX_BONUS_MULTIPLIER,
  StreakForm,
  TOTAL_MAP_LEVELS
} from './types';

const STORAGE_HIGH_SCORE = 'buz_kuyusu_en_yuksek_skor';
const STORAGE_MUTED = 'buz_kuyusu_ses_kapali';
const STORAGE_MAP_UNLOCKED = 'buz_kuyusu_harita_acik_bolum';
const STORAGE_MAP_BEST_MULTS = 'buz_kuyusu_harita_carpanlar';

function createThemedIslandSvg(theme: RegionTheme, variant: number): string {
  const hasCabin = theme.id === 'arctic' && variant % 2 === 0;
  const isGolden = theme.id === 'golden';
  return `
    <svg viewBox="0 0 140 130" width="128" height="120" xmlns="http://www.w3.org/2000/svg">
      <!-- Deniz dalga halkaları -->
      <ellipse cx="70" cy="104" rx="58" ry="18" fill="none" stroke="${theme.islandRipple}" stroke-width="2.2"/>
      <ellipse cx="70" cy="104" rx="48" ry="13" fill="rgba(8,18,40,0.35)" stroke="${theme.islandRipple}" stroke-width="1.8"/>
      <!-- Kayalık ada tabanı -->
      <polygon points="22,100 34,64 56,56 88,58 112,72 118,100 96,108 42,108" fill="${theme.islandRockMain}"/>
      <polygon points="34,100 44,44 68,26 92,48 104,100" fill="${theme.islandRockLight}"/>
      <polygon points="68,26 92,48 104,100 72,104" fill="${theme.islandRockDark}"/>
      <!-- Zirve örtüsü ve kıyı yüzeyi -->
      <polygon points="68,24 50,48 62,54 70,46 80,55 91,47" fill="${theme.islandCapMain}"/>
      <polygon points="68,24 70,46 80,55 91,47" fill="${theme.islandCapShade}"/>
      <polygon points="26,98 35,84 58,82 88,84 112,96 95,105 44,105" fill="${theme.islandTurfDark}"/>
      <polygon points="30,95 40,86 62,84 86,86 104,95" fill="${theme.islandTurfBright}"/>
      <!-- Bölgeye uygun ağaçlar / kristal kuleler -->
      <polygon points="43,66 36,84 50,84" fill="${theme.islandTreeDark}"/>
      <polygon points="43,58 37,73 49,73" fill="${theme.islandTreeBright}"/>
      <polygon points="56,70 50,86 62,86" fill="${theme.islandTreeDark}"/>
      ${
        hasCabin
          ? `
        <rect x="82" y="76" width="18" height="13" rx="2" fill="#78350f"/>
        <polygon points="79,77 91,67 103,77" fill="#f8fafc"/>
        <rect x="88" y="80" width="6" height="5" rx="1" fill="#fde047"/>
      `
          : isGolden
            ? `
        <polygon points="90,52 81,84 99,84" fill="${theme.islandSpireA}"/>
        <polygon points="90,52 90,84 99,84" fill="#eab308"/>
        <circle cx="90" cy="45" r="4.5" fill="#ffffff"/>
      `
            : `
        <polygon points="90,58 83,84 97,84" fill="${theme.islandSpireA}"/>
        <polygon points="90,58 90,84 97,84" fill="${theme.islandSpireB}"/>
      `
      }
    </svg>
  `;
}

export class UIManager {
  private elLevel: HTMLElement;
  private elBest: HTMLElement;
  private elScore: HTMLElement;
  private elHudCrystals: HTMLElement;
  private elProgCur: HTMLElement;
  private elProgNext: HTMLElement;
  private elProgFill: HTMLElement;
  private elDescentPill: HTMLElement;
  private elHudFloors: HTMLElement;

  private elDrillBadge: HTMLElement;
  private elBonusStageBadge: HTMLElement;
  private elShieldBadge: HTMLElement;
  private elSlowBadge: HTMLElement;
  private elMagnetBadge: HTMLElement;
  private elKeyPill: HTMLElement;
  private elHudKeys: HTMLElement;

  private elStreakMeter: HTMLElement;
  private elStreakLabel: HTMLElement;
  private elStreakPips: HTMLElement[];
  private elPopupLayer: HTMLElement;
  private elDragHint: HTMLElement;

  // 30 Bölümlük Harita öğeleri
  private elMapScreen: HTMLElement;
  private elMapViewport: HTMLElement;
  private elMapWorld: HTMLElement;
  private elMapSvg: SVGSVGElement;
  private elMapIslands: HTMLElement;
  private elMapNodes: HTMLElement;
  private elMapUnlockedText: HTMLElement;
  private elMapCrystals: HTMLElement;
  private elMapPlayText: HTMLElement;
  private btnHudMap: HTMLButtonElement;
  private btnMapSkins: HTMLButtonElement;
  private btnMapPlay: HTMLButtonElement;
  private mapBallPreview: MapBallPreview;

  private elShopModal: HTMLElement;
  private elShopCrystals: HTMLElement;
  private elShopList: HTMLElement;
  private btnShop: HTMLButtonElement;
  private btnCloseShop: HTMLButtonElement;

  private elPauseModal: HTMLElement;
  private elRewardModal: HTMLElement;
  private elRewardTag: HTMLElement;
  private elRewardEmoji: HTMLElement;
  private elRewardName: HTMLElement;
  private elRewardDesc: HTMLElement;
  private btnRewardEquip: HTMLButtonElement;
  private btnRewardClose: HTMLButtonElement;
  private pendingRewardSkinId: string | null = null;
  private keyBumpTimer: number | null = null;
  private btnPause: HTMLButtonElement;
  private btnResume: HTMLButtonElement;
  private btnPauseRestart: HTMLButtonElement;
  private btnPauseMap: HTMLButtonElement;

  private elGameOverModal: HTMLElement;
  private elGoScore: HTMLElement;
  private elGoBest: HTMLElement;
  private elGoFloors: HTMLElement;
  private elGoLevel: HTMLElement;
  private elGoRecord: HTMLElement;
  private btnRetry: HTMLButtonElement;
  private btnGoMap: HTMLButtonElement;

  private elLevelClearModal: HTMLElement;
  private elLcTitle: HTMLElement;
  private elLcCrystalBanner: HTMLElement;
  private elLcBaseScore: HTMLElement;
  private elLcMultRow: HTMLElement;
  private elLcMultBadge: HTMLElement;
  private elLcFinalRow: HTMLElement;
  private elLcFormula: HTMLElement;
  private elLcFinalScore: HTMLElement;
  private elLcScore: HTMLElement;
  private elLcFloors: HTMLElement;
  private elLcBest: HTMLElement;
  private btnNextLevel: HTMLButtonElement;
  private btnLcMap: HTMLButtonElement;

  private btnSound: HTMLButtonElement;
  private iconSoundOn: HTMLElement;
  private iconSoundOff: HTMLElement;

  private skinStore: SkinStore;
  private onSkinChanged: () => void;
  private onShopToggle: (open: boolean) => void;
  private onPauseToggle: (paused: boolean) => void;
  private onRewardToggle: (open: boolean) => void;
  private onMapToggle: (open: boolean) => void;
  private onSelectLevelFromMap: (levelNumber: number) => void;
  private onPreviewLevelFromMap: () => void;
  private onTallyTick: (progress: number) => void;
  private onTallyFinish: () => void;

  private hintHidden = false;
  private mapDragMoved = false;
  private selectedMapLevel = 1;
  private bumpTimer: number | null = null;
  private floorBumpTimer: number | null = null;
  private tallyDelayTimer: number | null = null;
  private tallyRafId: number | null = null;

  constructor(
    skinStore: SkinStore,
    callbacks: {
      onRetry: () => void;
      onNextLevel: () => void;
      onToggleMute: () => boolean;
      onSkinChanged: () => void;
      onShopToggle: (open: boolean) => void;
      onPauseToggle: (paused: boolean) => void;
      onRewardToggle: (open: boolean) => void;
      onMapToggle: (open: boolean) => void;
      onSelectLevelFromMap: (levelNumber: number) => void;
      onPreviewLevelFromMap: () => void;
      onTallyTick: (progress: number) => void;
      onTallyFinish: () => void;
    }
  ) {
    this.skinStore = skinStore;
    this.onSkinChanged = callbacks.onSkinChanged;
    this.onShopToggle = callbacks.onShopToggle;
    this.onPauseToggle = callbacks.onPauseToggle;
    this.onRewardToggle = callbacks.onRewardToggle;
    this.onMapToggle = callbacks.onMapToggle;
    this.onSelectLevelFromMap = callbacks.onSelectLevelFromMap;
    this.onPreviewLevelFromMap = callbacks.onPreviewLevelFromMap;
    this.onTallyTick = callbacks.onTallyTick;
    this.onTallyFinish = callbacks.onTallyFinish;

    this.elLevel = this.mustGet('hud-level');
    this.elBest = this.mustGet('hud-best');
    this.elScore = this.mustGet('hud-score');
    this.elHudCrystals = this.mustGet('hud-crystals');
    this.elProgCur = this.mustGet('progress-cur');
    this.elProgNext = this.mustGet('progress-next');
    this.elProgFill = this.mustGet('progress-fill');
    this.elDescentPill = this.mustGet('descent-pill');
    this.elHudFloors = this.mustGet('hud-floors');

    this.elDrillBadge = this.mustGet('drill-badge');
    this.elBonusStageBadge = this.mustGet('bonus-stage-badge');
    this.elShieldBadge = this.mustGet('shield-badge');
    this.elSlowBadge = this.mustGet('slow-badge');
    this.elMagnetBadge = this.mustGet('magnet-badge');
    this.elKeyPill = this.mustGet('key-pill');
    this.elHudKeys = this.mustGet('hud-keys');

    this.elStreakMeter = this.mustGet('streak-meter');
    this.elStreakLabel = this.mustGet('streak-label');
    this.elStreakPips = Array.from(
      this.elStreakMeter.querySelectorAll<HTMLElement>('.streak-pip')
    );
    this.elPopupLayer = this.mustGet('popup-layer');
    this.elDragHint = this.mustGet('drag-hint');

    // Harita DOM referansları
    this.elMapScreen = this.mustGet('map-screen');
    this.elMapViewport = this.mustGet('map-viewport');
    this.elMapWorld = this.mustGet('map-world');
    this.elMapSvg = this.mustGet('map-svg-layer') as unknown as SVGSVGElement;
    this.elMapIslands = this.mustGet('map-islands-layer');
    this.elMapNodes = this.mustGet('map-nodes-layer');
    this.elMapUnlockedText = this.mustGet('map-unlocked-text');
    this.elMapCrystals = this.mustGet('map-crystals');
    this.elMapPlayText = this.mustGet('map-play-text');
    this.btnHudMap = this.mustGet('btn-map') as HTMLButtonElement;
    this.btnMapSkins = this.mustGet('btn-map-skins') as HTMLButtonElement;
    this.btnMapPlay = this.mustGet('btn-map-play') as HTMLButtonElement;
    this.mapBallPreview = new MapBallPreview();

    this.elShopModal = this.mustGet('shop-modal');
    this.elShopCrystals = this.mustGet('shop-crystals');
    this.elShopList = this.mustGet('shop-list');
    this.btnShop = this.mustGet('btn-shop') as HTMLButtonElement;
    this.btnCloseShop = this.mustGet('btn-close-shop') as HTMLButtonElement;

    this.elPauseModal = this.mustGet('pause-modal');
    this.elRewardModal = this.mustGet('reward-modal');
    this.elRewardTag = this.mustGet('reward-tag');
    this.elRewardEmoji = this.mustGet('reward-emoji');
    this.elRewardName = this.mustGet('reward-name');
    this.elRewardDesc = this.mustGet('reward-desc');
    this.btnRewardEquip = this.mustGet('btn-reward-equip') as HTMLButtonElement;
    this.btnRewardClose = this.mustGet('btn-reward-close') as HTMLButtonElement;
    this.btnPause = this.mustGet('btn-pause') as HTMLButtonElement;
    this.btnResume = this.mustGet('btn-resume') as HTMLButtonElement;
    this.btnPauseRestart = this.mustGet('btn-pause-restart') as HTMLButtonElement;
    this.btnPauseMap = this.mustGet('btn-pause-map') as HTMLButtonElement;

    this.elGameOverModal = this.mustGet('gameover-modal');
    this.elGoScore = this.mustGet('go-score');
    this.elGoBest = this.mustGet('go-best');
    this.elGoFloors = this.mustGet('go-floors');
    this.elGoLevel = this.mustGet('go-level');
    this.elGoRecord = this.mustGet('gameover-record');
    this.btnRetry = this.mustGet('btn-retry') as HTMLButtonElement;
    this.btnGoMap = this.mustGet('btn-go-map') as HTMLButtonElement;

    this.elLevelClearModal = this.mustGet('levelclear-modal');
    this.elLcTitle = this.mustGet('lc-title');
    this.elLcCrystalBanner = this.mustGet('lc-crystal-banner');
    this.elLcBaseScore = this.mustGet('lc-base-score');
    this.elLcMultRow = this.mustGet('lc-mult-row');
    this.elLcMultBadge = this.mustGet('lc-mult-badge');
    this.elLcFinalRow = this.mustGet('lc-final-row');
    this.elLcFormula = this.mustGet('lc-formula');
    this.elLcFinalScore = this.mustGet('lc-final-score');
    this.elLcScore = this.mustGet('lc-score');
    this.elLcFloors = this.mustGet('lc-floors');
    this.elLcBest = this.mustGet('lc-best');
    this.btnNextLevel = this.mustGet('btn-next-level') as HTMLButtonElement;
    this.btnLcMap = this.mustGet('btn-lc-map') as HTMLButtonElement;

    this.btnSound = this.mustGet('btn-sound') as HTMLButtonElement;
    this.iconSoundOn = this.mustGet('icon-sound-on');
    this.iconSoundOff = this.mustGet('icon-sound-off');

    this.btnRetry.addEventListener('click', () => callbacks.onRetry());
    this.btnNextLevel.addEventListener('click', () => callbacks.onNextLevel());

    // Haritayı açan tüm kısayollar (Üst çubuk, Duraklat menüsü, Oyun Bitti, Bölüm Sonu)
    this.btnHudMap.addEventListener('click', () => {
      if (this.isRewardOpen()) return;
      if (
        !this.elGameOverModal.classList.contains('hidden') ||
        !this.elLevelClearModal.classList.contains('hidden') ||
        !this.elShopModal.classList.contains('hidden')
      ) {
        return;
      }
      this.closePause();
      this.openMap();
    });

    this.btnPauseMap.addEventListener('click', () => {
      this.closePause();
      this.openMap();
    });

    this.btnGoMap.addEventListener('click', () => {
      this.hideModals();
      this.openMap();
    });

    this.btnLcMap.addEventListener('click', () => {
      this.hideModals();
      this.openMap();
    });

    this.btnMapSkins.addEventListener('click', () => {
      this.openShop();
    });

    this.btnMapPlay.addEventListener('click', () => {
      const targetLvl = this.selectedMapLevel;
      this.closeMap();
      this.onSelectLevelFromMap(targetLvl);
    });

    this.btnRewardEquip.addEventListener('click', () => {
      if (this.pendingRewardSkinId) {
        this.skinStore.selectOrBuySkin(this.pendingRewardSkinId);
        this.mapBallPreview.setSkin(this.skinStore.getActiveSkin());
        this.onSkinChanged();
      }
      this.closeReward();
    });

    this.btnRewardClose.addEventListener('click', () => {
      this.closeReward();
    });

    this.bindMapMouseDragScroll();

    this.btnShop.addEventListener('click', () => {
      if (this.isRewardOpen()) return;
      if (
        !this.elGameOverModal.classList.contains('hidden') ||
        !this.elLevelClearModal.classList.contains('hidden') ||
        !this.elPauseModal.classList.contains('hidden')
      ) {
        return;
      }
      this.openShop();
    });

    this.btnCloseShop.addEventListener('click', () => {
      this.closeShop();
    });

    this.btnPause.addEventListener('click', () => {
      if (this.isRewardOpen()) return;
      if (
        !this.elMapScreen.classList.contains('hidden') ||
        !this.elGameOverModal.classList.contains('hidden') ||
        !this.elLevelClearModal.classList.contains('hidden') ||
        !this.elShopModal.classList.contains('hidden')
      ) {
        return;
      }
      if (this.elPauseModal.classList.contains('hidden')) {
        this.openPause();
      } else {
        this.closePause();
      }
    });

    this.btnResume.addEventListener('click', () => {
      this.closePause();
    });

    this.btnPauseRestart.addEventListener('click', () => {
      this.closePause();
      callbacks.onRetry();
    });

    this.btnSound.addEventListener('click', () => {
      const muted = callbacks.onToggleMute();
      this.saveMuted(muted);
      this.updateSoundIcon(muted);
    });

    window.addEventListener('keydown', (e) => {
      if (this.isRewardOpen()) {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
          e.preventDefault();
          this.closeReward();
        }
        return;
      }
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (!this.elShopModal.classList.contains('hidden') && e.key === 'Escape') {
          e.preventDefault();
          this.closeShop();
          return;
        }
        if (!this.elMapScreen.classList.contains('hidden')) {
          return;
        }
        if (
          this.elGameOverModal.classList.contains('hidden') &&
          this.elLevelClearModal.classList.contains('hidden') &&
          this.elShopModal.classList.contains('hidden')
        ) {
          e.preventDefault();
          if (this.elPauseModal.classList.contains('hidden')) {
            this.openPause();
          } else {
            this.closePause();
          }
          return;
        }
      }
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (!this.elShopModal.classList.contains('hidden')) {
        e.preventDefault();
        this.closeShop();
      } else if (!this.elMapScreen.classList.contains('hidden')) {
        e.preventDefault();
        const targetLvl = this.selectedMapLevel;
        this.closeMap();
        this.onSelectLevelFromMap(targetLvl);
      } else if (!this.elPauseModal.classList.contains('hidden')) {
        e.preventDefault();
        this.closePause();
      } else if (!this.elGameOverModal.classList.contains('hidden')) {
        e.preventDefault();
        callbacks.onRetry();
      } else if (!this.elLevelClearModal.classList.contains('hidden')) {
        e.preventDefault();
        callbacks.onNextLevel();
      }
    });

    this.updateSoundIcon(this.loadMuted());
    this.updateCrystals(this.skinStore.getCrystals());
  }

  private mustGet(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) {
      throw new Error(`Arayüz öğesi bulunamadı: #${id}`);
    }
    return el;
  }

  /** Masaüstünde fareyle basılı tutup yukarı-aşağı sürükleyerek 30 bölümlük haritayı kaydırma */
  private bindMapMouseDragScroll(): void {
    let dragging = false;
    let startY = 0;
    let startScrollTop = 0;

    this.elMapViewport.addEventListener('mousedown', (e: MouseEvent) => {
      dragging = true;
      this.mapDragMoved = false;
      startY = e.clientY;
      startScrollTop = this.elMapViewport.scrollTop;
    });

    window.addEventListener('mousemove', (e: MouseEvent) => {
      if (!dragging) return;
      const dy = e.clientY - startY;
      if (Math.abs(dy) > 6) {
        this.mapDragMoved = true;
      }
      this.elMapViewport.scrollTop = startScrollTop - dy;
    });

    window.addEventListener('mouseup', () => {
      dragging = false;
    });
  }

  // ==========================================================================
  // 30 BÖLÜMLÜK HARİTA KAYIT VE ÇİZİM SİSTEMİ
  // ==========================================================================

  public loadMaxUnlockedLevel(): number {
    try {
      const raw = localStorage.getItem(STORAGE_MAP_UNLOCKED);
      const parsed = raw ? parseInt(raw, 10) : 1;
      if (!Number.isFinite(parsed) || parsed < 1) return 1;
      return Math.min(TOTAL_MAP_LEVELS, parsed);
    } catch {
      return 1;
    }
  }

  public unlockLevelUpTo(levelNumber: number): number {
    const clamped = Math.max(1, Math.min(TOTAL_MAP_LEVELS, Math.floor(levelNumber)));
    const nextMax = Math.max(this.loadMaxUnlockedLevel(), clamped);
    try {
      localStorage.setItem(STORAGE_MAP_UNLOCKED, String(nextMax));
    } catch {
      // Yoksay
    }
    return nextMax;
  }

  public loadBestMultipliers(): Record<number, number> {
    try {
      const raw = localStorage.getItem(STORAGE_MAP_BEST_MULTS);
      if (!raw) return {};
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const result: Record<number, number> = {};
      for (const [k, v] of Object.entries(parsed)) {
        const lvl = parseInt(k, 10);
        if (Number.isFinite(lvl) && typeof v === 'number' && v >= 1) {
          result[lvl] = Math.min(MAX_BONUS_MULTIPLIER, v);
        }
      }
      return result;
    } catch {
      return {};
    }
  }

  public recordLevelBestMultiplier(levelNumber: number, mult: number): void {
    const map = this.loadBestMultipliers();
    const prev = map[levelNumber] ?? 0;
    if (mult > prev) {
      map[levelNumber] = mult;
      try {
        localStorage.setItem(STORAGE_MAP_BEST_MULTS, JSON.stringify(map));
      } catch {
        // Yoksay
      }
    }
  }

  public isMapOpen(): boolean {
    return !this.elMapScreen.classList.contains('hidden');
  }

  public openMap(focusLevel?: number): void {
    const maxUnlocked = this.loadMaxUnlockedLevel();
    const targetFocus = Math.max(
      1,
      Math.min(maxUnlocked, focusLevel ?? maxUnlocked)
    );
    this.selectedMapLevel = targetFocus;
    this.renderMapWorld(maxUnlocked);
    this.elMapScreen.classList.remove('hidden');
    this.onMapToggle(true);

    // Harita açıldığında aktif/odak bölüme yumuşakça konumlan (1. bölüm en altta, 30. bölüm en üstte)
    window.requestAnimationFrame(() => {
      const stepY = 136;
      const topPadding = 180;
      const bottomPadding = 210;
      const totalHeight = topPadding + (TOTAL_MAP_LEVELS - 1) * stepY + bottomPadding;
      const nodeY =
        totalHeight - bottomPadding - (targetFocus - 1) * stepY;
      const viewportH = this.elMapViewport.clientHeight || window.innerHeight;
      this.elMapViewport.scrollTop = Math.max(0, nodeY - viewportH * 0.62);
    });
  }

  public closeMap(): void {
    this.mapBallPreview.stop();
    this.elMapScreen.classList.add('hidden');
    this.onMapToggle(false);
  }

  private renderMapWorld(maxUnlocked: number): void {
    const bestMults = this.loadBestMultipliers();
    const completedCount = Object.keys(bestMults).length;
    const activeTheme = getThemeForLevel(maxUnlocked);
    this.elMapUnlockedText.textContent =
      completedCount >= TOTAL_MAP_LEVELS
        ? `${TOTAL_MAP_LEVELS} / ${TOTAL_MAP_LEVELS} Tamamlandı! ★`
        : `${maxUnlocked} / ${TOTAL_MAP_LEVELS} · ${activeTheme.name}`;
    this.elMapPlayText.textContent = `BÖLÜM ${this.selectedMapLevel} OYNA`;
    this.elMapCrystals.textContent = String(this.skinStore.getCrystals());

    const stepY = 136;
    const topPadding = 180;
    const bottomPadding = 210;
    const totalHeight = topPadding + (TOTAL_MAP_LEVELS - 1) * stepY + bottomPadding;
    const width = this.elMapViewport.clientWidth || window.innerWidth || 390;
    const centerX = width * 0.5;
    const amplitude = Math.min(80, Math.min(width, 480) * 0.19);

    this.elMapWorld.style.height = `${totalHeight}px`;
    this.elMapSvg.setAttribute('viewBox', `0 0 ${width} ${totalHeight}`);
    this.elMapIslands.innerHTML = '';
    this.elMapNodes.innerHTML = '';

    const coords: { lvl: number; x: number; y: number }[] = [];
    for (let lvl = 1; lvl <= TOTAL_MAP_LEVELS; lvl++) {
      const x = centerX + Math.sin((lvl - 1) * 0.72) * amplitude;
      const y = totalHeight - bottomPadding - (lvl - 1) * stepY;
      coords.push({ lvl, x, y });
    }

    // 0. Bölge temalarına göre dikey deniz arka planı geçişleri (Yukarıdan aşağıya: 100->90, 89->71, 70->51, 50->31, 30->1)
    const boundaryPct = (lowLvl: number, highLvl: number): number => {
      const yMid = (coords[lowLvl - 1].y + coords[highLvl - 1].y) * 0.5;
      return Math.max(0, Math.min(100, (yMid / totalHeight) * 100));
    };
    const p90 = boundaryPct(89, 90);
    const p71 = boundaryPct(70, 71);
    const p51 = boundaryPct(50, 51);
    const p31 = boundaryPct(30, 31);

    const tArctic = REGION_THEMES[0];
    const tEmerald = REGION_THEMES[1];
    const tAmethyst = REGION_THEMES[2];
    const tCrimson = REGION_THEMES[3];
    const tGolden = REGION_THEMES[4];

    this.elMapWorld.style.background = `linear-gradient(180deg,
      ${tGolden.mapSeaBottom} 0%,
      ${tGolden.mapSeaTop} ${(p90 - 1.2).toFixed(2)}%,
      ${tCrimson.mapSeaBottom} ${(p90 + 1.2).toFixed(2)}%,
      ${tCrimson.mapSeaTop} ${(p71 - 1.2).toFixed(2)}%,
      ${tAmethyst.mapSeaBottom} ${(p71 + 1.2).toFixed(2)}%,
      ${tAmethyst.mapSeaTop} ${(p51 - 1.2).toFixed(2)}%,
      ${tEmerald.mapSeaBottom} ${(p51 + 1.2).toFixed(2)}%,
      ${tEmerald.mapSeaTop} ${(p31 - 1.2).toFixed(2)}%,
      ${tArctic.mapSeaBottom} ${(p31 + 1.2).toFixed(2)}%,
      ${tArctic.mapSeaTop} 100%
    )`;

    // 1. Arka plan deniz akıntıları ve bölge rengine duyarlı noktalı rota çizgisi (SVG)
    let svgHtml = '';
    for (let w = 140; w < totalHeight; w += 220) {
      svgHtml += `<path d="M 0 ${w} Q ${width * 0.35} ${w - 22}, ${width * 0.7} ${w + 8} T ${width} ${w - 6}" fill="none" stroke="rgba(255,255,255,0.09)" stroke-width="3" />`;
    }

    for (let i = 0; i < coords.length - 1; i++) {
      const a = coords[i];
      const b = coords[i + 1];
      const segTheme = getThemeForLevel(b.lvl);
      const isPathUnlocked = b.lvl <= maxUnlocked;
      const midY = (a.y + b.y) * 0.5;
      const stroke = isPathUnlocked
        ? segTheme.mapPathUnlocked
        : segTheme.mapPathLocked;
      svgHtml += `<path d="M ${a.x} ${a.y + 18} C ${a.x} ${midY}, ${b.x} ${midY}, ${b.x} ${b.y + 18}" fill="none" stroke="${stroke}" stroke-width="5" stroke-dasharray="10 9" stroke-linecap="round"/>`;
    }
    this.elMapSvg.innerHTML = svgHtml;

    // 2. Bölge Sınırlarında Tema Başlığı Kapıları (31, 51, 71, 90)
    for (const theme of REGION_THEMES) {
      if (theme.startLevel <= 1) continue;
      const prevNode = coords[theme.startLevel - 2];
      const startNode = coords[theme.startLevel - 1];
      const gateY = (prevNode.y + startNode.y) * 0.5 + 14;
      const bannerEl = document.createElement('div');
      bannerEl.className = 'map-zone-banner';
      bannerEl.style.top = `${gateY}px`;
      bannerEl.style.borderColor = theme.mapBannerAccent;
      bannerEl.style.color = theme.mapBannerAccent;
      const icon = theme.id === 'golden' ? '👑' : '✦';
      bannerEl.textContent = `${icon} ${theme.name.toUpperCase()} (${theme.rangeLabel}) ${icon}`;
      this.elMapIslands.appendChild(bannerEl);
    }

    // 3. 100 Bölüm Boyunca Her Bölgenin Kendi Temasına Uygun Dekoratif Adalar
    for (let lvl = 3, idx = 0; lvl <= TOTAL_MAP_LEVELS - 2; lvl += 5, idx++) {
      const node = coords[lvl - 1];
      const islandTheme = getThemeForLevel(lvl);
      const onLeft = node.x >= centerX;
      const islandX = onLeft
        ? Math.max(66, centerX - amplitude - 68)
        : Math.min(width - 66, centerX + amplitude + 68);
      const islandEl = document.createElement('div');
      islandEl.className = 'map-island';
      islandEl.style.left = `${islandX}px`;
      islandEl.style.top = `${node.y - 30}px`;
      islandEl.innerHTML = createThemedIslandSvg(islandTheme, idx);
      this.elMapIslands.appendChild(islandEl);
    }

    // 4. 100 Bölümün Bölge Temalı Mini Kuleleri
    for (const pt of coords) {
      const nodeTheme = getThemeForLevel(pt.lvl);
      const isUnlocked = pt.lvl <= maxUnlocked;
      const bestMult = bestMults[pt.lvl];
      const isLastReached = pt.lvl === maxUnlocked;
      const isSelectedNode = pt.lvl === this.selectedMapLevel;
      const isCurrentFrontier = isLastReached && !bestMult;
      const isCompleted = pt.lvl < maxUnlocked || Boolean(bestMult);

      const nodeEl = document.createElement('div');
      const stateClass = isCurrentFrontier
        ? 'state-current'
        : isCompleted
          ? 'state-completed'
          : 'state-locked';
      const ballClass = isSelectedNode ? 'has-bouncing-ball' : '';
      nodeEl.className = `map-tower-node theme-${nodeTheme.id} ${stateClass} ${ballClass} ${isUnlocked ? 'unlocked' : ''}`;
      nodeEl.style.left = `${pt.x}px`;
      nodeEl.style.top = `${pt.y}px`;

      const multHtml = bestMult
        ? `<span class="map-best-mult">${bestMult}x</span>`
        : '';
      const labelHtml = isUnlocked ? `${pt.lvl}` : `🔒 ${pt.lvl}`;
      const wideNumClass = pt.lvl >= 100 ? 'num-wide' : '';

      nodeEl.innerHTML = `
        <div class="map-disc">
          ${multHtml}
          <span class="map-disc-num ${wideNumClass}">${labelHtml}</span>
        </div>
        <div class="map-shaft">
          <span class="map-ledge ledge-1"></span>
          <span class="map-ledge ledge-2"></span>
          <span class="map-ledge ledge-3"></span>
        </div>
        <div class="map-water-ripple"></div>
      `;

      // Seçili bölümün yuvarlak alanı içine oyuncunun aktif 3B topunu yerleştirip zıplat
      if (isSelectedNode) {
        const discEl = nodeEl.querySelector<HTMLElement>('.map-disc');
        if (discEl) {
          this.mapBallPreview.attachToDisc(discEl, this.skinStore.getActiveSkin());
        }
      }

      if (isUnlocked) {
        nodeEl.addEventListener('click', () => {
          if (this.mapDragMoved) return;
          // İlk tıklamada topu bu bölümün üzerine taşıyıp zıplat; aynı bölüme 2. tıklamada oyunu başlat
          if (this.selectedMapLevel !== pt.lvl) {
            this.selectMapLevelNode(pt.lvl, nodeEl);
            return;
          }
          this.closeMap();
          this.onSelectLevelFromMap(pt.lvl);
        });
      }

      this.elMapNodes.appendChild(nodeEl);
    }
  }

  private selectMapLevelNode(levelNumber: number, targetNodeEl: HTMLElement): void {
    this.selectedMapLevel = levelNumber;

    const prevNodes = this.elMapNodes.querySelectorAll<HTMLElement>(
      '.map-tower-node.has-bouncing-ball'
    );
    prevNodes.forEach((n) => n.classList.remove('has-bouncing-ball'));

    targetNodeEl.classList.add('has-bouncing-ball');
    const discEl = targetNodeEl.querySelector<HTMLElement>('.map-disc');
    if (discEl) {
      this.mapBallPreview.attachToDisc(discEl, this.skinStore.getActiveSkin());
    }

    this.elMapPlayText.textContent = `BÖLÜM ${levelNumber} OYNA`;
    this.onPreviewLevelFromMap();
  }

  // ==========================================================================
  // MAĞAZA, DURAKLATMA VE OYUN ARAYÜZÜ
  // ==========================================================================

  public openShop(): void {
    this.renderShopItems();
    this.elShopModal.classList.remove('hidden');
    this.onShopToggle(true);
  }

  public closeShop(): void {
    this.elShopModal.classList.add('hidden');
    this.onShopToggle(false);
  }

  public openPause(): void {
    this.elPauseModal.classList.remove('hidden');
    this.onPauseToggle(true);
  }

  public closePause(): void {
    this.elPauseModal.classList.add('hidden');
    this.onPauseToggle(false);
  }

  private renderShopItems(): void {
    const balance = this.skinStore.getCrystals();
    const activeId = this.skinStore.getActiveSkin().id;
    this.elShopCrystals.textContent = String(balance);
    this.elShopList.innerHTML = '';

    const renderSkinRow = (skin: BallSkin): void => {
      const unlocked = this.skinStore.isUnlocked(skin.id);
      const isEquipped = skin.id === activeId;
      const canAfford = balance >= skin.cost;

      const row = document.createElement('div');
      row.className = isEquipped ? 'skin-item active-skin' : 'skin-item';

      const left = document.createElement('div');
      left.className = 'skin-left';

      const orb = document.createElement('div');
      orb.className = 'skin-orb';
      orb.style.background = skin.previewGradient;
      if (skin.emoji) {
        orb.textContent = skin.emoji;
        if (!unlocked) orb.classList.add('orb-locked');
      }

      const meta = document.createElement('div');
      meta.className = 'skin-meta';

      const nameEl = document.createElement('span');
      nameEl.className = 'skin-name';
      nameEl.textContent = skin.name;

      const descEl = document.createElement('span');
      descEl.className = 'skin-desc';
      descEl.textContent = skin.description;

      meta.append(nameEl, descEl);
      left.append(orb, meta);

      const btn = document.createElement('button');
      btn.type = 'button';

      if (isEquipped) {
        btn.className = 'skin-action-btn skin-btn-equipped';
        btn.textContent = 'Seçili';
      } else if (unlocked) {
        btn.className = 'skin-action-btn skin-btn-select';
        btn.textContent = 'Seç';
        btn.addEventListener('click', () => {
          this.skinStore.selectOrBuySkin(skin.id);
          this.mapBallPreview.setSkin(this.skinStore.getActiveSkin());
          this.onSkinChanged();
          this.renderShopItems();
        });
      } else if (skin.kind === 'figure') {
        btn.className = 'skin-action-btn skin-btn-key';
        btn.textContent = '🔑 Anahtarla';
        btn.disabled = true;
      } else if (canAfford) {
        btn.className = 'skin-action-btn skin-btn-buy';
        btn.textContent = `◆ ${skin.cost} Aç`;
        btn.addEventListener('click', () => {
          const res = this.skinStore.selectOrBuySkin(skin.id);
          if (res.success) {
            this.updateCrystals(this.skinStore.getCrystals());
            this.mapBallPreview.setSkin(this.skinStore.getActiveSkin());
            this.onSkinChanged();
            this.renderShopItems();
          }
        });
      } else {
        btn.className = 'skin-action-btn skin-btn-locked';
        btn.textContent = `◆ ${skin.cost}`;
      }

      row.append(left, btn);
      this.elShopList.appendChild(row);
    };

    const addSectionTitle = (title: string, rightHtml = ''): void => {
      const el = document.createElement('div');
      el.className = 'shop-section-title';
      el.innerHTML = `<span>${title}</span>${rightHtml}`;
      this.elShopList.appendChild(el);
    };

    addSectionTitle('RENKLİ KÜRELER · KRİSTAL ◆');
    for (const skin of COLOR_SKINS) renderSkinRow(skin);

    const keys = this.skinStore.getKeys();
    const lockedCount = this.skinStore.countLockedFigures();
    addSectionTitle(
      `ÖZEL FİGÜRLER · 🔑 ANAHTARLA (${FIGURE_SKINS.length - lockedCount}/${FIGURE_SKINS.length})`,
      `<span class="shop-key-progress">🔑 ${keys}/${KEYS_PER_REWARD}</span>`
    );
    for (const skin of FIGURE_SKINS) renderSkinRow(skin);
  }

  public isRewardOpen(): boolean {
    return !this.elRewardModal.classList.contains('hidden');
  }

  private closeReward(): void {
    this.elRewardModal.classList.add('hidden');
    this.pendingRewardSkinId = null;
    this.onRewardToggle(false);
  }

  /** 3 anahtar tamamlanınca açılan yeni figür küre (veya hepsi açıksa bonus kristal) ekranı */
  public showSkinReward(skin: BallSkin | null, bonusCrystals: number): void {
    if (skin) {
      this.pendingRewardSkinId = skin.id;
      this.elRewardTag.textContent = `${KEYS_PER_REWARD} ANAHTAR TAMAM! YENİ KÜRE AÇILDI`;
      this.elRewardEmoji.textContent = skin.emoji ?? '⭐';
      this.elRewardName.textContent = skin.name;
      this.elRewardDesc.textContent = skin.description;
      this.btnRewardEquip.classList.remove('hidden');
    } else {
      this.pendingRewardSkinId = null;
      this.elRewardTag.textContent = 'TÜM FİGÜRLER AÇIK!';
      this.elRewardEmoji.textContent = '💎';
      this.elRewardName.textContent = `+${bonusCrystals} Kristal`;
      this.elRewardDesc.textContent = 'Tüm figür küreleri toplandın, bonus kristal kazandın!';
      this.btnRewardEquip.classList.add('hidden');
    }
    this.elRewardModal.classList.remove('hidden');
    this.onRewardToggle(true);
  }

  public updateKeys(keys: number, animate = true): void {
    this.elHudKeys.textContent = `${keys}/${KEYS_PER_REWARD}`;
    if (!animate) return;
    this.elKeyPill.classList.add('bump');
    if (this.keyBumpTimer !== null) {
      window.clearTimeout(this.keyBumpTimer);
    }
    this.keyBumpTimer = window.setTimeout(() => {
      this.elKeyPill.classList.remove('bump');
    }, 150);
  }

  public updateCrystals(totalCrystals: number): void {
    this.elHudCrystals.textContent = String(totalCrystals);
    this.elShopCrystals.textContent = String(totalCrystals);
    this.elMapCrystals.textContent = String(totalCrystals);
  }

  public loadHighScore(): number {
    try {
      const raw = localStorage.getItem(STORAGE_HIGH_SCORE);
      const parsed = raw ? parseInt(raw, 10) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  }

  public saveHighScore(score: number): void {
    try {
      localStorage.setItem(STORAGE_HIGH_SCORE, String(Math.floor(score)));
    } catch {
      // Yoksay
    }
  }

  public loadMuted(): boolean {
    try {
      return localStorage.getItem(STORAGE_MUTED) === '1';
    } catch {
      return false;
    }
  }

  public saveMuted(muted: boolean): void {
    try {
      localStorage.setItem(STORAGE_MUTED, muted ? '1' : '0');
    } catch {
      // Yoksay
    }
  }

  public updateSoundIcon(muted: boolean): void {
    this.iconSoundOn.classList.toggle('hidden', muted);
    this.iconSoundOff.classList.toggle('hidden', !muted);
  }

  public hideDragHint(): void {
    if (this.hintHidden) return;
    this.hintHidden = true;
    this.elDragHint.classList.add('fade-out');
  }

  public updateHUD(score: number, highScore: number, level: number): void {
    this.elScore.textContent = String(score);
    this.elBest.textContent = String(highScore);
    this.elLevel.textContent = `${level}/${TOTAL_MAP_LEVELS}`;
    this.elProgCur.textContent = String(level);
    this.elProgNext.textContent =
      level >= TOTAL_MAP_LEVELS ? '★' : String(level + 1);
  }

  public updateFloorsDescended(
    levelDescended: number,
    levelTotal: number,
    runTotalDescended: number,
    animate = true
  ): void {
    if (runTotalDescended > levelDescended) {
      this.elHudFloors.textContent = `${levelDescended} / ${levelTotal} (Top. ${runTotalDescended})`;
    } else {
      this.elHudFloors.textContent = `${levelDescended} / ${levelTotal}`;
    }

    if (animate && levelDescended > 0) {
      this.elDescentPill.classList.add('bump');
      if (this.floorBumpTimer !== null) {
        window.clearTimeout(this.floorBumpTimer);
      }
      this.floorBumpTimer = window.setTimeout(() => {
        this.elDescentPill.classList.remove('bump');
      }, 110);
    }
  }

  public updateEffectStatuses(effects: {
    drillFloors: number;
    hasShield: boolean;
    slowTimeLeft: number;
    magnetTimeLeft: number;
  }): void {
    if (effects.drillFloors > 0) {
      this.elDrillBadge.textContent = `ÇIĞ DALIŞI · ${effects.drillFloors} KAT`;
      this.elDrillBadge.classList.remove('hidden');
    } else {
      this.elDrillBadge.classList.add('hidden');
    }

    this.elShieldBadge.classList.toggle('hidden', !effects.hasShield);

    if (effects.slowTimeLeft > 0.05) {
      this.elSlowBadge.textContent = `BUZ ZAMANI · ${effects.slowTimeLeft.toFixed(1)}s`;
      this.elSlowBadge.classList.remove('hidden');
    } else {
      this.elSlowBadge.classList.add('hidden');
    }

    if (effects.magnetTimeLeft > 0.05) {
      this.elMagnetBadge.textContent = `MIKNATIS · ${effects.magnetTimeLeft.toFixed(1)}s`;
      this.elMagnetBadge.classList.remove('hidden');
    } else {
      this.elMagnetBadge.classList.add('hidden');
    }
  }

  public bumpScore(): void {
    this.elScore.classList.add('bump');
    if (this.bumpTimer !== null) {
      window.clearTimeout(this.bumpTimer);
    }
    this.bumpTimer = window.setTimeout(() => {
      this.elScore.classList.remove('bump');
    }, 110);
  }

  public updateProgress(ratio: number): void {
    const pct = Math.max(0, Math.min(100, ratio * 100));
    this.elProgFill.style.width = `${pct.toFixed(1)}%`;
  }

  public updateBonusStageBadge(active: boolean, currentMult: BonusMultiplier): void {
    if (!active) {
      this.elBonusStageBadge.classList.add('hidden');
      return;
    }
    this.elBonusStageBadge.textContent =
      currentMult >= MAX_BONUS_MULTIPLIER
        ? `FİNAL KULESİ · ${MAX_BONUS_MULTIPLIER}x EFSANEVİ!`
        : `FİNAL KULESİ · ${currentMult}x → ${currentMult + 1}x`;
    this.elBonusStageBadge.classList.remove('hidden');
  }

  public updateStreak(streak: number, form: StreakForm): void {
    this.elStreakMeter.classList.toggle('charged', form === 1);
    this.elStreakMeter.classList.toggle('form-2', form === 2);
    this.elStreakMeter.classList.toggle('form-3', form === 3);

    if (form === 0) {
      this.elStreakPips.forEach((pip, idx) => {
        pip.classList.toggle('active', streak >= idx + 1);
      });
      this.elStreakLabel.textContent = 'BUZ KIRAN';
    } else if (form === 1) {
      this.elStreakPips.forEach((pip, idx) => {
        pip.classList.toggle('active', idx === 0);
      });
      this.elStreakLabel.textContent = `1. FORM: BUZ KIRAN ×${streak}`;
    } else if (form === 2) {
      this.elStreakPips.forEach((pip, idx) => {
        pip.classList.toggle('active', idx <= 1);
      });
      this.elStreakLabel.textContent = `2. FORM: FIRTINA ×${streak}`;
    } else {
      this.elStreakPips.forEach((pip) => {
        pip.classList.add('active');
      });
      this.elStreakLabel.textContent = `3. FORM: SÜPERNOVA ×${streak}`;
    }
  }

  public spawnPopup(
    text: string,
    style: boolean | 'normal' | 'smash' | 'form2' | 'form3' = false
  ): void {
    const item = document.createElement('div');
    if (style === 'form3') {
      item.className = 'floating-popup form3';
    } else if (style === 'form2') {
      item.className = 'floating-popup form2';
    } else if (style === true || style === 'smash') {
      item.className = 'floating-popup smash';
    } else {
      item.className = 'floating-popup';
    }
    item.textContent = text;
    this.elPopupLayer.appendChild(item);

    while (this.elPopupLayer.children.length > 4) {
      this.elPopupLayer.removeChild(this.elPopupLayer.firstChild!);
    }

    window.setTimeout(() => {
      if (item.parentNode === this.elPopupLayer) {
        this.elPopupLayer.removeChild(item);
      }
    }, 880);
  }

  public showGameOver(
    score: number,
    highScore: number,
    runFloorsDescended: number,
    level: number,
    isNewRecord: boolean
  ): void {
    this.elGoScore.textContent = String(score);
    this.elGoBest.textContent = String(highScore);
    this.elGoFloors.textContent = String(runFloorsDescended);
    this.elGoLevel.textContent = `${level}/${TOTAL_MAP_LEVELS}`;
    this.elGoRecord.classList.toggle('hidden', !isNewRecord);
    this.elGameOverModal.classList.remove('hidden');
  }

  private cancelTallyAnimation(): void {
    if (this.tallyDelayTimer !== null) {
      window.clearTimeout(this.tallyDelayTimer);
      this.tallyDelayTimer = null;
    }
    if (this.tallyRafId !== null) {
      window.cancelAnimationFrame(this.tallyRafId);
      this.tallyRafId = null;
    }
    this.elLcMultRow.classList.remove('calculating');
  }

  public showLevelComplete(params: {
    level: number;
    baseScore: number;
    multiplier: BonusMultiplier;
    bonusCrystals: number;
    totalBeforeMult: number;
    totalAfterMult: number;
    highBeforeMult: number;
    highAfterMult: number;
    runFloorsDescended: number;
  }): void {
    this.cancelTallyAnimation();

    const {
      level,
      baseScore,
      multiplier,
      bonusCrystals,
      totalBeforeMult,
      totalAfterMult,
      highBeforeMult,
      highAfterMult,
      runFloorsDescended
    } = params;

    const levelFinalScore = baseScore * multiplier;
    const extraAdded = levelFinalScore - baseScore;

    this.elLcTitle.textContent =
      level >= TOTAL_MAP_LEVELS
        ? `${TOTAL_MAP_LEVELS}. Bölüm Finali Tamamlandı!`
        : `Bölüm ${level} Tamamlandı!`;
    this.btnNextLevel.textContent =
      level >= TOTAL_MAP_LEVELS
        ? `Haritaya Dön (${TOTAL_MAP_LEVELS}/${TOTAL_MAP_LEVELS} ★)`
        : `Bölüm ${level + 1}'e Geç`;
    this.elLcCrystalBanner.textContent = `+${bonusCrystals} ◆ Kutup Kristali Kazanıldı`;

    this.elLcBaseScore.textContent = String(baseScore);
    this.elLcMultBadge.textContent = `×${multiplier}`;
    this.elLcFinalRow.classList.remove('done-pop');
    this.elLcMultRow.classList.remove('calculating');

    this.elLcFormula.textContent =
      multiplier > 1 ? 'Temel skor hazır...' : `${baseScore} × 1 = ${baseScore}`;
    this.elLcFinalScore.textContent = String(baseScore);

    this.elLcScore.textContent = String(totalBeforeMult);
    this.elLcFloors.textContent = String(runFloorsDescended);
    this.elLcBest.textContent = String(highBeforeMult);
    this.elScore.textContent = String(totalBeforeMult);
    this.elBest.textContent = String(highBeforeMult);

    this.elLevelClearModal.classList.remove('hidden');

    this.tallyDelayTimer = window.setTimeout(() => {
      this.tallyDelayTimer = null;

      if (multiplier <= 1 || extraAdded <= 0) {
        this.elLcFormula.textContent = `${baseScore} × 1 = ${levelFinalScore}`;
        this.elLcFinalScore.textContent = String(levelFinalScore);
        this.elLcScore.textContent = String(totalAfterMult);
        this.elLcBest.textContent = String(highAfterMult);
        this.elScore.textContent = String(totalAfterMult);
        this.elBest.textContent = String(highAfterMult);
        this.elLcFinalRow.classList.add('done-pop');
        this.onTallyFinish();
        return;
      }

      this.elLcMultRow.classList.add('calculating');
      this.elLcFormula.textContent = `${baseScore} × ${multiplier} hesaplanıyor...`;

      const durationMs = Math.min(2850, 1450 + multiplier * 75);
      const startTime = performance.now();
      let lastTickTime = 0;

      const step = (now: number): void => {
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / durationMs);
        const eased = 1 - Math.pow(1 - t, 2.5);

        const currentAdded = Math.round(extraAdded * eased);
        const curLevelScore = baseScore + currentAdded;
        const curTotalScore = totalBeforeMult + currentAdded;
        const curBestScore = Math.max(highBeforeMult, curTotalScore);

        this.elLcFinalScore.textContent = String(curLevelScore);
        this.elLcScore.textContent = String(curTotalScore);
        this.elLcBest.textContent = String(curBestScore);
        this.elScore.textContent = String(curTotalScore);
        this.elBest.textContent = String(curBestScore);

        if (now - lastTickTime >= 68 && t < 0.99) {
          lastTickTime = now;
          this.onTallyTick(t);
        }

        if (t < 1) {
          this.tallyRafId = window.requestAnimationFrame(step);
        } else {
          this.tallyRafId = null;
          this.elLcMultRow.classList.remove('calculating');
          this.elLcFinalScore.textContent = String(levelFinalScore);
          this.elLcFormula.textContent = `${baseScore} × ${multiplier} = ${levelFinalScore}`;
          this.elLcScore.textContent = String(totalAfterMult);
          this.elLcBest.textContent = String(highAfterMult);
          this.elScore.textContent = String(totalAfterMult);
          this.elBest.textContent = String(highAfterMult);
          this.elLcFinalRow.classList.add('done-pop');
          this.onTallyFinish();
        }
      };

      this.tallyRafId = window.requestAnimationFrame(step);
    }, 720);
  }

  public hideModals(): void {
    this.cancelTallyAnimation();
    this.elGameOverModal.classList.add('hidden');
    this.elLevelClearModal.classList.add('hidden');
    this.elShopModal.classList.add('hidden');
    this.elPauseModal.classList.add('hidden');
  }
}
