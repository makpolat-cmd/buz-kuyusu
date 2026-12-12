import {
  ContiguousSlice,
  FloorData,
  GeneratedLevel,
  SECTOR_COUNT,
  SectorType
} from './types';

export const FLOOR_SPACING = 2.55;

function modSector(s: number): number {
  return ((s % SECTOR_COUNT) + SECTOR_COUNT) % SECTOR_COUNT;
}

/**
 * Belirli bir tohumla deterministik ama çeşitli rastgele sayı üretici (Mulberry32).
 * Aynı bölümde "Tekrar Oyna" dendiğinde veya farklı bölümlerde dengeli dağılım sağlar.
 */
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

/**
 * Verilen dizilimde herhangi bir tekil (1 dilimlik = 30°) dar boşluk varsa
 * en az 2 dilim (60°) olacak biçimde genişletir.
 */
function enforceMinimumGapWidth(sectors: SectorType[]): void {
  for (let s = 0; s < SECTOR_COUNT; s++) {
    if (sectors[s] === 'GAP') {
      const prev = sectors[modSector(s - 1)];
      const next = sectors[modSector(s + 1)];
      if (prev !== 'GAP' && next !== 'GAP') {
        // Yanındaki kor olmayan tarafı tercih ederek boşluğu 2 dilime çıkar
        if (next === 'SAFE') {
          sectors[modSector(s + 1)] = 'GAP';
        } else if (prev === 'SAFE') {
          sectors[modSector(s - 1)] = 'GAP';
        } else {
          sectors[modSector(s + 1)] = 'GAP';
        }
      }
    }
  }
}

/**
 * Bir iniş diliminden (landingSector) en az bir yönde (saat yönü veya tersi)
 * hiç EMBER dilimine değmeden en az 2 dilimlik bir GAP'e ulaşılabildiğini kontrol eder.
 */
