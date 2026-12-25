import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cyl, mat } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp, damp } from '../engine/rng';

// Hill Climber. "hill-hopper": go as far as you can on one tank. Hold the right side for gas, the left for brake. Do not flip.
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx;
  const seed = ctx.rand() * 100;
  const ground = (x: number) => { const k = Math.min(1, Math.max(0, x) / 260); return Math.sin(x * 0.21 + seed) * (0.6 + 1.5 * k) + Math.sin(x * 0.083 + seed * 2) * (1 + 2.2 * k) + Math.sin(x * 0.47) * 0.25 * k; };
  const slope = (x: number) => Math.atan2(ground(x + 0.3) - ground(x - 0.3), 0.6);
  // Terrain is built in chunks ahead of the car.
  const chunks = new Map<number, THREE.Mesh>(), CH = 20;
  const cans: { x: number; m: THREE.Object3D }[] = [];
  const makeChunk = (n: number) => { const pos: number[] = [], idx: number[] = [], S = 40;
    for (let i = 0; i <= S; i++) { const x = n * CH + (i / S) * CH; pos.push(x, ground(x), 2.5, x, ground(x), -2.5, x, -14, 2.5); }
    for (let i = 0; i < S; i++) { const a = i * 3, b = a + 3; idx.push(a, b, a + 1, a + 1, b, b + 1, a + 2, b + 2, a, a, b + 2, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat(n % 2 ? 0x7cc672 : 0x86cf7c)); m.receiveShadow = true; scene.add(m); chunks.set(n, m);
    if (n > 0 && n % 3 === 0) { const x = n * CH + 6 + ctx.rand() * 8, c = new THREE.Group(), b = box(0.5, 0.7, 0.3, P.coral, 0.08), cap = cyl(0.08, 0.08, 0.15, P.ink, 6); cap.position.set(0.12, 0.42, 0); c.add(b, cap); c.position.set(x, ground(x) + 0.8, 0); scene.add(c); cans.push({ x, m: c }); } };
  const car = new THREE.Group(); const body = box(2.2, 0.55, 1.3, P.coral, 0.2); body.position.y = 0.55; const cab = box(1, 0.5, 1.1, P.cream, 0.18); cab.position.set(-0.15, 1.05, 0);
  const wheels = [-0.8, 0.8].map((wx) => { const w = cyl(0.42, 0.42, 1.5, P.ink, 10); w.rotation.x = Math.PI / 2; w.position.set(wx, 0.3, 0); car.add(w); return w; });
  const head = ball(0.2, P.sun, 1); head.position.set(-0.15, 1.5, 0); car.add(body, cab, head); scene.add(car);
  let x = 2, y = ground(2), vx = 0, vy = 0, ang = 0, av = 0, air = false, fuel = 100, over = false, best = 0, gas = 0, stall = 0, useBot = false;
  const end = (note: string) => { over = true; ctx.sfx('hit'); ctx.buzz(100); stage.shake(0.4, 0.3); ctx.end({ note }); };
  return {
    update(dt) {
      for (let n = Math.floor(x / CH) - 1; n <= Math.floor(x / CH) + 2; n++) if (!chunks.has(n)) makeChunk(n);
      for (const [n, m] of chunks) if (n < Math.floor(x / CH) - 2) { scene.remove(m); m.geometry.dispose(); chunks.delete(n); }
      if (over) return;
      const inp = ctx.input; if (!useBot) gas = inp.axisX() || (inp.down ? (inp.x >= 0 ? 1 : -1) : 0);
      if (fuel <= 0) gas = 0;
      const sl = slope(x);
      if (!air) {
        // On the ground: speed runs along the slope, and the car leaves the ground over a crest.
        let v = vx / Math.cos(sl); v += (gas * 11 - Math.sin(sl) * 13) * dt; v *= Math.exp(-0.5 * dt); v = clamp(v, -6, 17);
        vx = v * Math.cos(sl); vy = v * Math.sin(sl); x += vx * dt; y = ground(x); ang = damp(ang, slope(x), 14, dt); av = 0;
        if (slope(x) < sl - 0.14 && v > 7) { air = true; }
      } else {
        vy -= 16 * dt; x += vx * dt; y += vy * dt; av += -gas * 3.2 * dt; av *= Math.exp(-0.6 * dt); ang += av * dt;
        if (y <= ground(x)) { y = ground(x); air = false; const d = Math.abs(ang - slope(x)); if (d > 1.35) return end('You flipped over. Ease off the gas in the air.'); if (vy < -5) { ctx.sfx('thud'); ctx.buzz(20); } }
      }
      if (gas) fuel -= dt * 3.1 * (1 + best / 350); fuel -= dt * 0.5;
      for (let i = cans.length - 1; i >= 0; i--) { const c = cans[i]; c.m.rotation.y += dt * 2; if (Math.abs(c.x - x) < 1.3 && Math.abs(c.m.position.y - y) < 2.2) { fuel = Math.min(100, fuel + 40); ctx.sfx('coin'); ctx.toast('Fuel +40'); scene.remove(c.m); cans.splice(i, 1); } }
      if (x > best) { best = x; ctx.setScore(best); }
      stall = Math.abs(vx) < 0.4 && fuel <= 0 ? stall + dt : 0;
      ctx.info(`Fuel ${Math.max(0, Math.ceil(fuel))}%`);
      if (stall > 1.2) return end(`Out of fuel after ${Math.round(best)} metres.`);
      if (x < best - 30) return end('You rolled back too far.');
      car.position.set(x, y, 0); car.rotation.z = ang; for (const w of wheels) w.rotation.y -= (vx / 0.42) * dt;
      stage.setView({ target: [x + 3.5, y + 1.5, 0], dir: [0, 0.22, 1], width: 15, height: 12 }); stage.shadowArea(12, x, y, 0);
    },
    bot() {
      // Gas on the ground; in the air, lean to match the ground ahead.
      useBot = true; if (air) { const d = ang - slope(x + vx * 0.4); gas = d > 0.12 ? 1 : d < -0.12 ? -1 : 0; }
      else gas = vx > (ctx.attract ? 11 : 13.5) && slope(x + 3) < -0.1 ? 0 : 1;
    },
  };
}
