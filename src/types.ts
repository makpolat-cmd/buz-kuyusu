export type SectorType = 'GAP' | 'SAFE' | 'EMBER';

export const SECTOR_COUNT = 12;
export const SECTOR_ANGLE = (Math.PI * 2) / SECTOR_COUNT; // 30 derece

export interface ContiguousSlice {
  type: 'SAFE' | 'EMBER';
  startSector: number;
  span: number; // kaç ardışık dilim (1..11)
}

export interface FloorData {
  index: number;
  y: number;
  sectors: SectorType[]; // Uzunluk: 12
  slices: ContiguousSlice[];
  passed: boolean;
}

export interface GeneratedLevel {
  levelNumber: number;
  floors: FloorData[];
  finishY: number;
}

export type GamePhase = 'PLAYING' | 'GAME_OVER' | 'LEVEL_COMPLETE';
