import * as THREE from 'three';
import { RegionTheme } from './themes';
import {
  BonusFloorData,
  MAX_BONUS_MULTIPLIER,
  PowerUpType,
  SECTOR_ANGLE
} from './types';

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

function createBadgeTexture(
  label: string,
  accentColor: string,
  wide = false
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = wide ? 256 : 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(5, 14, 34, 0.88)';
    if (wide) {
      ctx.beginPath();
      ctx.roundRect(10, 22, 236, 84, 42);
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.strokeStyle = accentColor;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 44px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 128, 66);
    } else {
      ctx.beginPath();
      ctx.arc(64, 64, 54, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.strokeStyle = accentColor;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      const fontSize = label.length >= 3 ? 42 : 52;
      ctx.font = `900 ${fontSize}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 64, 67);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Kürenin 3 Evrim Formunu (Form 1: Buz Kıran, Form 2: Fırtına, Form 3: Süpernova)
 * görselleştiren alt bileşenler.
 */
export interface BallEvolutionVisuals {
  tailCone: THREE.Mesh;
  tailMat: THREE.MeshBasicMaterial;
  gyroRing1: THREE.Mesh;
  gyroRing2: THREE.Mesh;
  gyroMat: THREE.MeshBasicMaterial;
  coronaCrown: THREE.Mesh;
  coronaMat: THREE.MeshBasicMaterial;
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
  public readonly finalePillarMaterial: THREE.MeshStandardMaterial;
  public readonly finalePillarRingMat: THREE.MeshBasicMaterial;
  public readonly finaleObstacleMaterial: THREE.MeshStandardMaterial;
  public readonly ballMaterial: THREE.MeshStandardMaterial;
  public readonly ballAuraMaterial: THREE.MeshBasicMaterial;
  public readonly shieldWireMaterial: THREE.MeshBasicMaterial;
  public readonly shadowMaterial: THREE.MeshBasicMaterial;
  public readonly frostDecalMaterial: THREE.MeshBasicMaterial;
  public readonly finishBaseMaterial: THREE.MeshStandardMaterial;
  public readonly finishRuneMaterial: THREE.MeshBasicMaterial;

  private readonly bonusMaterials = new Map<number, THREE.MeshStandardMaterial>();
  private readonly badgeMaterials = new Map<number, THREE.MeshBasicMaterial>();
  private readonly finishGateWhiteMat: THREE.MeshBasicMaterial;
  private readonly finishGateAuroraMat: THREE.MeshBasicMaterial;
  private readonly finishBannerMat: THREE.MeshBasicMaterial;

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
  private readonly wideBannerPlaneGeo: THREE.BufferGeometry;

  constructor() {
    this.iceMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#9ee8ff'),
      emissive: new THREE.Color('#0c3b5e'),
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.08,
      flatShading: true
    });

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

    // Bitiş çizgisi altındaki ayrı Final Kulesi (Obsidyen-Kozmik Mor + Altın Halkalı 6'gen çekirdek)
    this.finalePillarMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#13112e'),
      emissive: new THREE.Color('#2e1065'),
      emissiveIntensity: 0.72,
      roughness: 0.24,
      metalness: 0.35,
      flatShading: true
    });

    this.finalePillarRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#facc15'),
      transparent: true,
      opacity: 0.65
    });

    // Final Kulesine özel koyu kristal + neon yakut engel materyali
    this.finaleObstacleMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ff0f5b'),
      emissive: new THREE.Color('#be123c'),
      emissiveIntensity: 0.95,
      roughness: 0.3,
      metalness: 0.22,
      flatShading: true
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

    this.finishGateWhiteMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#f0f9ff')
    });
    this.finishGateAuroraMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#2df8c5')
    });
    this.finishBannerMat = new THREE.MeshBasicMaterial({
      map: createBadgeTexture('BİTİŞ', '#2df8c5', true),
      transparent: true,
      side: THREE.DoubleSide
    });

    // 2x..20x (19 Katman) Ayrı Final Kulesi Spektrum Materyalleri ve Rozetleri
    // 2x Camgöbeği -> Zümrüt -> Mor -> Fuşya -> Ateş Turuncusu -> 20x Saf Kraliyet Altını
    for (let mult = 2; mult <= MAX_BONUS_MULTIPLIER; mult++) {
      const t = (mult - 2) / Math.max(1, MAX_BONUS_MULTIPLIER - 2);
      // Hue: 0.54 (camgöbeği) -> 0.82 (mor/fuşya) -> 1.13 mod 1 = 0.13 (saf altın)
      const hue = (0.54 + t * 0.59) % 1.0;
      const baseCol = new THREE.Color().setHSL(hue, 0.88, 0.58);
      const emCol = new THREE.Color().setHSL(hue, 0.92, 0.34);
      const hexStr = `#${baseCol.getHexString()}`;

      this.bonusMaterials.set(
        mult,
        new THREE.MeshStandardMaterial({
          color: baseCol,
          emissive: emCol,
          emissiveIntensity: 0.75 + t * 0.25,
          roughness: 0.2,
          metalness: 0.18,
          flatShading: true
        })
      );
      this.badgeMaterials.set(
        mult,
        new THREE.MeshBasicMaterial({
          map: createBadgeTexture(`${mult}x`, hexStr, false),
          transparent: true,
          side: THREE.DoubleSide
        })
      );
    }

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
    this.ballShieldGeo = new THREE.IcosahedronGeometry(BALL_RADIUS * 1.78, 1);

    this.shadowGeo = new THREE.CircleGeometry(BALL_RADIUS * 0.95, 10);
    this.shadowGeo.rotateX(-Math.PI / 2);

    this.frostDecalGeo = new THREE.RingGeometry(0.05, 0.23, 7);
    this.frostDecalGeo.rotateX(-Math.PI / 2);

    this.shardGeo = new THREE.OctahedronGeometry(0.11, 0);

    this.drillConeGeo = new THREE.ConeGeometry(0.21, 0.48, 6);
    this.drillConeGeo.rotateX(Math.PI);
    this.drillCrownGeo = new THREE.ConeGeometry(0.21, 0.2, 6);
    this.drillCrownGeo.translate(0, 0.34, 0);
    this.drillHaloGeo = new THREE.TorusGeometry(0.31, 0.035, 6, 12);
    this.drillHaloGeo.rotateX(Math.PI / 2);

    this.shieldCoreGeo = new THREE.OctahedronGeometry(0.18, 0);
    this.shieldShellGeo = new THREE.IcosahedronGeometry(0.32, 0);
    this.freezeBarGeo = new THREE.BoxGeometry(0.58, 0.08, 0.09);

    this.slowConeTopGeo = new THREE.ConeGeometry(0.21, 0.26, 5);
    this.slowConeTopGeo.rotateX(Math.PI);
    this.slowConeTopGeo.translate(0, 0.14, 0);
    this.slowConeBotGeo = new THREE.ConeGeometry(0.21, 0.26, 5);
    this.slowConeBotGeo.translate(0, -0.14, 0);

    this.magnetArchGeo = new THREE.TorusGeometry(0.2, 0.065, 6, 10, Math.PI);
    this.magnetTipGeo = new THREE.BoxGeometry(0.13, 0.14, 0.13);

    this.crystalGemGeo = new THREE.OctahedronGeometry(0.16, 0);
    this.crystalGemGeo.scale(0.85, 1.45, 0.85);

    this.badgePlaneGeo = new THREE.PlaneGeometry(0.74, 0.74);
    this.wideBannerPlaneGeo = new THREE.PlaneGeometry(1.38, 0.69);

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

  /**
   * Küre etrafındaki 3 farklı düşüş evrim formunun (Kuyruk konisi, Plazma halkaları, Süpernova tacı)
   * 3B bileşenlerini oluşturur.
   */
  public createBallEvolutionVisuals(parent: THREE.Group): BallEvolutionVisuals {
    // 1. Yukarı uzanan süpersonik kuyruk konisi (Form 1, 2, 3'te boyutu ve rengi büyür)
    const tailGeo = new THREE.ConeGeometry(BALL_RADIUS * 1.18, 1.15, 8, 1, true);
    tailGeo.translate(0, 0.58, 0);
    const tailMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#2df8c5'),
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const tailCone = new THREE.Mesh(tailGeo, tailMat);
    tailCone.visible = false;

    // 2. Çift eksenli plazma jiroskop halkaları (Form 2: 8+ kat ve Form 3: 15+ kat)
    const gyroGeo = new THREE.TorusGeometry(BALL_RADIUS * 1.65, 0.038, 6, 16);
    const gyroMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#e879f9'),
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const gyroRing1 = new THREE.Mesh(gyroGeo, gyroMat);
    const gyroRing2 = new THREE.Mesh(gyroGeo, gyroMat);
    gyroRing2.rotation.x = Math.PI / 2;
    gyroRing1.visible = false;
    gyroRing2.visible = false;

    // 3. Süpernova Güneş Tacı yıldız kristali (Form 3: 15+ kat)
    const coronaGeo = new THREE.OctahedronGeometry(BALL_RADIUS * 1.95, 0);
    const coronaMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#fde047'),
      wireframe: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const coronaCrown = new THREE.Mesh(coronaGeo, coronaMat);
    coronaCrown.visible = false;

    parent.add(tailCone, gyroRing1, gyroRing2, coronaCrown);

    return {
      tailCone,
      tailMat,
      gyroRing1,
      gyroRing2,
      gyroMat,
      coronaCrown,
      coronaMat
    };
  }

  /**
   * Seçilen bölümün bölge temasına göre sütun, halka, çatlak buz ve kor renklerini günceller.
   */
  public applyTheme(theme: RegionTheme): void {
    this.pillarMaterial.color.set(theme.pillarColor);
    this.pillarMaterial.emissive.set(theme.pillarEmissive);
    this.pillarGlowRingMat.color.set(theme.pillarRingColor);

    this.iceMaterial.color.set(theme.iceColor);
    this.iceMaterial.emissive.set(theme.iceEmissive);

    this.crackedIceMaterial.color.set(theme.crackedColor);
    this.crackedIceMaterial.emissive.set(theme.crackedEmissive);

    this.emberMaterial.color.set(theme.emberColor);
    this.emberMaterial.emissive.set(theme.emberEmissive);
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
   * Normal kuyunun bittiğini ve 2x..6x Bonus Etabının başladığını gösteren
   * dıştan çevreleyen temassız Bitiş Çizgisi Kapısı.
   */
  public createFinishLineGate(): THREE.Group {
    const group = new THREE.Group();
    const segCount = 16;
    const outerRadius = RING_OUTER_RADIUS + 0.34;
    const blockGeo = new THREE.BoxGeometry(0.46, 0.18, 0.24);

    for (let i = 0; i < segCount; i++) {
      const a = (i / segCount) * Math.PI * 2;
      const mat = i % 2 === 0 ? this.finishGateAuroraMat : this.finishGateWhiteMat;
      const seg = new THREE.Mesh(blockGeo, mat);
      seg.position.set(outerRadius * Math.sin(a), 0, outerRadius * Math.cos(a));
      seg.rotation.y = a;
      group.add(seg);
    }

    for (let b = 0; b < 3; b++) {
      const a = (b * Math.PI * 2) / 3;
      const banner = new THREE.Mesh(this.wideBannerPlaneGeo, this.finishBannerMat);
      const r = outerRadius + 0.35;
      banner.position.set(r * Math.sin(a), 0.45, r * Math.cos(a));
      banner.rotation.y = a;
      group.add(banner);
    }

    // Sütun birleşim noktasında Ana Kuyu ile Final Kulesini ayıran altın geçiş bileziği
    const collarGeo = new THREE.CylinderGeometry(
      PILLAR_RADIUS + 0.14,
      PILLAR_RADIUS + 0.14,
      0.28,
      10
    );
    const collarMesh = new THREE.Mesh(collarGeo, this.finalePillarRingMat);
    group.add(collarMesh);

    return group;
  }

  /**
   * Bitiş çizgisinin altındaki ayrı Final Kulesinin 2x..20x katmanlarını oluşturur.
   */
  public createBonusFloorGroup(bonusFloor: BonusFloorData): THREE.Group {
    const group = new THREE.Group();
    group.position.y = bonusFloor.y;
    // Bitiş çizgisi geçilene kadar tüm bonus katmanları ve engelleri tamamen gizlidir!
    group.visible = false;
    group.scale.set(0.08, 0.25, 0.08);

    const safeMat = this.bonusMaterials.get(bonusFloor.multiplier) ?? this.iceMaterial;

    for (const slice of bonusFloor.slices) {
      const isObstacle = slice.type === 'EMBER';
      if (isObstacle) {
        const obsGeo = this.getSliceGeometry(slice.span, 'EMBER');
        const obsMesh = new THREE.Mesh(obsGeo, this.finaleObstacleMaterial);
        obsMesh.rotation.y = slice.startSector * SECTOR_ANGLE;
        obsMesh.userData.midAngle = (slice.startSector + slice.span * 0.5) * SECTOR_ANGLE;
        obsMesh.userData.sliceId = slice.id;
        obsMesh.userData.isBonusObstacle = true;
        obsMesh.visible = false;
        obsMesh.position.y = -0.22;
        obsMesh.scale.set(0.18, 0.05, 0.18);
        group.add(obsMesh);
      } else {
        const geo = this.getSliceGeometry(slice.span, 'SAFE');
        const mesh = new THREE.Mesh(geo, safeMat);
        mesh.rotation.y = slice.startSector * SECTOR_ANGLE;
        mesh.userData.midAngle = (slice.startSector + slice.span * 0.5) * SECTOR_ANGLE;
        mesh.userData.sliceId = slice.id;
        group.add(mesh);
      }
    }

    const badgeMat = this.badgeMaterials.get(bonusFloor.multiplier);
    if (badgeMat) {
      for (let b = 0; b < 4; b++) {
        const angle = (b * Math.PI) / 2 + 0.35;
        const badge = new THREE.Mesh(this.badgePlaneGeo, badgeMat);
        badge.userData.isDecoration = true;
        const r = RING_OUTER_RADIUS + 0.38;
        badge.position.set(r * Math.sin(angle), 0.32, r * Math.cos(angle));
        badge.rotation.y = angle;
        group.add(badge);
      }
    }

    return group;
  }

  /**
   * 20x bonus katını da geçtikten sonra inilen nihai altın kutup mührü tabanı.
   */
  public createSanctuaryPedestal(): THREE.Group {
    const group = new THREE.Group();

    const baseGeo = new THREE.CylinderGeometry(
      RING_OUTER_RADIUS * 1.16,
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

    const badgeMax = this.badgeMaterials.get(MAX_BONUS_MULTIPLIER);
    if (badgeMax) {
      for (let b = 0; b < 4; b++) {
        const angle = (b * Math.PI) / 2;
        const badge = new THREE.Mesh(this.badgePlaneGeo, badgeMax);
        const r = RING_OUTER_RADIUS + 0.38;
        badge.position.set(r * Math.sin(angle), 0.35, r * Math.cos(angle));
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
    width: number;
    basePositions: Float32Array;
    cols: number;
    phaseOffset: number;
  }[] = [];

  constructor() {
    this.createRibbon(18, 11, -13.5, 4.5, 0.0, '#2df8c5', '#38bdf8');
    this.createRibbon(22, 9.5, -16.5, 7.2, 2.1, '#38bdf8', '#818cf8');
  }

  private paintRibbonColors(
    geo: THREE.BufferGeometry,
    width: number,
    bottomHex: string,
    topHex: string
  ): void {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const count = pos.count;
    let colorAttr = geo.getAttribute('color') as THREE.BufferAttribute | undefined;
    const colors = colorAttr
      ? (colorAttr.array as Float32Array)
      : new Float32Array(count * 3);

    const colBottom = new THREE.Color(bottomHex);
    const colTop = new THREE.Color(topHex);

    for (let i = 0; i < count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const normX = x / (width * 0.5);
      const isTop = y > 0;
      const edgeFade = Math.max(0, 1 - Math.abs(normX) * 0.85);
      const c = isTop ? colTop : colBottom;
      const brightness = isTop ? 0.14 * edgeFade : 0.74 * edgeFade;
      colors[i * 3] = c.r * brightness;
      colors[i * 3 + 1] = c.g * brightness;
      colors[i * 3 + 2] = c.b * brightness;
    }

    if (colorAttr) {
      colorAttr.needsUpdate = true;
    } else {
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
  }

  public applyTheme(theme: RegionTheme): void {
    if (this.ribbons[0]) {
      this.paintRibbonColors(
        this.ribbons[0].mesh.geometry,
        this.ribbons[0].width,
        theme.aurora1Bottom,
        theme.aurora1Top
      );
    }
    if (this.ribbons[1]) {
      this.paintRibbonColors(
        this.ribbons[1].mesh.geometry,
        this.ribbons[1].width,
        theme.aurora2Bottom,
        theme.aurora2Top
      );
    }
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

    for (let i = 0; i < count; i++) {
      const x = pos.getX(i);
      const normX = x / (width * 0.5);
      const zCurve = Math.cos(normX * 1.2) * 2.2;
      pos.setZ(i, zCurve);
    }

    this.paintRibbonColors(geo, width, bottomHex, topHex);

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
      width,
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
