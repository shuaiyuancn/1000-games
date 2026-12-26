import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BACKDROPS, type Backdrop, P } from './palette';

const matCache = new Map<string, THREE.MeshStandardMaterial>();
/** Shared flat-shaded material by colour. Never disposed. */
export function mat(color: number, opts: { emissive?: number; opacity?: number; rough?: number } = {}): THREE.MeshStandardMaterial {
  const key = `${color}|${opts.emissive ?? ''}|${opts.opacity ?? ''}|${opts.rough ?? ''}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: opts.rough ?? 0.85, metalness: 0 });
    if (opts.emissive !== undefined) { m.emissive.setHex(opts.emissive); m.emissiveIntensity = 0.9; }
    if (opts.opacity !== undefined) { m.transparent = true; m.opacity = opts.opacity; }
    m.userData.shared = true;
    matCache.set(key, m);
  }
  return m;
}

function mesh(geo: THREE.BufferGeometry, color: number | THREE.Material, shadow = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, typeof color === 'number' ? mat(color) : color);
  m.castShadow = shadow; m.receiveShadow = true;
  return m;
}
/** Chunky rounded box: the house shape of the arcade. */
export function box(w: number, h: number, d: number, color: number | THREE.Material, r = 0.12): THREE.Mesh {
  const rr = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
  return mesh(rr > 0.005 ? new RoundedBoxGeometry(w, h, d, 2, rr) : new THREE.BoxGeometry(w, h, d), color);
}
export function ball(r: number, color: number | THREE.Material, detail = 1): THREE.Mesh {
  return mesh(new THREE.IcosahedronGeometry(r, detail), color);
}
export function cyl(rTop: number, rBot: number, h: number, color: number | THREE.Material, seg = 10): THREE.Mesh {
  return mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), color);
}
export function cone(r: number, h: number, color: number | THREE.Material, seg = 8): THREE.Mesh {
  return mesh(new THREE.ConeGeometry(r, h, seg), color);
}
export function slab(w: number, d: number, color: number | THREE.Material, y = 0): THREE.Mesh {
  const m = mesh(new THREE.PlaneGeometry(w, d), color, false);
  m.rotation.x = -Math.PI / 2; m.position.y = y;
  return m;
}

const texCache = new Map<string, THREE.CanvasTexture>();
/** Text drawn to a texture, for tile faces and signs. */
export function textTexture(text: string, fg = '#2b2540', bg = 'rgba(0,0,0,0)', size = 128): THREE.CanvasTexture {
  const key = `${text}|${fg}|${bg}|${size}`;
  let t = texCache.get(key);
  if (!t) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d')!;
    g.fillStyle = bg; g.fillRect(0, 0, size, size);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const fs = text.length <= 2 ? 0.58 : text.length === 3 ? 0.44 : 0.34;
    g.font = `700 ${size * fs}px "Fredoka Variable", "Fredoka", system-ui, sans-serif`;
    g.fillText(text, size / 2, size / 2 + size * 0.03);
    t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    t.userData.shared = true;
    texCache.set(key, t);
  }
  return t;
}

const loader = new GLTFLoader();
const modelCache = new Map<string, Promise<THREE.Object3D>>();
/** Loads a Polyfork GLB from public/models. Returns a fresh clone that shares geometry. */
export function loadModel(id: string): Promise<THREE.Object3D> {
  let p = modelCache.get(id);
  if (!p) {
    p = loader.loadAsync(`${import.meta.env.BASE_URL}models/${id}.glb`).then((g) => {
      g.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true; m.receiveShadow = true;
          m.geometry.userData.shared = true;
          for (const mm of Array.isArray(m.material) ? m.material : [m.material]) {
            mm.userData.shared = true;
            const sm = mm as THREE.MeshStandardMaterial;
            if (sm.isMeshStandardMaterial) { sm.flatShading = true; sm.roughness = Math.max(sm.roughness, 0.8); sm.metalness = Math.min(sm.metalness, 0.1); }
          }
        }
      });
      return g.scene;
    });
    modelCache.set(id, p);
  }
  return p.then((s) => s.clone(true));
}
/** Loads several models; a model that fails to load becomes null so a game can fall back to a code-made shape. */
export async function loadModels<T extends string>(ids: readonly T[]): Promise<Record<T, THREE.Object3D | null>> {
  const out = {} as Record<T, THREE.Object3D | null>;
  await Promise.all(ids.map(async (id) => { out[id] = await loadModel(id).then((m) => m, () => null); }));
  return out;
}
/** Scales a model so its longest side is `size`, and wraps it so the wrapper's origin stays on the ground. */
export function fit(model: THREE.Object3D, size: number, axis: 'max' | 'x' | 'y' | 'z' = 'max'): THREE.Group {
  const b = new THREE.Box3().setFromObject(model), s = b.getSize(new THREE.Vector3());
  const k = size / (axis === 'max' ? Math.max(s.x, s.y, s.z) : s[axis]);
  model.scale.multiplyScalar(k);
  const g = new THREE.Group(); g.add(model);
  return g;
}

export interface View { target: [number, number, number]; dir: [number, number, number]; width: number; height: number; fov?: number }

/** One renderer for the whole site; each game gets a fresh scene. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400);
  scene = new THREE.Scene();
  sun!: THREE.DirectionalLight;
  private view: View = { target: [0, 0, 0], dir: [0, 0.6, 1], width: 10, height: 10 };
  private ro: ResizeObserver;
  aspect = 1;
  /** Extra camera offset for shakes, decays on its own. */
  private shakeT = 0; private shakeAmp = 0;
  reducedMotion = false;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: new URLSearchParams(location.search).has('capture') });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas.parentElement!);
    this.reset('day');
    this.resize();
  }

  /** Throws away the old scene and builds the standard lighting. */
  reset(backdrop: Backdrop): THREE.Scene {
    this.disposeScene();
    const scene = (this.scene = new THREE.Scene());
    const [top, bottom] = BACKDROPS[backdrop];
    const c = document.createElement('canvas'); c.width = 4; c.height = 256;
    const g = c.getContext('2d')!; const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, top); gr.addColorStop(1, bottom); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    scene.background = tex;
    const dark = backdrop === 'space' || backdrop === 'dusk';
    scene.add(new THREE.HemisphereLight(dark ? 0xb9b4ff : 0xffffff, dark ? 0x40305a : 0xd9c8a8, dark ? 1.5 : 1.7));
    const sun = (this.sun = new THREE.DirectionalLight(dark ? 0xffd9b0 : 0xfff3dd, 2.1));
    sun.position.set(6, 12, 7); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0015; sun.shadow.normalBias = 0.03;
    scene.add(sun, sun.target);
    this.shadowArea(12);
    return scene;
  }
  /** Half-size of the square the sun shadow covers, centred on the sun target. */
  shadowArea(half: number, cx = 0, cy = 0, cz = 0): void {
    const cam = this.sun.shadow.camera;
    cam.left = -half; cam.right = half; cam.top = half; cam.bottom = -half; cam.near = 0.5; cam.far = half * 6 + 30;
    this.sun.target.position.set(cx, cy, cz);
    this.sun.position.set(cx + half * 0.6, cy + half * 1.6 + 6, cz + half * 0.8);
    cam.updateProjectionMatrix();
  }

  /** Frames a rectangle `width` x `height` that faces the camera at `target`, on any screen shape. */
  setView(v: View): void { this.view = v; this.applyView(); }
  moveTarget(x: number, y: number, z: number): void { this.view.target = [x, y, z]; this.applyView(); }
  private applyView(): void {
    const v = this.view, cam = this.camera;
    cam.fov = v.fov ?? 40; cam.aspect = this.aspect;
    const t = Math.tan((cam.fov * Math.PI) / 360);
    const dist = Math.max(v.height / 2 / t, v.width / 2 / (t * this.aspect)) * 1.06;
    const d = new THREE.Vector3(...v.dir).normalize();
    let sx = 0, sy = 0;
    if (this.shakeT > 0 && !this.reducedMotion) { sx = (Math.random() - 0.5) * this.shakeAmp; sy = (Math.random() - 0.5) * this.shakeAmp; }
    cam.position.set(v.target[0] + d.x * dist + sx, v.target[1] + d.y * dist + sy, v.target[2] + d.z * dist);
    cam.lookAt(v.target[0] + sx, v.target[1] + sy, v.target[2]);
    cam.near = Math.max(0.1, dist / 100); cam.far = dist * 8 + 100;
    cam.updateProjectionMatrix();
  }
  shake(amp = 0.25, time = 0.25): void { this.shakeAmp = amp; this.shakeT = time; }

  resize(): void {
    const el = this.canvas.parentElement!;
    const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight);
    this.aspect = w / h;
    this.renderer.setSize(w, h, false);
    this.applyView();
  }
  render(dt: number): void {
    if (this.shakeT > 0) { this.shakeT -= dt; this.applyView(); }
    this.renderer.render(this.scene, this.camera);
  }
  private disposeScene(): void {
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose();
      if (m.material) for (const mm of Array.isArray(m.material) ? m.material : [m.material]) {
        if (!mm.userData.shared) { const map = (mm as THREE.MeshStandardMaterial).map; if (map && !map.userData.shared) map.dispose(); mm.dispose(); }
      }
    });
    const bg = this.scene.background as THREE.Texture | null;
    if (bg && bg.isTexture) bg.dispose();
    this.sun?.shadow.map?.dispose();
  }
}
export { P };
