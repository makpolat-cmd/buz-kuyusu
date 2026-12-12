import {
  ContiguousSlice,
  FloorCrystal,
  FloorData,
  GeneratedLevel,
  MultiplierRingData,
  PowerUpType,
  SECTOR_COUNT,
  SectorType
} from './types';

export const FLOOR_SPACING = 2.55;
export const MULTIPLIER_RING_SPACING = 2.3;

function modSector(s: number): number {
  return ((s % SECTOR_COUNT) + SECTOR_COUNT) % SECTOR_COUNT;
}

function isSafeLike(t: SectorType): boolean {
  return t === 'SAFE' || t === 'CRACKED';
}

function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function enforceMinimumGapWidth(sectors: SectorType[]): void {
  for (let s = 0; s < SECTOR_COUNT; s++) {
    if (sectors[s] === 'GAP') {
      const prev = sectors[modSector(s - 1)];
      const next = sectors[modSector(s + 1)];
      if (prev !== 'GAP' && next !== 'GAP') {
        if (isSafeLike(next)) {
          sectors[modSector(s + 1)] = 'GAP';
        } else if (isSafeLike(prev)) {
          sectors[modSector(s - 1)] = 'GAP';
        } else {
          sectors[modSector(s + 1)] = 'GAP';
        }
      }
    }
  }
}

function hasSafeRouteToPlayableGap(sectors: SectorType[], startSector: number): boolean {
  if (sectors[startSector] === 'EMBER') return false;
  if (sectors[startSector] === 'GAP') {
    return (
      sectors[modSector(startSector - 1)] === 'GAP' ||
      sectors[modSector(startSector + 1)] === 'GAP'
    );
  }

  for (const dir of [1, -1] as const) {
    for (let step = 1; step < SECTOR_COUNT; step++) {
      const idx = modSector(startSector + dir * step);
      const cell = sectors[idx];
      if (cell === 'EMBER') {
        break;
      }
      if (cell === 'GAP') {
        const nextIdx = modSector(idx + dir);
        const prevIdx = modSector(idx - dir);
        if (sectors[nextIdx] === 'GAP' || sectors[prevIdx] === 'GAP') {
          return true;
        }
        break;
      }
    }
  }
  return false;
}

export function validateAndRepairFloors(floors: FloorData[]): boolean {
  if (floors.length === 0) return false;

  const f0 = floors[0].sectors;
  for (const s of [11, 0, 1]) {
    f0[s] = 'SAFE';
  }

  let f0HasGap = false;
  for (let s = 2; s <= 9; s++) {
    if (f0[s] === 'GAP' && f0[modSector(s + 1)] === 'GAP') {
      f0HasGap = true;
      break;
    }
  }
  if (!f0HasGap) {
    f0[5] = 'GAP';
    f0[6] = 'GAP';
  }
  enforceMinimumGapWidth(f0);
  if (!hasSafeRouteToPlayableGap(f0, 0)) {
    for (let s = 1; s <= 6; s++) {
      if (f0[s] === 'EMBER') f0[s] = 'SAFE';
    }
  }

  for (let i = 1; i < floors.length; i++) {
    const prev = floors[i - 1].sectors;
    const curr = floors[i].sectors;

    enforceMinimumGapWidth(curr);
    let hasValidGap = false;
    for (let s = 0; s < SECTOR_COUNT; s++) {
      if (curr[s] === 'GAP' && curr[modSector(s + 1)] === 'GAP') {
        hasValidGap = true;
        break;
      }
    }
    if (!hasValidGap) {
      let gapStart = 0;
      for (let s = 0; s < SECTOR_COUNT; s++) {
        if (prev[s] !== 'GAP') {
          gapStart = s;
          break;
        }
      }
      curr[gapStart] = 'GAP';
      curr[modSector(gapStart + 1)] = 'GAP';
    }

    const entrySectors: number[] = [];
    for (let s = 0; s < SECTOR_COUNT; s++) {
      if (prev[s] === 'GAP') {
        if (curr[s] === 'EMBER') {
          curr[s] = 'SAFE';
        }
        entrySectors.push(s);
      }
    }

    let solidCount = curr.filter((t) => t !== 'GAP').length;
    if (solidCount < 4) {
      for (let s = 0; s < SECTOR_COUNT && solidCount < 5; s++) {
        if (curr[s] === 'GAP' && curr[modSector(s + 2)] === 'GAP') {
          curr[s] = 'SAFE';
          solidCount++;
        }
      }
      enforceMinimumGapWidth(curr);
    }

    for (const entry of entrySectors) {
      if (isSafeLike(curr[entry]) && !hasSafeRouteToPlayableGap(curr, entry)) {
        for (let step = 1; step < SECTOR_COUNT; step++) {
          const idx = modSector(entry + step);
          if (curr[idx] === 'GAP') break;
          if (curr[idx] === 'EMBER') {
            curr[idx] = 'SAFE';
          }
        }
      }
    }
  }

  if (f0[0] !== 'SAFE') return false;
  for (let i = 0; i < floors.length; i++) {
    const curr = floors[i].sectors;
    let gap2 = false;
    for (let s = 0; s < SECTOR_COUNT; s++) {
      if (curr[s] === 'GAP' && curr[modSector(s + 1)] === 'GAP') {
        gap2 = true;
        break;
      }
    }
    if (!gap2) return false;

    if (i > 0) {
      const prev = floors[i - 1].sectors;
      for (let s = 0; s < SECTOR_COUNT; s++) {
        if (prev[s] === 'GAP') {
          if (curr[s] === 'EMBER') return false;
          if (isSafeLike(curr[s]) && !hasSafeRouteToPlayableGap(curr, s)) return false;
        }
      }
    }
  }

  return true;
}

