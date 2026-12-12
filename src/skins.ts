export interface BallSkin {
  id: string;
  name: string;
  description: string;
  cost: number;
  baseColor: string;
  emissiveColor: string;
  trailColor: string;
  previewGradient: string;
}

export const BALL_SKINS: BallSkin[] = [
  {
    id: 'snow',
    name: 'Kar Küresi',
    description: 'Saf kutup karından klasik küre',
    cost: 0,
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
    baseColor: '#fef08a',
    emissiveColor: '#d97706',
    trailColor: '#fde047',
    previewGradient: 'radial-gradient(circle at 32% 30%, #fefce8, #facc15 62%, #b45309)'
  }
];

const STORAGE_CRYSTALS = 'buz_kuyusu_kristaller';
const STORAGE_UNLOCKED_SKINS = 'buz_kuyusu_acik_kureler';
const STORAGE_ACTIVE_SKIN = 'buz_kuyusu_secili_kure';

export class SkinStore {
  private crystals = 0;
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
