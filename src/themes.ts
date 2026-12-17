export type ThemeId = 'arctic' | 'emerald' | 'amethyst' | 'crimson' | 'golden';

export interface RegionTheme {
  id: ThemeId;
  name: string;
  rangeLabel: string;
  startLevel: number;
  endLevel: number;

  // 3B Oyun Sahnesi Renkleri
  bgHex: string;
  hemiSkyHex: string;
  hemiGroundHex: string;
  rimLightHex: string;

  pillarColor: string;
  pillarEmissive: string;
  pillarRingColor: string;

  iceColor: string;
  iceEmissive: string;
  crackedColor: string;
  crackedEmissive: string;
  emberColor: string;
  emberEmissive: string;

  aurora1Bottom: string;
  aurora1Top: string;
  aurora2Bottom: string;
  aurora2Top: string;
  snowHex: string;

  // 100 Bölümlük Ana Harita Renkleri
  mapSeaTop: string;
  mapSeaBottom: string;
  mapPathUnlocked: string;
  mapPathLocked: string;
  mapBannerAccent: string;

  // Harita Adası Renk Paleti
  islandRockMain: string;
  islandRockLight: string;
  islandRockDark: string;
  islandCapMain: string;
  islandCapShade: string;
  islandTurfDark: string;
  islandTurfBright: string;
  islandTreeDark: string;
  islandTreeBright: string;
  islandSpireA: string;
  islandSpireB: string;
  islandRipple: string;
}

