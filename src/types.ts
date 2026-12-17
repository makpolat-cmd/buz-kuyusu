export type SectorType = 'GAP' | 'SAFE' | 'CRACKED' | 'EMBER';

export const SECTOR_COUNT = 12;
export const SECTOR_ANGLE = (Math.PI * 2) / SECTOR_COUNT; // 30 derece
export const MAX_BONUS_MULTIPLIER = 20;
export const TOTAL_MAP_LEVELS = 100;

export type StreakForm = 0 | 1 | 2 | 3;

export type PowerUpType =
  | 'AVALANCHE_DRILL'
  | 'ICE_SHIELD'
  | 'FREEZE_WAVE'
  | 'SLOW_TIME'
  | 'MAGNET';

export interface FloorPowerUp {
  type: PowerUpType;
  sector: number;
  drillFloors: number;
  collected: boolean;
}

export interface FloorCrystal {
  id: number;
  sector: number;
  yOffset: number;
  collected: boolean;
}

export interface FloorKey {
  sector: number;
  yOffset: number;
  collected: boolean;
}

export interface ContiguousSlice {
  id: number;
  type: 'SAFE' | 'CRACKED' | 'EMBER';
  startSector: number;
  span: number;
  hits: number;
  broken: boolean;
}

export interface FloorData {
  index: number;
  y: number;
  sectors: SectorType[];
  slices: ContiguousSlice[];
  powerUp: FloorPowerUp | null;
  crystals: FloorCrystal[];
  key: FloorKey | null;
  passed: boolean;
}

// 1..20 arası final çarpanı
export type BonusMultiplier = number;

export interface BonusFloorData {
  bonusIndex: number; // 0..18 (2x -> 20x)
  multiplier: number; // 2..20
  y: number;
  sectors: SectorType[];
  slices: ContiguousSlice[];
  spinSpeed: number; // Final kulesinde katmanın kendi kendine dönüş hızı (rad/sn)
  spinOffset: number; // Anlık dönüş açısı (rad)
  passed: boolean;
}

export interface GeneratedLevel {
  levelNumber: number;
  floors: FloorData[];
  finishLineY: number;
  bonusFloors: BonusFloorData[]; // 2x..20x arası 19 katmanlı ayrı Final Kulesi
  sanctuaryBottomY: number; // 20x altındaki nihai altın mühür tabanı
}

export type GamePhase =
  | 'PLAYING'
  | 'BONUS_STAGE'
  | 'GAME_OVER'
  | 'LEVEL_COMPLETE';
