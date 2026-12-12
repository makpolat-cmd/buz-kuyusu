import * as THREE from 'three';
import { SoundEngine } from './audio';
import {
  AssetLibrary,
  AuroraBackdrop,
  BALL_ORBIT_RADIUS,
  BALL_RADIUS,
  FLOOR_THICKNESS,
  PILLAR_RADIUS
} from './geometry';
import { InputController } from './input';
import { FLOOR_SPACING, generateLevel } from './levelGenerator';
import { ParticleSystem } from './particles';
import { SkinStore } from './skins';
import {
  ContiguousSlice,
  FloorCrystal,
  FloorData,
  GamePhase,
  GeneratedLevel,
  MultiplierRingData,
  SECTOR_ANGLE,
  SECTOR_COUNT,
  SectorType
} from './types';
import { UIManager } from './ui';

const TAU = Math.PI * 2;
const GRAVITY = 28.0;
const BOUNCE_VELOCITY = 8.45;
const MAX_FALL_SPEED = -14.5;
const MAX_CHARGED_FALL_SPEED = -17.8;
const DRILL_FALL_SPEED = -23.5;

const SMASH_TITLES = ['BUZ KIRAN!', 'KUTUP PATLAMASI!', 'KRİSTAL DARBE!', 'MÜTHİŞ!'];

interface PickupVisualEntry {
  floor: FloorData;
  group: THREE.Group;
  centerAngle: number;
}

interface CrystalVisualEntry {
  floor: FloorData;
  crystal: FloorCrystal;
  mesh: THREE.Mesh;
  centerAngle: number;
  magnetized: boolean;
}

function modSector(s: number): number {
  return ((s % SECTOR_COUNT) + SECTOR_COUNT) % SECTOR_COUNT;
}

function angleToSector(angle: number): number {
  const norm = ((angle % TAU) + TAU) % TAU;
  return Math.floor(norm / SECTOR_ANGLE) % SECTOR_COUNT;
}

function shortestAngleDiff(a: number, b: number): number {
  let diff = (((a - b) % TAU) + TAU) % TAU;
  if (diff > Math.PI) diff = TAU - diff;
  return diff;
}

function isSafeSector(t: SectorType): boolean {
  return t === 'SAFE' || t === 'CRACKED';
}

export class BuzKuyusuGame {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private assets: AssetLibrary;
  private aurora: AuroraBackdrop;
  private particles: ParticleSystem;
  private sound: SoundEngine;
  private skinStore: SkinStore;
  private ui: UIManager;
  private input: InputController;

  private towerGroup = new THREE.Group();
  private floorGroups: THREE.Group[] = [];
  private multiplierGroups: THREE.Group[] = [];
  private pickupVisuals: PickupVisualEntry[] = [];
  private crystalVisuals: CrystalVisualEntry[] = [];
  private flyingMagnetCrystals: CrystalVisualEntry[] = [];
  private pillarMesh: THREE.Mesh | null = null;

  private ballGroup = new THREE.Group();
  private ballMesh: THREE.Mesh;
  private ballAuraMesh: THREE.Mesh;
  private ballShieldMesh: THREE.Mesh;
  private shadowMesh: THREE.Mesh;
  private ballLight: THREE.PointLight;

  private levelData!: GeneratedLevel;
  private phase: GamePhase = 'PLAYING';
  private pausedByShop = false;

  private currentLevel = 1;
  private score = 0;
  private highScore = 0;
  private newRecordInRun = false;
  private streak = 0;

  private floorsDescendedInLevel = 0;
  private runTotalFloorsDescended = 0;

  // Aktif güç durumları
  private drillFloorsRemaining = 0;
  private hasShield = false;
  private slowTimeRemaining = 0;
  private magnetTimeRemaining = 0;

  // Bölüm sonu çarpan hedefi (2x, 3x veya 5x)
  private finaleTargetMultiplier: 2 | 3 | 5 = 2;
  private landedMultiplierY = 0;

  private towerAngle = -SECTOR_ANGLE * 0.5;
  private ballY = 1.1;
  private ballVy = 0;
  private squashFactor = 1.0;

  private lowestBallY = 0;
  private cameraTargetY = 0;
  private camDist = 11.2;
  private shakeIntensity = 0;
  private trailTimer = 0;
  private lastTime = 0;
  private elapsed = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setClearColor(new THREE.Color('#050b1a'), 1);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog('#050b1a', 15, 35);

    this.camera = new THREE.PerspectiveCamera(
      54,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      85
    );

    this.assets = new AssetLibrary();
    this.aurora = new AuroraBackdrop();
    this.scene.add(this.aurora.group);
    this.scene.add(this.towerGroup);

    const hemiLight = new THREE.HemisphereLight('#bfe9ff', '#07142b', 1.15);
    this.scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight('#e0f7ff', 1.35);
    dirLight.position.set(4.5, 11, 8.5);
    this.scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight('#2df8c5', 0.65);
    rimLight.position.set(-6, 4, -5);
    this.scene.add(rimLight);

    this.ballMesh = new THREE.Mesh(this.assets.ballGeo, this.assets.ballMaterial);
    this.ballAuraMesh = new THREE.Mesh(
      this.assets.ballAuraGeo,
      this.assets.ballAuraMaterial
    );
    this.ballShieldMesh = new THREE.Mesh(
      this.assets.ballShieldGeo,
      this.assets.shieldWireMaterial
    );
    this.ballShieldMesh.visible = false;

    this.ballGroup.add(this.ballMesh, this.ballAuraMesh, this.ballShieldMesh);
    this.ballGroup.position.set(0, this.ballY, BALL_ORBIT_RADIUS);

    this.ballLight = new THREE.PointLight('#2df8c5', 0, 5.5);
    this.ballGroup.add(this.ballLight);
    this.scene.add(this.ballGroup);

    this.shadowMesh = new THREE.Mesh(this.assets.shadowGeo, this.assets.shadowMaterial);
    this.shadowMesh.position.set(0, 0.015, BALL_ORBIT_RADIUS);
    this.scene.add(this.shadowMesh);

    this.particles = new ParticleSystem(this.scene, this.assets.shardGeo);
    this.skinStore = new SkinStore();

