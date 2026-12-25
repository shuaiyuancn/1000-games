import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { box, cyl, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp } from '../engine/rng';

// Parking Pro. "tight-spot": drive into the marked bay and stop inside it. Each bump costs points and the clock is short.
interface Rect { x: number; z: number; w: number; d: number }
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx, W = 16, D = 22;
  scene.add(slab(W + 8, D + 8, 0x5d6670, 0));
  let level = 0, x = 0, z = 0, a = 0, v = 0, time = 30, bumps = 0, over = false, hold = 0, cool = 0, steer = 0, gas = 0, stuck = 0, back = 0, lined = false, botLevel = -1, useBot = false;
  let obstacles: Rect[] = [], bay: Rect = { x: 0, z: 0, w: 2.4, d: 4.2 }, group = new THREE.Group(); scene.add(group);
  const car = new THREE.Group(); const b = box(1.5, 0.5, 3, ctx.colors[0], 0.2); b.position.y = 0.5; const cab = box(1.3, 0.45, 1.5, P.cream, 0.18); cab.position.set(0, 0.95, 0.2);
  for (const [wx, wz] of [[-0.75, -1], [0.75, -1], [-0.75, 1], [0.75, 1]]) { const w = cyl(0.3, 0.3, 0.25, P.ink, 8); w.rotation.z = Math.PI / 2; w.position.set(wx, 0.3, wz); car.add(w); }
  car.add(b, cab); scene.add(car);
  const bayMesh = slab(2.4, 4.2, P.mint, 0.02); scene.add(bayMesh);
  const build = () => { scene.remove(group); group = new THREE.Group(); scene.add(group); obstacles = [];
    const cols = [-6, -3, 0, 3, 6], row = level % 2 ? -8 : 8, pick = Math.floor(ctx.rand() * 5); bay = { x: cols[pick], z: row, w: 2.4, d: 4.2 };
    cols.forEach((cx, i) => { for (const rz of [-8, 8]) { const isBay = i === pick && rz === row; const line = slab(0.12, 4.4, P.white, 0.015); line.position.set(cx - 1.5, 0.015, rz); group.add(line);
      if (!isBay && (level > 0 || rz === row) && ctx.rand() < Math.min(0.5 + level * 0.1, 0.95)) { const c = new THREE.Group(), cb = box(1.5, 0.5, 3, ctx.colors[1 + ((i + level) % 4)], 0.2); cb.position.y = 0.5; const cc = box(1.3, 0.45, 1.5, P.cream, 0.18); cc.position.set(0, 0.95, rz > 0 ? -0.2 : 0.2); c.add(cb, cc); c.position.set(cx, 0, rz); group.add(c); obstacles.push({ x: cx, z: rz, w: 1.5, d: 3 }); } } });
    for (let i = 0; i < Math.min(level, 5); i++) { const cx = -5 + ctx.rand() * 10, cz = -2.5 + ctx.rand() * 5; if (Math.hypot(cx - 0, cz - 0) < 2.5 || Math.abs(cx - bay.x) < 1.6) continue; const k = cyl(0.1, 0.3, 0.7, P.coral, 8); k.position.set(cx, 0.35, cz); group.add(k); obstacles.push({ x: cx, z: cz, w: 0.5, d: 0.5 }); }
    for (const [wx, wz, ww, wd] of [[0, -D / 2 - 0.5, W + 2, 0.6], [0, D / 2 + 0.5, W + 2, 0.6], [-W / 2 - 0.8, 0, 0.6, D + 1], [W / 2 + 0.8, 0, 0.6, D + 1]]) { const w = box(ww, 0.6, wd, P.sand, 0.1); w.position.set(wx, 0.3, wz); group.add(w); obstacles.push({ x: wx, z: wz, w: ww, d: wd }); }
    bayMesh.position.set(bay.x, 0.02, bay.z); x = (ctx.rand() - 0.5) * 4; z = 0; a = Math.PI / 2 * (ctx.rand() < 0.5 ? 1 : -1); v = 0; hold = 0; time = Math.max(16, 30 - level * 1.5); };
  build();
  const hits = (px: number, pz: number) => { for (const s of [-1.1, 0, 1.1]) { const cx = px + Math.sin(a) * s, cz = pz + Math.cos(a) * s; for (const o of obstacles) if (Math.abs(cx - o.x) < o.w / 2 + 0.65 && Math.abs(cz - o.z) < o.d / 2 + 0.65) return true; } return false; };
  return {
    update(dt) {
      if (over) return; const inp = ctx.input;
      if (!useBot) { steer = inp.axisX(); gas = inp.axisY(); if (!steer && !gas && inp.down) { gas = inp.y > -0.2 ? 1 : -1; steer = Math.abs(inp.x) > 0.25 ? Math.sign(inp.x) : 0; } }
      v += gas * 9 * dt; v *= Math.exp(-(gas ? 1.2 : 4) * dt); v = clamp(v, -3.5, 6); a -= steer * v * 0.42 * dt;
      const fx = x + Math.sin(a) * -v * dt, fz = z + Math.cos(a) * -v * dt;
      if (hits(fx, fz)) { if (Math.abs(v) > 0.8 && cool <= 0) { bumps++; cool = 0.6; ctx.sfx('hit'); ctx.buzz(40); stage.shake(0.25, 0.2); ctx.toast('Bump: minus 20'); } v = -v * 0.3; } else { x = fx; z = fz; }
      time -= dt; ctx.info(`Bay ${level + 1}  ·  ${Math.max(0, Math.ceil(time))}s`);
      const inside = Math.abs(x - bay.x) < 0.55 && Math.abs(z - bay.z) < 0.75 && Math.abs(Math.sin(a)) < 0.25;
      hold = inside && Math.abs(v) < 0.6 ? hold + dt : 0; (bayMesh.material as THREE.MeshStandardMaterial).color.set(inside ? P.sun : P.mint);
      if (hold > 0.5) { const pts = Math.max(20, 100 + Math.ceil(time) * 5 - bumps * 20); ctx.addScore(pts); ctx.sfx('win'); ctx.toast(`Parked: +${pts}`); level++; bumps = 0; build(); }
      else if (time <= 0) { over = true; ctx.sfx('lose'); ctx.end({ note: `Time ran out on bay ${level + 1}.` }); }
      car.position.set(x, 0, z); car.rotation.y = a;
      stage.setView({ target: [0, 0, 0], dir: [0, 1, 0.45], width: W + 3, height: D + 5 }); stage.shadowArea(16, 0, 0, 0);
    },
    bot(dt) {
      // Drive along the aisle until the bay is one turning circle away, then turn in. Back off after a bump.
      useBot = true; if (cool > 0.3 || stuck > 0.8) { back = 1.4; stuck = 0; }
      stuck = Math.abs(v) < 0.3 ? stuck + dt : 0;
      if (botLevel !== level) { botLevel = level; lined = false; }
      const wx = bay.x, wz = -Math.sign(bay.z) * 1.5; if (!lined && Math.abs(wx - x) < 1.4 && z * Math.sign(bay.z) < 0) lined = true;
      const fwd = { x: -Math.sin(a), z: -Math.cos(a) }, far = !lined;
      const sg = Math.sign(bay.z), tx = bay.x, tz = far ? wz : sg * Math.min(Math.abs(bay.z) + 1.5, z * sg + 2.6), dx = tx - x, dz = tz - z, dist = far ? Math.hypot(dx, dz) : Math.abs(bay.z - z);
      const cross = fwd.x * dz - fwd.z * dx, dot = fwd.x * dx + fwd.z * dz;
      steer = dot < 0 ? (cross >= 0 ? 1 : -1) : clamp((cross / Math.max(Math.hypot(dx, dz), 0.5)) * 3, -1, 1);
      if (back > 0) { back -= dt; gas = -1; steer = -steer; return; }
      const cap = (dist < 3 ? 1.5 : 3.2) * (!ctx.attract && level >= 3 ? 0.45 : 1);
      gas = !far && dist < 0.5 ? 0 : v < cap ? 1 : 0;
    },
  };
}
