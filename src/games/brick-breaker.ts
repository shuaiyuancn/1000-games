import type { Ctx, Game } from '../engine/game';
import { ball, box, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx } from '../engine/kit';
import { clamp, damp } from '../engine/rng';
import * as THREE from 'three';

// Brick Breaker. "quarry-break": clear every block. Three lives; each cleared wall brings a taller, faster one.
const HW = 4.5, TOP = -7, BOT = 6.5, PW = 2.1;
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx, fx = new Fx(scene);
  scene.add(slab(60, 60, 0x3a3560, -0.3)); const floor = slab(HW * 2, BOT - TOP + 1, 0x2b2748, 0); floor.position.z = (TOP + BOT) / 2; scene.add(floor);
  for (const [x, z, w, d] of [[-HW - 0.2, -0.25, 0.4, 14.5], [HW + 0.2, -0.25, 0.4, 14.5], [0, TOP - 0.2, HW * 2 + 0.8, 0.4]]) { const m = box(w, 0.7, d, P.slate, 0.1); m.position.set(x, 0.35, z); scene.add(m); }
  const paddle = box(PW, 0.4, 0.5, P.cream, 0.18); paddle.position.set(0, 0.2, 5.6); scene.add(paddle);
  const b = ball(0.22, P.white, 2); scene.add(b);
  let bricks: { m: THREE.Mesh; x: number; z: number; hp: number }[] = [];
  let px = 0, bx = 0, bz = 4.9, vx = 0, vz = 0, stuck = true, lives = 3, level = 0, over = false, botX = 0, useBot = false, wait = 0.7, jit = 0;
  const hud = () => ctx.info(`Wall ${level} · ${'♥'.repeat(lives)}`);
  const build = () => {
    level++; const rows = Math.min(3 + level, 8);
    for (let r = 0; r < rows; r++) for (let c = 0; c < 7; c++) {
      const hp = r < Math.floor(level / 2) ? 2 : 1, m = box(1.14, 0.45, 0.56, hp > 1 ? P.stone : ctx.colors[r % ctx.colors.length], 0.1);
      const x = (c - 3) * 1.25, z = TOP + 1.2 + r * 0.68; m.position.set(x, 0.25, z); scene.add(m); bricks.push({ m, x, z, hp });
    }
    stuck = true; wait = 0.7; hud();
  };
  const launch = () => { if (!stuck) return; stuck = false; const s = 7.5 + level * 0.7, a = (ctx.rand() - 0.5) * 0.9; vx = Math.sin(a) * s; vz = -Math.cos(a) * s; ctx.sfx('tap'); };
  build();
  stage.setView({ target: [0, 0, -0.4], dir: [0, 1, 0.42], width: HW * 2 + 1.4, height: 16.5 }); stage.shadowArea(10);
  const pt = new THREE.Vector3();
  return {
    update(dt) {
      fx.update(dt); if (over) return;
      const inp = ctx.input, ax = inp.axisX();
      if (useBot) px = damp(px, botX, 14, dt); else if (ax) px += ax * 12 * dt; else if (inp.down && inp.ground(0, pt)) px = damp(px, pt.x, 25, dt);
      px = clamp(px, -HW + PW / 2, HW - PW / 2); paddle.position.x = px;
      if (stuck) { bx = px; bz = 5.1; if (inp.action || inp.justUp || (useBot && (wait -= dt) <= 0)) launch(); }
      else for (let i = 0; i < 3; i++) {
        const h = dt / 3; bx += vx * h; bz += vz * h;
        if (Math.abs(bx) > HW - 0.22) { bx = Math.sign(bx) * (HW - 0.22); vx *= -1; ctx.sfx('blip', 0.7); }
        if (bz < TOP + 0.22) { bz = TOP + 0.22; vz = Math.abs(vz); ctx.sfx('blip', 0.7); }
        if (vz > 0 && bz > 5.25 && bz < 5.9 && Math.abs(bx - px) < PW / 2 + 0.2) { const s = Math.hypot(vx, vz) * 1.012, a = ((bx - px) / (PW / 2)) * 1.05; vx = Math.sin(a) * s; vz = -Math.cos(a) * s; bz = 5.25; ctx.sfx('tap'); jit = (ctx.rand() - 0.5) * (ctx.attract ? 1 : 1.9) * (!ctx.attract && ctx.rand() < 0.07 ? 5 : 1); }
        for (let k = bricks.length - 1; k >= 0; k--) { const br = bricks[k], dx = bx - br.x, dz = bz - br.z;
          if (Math.abs(dx) < 0.57 + 0.22 && Math.abs(dz) < 0.28 + 0.22) {
            if (Math.abs(dx) / 0.79 > Math.abs(dz) / 0.5) vx = Math.sign(dx) * Math.abs(vx); else vz = Math.sign(dz) * Math.abs(vz);
            if (--br.hp <= 0) { scene.remove(br.m); bricks.splice(k, 1); ctx.addScore(10 * level); fx.burst(br.x, 0.3, br.z, P.sun, 5); ctx.sfx('pop', 0.9 + ctx.rand() * 0.3); } else { br.m.scale.setScalar(0.9); ctx.sfx('blip'); }
            break; } }
        if (bz > BOT + 0.6) { lives--; hud(); ctx.sfx('hit'); ctx.buzz(60); stuck = true; wait = 0.7; if (lives <= 0) { over = true; ctx.end({ note: `You reached wall ${level}.` }); } break; }
      }
      b.position.set(bx, 0.22, bz);
      if (!bricks.length && !over) { ctx.addScore(100); ctx.toast('Wall cleared'); ctx.sfx('win'); build(); }
    },
    bot() { useBot = true; botX = stuck ? 0 : bx + jit * (PW / 2) * 0.55; },
  };
}
