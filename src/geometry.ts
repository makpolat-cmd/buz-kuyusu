import * as THREE from 'three';
import { SECTOR_ANGLE } from './types';

export const PILLAR_RADIUS = 0.96;
export const RING_INNER_RADIUS = 0.99;
export const RING_OUTER_RADIUS = 2.46;
export const BALL_ORBIT_RADIUS = 1.68;
export const BALL_RADIUS = 0.27;
export const FLOOR_THICKNESS = 0.38;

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

/**
 * [0, span * SECTOR_ANGLE] aralığında pahlı (beveled) low-poly halka dilimi üretir.
 * Açılar +Z ekseninden +X yönüne doğru ölçülür: x = r * sin(a), z = r * cos(a).
 * Kor (isEmber = true) dilimlerinin üst yüzeyine low-poly volkanik kor çıkıntıları eklenir.
 */
function createArcSliceGeometry(span: number, isEmber: boolean): THREE.BufferGeometry {
  const pad = 0.014;
  const startAngle = pad;
  const endAngle = span * SECTOR_ANGLE - pad;
  const subSteps = Math.max(2, span * 2); // Her 30° dilim için 2 faset (15° low-poly kırılım)
  const stepAngle = (endAngle - startAngle) / subSteps;

  const rIn = RING_INNER_RADIUS;
  const rOut = RING_OUTER_RADIUS;
  const rBevelIn = rIn + 0.07;
  const rBevelOut = rOut - 0.08;

  const yTop = 0;
  const yShoulder = -0.055;
  const yBot = -FLOOR_THICKNESS;

  const positions: number[] = [];

  const pt = (r: number, a: number, y: number): [number, number, number] => [
    r * Math.sin(a),
    y,
    r * Math.cos(a)
  ];

  for (let i = 0; i < subSteps; i++) {
    const a0 = startAngle + i * stepAngle;
    const a1 = a0 + stepAngle;

    // Üst iç pah
    pushQuad(
      positions,
      pt(rIn, a0, yShoulder),
      pt(rBevelIn, a0, yTop),
      pt(rBevelIn, a1, yTop),
      pt(rIn, a1, yShoulder)
    );

    // Ana üst yüzey
    pushQuad(
      positions,
      pt(rBevelIn, a0, yTop),
      pt(rBevelOut, a0, yTop),
      pt(rBevelOut, a1, yTop),
      pt(rBevelIn, a1, yTop)
    );

    // Üst dış pah
    pushQuad(
      positions,
      pt(rBevelOut, a0, yTop),
      pt(rOut, a0, yShoulder),
      pt(rOut, a1, yShoulder),
      pt(rBevelOut, a1, yTop)
    );

    // Dış yan duvar
    pushQuad(
      positions,
      pt(rOut, a0, yBot),
      pt(rOut, a1, yBot),
      pt(rOut, a1, yShoulder),
      pt(rOut, a0, yShoulder)
    );

    // İç yan duvar
    pushQuad(
      positions,
      pt(rIn, a0, yBot),
      pt(rIn, a0, yShoulder),
      pt(rIn, a1, yShoulder),
      pt(rIn, a1, yBot)
    );

    // Alt taban
    pushQuad(
      positions,
      pt(rIn, a0, yBot),
      pt(rIn, a1, yBot),
      pt(rOut, a1, yBot),
      pt(rOut, a0, yBot)
    );

    // Kızgın kor dilimlerine görsel olarak ayırt edici low-poly kor piramitleri ekle
    if (isEmber) {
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
    }
  }

  // Başlangıç kapağı (a = startAngle)
  const sInBot = pt(rIn, startAngle, yBot);
  const sOutBot = pt(rOut, startAngle, yBot);
  const sOutSh = pt(rOut, startAngle, yShoulder);
  const sBevOut = pt(rBevelOut, startAngle, yTop);
  const sBevIn = pt(rBevelIn, startAngle, yTop);
  const sInSh = pt(rIn, startAngle, yShoulder);
  pushQuad(positions, sInBot, sOutBot, sOutSh, sInSh);
  pushQuad(positions, sInSh, sOutSh, sBevOut, sBevIn);

  // Bitiş kapağı (a = endAngle)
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

export class AssetLibrary {
  private safeSliceGeos = new Map<number, THREE.BufferGeometry>();
  private emberSliceGeos = new Map<number, THREE.BufferGeometry>();

  public readonly iceMaterial: THREE.MeshStandardMaterial;
  public readonly emberMaterial: THREE.MeshStandardMaterial;
  public readonly pillarMaterial: THREE.MeshStandardMaterial;
  public readonly pillarGlowRingMat: THREE.MeshBasicMaterial;
  public readonly ballMaterial: THREE.MeshStandardMaterial;
  public readonly ballAuraMaterial: THREE.MeshBasicMaterial;
  public readonly shadowMaterial: THREE.MeshBasicMaterial;
  public readonly frostDecalMaterial: THREE.MeshBasicMaterial;
  public readonly finishBaseMaterial: THREE.MeshStandardMaterial;
  public readonly finishRuneMaterial: THREE.MeshBasicMaterial;

  public readonly ballGeo: THREE.BufferGeometry;
  public readonly ballAuraGeo: THREE.BufferGeometry;
  public readonly shadowGeo: THREE.BufferGeometry;
  public readonly frostDecalGeo: THREE.BufferGeometry;
  public readonly shardGeo: THREE.BufferGeometry;

  constructor() {
    // Güvenli buzul dilimi materyali
    this.iceMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#9ee8ff'),
      emissive: new THREE.Color('#0c3b5e'),
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.08,
      flatShading: true
    });

    // Kızgın kor dilimi materyali
    this.emberMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ff3d14'),
      emissive: new THREE.Color('#ff5500'),
      emissiveIntensity: 0.85,
      roughness: 0.42,
      metalness: 0.12,
      flatShading: true
    });

    // Merkez buz sütunu materyali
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

    // Kar küresi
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
      color: new THREE.Color('#2df8c5'),
      transparent: true,
      opacity: 0.85
    });

    this.ballGeo = new THREE.IcosahedronGeometry(BALL_RADIUS, 1);
    this.ballAuraGeo = new THREE.IcosahedronGeometry(BALL_RADIUS * 1.45, 1);

    this.shadowGeo = new THREE.CircleGeometry(BALL_RADIUS * 0.95, 10);
    this.shadowGeo.rotateX(-Math.PI / 2);

    this.frostDecalGeo = new THREE.RingGeometry(0.05, 0.23, 7);
    this.frostDecalGeo.rotateX(-Math.PI / 2);

    this.shardGeo = new THREE.OctahedronGeometry(0.11, 0);

    for (let span = 1; span <= 4; span++) {
      this.safeSliceGeos.set(span, createArcSliceGeometry(span, false));
    }
    for (let span = 1; span <= 3; span++) {
      this.emberSliceGeos.set(span, createArcSliceGeometry(span, true));
    }
  }

  public getSliceGeometry(span: number, isEmber: boolean): THREE.BufferGeometry {
    const map = isEmber ? this.emberSliceGeos : this.safeSliceGeos;
    let geo = map.get(span);
    if (!geo) {
      geo = createArcSliceGeometry(span, isEmber);
      map.set(span, geo);
    }
    return geo;
  }

  /**
   * Kuyu tabanındaki özgün low-poly Kutup Kristali Mührü platformu.
   */
  public createFinishPlatform(): THREE.Group {
    const group = new THREE.Group();

    const baseGeo = new THREE.CylinderGeometry(
      RING_OUTER_RADIUS * 1.12,
      RING_OUTER_RADIUS * 0.96,
      0.55,
      12
    );
    baseGeo.translate(0, -0.275, 0);
    const baseMesh = new THREE.Mesh(baseGeo, this.finishBaseMaterial);
    group.add(baseMesh);

    // Kutup yıldızı/kar kristali halkaları
    const outerRingGeo = new THREE.RingGeometry(1.18, 2.32, 12);
    outerRingGeo.rotateX(-Math.PI / 2);
    const outerRing = new THREE.Mesh(outerRingGeo, this.finishRuneMaterial);
    outerRing.position.y = 0.012;
    group.add(outerRing);

    // 6 köşeli kristal kollar
    const spokeGeo = new THREE.BoxGeometry(0.16, 0.04, 2.55);
    for (let i = 0; i < 6; i++) {
      const spoke = new THREE.Mesh(spokeGeo, this.finishRuneMaterial);
      spoke.position.y = 0.025;
      spoke.rotation.y = (i * Math.PI) / 6;
      group.add(spoke);
    }

    return group;
  }
}

/**
 * Arka planda dalgalanan low-poly Kutup Işığı (Aurora Borealis) şeritleri.
 */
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
      // Hafif yay biçiminde kuyunun arkasına sar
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
