import * as THREE from 'three';
import { SoundEngine } from './audio';
import {
  AssetLibrary,
  AuroraBackdrop,
  BALL_ORBIT_RADIUS,
  BALL_RADIUS,
  BallEvolutionVisuals,
  FLOOR_THICKNESS,
  PILLAR_RADIUS
} from './geometry';
import { InputController } from './input';
import {
  BONUS_FLOOR_SPACING,
  FLOOR_SPACING,
  generateLevel,
  getDifficultyTier
} from './levelGenerator';
import { ParticleSystem } from './particles';
import { KEYS_PER_REWARD, SkinStore } from './skins';
import { getThemeForLevel } from './themes';
import { createFigureModel, createKeyModel, disposeFigureModel } from './figures';
import {
  BonusFloorData,
  BonusMultiplier,
  ContiguousSlice,
  FloorCrystal,
  FloorData,
  GamePhase,
  GeneratedLevel,
  MAX_BONUS_MULTIPLIER,
  SECTOR_ANGLE,
  SECTOR_COUNT,
  SectorType,
  StreakForm,
  TOTAL_MAP_LEVELS
} from './types';
import { UIManager } from './ui';

const TAU = Math.PI * 2;
// Düşüş hızı %100'den %80'e ölçeklendi (zıplama tepe yüksekliği H = v²/(2g) sabit kalacak şekilde:
// tüm dikey hızlar ×0.80, yerçekimi ivmesi ×0.64)
const SPEED_SCALE = 0.8;
const GRAVITY = 28.0 * SPEED_SCALE * SPEED_SCALE; // 17.92
const BOUNCE_VELOCITY = 8.45 * SPEED_SCALE; // 6.76
const DRILL_FALL_SPEED = -23.5 * SPEED_SCALE; // -18.8
// Oyun içi tüm puan kazanımlarını 4'te 1'ine ölçekleyen genel puan çarpanı
const SCORE_MULTIPLIER = 0.25;

function scalePoints(rawPoints: number): number {
  return Math.max(1, Math.round(rawPoints * SCORE_MULTIPLIER));
}

interface PickupVisualEntry {
  floor: FloorData;
  group: THREE.Group;
  currentAngle: number;
  orbitSpeed: number; // Sütun etrafında açısal dönüş hızı (rad/sn)
}

interface CrystalVisualEntry {
  floor: FloorData;
  crystal: FloorCrystal;
  mesh: THREE.Mesh;
  centerAngle: number;
  magnetized: boolean;
}

interface KeyVisualEntry {
  floor: FloorData;
  group: THREE.Group;
  centerAngle: number;
}

interface BonusObstacleItem {
  mesh: THREE.Mesh;
  midAngle: number;
  triggered: boolean;
}

