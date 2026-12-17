import * as THREE from 'three';
import { createFigureModel, disposeFigureModel } from './figures';
import { BallSkin } from './skins';

const PREVIEW_W = 72;
const PREVIEW_H = 88;
const SPHERE_RADIUS = 0.36;

/**
 * Ana haritada son kalınan (aktif) bölümün yuvarlak platformu üzerinde
 * oyuncunun seçtiği küre/figür skiniyle sürekli zıplayan 3B top önizleyicisi.
 */
export class MapBallPreview {
  private container: HTMLDivElement;
  private shadowEl: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private fallbackOrb: HTMLDivElement | null = null;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private actorRoot = new THREE.Group();
  private sphereMesh: THREE.Mesh;
  private sphereMat: THREE.MeshStandardMaterial;
  private figureGroup: THREE.Group | null = null;

  private currentSkinId = '';
  private rafId: number | null = null;
  private running = false;
  private phaseEpoch = 0;

  constructor() {
    this.container = document.createElement('div');
    this.container.className = 'map-bouncing-stage';

    this.shadowEl = document.createElement('div');
    this.shadowEl.className = 'map-ball-shadow';

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'map-ball-canvas';
    this.canvas.width = PREVIEW_W;
    this.canvas.height = PREVIEW_H;

    this.container.append(this.shadowEl, this.canvas);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, PREVIEW_W / PREVIEW_H, 0.1, 20);
    this.camera.position.set(0, 1.35, 3.35);
    this.camera.lookAt(0, 0.5, 0);

    const hemi = new THREE.HemisphereLight('#e0f7ff', '#0b2545', 1.35);
    this.scene.add(hemi);

    const dir = new THREE.DirectionalLight('#ffffff', 1.5);
    dir.position.set(2.8, 5.5, 4.5);
    this.scene.add(dir);

    const rim = new THREE.DirectionalLight('#2df8c5', 0.65);
    rim.position.set(-3.5, 2.0, -2.5);
    this.scene.add(rim);

    this.sphereMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f5fcff'),
      emissive: new THREE.Color('#5ce1e6'),
      emissiveIntensity: 0.42,
      roughness: 0.25,
      metalness: 0.06,
      flatShading: true
    });
    const sphereGeo = new THREE.IcosahedronGeometry(SPHERE_RADIUS, 1);
    this.sphereMesh = new THREE.Mesh(sphereGeo, this.sphereMat);
    this.actorRoot.add(this.sphereMesh);
    this.scene.add(this.actorRoot);

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'low-power'
      });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.setSize(PREVIEW_W, PREVIEW_H, false);
      this.renderer.setClearColor(0x000000, 0);
    } catch {
      // WebGL bağlamı açılamazsa CSS yedek topu kullan
      this.renderer = null;
      this.canvas.style.display = 'none';
      this.fallbackOrb = document.createElement('div');
      this.fallbackOrb.className = 'map-ball-fallback';
      this.container.appendChild(this.fallbackOrb);
    }
  }

  public attachToDisc(discEl: HTMLElement, skin: BallSkin): void {
    this.setSkin(skin);
    this.phaseEpoch = performance.now() * 0.001;
    discEl.appendChild(this.container);
    this.start();
  }

  public setSkin(skin: BallSkin): void {
    if (this.fallbackOrb) {
      this.fallbackOrb.style.background = skin.previewGradient;
      this.fallbackOrb.textContent = skin.emoji ?? '';
    }

    if (this.currentSkinId === skin.id) return;
    this.currentSkinId = skin.id;

    if (this.figureGroup) {
      this.actorRoot.remove(this.figureGroup);
      disposeFigureModel(this.figureGroup);
      this.figureGroup = null;
    }

    if (skin.kind === 'figure') {
      const model = createFigureModel(skin.id);
      if (model) {
        model.scale.setScalar(1.22);
        this.figureGroup = model;
        this.actorRoot.add(model);
        this.sphereMesh.visible = false;
        return;
      }
    }

    this.sphereMesh.visible = true;
    this.sphereMat.color.set(skin.baseColor);
    this.sphereMat.emissive.set(skin.emissiveColor);
  }

  public start(): void {
    if (this.running) return;
    this.running = true;

    const tick = (now: number): void => {
      if (!this.running) return;
      const sec = now * 0.001;
      const period = 0.68;
      const elapsed = Math.max(0, sec - this.phaseEpoch);
      const phase = (elapsed % period) / period; // 0..1

      // Parabolik zıplama yay yüksekliği: 0 -> 1 -> 0
      const h = 4 * phase * (1 - phase);

      // Zemine temas anında tatlı ezilme (squash) ve yükselirken hafif uzama (stretch)
      let scaleY = 1.0;
      let scaleXZ = 1.0;
      if (h < 0.14) {
        const impactT = 1 - h / 0.14;
        scaleY = 1 - impactT * 0.24;
        scaleXZ = 1 + impactT * 0.16;
      } else {
        const airStretch = Math.min(0.08, Math.abs(0.5 - phase) * 0.18);
        scaleY = 1 + airStretch;
        scaleXZ = 1 - airStretch * 0.45;
      }

      // Gölge boyutu ve koyuluğu top yükseldikçe küçülür
      const shadowScale = 1 - h * 0.45;
      const shadowAlpha = 0.48 - h * 0.25;
      this.shadowEl.style.transform = `translateX(-50%) scale(${shadowScale.toFixed(3)})`;
      this.shadowEl.style.opacity = shadowAlpha.toFixed(3);

      if (this.renderer) {
        const bounceY = SPHERE_RADIUS * scaleY + h * 0.76;
        this.actorRoot.position.y = bounceY;
        this.actorRoot.scale.set(scaleXZ, scaleY, scaleXZ);

        if (this.figureGroup) {
          this.actorRoot.rotation.set(
            (0.5 - phase) * 0.22,
            Math.sin(sec * 2.4) * 0.36,
            Math.sin(sec * 3.1) * 0.08
          );
        } else {
          this.actorRoot.rotation.set(sec * 2.1, sec * 1.6, 0);
        }

        this.renderer.render(this.scene, this.camera);
      } else if (this.fallbackOrb) {
        const pxLift = h * 26;
        this.fallbackOrb.style.transform = `translateX(-50%) translateY(${-pxLift.toFixed(1)}px) scale(${scaleXZ.toFixed(2)}, ${scaleY.toFixed(2)})`;
      }

      this.rafId = window.requestAnimationFrame(tick);
    };

    this.rafId = window.requestAnimationFrame(tick);
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
