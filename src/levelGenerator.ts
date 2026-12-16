import {
  BonusFloorData,
  ContiguousSlice,
  FloorData,
  GeneratedLevel,
  MAX_BONUS_MULTIPLIER,
  PowerUpType,
  SECTOR_COUNT,
  SectorType
} from './types';

export const FLOOR_SPACING = 2.55;
export const BONUS_FLOOR_SPACING = 2.7;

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

function repairPairTransition(prev: SectorType[], curr: SectorType[]): void {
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
    repairPairTransition(floors[i - 1].sectors, floors[i].sectors);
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

function placeLevelKey(
  floors: FloorData[],
  floorCount: number,
  rng: () => number
): void {
  const minIdx = Math.max(2, Math.floor(floorCount * 0.3));
  const maxIdx = Math.max(minIdx, Math.floor(floorCount * 0.8));
  const startIdx = minIdx + Math.floor(rng() * (maxIdx - minIdx + 1));

  // Seçilen kattan başlayarak boşluğu olan ilk katı bul
  for (let off = 0; off <= maxIdx - minIdx; off++) {
    const idx = minIdx + ((startIdx - minIdx + off) % (maxIdx - minIdx + 1));
    const f = floors[idx];

    const centers: number[] = [];
    const anyGap: number[] = [];
    for (let s = 0; s < SECTOR_COUNT; s++) {
      if (f.sectors[s] !== 'GAP') continue;
      anyGap.push(s);
      if (
        f.sectors[modSector(s - 1)] === 'GAP' &&
        f.sectors[modSector(s + 1)] === 'GAP'
      ) {
        centers.push(s);
      }
    }

    const pool = centers.length > 0 ? centers : anyGap;
    if (pool.length > 0) {
      f.key = {
        sector: pool[Math.floor(rng() * pool.length)],
        yOffset: 0.52,
        collected: false
      };
      return;
    }
  }
}

/**
 * ANA OYUN + FİNAL KULESİ ÜRETİCİSİ:
 * 1) Ana Kuyu (Bitiş çizgisi öncesi): Rahat, akıcı, bol dopamin tünelli ve düşük korlu!
 *    Oyuncuyu yormaz; 8+ ve 15+ katlık form evrimlerini sıkça yaşatır.
 * 2) Final Kulesi (Bitiş çizgisi sonrası 2x -> 20x): Tamamen ayrı bir yapıda, 19 katman boyunca
 *    her katmanda boşlukları daralan, engelleri sıklaşan ve halkaları giderek hızlanarak dönen
 *    yüksek heyecanlı çarpan etabı!
 */
export function generateLevel(levelNumber: number, attemptSalt = 0): GeneratedLevel {
  const lvl = Math.max(1, levelNumber);
  const rng = createRng(lvl * 7919 + attemptSalt * 104729 + 1337);

  // Ana oyun akıcı ve keyifli uzunlukta (26..40 kat)
  const floorCount = Math.min(40, 24 + Math.floor(lvl * 1.3));
  // Ana oyunda zorluk çok yumuşak artar (üst sınır düşük tutuldu ki iniş hep ferah kalsın!)
  const mainEaseDifficulty = Math.min(0.45, (lvl - 1) / 28);

  const floors: FloorData[] = [];
  let prevPrimaryGapCenter = 0;

  let chuteRemaining = 0;
  let chuteDir: -1 | 0 | 1 = 0;

  // Ana oyunda dopamin tüneli olasılığı tüm bölümlerde çok yüksek (%88 -> en az %70)
  const chuteTriggerChance = 0.88 - mainEaseDifficulty * 0.35;

  for (let i = 0; i < floorCount; i++) {
    const sectors: SectorType[] = new Array<SectorType>(SECTOR_COUNT).fill('SAFE');

    if (i === 0) {
      const gapWidth = 4;
      const gapStart = 4 + Math.floor(rng() * 4);
      for (let g = 0; g < gapWidth; g++) {
        sectors[modSector(gapStart + g)] = 'GAP';
      }
      prevPrimaryGapCenter = modSector(gapStart + Math.floor(gapWidth / 2));

      // Her bölümde ferah bir açılış tüneliyle başla
      chuteRemaining = 10 + Math.floor(rng() * 7);
      chuteDir = rng() < 0.5 ? 0 : rng() < 0.5 ? 1 : -1;
    } else {
      const prevSectors = floors[i - 1].sectors;

      if (chuteRemaining <= 0 && rng() < chuteTriggerChance) {
        chuteRemaining = 8 + Math.floor(rng() * 9); // 8..16 katlık keyifli düşüş koridorları
        chuteDir = rng() < 0.52 ? 0 : rng() < 0.5 ? 1 : -1;
      }

      let gapWidth: number;
      let shift: number;

      if (chuteRemaining > 0) {
        chuteRemaining--;
        // Geniş ve rahat boşluklar (4 veya 5 dilim = 120°-150°, bazen 3 dilim = 90°)
        const rGap = rng();
        gapWidth = rGap < 0.25 ? 5 : rGap < 0.82 ? 4 : 3;

        if (chuteDir === 0) {
          shift = rng() < 0.8 ? 0 : rng() < 0.5 ? 1 : -1;
        } else {
          shift = rng() < 0.4 ? 0 : chuteDir;
        }
      } else {
        gapWidth = rng() < 0.72 ? 4 : 3;
        shift = (rng() < 0.5 ? 1 : -1) * (2 + Math.floor(rng() * 2));
      }

      const gapStart = modSector(prevPrimaryGapCenter + shift - Math.floor(gapWidth / 2));
      for (let g = 0; g < gapWidth; g++) {
        sectors[modSector(gapStart + g)] = 'GAP';
      }
      const currentGapCenter = modSector(gapStart + Math.floor(gapWidth / 2));

      // Ana oyunda sıkça ikinci bir yardımcı boşluk da bulunur
      if (gapWidth <= 4 && rng() < 0.48) {
        const secStart = modSector(gapStart + 6 + Math.floor(rng() * 2));
        if (
          sectors[modSector(secStart - 1)] !== 'GAP' &&
          sectors[modSector(secStart + 2)] !== 'GAP'
        ) {
          sectors[secStart] = 'GAP';
          sectors[modSector(secStart + 1)] = 'GAP';
        }
      }

      // Ana oyunda kor dilimleri az ve boşluk ağzından uzak (akışı kesmez, sadece hafif dikkat unsuru)
      const targetEmbers =
        i % 3 === 0 ? 0 : rng() < 0.55 + mainEaseDifficulty * 0.4 ? 1 : lvl >= 5 && rng() < 0.35 ? 2 : 0;

      const edgeLeft = modSector(gapStart - 1);
      const edgeRight = modSector(gapStart + gapWidth);
      const safeAwayCandidates: number[] = [];
      for (let s = 0; s < SECTOR_COUNT; s++) {
        if (
          sectors[s] === 'SAFE' &&
          prevSectors[s] !== 'GAP' &&
          s !== edgeLeft &&
          s !== edgeRight
        ) {
          safeAwayCandidates.push(s);
        }
      }

      for (let k = safeAwayCandidates.length - 1; k > 0; k--) {
        const j = Math.floor(rng() * (k + 1));
        const tmp = safeAwayCandidates[k];
        safeAwayCandidates[k] = safeAwayCandidates[j];
        safeAwayCandidates[j] = tmp;
      }

      let placedEmbers = 0;
      for (const cand of safeAwayCandidates) {
        if (placedEmbers >= targetEmbers) break;
        sectors[cand] = 'EMBER';

        let ok = true;
        for (let s = 0; s < SECTOR_COUNT; s++) {
          if (prevSectors[s] === 'GAP' && isSafeLike(sectors[s])) {
            if (!hasSafeRouteToPlayableGap(sectors, s)) {
              ok = false;
              break;
            }
          }
        }
        if (ok) {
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
      key: null,
      passed: false
    });
  }

  const valid = validateAndRepairFloors(floors);
  if (!valid && attemptSalt < 5) {
    return generateLevel(levelNumber, attemptSalt + 1);
  }

  // Her bölümde 1 adet altın anahtar: bölümün orta kısmında bir katın boşluğu içinde süzülür
  placeLevelKey(floors, floorCount, rng);

  // Çatlak İnce Buz panelleri
  for (let i = 1; i < floorCount; i++) {
    if (rng() < 0.48) {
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

  // 5 Toplanabilir Güç Dağıtımı
  const powerPool: PowerUpType[] = [
    'AVALANCHE_DRILL',
    'ICE_SHIELD',
    'FREEZE_WAVE',
    'SLOW_TIME',
    'MAGNET'
  ];
  let poolCursor = Math.floor(rng() * powerPool.length);
  let nextPowerFloor = 2 + Math.floor(rng() * 2);

  while (nextPowerFloor <= floorCount - 4) {
    const targetFloor = floors[nextPowerFloor];
    const remainingBelow = floorCount - 1 - nextPowerFloor;

    let chosenType = powerPool[poolCursor % powerPool.length];
    poolCursor++;

    if (
      remainingBelow < 5 &&
      (chosenType === 'AVALANCHE_DRILL' || chosenType === 'FREEZE_WAVE')
    ) {
      chosenType = rng() < 0.5 ? 'ICE_SHIELD' : 'MAGNET';
    }

    const safePool: number[] = [];
    for (let s = 0; s < SECTOR_COUNT; s++) {
      if (targetFloor.sectors[s] === 'SAFE') safePool.push(s);
    }

    if (safePool.length > 0) {
      const chosenSector = safePool[Math.floor(rng() * safePool.length)];
      targetFloor.powerUp = {
        type: chosenType,
        sector: chosenSector,
        drillFloors: rng() < 0.5 ? 5 : 6,
        collected: false
      };
    }

    nextPowerFloor += 4 + Math.floor(rng() * 4);
  }

  // Boşluk içi ve dilim üstü kristaller
  let nextCrystalId = 1;
  for (let i = 1; i < floorCount; i++) {
    const f = floors[i];
    if (rng() < 0.65) {
      const gapSectors: number[] = [];
      const safeSectors: number[] = [];
      for (let s = 0; s < SECTOR_COUNT; s++) {
        if (f.sectors[s] === 'GAP') gapSectors.push(s);
        else if (f.sectors[s] !== 'EMBER') safeSectors.push(s);
      }
      const rawPool = gapSectors.length > 0 && rng() < 0.75 ? gapSectors : safeSectors;
      const pool = rawPool.filter((s) => f.key?.sector !== s);
      if (pool.length > 0) {
        const sec = pool[Math.floor(rng() * pool.length)];
        f.crystals.push({
          id: nextCrystalId++,
          sector: sec,
          yOffset: f.sectors[sec] === 'GAP' ? 0.15 : 0.48,
          collected: false
        });
      }
    }
  }

  // ============================================================================
  // FİNAL KULESİ: Bitiş Çizgisinden Sonra 2x -> 20x (19 Ayrı Katman!)
  // Her katmanda zorluk tatlı ve adil biçimde kademeli artar (daha ulaşılabilir!):
  // - Boşluk genişliği: 5 dilimden (150°) başlar, yalnızca en son 18x-20x'te 2 dilime (60°) iner
  // - Engel (EMBER) sayısı: 1 engelden -> en fazla 5 engele çıkar (bol güvenli sekme alanı kalır)
  // - Katman dönüş hızı (spinSpeed): 2x-5x sabit, 6x'ten 20x'e yumuşakça hızlanarak döner
  // ============================================================================
  const finishLineY = -floorCount * FLOOR_SPACING;
  const totalBonusLayers = MAX_BONUS_MULTIPLIER - 1; // 19 katman (2x..20x)
  const bonusFloors: BonusFloorData[] = [];

  let prevBonusSectors = floors[floors.length - 1].sectors;
  let prevBonusGapCenter = prevPrimaryGapCenter;

  for (let b = 0; b < totalBonusLayers; b++) {
    const mult = b + 2; // 2..20
    const progress = b / Math.max(1, totalBonusLayers - 1); // 0.0 (2x) -> 1.0 (20x)
    const bSectors: SectorType[] = new Array<SectorType>(SECTOR_COUNT).fill('SAFE');

    // 1. Daha cömert ve kademeli daralan geçiş boşlukları
    let bGapWidth: number;
    if (mult <= 5) {
      bGapWidth = 5; // 150° çok ferah
    } else if (mult <= 10) {
      bGapWidth = 4; // 120° rahat geçiş
    } else if (mult <= 17) {
      bGapWidth = 3; // 90° dengeli geçiş
    } else {
      bGapWidth = 2; // 60° yalnızca 18x, 19x, 20x zirve katlarında!
    }

    // Boşluklar arası açısal kayma yumuşatıldı ki art arda katman geçmek çok daha akıcı olsun
    const bShift =
      (rng() < 0.5 ? 1 : -1) * (1 + Math.floor(rng() * (mult <= 10 ? 2 : 3)));
    const bGapStart = modSector(prevBonusGapCenter + bShift - Math.floor(bGapWidth / 2));

    for (let g = 0; g < bGapWidth; g++) {
      bSectors[modSector(bGapStart + g)] = 'GAP';
    }
    const bGapCenter = modSector(bGapStart + Math.floor(bGapWidth / 2));

    // 2x..8x katmanlarında karşı tarafta ek bir 2 dilimlik yardımcı boşluk da bulunabilir
    if (mult <= 8 && bGapWidth <= 4 && rng() < 0.65) {
      const secGap = modSector(bGapStart + 6);
      if (
        bSectors[modSector(secGap - 1)] !== 'GAP' &&
        bSectors[modSector(secGap + 2)] !== 'GAP'
      ) {
        bSectors[secGap] = 'GAP';
        bSectors[modSector(secGap + 1)] = 'GAP';
      }
    }

    // 2. Daha dengeli engel sayısı: 2x'te 1 engel -> 20x'te en fazla 5 engel (en az 4-5 güvenli dilim kalır!)
    const maxPossibleObstacles = Math.max(1, SECTOR_COUNT - bGapWidth - 4);
    const targetObstacles = Math.min(
      maxPossibleObstacles,
      1 + Math.floor(progress * 4.4)
    );

    const obsCandidates: number[] = [];
    const eL = modSector(bGapStart - 1);
    const eR = modSector(bGapStart + bGapWidth);

    // Boşluğun yalnızca tek bir dudağına 12x'ten sonra engel yaklaşabilir; diğer taraf hep güvenli kalır!
    if (mult >= 12) {
      const guardedEdge = b % 2 === 0 ? eL : eR;
      if (bSectors[guardedEdge] === 'SAFE') obsCandidates.push(guardedEdge);
    }

    const rest: number[] = [];
    for (let s = 0; s < SECTOR_COUNT; s++) {
      if (
        bSectors[s] === 'SAFE' &&
        s !== eL &&
        s !== eR &&
        !obsCandidates.includes(s)
      ) {
        rest.push(s);
      }
    }
    for (let k = rest.length - 1; k > 0; k--) {
      const j = Math.floor(rng() * (k + 1));
      const tmp = rest[k];
      rest[k] = rest[j];
      rest[j] = tmp;
    }
    obsCandidates.push(...rest);

    let placedObs = 0;
    for (const cand of obsCandidates) {
      if (placedObs >= targetObstacles) break;
      if (mult <= 7 && prevBonusSectors[cand] === 'GAP') {
        continue;
      }

      bSectors[cand] = 'EMBER';

      const safeRemaining = bSectors.filter((t) => t === 'SAFE').length;
      if (safeRemaining < 4) {
        bSectors[cand] = 'SAFE';
        continue;
      }

      if (mult <= 7) {
        let routeOk = true;
        for (let s = 0; s < SECTOR_COUNT; s++) {
          if (prevBonusSectors[s] === 'GAP' && bSectors[s] === 'SAFE') {
            if (!hasSafeRouteToPlayableGap(bSectors, s)) {
              routeOk = false;
              break;
            }
          }
        }
        if (!routeOk) {
          bSectors[cand] = 'SAFE';
          continue;
        }
      }

      placedObs++;
    }

    if (mult <= 7) {
      repairPairTransition(prevBonusSectors, bSectors);
    } else {
      enforceMinimumGapWidth(bSectors);
    }

    // 3. Yumuşatılmış halka dönüş hızı: 2x..5x sabit, 6x -> 20x arası 0.12'den 0.76 rad/sn'ye kademeli artış
    let spinSpeed = 0;
    if (mult >= 6) {
      const spinProgress = (mult - 5) / (MAX_BONUS_MULTIPLIER - 5);
      const dir = b % 2 === 0 ? 1 : -1;
      spinSpeed = dir * (0.12 + spinProgress * 0.64);
    }

    const bonusY = finishLineY - (b + 1) * BONUS_FLOOR_SPACING;
    bonusFloors.push({
      bonusIndex: b,
      multiplier: mult,
      y: bonusY,
      sectors: bSectors,
      slices: buildContiguousSlices(bSectors),
      spinSpeed,
      spinOffset: 0,
      passed: false
    });

    prevBonusSectors = bSectors;
    prevBonusGapCenter = bGapCenter;
  }

  const sanctuaryBottomY =
    finishLineY - (totalBonusLayers + 1) * BONUS_FLOOR_SPACING;

  return {
    levelNumber: lvl,
    floors,
    finishLineY,
    bonusFloors,
    sanctuaryBottomY
  };
}
