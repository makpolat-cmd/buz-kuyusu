import * as THREE from 'three';

/**
 * Anahtarla açılan 10 özel figür küre modeli (sade low-poly) ve toplanabilir altın anahtar.
 * Tüm figürler +Z yönüne (kameraya) bakar ve otomatik olarak küre boyutuna normalize edilir.
 */

const materialCache = new Map<string, THREE.MeshStandardMaterial>();

function mat(color: string, emissiveIntensity = 0.14): THREE.MeshStandardMaterial {
  const key = `${color}|${emissiveIntensity}`;
  let m = materialCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color),
      emissive: new THREE.Color(color),
      emissiveIntensity,
      roughness: 0.55,
      metalness: 0.04,
      flatShading: true
    });
    materialCache.set(key, m);
  }
  return m;
}

function sphere(
  g: THREE.Group,
  r: number,
  color: string,
  x = 0,
  y = 0,
  z = 0,
  sx = 1,
  sy = 1,
  sz = 1,
  glow = 0.14
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mat(color, glow));
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  g.add(m);
  return m;
}

function cone(
  g: THREE.Group,
  r: number,
  h: number,
  color: string,
  x: number,
  y: number,
  z: number,
  rx = 0,
  rz = 0,
  seg = 8,
  glow = 0.14
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat(color, glow));
  m.position.set(x, y, z);
  m.rotation.set(rx, 0, rz);
  g.add(m);
  return m;
}

function box(
  g: THREE.Group,
  w: number,
  h: number,
  d: number,
  color: string,
  x: number,
  y: number,
  z: number,
  ry = 0,
  rz = 0
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y, z);
  m.rotation.set(0, ry, rz);
  g.add(m);
  return m;
}

function cyl(
  g: THREE.Group,
  rt: number,
  rb: number,
  h: number,
  color: string,
  x: number,
  y: number,
  z: number,
  seg = 10,
  ry = 0,
  glow = 0.14
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color, glow));
  m.position.set(x, y, z);
  m.rotation.y = ry;
  g.add(m);
  return m;
}

function buildBear(g: THREE.Group): void {
  sphere(g, 1, '#a16207');
  sphere(g, 0.36, '#a16207', -0.72, 0.8, 0.02);
  sphere(g, 0.36, '#a16207', 0.72, 0.8, 0.02);
  sphere(g, 0.2, '#fcd9a0', -0.72, 0.8, 0.26);
  sphere(g, 0.2, '#fcd9a0', 0.72, 0.8, 0.26);
  sphere(g, 0.42, '#fde68a', 0, -0.22, 0.82, 1, 0.85, 0.8);
  sphere(g, 0.14, '#1c1917', 0, -0.02, 1.18);
  sphere(g, 0.11, '#1c1917', -0.36, 0.28, 0.92);
  sphere(g, 0.11, '#1c1917', 0.36, 0.28, 0.92);
  sphere(g, 0.13, '#fb7185', -0.62, -0.1, 0.78, 1, 0.7, 0.4);
  sphere(g, 0.13, '#fb7185', 0.62, -0.1, 0.78, 1, 0.7, 0.4);
}

function buildPenguin(g: THREE.Group): void {
  sphere(g, 1, '#1e293b', 0, 0, 0, 0.95, 1.08, 0.95);
  sphere(g, 0.82, '#f8fafc', 0, -0.12, 0.3, 0.85, 0.95, 0.7);
  cone(g, 0.2, 0.42, '#fb923c', 0, 0.3, 0.98, Math.PI / 2);
  sphere(g, 0.16, '#ffffff', -0.34, 0.52, 0.8);
  sphere(g, 0.16, '#ffffff', 0.34, 0.52, 0.8);
  sphere(g, 0.08, '#0f172a', -0.34, 0.52, 0.95);
  sphere(g, 0.08, '#0f172a', 0.34, 0.52, 0.95);
  sphere(g, 0.28, '#0f172a', -1.0, -0.1, 0, 0.35, 1, 0.6);
  sphere(g, 0.28, '#0f172a', 1.0, -0.1, 0, 0.35, 1, 0.6);
  box(g, 0.4, 0.12, 0.5, '#fb923c', -0.4, -1.02, 0.35);
  box(g, 0.4, 0.12, 0.5, '#fb923c', 0.4, -1.02, 0.35);
}

