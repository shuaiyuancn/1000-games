import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { box } from '../engine/stage';
import { P, lerpColor } from '../engine/palette';
import { damp } from '../engine/rng';

// Tower Stacker. Version "skyline-drop": the overhang is sliced off, so the tower gets thinner with every miss.
const H = 0.7, START = 4.2, TRAVEL = 6.2;
const RAMP = [P.coral, P.sun, P.mint, P.sky, P.grape, P.rose];

export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx;
  const tower = new THREE.Group(); scene.add(tower);
  const base = box(START, 6, START, P.night, 0.1); base.position.y = -3; tower.add(base);
  // Soft skyline behind the tower.
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2, r = 16 + ctx.rand() * 10, h = 4 + ctx.rand() * 26;
    const b = box(2.5 + ctx.rand() * 2, h, 2.5 + ctx.rand() * 2, lerpColor(0x4a3f86, 0x8b6fb8, ctx.rand()), 0.05);
    b.position.set(Math.cos(a) * r, h / 2 - 8, Math.sin(a) * r); b.castShadow = false; scene.add(b);
  }
  const colorAt = (n: number) => { const t = (n / 6) % RAMP.length, i = Math.floor(t); return lerpColor(RAMP[i], RAMP[(i + 1) % RAMP.length], t - i); };

  let top = { x: 0, z: 0, w: START, d: START };
  let level = 0, camY = 0, combo = 0;
  let cur: THREE.Mesh, axis: 'x' | 'z' = 'x', t = 0, speed = 1.5, over = false;
  const falling: { m: THREE.Mesh; v: THREE.Vector3; spin: THREE.Vector3 }[] = [];
  let botErr = 0;

  const spawn = () => {
    axis = level % 2 === 0 ? 'x' : 'z';
    cur = box(top.w, H, top.d, colorAt(level + 1), 0.06);
    cur.position.set(top.x, level * H + H / 2, top.z);
    t = -Math.PI / 2; // starts at one end of its swing
    tower.add(cur);
    speed = Math.min(1.5 + level * 0.045, 3.6);
    botErr = (ctx.rand() - 0.5) * (ctx.attract ? 0.5 : 0.75) * (ctx.rand() < 0.25 ? 2.2 : 1);
  };
  const place = () => {
    const pos = cur.position[axis], ref = axis === 'x' ? top.x : top.z, size = axis === 'x' ? top.w : top.d;
    let delta = pos - ref;
    const perfect = Math.abs(delta) < 0.14;
    if (perfect) { delta = 0; combo++; } else combo = 0;
    const overlap = size - Math.abs(delta);
    if (overlap <= 0.02) {
      falling.push({ m: cur, v: new THREE.Vector3(0, 0, 0), spin: new THREE.Vector3(0.5, 0, 0.5) });
      over = true; ctx.sfx('hit'); ctx.buzz(60); stage.shake(0.3, 0.3);
      ctx.end({ note: level >= 10 ? 'A fine tower.' : 'Drop the block when it lines up.' });
      return;
    }
    tower.remove(cur); cur.geometry.dispose();
    const centre = ref + delta / 2;
    const nw = axis === 'x' ? overlap : top.w, nd = axis === 'z' ? overlap : top.d;
    const nx = axis === 'x' ? centre : top.x, nz = axis === 'z' ? centre : top.z;
    const placed = box(nw, H, nd, colorAt(level + 1), 0.06);
    placed.position.set(nx, level * H + H / 2, nz); tower.add(placed);
    if (!perfect) {
      const cut = Math.abs(delta), sign = Math.sign(delta);
      const off = box(axis === 'x' ? cut : top.w, H, axis === 'z' ? cut : top.d, colorAt(level + 1), 0.04);
      off.position.set(axis === 'x' ? centre + sign * (overlap / 2 + cut / 2) : nx, level * H + H / 2, axis === 'z' ? centre + sign * (overlap / 2 + cut / 2) : nz);
      tower.add(off);
      falling.push({ m: off, v: new THREE.Vector3(axis === 'x' ? sign * 1.2 : 0, 0, axis === 'z' ? sign * 1.2 : 0), spin: new THREE.Vector3(axis === 'z' ? sign * 2 : 0, 0, axis === 'x' ? -sign * 2 : 0) });
      ctx.sfx('thud');
    } else {
      ctx.sfx('coin', 1 + Math.min(combo, 8) * 0.08); ctx.buzz(10);
      if (combo >= 2) ctx.toast(`Perfect x${combo}`);
      placed.scale.set(1.08, 1, 1.08);
    }
    top = { x: nx, z: nz, w: nw, d: nd };
    level++; ctx.setScore(level);
    spawn();
  };

  ctx.info('Line it up');
  spawn();
  const view = () => stage.setView({ target: [0, camY + 1.2, 0], dir: [1, 0.85, 1], width: 11, height: 13 });
  view(); stage.shadowArea(9, 0, 0, 0);

  return {
    update(dt) {
      if (!over) {
        t += dt * speed;
        const off = Math.sin(t) * TRAVEL;
        if (axis === 'x') cur.position.x = top.x + off; else cur.position.z = top.z + off;
        if (ctx.input.action) place();
      }
      for (const f of falling) {
        f.v.y -= 22 * dt; f.m.position.addScaledVector(f.v, dt);
        f.m.rotation.x += f.spin.x * dt; f.m.rotation.z += f.spin.z * dt;
      }
      while (falling.length && falling[0].m.position.y < camY - 30) { const f = falling.shift()!; tower.remove(f.m); f.m.geometry.dispose(); }
      for (const c of tower.children) if (c.scale.x > 1) c.scale.x = c.scale.z = Math.max(1, c.scale.x - dt * 0.4);
      const want = level * H;
      if (Math.abs(want - camY) > 0.01) { camY = damp(camY, want, 4, dt); view(); stage.shadowArea(9, 0, camY, 0); }
    },
    bot() {
      if (over) return;
      const ref = axis === 'x' ? top.x : top.z, pos = cur.position[axis];
      const heading = Math.cos(t) > 0 ? 1 : -1;
      // Drop as the block crosses its aim point, which is a little off centre.
      const aim = ref + botErr;
      if ((heading > 0 && pos >= aim && pos - aim < 0.5) || (heading < 0 && pos <= aim && aim - pos < 0.5)) if (Math.sin(t) * heading < 0.9) place();
    },
  };
}
