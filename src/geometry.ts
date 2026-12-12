import * as THREE from 'three';
import { PowerUpType, SECTOR_ANGLE } from './types';

export const PILLAR_RADIUS = 0.96;
export const RING_INNER_RADIUS = 0.99;
export const RING_OUTER_RADIUS = 2.46;
export const BALL_ORBIT_RADIUS = 1.68;
export const BALL_RADIUS = 0.27;
export const FLOOR_THICKNESS = 0.38;

type SliceVariant = 'SAFE' | 'CRACKED' | 'EMBER';

function pushQuad(
  positions: number[],
  a: [number, number, number],
  b: [number, number, number],
  c: [number, number, number],
  d: [number, number, number]
): void {
  positions.push(
    a[0], a[1], a[2],
    b[0], b[1], b[2],
    c[0], c[1], c[2],
    a[0], a[1], a[2],
    c[0], c[1], c[2],
    d[0], d[1], d[2]
  );
}

function pushTri(
  positions: number[],
  a: [number, number, number],
  b: [number, number, number],
  c: [number, number, number]
): void {
  positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
}

function createArcSliceGeometry(
  span: number,
  variant: SliceVariant
): THREE.BufferGeometry {
  const pad = 0.014;
  const startAngle = pad;
  const endAngle = span * SECTOR_ANGLE - pad;
  const subSteps = Math.max(2, span * 2);
  const stepAngle = (endAngle - startAngle) / subSteps;

  const rIn = RING_INNER_RADIUS;
  const rOut = RING_OUTER_RADIUS;
  const rBevelIn = rIn + 0.07;
  const rBevelOut = rOut - 0.08;

  // İnce çatlak buz biraz daha ince kesitli görünür
  const yTop = 0;
  const yShoulder = -0.055;
  const yBot = variant === 'CRACKED' ? -FLOOR_THICKNESS * 0.68 : -FLOOR_THICKNESS;

  const positions: number[] = [];

  const pt = (r: number, a: number, y: number): [number, number, number] => [
    r * Math.sin(a),
    y,
    r * Math.cos(a)
  ];

  for (let i = 0; i < subSteps; i++) {
    const a0 = startAngle + i * stepAngle;
    const a1 = a0 + stepAngle;

    pushQuad(
      positions,
      pt(rIn, a0, yShoulder),
      pt(rBevelIn, a0, yTop),
      pt(rBevelIn, a1, yTop),
      pt(rIn, a1, yShoulder)
    );

    pushQuad(
      positions,
      pt(rBevelIn, a0, yTop),
      pt(rBevelOut, a0, yTop),
      pt(rBevelOut, a1, yTop),
      pt(rBevelIn, a1, yTop)
    );

    pushQuad(
      positions,
      pt(rBevelOut, a0, yTop),
      pt(rOut, a0, yShoulder),
      pt(rOut, a1, yShoulder),
      pt(rBevelOut, a1, yTop)
    );

    pushQuad(
      positions,
      pt(rOut, a0, yBot),
      pt(rOut, a1, yBot),
      pt(rOut, a1, yShoulder),
      pt(rOut, a0, yShoulder)
    );

    pushQuad(
      positions,
      pt(rIn, a0, yBot),
      pt(rIn, a0, yShoulder),
      pt(rIn, a1, yShoulder),
      pt(rIn, a1, yBot)
    );

    pushQuad(
      positions,
      pt(rIn, a0, yBot),
      pt(rIn, a1, yBot),
      pt(rOut, a1, yBot),
      pt(rOut, a0, yBot)
    );

    if (variant === 'EMBER') {
      const aMid = (a0 + a1) * 0.5;
      const dA = stepAngle * 0.24;
      for (const rCenter of [1.38, 1.96]) {
        const dR = 0.12;
        const tip = pt(rCenter, aMid, yTop + 0.085);
        const c0 = pt(rCenter - dR, aMid - dA, yTop);
        const c1 = pt(rCenter + dR, aMid - dA, yTop);
        const c2 = pt(rCenter + dR, aMid + dA, yTop);
        const c3 = pt(rCenter - dR, aMid + dA, yTop);
        pushTri(positions, c0, c1, tip);
        pushTri(positions, c1, c2, tip);
        pushTri(positions, c2, c3, tip);
        pushTri(positions, c3, c0, tip);
      }
    } else if (variant === 'CRACKED') {
      // Çatlak buz diliminin üstünde zikzak kristal kırık sırtları
      const aL = a0 + stepAngle * 0.22;
      const aM = a0 + stepAngle * 0.62;
      const aR = a0 + stepAngle * 0.82;
      const ridgeH = 0.028;
      pushTri(
        positions,
        pt(1.18, aL, yTop),
        pt(1.72, aM - 0.03, yTop),
        pt(1.68, aM + 0.02, yTop + ridgeH)
      );
      pushTri(
        positions,
        pt(1.68, aM, yTop),
        pt(2.26, aR, yTop),
        pt(1.98, aL + 0.04, yTop + ridgeH)
      );
    }
  }

  const sInBot = pt(rIn, startAngle, yBot);
  const sOutBot = pt(rOut, startAngle, yBot);
  const sOutSh = pt(rOut, startAngle, yShoulder);
  const sBevOut = pt(rBevelOut, startAngle, yTop);
  const sBevIn = pt(rBevelIn, startAngle, yTop);
  const sInSh = pt(rIn, startAngle, yShoulder);
  pushQuad(positions, sInBot, sOutBot, sOutSh, sInSh);
  pushQuad(positions, sInSh, sOutSh, sBevOut, sBevIn);

  const eInBot = pt(rIn, endAngle, yBot);
  const eOutBot = pt(rOut, endAngle, yBot);
  const eOutSh = pt(rOut, endAngle, yShoulder);
  const eBevOut = pt(rBevelOut, endAngle, yTop);
  const eBevIn = pt(rBevelIn, endAngle, yTop);
  const eInSh = pt(rIn, endAngle, yShoulder);
  pushQuad(positions, eInBot, eInSh, eOutSh, eOutBot);
  pushQuad(positions, eInSh, eBevIn, eBevOut, eOutSh);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function createMultiplierBadgeTexture(
  label: string,
  accentColor: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = 'rgba(5, 14, 34, 0.85)';
    ctx.beginPath();
    ctx.arc(64, 64, 54, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = 7;
    ctx.strokeStyle = accentColor;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 52px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 64, 67);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export class AssetLibrary {
  private safeSliceGeos = new Map<number, THREE.BufferGeometry>();
  private crackedSliceGeos = new Map<number, THREE.BufferGeometry>();
  private emberSliceGeos = new Map<number, THREE.BufferGeometry>();

  public readonly iceMaterial: THREE.MeshStandardMaterial;
  public readonly crackedIceMaterial: THREE.MeshStandardMaterial;
  public readonly crackedDamagedMaterial: THREE.MeshStandardMaterial;
  public readonly emberMaterial: THREE.MeshStandardMaterial;
  public readonly frozenEmberMaterial: THREE.MeshStandardMaterial;
  public readonly pillarMaterial: THREE.MeshStandardMaterial;
  public readonly pillarGlowRingMat: THREE.MeshBasicMaterial;
  public readonly ballMaterial: THREE.MeshStandardMaterial;
  public readonly ballAuraMaterial: THREE.MeshBasicMaterial;
  public readonly shieldWireMaterial: THREE.MeshBasicMaterial;
  public readonly shadowMaterial: THREE.MeshBasicMaterial;
  public readonly frostDecalMaterial: THREE.MeshBasicMaterial;
  public readonly finishBaseMaterial: THREE.MeshStandardMaterial;
  public readonly finishRuneMaterial: THREE.MeshBasicMaterial;

  public readonly mult2Material: THREE.MeshStandardMaterial;
  public readonly mult3Material: THREE.MeshStandardMaterial;
  public readonly mult5Material: THREE.MeshStandardMaterial;

  private readonly drillCoreMaterial: THREE.MeshStandardMaterial;
  private readonly drillRingMaterial: THREE.MeshBasicMaterial;
  private readonly shieldPickupMat: THREE.MeshStandardMaterial;
  private readonly freezePickupMat: THREE.MeshStandardMaterial;
  private readonly slowTimePickupMat: THREE.MeshStandardMaterial;
  private readonly magnetBodyMat: THREE.MeshStandardMaterial;
  private readonly crystalGemMaterial: THREE.MeshStandardMaterial;

  public readonly ballGeo: THREE.BufferGeometry;
  public readonly ballAuraGeo: THREE.BufferGeometry;
  public readonly ballShieldGeo: THREE.BufferGeometry;
  public readonly shadowGeo: THREE.BufferGeometry;
  public readonly frostDecalGeo: THREE.BufferGeometry;
  public readonly shardGeo: THREE.BufferGeometry;

  private readonly drillConeGeo: THREE.BufferGeometry;
  private readonly drillCrownGeo: THREE.BufferGeometry;
  private readonly drillHaloGeo: THREE.BufferGeometry;
  private readonly shieldCoreGeo: THREE.BufferGeometry;
  private readonly shieldShellGeo: THREE.BufferGeometry;
  private readonly freezeBarGeo: THREE.BufferGeometry;
  private readonly slowConeTopGeo: THREE.BufferGeometry;
  private readonly slowConeBotGeo: THREE.BufferGeometry;
  private readonly magnetArchGeo: THREE.BufferGeometry;
  private readonly magnetTipGeo: THREE.BufferGeometry;
  private readonly crystalGemGeo: THREE.BufferGeometry;
  private readonly badgePlaneGeo: THREE.BufferGeometry;
  private readonly badgeMaterials = new Map<number, THREE.MeshBasicMaterial>();

  constructor() {
    this.iceMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#9ee8ff'),
      emissive: new THREE.Color('#0c3b5e'),
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.08,
      flatShading: true
    });

    // Çatlak ince buz (1. sekmeden önce açık buz-turkuaz)
    this.crackedIceMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d8fbff'),
      emissive: new THREE.Color('#155e75'),
      emissiveIntensity: 0.55,
      roughness: 0.2,
      metalness: 0.12,
      transparent: true,
      opacity: 0.88,
      flatShading: true
    });

    // Çatlak ince buz (1. sekmeden sonra kırılmak üzere parlayan beyaz-camgöbeği)
    this.crackedDamagedMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      emissive: new THREE.Color('#2df8c5'),
      emissiveIntensity: 0.95,
      roughness: 0.15,
      metalness: 0.15,
      transparent: true,
      opacity: 0.72,
      flatShading: true
    });

    this.emberMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ff3d14'),
      emissive: new THREE.Color('#ff5500'),
      emissiveIntensity: 0.85,
      roughness: 0.42,
      metalness: 0.12,
      flatShading: true
    });

    // Dondurucu Dalga veya Buzul Kalkanı ile dondurulmuş kor dilimi materyali
    this.frozenEmberMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#67e8f9'),
      emissive: new THREE.Color('#0284c7'),
      emissiveIntensity: 0.65,
      roughness: 0.22,
      metalness: 0.18,
      flatShading: true
    });

    this.pillarMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1d4f7a'),
      emissive: new THREE.Color('#0a2542'),
      emissiveIntensity: 0.55,
      roughness: 0.32,
      metalness: 0.15,
      flatShading: true
    });

    this.pillarGlowRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#38bdf8'),
      transparent: true,
      opacity: 0.35
    });

    this.ballMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f5fcff'),
      emissive: new THREE.Color('#5ce1e6'),
      emissiveIntensity: 0.35,
      roughness: 0.25,
      metalness: 0.05,
      flatShading: true
    });

    this.ballAuraMaterial = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#2df8c5'),
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    this.shieldWireMaterial = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#38bdf8'),
      wireframe: true,
      transparent: true,
      opacity: 0.78
    });

    this.shadowMaterial = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#031024'),
      transparent: true,
      opacity: 0.45,
      depthWrite: false
    });

    this.frostDecalMaterial = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#e0f7ff'),
      transparent: true,
      opacity: 0.55,
      depthWrite: false
    });

    this.finishBaseMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#134e6f'),
      emissive: new THREE.Color('#15808d'),
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.2,
      flatShading: true
    });

    this.finishRuneMaterial = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#fde047'),
      transparent: true,
      opacity: 0.88
    });

    this.mult2Material = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#38bdf8'),
      emissive: new THREE.Color('#0369a1'),
      emissiveIntensity: 0.7,
      roughness: 0.25,
      flatShading: true
    });

    this.mult3Material = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#c084fc'),
      emissive: new THREE.Color('#7e22ce'),
      emissiveIntensity: 0.75,
      roughness: 0.25,
      flatShading: true
    });

    this.mult5Material = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#facc15'),
      emissive: new THREE.Color('#b45309'),
      emissiveIntensity: 0.8,
      roughness: 0.22,
      flatShading: true
    });

    this.drillCoreMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fde047'),
      emissive: new THREE.Color('#f59e0b'),
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.25,
      flatShading: true
    });

    this.drillRingMaterial = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#2df8c5'),
      transparent: true,
      opacity: 0.9
    });

    this.shieldPickupMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#38bdf8'),
      emissive: new THREE.Color('#0284c7'),
      emissiveIntensity: 0.9,
      roughness: 0.2,
      flatShading: true
    });

    this.freezePickupMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#e0f2fe'),
      emissive: new THREE.Color('#38bdf8'),
      emissiveIntensity: 0.95,
      roughness: 0.15,
      flatShading: true
    });

    this.slowTimePickupMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d8b4fe'),
      emissive: new THREE.Color('#9333ea'),
      emissiveIntensity: 0.95,
      roughness: 0.2,
      flatShading: true
    });

    this.magnetBodyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f472b6'),
      emissive: new THREE.Color('#db2777'),
      emissiveIntensity: 0.85,
      roughness: 0.25,
      flatShading: true
    });

    this.crystalGemMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2df8c5'),
      emissive: new THREE.Color('#0d9488'),
      emissiveIntensity: 0.9,
      roughness: 0.15,
      metalness: 0.2,
      flatShading: true
    });

    this.ballGeo = new THREE.IcosahedronGeometry(BALL_RADIUS, 1);
    this.ballAuraGeo = new THREE.IcosahedronGeometry(BALL_RADIUS * 1.45, 1);
    this.ballShieldGeo = new THREE.IcosahedronGeometry(BALL_RADIUS * 1.72, 1);

    this.shadowGeo = new THREE.CircleGeometry(BALL_RADIUS * 0.95, 10);
    this.shadowGeo.rotateX(-Math.PI / 2);

    this.frostDecalGeo = new THREE.RingGeometry(0.05, 0.23, 7);
    this.frostDecalGeo.rotateX(-Math.PI / 2);

    this.shardGeo = new THREE.OctahedronGeometry(0.11, 0);

    // 1. Çığ Dalışı matkap geometrileri
    this.drillConeGeo = new THREE.ConeGeometry(0.21, 0.48, 6);
    this.drillConeGeo.rotateX(Math.PI);
    this.drillCrownGeo = new THREE.ConeGeometry(0.21, 0.2, 6);
    this.drillCrownGeo.translate(0, 0.34, 0);
    this.drillHaloGeo = new THREE.TorusGeometry(0.31, 0.035, 6, 12);
    this.drillHaloGeo.rotateX(Math.PI / 2);

    // 2. Buzul Kalkanı geometrileri
    this.shieldCoreGeo = new THREE.OctahedronGeometry(0.18, 0);
    this.shieldShellGeo = new THREE.IcosahedronGeometry(0.32, 0);

    // 3. Dondurucu Dalga (6 kollu kar tanesi yıldızı)
    this.freezeBarGeo = new THREE.BoxGeometry(0.58, 0.08, 0.09);

    // 4. Buz Zamanı (kum saati çift piramit)
    this.slowConeTopGeo = new THREE.ConeGeometry(0.21, 0.26, 5);
    this.slowConeTopGeo.rotateX(Math.PI);
    this.slowConeTopGeo.translate(0, 0.14, 0);
    this.slowConeBotGeo = new THREE.ConeGeometry(0.21, 0.26, 5);
    this.slowConeBotGeo.translate(0, -0.14, 0);

    // 5. Kutup Mıknatısı (yarım halka U mıknatıs)
    this.magnetArchGeo = new THREE.TorusGeometry(0.2, 0.065, 6, 10, Math.PI);
    this.magnetTipGeo = new THREE.BoxGeometry(0.13, 0.14, 0.13);

    // Kutup Kristali (elmas)
    this.crystalGemGeo = new THREE.OctahedronGeometry(0.16, 0);
    this.crystalGemGeo.scale(0.85, 1.45, 0.85);

    // Çarpan etiketi düzlemi
    this.badgePlaneGeo = new THREE.PlaneGeometry(0.72, 0.72);
    this.badgeMaterials.set(
      2,
      new THREE.MeshBasicMaterial({
        map: createMultiplierBadgeTexture('2x', '#38bdf8'),
        transparent: true,
        side: THREE.DoubleSide
      })
    );
    this.badgeMaterials.set(
      3,
      new THREE.MeshBasicMaterial({
        map: createMultiplierBadgeTexture('3x', '#c084fc'),
        transparent: true,
        side: THREE.DoubleSide
      })
    );
    this.badgeMaterials.set(
      5,
      new THREE.MeshBasicMaterial({
        map: createMultiplierBadgeTexture('5x', '#fde047'),
        transparent: true,
        side: THREE.DoubleSide
      })
    );

    for (let span = 1; span <= 4; span++) {
      this.safeSliceGeos.set(span, createArcSliceGeometry(span, 'SAFE'));
    }
    for (let span = 1; span <= 2; span++) {
      this.crackedSliceGeos.set(span, createArcSliceGeometry(span, 'CRACKED'));
    }
    for (let span = 1; span <= 3; span++) {
      this.emberSliceGeos.set(span, createArcSliceGeometry(span, 'EMBER'));
    }
  }

  public getSliceGeometry(
    span: number,
    variant: SliceVariant
  ): THREE.BufferGeometry {
    const map =
      variant === 'EMBER'
        ? this.emberSliceGeos
        : variant === 'CRACKED'
          ? this.crackedSliceGeos
          : this.safeSliceGeos;
    let geo = map.get(span);
    if (!geo) {
      geo = createArcSliceGeometry(span, variant);
      map.set(span, geo);
    }
    return geo;
  }

  /**
   * 5 farklı güç türü için ayırt edici low-poly 3D kristal modelleri üretir.
   */
  public createPowerUpPickup(type: PowerUpType): THREE.Group {
    const group = new THREE.Group();
    group.userData.isPowerUp = true;

    switch (type) {
      case 'AVALANCHE_DRILL': {
        const tip = new THREE.Mesh(this.drillConeGeo, this.drillCoreMaterial);
        const crown = new THREE.Mesh(this.drillCrownGeo, this.drillCoreMaterial);
        const halo = new THREE.Mesh(this.drillHaloGeo, this.drillRingMaterial);
        halo.position.y = 0.14;
        group.add(tip, crown, halo);
        break;
      }
      case 'ICE_SHIELD': {
        const core = new THREE.Mesh(this.shieldCoreGeo, this.shieldPickupMat);
        const shell = new THREE.Mesh(this.shieldShellGeo, this.shieldWireMaterial);
        group.add(core, shell);
        break;
      }
      case 'FREEZE_WAVE': {
        for (let i = 0; i < 3; i++) {
          const bar = new THREE.Mesh(this.freezeBarGeo, this.freezePickupMat);
          bar.rotation.z = (i * Math.PI) / 3;
          group.add(bar);
        }
        const ring = new THREE.Mesh(this.drillHaloGeo, this.drillRingMaterial);
        ring.rotation.x = Math.PI / 2;
        ring.scale.setScalar(0.8);
        group.add(ring);
        break;
      }
      case 'SLOW_TIME': {
        const top = new THREE.Mesh(this.slowConeTopGeo, this.slowTimePickupMat);
        const bot = new THREE.Mesh(this.slowConeBotGeo, this.slowTimePickupMat);
        const ring = new THREE.Mesh(this.drillHaloGeo, this.drillRingMaterial);
        ring.scale.setScalar(0.78);
        group.add(top, bot, ring);
        break;
      }
      case 'MAGNET': {
        const arch = new THREE.Mesh(this.magnetArchGeo, this.magnetBodyMat);
        arch.position.y = 0.04;
        const tipL = new THREE.Mesh(this.magnetTipGeo, this.freezePickupMat);
        tipL.position.set(-0.2, -0.05, 0);
        const tipR = new THREE.Mesh(this.magnetTipGeo, this.drillRingMaterial);
        tipR.position.set(0.2, -0.05, 0);
        group.add(arch, tipL, tipR);
        break;
      }
    }

    return group;
  }

  public createCrystalGem(): THREE.Mesh {
    const mesh = new THREE.Mesh(this.crystalGemGeo, this.crystalGemMaterial);
    mesh.userData.isCrystal = true;
    return mesh;
  }

  /**
   * Bölüm sonundaki 2x, 3x (kırılabilir 6 parçalı halka) ve 5x (taban mührü) platformlarını oluşturur.
   */
  public createMultiplierPlatform(
    multiplier: 2 | 3 | 5,
    breakable: boolean
  ): THREE.Group {
    const group = new THREE.Group();

    const mat =
      multiplier === 2
        ? this.mult2Material
        : multiplier === 3
          ? this.mult3Material
          : this.mult5Material;

    if (breakable) {
      // 6 adet 2-dilimlik parça (kırıldığında dışa doğru parçalanabilsin)
      const sliceGeo = this.getSliceGeometry(2, 'SAFE');
      for (let k = 0; k < 6; k++) {
        const startSec = k * 2;
        const mesh = new THREE.Mesh(sliceGeo, mat);
        mesh.rotation.y = startSec * SECTOR_ANGLE;
        mesh.userData.midAngle = (startSec + 1) * SECTOR_ANGLE;
        group.add(mesh);
      }
    } else {
      // 5x nihai Kutup Kristali Mührü tabanı
      const baseGeo = new THREE.CylinderGeometry(
        RING_OUTER_RADIUS * 1.15,
        RING_OUTER_RADIUS * 0.98,
        0.6,
        12
      );
      baseGeo.translate(0, -0.3, 0);
      const baseMesh = new THREE.Mesh(baseGeo, this.finishBaseMaterial);
      group.add(baseMesh);

      const outerRingGeo = new THREE.RingGeometry(1.18, 2.38, 12);
      outerRingGeo.rotateX(-Math.PI / 2);
      const outerRing = new THREE.Mesh(outerRingGeo, this.finishRuneMaterial);
      outerRing.position.y = 0.014;
      group.add(outerRing);

      const spokeGeo = new THREE.BoxGeometry(0.16, 0.04, 2.6);
      for (let i = 0; i < 6; i++) {
        const spoke = new THREE.Mesh(spokeGeo, this.finishRuneMaterial);
        spoke.position.y = 0.026;
        spoke.rotation.y = (i * Math.PI) / 6;
        group.add(spoke);
      }
    }

    // Halka çevresine 4 yönde 2x / 3x / 5x rozetleri yerleştir (kule döndükçe her açıdan okunur)
    const badgeMat = this.badgeMaterials.get(multiplier);
    if (badgeMat) {
      for (let b = 0; b < 4; b++) {
        const angle = (b * Math.PI) / 2 + 0.35;
        const badge = new THREE.Mesh(this.badgePlaneGeo, badgeMat);
        badge.userData.isDecoration = true;
        const r = RING_OUTER_RADIUS + 0.36;
        badge.position.set(r * Math.sin(angle), 0.32, r * Math.cos(angle));
        badge.rotation.y = angle;
        group.add(badge);
      }
    }

    return group;
  }
}