function buildSnowman(g: THREE.Group): void {
  sphere(g, 1, '#f8fafc', 0, -0.55, 0);
  sphere(g, 0.68, '#f8fafc', 0, 0.78, 0);
  cyl(g, 0.62, 0.7, 0.2, '#ef4444', 0, 0.14, 0, 10);
  cone(g, 0.1, 0.52, '#fb923c', 0, 0.78, 0.82, Math.PI / 2);
  sphere(g, 0.07, '#111827', -0.22, 0.98, 0.6);
  sphere(g, 0.07, '#111827', 0.22, 0.98, 0.6);
  sphere(g, 0.08, '#111827', 0, -0.15, 0.97);
  sphere(g, 0.08, '#111827', 0, -0.55, 1.02);
  cyl(g, 0.55, 0.55, 0.08, '#111827', 0, 1.42, 0, 12);
  cyl(g, 0.36, 0.36, 0.5, '#111827', 0, 1.68, 0, 12);
  cyl(g, 0.37, 0.37, 0.1, '#ef4444', 0, 1.5, 0, 12);
}

function buildCat(g: THREE.Group): void {
  sphere(g, 1, '#9ca3af', 0, 0, 0, 1, 0.95, 1);
  cone(g, 0.38, 0.72, '#9ca3af', -0.62, 0.98, 0, 0, 0.3, 4);
  cone(g, 0.38, 0.72, '#9ca3af', 0.62, 0.98, 0, 0, -0.3, 4);
  cone(g, 0.2, 0.4, '#fda4af', -0.62, 0.92, 0.12, 0, 0.3, 4);
  cone(g, 0.2, 0.4, '#fda4af', 0.62, 0.92, 0.12, 0, -0.3, 4);
  sphere(g, 0.15, '#4ade80', -0.36, 0.2, 0.88, 1, 1.2, 0.6);
  sphere(g, 0.15, '#4ade80', 0.36, 0.2, 0.88, 1, 1.2, 0.6);
  sphere(g, 0.07, '#111827', -0.36, 0.2, 0.97, 0.6, 1.4, 0.6);
  sphere(g, 0.07, '#111827', 0.36, 0.2, 0.97, 0.6, 1.4, 0.6);
  sphere(g, 0.1, '#f472b6', 0, -0.12, 1.0);
  box(g, 0.7, 0.03, 0.03, '#f9fafb', -0.78, -0.18, 0.78, 0, 0.12);
  box(g, 0.7, 0.03, 0.03, '#f9fafb', 0.78, -0.18, 0.78, 0, -0.12);
  box(g, 0.1, 0.34, 0.06, '#6b7280', 0, 0.86, 0.5);
  box(g, 0.1, 0.28, 0.06, '#6b7280', -0.24, 0.82, 0.5, 0, 0.3);
  box(g, 0.1, 0.28, 0.06, '#6b7280', 0.24, 0.82, 0.5, 0, -0.3);
}

function buildEiffel(g: THREE.Group): void {
  const iron = '#78716c';
  const dark = '#57534e';
  cyl(g, 0.42, 1.0, 1.1, iron, 0, -0.85, 0, 4, Math.PI / 4);
  box(g, 0.82, 0.1, 0.82, dark, 0, -0.28, 0);
  cyl(g, 0.2, 0.4, 0.9, iron, 0, 0.22, 0, 4, Math.PI / 4);
  box(g, 0.5, 0.08, 0.5, dark, 0, 0.7, 0);
  cyl(g, 0.04, 0.18, 0.9, iron, 0, 1.18, 0, 4, Math.PI / 4);
  cone(g, 0.04, 0.42, dark, 0, 1.84, 0, 0, 0, 4);
  box(g, 0.5, 0.5, 0.12, '#44403c', 0, -1.1, 0.5);
}