function hasSafeRouteToPlayableGap(sectors: SectorType[], startSector: number): boolean {
  if (sectors[startSector] === 'EMBER') return false;
  if (sectors[startSector] === 'GAP') {
    // Zaten boşluğun içindeyse yanındaki dilimlerden biri de boşluk olmalı (>=2 dilim)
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
        break; // Bu yön kor ile kapalı
      }
      if (cell === 'GAP') {
        // Boşluk en az 2 dilim mi?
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

/**
 * Tüm bölümün %100 oynanabilir olduğunu doğrular ve gerekirse anında onarır:
 * 1. Kat 0'da başlangıç noktası (dilim 0 ve komşuları) güvenli buz olmalı.
 * 2. Her katta en az bir adet >=2 dilimlik (60°) boşluk bulunmalı.
 * 3. Üst katın herhangi bir GAP diliminden düşüldüğünde alt katta doğrudan EMBER bulunmamalı.
 * 4. Her olası güvenli iniş noktasından en az bir yönde kor engelsiz boşluk rotası bulunmalı.
 */
export function validateAndRepairFloors(floors: FloorData[]): boolean {
  if (floors.length === 0) return false;

  // 1. Kat 0 başlangıç güvenliği (küre dilim 0 merkezinde başlar)
  const f0 = floors[0].sectors;
  for (const s of [11, 0, 1]) {
    if (f0[s] !== 'SAFE') {
      f0[s] = 'SAFE';
    }
  }
  // Kat 0'da en az 2 dilimlik boşluk bulunduğundan emin ol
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

  // 2..N katları kontrol et
  for (let i = 1; i < floors.length; i++) {
    const prev = floors[i - 1].sectors;
    const curr = floors[i].sectors;

    // En az bir adet >=2 dilimlik boşluk var mı?
    enforceMinimumGapWidth(curr);
    let hasValidGap = false;
    for (let s = 0; s < SECTOR_COUNT; s++) {
      if (curr[s] === 'GAP' && curr[modSector(s + 1)] === 'GAP') {
        hasValidGap = true;
        break;
      }
    }
    if (!hasValidGap) {
      // Üst katın boşluğundan farklı bir açıya 2 dilimlik boşluk aç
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

    // Üst katta GAP olan hiçbir dilimin tam altında EMBER olamaz (kör düşüş koruması)
    const entrySectors: number[] = [];
    for (let s = 0; s < SECTOR_COUNT; s++) {
      if (prev[s] === 'GAP') {
        if (curr[s] === 'EMBER') {
          curr[s] = 'SAFE';
        }
        entrySectors.push(s);
      }
    }

    // Tamamen GAP olmuş bir kat olmasın (en az 4 dolu dilim kalsın)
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

    // Her iniş diliminden boşluğa güvenli (EMBER engelsiz) en az bir yön bulunduğunu garanti et
    for (const entry of entrySectors) {
      if (curr[entry] === 'SAFE' && !hasSafeRouteToPlayableGap(curr, entry)) {
        // Saat yönünde en yakın GAP'e kadar olan EMBER dilimlerini SAFE yap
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

  // Son doğrulama taraması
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
          if (curr[s] === 'SAFE' && !hasSafeRouteToPlayableGap(curr, s)) return false;
        }
      }
    }
  }

  return true;
}

/**
 * 12 dilimlik diziyi görsel 3B halka parçalarına (ContiguousSlice) dönüştürür.
 * Çok uzun buz yaylarını en fazla 4 dilimlik bloklara böler ki parçalanma efekti doğal görünsün.
 */
export function buildContiguousSlices(sectors: SectorType[]): ContiguousSlice[] {
  const slices: ContiguousSlice[] = [];

  // İlk GAP diliminden başlayarak dairesel birleştirme yapalım ki sınırda gereksiz bölünme olmasın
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
    const maxSpan = type === 'EMBER' ? 3 : 4;
    while (
      i + span < SECTOR_COUNT &&
      sectors[modSector(startOffset + i + span)] === type &&
      span < maxSpan
    ) {
      span++;
    }

    slices.push({
      type,
      startSector: secIdx,
      span
    });

    i += span;
  }

  return slices;
}

/**
 * Bölüm numarasına göre zorluğu dengeli artan ve %100 oynanabilir kuyu üretir.
 */
export function generateLevel(levelNumber: number, attemptSalt = 0): GeneratedLevel {
  const lvl = Math.max(1, levelNumber);
  const rng = createRng(lvl * 7919 + attemptSalt * 104729 + 1337);

  // Bölüm ilerledikçe kat sayısı 15'ten 38'e doğru kademeli artar
  const floorCount = Math.min(38, 13 + lvl * 2);

  // Zorluk katsayısı (0.0 -> 1.0)
  const difficulty = Math.min(1, (lvl - 1) / 14);

  const floors: FloorData[] = [];
  let prevPrimaryGapCenter = 0;

  for (let i = 0; i < floorCount; i++) {
    const sectors: SectorType[] = new Array<SectorType>(SECTOR_COUNT).fill('SAFE');

    if (i === 0) {
      // Başlangıç katı: dilim 11, 0, 1 kesinlikle güvenli buz
      const gapWidth = lvl <= 2 ? 3 : 2;
      const gapStart = 4 + Math.floor(rng() * 4); // 4..7 arası
      for (let g = 0; g < gapWidth; g++) {
        sectors[modSector(gapStart + g)] = 'GAP';
      }
      prevPrimaryGapCenter = modSector(gapStart + Math.floor(gapWidth / 2));

      // Yüksek bölümlerde başlangıç katının uzak tarafına tek bir uyarıcı kor koyulabilir
      if (lvl >= 3) {
        const emberPos = modSector(gapStart + gapWidth + 1);
        if (emberPos !== 11 && emberPos !== 0 && emberPos !== 1) {
          sectors[emberPos] = 'EMBER';
        }
      }
    } else {
      const prevSectors = floors[i - 1].sectors;

      // Ana boşluk genişliği: ilk bölümlerde 3-4 dilim, ileride 2-3 dilim (asla < 2 değil)
      const wideChance = Math.max(0.18, 0.78 - difficulty * 0.6);
      const gapWidth = rng() < wideChance ? 3 : 2;

      // Kombo fırsatı: bazen (%24-%35) boşluk bir üst katla kısmen veya yakın hizalanır (3'lü geçiş şansı!)
      const comboWindow = rng() < 0.3;
      let shift: number;
      if (comboWindow) {
        shift = (rng() < 0.5 ? 1 : -1) * (1 + Math.floor(rng() * 2)); // 1-2 dilim yakın kayma
      } else {
        shift = (rng() < 0.5 ? 1 : -1) * (3 + Math.floor(rng() * 3)); // 3-5 dilim dönüş gerektiren kayma
      }

      const gapStart = modSector(prevPrimaryGapCenter + shift - Math.floor(gapWidth / 2));
      for (let g = 0; g < gapWidth; g++) {
        sectors[modSector(gapStart + g)] = 'GAP';
      }
      const currentGapCenter = modSector(gapStart + Math.floor(gapWidth / 2));

      // İkincil boşluk şansı (erken bölümlerde daha sık, yüksek bölümlerde daha seyrek)
      const secondGapChance = Math.max(0.15, 0.5 - difficulty * 0.32);
      if (rng() < secondGapChance) {
        const secStart = modSector(gapStart + 6 + Math.floor(rng() * 2));
        // Mevcut boşlukla birleşip tüm halkayı yok etmesin
        if (
          sectors[modSector(secStart - 1)] !== 'GAP' &&
          sectors[modSector(secStart + 2)] !== 'GAP'
        ) {
          sectors[secStart] = 'GAP';
          sectors[modSector(secStart + 1)] = 'GAP';
        }
      }

      // Kor (EMBER) dilimleri yerleştirme
      // Bölüm 1'de kat 1'den itibaren az sayıda kor, bölüm yükseldikçe 1..4 kor dilimi
      const maxEmbers = Math.min(4, 1 + Math.floor((lvl + 1) / 2));
      const minEmbers = lvl === 1 ? (i % 2 === 1 ? 1 : 0) : Math.min(2, Math.floor(lvl / 2));
      const targetEmbers =
        minEmbers + Math.floor(rng() * Math.max(1, maxEmbers - minEmbers + 1));

      // Üst katta GAP olmayan aday dilimleri topla (üst boşluğun tam altına asla EMBER koyma!)
      // Boşluk kenarlarına yakın dilimlere öncelik vermek heyecanı artırır (fazla döndürme cezası)
      const candidates: number[] = [];
      const edgeLeft = modSector(gapStart - 1);
      const edgeRight = modSector(gapStart + gapWidth);
      if (prevSectors[edgeLeft] !== 'GAP' && sectors[edgeLeft] === 'SAFE') {
        candidates.push(edgeLeft);
      }
      if (prevSectors[edgeRight] !== 'GAP' && sectors[edgeRight] === 'SAFE') {
        candidates.push(edgeRight);
      }

      // Diğer güvenli adayları karıştırarak ekle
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

        // Deneme amaçlı EMBER koy, tüm üst GAP inişlerinden güvenli rota kalıyor mu bak!
        sectors[cand] = 'EMBER';

        // Ardışık 3'ten fazla kor bloğu olmasın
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
            if (prevSectors[s] === 'GAP' && sectors[s] === 'SAFE') {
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
          // Güvenli rotayı kapatıyorsa geri al!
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
      passed: false
    });
  }

  // Matematiksel oynanabilirlik doğrulaması ve onarımı
  const valid = validateAndRepairFloors(floors);
  if (!valid && attemptSalt < 5) {
    return generateLevel(levelNumber, attemptSalt + 1);
  }

  for (const floor of floors) {
    floor.slices = buildContiguousSlices(floor.sectors);
  }

  return {
    levelNumber: lvl,
    floors,
    finishY: -floorCount * FLOOR_SPACING
  };
}
