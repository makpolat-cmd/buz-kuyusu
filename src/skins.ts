export interface BallSkin {
  id: string;
  name: string;
  description: string;
  cost: number; // Kristal fiyatı (renkli küreler). Figürlerde 0: anahtarla açılır.
  kind: 'color' | 'figure';
  emoji?: string;
  baseColor: string;
  emissiveColor: string;
  trailColor: string;
  previewGradient: string;
}

export const KEYS_PER_REWARD = 3;
const FALLBACK_CRYSTAL_BONUS = 15;

export const COLOR_SKINS: BallSkin[] = [
  {
    id: 'snow',
    name: 'Kar Küresi',
    description: 'Saf kutup karından klasik küre',
    cost: 0,
    kind: 'color',
    baseColor: '#f5fcff',
    emissiveColor: '#5ce1e6',
    trailColor: '#e0f7ff',
    previewGradient: 'radial-gradient(circle at 32% 30%, #ffffff, #7dd3fc 70%, #0284c7)'
  },
  {
    id: 'aurora',
    name: 'Kutup Yıldızı',
    description: 'Zümrüt kutup ışığı parıltılı küre',
    cost: 20,
    kind: 'color',
    baseColor: '#a7f3d0',
    emissiveColor: '#10b981',
    trailColor: '#2df8c5',
    previewGradient: 'radial-gradient(circle at 32% 30%, #ecfdf5, #2df8c5 65%, #047857)'
  },
  {
    id: 'nebula',
    name: 'Gece Fırtınası',
    description: 'Mor şimşek ve kutup gecesi enerjisi',
    cost: 45,
    kind: 'color',
    baseColor: '#e9d5ff',
    emissiveColor: '#9333ea',
    trailColor: '#c084fc',
    previewGradient: 'radial-gradient(circle at 32% 30%, #faf5ff, #c084fc 65%, #581c87)'
  },
  {
    id: 'frostfire',
    name: 'Mavi Alev',
    description: 'Derin buzul mavisi plazma çekirdeği',
    cost: 80,
    kind: 'color',
    baseColor: '#bae6fd',
    emissiveColor: '#0284c7',
    trailColor: '#38bdf8',
    previewGradient: 'radial-gradient(circle at 32% 30%, #e0f2fe, #38bdf8 60%, #1e3a8a)'
  },
  {
    id: 'solaris',
    name: 'Kutup Güneşi',
    description: 'Gece yarısı güneşi gibi altın parıltı',
    cost: 125,
    kind: 'color',
    baseColor: '#fef08a',
    emissiveColor: '#d97706',
    trailColor: '#fde047',
    previewGradient: 'radial-gradient(circle at 32% 30%, #fefce8, #facc15 62%, #b45309)'
  }
];

function figure(
  id: string,
  name: string,
  description: string,
  emoji: string,
  baseColor: string,
  trailColor: string,
  orbColor: string
): BallSkin {
  return {
    id,
    name,
    description,
    cost: 0,
    kind: 'figure',
    emoji,
    baseColor,
    emissiveColor: baseColor,
    trailColor,
    previewGradient: `radial-gradient(circle at 32% 30%, #ffffff, ${orbColor} 78%)`
  };
}

/** 3 anahtar topladıkça rastgele açılan 10 özel figür küre */
export const FIGURE_SKINS: BallSkin[] = [
  figure('fig_bear', 'Küçük Ayıcık', 'Yuvarlak kulaklı tatlı ayıcık', '🐻', '#a16207', '#fcd34d', '#d6a05a'),
  figure('fig_penguin', 'Penguen', 'Kutbun neşeli yürüyüşçüsü', '🐧', '#1e293b', '#bae6fd', '#94a3b8'),
  figure('fig_snowman', 'Kardan Adam', 'Şapkalı ve havuç burunlu', '⛄', '#f8fafc', '#e0f2fe', '#bfdbfe'),
  figure('fig_cat', 'Minik Kedi', 'Sivri kulaklı gri tekir', '🐱', '#9ca3af', '#fda4af', '#cbd5e1'),
  figure('fig_eiffel', 'Eyfel Kulesi', 'Paris’in demir kulesi', '🗼', '#78716c', '#fbbf24', '#d6d3d1'),
  figure('fig_rocket', 'Roket', 'Alev saçarak düşen uzay roketi', '🚀', '#ef4444', '#fb923c', '#fca5a5'),
  figure('fig_duck', 'Sarı Ördek', 'Banyonun en sevimli yıldızı', '🦆', '#fde047', '#fde047', '#fef08a'),
  figure('fig_mushroom', 'Mantar', 'Beyaz benekli kırmızı şapka', '🍄', '#dc2626', '#fca5a5', '#fecaca'),
  figure('fig_watermelon', 'Karpuz', 'Çizgili yaz meyvesi', '🍉', '#22c55e', '#4ade80', '#86efac'),
  figure('fig_owl', 'Baykuş', 'Kocaman gözlü gece kuşu', '🦉', '#92400e', '#fbbf24', '#d4a373')
];

export const BALL_SKINS: BallSkin[] = [...COLOR_SKINS, ...FIGURE_SKINS];

