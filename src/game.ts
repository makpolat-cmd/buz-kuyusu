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
import {
  FloorData,
  GamePhase,
  GeneratedLevel,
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

const SMASH_TITLES = ['BUZ KIRAN!', 'KUTUP PATLAMASI!', 'KRİSTAL DARBE!', 'MÜTHİŞ!'];

function angleToSector(angle: number): number {
  const norm = ((angle % TAU) + TAU) % TAU;
  return Math.floor(norm / SECTOR_ANGLE) % SECTOR_COUNT;
}

export class BuzKuyusuGame {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private assets: AssetLibrary;
  private aurora: AuroraBackdrop;
  private particles: ParticleSystem;
  private sound: SoundEngine;
  private ui: UIManager;
  private input: InputController;

  private towerGroup = new THREE.Group();
  private floorGroups: THREE.Group[] = [];
  private pillarMesh: THREE.Mesh | null = null;
  private finishGroup: THREE.Group | null = null;

  private ballGroup = new THREE.Group();
  private ballMesh: THREE.Mesh;
  private ballAuraMesh: THREE.Mesh;
  private shadowMesh: THREE.Mesh;
  private ballLight: THREE.PointLight;

  private levelData!: GeneratedLevel;
  private phase: GamePhase = 'PLAYING';

  private currentLevel = 1;
  private score = 0;
  private highScore = 0;
  private newRecordInRun = false;
  private streak = 0;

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
    // WebGL Renderer - en fazla pixelRatio 2 ile 60 FPS mobil optimizasyonu
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setClearColor(new THREE.Color('#050b1a'), 1);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog('#050b1a', 15, 34);

    this.camera = new THREE.PerspectiveCamera(
      54,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      80
    );

    this.assets = new AssetLibrary();
    this.aurora = new AuroraBackdrop();
    this.scene.add(this.aurora.group);
    this.scene.add(this.towerGroup);

    // Işıklandırma (Gece mavisi + kutup camgöbeği + sıcak kor kontrastı)
    const hemiLight = new THREE.HemisphereLight('#bfe9ff', '#07142b', 1.15);
    this.scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight('#e0f7ff', 1.35);
    dirLight.position.set(4.5, 11, 8.5);
    this.scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight('#2df8c5', 0.65);
    rimLight.position.set(-6, 4, -5);
    this.scene.add(rimLight);

    // Kar küresi ve kutup enerjisi halesi
    this.ballMesh = new THREE.Mesh(this.assets.ballGeo, this.assets.ballMaterial);
    this.ballAuraMesh = new THREE.Mesh(
      this.assets.ballAuraGeo,
      this.assets.ballAuraMaterial
    );
    this.ballGroup.add(this.ballMesh);
    this.ballGroup.add(this.ballAuraMesh);
    this.ballGroup.position.set(0, this.ballY, BALL_ORBIT_RADIUS);

    this.ballLight = new THREE.PointLight('#2df8c5', 0, 5.5);
    this.ballGroup.add(this.ballLight);
    this.scene.add(this.ballGroup);

    this.shadowMesh = new THREE.Mesh(this.assets.shadowGeo, this.assets.shadowMaterial);
    this.shadowMesh.position.set(0, 0.015, BALL_ORBIT_RADIUS);
    this.scene.add(this.shadowMesh);

    this.particles = new ParticleSystem(this.scene, this.assets.shardGeo);

    this.ui = new UIManager({
      onRetry: () => this.retryAfterGameOver(),
      onNextLevel: () => this.advanceToNextLevel(),
      onToggleMute: () => {
        const nextMuted = !this.sound.isMuted();
        this.sound.setMuted(nextMuted);
        if (!nextMuted) this.sound.unlock();
        return nextMuted;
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

    // Dar dikey telefon ekranlarında halkaların kenarlarının asla kesilmemesi için adaptif kamera mesafesi
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov * 0.5);
    const clampedAspect = Math.min(aspect, 0.72);
    this.camDist = Math.max(10.6, 3.45 / (Math.tan(fovRad) * clampedAspect));
  }

  private clearTowerMeshes(): void {
    this.particles.clearFlyingSlices();
    while (this.towerGroup.children.length > 0) {
      const child = this.towerGroup.children[0];
      this.towerGroup.remove(child);
    }
    if (this.pillarMesh) {
      this.pillarMesh.geometry.dispose();
      this.pillarMesh = null;
    }
    this.floorGroups = [];
    this.finishGroup = null;
  }

  private loadLevel(levelNumber: number, keepScore: boolean): void {
    this.clearTowerMeshes();

    this.currentLevel = levelNumber;
    this.ui.saveLevel(this.currentLevel);

    if (!keepScore) {
      this.score = 0;
      this.newRecordInRun = false;
    }

    this.levelData = generateLevel(this.currentLevel);
    this.phase = 'PLAYING';
    this.streak = 0;

    // Küre dilim 0'ın tam ortasında (güvenli buz üzerinde) başlar
    this.towerAngle = -SECTOR_ANGLE * 0.5;
    this.towerGroup.rotation.y = this.towerAngle;
    this.input.resetMomentum();

    // Merkez low-poly buz sütunu (10 yüzeyli fasetli kristal prizma)
    const totalDepth = Math.abs(this.levelData.finishY);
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

    // Sütun üzerindeki dekoratif kutup halkası çizgileri
    const ringStep = FLOOR_SPACING * 3;
    const glowGeo = new THREE.CylinderGeometry(
      PILLAR_RADIUS + 0.012,
      PILLAR_RADIUS + 0.012,
      0.08,
      10
    );
    for (let y = -ringStep * 0.5; y > this.levelData.finishY; y -= ringStep) {
      const band = new THREE.Mesh(glowGeo, this.assets.pillarGlowRingMat);
      band.position.y = y;
      this.towerGroup.add(band);
    }

    // Kat halkalarını oluştur
    for (const floor of this.levelData.floors) {
      const fGroup = new THREE.Group();
      fGroup.position.y = floor.y;

      for (const slice of floor.slices) {
        const isEmber = slice.type === 'EMBER';
        const geo = this.assets.getSliceGeometry(slice.span, isEmber);
        const mat = isEmber ? this.assets.emberMaterial : this.assets.iceMaterial;
        const mesh = new THREE.Mesh(geo, mat);
        mesh.rotation.y = slice.startSector * SECTOR_ANGLE;
        mesh.userData.midAngle = (slice.startSector + slice.span * 0.5) * SECTOR_ANGLE;
        fGroup.add(mesh);
      }

      this.towerGroup.add(fGroup);
      this.floorGroups.push(fGroup);
    }

    // Kuyu tabanı (Kutup Kristali Mührü)
    this.finishGroup = this.assets.createFinishPlatform();
    this.finishGroup.position.y = this.levelData.finishY;
    this.towerGroup.add(this.finishGroup);

    // Küre ve kamera başlangıç konumu
    this.ballY = 1.25;
    this.ballVy = 0;
    this.squashFactor = 1.0;
    this.lowestBallY = 0;
    this.cameraTargetY = 0;
    this.shakeIntensity = 0;

    this.ballGroup.position.set(0, this.ballY, BALL_ORBIT_RADIUS);
    this.updateBallChargeVisuals();

    this.ui.hideModals();
    this.ui.updateHUD(this.score, this.highScore, this.currentLevel);
    this.ui.updateProgress(0);
    this.ui.updateStreak(0);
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

  private getLocalBallAngle(): number {
    return ((-this.towerAngle) % TAU + TAU) % TAU;
  }

  private addFrostDecal(floorIndex: number, localAngle: number): void {
    const fGroup = this.floorGroups[floorIndex];
    if (!fGroup) return;

    // Kat başına en fazla 6 buz izi tut (bellek koruması)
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
    const charged = this.streak >= 3;
    if (charged) {
      this.assets.ballMaterial.color.set('#7efce0');
      this.assets.ballMaterial.emissive.set('#2df8c5');
      this.assets.ballMaterial.emissiveIntensity = 0.95;
      this.assets.ballAuraMaterial.opacity = 0.42;
      this.ballLight.intensity = 2.4;
    } else {
      this.assets.ballMaterial.color.set('#f5fcff');
      this.assets.ballMaterial.emissive.set('#5ce1e6');
      this.assets.ballMaterial.emissiveIntensity = 0.35 + this.streak * 0.14;
      this.assets.ballAuraMaterial.opacity = this.streak === 2 ? 0.14 : 0.0;
      this.ballLight.intensity = this.streak * 0.45;
    }
  }

  private onPassFloorThroughGap(floor: FloorData): void {
    floor.passed = true;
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

  private onSafeBounce(floor: FloorData, localAngle: number): void {
    this.ballY = floor.y + BALL_RADIUS;
    this.ballVy = BOUNCE_VELOCITY;
    this.squashFactor = 0.58;

    if (this.streak > 0) {
      this.streak = 0;
      this.ui.updateStreak(0);
      this.updateBallChargeVisuals();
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
    this.phase = 'GAME_OVER';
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
      this.currentLevel,
      this.newRecordInRun
    );
  }

  private onReachBottom(): void {
    this.phase = 'LEVEL_COMPLETE';
    this.ballY = this.levelData.finishY + BALL_RADIUS;
    this.ballVy = BOUNCE_VELOCITY * 1.1;
    this.squashFactor = 0.55;

    const clearBonus = 50 * this.currentLevel;
    this.addScore(clearBonus);
    this.ui.spawnPopup(`KUYU TAMAMLANDI! +${clearBonus}`, true);

    // Bir sonraki bölümü kalıcı olarak kaydet
    this.ui.saveLevel(this.currentLevel + 1);
    this.ui.updateProgress(1);

    const winPos = new THREE.Vector3(0, this.levelData.finishY + 0.2, BALL_ORBIT_RADIUS);
    this.particles.emitBurst(winPos, 28, '#2df8c5', 6.8, 1.35, 13);
    this.particles.emitBurst(winPos, 20, '#38bdf8', 5.8, 1.2, 13);
    this.sound.playLevelComplete();

    this.ui.showLevelComplete(this.currentLevel, this.score, this.highScore);
  }

  /**
   * Küre boşluğun tam ağzındayken oyuncu kuleyi hızla yandan çarptırırsa:
   * - Buz Kıran yüklüyse katı parçalar
   * - Kor dilimi çarptıysa oyun biter
   * - Güvenli buz dilimi çarptıysa kulenin açısal dönüşünü fiziksel olarak sınırlar
   */
  private applyRotationWithSideCollision(deltaAngle: number): void {
    if (deltaAngle === 0) return;
    const prevTowerAngle = this.towerAngle;
    this.towerAngle += deltaAngle;

    const ballBottom = this.ballY - BALL_RADIUS;
    const ballTop = this.ballY + BALL_RADIUS;
    const sideHalfAngle = 0.085;

    for (const floor of this.levelData.floors) {
      if (floor.passed) continue;
      const floorTop = floor.y;
      const floorBot = floor.y - FLOOR_THICKNESS;

      // Yalnızca küre kat kalınlığının içindeyse yan duvar teması olabilir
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
          // Güvenli buz duvarı dönüşü durdurur (içinden geçmeyi önler)
          this.towerAngle = prevTowerAngle;
          this.input.resetMomentum();
          break;
        }
      }
    }

    this.towerGroup.rotation.y = this.towerAngle;
  }

  private evaluateLandingType(floor: FloorData, localAngle: number): SectorType {
    const edgeHalfAngle = 0.085; // ~4.9 derece (60 derecelik en dar boşlukta çok rahat geçiş)
    const center = floor.sectors[angleToSector(localAngle)];
    if (center === 'SAFE' || center === 'EMBER') {
      return center;
    }

    const left = floor.sectors[angleToSector(localAngle - edgeHalfAngle)];
    const right = floor.sectors[angleToSector(localAngle + edgeHalfAngle)];

    if (left === 'GAP' && right === 'GAP') {
      return 'GAP';
    }
    if (left === 'SAFE' || right === 'SAFE') {
      return 'SAFE';
    }
    return 'EMBER';
  }

  private stepGameplay(dt: number): void {
    // 1. Kule döndürme kontrolü
    const rotDelta = this.input.consumeRotationDelta(dt, this.phase === 'PLAYING');
    if (rotDelta !== 0 && this.phase === 'PLAYING') {
      this.applyRotationWithSideCollision(rotDelta);
      if (this.phase !== 'PLAYING') return;
    } else {
      this.towerGroup.rotation.y = this.towerAngle;
    }

    // 2. Küre dikey hareketi
    const prevY = this.ballY;
    const maxFall = this.streak >= 3 ? MAX_CHARGED_FALL_SPEED : MAX_FALL_SPEED;
    this.ballVy = Math.max(maxFall, this.ballVy - GRAVITY * dt);
    this.ballY += this.ballVy * dt;

    const prevBottom = prevY - BALL_RADIUS;
    const nextBottom = this.ballY - BALL_RADIUS;
    const localAngle = this.getLocalBallAngle();

    // 3. Süpürmeli (swept) kat çarpışma kontrolü (yüksek hızda kat atlamayı %100 engeller)
    if (this.ballVy < 0) {
      for (const floor of this.levelData.floors) {
        if (floor.passed) continue;

        // Küre bu katın üst düzlemini kesti mi?
        if (prevBottom >= floor.y - 0.03 && nextBottom <= floor.y) {
          const hitType = this.evaluateLandingType(floor, localAngle);

          if (hitType === 'GAP') {
            // Boşluğa temiz giriş! Biraz içeri inince katı geçilmiş say ve dışa doğru kır
            if (nextBottom <= floor.y - 0.1) {
              this.onPassFloorThroughGap(floor);
            }
          } else if (this.streak >= 3) {
            // 3+ kat sonrası Buz Kıran modu: değdiği katı (kor dahil) kırar ve bonus alır!
            this.onSmashFloor(floor);
            break;
          } else if (hitType === 'SAFE') {
            this.onSafeBounce(floor, localAngle);
            break;
          } else {
            this.onHitEmber(floor);
            break;
          }
        } else if (nextBottom < floor.y - 0.1) {
          // Üst düzlemden boşluk olarak girmiş ve artık alt seviyeye inmiş katı temizle
          this.onPassFloorThroughGap(floor);
        }
      }
    }

    // 4. Kuyu tabanına (bitişe) ulaşma kontrolü
    if (this.phase === 'PLAYING' && this.ballY - BALL_RADIUS <= this.levelData.finishY) {
      // Kalan geçilmemiş kat varsa işaretle
      for (const floor of this.levelData.floors) {
        if (!floor.passed) {
          this.onPassFloorThroughGap(floor);
        }
      }
      this.onReachBottom();
    }

    // 5. İlerleme çubuğu ve gölge konumlandırma
    if (this.ballY < this.lowestBallY) {
      this.lowestBallY = this.ballY;
    }
    const totalDepth = Math.max(1, Math.abs(this.levelData.finishY));
    const progress = Math.max(0, Math.min(1, -this.lowestBallY / totalDepth));
    this.ui.updateProgress(progress);

    this.updateShadowPosition(localAngle);

    // 6. Kutup izi parçacıkları
    this.trailTimer += dt;
    const trailInterval = this.streak >= 3 ? 0.022 : 0.05;
    if (this.trailTimer >= trailInterval && this.ballVy < -1.5) {
      this.trailTimer = 0;
      this.particles.emitTrail(this.ballGroup.position, this.streak >= 3);
    }
  }

  private updateShadowPosition(localAngle: number): void {
    // Kürenin altındaki en yakın dolu yüzeyi bul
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
    // Küre ezilme/uzama (squash & stretch) esnekliği
    this.squashFactor += (1.0 - this.squashFactor) * Math.min(1, dt * 16);
    const stretchVel =
      this.phase === 'PLAYING' ? Math.min(0.24, Math.abs(this.ballVy) * 0.014) : 0;
    const scaleY = this.squashFactor * (1 + stretchVel);
    const scaleXZ = (2.0 - this.squashFactor) * (1 - stretchVel * 0.42);

    this.ballMesh.scale.set(scaleXZ, scaleY, scaleXZ);
    this.ballMesh.rotation.x += dt * 2.4;
    this.ballMesh.rotation.z -= dt * 1.3;

    // Kutup halesi titreşimi
    const auraPulse = 1.0 + Math.sin(this.elapsed * 12) * 0.12;
    this.ballAuraMesh.scale.setScalar(auraPulse);
    this.ballAuraMesh.rotation.y -= dt * 3.5;

    this.ballGroup.position.y = this.ballY;

    // Bölüm tamamlandı ekranında kürenin tabanda hafifçe sekmesi
    if (this.phase === 'LEVEL_COMPLETE') {
      this.ballVy -= GRAVITY * dt;
      this.ballY += this.ballVy * dt;
      if (this.ballY - BALL_RADIUS <= this.levelData.finishY) {
        this.ballY = this.levelData.finishY + BALL_RADIUS;
        this.ballVy = BOUNCE_VELOCITY * 0.85;
        this.squashFactor = 0.68;
      }
      this.towerAngle += dt * 0.7;
      this.towerGroup.rotation.y = this.towerAngle;
    }

    // Kamera yalnızca küre aşağı indikçe yumuşakça takip eder (her zıplamada sallanmaz)
    const desiredTargetY = Math.min(this.cameraTargetY, this.lowestBallY);
    this.cameraTargetY += (desiredTargetY - this.cameraTargetY) * Math.min(1, dt * 8.5);

    // Darbe sarsıntısı (screen shake)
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

    // Kutup ışıkları ve parçacıklar
    this.aurora.update(this.elapsed, this.cameraTargetY);
    this.particles.update(dt, this.elapsed, this.cameraTargetY);

    // Kuyu tabanı mührü hafif parıltısı
    this.assets.finishRuneMaterial.opacity = 0.68 + Math.sin(this.elapsed * 3.5) * 0.22;
  }

  public start(): void {
    this.lastTime = performance.now();
    const tick = (now: number): void => {
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      // Sekme değişimlerinde büyük zaman sıçramalarını sınırla
      const dt = Math.min(0.045, Math.max(0.0001, rawDt));
      this.elapsed += dt;

      if (this.phase === 'PLAYING') {
        this.stepGameplay(dt);
      }
      this.updateVisualsAndCamera(dt);

      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