function buildRocket(g: THREE.Group): void {
  cyl(g, 0.6, 0.6, 1.6, '#f1f5f9', 0, 0, 0, 10);
  cone(g, 0.6, 0.9, '#ef4444', 0, 1.25, 0, 0, 0, 10);
  cyl(g, 0.62, 0.62, 0.18, '#2563eb', 0, -0.4, 0, 10);
  sphere(g, 0.28, '#38bdf8', 0, 0.3, 0.55, 1, 1, 0.5, 0.5);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    box(g, 0.1, 0.7, 0.5, '#ef4444', Math.sin(a) * 0.75, -0.7, Math.cos(a) * 0.75, a);
  }
  cone(g, 0.38, 0.8, '#fb923c', 0, -1.2, 0, Math.PI, 0, 8, 0.8);
}

function buildDuck(g: THREE.Group): void {
  sphere(g, 1, '#fde047', 0, 0, 0, 1, 0.9, 1.05);
  sphere(g, 0.6, '#fde047', 0, 0.95, 0.45);
  box(g, 0.5, 0.14, 0.3, '#fb923c', 0, 0.88, 1.05);
  sphere(g, 0.08, '#111827', -0.26, 1.1, 0.92);
  sphere(g, 0.08, '#111827', 0.26, 1.1, 0.92);
  sphere(g, 0.5, '#facc15', -1.0, 0, -0.05, 0.25, 0.7, 1);
  sphere(g, 0.5, '#facc15', 1.0, 0, -0.05, 0.25, 0.7, 1);
  cone(g, 0.3, 0.5, '#fde047', 0, 0.4, -1.0, -Math.PI / 2.4, 0, 6);
  cone(g, 0.1, 0.3, '#fde047', 0, 1.6, 0.4, 0, 0, 5);
}

function buildMushroom(g: THREE.Group): void {
  cyl(g, 0.45, 0.55, 1.0, '#fef3c7', 0, -0.6, 0, 10);
  const capGeo = new THREE.SphereGeometry(1.15, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const cap = new THREE.Mesh(capGeo, mat('#dc2626'));
  cap.position.y = -0.1;
  g.add(cap);
  cyl(g, 1.15, 1.15, 0.05, '#fde68a', 0, -0.1, 0, 14);
  const dot = (dx: number, dy: number, dz: number, r: number): void => {
    const v = new THREE.Vector3(dx, dy, dz).normalize().multiplyScalar(1.13);
    sphere(g, r, '#ffffff', v.x, v.y - 0.1, v.z, 1, 0.6, 1);
  };
  dot(0, 1, 0, 0.2);
  dot(0.7, 0.75, 0.5, 0.17);
  dot(-0.7, 0.75, 0.5, 0.17);
  dot(0.1, 0.65, -0.95, 0.17);
  dot(0.95, 0.55, -0.4, 0.15);
  dot(-0.95, 0.55, -0.4, 0.15);
  sphere(g, 0.07, '#111827', -0.2, -0.78, 0.5);
  sphere(g, 0.07, '#111827', 0.2, -0.78, 0.5);
}

function buildWatermelon(g: THREE.Group): void {
  const geo = new THREE.SphereGeometry(1, 18, 12);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const light = new THREE.Color('#4ade80');
  const darkC = new THREE.Color('#14532d');
  for (let i = 0; i < pos.count; i++) {
    const ang = Math.atan2(pos.getX(i), pos.getZ(i));
    const c = Math.sin(ang * 6) > 0.25 ? darkC : light;
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const body = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.5,
      flatShading: true,
      emissive: new THREE.Color('#166534'),
      emissiveIntensity: 0.2
    })
  );
  g.add(body);
  cyl(g, 0.06, 0.1, 0.28, '#854d0e', 0, 1.0, 0, 6);
  box(g, 0.34, 0.04, 0.16, '#22c55e', 0.2, 1.08, 0, 0, 0.3);
  sphere(g, 0.1, '#111827', -0.32, 0.3, 0.92);
  sphere(g, 0.1, '#111827', 0.32, 0.3, 0.92);
  sphere(g, 0.13, '#f9a8d4', -0.58, 0.0, 0.8, 1, 0.7, 0.4);
  sphere(g, 0.13, '#f9a8d4', 0.58, 0.0, 0.8, 1, 0.7, 0.4);
}

