import type * as THREE from 'three';

// A tiny side-on physics world of upright boxes: gravity, stacking, knocks and breakage.
// Boxes do not rotate; a small lean is added for looks by the games that use it.
export interface Body { x: number; y: number; w: number; h: number; vx: number; vy: number; m: number; hp: number; kind: string; o?: THREE.Object3D; fixed?: boolean; dead?: boolean; bounce?: number; ground?: boolean; on?: Body | null; data?: number; slide?: number; sMin?: number; sMax?: number }
export class Boxes {
  bodies: Body[] = []; g = 18; floor = 0; onHit: (a: Body, b: Body | null, speed: number) => void = () => {};
  add(b: Partial<Body> & { x: number; y: number; w: number; h: number; kind: string }): Body { const q: Body = { vx: 0, vy: 0, m: b.w * b.h, hp: 1, ...b }; this.bodies.push(q); return q; }
  step(dt: number): void {
    const n = 3, h = dt / n, bs = this.bodies;
    for (let k = 0; k < n; k++) {
      for (const b of bs) { if (b.fixed || b.dead) continue; b.vy -= this.g * h; b.x += b.vx * h; b.y += b.vy * h; b.ground = false; b.on = null; b.sMin = 1e9; b.sMax = -1e9;
        if (b.y - b.h / 2 < this.floor) { const sp = -b.vy; b.y = this.floor + b.h / 2; if (sp > 2) this.onHit(b, null, sp); b.vy = sp > 2 && b.bounce ? sp * b.bounce : 0; b.vx *= Math.max(0, 1 - (b.slide ?? (b.bounce ? 1.5 : 7)) * h); b.sMin = -1e9; b.sMax = 1e9; b.ground = true; } }
      for (let i = 0; i < bs.length; i++) { const a = bs[i]; if (a.dead) continue; for (let j = i + 1; j < bs.length; j++) { const b = bs[j]; if (b.dead || (a.fixed && b.fixed)) continue;
          const dx = b.x - a.x, dy = b.y - a.y, ox = (a.w + b.w) / 2 - Math.abs(dx), oy = (a.h + b.h) / 2 - Math.abs(dy); if (ox <= 0 || oy <= 0) continue;
          const ia = a.fixed ? 0 : 1 / a.m, ib = b.fixed ? 0 : 1 / b.m, it = ia + ib, e = Math.max(a.bounce ?? 0, b.bounce ?? 0);
          if (ox < oy) { const s = dx > 0 ? 1 : -1, rv = (b.vx - a.vx) * s; if (rv < 0) { const jn = -(1 + e) * rv / it; a.vx -= jn * ia * s; b.vx += jn * ib * s; if (-rv > 1.5) this.onHit(a, b, -rv); } a.x -= s * ox * ia / it; b.x += s * ox * ib / it; }
          else { const s = dy > 0 ? 1 : -1, rv = (b.vy - a.vy) * s; if (rv < 0) { const jn = -(1 + (-rv > 2 ? e : 0)) * rv / it; a.vy -= jn * ia * s; b.vy += jn * ib * s; if (-rv > 2) this.onHit(a, b, -rv); } a.y -= s * oy * ia / it; b.y += s * oy * ib / it;
            const top = s > 0 ? b : a, bot = s > 0 ? a : b; if (!top.fixed) { top.ground = true; top.on = bot; const f = Math.min(1, 9 * h); top.vx += (bot.vx - top.vx) * f; top.sMin = Math.min(top.sMin!, bot.x - bot.w / 2); top.sMax = Math.max(top.sMax!, bot.x + bot.w / 2); } } } }
      for (const b of bs) if (!b.fixed && !b.dead && b.on && !b.bounce && (b.x < b.sMin! || b.x > b.sMax!)) b.vx += (b.x < b.sMin! ? -1 : 1) * 3 * h;
    }
    for (const b of bs) if (!b.fixed && b.ground && Math.abs(b.vx) < 0.03) b.vx = 0;
  }
  remove(b: Body): void { b.dead = true; const i = this.bodies.indexOf(b); if (i >= 0) this.bodies.splice(i, 1); }
}
