import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { box, fit, loadModels, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { damp } from '../engine/rng';

// Traffic Weaver. Version "motorway-weave": go as far as you can while the road gets faster.
const LANES = 4, LW = 2.5, AHEAD = 110, TRAFFIC_V = 9;
const laneX = (l: number) => (l - (LANES - 1) / 2) * LW;
const CARS = ['town-car-56eeb6', 'compact-hatchback-386417', 'yellow-cab-8df4a0', 'police-cruiser-a2d25e', 'kei-van-211ed5', 'boxy-delivery-van-a3ceae', 'ambulance-van-29919a'] as const;
const LEN: Record<string, number> = { 'kei-van-211ed5': 3.4, 'boxy-delivery-van-a3ceae': 5.6, 'ambulance-van-29919a': 5.6 };

export default async function create(ctx: Ctx): Promise<Game> {
  const { scene, stage } = ctx;
  const models = await loadModels([...CARS, 'model-of-a-gt3-32b70d', 'young-pine-0d7695', 'street-lamp-29f365'] as const);
  scene.fog = new THREE.Fog(0xcfeeff, 70, 125);
  scene.add(slab(400, 400, P.leaf, -0.02));
  const road = slab(LANES * LW + 1.2, 400, P.road, 0); road.position.z = -60; scene.add(road);
  for (const s of [-1, 1]) { const k = box(0.5, 0.3, 400, P.cream, 0.05); k.position.set(s * (LANES * LW / 2 + 0.6), 0.1, -60); scene.add(k); }

  // Lane dashes and roadside props slide toward the camera and wrap around.
  const scroll: { o: THREE.Object3D; span: number }[] = [];
  for (let l = 1; l < LANES; l++) for (let i = 0; i < 20; i++) {
    const d = slab(0.18, 2.4, P.cream, 0.01); d.position.x = laneX(l) - LW / 2; d.position.z = 14 - i * 7; scene.add(d); scroll.push({ o: d, span: 140 });
  }
  for (let i = 0; i < 16; i++) for (const s of [-1, 1]) {
    const lamp = i % 4 === 0 && models['street-lamp-29f365'];
    const src = lamp || models['young-pine-0d7695'];
    const o = src ? fit(src.clone(true), lamp ? 5 : 2.6 + ctx.rand() * 2.2, 'y') : new THREE.Group();
    o.position.set(s * (LANES * LW / 2 + (lamp ? 1.6 : 3 + ctx.rand() * 7)), 0, 14 - i * 8.75 - ctx.rand() * 3);
    if (lamp) o.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2;
    scene.add(o); scroll.push({ o, span: 140 });
  }

  const makeCar = (id: string | null, color: number): { o: THREE.Group; len: number } => {
    const src = id ? models[id as keyof typeof models] : null, len = (id && LEN[id]) || 4.4;
    if (src) { const o = fit(src.clone(true), len, 'z'); o.children[0].rotation.y = Math.PI; return { o, len }; }
    const o = new THREE.Group(), body = box(1.8, 0.8, len, color, 0.25), top = box(1.5, 0.6, len * 0.5, P.cream, 0.2);
    body.position.y = 0.6; top.position.set(0, 1.2, 0.2); o.add(body, top); return { o, len };
  };
  const player = makeCar('model-of-a-gt3-32b70d', P.coral); scene.add(player.o);
  let lane = 1, px = laneX(lane);
  player.o.position.set(px, 0, 0);

  interface Car { o: THREE.Group; len: number; lane: number; z: number }
  const cars: Car[] = [];
  let dist = 0, speed = 20, nextRow = 4, over = false, crashT = 0, moveCd = 0, blunder = 0;
  const spawnRow = () => {
    const n = ctx.rand() < Math.min(0.15 + dist / 4000, 0.5) ? 3 : ctx.rand() < 0.55 ? 2 : 1;
    const lanes = [0, 1, 2, 3].sort(() => ctx.rand() - 0.5).slice(0, n);
    for (const l of lanes) {
      const c = makeCar(CARS[Math.floor(ctx.rand() * CARS.length)], ctx.colors[l % ctx.colors.length]);
      const car: Car = { ...c, lane: l, z: -AHEAD - ctx.rand() * 3 };
      car.o.position.set(laneX(l), 0, car.z); scene.add(car.o); cars.push(car);
    }
  };
  const steer = (d: number) => { const n = Math.max(0, Math.min(LANES - 1, lane + d)); if (n !== lane) { lane = n; ctx.sfx('whoosh'); } };

  stage.setView({ target: [0, 0, -9], dir: [0, 0.62, 1], width: 12.5, height: 20 });
  stage.shadowArea(26, 0, 0, -14);
  ctx.info('Stay clear of traffic');

  return {
    update(dt) {
      if (over) { crashT += dt; player.o.rotation.y = Math.min(crashT * 5, 1.1); return; }
      const inp = ctx.input;
      if (inp.swipe === 'left') steer(-1); else if (inp.swipe === 'right') steer(1);
      else if (inp.tap) steer(inp.x < 0 ? -1 : 1);
      speed = Math.min(20 + dist * 0.014, 48);
      const rel = speed - TRAFFIC_V;
      dist += speed * dt; ctx.setScore(dist);
      px = damp(px, laneX(lane), 14, dt);
      player.o.position.x = px; player.o.rotation.y = (laneX(lane) - px) * -0.12;
      for (const s of scroll) { s.o.position.z += speed * dt; if (s.o.position.z > 16) s.o.position.z -= s.span; }
      nextRow -= rel * dt;
      if (nextRow <= 0) { spawnRow(); nextRow = 26 + ctx.rand() * 16 + Math.max(0, 14 - dist / 150); }
      for (let i = cars.length - 1; i >= 0; i--) {
        const c = cars[i]; c.z += rel * dt; c.o.position.z = c.z;
        if (c.z > 18) { scene.remove(c.o); cars.splice(i, 1); continue; }
        if (Math.abs(c.o.position.x - px) < 1.75 && Math.abs(c.z) < (c.len + player.len) / 2 - 0.25) {
          over = true; ctx.sfx('hit'); ctx.buzz(120); stage.shake(0.6, 0.4);
          ctx.end({ note: speed > 40 ? 'Top speed reached. Nice driving.' : 'The road gets faster the further you go.' });
        }
      }
    },
    bot(dt) {
      if (over) return;
      moveCd -= dt; blunder -= dt;
      if (!ctx.attract && blunder < -4 && ctx.rand() < dt * 0.05) blunder = 0.7;
      if (moveCd > 0 || blunder > 0) return;
      const rel = speed - TRAFFIC_V, look = rel * 0.75 + 8;
      const gap = (l: number) => { let g = 999; for (const c of cars) if (c.lane === l && c.z < 3.5) g = Math.min(g, -c.z); return g; };
      const blockedBeside = (l: number) => cars.some((c) => c.lane === l && Math.abs(c.z) < 6.5);
      if (gap(lane) > look) return;
      let best = lane, bg = gap(lane);
      for (const d of [-1, 1]) { const l = lane + d; if (l < 0 || l >= LANES || blockedBeside(l)) continue; const g = gap(l) + (l === 1 || l === 2 ? 2 : 0); if (g > bg) { bg = g; best = l; } }
      if (best !== lane) { steer(best - lane); moveCd = 0.16; }
    },
  };
}