export function buildContiguousSlices(sectors: SectorType[]): ContiguousSlice[] {
  const slices: ContiguousSlice[] = [];
  let nextSliceId = 1;

  let startOffset = 0;
  for (let i = 0; i < SECTOR_COUNT; i++) {
    if (sectors[i] === 'GAP') {
      startOffset = i;
      break;
    }
  }

  let i = 0;
  while (i < SECTOR_COUNT) {
    const secIdx = modSector(startOffset + i);
    const type = sectors[secIdx];
    if (type === 'GAP') {
      i++;
      continue;
    }

    let span = 1;
    // CRACKED dilimler en fazla 2 dilim genişliğinde olsun ki 2 sekmede kırılan net paneller oluştursun
    const maxSpan = type === 'CRACKED' ? 2 : type === 'EMBER' ? 3 : 4;
    while (
      i + span < SECTOR_COUNT &&
      sectors[modSector(startOffset + i + span)] === type &&
      span < maxSpan
    ) {
      span++;
    }

    slices.push({
      id: nextSliceId++,
      type,
      startSector: secIdx,
      span,
      hits: 0,
      broken: false
    });

    i += span;
  }

  return slices;
}

export function generateLevel(levelNumber: number, attemptSalt = 0): GeneratedLevel {
  const lvl = Math.max(1, levelNumber);
  const rng = createRng(lvl * 7919 + attemptSalt * 104729 + 1337);

  const floorCount = Math.min(38, 13 + lvl * 2);
  const difficulty = Math.min(1, (lvl - 1) / 14);

  const floors: FloorData[] = [];
  let prevPrimaryGapCenter = 0;

  for (let i = 0; i < floorCount; i++) {
    const sectors: SectorType[] = new Array<SectorType>(SECTOR_COUNT).fill('SAFE');

    if (i === 0) {
      const gapWidth = lvl <= 2 ? 3 : 2;
      const gapStart = 4 + Math.floor(rng() * 4);
      for (let g = 0; g < gapWidth; g++) {
        sectors[modSector(gapStart + g)] = 'GAP';
      }
      prevPrimaryGapCenter = modSector(gapStart + Math.floor(gapWidth / 2));

      if (lvl >= 3) {
        const emberPos = modSector(gapStart + gapWidth + 1);
        if (emberPos !== 11 && emberPos !== 0 && emberPos !== 1) {
          sectors[emberPos] = 'EMBER';
        }
      }
    } else {
      const prevSectors = floors[i - 1].sectors;

      const wideChance = Math.max(0.18, 0.78 - difficulty * 0.6);
      const gapWidth = rng() < wideChance ? 3 : 2;

      const comboWindow = rng() < 0.3;
      let shift: number;
      if (comboWindow) {
        shift = (rng() < 0.5 ? 1 : -1) * (1 + Math.floor(rng() * 2));
      } else {
        shift = (rng() < 0.5 ? 1 : -1) * (3 + Math.floor(rng() * 3));
      }

      const gapStart = modSector(prevPrimaryGapCenter + shift - Math.floor(gapWidth / 2));
      for (let g = 0; g < gapWidth; g++) {
        sectors[modSector(gapStart + g)] = 'GAP';
      }
      const currentGapCenter = modSector(gapStart + Math.floor(gapWidth / 2));

      const secondGapChance = Math.max(0.15, 0.5 - difficulty * 0.32);
      if (rng() < secondGapChance) {
        const secStart = modSector(gapStart + 6 + Math.floor(rng() * 2));
        if (
          sectors[modSector(secStart - 1)] !== 'GAP' &&
          sectors[modSector(secStart + 2)] !== 'GAP'
        ) {
          sectors[secStart] = 'GAP';
          sectors[modSector(secStart + 1)] = 'GAP';
        }
      }

      const maxEmbers = Math.min(4, 1 + Math.floor((lvl + 1) / 2));
      const minEmbers = lvl === 1 ? (i % 2 === 1 ? 1 : 0) : Math.min(2, Math.floor(lvl / 2));
      const targetEmbers =
        minEmbers + Math.floor(rng() * Math.max(1, maxEmbers - minEmbers + 1));

      const candidates: number[] = [];
      const edgeLeft = modSector(gapStart - 1);
      const edgeRight = modSector(gapStart + gapWidth);
      if (prevSectors[edgeLeft] !== 'GAP' && sectors[edgeLeft] === 'SAFE') {
        candidates.push(edgeLeft);
      }
      if (prevSectors[edgeRight] !== 'GAP' && sectors[edgeRight] === 'SAFE') {
        candidates.push(edgeRight);
      }

      const others: number[] = [];
      for (let s = 0; s < SECTOR_COUNT; s++) {
        if (
          sectors[s] === 'SAFE' &&
          prevSectors[s] !== 'GAP' &&
          s !== edgeLeft &&
          s !== edgeRight
        ) {
          others.push(s);
        }
      }
      for (let k = others.length - 1; k > 0; k--) {
        const j = Math.floor(rng() * (k + 1));
        const tmp = others[k];
        others[k] = others[j];
        others[j] = tmp;
      }
      candidates.push(...others);

      let placedEmbers = 0;
      for (const cand of candidates) {
        if (placedEmbers >= targetEmbers) break;

        sectors[cand] = 'EMBER';

        let runLen = 1;
        for (let d = 1; d <= 3; d++) {
          if (sectors[modSector(cand + d)] === 'EMBER') runLen++;
          else break;
        }
        for (let d = 1; d <= 3; d++) {
          if (sectors[modSector(cand - d)] === 'EMBER') runLen++;
          else break;
        }

        let allEntriesSafe = runLen <= 2 + (lvl >= 5 ? 1 : 0);
        if (allEntriesSafe) {
          for (let s = 0; s < SECTOR_COUNT; s++) {
            if (prevSectors[s] === 'GAP' && isSafeLike(sectors[s])) {
              if (!hasSafeRouteToPlayableGap(sectors, s)) {
                allEntriesSafe = false;
                break;
              }
            }
          }
        }

        if (allEntriesSafe) {
          placedEmbers++;
        } else {
          sectors[cand] = 'SAFE';
        }
      }

      prevPrimaryGapCenter = currentGapCenter;
    }

    floors.push({
      index: i,
      y: -i * FLOOR_SPACING,
      sectors,
      slices: [],
      powerUp: null,
      crystals: [],
      passed: false
    });
  }

  const valid = validateAndRepairFloors(floors);
  if (!valid && attemptSalt < 5) {
    return generateLevel(levelNumber, attemptSalt + 1);
  }

  // Çatlak İnce Buz (CRACKED) yerleştirme: Kat 1'den itibaren güvenli buzların bir kısmını
  // 2 kez zıplanınca kırılan ince çatlak buz panellerine dönüştür
  for (let i = 1; i < floorCount; i++) {
    if (rng() < 0.62) {
      const f = floors[i];
      const safeIndices: number[] = [];
      for (let s = 0; s < SECTOR_COUNT; s++) {
        if (f.sectors[s] === 'SAFE') safeIndices.push(s);
      }
      if (safeIndices.length >= 3) {
        const pick = safeIndices[Math.floor(rng() * safeIndices.length)];
        f.sectors[pick] = 'CRACKED';
        if (f.sectors[modSector(pick + 1)] === 'SAFE' && rng() < 0.75) {
          f.sectors[modSector(pick + 1)] = 'CRACKED';
        }
      }
    }
  }

  for (const floor of floors) {
    floor.slices = buildContiguousSlices(floor.sectors);
  }

  // 5 Farklı Toplanabilir Gücü dengeli ve çeşitli biçimde katlara dağıt
  const powerPool: PowerUpType[] = [
    'AVALANCHE_DRILL',
    'ICE_SHIELD',
    'FREEZE_WAVE',
    'SLOW_TIME',
    'MAGNET'
  ];
  // Bölüm bazlı deterministik karıştırma
  let poolCursor = Math.floor(rng() * powerPool.length);
  let nextPowerFloor = 2 + Math.floor(rng() * 2); // 2. veya 3. katta ilk güç mutlaka çıkar

  while (nextPowerFloor <= floorCount - 3) {
    const targetFloor = floors[nextPowerFloor];
    const remainingBelow = floorCount - 1 - nextPowerFloor;

    let chosenType = powerPool[poolCursor % powerPool.length];
    poolCursor++;

    // Son 4 kata gelindiyse Çığ Dalışı veya Dondurucu Dalga yerine Kalkan / Mıknatıs / Buz Zamanı ver
    if (
      remainingBelow < 4 &&
      (chosenType === 'AVALANCHE_DRILL' || chosenType === 'FREEZE_WAVE')
    ) {
      chosenType = rng() < 0.5 ? 'ICE_SHIELD' : 'MAGNET';
    }

    const preferredSafe: number[] = [];
    const fallbackSafe: number[] = [];
    for (let s = 0; s < SECTOR_COUNT; s++) {
      if (targetFloor.sectors[s] === 'SAFE') {
        fallbackSafe.push(s);
        if (
          targetFloor.sectors[modSector(s - 1)] !== 'EMBER' &&
          targetFloor.sectors[modSector(s + 1)] !== 'EMBER'
        ) {
          preferredSafe.push(s);
        }
      }
    }

    const pool = preferredSafe.length > 0 ? preferredSafe : fallbackSafe;
    if (pool.length > 0) {
      const chosenSector = pool[Math.floor(rng() * pool.length)];
      targetFloor.powerUp = {
        type: chosenType,
        sector: chosenSector,
        drillFloors: rng() < 0.5 ? 5 : 6,
        collected: false
      };
    }

    nextPowerFloor += 4 + Math.floor(rng() * 3); // Her 4..6 katta bir yeni güç!
  }

  // Toplanabilir Kutup Kristalleri (boşluklarda veya güvenli dilim üstlerinde)
  let nextCrystalId = 1;
  for (let i = 1; i < floorCount; i++) {
    const f = floors[i];
    if (rng() < 0.58) {
      // Boşluk içindeki kristaller (geçerken ödül!) veya güvenli dilim üstü kristaller
      const candidateSectors: number[] = [];
      for (let s = 0; s < SECTOR_COUNT; s++) {
        if (f.sectors[s] !== 'EMBER' && f.powerUp?.sector !== s) {
          candidateSectors.push(s);
        }
      }
      if (candidateSectors.length > 0) {
        const sec = candidateSectors[Math.floor(rng() * candidateSectors.length)];
        const inGap = f.sectors[sec] === 'GAP';
        const crystalsOnFloor: FloorCrystal[] = [
          {
            id: nextCrystalId++,
            sector: sec,
            yOffset: inGap ? 0.16 : 0.48,
            collected: false
          }
        ];
        // Bazen yan dilime ikinci bir kristal daha diz
        const adj = modSector(sec + 1);
        if (
          rng() < 0.35 &&
          f.sectors[adj] !== 'EMBER' &&
          f.powerUp?.sector !== adj
        ) {
          crystalsOnFloor.push({
            id: nextCrystalId++,
            sector: adj,
            yOffset: f.sectors[adj] === 'GAP' ? 0.16 : 0.48,
            collected: false
          });
        }
        f.crystals = crystalsOnFloor;
      }
    }
  }

  const finishY = -floorCount * FLOOR_SPACING;
  const multiplierRings: MultiplierRingData[] = [
    {
      multiplier: 2,
      y: finishY,
      breakable: true,
      broken: false
    },
    {
      multiplier: 3,
      y: finishY - MULTIPLIER_RING_SPACING,
      breakable: true,
      broken: false
    },
    {
      multiplier: 5,
      y: finishY - MULTIPLIER_RING_SPACING * 2,
      breakable: false,
      broken: false
    }
  ];

  return {
    levelNumber: lvl,
    floors,
    finishY,
    multiplierRings
  };
}