export class AuroraBackdrop {
  public readonly group = new THREE.Group();
  private ribbons: {
    mesh: THREE.Mesh;
    basePositions: Float32Array;
    cols: number;
    phaseOffset: number;
  }[] = [];

  constructor() {
    this.createRibbon(18, 11, -13.5, 4.5, 0.0, '#2df8c5', '#38bdf8');
    this.createRibbon(22, 9.5, -16.5, 7.2, 2.1, '#38bdf8', '#818cf8');
  }

  private createRibbon(
    width: number,
    height: number,
    zDepth: number,
    yOffset: number,
    phaseOffset: number,
    bottomHex: string,
    topHex: string
  ): void {
    const cols = 18;
    const geo = new THREE.PlaneGeometry(width, height, cols, 1);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const count = pos.count;
    const colors = new Float32Array(count * 3);

    const colBottom = new THREE.Color(bottomHex);
    const colTop = new THREE.Color(topHex);

    for (let i = 0; i < count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const normX = x / (width * 0.5);
      const zCurve = Math.cos(normX * 1.2) * 2.2;
      pos.setZ(i, zCurve);

      const isTop = y > 0;
      const edgeFade = Math.max(0, 1 - Math.abs(normX) * 0.85);
      const c = isTop ? colTop : colBottom;
      const brightness = isTop ? 0.12 * edgeFade : 0.72 * edgeFade;
      colors[i * 3] = c.r * brightness;
      colors[i * 3 + 1] = c.g * brightness;
      colors[i * 3 + 2] = c.b * brightness;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, yOffset, zDepth);
    this.group.add(mesh);

    this.ribbons.push({
      mesh,
      basePositions: new Float32Array(pos.array as Float32Array),
      cols,
      phaseOffset
    });
  }

  public update(elapsed: number, cameraY: number): void {
    this.group.position.y = cameraY - 2.5;

    for (const r of this.ribbons) {
      const pos = r.mesh.geometry.attributes.position as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      const base = r.basePositions;
      const total = pos.count;
      for (let i = 0; i < total; i++) {
        const bx = base[i * 3];
        const by = base[i * 3 + 1];
        const bz = base[i * 3 + 2];
        const wave =
          Math.sin(bx * 0.45 + elapsed * 1.15 + r.phaseOffset) * 0.65 +
          Math.cos(bx * 0.9 - elapsed * 0.8 + r.phaseOffset) * 0.3;
        arr[i * 3 + 1] = by + wave * 0.45;
        arr[i * 3 + 2] = bz + wave;
      }
      pos.needsUpdate = true;
    }
  }
}