const STORAGE_CRYSTALS = 'buz_kuyusu_kristaller';
const STORAGE_UNLOCKED_SKINS = 'buz_kuyusu_acik_kureler';
const STORAGE_ACTIVE_SKIN = 'buz_kuyusu_secili_kure';
const STORAGE_KEYS = 'buz_kuyusu_anahtarlar';

export interface KeyCollectResult {
  keys: number;
  rewardSkin: BallSkin | null;
  bonusCrystals: number;
}

export class SkinStore {
  private crystals = 0;
  private keys = 0;
  private unlocked = new Set<string>(['snow']);
  private activeSkinId = 'snow';

  constructor() {
    this.load();
  }

  private load(): void {
    try {
      const rawCrystals = localStorage.getItem(STORAGE_CRYSTALS);
      const parsed = rawCrystals ? parseInt(rawCrystals, 10) : 0;
      if (Number.isFinite(parsed) && parsed >= 0) {
        this.crystals = parsed;
      }

      const rawKeys = localStorage.getItem(STORAGE_KEYS);
      const parsedKeys = rawKeys ? parseInt(rawKeys, 10) : 0;
      if (Number.isFinite(parsedKeys) && parsedKeys >= 0) {
        this.keys = Math.min(KEYS_PER_REWARD - 1, parsedKeys);
      }

      const rawUnlocked = localStorage.getItem(STORAGE_UNLOCKED_SKINS);
      if (rawUnlocked) {
        const arr = JSON.parse(rawUnlocked) as unknown;
        if (Array.isArray(arr)) {
          for (const item of arr) {
            if (typeof item === 'string') this.unlocked.add(item);
          }
        }
      }

      const rawActive = localStorage.getItem(STORAGE_ACTIVE_SKIN);
      if (rawActive && this.unlocked.has(rawActive)) {
        const exists = BALL_SKINS.some((s) => s.id === rawActive);
        if (exists) this.activeSkinId = rawActive;
      }
    } catch {
      // Safari gizli sekme koruması
    }
  }

  private persist(): void {
    try {
      localStorage.setItem(STORAGE_CRYSTALS, String(this.crystals));
      localStorage.setItem(STORAGE_KEYS, String(this.keys));
      localStorage.setItem(
        STORAGE_UNLOCKED_SKINS,
        JSON.stringify(Array.from(this.unlocked))
      );
      localStorage.setItem(STORAGE_ACTIVE_SKIN, this.activeSkinId);
    } catch {
      // Yoksay
    }
  }

  public getCrystals(): number {
    return this.crystals;
  }

  public addCrystals(amount: number): number {
    if (amount <= 0) return this.crystals;
    this.crystals += Math.floor(amount);
    this.persist();
    return this.crystals;
  }

  public getKeys(): number {
    return this.keys;
  }

  public countLockedFigures(): number {
    return FIGURE_SKINS.filter((s) => !this.unlocked.has(s.id)).length;
  }

  /**
   * Bir anahtar toplanır. 3. anahtarda henüz açılmamış figürlerden rastgele biri verilir
   * (aynı figür asla ikinci kez verilmez). Hepsi açıksa bonus kristal verilir.
   */
  public addKey(): KeyCollectResult {
    this.keys += 1;

    if (this.keys < KEYS_PER_REWARD) {
      this.persist();
      return { keys: this.keys, rewardSkin: null, bonusCrystals: 0 };
    }

    this.keys = 0;
    const locked = FIGURE_SKINS.filter((s) => !this.unlocked.has(s.id));
    if (locked.length > 0) {
      const pick = locked[Math.floor(Math.random() * locked.length)];
      this.unlocked.add(pick.id);
      this.persist();
      return { keys: 0, rewardSkin: pick, bonusCrystals: 0 };
    }

    this.crystals += FALLBACK_CRYSTAL_BONUS;
    this.persist();
    return { keys: 0, rewardSkin: null, bonusCrystals: FALLBACK_CRYSTAL_BONUS };
  }

  public isUnlocked(skinId: string): boolean {
    return this.unlocked.has(skinId);
  }

  public getActiveSkin(): BallSkin {
    return BALL_SKINS.find((s) => s.id === this.activeSkinId) ?? BALL_SKINS[0];
  }

  public selectOrBuySkin(skinId: string): {
    success: boolean;
    bought: boolean;
    skin: BallSkin;
  } {
    const skin = BALL_SKINS.find((s) => s.id === skinId);
    if (!skin) {
      return { success: false, bought: false, skin: this.getActiveSkin() };
    }

    if (this.unlocked.has(skinId)) {
      this.activeSkinId = skinId;
      this.persist();
      return { success: true, bought: false, skin };
    }

    // Figür küreler kristalle satın alınamaz; yalnızca anahtarla açılır
    if (skin.kind === 'figure') {
      return { success: false, bought: false, skin };
    }

    if (this.crystals >= skin.cost) {
      this.crystals -= skin.cost;
      this.unlocked.add(skinId);
      this.activeSkinId = skinId;
      this.persist();
      return { success: true, bought: true, skin };
    }

    return { success: false, bought: false, skin };
  }
}
