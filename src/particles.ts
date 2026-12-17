import * as THREE from 'three';

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  scale: number;
  life: number;
  maxLife: number;
  gravity: number;
  color: THREE.Color;
}

interface FlyingSlice {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  vrx: number;
  vry: number;
  vrz: number;
  life: number;
  maxLife: number;
}

const MAX_PARTICLES = 240;
const AMBIENT_SNOW_COUNT = 75;

export class ParticleSystem {
  private instanced: THREE.InstancedMesh;
  private slots: ParticleSlot[] = [];
  private cursor = 0;
  private dummy = new THREE.Object3D();

  private flyingSlices: FlyingSlice[] = [];
  private snowInstanced: THREE.InstancedMesh;
  private snowMat: THREE.MeshBasicMaterial;
  private snowOffsets: {
    x: number;
    y: number;
    z: number;
    speed: number;
    sway: number;
  }[] = [];

  private scene: THREE.Scene;

  constructor(scene: THREE.Scene, shardGeo: THREE.BufferGeometry) {
    this.scene = scene;

    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff
    });
    this.instanced = new THREE.InstancedMesh(shardGeo, mat, MAX_PARTICLES);
    this.instanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.instanced.frustumCulled = false;

    const zeroColor = new THREE.Color(0xffffff);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.slots.push({
        active: false,
        x: 0,
        y: -9999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        vrx: 0,
        vry: 0,
        scale: 0,
        life: 0,
        maxLife: 1,
        gravity: 16,
        color: new THREE.Color(0xffffff)
      });
      this.dummy.position.set(0, -9999, 0);
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.instanced.setMatrixAt(i, this.dummy.matrix);
      this.instanced.setColorAt(i, zeroColor);
    }
    this.scene.add(this.instanced);

    const snowGeo = new THREE.OctahedronGeometry(0.055, 0);
    this.snowMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#bae6fd'),
      transparent: true,
      opacity: 0.55
    });
    this.snowInstanced = new THREE.InstancedMesh(snowGeo, this.snowMat, AMBIENT_SNOW_COUNT);
    this.snowInstanced.frustumCulled = false;

    for (let i = 0; i < AMBIENT_SNOW_COUNT; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 3.1 + Math.random() * 6.5;
      this.snowOffsets.push({
        x: Math.cos(angle) * radius,
        y: (Math.random() - 0.5) * 22,
        z: Math.sin(angle) * radius - 1.5,
        speed: 0.45 + Math.random() * 0.75,
        sway: Math.random() * Math.PI * 2
      });
    }
    this.scene.add(this.snowInstanced);
  }

  public setAmbientSnowColor(hex: string): void {
    this.snowMat.color.set(hex);
  }

  public emitBurst(
    pos: THREE.Vector3,
    count: number,
    colorHex: string,
    speed = 4.2,
    scaleBase = 1.0,
    gravity = 16
  ): void {
    const col = new THREE.Color(colorHex);
    for (let i = 0; i < count; i++) {
      const slot = this.slots[this.cursor];
      this.cursor = (this.cursor + 1) % MAX_PARTICLES;

      const theta = Math.random() * Math.PI * 2;
      const horiz = (0.35 + Math.random() * 0.85) * speed;

      slot.active = true;
      slot.x = pos.x + (Math.random() - 0.5) * 0.16;
      slot.y = pos.y + (Math.random() - 0.5) * 0.12;
      slot.z = pos.z + (Math.random() - 0.5) * 0.16;
      slot.vx = Math.cos(theta) * horiz;
      slot.vy = (0.4 + Math.random() * 0.9) * speed * 0.75;
      slot.vz = Math.sin(theta) * horiz;
      slot.rx = Math.random() * Math.PI;
      slot.ry = Math.random() * Math.PI;
      slot.rz = Math.random() * Math.PI;
      slot.vrx = (Math.random() - 0.5) * 12;
      slot.vry = (Math.random() - 0.5) * 12;
      slot.scale = scaleBase * (0.65 + Math.random() * 0.75);
      slot.maxLife = 0.38 + Math.random() * 0.28;
      slot.life = slot.maxLife;
      slot.gravity = gravity;
      slot.color.copy(col);

      this.instanced.setColorAt(
        (this.cursor - 1 + MAX_PARTICLES) % MAX_PARTICLES,
        slot.color
      );
    }
    if (this.instanced.instanceColor) {
      this.instanced.instanceColor.needsUpdate = true;
    }
  }

  public emitTrail(
    pos: THREE.Vector3,
    mode: 'normal' | 'form1' | 'form2' | 'form3' | 'drill',
    skinTrailHex = '#e0f7ff'
  ): void {
    const count = mode === 'form3' || mode === 'drill' ? 2 : 1;
    for (let c = 0; c < count; c++) {
      const slot = this.slots[this.cursor];
      this.cursor = (this.cursor + 1) % MAX_PARTICLES;

      const spread =
        mode === 'form3' || mode === 'drill'
          ? 0.28
          : mode === 'form2'
            ? 0.22
            : 0.14;

      slot.active = true;
      slot.x = pos.x + (Math.random() - 0.5) * spread;
      slot.y = pos.y + 0.08 + Math.random() * 0.12;
      slot.z = pos.z + (Math.random() - 0.5) * spread;
      slot.vx = (Math.random() - 0.5) * (mode === 'normal' ? 0.6 : 1.7);
      slot.vy = 0.9 + Math.random() * (mode === 'form3' ? 2.4 : 1.4);
      slot.vz = (Math.random() - 0.5) * (mode === 'normal' ? 0.6 : 1.7);
      slot.rx = Math.random() * 3;
      slot.ry = Math.random() * 3;
      slot.rz = 0;
      slot.vrx = 6;
      slot.vry = 6;
      slot.scale =
        mode === 'form3'
          ? 1.55
          : mode === 'drill'
            ? 1.38
            : mode === 'form2'
              ? 1.25
              : mode === 'form1'
                ? 1.02
                : 0.62;
      slot.maxLife =
        mode === 'form3'
          ? 0.38
          : mode === 'form2' || mode === 'drill'
            ? 0.32
            : mode === 'form1'
              ? 0.27
              : 0.2;
      slot.life = slot.maxLife;
      slot.gravity = 0;

      if (mode === 'form3') {
        const r = Math.random();
        slot.color.set(r < 0.45 ? '#fde047' : r < 0.8 ? '#ff5e1a' : '#ffffff');
      } else if (mode === 'form2') {
        slot.color.set(Math.random() < 0.55 ? '#e879f9' : '#818cf8');
      } else if (mode === 'form1') {
        slot.color.set(Math.random() < 0.5 ? '#2df8c5' : '#38bdf8');
      } else if (mode === 'drill') {
        slot.color.set(Math.random() < 0.55 ? '#fde047' : '#2df8c5');
      } else {
        slot.color.set(skinTrailHex);
      }

      this.instanced.setColorAt(
        (this.cursor - 1 + MAX_PARTICLES) % MAX_PARTICLES,
        slot.color
      );
    }
    if (this.instanced.instanceColor) {
      this.instanced.instanceColor.needsUpdate = true;
    }
  }

  /**
   * Tek bir çatlak ince buz dilimi 2. sekmede kırıldığında o dilimi dışa fırlatır.
   */
  public launchSingleSlice(mesh: THREE.Mesh, towerRotationY: number): void {
    const midLocalAngle = (mesh.userData.midAngle as number) ?? 0;
    const worldAngle = midLocalAngle + towerRotationY;

    const worldPos = new THREE.Vector3();
    mesh.getWorldPosition(worldPos);
    const worldQuat = new THREE.Quaternion();
    mesh.getWorldQuaternion(worldQuat);

    if (mesh.parent) {
      mesh.parent.remove(mesh);
    }
    mesh.position.copy(worldPos);
    mesh.quaternion.copy(worldQuat);
    this.scene.add(mesh);

    const radialSpeed = 4.6 + Math.random() * 2.2;
    this.flyingSlices.push({
      mesh,
      vx: Math.sin(worldAngle) * radialSpeed,
      vy: 1.8 + Math.random() * 1.4,
      vz: Math.cos(worldAngle) * radialSpeed,
      vrx: (Math.random() - 0.5) * 8,
      vry: (Math.random() - 0.5) * 4,
      vrz: (Math.random() - 0.5) * 8,
      life: 0.56,
      maxLife: 0.56
    });
  }

  public launchFloorSlices(
    floorGroup: THREE.Group,
    towerRotationY: number,
    violentSmash: boolean
  ): void {
    const children = [...floorGroup.children];
    for (const child of children) {
      if (
        child.userData.isPowerUp ||
        child.userData.isKey ||
        child.userData.isDecal ||
        child.userData.isCrystal ||
        child.userData.isDecoration
      ) {
        floorGroup.remove(child);
        continue;
      }
      if (!(child instanceof THREE.Mesh)) {
        floorGroup.remove(child);
        continue;
      }

      const midLocalAngle = (child.userData.midAngle as number) ?? 0;
      const worldAngle = midLocalAngle + towerRotationY;

      const worldPos = new THREE.Vector3();
      child.getWorldPosition(worldPos);
      const worldQuat = new THREE.Quaternion();
      child.getWorldQuaternion(worldQuat);

      floorGroup.remove(child);
      child.position.copy(worldPos);
      child.quaternion.copy(worldQuat);
      this.scene.add(child);

      const radialSpeed = violentSmash
        ? 6.5 + Math.random() * 3.5
        : 3.4 + Math.random() * 1.8;
      const upSpeed = violentSmash
        ? 2.8 + Math.random() * 2.4
        : 1.1 + Math.random() * 1.1;

      this.flyingSlices.push({
        mesh: child,
        vx: Math.sin(worldAngle) * radialSpeed,
        vy: upSpeed,
        vz: Math.cos(worldAngle) * radialSpeed,
        vrx: (Math.random() - 0.5) * (violentSmash ? 9 : 5),
        vry: (Math.random() - 0.5) * 4,
        vrz: (Math.random() - 0.5) * (violentSmash ? 9 : 5),
        life: 0.62,
        maxLife: 0.62
      });
    }
  }

  public clearFlyingSlices(): void {
    for (const fs of this.flyingSlices) {
      this.scene.remove(fs.mesh);
    }
    this.flyingSlices.length = 0;
  }

  public update(dt: number, elapsed: number, cameraY: number): void {
    let dirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const s = this.slots[i];
      if (!s.active) continue;
      dirty = true;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        this.dummy.position.set(0, -9999, 0);
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.instanced.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      s.vy -= s.gravity * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.rx += s.vrx * dt;
      s.ry += s.vry * dt;

      const t = Math.max(0, s.life / s.maxLife);
      this.dummy.position.set(s.x, s.y, s.z);
      this.dummy.rotation.set(s.rx, s.ry, s.rz);
      this.dummy.scale.setScalar(s.scale * t);
      this.dummy.updateMatrix();
      this.instanced.setMatrixAt(i, this.dummy.matrix);
    }
    if (dirty) {
      this.instanced.instanceMatrix.needsUpdate = true;
    }

    for (let i = this.flyingSlices.length - 1; i >= 0; i--) {
      const fs = this.flyingSlices[i];
      fs.life -= dt;
      if (fs.life <= 0) {
        this.scene.remove(fs.mesh);
        this.flyingSlices.splice(i, 1);
        continue;
      }
      fs.vy -= 20 * dt;
      fs.mesh.position.x += fs.vx * dt;
      fs.mesh.position.y += fs.vy * dt;
      fs.mesh.position.z += fs.vz * dt;
      fs.mesh.rotation.x += fs.vrx * dt;
      fs.mesh.rotation.y += fs.vry * dt;
      fs.mesh.rotation.z += fs.vrz * dt;
      const scale = Math.max(0.01, fs.life / fs.maxLife);
      fs.mesh.scale.setScalar(scale);
    }

    for (let i = 0; i < AMBIENT_SNOW_COUNT; i++) {
      const sn = this.snowOffsets[i];
      let relY = (sn.y - elapsed * sn.speed) % 22;
      if (relY < -11) relY += 22;
      if (relY > 11) relY -= 22;

      const x = sn.x + Math.sin(elapsed * 0.9 + sn.sway) * 0.35;
      const y = cameraY - 2 + relY;
      this.dummy.position.set(x, y, sn.z);
      this.dummy.rotation.set(elapsed + sn.sway, elapsed * 0.7, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.snowInstanced.setMatrixAt(i, this.dummy.matrix);
    }
    this.snowInstanced.instanceMatrix.needsUpdate = true;
  }
}