interface BonusFloorRevealEntry {
  bFloor: BonusFloorData;
  group: THREE.Group;
  obstacles: BonusObstacleItem[];
  floorDelay: number;
  obsDelay: number;
  floorTriggered: boolean;
  twistSign: number;
  done: boolean;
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

function computeStreakForm(streak: number): StreakForm {
  if (streak >= 15) return 3;
  if (streak >= 8) return 2;
  if (streak >= 3) return 1;
  return 0;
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
  private bonusFloorGroups: THREE.Group[] = [];
  private finishGateGroup: THREE.Group | null = null;
  private finaleStructureGroup: THREE.Group | null = null;
  private sanctuaryGroup: THREE.Group | null = null;
  private pickupVisuals: PickupVisualEntry[] = [];
  private crystalVisuals: CrystalVisualEntry[] = [];
  private flyingMagnetCrystals: CrystalVisualEntry[] = [];
  private pillarMesh: THREE.Mesh | null = null;
  private finalePillarMesh: THREE.Mesh | null = null;

  private ballGroup = new THREE.Group();
  private ballMesh: THREE.Mesh;
  private ballAuraMesh: THREE.Mesh;
  private ballShieldMesh: THREE.Mesh;
  private evoVisuals: BallEvolutionVisuals;
  private shadowMesh: THREE.Mesh;
  private ballLight: THREE.PointLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;

  private levelData!: GeneratedLevel;
  private phase: GamePhase = 'PLAYING';
  private pausedByShop = false;
  private pausedByUser = false;
  private pausedByMap = true;
  private pausedByReward = false;
  private keyVisuals: KeyVisualEntry[] = [];
  private bonusFloorReveals: BonusFloorRevealEntry[] = [];
  private bonusRevealElapsed = 0;
  private bonusTowerRevealing = false;
  private figureHolder: THREE.Group | null = null;

  private currentLevel = 1;
  private score = 0;
  private levelScoreEarned = 0;
  private highScore = 0;
  private newRecordInRun = false;

  private streak = 0;
  private currentForm: StreakForm = 0;
  private formExtraSmashRemaining = 0; // Form 2 çarptığında +1 kat, Form 3 çarptığında +2 kat daha deler!

  private floorsDescendedInLevel = 0;
  private runTotalFloorsDescended = 0;

  private drillFloorsRemaining = 0;
  private hasShield = false;
  private slowTimeRemaining = 0;
  private magnetTimeRemaining = 0;

  // Bitiş çizgisi sonrası 2x..6x bonus durumu
  private currentBonusMultiplier: BonusMultiplier = 1;
  private victorySurfaceY = 0;

  private towerAngle = -SECTOR_ANGLE * 0.5;
  private ballY = 1.1;
  private ballVy = 0;
  private squashFactor = 1.0;

  private lowestBallY = 0;
  private cameraTargetY = 0;
  private currentFov = 54;
  private baseCamDist = 11.2;
  private camPullback = 1.0;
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
    this.scene.fog = new THREE.Fog('#050b1a', 20, 48);

    this.camera = new THREE.PerspectiveCamera(
      54,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      90
    );

    this.assets = new AssetLibrary();
    this.aurora = new AuroraBackdrop();
    this.scene.add(this.aurora.group);
    this.scene.add(this.towerGroup);

    this.hemiLight = new THREE.HemisphereLight('#bfe9ff', '#07142b', 1.15);
    this.scene.add(this.hemiLight);

    const dirLight = new THREE.DirectionalLight('#e0f7ff', 1.35);
    dirLight.position.set(4.5, 11, 8.5);
    this.scene.add(dirLight);

    this.rimLight = new THREE.DirectionalLight('#2df8c5', 0.65);
    this.rimLight.position.set(-6, 4, -5);
    this.scene.add(this.rimLight);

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
    this.evoVisuals = this.assets.createBallEvolutionVisuals(this.ballGroup);
    this.ballGroup.position.set(0, this.ballY, BALL_ORBIT_RADIUS);

    this.ballLight = new THREE.PointLight('#2df8c5', 0, 6.5);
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
        this.applyActiveSkinModel();
        this.updateBallChargeVisuals();
      },
      onRewardToggle: (open) => {
        this.pausedByReward = open;
        this.input.resetMomentum();
      },
      onShopToggle: (open) => {
        this.pausedByShop = open;
        this.input.resetMomentum();
      },
      onPauseToggle: (paused) => {
        this.pausedByUser = paused;
        this.input.resetMomentum();
      },
      onMapToggle: (open) => {
        this.pausedByMap = open;
        this.input.resetMomentum();
      },
      onSelectLevelFromMap: (levelNumber) => {
        this.sound.unlock();
        this.loadLevel(levelNumber, false);
      },
      onPreviewLevelFromMap: () => {
        this.sound.unlock();
        this.sound.playBounce();
      },
      onTallyTick: (progress) => {
        this.sound.playTallyTick(progress);
      },
      onTallyFinish: () => {
        this.sound.playTallyFinish();
      }
    });

    this.sound = new SoundEngine(this.ui.loadMuted());
    this.applyActiveSkinModel();
    this.highScore = this.ui.loadHighScore();
    this.currentLevel = this.ui.loadMaxUnlockedLevel();

    this.input = new InputController(canvas, () => {
      this.sound.unlock();
      this.ui.hideDragHint();
    });

    window.addEventListener('resize', () => this.onResize());
    this.onResize();

    this.loadLevel(this.currentLevel, false);
    this.ui.openMap(this.currentLevel);
  }

  private updateCameraDistance(): void {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    // Sabit taban FOV (54°) üzerinden temel mesafeyi hesapla ki FOV açıldığında kamera yaklaşmasın!
    const baseFovRad = THREE.MathUtils.degToRad(54 * 0.5);
    const clampedAspect = Math.min(aspect, 0.72);
    this.baseCamDist = Math.max(10.6, 3.55 / (Math.tan(baseFovRad) * clampedAspect));
    this.camDist = this.baseCamDist * this.camPullback;
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.near = this.camDist + 5;
      this.scene.fog.far = this.camDist + 32;
    }
  }

  private onResize(): void {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);

    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.updateCameraDistance();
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
    if (this.finalePillarMesh) {
      this.finalePillarMesh.geometry.dispose();
      this.finalePillarMesh = null;
    }
    this.floorGroups = [];
    this.bonusFloorGroups = [];
    this.finishGateGroup = null;
    this.finaleStructureGroup = null;
    this.sanctuaryGroup = null;
    this.pickupVisuals = [];
    this.crystalVisuals = [];
    this.keyVisuals = [];
    this.bonusFloorReveals = [];
    this.bonusTowerRevealing = false;
    this.bonusRevealElapsed = 0;
  }

  private loadLevel(levelNumber: number, keepRunState: boolean): void {
    this.clearTowerMeshes();

    this.currentLevel = Math.max(1, Math.min(TOTAL_MAP_LEVELS, levelNumber));

    if (!keepRunState) {
      this.score = 0;
      this.newRecordInRun = false;
      this.runTotalFloorsDescended = 0;
    }
    this.hasShield = false;
    this.slowTimeRemaining = 0;
    this.magnetTimeRemaining = 0;

    this.levelData = generateLevel(this.currentLevel);
    this.phase = 'PLAYING';
    this.levelScoreEarned = 0;
    this.currentBonusMultiplier = 1;

    this.streak = 0;
    this.currentForm = 0;
    this.formExtraSmashRemaining = 0;
    this.floorsDescendedInLevel = 0;
    this.drillFloorsRemaining = 0;

    this.towerAngle = -SECTOR_ANGLE * 0.5;
    this.towerGroup.rotation.y = this.towerAngle;
    this.input.resetMomentum();

    // Bölüm aralığına göre bölge temasını (1-30, 31-50, 51-70, 71-89, 90-100) sahneye uygula
    const regionTheme = getThemeForLevel(this.currentLevel);
    this.renderer.setClearColor(regionTheme.bgHex, 1);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.set(regionTheme.bgHex);
    }
    this.hemiLight.color.set(regionTheme.hemiSkyHex);
    this.hemiLight.groundColor.set(regionTheme.hemiGroundHex);
    this.rimLight.color.set(regionTheme.rimLightHex);
    this.assets.applyTheme(regionTheme);
    this.aurora.applyTheme(regionTheme);
    this.particles.setAmbientSnowColor(regionTheme.snowHex);

    // A) ANA KUYU SÜTUNU (Yalnızca Bitiş Çizgisine kadar uzanan 10'gen Buzul Sütunu)
    const mainTopY = 12;
    const finishY = this.levelData.finishLineY;
    const mainPillarHeight = mainTopY - finishY;
    const pillarGeo = new THREE.CylinderGeometry(
      PILLAR_RADIUS,
      PILLAR_RADIUS,
      mainPillarHeight,
      10,
      1
    );
    this.pillarMesh = new THREE.Mesh(pillarGeo, this.assets.pillarMaterial);
    this.pillarMesh.position.y = finishY + mainPillarHeight * 0.5;
    this.towerGroup.add(this.pillarMesh);

    const ringStep = FLOOR_SPACING * 3;
    const glowGeo = new THREE.CylinderGeometry(
      PILLAR_RADIUS + 0.012,
      PILLAR_RADIUS + 0.012,
      0.08,
      10
    );
    for (let y = -ringStep * 0.5; y > finishY + 0.5; y -= ringStep) {
      const band = new THREE.Mesh(glowGeo, this.assets.pillarGlowRingMat);
      band.position.y = y;
      this.towerGroup.add(band);
    }

    // B) AYRI FİNAL KULESİ SÜTUNU (Bitiş çizgisi geçilene kadar tamamen gizli kalır!)
    this.finaleStructureGroup = new THREE.Group();
    this.finaleStructureGroup.position.y = finishY;
    this.finaleStructureGroup.visible = false;
    this.finaleStructureGroup.scale.set(1, 0.02, 1);
    this.towerGroup.add(this.finaleStructureGroup);

    const lowestY = this.levelData.sanctuaryBottomY - 6;
    const finaleHeight = finishY - lowestY;
    const finalePillarGeo = new THREE.CylinderGeometry(
      PILLAR_RADIUS * 0.9,
      PILLAR_RADIUS * 0.9,
      finaleHeight,
      6,
      1
    );
    this.finalePillarMesh = new THREE.Mesh(
      finalePillarGeo,
      this.assets.finalePillarMaterial
    );
    this.finalePillarMesh.position.y = -finaleHeight * 0.5;
    this.finaleStructureGroup.add(this.finalePillarMesh);

    const finaleRingGeo = new THREE.CylinderGeometry(
      PILLAR_RADIUS * 0.92,
      PILLAR_RADIUS * 0.92,
      0.09,
      6
    );
    for (
      let y = finishY - BONUS_FLOOR_SPACING * 0.5;
      y > this.levelData.sanctuaryBottomY;
      y -= BONUS_FLOOR_SPACING * 2
    ) {
      const goldBand = new THREE.Mesh(finaleRingGeo, this.assets.finalePillarRingMat);
      goldBand.position.y = y - finishY;
      this.finaleStructureGroup.add(goldBand);
    }

    // 1. Normal kuyu katları (zorluk kademesi 15 bölümde bir artar)
    const difficultyTier = getDifficultyTier(this.currentLevel);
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
        const startAngle = (floor.powerUp.sector + 0.5) * SECTOR_ANGLE;
        const orbitDir = floor.index % 2 === 0 ? 1 : -1;
        const orbitSpeed =
          orbitDir * (1.16 + difficultyTier * 0.08 + (floor.index % 3) * 0.2);
        pGroup.position.set(
          BALL_ORBIT_RADIUS * Math.sin(startAngle),
          0.54,
          BALL_ORBIT_RADIUS * Math.cos(startAngle)
        );
        fGroup.add(pGroup);
        this.pickupVisuals.push({
          floor,
          group: pGroup,
          currentAngle: startAngle,
          orbitSpeed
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

      if (floor.key) {
        const kGroup = createKeyModel();
        const kAngle = (floor.key.sector + 0.5) * SECTOR_ANGLE;
        kGroup.position.set(
          BALL_ORBIT_RADIUS * Math.sin(kAngle),
          floor.key.yOffset,
          BALL_ORBIT_RADIUS * Math.cos(kAngle)
        );
        fGroup.add(kGroup);
        this.keyVisuals.push({ floor, group: kGroup, centerAngle: kAngle });
      }

      this.towerGroup.add(fGroup);
      this.floorGroups.push(fGroup);
    }

    // 2. Bitiş Çizgisi Kapısı (temassız dış halka)
    this.finishGateGroup = this.assets.createFinishLineGate();
    this.finishGateGroup.position.y = this.levelData.finishLineY;
    this.towerGroup.add(this.finishGateGroup);

    // 3. Oynanabilir 2x..20x Bonus Katmanları (bitiş çizgisi geçilene kadar katmanlar da engeller de tamamen gizlidir)
    this.assets.finaleObstacleMaterial.emissiveIntensity = 0.95;
    for (const bFloor of this.levelData.bonusFloors) {
      const bGroup = this.assets.createBonusFloorGroup(bFloor);
      this.towerGroup.add(bGroup);
      this.bonusFloorGroups.push(bGroup);

      const obstacles: BonusObstacleItem[] = [];
      for (const ch of bGroup.children) {
        if (ch instanceof THREE.Mesh && ch.userData.isBonusObstacle) {
          obstacles.push({
            mesh: ch,
            midAngle: (ch.userData.midAngle as number) ?? 0,
            triggered: false
          });
        }
      }

      const floorDelay = bFloor.bonusIndex * 0.032;
      this.bonusFloorReveals.push({
        bFloor,
        group: bGroup,
        obstacles,
        floorDelay,
        obsDelay: floorDelay + 0.045,
        floorTriggered: false,
        twistSign: bFloor.bonusIndex % 2 === 0 ? 1 : -1,
        done: false
      });
    }

    // 4. 20x Nihai Ödül Tabanı (Final Kulesi sütunuyla birlikte gizli başlar, çizgi geçilince açılır)
    this.sanctuaryGroup = this.assets.createSanctuaryPedestal();
    this.sanctuaryGroup.position.y = this.levelData.sanctuaryBottomY - finishY;
    this.finaleStructureGroup.add(this.sanctuaryGroup);

    this.ballY = 1.25;
    this.ballVy = 0;
    this.squashFactor = 1.0;
    this.lowestBallY = 0;
    this.cameraTargetY = 0;
    this.currentFov = 54;
    this.camPullback = 1.0;
    this.camera.fov = 54;
    this.camera.updateProjectionMatrix();
    this.updateCameraDistance();
    this.shakeIntensity = 0;
    this.victorySurfaceY = this.levelData.sanctuaryBottomY;

    this.ballShieldMesh.visible = this.hasShield;
    this.ballGroup.position.set(0, this.ballY, BALL_ORBIT_RADIUS);
    this.updateBallChargeVisuals();

    this.ui.hideModals();
    this.pausedByShop = false;
    this.pausedByUser = false;
    this.ui.updateHUD(this.score, this.highScore, this.currentLevel);
    this.ui.updateFloorsDescended(
      0,
      this.levelData.floors.length,
      this.runTotalFloorsDescended,
      false
    );
    this.ui.updateBonusStageBadge(false, 1);
    this.syncEffectUI();
    this.ui.updateProgress(0);
    this.ui.updateStreak(0, 0);
    this.ui.updateKeys(this.skinStore.getKeys(), false);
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
    if (this.currentLevel >= TOTAL_MAP_LEVELS) {
      this.ui.hideModals();
      this.ui.openMap(TOTAL_MAP_LEVELS);
      return;
    }
    this.loadLevel(this.currentLevel + 1, true);
  }

  private addScore(points: number, countTowardLevelBase = true): void {
    const rounded = Math.floor(points);
    this.score += rounded;
    if (countTowardLevelBase) {
      this.levelScoreEarned += rounded;
    }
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

  /** Final Kulesindeki kendi kendine dönen bonus katmanlarının küre altındaki gerçek yerel açısı */
  private getBonusFloorLocalAngle(bFloor: BonusFloorData): number {
    return (((-(this.towerAngle + bFloor.spinOffset)) % TAU) + TAU) % TAU;
  }

  private advanceSpinningBonusFloors(dt: number): void {
    for (const bFloor of this.levelData.bonusFloors) {
      if (bFloor.passed || bFloor.spinSpeed === 0) continue;
      bFloor.spinOffset = (bFloor.spinOffset + bFloor.spinSpeed * dt) % TAU;
      const bGroup = this.bonusFloorGroups[bFloor.bonusIndex];
      if (bGroup) {
        bGroup.rotation.y = bFloor.spinOffset;
      }
    }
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

  /**
   * Kürenin 3 Evrim Formuna (Form 1: 3+ kat, Form 2: 8+ kat, Form 3: 15+ kat)
   * göre görünümünü, halesini, kuyruk konisini, plazma halkalarını ve güneş tacını günceller.
   */
  private updateBallChargeVisuals(): void {
    this.ballShieldMesh.visible = this.hasShield;

    if (this.drillFloorsRemaining > 0) {
      this.assets.ballMaterial.color.set('#fde047');
      this.assets.ballMaterial.emissive.set('#f59e0b');
      this.assets.ballMaterial.emissiveIntensity = 1.15;
      this.assets.ballAuraMaterial.color.set('#fde047');
      this.assets.ballAuraMaterial.opacity = 0.55;
      this.ballLight.color.set('#fde047');
      this.ballLight.intensity = 3.4;

      this.evoVisuals.tailCone.visible = true;
      this.evoVisuals.tailMat.color.set('#fde047');
      this.evoVisuals.tailMat.opacity = 0.48;
      this.evoVisuals.tailCone.scale.set(1.2, 1.6, 1.2);
      this.evoVisuals.gyroRing1.visible = true;
      this.evoVisuals.gyroRing2.visible = true;
      this.evoVisuals.gyroMat.color.set('#2df8c5');
      this.evoVisuals.coronaCrown.visible = false;
      return;
    }

    const skin = this.skinStore.getActiveSkin();

    if (this.currentForm === 3) {
      // 3. FORM (15+ Kat): SÜPERNOVA METEORU (Akkor Altın-Kızıl Güneş + Korona Tacı + Dev Kuyruk)
      this.assets.ballMaterial.color.set('#ffffff');
      this.assets.ballMaterial.emissive.set('#ff6b00');
      this.assets.ballMaterial.emissiveIntensity = 1.35;
      this.assets.ballAuraMaterial.color.set('#fde047');
      this.assets.ballAuraMaterial.opacity = 0.62;
      this.ballLight.color.set('#fde047');
      this.ballLight.intensity = 4.2;

      this.evoVisuals.tailCone.visible = true;
      this.evoVisuals.tailMat.color.set('#ff7b00');
      this.evoVisuals.tailMat.opacity = 0.55;
      this.evoVisuals.tailCone.scale.set(1.38, 1.9, 1.38);

      this.evoVisuals.gyroRing1.visible = true;
      this.evoVisuals.gyroRing2.visible = true;
      this.evoVisuals.gyroMat.color.set('#fde047');

      this.evoVisuals.coronaCrown.visible = true;
      this.evoVisuals.coronaMat.color.set('#fde047');
    } else if (this.currentForm === 2) {
      // 2. FORM (8-14 Kat): FIRTINA KÜRESİ (Elektrik Moru/Pembe + Çift Plazma Jiroskop Halkası)
      this.assets.ballMaterial.color.set('#f5d0fe');
      this.assets.ballMaterial.emissive.set('#c026d3');
      this.assets.ballMaterial.emissiveIntensity = 1.12;
      this.assets.ballAuraMaterial.color.set('#e879f9');
      this.assets.ballAuraMaterial.opacity = 0.48;
      this.ballLight.color.set('#e879f9');
      this.ballLight.intensity = 3.2;

      this.evoVisuals.tailCone.visible = true;
      this.evoVisuals.tailMat.color.set('#d946ef');
      this.evoVisuals.tailMat.opacity = 0.44;
      this.evoVisuals.tailCone.scale.set(1.15, 1.48, 1.15);

      this.evoVisuals.gyroRing1.visible = true;
      this.evoVisuals.gyroRing2.visible = true;
      this.evoVisuals.gyroMat.color.set('#e879f9');

      this.evoVisuals.coronaCrown.visible = false;
    } else if (this.currentForm === 1) {
      // 1. FORM (3-7 Kat): BUZ KIRAN (Turkuaz Kutup Alevi + Süpersonik Koni)
      this.assets.ballMaterial.color.set('#7efce0');
      this.assets.ballMaterial.emissive.set('#2df8c5');
      this.assets.ballMaterial.emissiveIntensity = 0.95;
      this.assets.ballAuraMaterial.color.set('#2df8c5');
      this.assets.ballAuraMaterial.opacity = 0.38;
      this.ballLight.color.set('#2df8c5');
      this.ballLight.intensity = 2.4;

      this.evoVisuals.tailCone.visible = true;
      this.evoVisuals.tailMat.color.set('#2df8c5');
      this.evoVisuals.tailMat.opacity = 0.34;
      this.evoVisuals.tailCone.scale.set(0.95, 1.05, 0.95);

      this.evoVisuals.gyroRing1.visible = false;
      this.evoVisuals.gyroRing2.visible = false;
      this.evoVisuals.coronaCrown.visible = false;
    } else {
      // NORMAL FORM (0-2 Kat)
      this.assets.ballMaterial.color.set(skin.baseColor);
      this.assets.ballMaterial.emissive.set(skin.emissiveColor);
      this.assets.ballMaterial.emissiveIntensity = 0.4 + this.streak * 0.14;
      this.assets.ballAuraMaterial.color.set('#2df8c5');
      this.assets.ballAuraMaterial.opacity = this.streak === 2 ? 0.14 : 0.0;
      this.ballLight.color.set(skin.trailColor);
      this.ballLight.intensity = 0.4 + this.streak * 0.45;

      this.evoVisuals.tailCone.visible = false;
      this.evoVisuals.gyroRing1.visible = false;
      this.evoVisuals.gyroRing2.visible = false;
      this.evoVisuals.coronaCrown.visible = false;
    }
  }

  private resetStreakAndForms(): void {
    this.streak = 0;
    this.currentForm = 0;
    this.formExtraSmashRemaining = 0;
    this.ui.updateStreak(0, 0);
    this.updateBallChargeVisuals();
  }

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

    const freezeBonus = scalePoints(40 * this.currentLevel);
    this.sound.playFreezeWave();
    this.ui.spawnPopup(
      totalFrozenSlices > 0 ? 'KORLAR DONDU! (5 KAT)' : `SIFIRIN ALTINDA! +${freezeBonus}`,
      'smash'
    );
    if (totalFrozenSlices === 0) {
      this.addScore(freezeBonus);
    }

    const wavePos = new THREE.Vector3(0, this.ballY - 0.3, BALL_ORBIT_RADIUS);
    this.particles.emitBurst(wavePos, 26, '#67e8f9', 6.8, 1.3, 8);
    this.particles.emitBurst(wavePos, 16, '#ffffff', 5.2, 1.0, 8);
  }

  private advanceOrbitingPickups(stepDt: number): void {
    for (const entry of this.pickupVisuals) {
      if (entry.floor.passed || entry.floor.powerUp?.collected) continue;
      entry.currentAngle =
        (((entry.currentAngle + entry.orbitSpeed * stepDt) % TAU) + TAU) % TAU;
      entry.group.position.x = BALL_ORBIT_RADIUS * Math.sin(entry.currentAngle);
      entry.group.position.z = BALL_ORBIT_RADIUS * Math.cos(entry.currentAngle);
    }
  }

  private checkCollectibles(localAngle: number, dt: number): void {
    for (const entry of this.pickupVisuals) {
      const pu = entry.floor.powerUp;
      if (!pu || pu.collected || entry.floor.passed) continue;

      const pickupY = entry.floor.y + 0.54;
      if (Math.abs(this.ballY - pickupY) > 0.68) continue;

      const dAngle = shortestAngleDiff(localAngle, entry.currentAngle);
      if (dAngle <= SECTOR_ANGLE * 0.76) {
        pu.collected = true;
        if (entry.group.parent) {
          entry.group.parent.remove(entry.group);
        }

        const worldPickupPos = new THREE.Vector3(0, pickupY, BALL_ORBIT_RADIUS);

        switch (pu.type) {
          case 'AVALANCHE_DRILL': {
            this.drillFloorsRemaining += pu.drillFloors;
            this.resetStreakAndForms();
            this.ballVy = DRILL_FALL_SPEED;
            this.ui.spawnPopup(`ÇIĞ DALIŞI! (${this.drillFloorsRemaining} KAT)`, 'form3');
            this.sound.playPowerUpPickup();
            this.particles.emitBurst(worldPickupPos, 20, '#fde047', 5.8, 1.25, 12);
            break;
          }
          case 'ICE_SHIELD': {
            this.hasShield = true;
            this.ui.spawnPopup('BUZUL KALKANI AKTİF!', 'smash');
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
            this.ui.spawnPopup('BUZ ZAMANI! (AĞIR ÇEKİM)', 'form2');
            this.sound.playPowerUpPickup();
            this.particles.emitBurst(worldPickupPos, 18, '#c084fc', 5.0, 1.2, 10);
            break;
          }
          case 'MAGNET': {
            this.magnetTimeRemaining = 8.0;
            this.ui.spawnPopup('KUTUP MIKNATISI AKTİF!', 'form2');
            this.sound.playPowerUpPickup();
            this.particles.emitBurst(worldPickupPos, 18, '#f472b6', 5.0, 1.2, 10);
            break;
          }
        }

        this.updateBallChargeVisuals();
        this.syncEffectUI();
      }
    }

    for (const cEntry of this.crystalVisuals) {
      if (cEntry.crystal.collected) continue;

      if (!cEntry.magnetized) {
        if (cEntry.floor.passed) continue;

        const cY = cEntry.floor.y + cEntry.crystal.yOffset;
        const dy = Math.abs(this.ballY - cY);

        if (this.magnetTimeRemaining > 0 && dy < 5.8) {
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

        if (
          dy <= 0.72 &&
          shortestAngleDiff(localAngle, cEntry.centerAngle) <= SECTOR_ANGLE * 0.76
        ) {
          this.collectCrystalEntry(cEntry);
        }
      }
    }

    // Altın anahtar: boşluktan düşerken yakınlaşınca toplanır
    for (const kEntry of this.keyVisuals) {
      const key = kEntry.floor.key;
      if (!key || key.collected || kEntry.floor.passed) continue;

      const keyY = kEntry.floor.y + key.yOffset;
      if (Math.abs(this.ballY - keyY) > 0.9) continue;

      if (shortestAngleDiff(localAngle, kEntry.centerAngle) <= SECTOR_ANGLE * 1.2) {
        this.collectKeyEntry(kEntry);
      }
    }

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
        if (dist < 0.45) {
          this.collectCrystalEntry(fc);
          this.scene.remove(fc.mesh);
          this.flyingMagnetCrystals.splice(i, 1);
        } else {
          dir.normalize();
          fc.mesh.position.addScaledVector(dir, Math.min(dist, 17.5 * dt));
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
    this.addScore(scalePoints(10 * this.currentLevel));
    this.sound.playCrystalCollect();
    this.particles.emitBurst(this.ballGroup.position, 8, '#2df8c5', 3.6, 0.85, 10);
  }

  private collectKeyEntry(entry: KeyVisualEntry): void {
    const key = entry.floor.key;
    if (!key || key.collected) return;
    key.collected = true;
    if (entry.group.parent) {
      entry.group.parent.remove(entry.group);
    }

    const res = this.skinStore.addKey();
    this.ui.updateKeys(res.keys);

    const pos = this.ballGroup.position;
    this.particles.emitBurst(pos, 14, '#fde047', 4.6, 1.0, 10);

    if (res.rewardSkin || res.bonusCrystals > 0) {
      this.ui.updateCrystals(this.skinStore.getCrystals());
      this.sound.playSkinReward();
      this.particles.emitBurst(pos, 30, '#fbbf24', 6.6, 1.3, 9);
      this.ui.showSkinReward(res.rewardSkin, res.bonusCrystals);
    } else {
      this.sound.playKeyCollect();
      this.ui.spawnPopup(`🔑 ANAHTAR ${res.keys}/${KEYS_PER_REWARD}`, 'smash');
    }
  }

  private collectFloorKeyIfAny(floor: FloorData): void {
    if (!floor.key || floor.key.collected) return;
    for (const kEntry of this.keyVisuals) {
      if (kEntry.floor.index === floor.index) {
        this.collectKeyEntry(kEntry);
      }
    }
  }

  /** Seçili küre figür ise düz küreyi gizleyip 3B figür modelini topun yerine koyar */
  private applyActiveSkinModel(): void {
    if (this.figureHolder) {
      this.ballGroup.remove(this.figureHolder);
      disposeFigureModel(this.figureHolder);
      this.figureHolder = null;
    }

    const skin = this.skinStore.getActiveSkin();
    if (skin.kind === 'figure') {
      const model = createFigureModel(skin.id);
      if (model) {
        this.figureHolder = model;
        this.ballGroup.add(model);
        this.ballMesh.visible = false;
        return;
      }
    }
    this.ballMesh.visible = true;
  }

  private onDrillThroughFloor(floor: FloorData): boolean {
    floor.passed = true;
    this.recordFloorDescended();

    for (const cEntry of this.crystalVisuals) {
      if (cEntry.floor.index === floor.index && !cEntry.crystal.collected) {
        this.collectCrystalEntry(cEntry);
      }
    }

    this.collectFloorKeyIfAny(floor);
    const drillPoints = scalePoints(22 * this.currentLevel);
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

  /**
   * Küre boşluktan geçtikçe seriyi artırır ve 3. / 8. / 15. katlarda yeni forma evrimleştirir!
   */
  private onPassFloorThroughGap(floor: FloorData): void {
    floor.passed = true;
    this.recordFloorDescended();
    this.streak++;

    const prevForm = this.currentForm;
    const nextForm = computeStreakForm(this.streak);
    this.currentForm = nextForm;

    // Form yükseldikçe kat başına kazanılan dopamin puanı da katlanır (×0.25 puan ölçeğinde)
    const formMultiplier =
      nextForm === 3 ? 3.5 : nextForm === 2 ? 2.2 : nextForm === 1 ? 1.4 : 1.0;
    const floorPoints = scalePoints(
      (10 + Math.min(this.streak, 18) * 3) * this.currentLevel * formMultiplier
    );
    this.addScore(floorPoints);

    this.ui.updateStreak(this.streak, this.currentForm);

    if (nextForm > prevForm && nextForm !== 0) {
      // YENİ FORM EVRİMİ PATLAMASI!
      this.sound.playFormEvolution(nextForm);
      const pos = this.ballGroup.position;
      if (nextForm === 1) {
        this.ui.spawnPopup('1. FORM: BUZ KIRAN!', 'smash');
        this.particles.emitBurst(pos, 20, '#2df8c5', 5.6, 1.2, 10);
      } else if (nextForm === 2) {
        this.ui.spawnPopup('2. FORM: FIRTINA KÜRESİ!', 'form2');
        this.particles.emitBurst(pos, 28, '#e879f9', 6.8, 1.4, 10);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.2);
      } else if (nextForm === 3) {
        this.ui.spawnPopup('3. FORM: SÜPERNOVA!', 'form3');
        this.particles.emitBurst(pos, 36, '#fde047', 7.8, 1.6, 9);
        this.particles.emitBurst(pos, 20, '#ff5e1a', 6.5, 1.35, 9);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.28);
      }
    } else {
      const style =
        nextForm === 3 ? 'form3' : nextForm === 2 ? 'form2' : 'normal';
      this.ui.spawnPopup(`+${floorPoints}`, style);
      this.sound.playPassFloor(this.streak);
    }

    this.updateBallChargeVisuals();

    const fGroup = this.floorGroups[floor.index];
    if (fGroup) {
      this.particles.launchFloorSlices(fGroup, this.towerAngle, nextForm >= 2);
    }
  }

  /**
   * Evrimleşmiş küre bir zemine çarptığında:
   * - Form 1 (3-7 kat): 1 kat kırar ve zıplar
   * - Form 2 (8-14 kat): Arka arkaya 2 kat kırar!
   * - Form 3 (15+ kat): Arka arkaya 3 katı yerle bir eder!
   */
  private onEvolvedSmashFloor(floor: FloorData): boolean {
    if (this.formExtraSmashRemaining === 0 && this.currentForm > 0) {
      // İlk çarpışma anı: forma göre kaç ekstra kat deleceğini ve bonusu hesapla
      const formAtImpact = this.currentForm;
      const streakAtImpact = this.streak;
      this.formExtraSmashRemaining =
        formAtImpact === 3 ? 2 : formAtImpact === 2 ? 1 : 0;

      const rawSmashBonus =
        formAtImpact === 3
          ? (180 + streakAtImpact * 12) * this.currentLevel
          : formAtImpact === 2
            ? (95 + streakAtImpact * 8) * this.currentLevel
            : (35 + streakAtImpact * 5) * this.currentLevel;
      const smashBonus = scalePoints(rawSmashBonus);

      this.addScore(smashBonus);

      if (formAtImpact === 3) {
        this.ui.spawnPopup(`SÜPERNOVA DARBESİ! +${smashBonus}`, 'form3');
      } else if (formAtImpact === 2) {
        this.ui.spawnPopup(`FIRTINA YIKIMI! +${smashBonus}`, 'form2');
      } else {
        this.ui.spawnPopup(`BUZ KIRAN! +${smashBonus}`, 'smash');
      }
    } else if (this.formExtraSmashRemaining > 0) {
      this.formExtraSmashRemaining--;
    }

    floor.passed = true;
    this.recordFloorDescended();

    const burstCol =
      this.currentForm === 3
        ? '#fde047'
        : this.currentForm === 2
          ? '#e879f9'
          : '#2df8c5';

    const fGroup = this.floorGroups[floor.index];
    if (fGroup) {
      this.particles.launchFloorSlices(fGroup, this.towerAngle, true);
    }

    const impactPos = new THREE.Vector3(0, floor.y + 0.1, BALL_ORBIT_RADIUS);
    this.collectFloorKeyIfAny(floor);
    this.particles.emitBurst(impactPos, 24, burstCol, 6.8, 1.4, 18);
    this.particles.emitBurst(impactPos, 12, '#ffffff', 5.2, 1.1, 16);
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.3);
    this.sound.playSmashFloor();

    if (this.formExtraSmashRemaining > 0 && floor.index < this.levelData.floors.length - 1) {
      // Bir sonraki katı da delmek üzere hızla aşağı devam et!
      this.ballVy = -22.5 * SPEED_SCALE;
      return false;
    }

    // Kırış tamamlandı, yukarı sek ve formu sıfırla
    this.resetStreakAndForms();
    this.ballY = floor.y + BALL_RADIUS;
    this.ballVy = BOUNCE_VELOCITY * 1.04;
    this.squashFactor = 0.5;
    return true;
  }

  private findSliceCoveringSector(
    slices: ContiguousSlice[],
    sector: number
  ): ContiguousSlice | null {
    for (const slice of slices) {
      if (slice.broken) continue;
      for (let k = 0; k < slice.span; k++) {
        if (modSector(slice.startSector + k) === sector) {
          return slice;
        }
      }
    }
    return null;
  }

  private onSafeOrCrackedBounce(
    floor: FloorData,
    localAngle: number,
    hitSector: number
  ): void {
    this.ballY = floor.y + BALL_RADIUS;
    this.ballVy = BOUNCE_VELOCITY;
    this.squashFactor = 0.58;

    if (this.streak > 0 || this.formExtraSmashRemaining > 0) {
      this.resetStreakAndForms();
    }

    const slice = this.findSliceCoveringSector(floor.slices, hitSector);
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
        slice.broken = true;
        for (let k = 0; k < slice.span; k++) {
          floor.sectors[modSector(slice.startSector + k)] = 'GAP';
        }
        if (sliceMesh) {
          this.particles.launchSingleSlice(sliceMesh, this.towerAngle);
        }
        this.particles.emitBurst(impactPos, 18, '#67e8f9', 5.0, 1.1, 16);
        this.ui.spawnPopup('İNCE BUZ KIRILDI!', 'normal');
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

  private onHitEmber(floor: FloorData): void {
    if (this.hasShield) {
      this.hasShield = false;
      this.freezeFloorEmbers(floor);
      this.resetStreakAndForms();
      this.syncEffectUI();

      this.ballY = floor.y + BALL_RADIUS;
      this.ballVy = BOUNCE_VELOCITY;
      this.squashFactor = 0.54;
      this.shakeIntensity = 0.22;

      const savePos = new THREE.Vector3(0, floor.y + 0.1, BALL_ORBIT_RADIUS);
      this.particles.emitBurst(savePos, 22, '#38bdf8', 6.0, 1.25, 14);
      this.particles.emitBurst(savePos, 14, '#ffffff', 4.6, 1.0, 14);
      this.ui.spawnPopup('KALKAN KORUDU!', 'smash');
      this.sound.playShieldSave();
      return;
    }

    this.phase = 'GAME_OVER';
    this.drillFloorsRemaining = 0;
    this.slowTimeRemaining = 0;
    this.magnetTimeRemaining = 0;
    this.resetStreakAndForms();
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
   * Normal kuyunun sonundaki Bitiş Çizgisi geçildiğinde çağrılır.
   * Oyuncu artık ölmez; aşağıdaki boşluklu ve engelli 2x..6x bonus katlarında
   * engellere çarpmadan indikçe bütün bölüm puanını 2x, 3x, 4x, 5x, 6x katlar!
   */
  private enterBonusStage(): void {
    if (this.phase !== 'PLAYING') return;

    // Bitiş çizgisine yüksek seriyle girildiyse ekstra seri ödülünü taban puana dahil et!
    if (this.streak >= 3) {
      this.addScore(scalePoints(this.streak * 15 * this.currentLevel), true);
    }

    this.currentBonusMultiplier = 1;
    this.phase = 'BONUS_STAGE';

    // Bitiş çizgisi geçildiği anda kalkan, mıknatıs, buz zamanı ve çığ dalışı dahil tüm güçleri deaktive et
    this.drillFloorsRemaining = 0;
    this.hasShield = false;
    this.ballShieldMesh.visible = false;
    this.slowTimeRemaining = 0;
    this.magnetTimeRemaining = 0;
    if (this.flyingMagnetCrystals.length > 0) {
      for (const fc of this.flyingMagnetCrystals) {
        this.collectCrystalEntry(fc);
        this.scene.remove(fc.mesh);
      }
      this.flyingMagnetCrystals = [];
    }
    this.resetStreakAndForms();
    this.syncEffectUI();
    this.ui.updateProgress(1);
    this.ui.updateBonusStageBadge(true, 1);

    // Kontrollü ve akıcı bir giriş hızıyla açılan ilk bonus katına süzül
    this.ballVy = Math.max(-9.4 * SPEED_SCALE, Math.min(-6.4 * SPEED_SCALE, this.ballVy));

    // Final Kulesi atmosferine geçiş (derin kozmik çivit gece)
    this.renderer.setClearColor('#09061e', 1);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.set('#09061e');
    }

    const gatePos = new THREE.Vector3(0, this.levelData.finishLineY, BALL_ORBIT_RADIUS);
    this.particles.emitBurst(gatePos, 28, '#2df8c5', 6.5, 1.3, 12);
    this.particles.emitBurst(gatePos, 20, '#fde047', 5.8, 1.2, 12);
    this.ui.spawnPopup(`FİNAL KULESİ! (${MAX_BONUS_MULTIPLIER}x HEDEF)`, 'form3');
    this.sound.playFinishLineCross();

    // Bitiş çizgisi geçildiği anda hem Final Kulesi katmanlarını hem de üzerlerindeki engelleri efektli olarak ortaya çıkar!
    if (this.finaleStructureGroup) {
      this.finaleStructureGroup.visible = true;
      this.finaleStructureGroup.scale.set(1, 0.03, 1);
    }
    this.bonusTowerRevealing = true;
    this.bonusRevealElapsed = 0;
    this.assets.finaleObstacleMaterial.emissiveIntensity = 2.6;
    this.advanceBonusTowerReveal(0);
  }

  /**
   * Bitiş çizgisi geçildikten sonra:
   * 1) Final Kulesi ana sütununu aşağı doğru teleskop gibi açar,
   * 2) 2x..20x katmanlarını yukarıdan aşağıya dalga halinde döndürerek genişletir,
   * 3) Her katman açılırken üzerindeki kırmızı engelleri yaylanarak (elastic pop-in) ve kıvılcımlarla fırlatır.
   */
  private advanceBonusTowerReveal(dt: number): void {
    if (!this.bonusTowerRevealing) return;
    this.bonusRevealElapsed += dt;

    if (this.finaleStructureGroup) {
      const pillarT = Math.min(1, this.bonusRevealElapsed / 0.34);
      const easedPillar = 1 - Math.pow(1 - pillarT, 3);
      this.finaleStructureGroup.scale.set(1, Math.max(0.03, easedPillar), 1);
    }

    if (this.assets.finaleObstacleMaterial.emissiveIntensity > 0.96) {
      this.assets.finaleObstacleMaterial.emissiveIntensity +=
        (0.95 - this.assets.finaleObstacleMaterial.emissiveIntensity) *
        Math.min(1, dt * 4.4);
    }

    let anyPending =
      this.finaleStructureGroup !== null && this.bonusRevealElapsed < 0.34;
    const c1 = 2.2;
    const c3 = c1 + 1;

    for (const entry of this.bonusFloorReveals) {
      if (entry.done) continue;

      if (entry.bFloor.passed) {
        entry.group.visible = true;
        entry.group.position.y = entry.bFloor.y;
        entry.group.scale.set(1, 1, 1);
        for (const obs of entry.obstacles) {
          obs.mesh.visible = true;
          obs.mesh.position.y = 0;
          obs.mesh.scale.set(1, 1, 1);
        }
        entry.done = true;
        continue;
      }

      if (this.bonusRevealElapsed < entry.floorDelay) {
        anyPending = true;
        continue;
      }

      // A) Bonus katmanının kendisi merkez sütundan dışa doğru açılır
      if (!entry.floorTriggered) {
        entry.floorTriggered = true;
        entry.group.visible = true;
      }

      const floorP = Math.min(1, (this.bonusRevealElapsed - entry.floorDelay) / 0.18);
      const fPm1 = floorP - 1;
      const floorElastic = 1 + 2.7 * fPm1 * fPm1 * fPm1 + 1.7 * fPm1 * fPm1;
      const ringScaleXZ = 0.1 + 0.9 * floorElastic;
      const ringScaleY = 0.28 + 0.72 * floorElastic;
      entry.group.scale.set(ringScaleXZ, ringScaleY, ringScaleXZ);
      entry.group.position.y = entry.bFloor.y + 0.32 * (1 - floorP);
      const twistOffset = (1 - floorP) * (1 - floorP) * 0.42 * entry.twistSign;
      entry.group.rotation.y = entry.bFloor.spinOffset + twistOffset;

      // B) Katman açılırken üzerindeki engeller yaylanarak ve kıvılcım saçarak ortaya çıkar!
      let allObsDone = floorP >= 1;
      if (this.bonusRevealElapsed >= entry.obsDelay) {
        const obsP = Math.min(1, (this.bonusRevealElapsed - entry.obsDelay) / 0.24);
        const oPm1 = obsP - 1;
        const obsElastic = 1 + c3 * oPm1 * oPm1 * oPm1 + c1 * oPm1 * oPm1;

        for (const obs of entry.obstacles) {
          if (!obs.triggered) {
            obs.triggered = true;
            obs.mesh.visible = true;

            if (entry.bFloor.bonusIndex < 7) {
              const worldAngle =
                obs.midAngle + this.towerAngle + entry.bFloor.spinOffset;
              const sparkPos = new THREE.Vector3(
                BALL_ORBIT_RADIUS * Math.sin(worldAngle),
                entry.bFloor.y + 0.14,
                BALL_ORBIT_RADIUS * Math.cos(worldAngle)
              );
              this.particles.emitBurst(sparkPos, 10, '#ff0f5b', 4.6, 1.0, 13);
              this.particles.emitBurst(sparkPos, 6, '#fde047', 3.7, 0.85, 12);
            }
          }

          const oScaleXZ = 0.18 + 0.82 * obsElastic;
          const oScaleY = 0.05 + 0.95 * obsElastic;
          obs.mesh.scale.set(oScaleXZ, oScaleY, oScaleXZ);
          obs.mesh.position.y = -0.22 * (1 - obsElastic);

          if (obsP >= 1) {
            obs.mesh.scale.set(1, 1, 1);
            obs.mesh.position.y = 0;
          }
        }

        if (obsP < 1) {
          allObsDone = false;
        }
      } else if (entry.obstacles.length > 0) {
        allObsDone = false;
      }

      if (allObsDone) {
        entry.group.scale.set(1, 1, 1);
        entry.group.position.y = entry.bFloor.y;
        entry.group.rotation.y = entry.bFloor.spinOffset;
        entry.done = true;
      } else {
        anyPending = true;
      }
    }

    if (!anyPending) {
      this.bonusTowerRevealing = false;
      this.assets.finaleObstacleMaterial.emissiveIntensity = 0.95;
      if (this.finaleStructureGroup) {
        this.finaleStructureGroup.scale.set(1, 1, 1);
      }
    }
  }

  /**
   * Final Kulesinde (2x..20x) hem oyuncunun döndürmesi hem de halkaların kendi dönüşüyle
   * yan duvar teması kontrolü. Engellere temas öldürmez, mevcut çarpanla zafer ekranını açar!
   */
  private applyBonusRotationAndSideCheck(deltaAngle: number): void {
    const prevTowerAngle = this.towerAngle;
    this.towerAngle += deltaAngle;

    const ballBottom = this.ballY - BALL_RADIUS;
    const ballTop = this.ballY + BALL_RADIUS;
    const sideHalfAngle = 0.085;

    for (const bFloor of this.levelData.bonusFloors) {
      if (bFloor.passed) continue;
      const floorTop = bFloor.y;
      const floorBot = bFloor.y - FLOOR_THICKNESS;

      if (ballBottom < floorTop - 0.04 && ballTop > floorBot + 0.04) {
        const localAngle = this.getBonusFloorLocalAngle(bFloor);
        const cType = bFloor.sectors[angleToSector(localAngle)];
        const lType = bFloor.sectors[angleToSector(localAngle - sideHalfAngle)];
        const rType = bFloor.sectors[angleToSector(localAngle + sideHalfAngle)];

        if (cType !== 'GAP' || lType !== 'GAP' || rType !== 'GAP') {
          if (cType === 'EMBER' || lType === 'EMBER' || rType === 'EMBER') {
            this.finishLevelVictory(bFloor.y);
            return;
          }
          if (deltaAngle !== 0) {
            this.towerAngle = prevTowerAngle;
            this.input.resetMomentum();
          }
          break;
        }
      }
    }

    this.towerGroup.rotation.y = this.towerAngle;
  }

  /**
   * Bitiş Çizgisi sonrası ayrı Final Kulesi (2x -> 20x) döngüsü.
   * 20x'e yaklaştıkça halkalar daha hızlı döner ve düşüş temposu kademeli hızlanır!
   */
  private stepBonusStage(dt: number): void {
    this.advanceSpinningBonusFloors(dt);
    this.advanceBonusTowerReveal(dt);

    const rotDelta = this.input.consumeRotationDelta(dt, true);
    this.applyBonusRotationAndSideCheck(rotDelta);
    if (this.phase !== 'BONUS_STAGE') return;

    // 20x'e yaklaştıkça düşüş temposu yumuşakça hızlanır (%80 hız ölçeğinde ve daha rahat kontrol edilebilir)
    const finaleIntensity =
      (this.currentBonusMultiplier - 1) / Math.max(1, MAX_BONUS_MULTIPLIER - 1);
    const stepGravity = GRAVITY * (1 + finaleIntensity * 0.16);
    const maxBonusFall = (-13.2 - finaleIntensity * 2.2) * SPEED_SCALE;

    const prevY = this.ballY;
    this.ballVy = Math.max(maxBonusFall, this.ballVy - stepGravity * dt);
    this.ballY += this.ballVy * dt;

    if (this.ballY < this.lowestBallY) {
      this.lowestBallY = this.ballY;
    }

    const prevBottom = prevY - BALL_RADIUS;
    const nextBottom = this.ballY - BALL_RADIUS;

    if (this.ballVy < 0) {
      for (const bFloor of this.levelData.bonusFloors) {
        if (bFloor.passed) continue;

        const floorLocalAngle = this.getBonusFloorLocalAngle(bFloor);

        if (prevBottom >= bFloor.y - 0.03 && nextBottom <= bFloor.y) {
          const hit = this.evaluateLanding(bFloor.sectors, floorLocalAngle);

          if (hit.type === 'GAP') {
            if (nextBottom <= bFloor.y - 0.1) {
              this.onPassBonusFloor(bFloor);
            }
          } else if (hit.type === 'SAFE') {
            this.ballY = bFloor.y + BALL_RADIUS;
            this.ballVy = BOUNCE_VELOCITY * (1 + finaleIntensity * 0.08);
            this.squashFactor = 0.58;
            this.particles.emitBurst(
              new THREE.Vector3(0, bFloor.y + 0.05, BALL_ORBIT_RADIUS),
              8,
              '#fef08a',
              2.9,
              0.8,
              15
            );
            this.sound.playBounce();
            break;
          } else {
            this.finishLevelVictory(bFloor.y);
            return;
          }
        } else if (nextBottom < bFloor.y - 0.1) {
          this.onPassBonusFloor(bFloor);
        }
      }
    }

    // 20x katmanını da geçip en alttaki Altın Mühür tabanına ulaştı!
    if (
      this.phase === 'BONUS_STAGE' &&
      this.ballY - BALL_RADIUS <= this.levelData.sanctuaryBottomY
    ) {
      for (const bFloor of this.levelData.bonusFloors) {
        if (!bFloor.passed) {
          this.onPassBonusFloor(bFloor);
        }
      }
      this.finishLevelVictory(this.levelData.sanctuaryBottomY);
    }

    this.updateBonusShadowPosition();

    this.trailTimer += dt;
    if (this.trailTimer >= 0.032 && this.ballVy < -1.5) {
      this.trailTimer = 0;
      this.particles.emitTrail(
        this.ballGroup.position,
        this.currentBonusMultiplier >= 14
          ? 'form3'
          : this.currentBonusMultiplier >= 7
            ? 'form2'
            : 'normal',
        this.currentBonusMultiplier >= 10 ? '#fde047' : '#2df8c5'
      );
    }
  }

  private onPassBonusFloor(bFloor: BonusFloorData): void {
    bFloor.passed = true;
    this.currentBonusMultiplier = bFloor.multiplier;

    this.ui.updateBonusStageBadge(true, this.currentBonusMultiplier);
    this.ui.spawnPopup(
      `${bFloor.multiplier}x ÇARPAN!`,
      bFloor.multiplier >= 12
        ? 'form3'
        : bFloor.multiplier >= 6
          ? 'form2'
          : 'smash'
    );
    this.sound.playBonusLayerPass(bFloor.multiplier);

    const bGroup = this.bonusFloorGroups[bFloor.bonusIndex];
    if (bGroup) {
      this.particles.launchFloorSlices(
        bGroup,
        this.towerAngle + bFloor.spinOffset,
        true
      );
    }

    const burstPos = new THREE.Vector3(0, bFloor.y + 0.08, BALL_ORBIT_RADIUS);
    this.particles.emitBurst(burstPos, 22, '#fde047', 6.2, 1.3, 14);
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.2);
  }

  private finishLevelVictory(surfaceY: number): void {
    this.phase = 'LEVEL_COMPLETE';
    this.victorySurfaceY = surfaceY;
    this.ballY = surfaceY + BALL_RADIUS;
    this.ballVy = BOUNCE_VELOCITY * 1.1;
    this.squashFactor = 0.54;

    this.ui.updateBonusStageBadge(false, this.currentBonusMultiplier);
    this.updateBallChargeVisuals();

    // Temel Skor ve Çarpan hesabı (localStorage'a anında güvenli kayıt, ekranda yavaşça sayarak gösterim)
    const baseScore = this.levelScoreEarned;
    const mult = this.currentBonusMultiplier;
    const extraBonusPoints = baseScore * (mult - 1);

    const totalBeforeMult = this.score;
    const highBeforeMult = this.highScore;

    this.score = totalBeforeMult + extraBonusPoints;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.newRecordInRun = true;
      this.ui.saveHighScore(this.highScore);
    }

    const bonusCrystals = 2 + mult * 2;
    const totalCrystals = this.skinStore.addCrystals(bonusCrystals);
    this.ui.updateCrystals(totalCrystals);

    // Bu bölümün en iyi çarpan rekorunu kaydet ve sıradaki bölümü haritada aç (1 -> 30)
    this.ui.recordLevelBestMultiplier(this.currentLevel, mult);
    if (this.currentLevel < TOTAL_MAP_LEVELS) {
      this.ui.unlockLevelUpTo(this.currentLevel + 1);
    }

    const winPos = new THREE.Vector3(0, surfaceY + 0.2, BALL_ORBIT_RADIUS);
    this.particles.emitBurst(winPos, 30, '#fde047', 7.0, 1.35, 13);
    this.particles.emitBurst(winPos, 22, '#2df8c5', 6.0, 1.25, 13);
    this.sound.playLevelComplete(mult);

    this.ui.showLevelComplete({
      level: this.currentLevel,
      baseScore,
      multiplier: mult,
      bonusCrystals,
      totalBeforeMult,
      totalAfterMult: this.score,
      highBeforeMult,
      highAfterMult: this.highScore,
      runFloorsDescended: this.runTotalFloorsDescended
    });
  }

  private applyRotationWithSideCollision(deltaAngle: number): void {
    if (deltaAngle === 0) return;
    const prevTowerAngle = this.towerAngle;
    this.towerAngle += deltaAngle;

    if (this.drillFloorsRemaining > 0 || this.formExtraSmashRemaining > 0) {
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
          if (this.currentForm >= 1) {
            this.onEvolvedSmashFloor(floor);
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
    sectors: SectorType[],
    localAngle: number
  ): { type: SectorType; sector: number } {
    const edgeHalfAngle = 0.085;
    const centerSec = angleToSector(localAngle);
    const center = sectors[centerSec];
    if (center !== 'GAP') {
      return { type: center, sector: centerSec };
    }

    const leftSec = angleToSector(localAngle - edgeHalfAngle);
    const rightSec = angleToSector(localAngle + edgeHalfAngle);
    const left = sectors[leftSec];
    const right = sectors[rightSec];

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

  private getMaxFallSpeedForForm(): number {
    if (this.currentForm === 3) return -21.8 * SPEED_SCALE;
    if (this.currentForm === 2) return -19.2 * SPEED_SCALE;
    if (this.currentForm === 1) return -17.0 * SPEED_SCALE;
    return -14.5 * SPEED_SCALE;
  }

  private stepGameplay(dt: number): void {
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

    const rotDelta = this.input.consumeRotationDelta(dt, this.phase === 'PLAYING');
    if (rotDelta !== 0 && this.phase === 'PLAYING') {
      this.applyRotationWithSideCollision(rotDelta);
      if (this.phase !== 'PLAYING') return;
    } else {
      this.towerGroup.rotation.y = this.towerAngle;
    }

    const physDt =
      this.slowTimeRemaining > 0 &&
      this.drillFloorsRemaining === 0 &&
      this.formExtraSmashRemaining === 0
        ? dt * 0.56
        : dt;

    // Katlardaki toplanabilir güçleri orta buz sütunu etrafında kendi katlarında döndür
    this.advanceOrbitingPickups(physDt);

    const preMoveAngle = this.getLocalBallAngle();
    this.checkCollectibles(preMoveAngle, dt);

    const prevY = this.ballY;
    if (this.drillFloorsRemaining > 0) {
      this.ballVy = DRILL_FALL_SPEED;
    } else if (this.formExtraSmashRemaining > 0) {
      this.ballVy = -22.5 * SPEED_SCALE;
    } else {
      const maxFall = this.getMaxFallSpeedForForm();
      this.ballVy = Math.max(maxFall, this.ballVy - GRAVITY * physDt);
    }
    this.ballY += this.ballVy * physDt;

    const prevBottom = prevY - BALL_RADIUS;
    const nextBottom = this.ballY - BALL_RADIUS;
    const localAngle = this.getLocalBallAngle();

    this.checkCollectibles(localAngle, dt);

    if (this.ballVy < 0) {
      for (const floor of this.levelData.floors) {
        if (floor.passed) continue;

        if (this.drillFloorsRemaining > 0) {
          if (nextBottom <= floor.y) {
            const stoppedDrill = this.onDrillThroughFloor(floor);
            if (stoppedDrill) break;
          }
          continue;
        }

        // Form 2 veya Form 3 çarpışmasının çoklu kat delme devamı
        if (this.formExtraSmashRemaining > 0) {
          if (nextBottom <= floor.y) {
            const stoppedSmash = this.onEvolvedSmashFloor(floor);
            if (stoppedSmash) break;
          }
          continue;
        }

        if (prevBottom >= floor.y - 0.03 && nextBottom <= floor.y) {
          const hit = this.evaluateLanding(floor.sectors, localAngle);

          if (hit.type === 'GAP') {
            if (nextBottom <= floor.y - 0.1) {
              this.onPassFloorThroughGap(floor);
            }
          } else if (this.currentForm >= 1) {
            const stopped = this.onEvolvedSmashFloor(floor);
            if (stopped) break;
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

    // Bitiş Çizgisine ulaşma kontrolü -> Bonus Etabına geç!
    if (this.phase === 'PLAYING') {
      const allFloorsPassed = this.levelData.floors.every((f) => f.passed);
      if (
        allFloorsPassed &&
        this.ballY - BALL_RADIUS <= this.levelData.finishLineY + 0.25
      ) {
        this.enterBonusStage();
      } else if (this.ballY - BALL_RADIUS <= this.levelData.finishLineY) {
        for (const floor of this.levelData.floors) {
          if (!floor.passed) {
            this.onPassFloorThroughGap(floor);
          }
        }
        this.enterBonusStage();
      }
    }

    if (this.ballY < this.lowestBallY) {
      this.lowestBallY = this.ballY;
    }
    const totalDepth = Math.max(1, Math.abs(this.levelData.finishLineY));
    const progress = Math.max(0, Math.min(1, -this.lowestBallY / totalDepth));
    this.ui.updateProgress(progress);

    this.updateShadowPosition(localAngle);

    // Forma özel parçacık kuyruğu
    this.trailTimer += dt;
    const isDrill = this.drillFloorsRemaining > 0;
    const trailInterval =
      isDrill || this.currentForm === 3
        ? 0.012
        : this.currentForm === 2
          ? 0.018
          : this.currentForm === 1
            ? 0.025
            : 0.05;

    if (this.trailTimer >= trailInterval && this.ballVy < -1.5) {
      this.trailTimer = 0;
      const skinTrail = this.skinStore.getActiveSkin().trailColor;
      const trailMode = isDrill
        ? 'drill'
        : this.currentForm === 3
          ? 'form3'
          : this.currentForm === 2
            ? 'form2'
            : this.currentForm === 1
              ? 'form1'
              : 'normal';
      this.particles.emitTrail(this.ballGroup.position, trailMode, skinTrail);
    }
  }

  private updateShadowPosition(localAngle: number): void {
    if (this.drillFloorsRemaining > 0) {
      this.shadowMesh.visible = false;
      return;
    }

    let surfaceY = this.levelData.sanctuaryBottomY;
    let foundSurface = false;

    for (const floor of this.levelData.floors) {
      if (floor.passed) continue;
      if (floor.y <= this.ballY - BALL_RADIUS + 0.05) {
        const secType = floor.sectors[angleToSector(localAngle)];
        if (secType !== 'GAP') {
          surfaceY = floor.y;
          foundSurface = true;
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
      this.shadowMesh.scale.setScalar(Math.max(0.35, 1.0 - heightDiff * 0.25));
    }
  }

  private updateBonusShadowPosition(): void {
    let surfaceY = this.levelData.sanctuaryBottomY;
    let foundSurface = true;

    for (const bFloor of this.levelData.bonusFloors) {
      if (bFloor.passed) continue;
      if (bFloor.y <= this.ballY - BALL_RADIUS + 0.05) {
        const floorLocalAngle = this.getBonusFloorLocalAngle(bFloor);
        const secType = bFloor.sectors[angleToSector(floorLocalAngle)];
        if (secType !== 'GAP') {
          surfaceY = bFloor.y;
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
      this.shadowMesh.scale.setScalar(Math.max(0.35, 1.0 - heightDiff * 0.25));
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
      this.phase === 'PLAYING' || this.phase === 'BONUS_STAGE'
        ? Math.min(0.34, Math.abs(this.ballVy) * 0.014)
        : 0;
    const scaleY = this.squashFactor * (1 + stretchVel);
    const scaleXZ = (2.0 - this.squashFactor) * (1 - stretchVel * 0.42);

    this.ballMesh.scale.set(scaleXZ, scaleY, scaleXZ);
    this.ballMesh.rotation.x += dt * (2.4 + this.currentForm * 1.8);
    this.ballMesh.rotation.z -= dt * 1.4;

    if (this.figureHolder) {
      // Figür küre kameraya bakar; hafif salınır ve düşüş hızına göre eğilir
      this.figureHolder.scale.set(scaleXZ, scaleY, scaleXZ);
      this.figureHolder.rotation.y = Math.sin(this.elapsed * 2.6) * 0.32;
      this.figureHolder.rotation.z = Math.sin(this.elapsed * 3.4) * 0.12;
      this.figureHolder.rotation.x = THREE.MathUtils.clamp(-this.ballVy * 0.012, -0.3, 0.3);
    }

    // Altın anahtarların süzülme ve dönme animasyonu
    for (const kEntry of this.keyVisuals) {
      const key = kEntry.floor.key;
      if (!key || key.collected || kEntry.floor.passed) continue;
      kEntry.group.position.y = key.yOffset + Math.sin(this.elapsed * 4.4 + kEntry.floor.index) * 0.08;
      kEntry.group.rotation.y = this.elapsed * 3.2;
    }

    // 3 Evrim formunun animasyonları (Halka dönüşü, Güneş tacı nabzı, Kuyruk titreşimi)
    const auraPulse = 1.0 + Math.sin(this.elapsed * (12 + this.currentForm * 4)) * 0.14;
    this.ballAuraMesh.scale.setScalar(
      this.currentForm === 3 || this.drillFloorsRemaining > 0
        ? auraPulse * 1.28
        : auraPulse
    );
    this.ballAuraMesh.rotation.y -= dt * 4.5;

    if (this.evoVisuals.tailCone.visible) {
      this.evoVisuals.tailCone.rotation.y += dt * 8.0;
    }
    if (this.evoVisuals.gyroRing1.visible) {
      this.evoVisuals.gyroRing1.rotation.x += dt * 7.5;
      this.evoVisuals.gyroRing1.rotation.y += dt * 5.2;
      this.evoVisuals.gyroRing2.rotation.y -= dt * 8.4;
      this.evoVisuals.gyroRing2.rotation.z += dt * 6.0;
    }
    if (this.evoVisuals.coronaCrown.visible) {
      const crownScale = 1.0 + Math.sin(this.elapsed * 20) * 0.18;
      this.evoVisuals.coronaCrown.scale.setScalar(crownScale);
      this.evoVisuals.coronaCrown.rotation.y += dt * 6.5;
      this.evoVisuals.coronaCrown.rotation.z -= dt * 4.8;
    }

    if (this.ballShieldMesh.visible) {
      this.ballShieldMesh.rotation.y += dt * 2.6;
      this.ballShieldMesh.rotation.x -= dt * 1.8;
    }

    this.ballGroup.position.y = this.ballY;

    // Hızlanmalarda kamerayı kademeli geri çek (ortadaki sütun uzaklaşır), engele/zemine çarpınca eski haline döner!
    const targetPullback =
      this.drillFloorsRemaining > 0
        ? 1.38
        : this.currentForm === 3
          ? 1.38
          : this.currentForm === 2
            ? 1.31
            : this.currentForm === 1
              ? 1.18
              : 1.0;

    const targetFov =
      this.drillFloorsRemaining > 0
        ? 61.5
        : this.currentForm === 3
          ? 62.0
          : this.currentForm === 2
            ? 59.8
            : this.currentForm === 1
              ? 57.2
              : 54.0;

    // Çarpışma sonrası eski haline dönüş biraz daha çevik, hızlanırken yumuşak geri çekilme
    const zoomLerpSpeed = targetPullback < this.camPullback ? 9.5 : 5.8;
    let camDirty = false;

    if (Math.abs(targetPullback - this.camPullback) > 0.002) {
      this.camPullback +=
        (targetPullback - this.camPullback) * Math.min(1, dt * zoomLerpSpeed);
      camDirty = true;
    } else if (this.camPullback !== targetPullback) {
      this.camPullback = targetPullback;
      camDirty = true;
    }

    if (Math.abs(targetFov - this.currentFov) > 0.03) {
      this.currentFov +=
        (targetFov - this.currentFov) * Math.min(1, dt * zoomLerpSpeed);
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
      camDirty = true;
    }

    if (camDirty) {
      this.updateCameraDistance();
    }

    if (this.phase === 'LEVEL_COMPLETE') {
      this.advanceBonusTowerReveal(dt);
      this.ballVy -= GRAVITY * dt;
      this.ballY += this.ballVy * dt;
      if (this.ballY - BALL_RADIUS <= this.victorySurfaceY) {
        this.ballY = this.victorySurfaceY + BALL_RADIUS;
        this.ballVy = BOUNCE_VELOCITY * 0.85;
        this.squashFactor = 0.68;
      }
      this.towerAngle += dt * 0.7;
      this.towerGroup.rotation.y = this.towerAngle;
    }

    const desiredTargetY = Math.min(this.cameraTargetY, this.lowestBallY);
    const camFollowSpeed =
      this.drillFloorsRemaining > 0 || this.currentForm >= 2 ? 15.5 : 9.5;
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

      if (!this.pausedByShop && !this.pausedByUser && !this.pausedByMap && !this.pausedByReward) {
        this.elapsed += dt;
        if (this.phase === 'PLAYING') {
          this.stepGameplay(dt);
        } else if (this.phase === 'BONUS_STAGE') {
          this.stepBonusStage(dt);
        }
        this.updateVisualsAndCamera(dt);
      }

      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
