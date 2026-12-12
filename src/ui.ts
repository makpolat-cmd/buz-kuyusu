import { BALL_SKINS, SkinStore } from './skins';

const STORAGE_HIGH_SCORE = 'buz_kuyusu_en_yuksek_skor';
const STORAGE_LEVEL = 'buz_kuyusu_bolum';
const STORAGE_MUTED = 'buz_kuyusu_ses_kapali';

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
  private elShieldBadge: HTMLElement;
  private elSlowBadge: HTMLElement;
  private elMagnetBadge: HTMLElement;

  private elStreakMeter: HTMLElement;
  private elStreakLabel: HTMLElement;
  private elStreakPips: HTMLElement[];
  private elPopupLayer: HTMLElement;
  private elDragHint: HTMLElement;

  private elShopModal: HTMLElement;
  private elShopCrystals: HTMLElement;
  private elShopList: HTMLElement;
  private btnShop: HTMLButtonElement;
  private btnCloseShop: HTMLButtonElement;

  private elGameOverModal: HTMLElement;
  private elGoScore: HTMLElement;
  private elGoBest: HTMLElement;
  private elGoFloors: HTMLElement;
  private elGoLevel: HTMLElement;
  private elGoRecord: HTMLElement;
  private btnRetry: HTMLButtonElement;

  private elLevelClearModal: HTMLElement;
  private elLcTitle: HTMLElement;
  private elLcMultBanner: HTMLElement;
  private elLcScore: HTMLElement;
  private elLcFloors: HTMLElement;
  private elLcBest: HTMLElement;
  private btnNextLevel: HTMLButtonElement;

  private btnSound: HTMLButtonElement;
  private iconSoundOn: HTMLElement;
  private iconSoundOff: HTMLElement;

  private skinStore: SkinStore;
  private onSkinChanged: () => void;
  private onShopToggle: (open: boolean) => void;

  private hintHidden = false;
  private bumpTimer: number | null = null;
  private floorBumpTimer: number | null = null;

  constructor(
    skinStore: SkinStore,
    callbacks: {
      onRetry: () => void;
      onNextLevel: () => void;
      onToggleMute: () => boolean;
      onSkinChanged: () => void;
      onShopToggle: (open: boolean) => void;
    }
  ) {
    this.skinStore = skinStore;
    this.onSkinChanged = callbacks.onSkinChanged;
    this.onShopToggle = callbacks.onShopToggle;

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
    this.elShieldBadge = this.mustGet('shield-badge');
    this.elSlowBadge = this.mustGet('slow-badge');
    this.elMagnetBadge = this.mustGet('magnet-badge');

    this.elStreakMeter = this.mustGet('streak-meter');
    this.elStreakLabel = this.mustGet('streak-label');
    this.elStreakPips = Array.from(
      this.elStreakMeter.querySelectorAll<HTMLElement>('.streak-pip')
    );
    this.elPopupLayer = this.mustGet('popup-layer');
    this.elDragHint = this.mustGet('drag-hint');

    this.elShopModal = this.mustGet('shop-modal');
    this.elShopCrystals = this.mustGet('shop-crystals');
    this.elShopList = this.mustGet('shop-list');
    this.btnShop = this.mustGet('btn-shop') as HTMLButtonElement;
    this.btnCloseShop = this.mustGet('btn-close-shop') as HTMLButtonElement;

    this.elGameOverModal = this.mustGet('gameover-modal');
    this.elGoScore = this.mustGet('go-score');
    this.elGoBest = this.mustGet('go-best');
    this.elGoFloors = this.mustGet('go-floors');
    this.elGoLevel = this.mustGet('go-level');
    this.elGoRecord = this.mustGet('gameover-record');
    this.btnRetry = this.mustGet('btn-retry') as HTMLButtonElement;

    this.elLevelClearModal = this.mustGet('levelclear-modal');
    this.elLcTitle = this.mustGet('lc-title');
    this.elLcMultBanner = this.mustGet('lc-mult-banner');
    this.elLcScore = this.mustGet('lc-score');
    this.elLcFloors = this.mustGet('lc-floors');
    this.elLcBest = this.mustGet('lc-best');
    this.btnNextLevel = this.mustGet('btn-next-level') as HTMLButtonElement;

    this.btnSound = this.mustGet('btn-sound') as HTMLButtonElement;
    this.iconSoundOn = this.mustGet('icon-sound-on');
    this.iconSoundOff = this.mustGet('icon-sound-off');

    this.btnRetry.addEventListener('click', () => callbacks.onRetry());
    this.btnNextLevel.addEventListener('click', () => callbacks.onNextLevel());

    this.btnShop.addEventListener('click', () => {
      // Oyun Bitti veya Bölüm Tamamlandı açıkken üst üste binmesin
      if (
        !this.elGameOverModal.classList.contains('hidden') ||
        !this.elLevelClearModal.classList.contains('hidden')
      ) {
        return;
      }
      this.openShop();
    });

    this.btnCloseShop.addEventListener('click', () => {
      this.closeShop();
    });

    this.btnSound.addEventListener('click', () => {
      const muted = callbacks.onToggleMute();
      this.saveMuted(muted);
      this.updateSoundIcon(muted);
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.elShopModal.classList.contains('hidden')) {
        e.preventDefault();
        this.closeShop();
        return;
      }
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (!this.elShopModal.classList.contains('hidden')) {
        e.preventDefault();
        this.closeShop();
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

  public isShopOpen(): boolean {
    return !this.elShopModal.classList.contains('hidden');
  }

  public openShop(): void {
    this.renderShopItems();
    this.elShopModal.classList.remove('hidden');
    this.onShopToggle(true);
  }

  public closeShop(): void {
    this.elShopModal.classList.add('hidden');
    this.onShopToggle(false);
  }

  private renderShopItems(): void {
    const balance = this.skinStore.getCrystals();
    const activeId = this.skinStore.getActiveSkin().id;
    this.elShopCrystals.textContent = String(balance);
    this.elShopList.innerHTML = '';

    for (const skin of BALL_SKINS) {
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
          this.onSkinChanged();
          this.renderShopItems();
        });
      } else if (canAfford) {
        btn.className = 'skin-action-btn skin-btn-buy';
        btn.textContent = `◆ ${skin.cost} Aç`;
        btn.addEventListener('click', () => {
          const res = this.skinStore.selectOrBuySkin(skin.id);
          if (res.success) {
            this.updateCrystals(this.skinStore.getCrystals());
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
    }
  }

  public updateCrystals(totalCrystals: number): void {
    this.elHudCrystals.textContent = String(totalCrystals);
    this.elShopCrystals.textContent = String(totalCrystals);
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

  public loadSavedLevel(): number {
    try {
      const raw = localStorage.getItem(STORAGE_LEVEL);
      const parsed = raw ? parseInt(raw, 10) : 1;
      return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
    } catch {
      return 1;
    }
  }

  public saveLevel(level: number): void {
    try {
      localStorage.setItem(STORAGE_LEVEL, String(Math.max(1, Math.floor(level))));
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
    this.elLevel.textContent = String(level);
    this.elProgCur.textContent = String(level);
    this.elProgNext.textContent = String(level + 1);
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

  public updateStreak(streak: number): void {
    const charged = streak >= 3;
    this.elStreakMeter.classList.toggle('charged', charged);
    this.elStreakPips.forEach((pip, idx) => {
      pip.classList.toggle('active', streak >= idx + 1);
    });
    this.elStreakLabel.textContent = charged
      ? streak > 3
        ? `BUZ KIRAN ×${streak}`
        : 'BUZ KIRAN HAZIR!'
      : 'BUZ KIRAN';
  }

  public spawnPopup(text: string, isSmash = false): void {
    const item = document.createElement('div');
    item.className = isSmash ? 'floating-popup smash' : 'floating-popup';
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
    this.elGoLevel.textContent = String(level);
    this.elGoRecord.classList.toggle('hidden', !isNewRecord);
    this.elGameOverModal.classList.remove('hidden');
  }

  public showLevelComplete(
    level: number,
    multiplier: 2 | 3 | 5,
    bonusCrystals: number,
    score: number,
    runFloorsDescended: number,
    highScore: number
  ): void {
    this.elLcTitle.textContent = `Bölüm ${level} Tamamlandı!`;
    this.elLcMultBanner.textContent = `${multiplier}x ÇARPAN ÖDÜLÜ! (+${bonusCrystals} ◆ Kristal)`;
    this.elLcScore.textContent = String(score);
    this.elLcFloors.textContent = String(runFloorsDescended);
    this.elLcBest.textContent = String(highScore);
    this.elLevelClearModal.classList.remove('hidden');
  }

  public hideModals(): void {
    this.elGameOverModal.classList.add('hidden');
    this.elLevelClearModal.classList.add('hidden');
    this.elShopModal.classList.add('hidden');
  }
}
