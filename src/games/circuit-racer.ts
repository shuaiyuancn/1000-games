import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { box, fit, loadModels, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp, damp } from '../engine/rng';

// Circuit Racer. "harbour-circuit": a three-lap race against three computer cars. The car drives itself; you steer.
const PTS: [number, number][] = [[-14, 10], [-16, -6], [-8, -14], [4, -10], [8, -2], [16, -4], [18, 8], [8, 14], [-2, 8]];
const HALF_W = 2.6, LAPS = 3;
export default async function create(ctx: Ctx): Promise<Game> {
  const { scene, stage } = ctx, models = await loadModels(['model-of-a-gt3-32b70d', 'town-car-56eeb6', 'compact-hatchback-386417', 'yellow-cab-8df4a0'] as const);
  scene.add(slab(200, 200, 0x6ec3d6, -0.25)); // the harbour water
  const curve = new THREE.CatmullRomCurve3(PTS.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'catmullrom', 0.5);
  const N = 240, mid = curve.getSpacedPoints(N).slice(0, N), len = curve.getLength();
  { // quay under the track, then the road ribbon
    const pos: number[] = [], pos2: number[] = [];
    for (let i = 0; i <= N; i++) { const a = mid[i % N], b = mid[(i + 1) % N], t = new THREE.Vector3().subVectors(b, a).normalize(), n = new THREE.Vector3(-t.z, 0, t.x);
      for (const [arr, w, y] of [[pos, HALF_W, 0.02], [pos2, HALF_W + 1.6, 0]] as [number[], number, number][]) arr.push(a.x + n.x * w, y, a.z + n.z * w, a.x - n.x * w, y, a.z - n.z * w); }
    for (const [arr, color] of [[pos2, P.sand], [pos, P.road]] as [number[], number][]) { const g = new THREE.BufferGeometry(), idx: number[] = []; for (let i = 0; i < N; i++) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
      g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat(color)); m.receiveShadow = true; scene.add(m); }
    const line = slab(HALF_W * 2, 0.5, P.cream, 0.03); line.position.set(mid[0].x, 0.03, mid[0].z); line.rotation.z = Math.atan2(mid[1].x - mid[0].x, mid[1].z - mid[0].z) + Math.PI / 2; scene.add(line);
    for (let i = 0; i < N; i += 6) { const a = mid[i], b = mid[(i + 1) % N], t = new THREE.Vector3().subVectors(b, a).normalize(); for (const s of [-1, 1]) { const k = box(0.5, 0.35, 0.5, (i / 6) % 2 ? P.coral : P.cream, 0.08); k.position.set(a.x - t.z * s * (HALF_W + 0.3), 0.15, a.z + t.x * s * (HALF_W + 0.3)); scene.add(k); } }
  }
  interface Car { o: THREE.Object3D; x: number; z: number; h: number; v: number; i: number; prog: number; top: number; me: boolean; lane: number }
  const ids = ['model-of-a-gt3-32b70d', 'town-car-56eeb6', 'compact-hatchback-386417', 'yellow-cab-8df4a0'] as const;
  const cars: Car[] = ids.map((id, k) => { const src = models[id]; let o: THREE.Object3D; if (src) o = fit(src, 2.3, 'z'); else { o = new THREE.Group(); const b = box(1.1, 0.6, 2.2, ctx.colors[k], 0.2); b.position.y = 0.4; o.add(b); }
    const i = (N - 4 - k * 7) % N, a = mid[i], lane = (k % 2 ? 1 : -1) * 1.1; scene.add(o);
    return { o, x: a.x, z: a.z, h: 0, v: 0, i, prog: -(4 + k * 7), top: k === 0 ? 15.5 : 12.6 + k * 0.75 + ctx.rand() * 0.6, me: k === 0, lane }; });
  const me = cars[0]; let steer = 0, time = 0, over = false, go = 2.2, lap = 0, botSteer = 0, useBot = false;
  const nearest = (c: Car) => { let best = c.i, bd = 1e9; for (let k = -4; k <= 12; k++) { const j = (c.i + k + N) % N, d = (mid[j].x - c.x) ** 2 + (mid[j].z - c.z) ** 2; if (d < bd) { bd = d; best = j; } }
    let di = best - c.i; if (di > N / 2) di -= N; if (di < -N / 2) di += N; c.prog += di; c.i = best; return Math.sqrt(bd); };
  const aim = (c: Car, look: number, off: number) => { const j = (c.i + look) % N, a = mid[j], b = mid[(j + 1) % N], t = new THREE.Vector3().subVectors(b, a).normalize(); return Math.atan2(a.x - t.z * off - c.x, a.z + t.x * off - c.z); };
  const turn = (from: number, to: number) => { let d = to - from; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
  for (const c of cars) c.h = aim(c, 3, 0);
  const place = () => { const order = [...cars].sort((a, b) => b.prog - a.prog); return order.indexOf(me) + 1; };
  ctx.toast('3 laps');
  return {
    update(dt) {
      const inp = ctx.input; steer = useBot ? botSteer : inp.axisX() || (inp.down ? clamp(inp.x * 2.2, -1, 1) : 0);
      if (go > 0) { go -= dt; if (go <= 0) { ctx.toast('Go!'); ctx.sfx('coin'); } }
      else if (!over) { time += dt;
        for (const c of cars) {
          const off = nearest(c);
          if (c.me) { c.h -= steer * 2.3 * dt * Math.min(1, c.v / 5); c.v = damp(c.v, off > HALF_W ? 5.5 : c.top - Math.abs(steer) * 2.2, off > HALF_W ? 4 : 1.1, dt); if (off > HALF_W + 3.5) { const a = mid[c.i]; c.x = a.x; c.z = a.z; c.h = aim(c, 3, 0); c.v = 3; ctx.sfx('hit'); } }
          else { const d = turn(c.h, aim(c, 7, c.lane)); c.h += clamp(d, -2.6 * dt, 2.6 * dt); c.v = damp(c.v, c.top - Math.abs(d) * 5, 1.2, dt); }
          c.x += Math.sin(c.h) * c.v * dt; c.z += Math.cos(c.h) * c.v * dt;
        }
        for (const a of cars) for (const b of cars) if (a !== b) { const dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz); if (d < 1.5 && d > 0) { a.x += (dx / d) * (1.5 - d) * 0.5; a.z += (dz / d) * (1.5 - d) * 0.5; a.v *= 0.985; } }
        const l = Math.floor(Math.max(0, me.prog) / N); if (l > lap) { lap = l; if (lap < LAPS) { ctx.toast(lap === LAPS - 1 ? 'Final lap' : `Lap ${lap + 1}`); ctx.sfx('coin'); } }
        const pos = place(); ctx.info(`Lap ${Math.min(lap + 1, LAPS)}/${LAPS} · ${['1st', '2nd', '3rd', '4th'][pos - 1]}`); ctx.setScore(Math.max(0, me.prog) * (len / N));
        if (me.prog >= N * LAPS) { over = true; ctx.setScore(Math.max(100, Math.round(3000 - time * 30 + (4 - pos) * 400))); ctx.end({ won: pos === 1, note: `You finished ${['1st', '2nd', '3rd', '4th'][pos - 1]} in ${time.toFixed(1)} seconds.` }); }
      }
      for (const c of cars) { c.o.position.set(c.x, 0, c.z); c.o.rotation.y = c.h + Math.PI; }
      stage.setView({ target: [me.x + Math.sin(me.h) * 3, 0, me.z + Math.cos(me.h) * 3 - 1], dir: [0, 1, 0.6], width: 17, height: 23 }); stage.shadowArea(16, me.x, 0, me.z);
    },
    bot() { useBot = true; const d = turn(me.h, aim(me, 6, 0)); botSteer = clamp(-d * 2.4 + (ctx.attract ? 0 : Math.sin(time * 1.7) * 0.25), -1, 1); },
  };
}
