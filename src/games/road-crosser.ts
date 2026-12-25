import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, fit, loadModels, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp, damp } from '../engine/rng';

// Road Crosser. "hop-the-highway": hop forward through moving traffic, as far as you can. Dawdle and the screen catches up.
const HALF = 5, CARS = ['town-car-56eeb6', 'compact-hatchback-386417', 'yellow-cab-8df4a0', 'kei-van-211ed5'] as const;
interface Row { z: number; road: boolean; speed: number; cars: { o: THREE.Object3D; x: number; len: number }[]; g: THREE.Group }
export default async function create(ctx: Ctx): Promise<Game> {
  const { scene, stage } = ctx, models = await loadModels([...CARS, 'young-pine-0d7695'] as const);
  scene.add(slab(200, 400, P.leaf, -0.06));
  const hero = new THREE.Group(); const hb = ball(0.4, P.snow, 1); hb.position.y = 0.4; const comb = cone(0.12, 0.25, P.coral, 4); comb.position.y = 0.85; const beak = cone(0.1, 0.22, P.sun, 4); beak.rotation.x = -Math.PI / 2; beak.position.set(0, 0.42, -0.42);
  hero.add(hb, comb, beak); scene.add(hero);
  const rows = new Map<number, Row>(); let made = -3;
  const makeRow = (n: number) => {
    const g = new THREE.Group(), road = n > 2 && ctx.rand() < Math.min(0.5 + n / 200, 0.75), z = -n;
    const row: Row = { z, road, speed: 0, cars: [], g };
    const tile = slab(40, 1, road ? P.road : n % 2 ? 0x86cf7c : 0x7cc672, road ? 0.005 : 0); tile.position.z = z; g.add(tile);
    if (road) {
      row.speed = (ctx.rand() < 0.5 ? -1 : 1) * (1.6 + ctx.rand() * 2 + Math.min(n / 60, 2.5));
      const gap = 4.5 + ctx.rand() * 4; for (let x = -14 + ctx.rand() * gap; x < 14; x += gap + ctx.rand() * 2) {
        const src = models[CARS[Math.floor(ctx.rand() * CARS.length)]], o: THREE.Object3D = src ? fit(src.clone(true), 2, 'z') : box(1.9, 0.7, 0.8, ctx.colors[0], 0.2);
        if (src) o.children[0].rotation.y = row.speed > 0 ? Math.PI / 2 : -Math.PI / 2; else o.position.y = 0.4;
        o.position.z = z; g.add(o); row.cars.push({ o, x, len: 2 });
      }
    } else if (n > 0) for (let x = -HALF - 3; x <= HALF + 3; x++) if ((Math.abs(x) > HALF || ctx.rand() < 0.12) && x !== 0) { const src = models['young-pine-0d7695']; if (!src) continue; const t = fit(src.clone(true), 1.1 + ctx.rand() * 0.5, 'y'); t.position.set(x, 0, z); t.userData.block = Math.abs(x) <= HALF; g.add(t); }
    scene.add(g); rows.set(n, row);
  };
  let hx = 0, hn = 0, best = 0, over = false, camZ = 0, hop = 0, face = 0, idle = 0, botT = 0.4;
  const blocked = (n: number, x: number) => { const r = rows.get(n); return !r || r.g.children.some((c) => c.userData.block && Math.abs(c.position.x - x) < 0.5); };
  const move = (dx: number, dn: number) => {
    if (over || hop > 0) return; const nx = clamp(hx + dx, -HALF, HALF), nn = Math.max(hn + dn, best - 3);
    face = dx > 0 ? -Math.PI / 2 : dx < 0 ? Math.PI / 2 : dn < 0 ? Math.PI : 0;
    if (blocked(nn, nx)) return; hx = nx; hn = nn; hop = 0.13; idle = 0; ctx.sfx('blip', 1.2);
    if (hn > best) { best = hn; ctx.setScore(best); }
  };
  const view = () => stage.setView({ target: [0, 0, camZ - 3.2], dir: [0.25, 1, 0.62], width: 9.5, height: 14 });
  const die = (why: string) => { over = true; hero.scale.y = 0.2; ctx.sfx('hit'); ctx.buzz(100); stage.shake(0.4, 0.3); ctx.end({ note: why }); };
  ctx.info('Hop forward');
  return {
    update(dt) {
      while (made < hn + 22) makeRow(++made);
      for (const [n, r] of rows) { if (n < hn - 9) { scene.remove(r.g); rows.delete(n); continue; }
        for (const c of r.cars) { c.x += r.speed * dt; if (c.x > 15) c.x -= 30; else if (c.x < -15) c.x += 30; c.o.position.x = c.x;
          if (!over && n === hn && Math.abs(c.x - hx) < c.len / 2 + 0.28) die('Wait for a gap in the traffic.'); } }
      if (over) return;
      const s = ctx.input.swipe; if (s === 'left') move(-1, 0); else if (s === 'right') move(1, 0); else if (s === 'down') move(0, -1); else if (s === 'up' || ctx.input.tap || ctx.input.hit('Space')) move(0, 1);
      hop = Math.max(0, hop - dt); idle += dt;
      hero.position.set(damp(hero.position.x, hx, 22, dt), Math.sin((hop / 0.13) * Math.PI) * 0.5, damp(hero.position.z, -hn, 22, dt)); hero.rotation.y = damp(hero.rotation.y, face, 18, dt);
      // The camera never goes back, and it creeps forward so you cannot wait forever.
      camZ = Math.min(camZ - dt * (0.25 + Math.min(best / 150, 0.9)), damp(camZ, -hn, 4, dt)); view(); stage.shadowArea(12, 0, 0, camZ - 3);
      if (-hn > camZ + 4.6) die('The screen caught up with you. Keep moving.');
    },
    bot(dt) {
      if (over || hop > 0 || (botT -= dt) > 0) return;
      const safe = (n: number, x: number, t: number) => { const r = rows.get(n); if (!r) return false; if (blocked(n, x)) return false; return !r.cars.some((c) => { for (const k of [0, t]) { let cx = c.x + r.speed * k; if (Math.abs(cx - x) < c.len / 2 + (ctx.attract ? 0.75 : 0.55)) return true; } return false; }); };
      if (safe(hn + 1, hx, 0.3)) { move(0, 1); botT = 0.16; return; }
      if (blocked(hn + 1, hx)) { const d = safe(hn, hx + 1, 0.3) && !blocked(hn, hx + 1) ? 1 : -1; move(d, 0); botT = 0.16; return; }
      if (!safe(hn, hx, 0.4)) { for (const d of [1, -1]) if (safe(hn, hx + d, 0.3)) { move(d, 0); break; } botT = 0.12; }
    },
  };
}