function buildOwl(g: THREE.Group): void {
  sphere(g, 1, '#92400e', 0, 0, 0, 1, 1.05, 0.95);
  sphere(g, 0.72, '#fcd9a8', 0, -0.2, 0.45, 0.9, 1, 0.6);
  sphere(g, 0.36, '#ffffff', -0.4, 0.38, 0.8, 1, 1, 0.45);
  sphere(g, 0.36, '#ffffff', 0.4, 0.38, 0.8, 1, 1, 0.45);
  sphere(g, 0.17, '#111827', -0.4, 0.38, 1.0);
  sphere(g, 0.17, '#111827', 0.4, 0.38, 1.0);
  cone(g, 0.14, 0.32, '#f59e0b', 0, 0.06, 1.0, Math.PI / 2, 0, 5);
  cone(g, 0.2, 0.5, '#78350f', -0.6, 1.02, 0, 0, 0.35, 5);
  cone(g, 0.2, 0.5, '#78350f', 0.6, 1.02, 0, 0, -0.35, 5);
  sphere(g, 0.4, '#78350f', -0.98, -0.1, 0, 0.3, 1, 0.7);
  sphere(g, 0.4, '#78350f', 0.98, -0.1, 0, 0.3, 1, 0.7);
  box(g, 0.28, 0.1, 0.34, '#f59e0b', -0.35, -1.04, 0.5);
  box(g, 0.28, 0.1, 0.34, '#f59e0b', 0.35, -1.04, 0.5);
}

const BUILDERS: Record<string, { build: (g: THREE.Group) => void; size: number }> = {
  fig_bear: { build: buildBear, size: 0.66 },
  fig_penguin: { build: buildPenguin, size: 0.68 },
  fig_snowman: { build: buildSnowman, size: 0.78 },
  fig_cat: { build: buildCat, size: 0.7 },
  fig_eiffel: { build: buildEiffel, size: 0.84 },
  fig_rocket: { build: buildRocket, size: 0.84 },
  fig_duck: { build: buildDuck, size: 0.7 },
  fig_mushroom: { build: buildMushroom, size: 0.7 },
  fig_watermelon: { build: buildWatermelon, size: 0.68 },
  fig_owl: { build: buildOwl, size: 0.68 }
};

/**
 * `holder` -> `norm` -> figür parçaları. Oyun yalnızca `holder`'ın ölçek/dönüşünü sürer;
 * `norm` figürü merkezleyip küre boyutuna sabitler.
 */
export function createFigureModel(id: string): THREE.Group | null {
  const entry = BUILDERS[id];
  if (!entry) return null;

  const parts = new THREE.Group();
  entry.build(parts);

  const bounds = new THREE.Box3().setFromObject(parts);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);

  parts.position.set(-center.x, -center.y, -center.z);

  const norm = new THREE.Group();
  norm.add(parts);
  norm.scale.setScalar(entry.size / maxDim);

  const holder = new THREE.Group();
  holder.add(norm);
  return holder;
}

export function disposeFigureModel(group: THREE.Object3D): void {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) {
      mesh.geometry.dispose();
    }
  });
}

/** Katlarda boşluğun içinde süzülen toplanabilir altın anahtar */
export function createKeyModel(): THREE.Group {
  const g = new THREE.Group();
  g.userData.isKey = true;

  const gold = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fbbf24'),
    emissive: new THREE.Color('#f59e0b'),
    emissiveIntensity: 0.95,
    roughness: 0.25,
    metalness: 0.35,
    flatShading: true
  });

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.056, 6, 10), gold);
  ring.position.y = 0.34;
  g.add(ring);

  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.52, 0.075), gold);
  shaft.position.y = 0.0;
  g.add(shaft);

  const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.075, 0.075), gold);
  tooth1.position.set(0.11, -0.2, 0);
  g.add(tooth1);

  const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.075, 0.075), gold);
  tooth2.position.set(0.085, -0.08, 0);
  g.add(tooth2);

  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.46, 0.02, 6, 20),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#fde047'),
      transparent: true,
      opacity: 0.6,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  halo.position.y = 0.08;
  halo.userData.isHalo = true;
  g.add(halo);

  g.scale.setScalar(1.1);
  return g;
}