export const REGION_THEMES: RegionTheme[] = [
  {
    // 1 - 30: Normal Klasik Tema
    id: 'arctic',
    name: 'Kutup Gecesi',
    rangeLabel: 'Bölüm 1–30',
    startLevel: 1,
    endLevel: 30,
    bgHex: '#050b1a',
    hemiSkyHex: '#bfe9ff',
    hemiGroundHex: '#07142b',
    rimLightHex: '#2df8c5',
    pillarColor: '#1d4f7a',
    pillarEmissive: '#0a2542',
    pillarRingColor: '#38bdf8',
    iceColor: '#9ee8ff',
    iceEmissive: '#0c3b5e',
    crackedColor: '#d8fbff',
    crackedEmissive: '#155e75',
    emberColor: '#ff3d14',
    emberEmissive: '#ff5500',
    aurora1Bottom: '#2df8c5',
    aurora1Top: '#38bdf8',
    aurora2Bottom: '#38bdf8',
    aurora2Top: '#818cf8',
    snowHex: '#bae6fd',
    mapSeaTop: '#1660a3',
    mapSeaBottom: '#124e87',
    mapPathUnlocked: 'rgba(45, 248, 197, 0.76)',
    mapPathLocked: 'rgba(148, 197, 253, 0.25)',
    mapBannerAccent: '#38bdf8',
    islandRockMain: '#475569',
    islandRockLight: '#64748b',
    islandRockDark: '#334155',
    islandCapMain: '#f0f9ff',
    islandCapShade: '#bae6fd',
    islandTurfDark: '#10b981',
    islandTurfBright: '#34d399',
    islandTreeDark: '#065f46',
    islandTreeBright: '#10b981',
    islandSpireA: '#38bdf8',
    islandSpireB: '#2df8c5',
    islandRipple: 'rgba(186, 230, 253, 0.5)'
  },
  {
    // 31 - 50: 1. Tema Değişimi (Zümrüt Kuzey Işıkları)
    id: 'emerald',
    name: 'Zümrüt Kuzey',
    rangeLabel: 'Bölüm 31–50',
    startLevel: 31,
    endLevel: 50,
    bgHex: '#031b1a',
    hemiSkyHex: '#a7f3d0',
    hemiGroundHex: '#042622',
    rimLightHex: '#4ade80',
    pillarColor: '#115e59',
    pillarEmissive: '#06332e',
    pillarRingColor: '#2dd4bf',
    iceColor: '#6ee7b7',
    iceEmissive: '#064e3b',
    crackedColor: '#ccfbf1',
    crackedEmissive: '#0f766e',
    emberColor: '#ff2e63',
    emberEmissive: '#e11d48',
    aurora1Bottom: '#34d399',
    aurora1Top: '#2dd4bf',
    aurora2Bottom: '#a3e635',
    aurora2Top: '#06b6d4',
    snowHex: '#99f6e4',
    mapSeaTop: '#0d6b63',
    mapSeaBottom: '#084c47',
    mapPathUnlocked: 'rgba(110, 231, 183, 0.82)',
    mapPathLocked: 'rgba(153, 246, 228, 0.24)',
    mapBannerAccent: '#2dd4bf',
    islandRockMain: '#1f4e4b',
    islandRockLight: '#2c6b67',
    islandRockDark: '#123533',
    islandCapMain: '#ecfdf5',
    islandCapShade: '#99f6e4',
    islandTurfDark: '#0d9488',
    islandTurfBright: '#2dd4bf',
    islandTreeDark: '#115e59',
    islandTreeBright: '#34d399',
    islandSpireA: '#4ade80',
    islandSpireB: '#2dd4bf',
    islandRipple: 'rgba(153, 246, 228, 0.52)'
  },
  {
    // 51 - 70: 2. Tema Değişimi (Ametist Kristal Nebula)
    id: 'amethyst',
    name: 'Ametist Alacakaranlık',
    rangeLabel: 'Bölüm 51–70',
    startLevel: 51,
    endLevel: 70,
    bgHex: '#140726',
    hemiSkyHex: '#e9d5ff',
    hemiGroundHex: '#1f0938',
    rimLightHex: '#f472b6',
    pillarColor: '#5b21b6',
    pillarEmissive: '#2e1065',
    pillarRingColor: '#e879f9',
    iceColor: '#d8b4fe',
    iceEmissive: '#4c1d95',
    crackedColor: '#fae8ff',
    crackedEmissive: '#7e22ce',
    emberColor: '#ff7b00',
    emberEmissive: '#ea580c',
    aurora1Bottom: '#e879f9',
    aurora1Top: '#8b5cf6',
    aurora2Bottom: '#f472b6',
    aurora2Top: '#6366f1',
    snowHex: '#f5d0fe',
    mapSeaTop: '#4c1d95',
    mapSeaBottom: '#321066',
    mapPathUnlocked: 'rgba(232, 121, 249, 0.82)',
    mapPathLocked: 'rgba(216, 180, 254, 0.24)',
    mapBannerAccent: '#e879f9',
    islandRockMain: '#4c2878',
    islandRockLight: '#6b3fa0',
    islandRockDark: '#311552',
    islandCapMain: '#faf5ff',
    islandCapShade: '#e9d5ff',
    islandTurfDark: '#9333ea',
    islandTurfBright: '#c084fc',
    islandTreeDark: '#581c87',
    islandTreeBright: '#d946ef',
    islandSpireA: '#f472b6',
    islandSpireB: '#c084fc',
    islandRipple: 'rgba(233, 213, 255, 0.5)'
  },
  {
    // 71 - 89: 3. Tema Değişimi (Kızıl Şafak & Volkanik Kutup)
    id: 'crimson',
    name: 'Kızıl Şafak',
    rangeLabel: 'Bölüm 71–89',
    startLevel: 71,
    endLevel: 89,
    bgHex: '#210910',
    hemiSkyHex: '#fed7aa',
    hemiGroundHex: '#2e0b14',
    rimLightHex: '#fb923c',
    pillarColor: '#7f1d2d',
    pillarEmissive: '#450a14',
    pillarRingColor: '#fb923c',
    iceColor: '#fdba74',
    iceEmissive: '#7c2d12',
    crackedColor: '#ffedd5',
    crackedEmissive: '#c2410c',
    emberColor: '#ff0055',
    emberEmissive: '#be123c',
    aurora1Bottom: '#fb923c',
    aurora1Top: '#f43f5e',
    aurora2Bottom: '#facc15',
    aurora2Top: '#ec4899',
    snowHex: '#fed7aa',
    mapSeaTop: '#7f1d2d',
    mapSeaBottom: '#57111d',
    mapPathUnlocked: 'rgba(251, 146, 60, 0.85)',
    mapPathLocked: 'rgba(254, 215, 170, 0.24)',
    mapBannerAccent: '#fb923c',
    islandRockMain: '#57242b',
    islandRockLight: '#78343d',
    islandRockDark: '#3b1419',
    islandCapMain: '#fff7ed',
    islandCapShade: '#fed7aa',
    islandTurfDark: '#c2410c',
    islandTurfBright: '#fb923c',
    islandTreeDark: '#7c2d12',
    islandTreeBright: '#f97316',
    islandSpireA: '#facc15',
    islandSpireB: '#fb7185',
    islandRipple: 'rgba(254, 215, 170, 0.48)'
  },
  {
    // 90 - 100: Final Bölgesi Teması (Efsanevi Altın Zirve & Kozmik Gece)
    id: 'golden',
    name: 'Efsanevi Altın Zirve',
    rangeLabel: 'Bölüm 90–100',
    startLevel: 90,
    endLevel: 100,
    bgHex: '#080614',
    hemiSkyHex: '#fef08a',
    hemiGroundHex: '#130e2e',
    rimLightHex: '#fde047',
    pillarColor: '#262047',
    pillarEmissive: '#171230',
    pillarRingColor: '#fde047',
    iceColor: '#fde047',
    iceEmissive: '#854d0e',
    crackedColor: '#fefce8',
    crackedEmissive: '#ca8a04',
    emberColor: '#ff1744',
    emberEmissive: '#d50000',
    aurora1Bottom: '#fde047',
    aurora1Top: '#38bdf8',
    aurora2Bottom: '#f59e0b',
    aurora2Top: '#c084fc',
    snowHex: '#fef08a',
    mapSeaTop: '#161133',
    mapSeaBottom: '#0b081f',
    mapPathUnlocked: 'rgba(253, 224, 71, 0.9)',
    mapPathLocked: 'rgba(253, 224, 71, 0.25)',
    mapBannerAccent: '#fde047',
    islandRockMain: '#272342',
    islandRockLight: '#3c3663',
    islandRockDark: '#171429',
    islandCapMain: '#fefce8',
    islandCapShade: '#fde047',
    islandTurfDark: '#b45309',
    islandTurfBright: '#facc15',
    islandTreeDark: '#92400e',
    islandTreeBright: '#fde047',
    islandSpireA: '#fef08a',
    islandSpireB: '#38bdf8',
    islandRipple: 'rgba(253, 224, 71, 0.55)'
  }
];

export function getThemeForLevel(levelNumber: number): RegionTheme {
  if (levelNumber >= 90) return REGION_THEMES[4];
  if (levelNumber >= 71) return REGION_THEMES[3];
  if (levelNumber >= 51) return REGION_THEMES[2];
  if (levelNumber >= 31) return REGION_THEMES[1];
  return REGION_THEMES[0];
}
