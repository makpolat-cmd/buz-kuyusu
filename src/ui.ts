import { BALL_SKINS, SkinStore } from './skins';
import { BonusMultiplier, MAX_BONUS_MULTIPLIER, StreakForm } from './types';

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
  private elBonusStageBadge: HTMLElement;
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

  private elPauseModal: HTMLElement;
  private btnPause: HTMLButtonElement;
  private btnResume: HTMLButtonElement;
  private btnPauseRestart: HTMLButtonElement;

  private elGameOverModal: HTMLElement;
  private elGoScore: HTMLElement;
  private elGoBest: HTMLElement;
  private elGoFloors: HTMLElement;
  private elGoLevel: HTMLElement;
  private elGoRecord: HTMLElement;
  private btnRetry: HTMLButtonElement;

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

  private btnSound: HTMLButtonElement;
  private iconSoundOn: HTMLElement;
  private iconSoundOff: HTMLElement;

  private skinStore: SkinStore;
  private onSkinChanged: () => void;
  private onShopToggle: (open: boolean) => void;
  private onPauseToggle: (paused: boolean) => void;
  private onTallyTick: (progress: number) => void;
  private onTallyFinish: () => void;

  private hintHidden = false;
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
      onTallyTick: (progress: number) => void;
      onTallyFinish: () => void;
    }
  ) {
    this.skinStore = skinStore;
    this.onSkinChanged = callbacks.onSkinChanged;
    this.onShopToggle = callbacks.onShopToggle;
    this.onPauseToggle = callbacks.onPauseToggle;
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

    this.elPauseModal = this.mustGet('pause-modal');
    this.btnPause = this.mustGet('btn-pause') as HTMLButtonElement;
    this.btnResume = this.mustGet('btn-resume') as HTMLButtonElement;
    this.btnPauseRestart = this.mustGet('btn-pause-restart') as HTMLButtonElement;

    this.elGameOverModal = this.mustGet('gameover-modal');
    this.elGoScore = this.mustGet('go-score');
    this.elGoBest = this.mustGet('go-best');
    this.elGoFloors = this.mustGet('go-floors');
    this.elGoLevel = this.mustGet('go-level');
    this.elGoRecord = this.mustGet('gameover-record');
    this.btnRetry = this.mustGet('btn-retry') as HTMLButtonElement;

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

    this.btnSound = this.mustGet('btn-sound') as HTMLButtonElement;
    this.iconSoundOn = this.mustGet('icon-sound-on');
    this.iconSoundOff = this.mustGet('icon-sound-off');

    this.btnRetry.addEventListener('click', () => callbacks.onRetry());
    this.btnNextLevel.addEventListener('click', () => callbacks.onNextLevel());

    this.btnShop.addEventListener('click', () => {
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
      if (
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
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (!this.elShopModal.classList.contains('hidden') && e.key === 'Escape') {
          e.preventDefault();
          this.closeShop();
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
      if (!this.elPauseModal.classList.contains('hidden')) {
        e.preventDefault();
        this.closePause();
      } else if (!this.elShopModal.classList.contains('hidden')) {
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

    // 3 pip: Form 0'da 1-2-3 kat ilerlemesini, Form 1-2-3'te ise aktif evrim kademesini gösterir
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
    this.elGoLevel.textContent = String(level);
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

    this.elLcTitle.textContent = `Bölüm ${level} Tamamlandı!`;
    this.elLcCrystalBanner.textContent = `+${bonusCrystals} ◆ Kutup Kristali Kazanıldı`;

    // 1. Aşama: Önce kazanılan Temel Skoru ve Çarpanı net biçimde göster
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

    // 2. Aşama: Kısa bir beklemeden sonra yavaşça çarpan hesaplamasını başlat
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

      // Çarpan büyüdükçe sayım süresi de tatlı bir biçimde uzar (en fazla ~2.85s)
      const durationMs = Math.min(2850, 1450 + multiplier * 75);
      const startTime = performance.now();
      let lastTickTime = 0;

      const step = (now: number): void => {
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / durationMs);
        // Yumuşak başlayıp sona doğru tane tane yavaşlayan eğri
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
