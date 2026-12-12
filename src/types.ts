export type SectorType = 'GAP' | 'SAFE' | 'CRACKED' | 'EMBER';

export const SECTOR_COUNT = 12;
export const SECTOR_ANGLE = (Math.PI * 2) / SECTOR_COUNT; // 30 derece

export type PowerUpType =
  | 'AVALANCHE_DRILL' // Çığ Dalışı: 5-6 kat kor dahil her şeyi kırarak iner
  | 'ICE_SHIELD' // Buzul Kalkanı: 1 kez kordan korur ve o koru dondurur
  | 'FREEZE_WAVE' // Dondurucu Dalga: Altındaki 5 katın korlarını buza çevirir
  | 'SLOW_TIME' // Buz Zamanı: 5 saniye ağır çekim
  | 'MAGNET'; // Kutup Mıknatısı: 8 saniye kristalleri uzaktan çeker

export interface FloorPowerUp {
  type: PowerUpType;
  sector: number; // 0..11 arası dilim indeksi
  drillFloors: number; // AVALANCHE_DRILL için 5 veya 6
  collected: boolean;
}

export interface FloorCrystal {
  id: number;
  sector: number; // 0..11
  yOffset: number; // Kat üst yüzeyinden yükseklik
  collected: boolean;
}

export interface ContiguousSlice {
  id: number;
  type: 'SAFE' | 'CRACKED' | 'EMBER';
  startSector: number;
  span: number; // kaç ardışık dilim (1..4)
  hits: number; // CRACKED buz için: 1. vuruşta çatlar, 2. vuruşta kırılır
  broken: boolean;
}

export interface FloorData {
  index: number;
  y: number;
  sectors: SectorType[]; // Uzunluk: 12
  slices: ContiguousSlice[];
  powerUp: FloorPowerUp | null;
  crystals: FloorCrystal[];
  passed: boolean;
}

export interface MultiplierRingData {
  multiplier: 2 | 3 | 5;
  y: number;
  breakable: boolean;
  broken: boolean;
}

export interface GeneratedLevel {
  levelNumber: number;
  floors: FloorData[];
  finishY: number;
  multiplierRings: MultiplierRingData[];
}

export type GamePhase =
  | 'PLAYING'
  | 'FINALE_DROP'
  | 'GAME_OVER'
  | 'LEVEL_COMPLETE';
