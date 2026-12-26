import * as THREE from 'three';

export type Swipe = 'left' | 'right' | 'up' | 'down';
const KEY_DIR: Record<string, Swipe> = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
};

/** Touch, mouse and keyboard folded into one small state object that games read each frame. */
export class Input {
  /** Pointer position in normalised device coordinates (-1..1, y up). */
  x = 0; y = 0;
  /** Where the current press started. */
  startX = 0; startY = 0;
  down = false; justDown = false; justUp = false;
  /** True for one frame when a press ended without much movement. */
  tap = false;
  /** One swipe or arrow-key press, for one frame. */
  swipe: Swipe | null = null;
  /** True for one frame on Space, Enter, or a tap: the "main action". */
  action = false;
  keys = new Set<string>();
  enabled = true;
  private pressed = new Set<string>();
  private swiped = false; private moved = 0;
  private px = 0; private py = 0;
  private ray = new THREE.Raycaster();
  private off: (() => void)[] = [];

  constructor(el: HTMLElement, private camera: THREE.Camera) {
    const on = <K extends keyof HTMLElementEventMap>(t: EventTarget, k: K | string, f: (e: any) => void, o?: AddEventListenerOptions) => {
      t.addEventListener(k, f, o); this.off.push(() => t.removeEventListener(k, f, o));
    };
    const pos = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      this.x = ((e.clientX - r.left) / r.width) * 2 - 1; this.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
    };
    on(el, 'pointerdown', (e: PointerEvent) => {
      if (!this.enabled || (e.target as HTMLElement).closest('button')) return;
      pos(e); this.down = this.justDown = true; this.startX = this.x; this.startY = this.y;
      this.px = e.clientX; this.py = e.clientY; this.swiped = false; this.moved = 0;
      try { el.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    });
    on(el, 'pointermove', (e: PointerEvent) => {
      if (!this.enabled) return;
      pos(e);
      if (!this.down) return;
      const dx = e.clientX - this.px, dy = e.clientY - this.py;
      this.moved = Math.max(this.moved, Math.hypot(dx, dy));
      if (!this.swiped && this.moved > 28) {
        this.swiped = true;
        this.swipe = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
      }
    });
    const up = (e: PointerEvent) => {
      if (!this.down) return;
      pos(e); this.down = false; this.justUp = true;
      if (this.moved < 12) { this.tap = true; this.action = true; }
    };
    on(el, 'pointerup', up); on(el, 'pointercancel', up);
    on(window, 'keydown', (e: KeyboardEvent) => {
      if (!this.enabled || e.metaKey || e.ctrlKey || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (KEY_DIR[e.code] || e.code === 'Space') e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code); this.pressed.add(e.code);
      if (KEY_DIR[e.code]) this.swipe = KEY_DIR[e.code];
      if (e.code === 'Space' || e.code === 'Enter') this.action = true;
    });
    on(window, 'keyup', (e: KeyboardEvent) => this.keys.delete(e.code));
    on(window, 'blur', () => { this.keys.clear(); this.down = false; });
  }
  /** -1, 0 or 1 from the arrow keys or A/D. */
  axisX(): number { return (this.keys.has('ArrowRight') || this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('ArrowLeft') || this.keys.has('KeyA') ? 1 : 0); }
  axisY(): number { return (this.keys.has('ArrowUp') || this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('ArrowDown') || this.keys.has('KeyS') ? 1 : 0); }
  hit(code: string): boolean { return this.pressed.has(code); }
  /** Where the pointer meets the horizontal plane at height y. */
  ground(y = 0, out = new THREE.Vector3()): THREE.Vector3 | null {
    this.ray.setFromCamera(new THREE.Vector2(this.x, this.y), this.camera);
    const o = this.ray.ray.origin, d = this.ray.ray.direction;
    if (Math.abs(d.y) < 1e-5) return null;
    const t = (y - o.y) / d.y;
    return t > 0 ? out.copy(o).addScaledVector(d, t) : null;
  }
  /** Where the pointer meets the vertical plane at depth z. */
  wall(z = 0, out = new THREE.Vector3()): THREE.Vector3 | null {
    this.ray.setFromCamera(new THREE.Vector2(this.x, this.y), this.camera);
    const o = this.ray.ray.origin, d = this.ray.ray.direction;
    if (Math.abs(d.z) < 1e-5) return null;
    const t = (z - o.z) / d.z;
    return t > 0 ? out.copy(o).addScaledVector(d, t) : null;
  }
  /** Called by the host after each game update. */
  endFrame(): void { this.justDown = this.justUp = this.tap = this.action = false; this.swipe = null; this.pressed.clear(); }
  dispose(): void { for (const f of this.off) f(); this.off = []; }
}