    this.ui = new UIManager(this.skinStore, {
      onRetry: () => this.retryAfterGameOver(),
      onNextLevel: () => this.advanceToNextLevel(),
      onToggleMute: () => {
        const nextMuted = !this.sound.isMuted();
        this.sound.setMuted(nextMuted);
        if (!nextMuted) this.sound.unlock();
        return nextMuted;
      },
      onSkinChanged: () => {
        this.sound.playCrystalCollect();
        this.updateBallChargeVisuals();
      },
      onShopToggle: (open) => {
        this.pausedByShop = open;
        this.input.resetMomentum();
      }
    });

    this.sound = new SoundEngine(this.ui.loadMuted());
    this.highScore = this.ui.loadHighScore();
    this.currentLevel = this.ui.loadSavedLevel();

    this.input = new InputController(canvas, () => {
      this.sound.unlock();
      this.ui.hideDragHint();
    });

    window.addEventListener('resize', () => this.onResize());
    this.onResize();

    this.loadLevel(this.currentLevel, false);
  }

  private onResize(): void {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    const aspect = w / h;

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);

    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    const fovRad = THREE.MathUtils.degToRad(this.camera.fov * 0.5);
    const clampedAspect = Math.min(aspect, 0.72);
    this.camDist = Math.max(10.6, 3.45 / (Math.tan(fovRad) * clampedAspect));
  }

  private clearTowerMeshes(): void {
    this.particles.clearFlyingSlices();
    for (const fc of this.flyingMagnetCrystals) {
      this.scene.remove(fc.mesh);
    }
    this.flyingMagnetCrystals = [];

    while (this.towerGroup.children.length > 0) {
      const child = this.towerGroup.children[0];
      this.towerGroup.remove(child);
    }
    if (this.pillarMesh) {
      this.pillarMesh.geometry.dispose();
      this.pillarMesh = null;
    }
    this.floorGroups = [];
    this.multiplierGroups = [];
    this.pickupVisuals = [];
    this.crystalVisuals = [];
  }

  private loadLevel(levelNumber: number, keepRunState: boolean): void {
    this.clearTowerMeshes();

    this.currentLevel = levelNumber;
    this.ui.saveLevel(this.currentLevel);

    if (!keepRunState) {
      this.score = 0;
      this.newRecordInRun = false;
      this.runTotalFloorsDescended = 0;
      this.hasShield = false;
      this.slowTimeRemaining = 0;
      this.magnetTimeRemaining = 0;
    }

    this.levelData = generateLevel(this.currentLevel);
    this.phase = 'PLAYING';
    this.streak = 0;
    this.floorsDescendedInLevel = 0;
    this.drillFloorsRemaining = 0;

    this.towerAngle = -SECTOR_ANGLE * 0.5;
    this.towerGroup.rotation.y = this.towerAngle;
    this.input.resetMomentum();

    const lowestRingY =
      this.levelData.multiplierRings[this.levelData.multiplierRings.length - 1].y;
    const totalDepth = Math.abs(lowestRingY);
    const pillarHeight = totalDepth + 18;
    const pillarGeo = new THREE.CylinderGeometry(
      PILLAR_RADIUS,
      PILLAR_RADIUS,
      pillarHeight,
      10,
      1
    );
    this.pillarMesh = new THREE.Mesh(pillarGeo, this.assets.pillarMaterial);
    this.pillarMesh.position.y = -totalDepth * 0.5 + 2.5;
    this.towerGroup.add(this.pillarMesh);

    const ringStep = FLOOR_SPACING * 3;
    const glowGeo = new THREE.CylinderGeometry(
      PILLAR_RADIUS + 0.012,
      PILLAR_RADIUS + 0.012,
      0.08,
      10
    );
    for (let y = -ringStep * 0.5; y > lowestRingY; y -= ringStep) {
      const band = new THREE.Mesh(glowGeo, this.assets.pillarGlowRingMat);
      band.position.y = y;
      this.towerGroup.add(band);
    }

    // Normal kat halkaları, güçler ve kutup kristalleri
    for (const floor of this.levelData.floors) {
      const fGroup = new THREE.Group();
      fGroup.position.y = floor.y;

      for (const slice of floor.slices) {
        const geo = this.assets.getSliceGeometry(slice.span, slice.type);
        const mat =
          slice.type === 'EMBER'
            ? this.assets.emberMaterial
            : slice.type === 'CRACKED'
              ? this.assets.crackedIceMaterial
              : this.assets.iceMaterial;
        const mesh = new THREE.Mesh(geo, mat);
        mesh.rotation.y = slice.startSector * SECTOR_ANGLE;
        mesh.userData.midAngle = (slice.startSector + slice.span * 0.5) * SECTOR_ANGLE;
        mesh.userData.sliceId = slice.id;
        fGroup.add(mesh);
      }

      if (floor.powerUp) {
        const pGroup = this.assets.createPowerUpPickup(floor.powerUp.type);
        const centerAngle = (floor.powerUp.sector + 0.5) * SECTOR_ANGLE;
        pGroup.position.set(
          BALL_ORBIT_RADIUS * Math.sin(centerAngle),
          0.54,
          BALL_ORBIT_RADIUS * Math.cos(centerAngle)
        );
        fGroup.add(pGroup);
        this.pickupVisuals.push({
          floor,
          group: pGroup,
          centerAngle
        });
      }

      for (const crystal of floor.crystals) {
        const cMesh = this.assets.createCrystalGem();
        const cAngle = (crystal.sector + 0.5) * SECTOR_ANGLE;
        cMesh.position.set(
          BALL_ORBIT_RADIUS * Math.sin(cAngle),
          crystal.yOffset,
          BALL_ORBIT_RADIUS * Math.cos(cAngle)
        );
        fGroup.add(cMesh);
        this.crystalVisuals.push({
          floor,
          crystal,
          mesh: cMesh,
          centerAngle: cAngle,
          magnetized: false
        });
      }

      this.towerGroup.add(fGroup);
      this.floorGroups.push(fGroup);
    }

    // Bölüm sonu 2x, 3x, 5x çarpan platformları
    for (const mRing of this.levelData.multiplierRings) {
      const mGroup = this.assets.createMultiplierPlatform(
        mRing.multiplier,
        mRing.breakable
      );
      mGroup.position.y = mRing.y;
      this.towerGroup.add(mGroup);
      this.multiplierGroups.push(mGroup);
    }

    this.ballY = 1.25;
    this.ballVy = 0;
    this.squashFactor = 1.0;
    this.lowestBallY = 0;
    this.cameraTargetY = 0;
    this.shakeIntensity = 0;
    this.landedMultiplierY = this.levelData.finishY;

    this.ballShieldMesh.visible = this.hasShield;
    this.ballGroup.position.set(0, this.ballY, BALL_ORBIT_RADIUS);
    this.updateBallChargeVisuals();

    this.ui.hideModals();
    this.pausedByShop = false;
    this.ui.updateHUD(this.score, this.highScore, this.currentLevel);
    this.ui.updateFloorsDescended(
      0,
      this.levelData.floors.length,
      this.runTotalFloorsDescended,
      false
    );
    this.syncEffectUI();
    this.ui.updateProgress(0);
    this.ui.updateStreak(0);
  }

  private syncEffectUI(): void {
    this.ui.updateEffectStatuses({
      drillFloors: this.drillFloorsRemaining,
      hasShield: this.hasShield,
      slowTimeLeft: this.slowTimeRemaining,
      magnetTimeLeft: this.magnetTimeRemaining
    });
  }

  private retryAfterGameOver(): void {
    this.sound.unlock();
    this.loadLevel(this.currentLevel, false);
  }

  private advanceToNextLevel(): void {
    this.sound.unlock();
    this.loadLevel(this.currentLevel + 1, true);
  }

  private addScore(points: number): void {
    this.score += points;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.newRecordInRun = true;
      this.ui.saveHighScore(this.highScore);
    }
    this.ui.updateHUD(this.score, this.highScore, this.currentLevel);
    this.ui.bumpScore();
  }

  private recordFloorDescended(): void {
    this.floorsDescendedInLevel++;
    this.runTotalFloorsDescended++;
    this.ui.updateFloorsDescended(
      this.floorsDescendedInLevel,
      this.levelData.floors.length,
      this.runTotalFloorsDescended,
      true
    );
  }

  private getLocalBallAngle(): number {
    return ((-this.towerAngle) % TAU + TAU) % TAU;
  }

  private addFrostDecal(floorIndex: number, localAngle: number): void {
    const fGroup = this.floorGroups[floorIndex];
    if (!fGroup) return;

    let decalCount = 0;
    for (const ch of fGroup.children) {
      if (ch.userData.isDecal) decalCount++;
    }
    if (decalCount >= 6) return;

    const decal = new THREE.Mesh(
      this.assets.frostDecalGeo,
      this.assets.frostDecalMaterial
    );
    decal.userData.isDecal = true;
    decal.position.set(
      BALL_ORBIT_RADIUS * Math.sin(localAngle),
      0.008,
      BALL_ORBIT_RADIUS * Math.cos(localAngle)
    );
    decal.rotation.y = Math.random() * TAU;
    fGroup.add(decal);
  }

  private updateBallChargeVisuals(): void {
    this.ballShieldMesh.visible = this.hasShield;

    if (this.drillFloorsRemaining > 0) {
      this.assets.ballMaterial.color.set('#fde047');
      this.assets.ballMaterial.emissive.set('#f59e0b');
      this.assets.ballMaterial.emissiveIntensity = 1.1;
      this.assets.ballAuraMaterial.color.set('#fde047');
      this.assets.ballAuraMaterial.opacity = 0.55;
      this.ballLight.color.set('#fde047');
      this.ballLight.intensity = 3.2;
      return;
    }

    const skin = this.skinStore.getActiveSkin();
    this.assets.ballAuraMaterial.color.set('#2df8c5');
    this.ballLight.color.set(skin.trailColor);

    const charged = this.streak >= 3;
    if (charged) {
      this.assets.ballMaterial.color.set('#7efce0');
      this.assets.ballMaterial.emissive.set('#2df8c5');
      this.assets.ballMaterial.emissiveIntensity = 0.95;
      this.assets.ballAuraMaterial.opacity = 0.42;
      this.ballLight.intensity = 2.4;
    } else {
      this.assets.ballMaterial.color.set(skin.baseColor);
      this.assets.ballMaterial.emissive.set(skin.emissiveColor);
      this.assets.ballMaterial.emissiveIntensity = 0.4 + this.streak * 0.14;
      this.assets.ballAuraMaterial.opacity = this.streak === 2 ? 0.14 : 0.0;
      this.ballLight.intensity = 0.4 + this.streak * 0.45;
    }
  }

  /**
   * Belirtilen kattaki tüm EMBER (kor) dilimlerini dondurup güvenli buza çevirir.
   * Hem Dondurucu Dalga hem de Buzul Kalkanı koruduğunda kullanılır.
   */
  private freezeFloorEmbers(floor: FloorData): number {
    let frozenCount = 0;
    for (let s = 0; s < SECTOR_COUNT; s++) {
      if (floor.sectors[s] === 'EMBER') {
        floor.sectors[s] = 'SAFE';
        frozenCount++;
      }
    }

    if (frozenCount > 0) {
      const fGroup = this.floorGroups[floor.index];
      for (const slice of floor.slices) {
        if (slice.type === 'EMBER' && !slice.broken) {
          slice.type = 'SAFE';
          if (fGroup) {
            for (const ch of fGroup.children) {
              if (ch instanceof THREE.Mesh && ch.userData.sliceId === slice.id) {
                ch.material = this.assets.frozenEmberMaterial;
              }
            }
          }
        }
      }
    }

    return frozenCount;
  }

  private activateFreezeWave(startFloorIdx: number): void {
    let totalFrozenSlices = 0;
    const endIdx = Math.min(this.levelData.floors.length - 1, startFloorIdx + 4);
    for (let idx = startFloorIdx; idx <= endIdx; idx++) {
      const f = this.levelData.floors[idx];
      if (!f.passed) {
        totalFrozenSlices += this.freezeFloorEmbers(f);
      }
    }

    this.sound.playFreezeWave();
    this.ui.spawnPopup(
      totalFrozenSlices > 0 ? 'KORLAR DONDU! (5 KAT)' : 'SIFIRIN ALTINDA! +40',
      true
    );
    if (totalFrozenSlices === 0) {
      this.addScore(40 * this.currentLevel);
    }

    const wavePos = new THREE.Vector3(0, this.ballY - 0.3, BALL_ORBIT_RADIUS);
    this.particles.emitBurst(wavePos, 26, '#67e8f9', 6.8, 1.3, 8);
    this.particles.emitBurst(wavePos, 16, '#ffffff', 5.2, 1.0, 8);
  }

  /**
   * 5 güç türünü ve katlardaki kutup kristallerini kontrol eder.
   */
  private checkCollectibles(localAngle: number, dt: number): void {
    // 1. Güç kristalleri
    for (const entry of this.pickupVisuals) {
      const pu = entry.floor.powerUp;
      if (!pu || pu.collected || entry.floor.passed) continue;

      const pickupY = entry.floor.y + 0.54;
      if (Math.abs(this.ballY - pickupY) > 0.68) continue;

      const dAngle = shortestAngleDiff(localAngle, entry.centerAngle);
      if (dAngle <= SECTOR_ANGLE * 0.72) {
        pu.collected = true;
        if (entry.group.parent) {
          entry.group.parent.remove(entry.group);
        }

        const worldPickupPos = new THREE.Vector3(0, pickupY, BALL_ORBIT_RADIUS);

        switch (pu.type) {
          case 'AVALANCHE_DRILL': {
            this.drillFloorsRemaining += pu.drillFloors;
            this.streak = 0;
            this.ui.updateStreak(0);
            this.ballVy = DRILL_FALL_SPEED;
            this.ui.spawnPopup(`ÇIĞ DALIŞI! (${this.drillFloorsRemaining} KAT)`, true);
            this.sound.playPowerUpPickup();
            this.particles.emitBurst(worldPickupPos, 20, '#fde047', 5.8, 1.25, 12);
            break;
          }
          case 'ICE_SHIELD': {
            this.hasShield = true;
            this.ui.spawnPopup('BUZUL KALKANI AKTİF!', true);
            this.sound.playPowerUpPickup();
            this.particles.emitBurst(worldPickupPos, 18, '#38bdf8', 5.2, 1.2, 12);
            break;
          }
          case 'FREEZE_WAVE': {
            this.activateFreezeWave(entry.floor.index);
            break;
          }
          case 'SLOW_TIME': {
            this.slowTimeRemaining = 5.5;
            this.ui.spawnPopup('BUZ ZAMANI! (AĞIR ÇEKİM)', true);
            this.sound.playPowerUpPickup();
            this.particles.emitBurst(worldPickupPos, 18, '#c084fc', 5.0, 1.2, 10);
            break;
          }
          case 'MAGNET': {
            this.magnetTimeRemaining = 8.0;
            this.ui.spawnPopup('KUTUP MIKNATISI AKTİF!', true);
            this.sound.playPowerUpPickup();
            this.particles.emitBurst(worldPickupPos, 18, '#f472b6', 5.0, 1.2, 10);
            break;
          }
        }

        this.updateBallChargeVisuals();
        this.syncEffectUI();
      }
    }

    // 2. Kutup Kristalleri (normal temas + Mıknatıs çekimi)
    for (const cEntry of this.crystalVisuals) {
      if (cEntry.crystal.collected) continue;

      if (!cEntry.magnetized) {
        if (cEntry.floor.passed) continue;

        const cY = cEntry.floor.y + cEntry.crystal.yOffset;
        const dy = Math.abs(this.ballY - cY);

        // Mıknatıs aktifse 5.5 birim yakındaki tüm kristalleri söküp küreye uçur!
        if (this.magnetTimeRemaining > 0 && dy < 5.6) {
          cEntry.magnetized = true;
          const worldPos = new THREE.Vector3();
          cEntry.mesh.getWorldPosition(worldPos);
          if (cEntry.mesh.parent) {
            cEntry.mesh.parent.remove(cEntry.mesh);
          }
          cEntry.mesh.position.copy(worldPos);
          this.scene.add(cEntry.mesh);
          this.flyingMagnetCrystals.push(cEntry);
          continue;
        }

        if (dy <= 0.65 && shortestAngleDiff(localAngle, cEntry.centerAngle) <= SECTOR_ANGLE * 0.72) {
          this.collectCrystalEntry(cEntry);
        }
      }
    }

    // Uçarak küreye gelen mıknatıslı kristalleri güncelle
    if (this.flyingMagnetCrystals.length > 0) {
      const targetPos = this.ballGroup.position;
      for (let i = this.flyingMagnetCrystals.length - 1; i >= 0; i--) {
        const fc = this.flyingMagnetCrystals[i];
        if (fc.crystal.collected) {
          this.scene.remove(fc.mesh);
          this.flyingMagnetCrystals.splice(i, 1);
          continue;
        }
        const dir = new THREE.Vector3().subVectors(targetPos, fc.mesh.position);
        const dist = dir.length();
        if (dist < 0.42) {
          this.collectCrystalEntry(fc);
          this.scene.remove(fc.mesh);
          this.flyingMagnetCrystals.splice(i, 1);
        } else {
          dir.normalize();
          const pullSpeed = 16.5;
          fc.mesh.position.addScaledVector(dir, Math.min(dist, pullSpeed * dt));
          fc.mesh.rotation.y += dt * 10;
        }
      }
    }
  }

  private collectCrystalEntry(entry: CrystalVisualEntry): void {
    if (entry.crystal.collected) return;
    entry.crystal.collected = true;
    if (entry.mesh.parent) {
      entry.mesh.parent.remove(entry.mesh);
    }

    const newBalance = this.skinStore.addCrystals(1);
    this.ui.updateCrystals(newBalance);
    this.addScore(8 * this.currentLevel);
    this.sound.playCrystalCollect();
    this.particles.emitBurst(this.ballGroup.position, 8, '#2df8c5', 3.6, 0.85, 10);
  }

  private onDrillThroughFloor(floor: FloorData): boolean {
    floor.passed = true;
    this.recordFloorDescended();

    // Kattaki alınmamış kristal varsa dalış sırasında otomatik topla
    for (const cEntry of this.crystalVisuals) {
      if (cEntry.floor.index === floor.index && !cEntry.crystal.collected) {
        this.collectCrystalEntry(cEntry);
      }
    }

    const drillPoints = 22 * this.currentLevel;
    this.addScore(drillPoints);

    const fGroup = this.floorGroups[floor.index];
    if (fGroup) {
      this.particles.launchFloorSlices(fGroup, this.towerAngle, true);
    }

    const impactPos = new THREE.Vector3(0, floor.y + 0.08, BALL_ORBIT_RADIUS);
    this.particles.emitBurst(impactPos, 18, '#fde047', 6.2, 1.25, 17);
    this.particles.emitBurst(impactPos, 12, '#2df8c5', 5.4, 1.1, 16);
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
    this.sound.playSmashFloor();

    this.drillFloorsRemaining = Math.max(0, this.drillFloorsRemaining - 1);
    this.syncEffectUI();

    if (this.drillFloorsRemaining === 0) {
      // Kuyu dibine gelinmediyse yukarı zıpla
      if (floor.index < this.levelData.floors.length - 1) {
        this.ballY = floor.y + BALL_RADIUS;
        this.ballVy = BOUNCE_VELOCITY * 1.05;
        this.squashFactor = 0.52;
        this.updateBallChargeVisuals();
        return true;
      }
      this.updateBallChargeVisuals();
    }

    return false;
  }

  private onPassFloorThroughGap(floor: FloorData): void {
    floor.passed = true;
    this.recordFloorDescended();
    this.streak++;

    const floorPoints = (10 + Math.min(this.streak, 6) * 4) * this.currentLevel;
    this.addScore(floorPoints);

    this.ui.updateStreak(this.streak);
    this.ui.spawnPopup(`+${floorPoints}`, false);
    this.updateBallChargeVisuals();
    this.sound.playPassFloor(this.streak);

    const fGroup = this.floorGroups[floor.index];
    if (fGroup) {
      this.particles.launchFloorSlices(fGroup, this.towerAngle, false);
    }
  }

  private onSmashFloor(floor: FloorData): void {
    floor.passed = true;
    this.recordFloorDescended();

    const bonusMultiplier = Math.max(1, this.streak - 1);
    const smashBonus = 25 * this.currentLevel * bonusMultiplier;
    this.addScore(smashBonus);

    const title = SMASH_TITLES[Math.min(SMASH_TITLES.length - 1, this.streak - 3)];
    this.ui.spawnPopup(`${title} +${smashBonus}`, true);

    this.streak = 0;
    this.ui.updateStreak(0);
    this.updateBallChargeVisuals();

    this.ballY = floor.y + BALL_RADIUS;
    this.ballVy = BOUNCE_VELOCITY;
    this.squashFactor = 0.52;
    this.shakeIntensity = 0.28;

    const fGroup = this.floorGroups[floor.index];
    if (fGroup) {
      this.particles.launchFloorSlices(fGroup, this.towerAngle, true);
    }

    const impactPos = new THREE.Vector3(0, floor.y + 0.1, BALL_ORBIT_RADIUS);
    this.particles.emitBurst(impactPos, 24, '#2df8c5', 6.5, 1.35, 18);
    this.particles.emitBurst(impactPos, 14, '#7dd3fc', 5.0, 1.1, 16);
    this.sound.playSmashFloor();
  }

  private findSliceCoveringSector(
    floor: FloorData,
    sector: number
  ): ContiguousSlice | null {
    for (const slice of floor.slices) {
      if (slice.broken) continue;
      for (let k = 0; k < slice.span; k++) {
        if (modSector(slice.startSector + k) === sector) {
          return slice;
        }
      }
    }
    return null;
  }

  /**
   * Güvenli buz veya Çatlak İnce Buz üzerine iniş.
   * Çatlak ince buzda 1. sekmede çatlar, 2. sekmede kırılıp boşluk açar!
   */
  private onSafeOrCrackedBounce(
    floor: FloorData,
    localAngle: number,
    hitSector: number
  ): void {
    this.ballY = floor.y + BALL_RADIUS;
    this.ballVy = BOUNCE_VELOCITY;
    this.squashFactor = 0.58;

    if (this.streak > 0) {
      this.streak = 0;
      this.ui.updateStreak(0);
      this.updateBallChargeVisuals();
    }

    const slice = this.findSliceCoveringSector(floor, hitSector);
    if (slice && slice.type === 'CRACKED' && !slice.broken) {
      slice.hits++;
      const fGroup = this.floorGroups[floor.index];
      let sliceMesh: THREE.Mesh | null = null;
      if (fGroup) {
        for (const ch of fGroup.children) {
          if (ch instanceof THREE.Mesh && ch.userData.sliceId === slice.id) {
            sliceMesh = ch;
            break;
          }
        }
      }

      const impactPos = new THREE.Vector3(0, floor.y + 0.06, BALL_ORBIT_RADIUS);
      if (slice.hits === 1) {
        if (sliceMesh) {
          sliceMesh.material = this.assets.crackedDamagedMaterial;
        }
        this.particles.emitBurst(impactPos, 12, '#ffffff', 3.6, 0.9, 15);
        this.sound.playIceCrack();
        return;
      } else {
        // 2. zıplama: ince buz tamamen kırılır ve altında yeni bir boşluk açılır!
        slice.broken = true;
        for (let k = 0; k < slice.span; k++) {
          floor.sectors[modSector(slice.startSector + k)] = 'GAP';
        }
        if (sliceMesh) {
          this.particles.launchSingleSlice(sliceMesh, this.towerAngle);
        }
        this.particles.emitBurst(impactPos, 18, '#67e8f9', 5.0, 1.1, 16);
        this.ui.spawnPopup('İNCE BUZ KIRILDI!', false);
        this.sound.playSmashFloor();
        return;
      }
    }

    this.addFrostDecal(floor.index, localAngle);
    this.particles.emitBurst(
      new THREE.Vector3(0, floor.y + 0.05, BALL_ORBIT_RADIUS),
      8,
      '#d8f3ff',
      2.9,
      0.8,
      15
    );
    this.sound.playBounce();
  }

  /**
   * Kor dilimine temas: Kalkan varsa koru dondurup hayat kurtarır, yoksa Oyun Bitti!
   */
  private onHitEmber(floor: FloorData): void {
    if (this.hasShield) {
      this.hasShield = false;
      this.freezeFloorEmbers(floor);
      this.updateBallChargeVisuals();
      this.syncEffectUI();

      this.ballY = floor.y + BALL_RADIUS;
      this.ballVy = BOUNCE_VELOCITY;
      this.squashFactor = 0.54;
      this.shakeIntensity = 0.22;

      const savePos = new THREE.Vector3(0, floor.y + 0.1, BALL_ORBIT_RADIUS);
      this.particles.emitBurst(savePos, 22, '#38bdf8', 6.0, 1.25, 14);
      this.particles.emitBurst(savePos, 14, '#ffffff', 4.6, 1.0, 14);
      this.ui.spawnPopup('KALKAN KORUDU!', true);
      this.sound.playShieldSave();
      return;
    }

    this.phase = 'GAME_OVER';
    this.drillFloorsRemaining = 0;
    this.slowTimeRemaining = 0;
    this.magnetTimeRemaining = 0;
    this.syncEffectUI();

    this.ballY = floor.y + BALL_RADIUS;
    this.ballVy = 0;
    this.squashFactor = 0.5;
    this.shakeIntensity = 0.34;

    const hitPos = new THREE.Vector3(0, floor.y + 0.08, BALL_ORBIT_RADIUS);
    this.particles.emitBurst(hitPos, 24, '#ff4d1a', 5.6, 1.25, 16);
    this.particles.emitBurst(hitPos, 14, '#ffb347', 4.4, 0.95, 14);
    this.sound.playEmberHit();

    this.ui.showGameOver(
      this.score,
      this.highScore,
      this.runTotalFloorsDescended,
      this.currentLevel,
      this.newRecordInRun
    );
  }

  /**
   * Tüm normal katlar geçildiğinde kürenin kombo/dalış enerjisine göre
   * 2x, 3x veya 5x çarpan halkalarına doğru final inişini başlatır.
   */
  private beginFinaleDrop(): void {
    if (this.phase !== 'PLAYING') return;

    if (this.drillFloorsRemaining > 0 || this.streak >= 4) {
      this.finaleTargetMultiplier = 5;
    } else if (this.streak >= 2) {
      this.finaleTargetMultiplier = 3;
    } else {
      this.finaleTargetMultiplier = 2;
    }

    this.phase = 'FINALE_DROP';
    this.drillFloorsRemaining = 0;
    this.slowTimeRemaining = 0;
    this.syncEffectUI();
    this.ui.updateProgress(1);
    this.ballVy = Math.min(this.ballVy, -19.5);
  }

  private stepFinaleDrop(dt: number): void {
    this.ballVy = Math.max(-22.0, this.ballVy - GRAVITY * dt);
    this.ballY += this.ballVy * dt;
    if (this.ballY < this.lowestBallY) {
      this.lowestBallY = this.ballY;
    }

    const nextBottom = this.ballY - BALL_RADIUS;

    for (let i = 0; i < this.levelData.multiplierRings.length; i++) {
      const mRing: MultiplierRingData = this.levelData.multiplierRings[i];
      if (mRing.broken) continue;

      if (nextBottom <= mRing.y) {
        if (mRing.multiplier < this.finaleTargetMultiplier && mRing.breakable) {
          // Daha yüksek çarpana inmek için bu çarpan halkasını parçala!
          mRing.broken = true;
          const mGroup = this.multiplierGroups[i];
          if (mGroup) {
            this.particles.launchFloorSlices(mGroup, this.towerAngle, true);
          }
          const burstColor = mRing.multiplier === 2 ? '#38bdf8' : '#c084fc';
          const hitPos = new THREE.Vector3(0, mRing.y + 0.1, BALL_ORBIT_RADIUS);
          this.particles.emitBurst(hitPos, 24, burstColor, 6.6, 1.3, 16);
          this.shakeIntensity = 0.25;
          this.sound.playSmashFloor();
          this.ui.spawnPopup(`${mRing.multiplier}x AŞILDI!`, true);
        } else {
          // Hedef çarpan halkasına (2x, 3x veya 5x) kondu!
          this.completeLevelOnMultiplier(mRing);
          break;
        }
      }
    }
  }

  private completeLevelOnMultiplier(mRing: MultiplierRingData): void {
    this.phase = 'LEVEL_COMPLETE';
    this.landedMultiplierY = mRing.y;
    this.ballY = mRing.y + BALL_RADIUS;
    this.ballVy = BOUNCE_VELOCITY * 1.12;
    this.squashFactor = 0.54;
    this.updateBallChargeVisuals();

    const mult = mRing.multiplier;
    const clearBonus = 50 * this.currentLevel * mult;
    const bonusCrystals = mult === 5 ? 8 : mult === 3 ? 5 : 3;

    this.addScore(clearBonus);
    const totalCrystals = this.skinStore.addCrystals(bonusCrystals);
    this.ui.updateCrystals(totalCrystals);
    this.ui.spawnPopup(`${mult}x BONUS! +${clearBonus}`, true);

    this.ui.saveLevel(this.currentLevel + 1);

    const winPos = new THREE.Vector3(0, mRing.y + 0.2, BALL_ORBIT_RADIUS);
    this.particles.emitBurst(winPos, 28, '#fde047', 7.0, 1.35, 13);
    this.particles.emitBurst(winPos, 22, '#2df8c5', 6.0, 1.25, 13);
    this.sound.playLevelComplete(mult);

    this.ui.showLevelComplete(
      this.currentLevel,
      mult,
      bonusCrystals,
      this.score,
      this.runTotalFloorsDescended,
      this.highScore
    );
  }

  private applyRotationWithSideCollision(deltaAngle: number): void {
    if (deltaAngle === 0) return;
    const prevTowerAngle = this.towerAngle;
    this.towerAngle += deltaAngle;

    if (this.drillFloorsRemaining > 0) {
      this.towerGroup.rotation.y = this.towerAngle;
      return;
    }

    const ballBottom = this.ballY - BALL_RADIUS;
    const ballTop = this.ballY + BALL_RADIUS;
    const sideHalfAngle = 0.085;

    for (const floor of this.levelData.floors) {
      if (floor.passed) continue;
      const floorTop = floor.y;
      const floorBot = floor.y - FLOOR_THICKNESS;

      if (ballBottom < floorTop - 0.04 && ballTop > floorBot + 0.04) {
        const localAngle = this.getLocalBallAngle();
        const cType = floor.sectors[angleToSector(localAngle)];
        const lType = floor.sectors[angleToSector(localAngle - sideHalfAngle)];
        const rType = floor.sectors[angleToSector(localAngle + sideHalfAngle)];

        if (cType !== 'GAP' || lType !== 'GAP' || rType !== 'GAP') {
          if (this.streak >= 3) {
            this.onSmashFloor(floor);
            return;
          }
          if (cType === 'EMBER' || lType === 'EMBER' || rType === 'EMBER') {
            this.onHitEmber(floor);
            return;
          }
          this.towerAngle = prevTowerAngle;
          this.input.resetMomentum();
          break;
        }
      }
    }

    this.towerGroup.rotation.y = this.towerAngle;
  }

  private evaluateLanding(
    floor: FloorData,
    localAngle: number
  ): { type: SectorType; sector: number } {
    const edgeHalfAngle = 0.085;
    const centerSec = angleToSector(localAngle);
    const center = floor.sectors[centerSec];
    if (center !== 'GAP') {
      return { type: center, sector: centerSec };
    }

    const leftSec = angleToSector(localAngle - edgeHalfAngle);
    const rightSec = angleToSector(localAngle + edgeHalfAngle);
    const left = floor.sectors[leftSec];
    const right = floor.sectors[rightSec];

    if (left === 'GAP' && right === 'GAP') {
      return { type: 'GAP', sector: centerSec };
    }
    if (isSafeSector(left)) {
      return { type: left, sector: leftSec };
    }
    if (isSafeSector(right)) {
      return { type: right, sector: rightSec };
    }
    return { type: 'EMBER', sector: left === 'EMBER' ? leftSec : rightSec };
  }

  private stepGameplay(dt: number): void {
    // Süreli güç sayaçlarını gerçek zamanla (dt) güncelle
    let timersDirty = false;
    if (this.slowTimeRemaining > 0) {
      this.slowTimeRemaining = Math.max(0, this.slowTimeRemaining - dt);
      timersDirty = true;
    }
    if (this.magnetTimeRemaining > 0) {
      this.magnetTimeRemaining = Math.max(0, this.magnetTimeRemaining - dt);
      timersDirty = true;
    }
    if (timersDirty) {
      this.syncEffectUI();
    }

    // 1. Kule döndürme her zaman tam tepki hızında (Buz Zamanı aktifken bile parmak gecikmez!)
    const rotDelta = this.input.consumeRotationDelta(dt, this.phase === 'PLAYING');
    if (rotDelta !== 0 && this.phase === 'PLAYING') {
      this.applyRotationWithSideCollision(rotDelta);
      if (this.phase !== 'PLAYING') return;
    } else {
      this.towerGroup.rotation.y = this.towerAngle;
    }

    const preMoveAngle = this.getLocalBallAngle();
    this.checkCollectibles(preMoveAngle, dt);

    // 2. Küre dikey hareketi (Buz Zamanı aktifken yerçekimi ve düşüş %56 hızında ağır çekim!)
    const physDt =
      this.slowTimeRemaining > 0 && this.drillFloorsRemaining === 0 ? dt * 0.56 : dt;

    const prevY = this.ballY;
    if (this.drillFloorsRemaining > 0) {
      this.ballVy = DRILL_FALL_SPEED;
    } else {
      const maxFall = this.streak >= 3 ? MAX_CHARGED_FALL_SPEED : MAX_FALL_SPEED;
      this.ballVy = Math.max(maxFall, this.ballVy - GRAVITY * physDt);
    }
    this.ballY += this.ballVy * physDt;

    const prevBottom = prevY - BALL_RADIUS;
    const nextBottom = this.ballY - BALL_RADIUS;
    const localAngle = this.getLocalBallAngle();

    this.checkCollectibles(localAngle, dt);

    // 3. Süpürmeli (swept) kat çarpışma kontrolü
    if (this.ballVy < 0) {
      for (const floor of this.levelData.floors) {
        if (floor.passed) continue;

        if (this.drillFloorsRemaining > 0) {
          if (nextBottom <= floor.y) {
            const stoppedDrill = this.onDrillThroughFloor(floor);
            if (stoppedDrill) {
              break;
            }
          }
          continue;
        }

        if (prevBottom >= floor.y - 0.03 && nextBottom <= floor.y) {
          const hit = this.evaluateLanding(floor, localAngle);

          if (hit.type === 'GAP') {
            if (nextBottom <= floor.y - 0.1) {
              this.onPassFloorThroughGap(floor);
            }
          } else if (this.streak >= 3) {
            this.onSmashFloor(floor);
            break;
          } else if (isSafeSector(hit.type)) {
            this.onSafeOrCrackedBounce(floor, localAngle, hit.sector);
            break;
          } else {
            this.onHitEmber(floor);
            break;
          }
        } else if (nextBottom < floor.y - 0.1) {
          this.onPassFloorThroughGap(floor);
        }
      }
    }

    // 4. Tüm normal katlar geçildiyse veya finishY hizasına inildiyse Çarpan Halkaları finaline geç!
    if (this.phase === 'PLAYING') {
      const allFloorsPassed = this.levelData.floors.every((f) => f.passed);
      if (allFloorsPassed || this.ballY - BALL_RADIUS <= this.levelData.finishY + 0.15) {
        for (const floor of this.levelData.floors) {
          if (!floor.passed) {
            if (this.drillFloorsRemaining > 0) {
              this.onDrillThroughFloor(floor);
            } else {
              this.onPassFloorThroughGap(floor);
            }
          }
        }
        this.beginFinaleDrop();
      }
    }

    if (this.ballY < this.lowestBallY) {
      this.lowestBallY = this.ballY;
    }
    const totalDepth = Math.max(1, Math.abs(this.levelData.finishY));
    const progress = Math.max(0, Math.min(1, -this.lowestBallY / totalDepth));
    this.ui.updateProgress(progress);

    this.updateShadowPosition(localAngle);

    // 5. Kutup / Görünüm izi parçacıkları
    this.trailTimer += dt;
    const isDrill = this.drillFloorsRemaining > 0;
    const isCharged = this.streak >= 3;
    const trailInterval = isDrill ? 0.014 : isCharged ? 0.022 : 0.05;
    if (this.trailTimer >= trailInterval && this.ballVy < -1.5) {
      this.trailTimer = 0;
      const skinTrail = this.skinStore.getActiveSkin().trailColor;
      this.particles.emitTrail(
        this.ballGroup.position,
        isDrill ? 'drill' : isCharged ? 'charged' : 'normal',
        skinTrail
      );
    }
  }

  private updateShadowPosition(localAngle: number): void {
    if (this.drillFloorsRemaining > 0 || this.phase === 'FINALE_DROP') {
      this.shadowMesh.visible = false;
      return;
    }

    let surfaceY = this.levelData.finishY;
    let foundSurface = true;

    for (const floor of this.levelData.floors) {
      if (floor.passed) continue;
      if (floor.y <= this.ballY - BALL_RADIUS + 0.05) {
        const secType = floor.sectors[angleToSector(localAngle)];
        if (secType !== 'GAP') {
          surfaceY = floor.y;
          foundSurface = true;
        } else {
          foundSurface = false;
        }
        break;
      }
    }

    if (!foundSurface) {
      this.shadowMesh.visible = false;
      return;
    }

    const heightDiff = Math.max(0, this.ballY - BALL_RADIUS - surfaceY);
    if (heightDiff > 4.0) {
      this.shadowMesh.visible = false;
    } else {
      this.shadowMesh.visible = true;
      this.shadowMesh.position.y = surfaceY + 0.015;
      const s = Math.max(0.35, 1.0 - heightDiff * 0.25);
      this.shadowMesh.scale.setScalar(s);
    }
  }

  private updateVisualsAndCamera(dt: number): void {
    for (const entry of this.pickupVisuals) {
      if (entry.floor.passed || entry.floor.powerUp?.collected) continue;
      entry.group.position.y =
        0.54 + Math.sin(this.elapsed * 4.2 + entry.floor.index) * 0.1;
      entry.group.rotation.y = this.elapsed * 2.8;
    }

    for (const cEntry of this.crystalVisuals) {
      if (cEntry.crystal.collected || cEntry.magnetized || cEntry.floor.passed) continue;
      cEntry.mesh.position.y =
        cEntry.crystal.yOffset + Math.sin(this.elapsed * 5.0 + cEntry.crystal.id) * 0.06;
      cEntry.mesh.rotation.y = this.elapsed * 3.4 + cEntry.crystal.id;
    }

    this.squashFactor += (1.0 - this.squashFactor) * Math.min(1, dt * 16);
    const stretchVel =
      this.phase === 'PLAYING' || this.phase === 'FINALE_DROP'
        ? Math.min(0.32, Math.abs(this.ballVy) * 0.014)
        : 0;
    const scaleY = this.squashFactor * (1 + stretchVel);
    const scaleXZ = (2.0 - this.squashFactor) * (1 - stretchVel * 0.42);

    this.ballMesh.scale.set(scaleXZ, scaleY, scaleXZ);
    this.ballMesh.rotation.x += dt * 2.4;
    this.ballMesh.rotation.z -= dt * 1.3;

    const auraPulse = 1.0 + Math.sin(this.elapsed * 14) * 0.14;
    this.ballAuraMesh.scale.setScalar(
      this.drillFloorsRemaining > 0 ? auraPulse * 1.18 : auraPulse
    );
    this.ballAuraMesh.rotation.y -= dt * 4.2;

    if (this.ballShieldMesh.visible) {
      this.ballShieldMesh.rotation.y += dt * 2.6;
      this.ballShieldMesh.rotation.x -= dt * 1.8;
    }

    this.ballGroup.position.y = this.ballY;

    if (this.phase === 'LEVEL_COMPLETE') {
      this.ballVy -= GRAVITY * dt;
      this.ballY += this.ballVy * dt;
      if (this.ballY - BALL_RADIUS <= this.landedMultiplierY) {
        this.ballY = this.landedMultiplierY + BALL_RADIUS;
        this.ballVy = BOUNCE_VELOCITY * 0.85;
        this.squashFactor = 0.68;
      }
      this.towerAngle += dt * 0.7;
      this.towerGroup.rotation.y = this.towerAngle;
    }

    const desiredTargetY = Math.min(this.cameraTargetY, this.lowestBallY);
    const camFollowSpeed =
      this.drillFloorsRemaining > 0 || this.phase === 'FINALE_DROP' ? 15.5 : 8.5;
    this.cameraTargetY +=
      (desiredTargetY - this.cameraTargetY) * Math.min(1, dt * camFollowSpeed);

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeIntensity > 0.002) {
      shakeX = (Math.random() - 0.5) * this.shakeIntensity;
      shakeY = (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity *= Math.exp(-12 * dt);
    } else {
      this.shakeIntensity = 0;
    }

    const camY = this.cameraTargetY + this.camDist * 0.46 + shakeY;
    const camZ = this.camDist * 0.89;
    this.camera.position.set(shakeX, camY, camZ);
    this.camera.lookAt(0, this.cameraTargetY - 1.55, 0);

    this.aurora.update(this.elapsed, this.cameraTargetY);
    this.particles.update(dt, this.elapsed, this.cameraTargetY);

    this.assets.finishRuneMaterial.opacity = 0.68 + Math.sin(this.elapsed * 3.5) * 0.22;
  }

  public start(): void {
    this.lastTime = performance.now();
    const tick = (now: number): void => {
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(0.045, Math.max(0.0001, rawDt));

      if (!this.pausedByShop) {
        this.elapsed += dt;
        if (this.phase === 'PLAYING') {
          this.stepGameplay(dt);
        } else if (this.phase === 'FINALE_DROP') {
          this.stepFinaleDrop(dt);
        }
        this.updateVisualsAndCamera(dt);
      }

      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
