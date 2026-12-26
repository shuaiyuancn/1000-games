import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, cyl, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp, damp } from '../engine/rng';

// Boat Racer. "lagoon-sprint": race from buoy gate to buoy gate. Each gate adds time; the boat slides, so turn early.
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx;
  scene.add(slab(600, 600, 0x4fb8d8, 0));
  const boat = new THREE.Group(); const hull = box(1, 0.5, 2.4, P.cream, 0.22); hull.position.y = 0.25; const bow = cone(0.52, 1, P.cream, 4); bow.rotation.x = Math.PI / 2; bow.rotation.z = Math.PI / 4; bow.position.set(0, 0.25, 1.6); const cab = box(0.7, 0.45, 0.9, P.coral, 0.14); cab.position.set(0, 0.7, -0.2);
  boat.add(hull, bow, cab); scene.add(boat);
  const wake: THREE.Mesh[] = []; for (let i = 0; i < 14; i++) { const w = ball(0.25, P.white, 0); w.castShadow = false; w.scale.y = 0.15; scene.add(w); wake.push(w); }
  interface Gate { x: number; z: number; a: number; g: THREE.Group }
  const gates: Gate[] = [], rocks: { x: number; z: number; r: number }[] = [];
  let gx = 0, gz = 0, ga = 0, count = 0;
  const addGate = () => {
    ga += (ctx.rand() - 0.5) * 1.5; ga = clamp(ga, -1.1, 1.1); const d = 16 + ctx.rand() * 8; gx += Math.sin(ga) * d; gz -= Math.cos(ga) * d;
    const g = new THREE.Group(), w = Math.max(3.4, 5.5 - count * 0.06);
    for (const s of [-1, 1]) { const b = cyl(0.4, 0.5, 0.9, s < 0 ? P.coral : P.mint, 8); b.position.set(s * w / 2, 0.4, 0); const top = ball(0.22, P.cream, 0); top.position.set(s * w / 2, 1, 0); g.add(b, top); }
    g.position.set(gx, 0, gz); g.rotation.y = -ga; scene.add(g); gates.push({ x: gx, z: gz, a: ga, g }); count++;
    for (let i = 0; i < 2; i++) { const r = 0.8 + ctx.rand() * 1.2, x = gx + (ctx.rand() < 0.5 ? -1 : 1) * (5 + ctx.rand() * 9), z = gz + (ctx.rand() - 0.5) * 12; const m = ball(r, P.stone, 0); m.scale.y = 0.6; m.position.set(x, 0, z); scene.add(m); rocks.push({ x, z, r }); }
  };
  for (let i = 0; i < 6; i++) addGate();
  let x = 0, z = 0, h = Math.PI, vx = 0, vz = 0, time = 14, passed = 0, over = false, steer = 0, botSteer = 0, useBot = false, wi = 0, wt = 0;
  ctx.info('Steer through the gates');
  return {
    update(dt) {
      if (over) return;
      const inp = ctx.input; steer = damp(steer, useBot ? botSteer : inp.axisX() || (inp.down ? clamp(inp.x * 2.2, -1, 1) : 0), 8, dt);
      h -= steer * 1.9 * dt;
      // Thrust along the heading; the water only slowly kills sideways speed, so the boat drifts.
      vx += Math.sin(h) * 16 * dt; vz += Math.cos(h) * 16 * dt;
      const fwd = vx * Math.sin(h) + vz * Math.cos(h), side = vx * Math.cos(h) - vz * Math.sin(h), f2 = fwd * Math.exp(-1.1 * dt), s2 = side * Math.exp(-2.4 * dt);
      vx = Math.sin(h) * f2 + Math.cos(h) * s2; vz = Math.cos(h) * f2 - Math.sin(h) * s2;
      x += vx * dt; z += vz * dt; time -= dt;
      for (const r of rocks) { const d = Math.hypot(x - r.x, z - r.z); if (d < r.r + 0.7) { const nx = (x - r.x) / d, nz = (z - r.z) / d; x = r.x + nx * (r.r + 0.7); z = r.z + nz * (r.r + 0.7); vx *= 0.4; vz *= 0.4; ctx.sfx('thud'); ctx.buzz(30); stage.shake(0.2, 0.15); } }
      const g = gates[0];
      if (g) { const lx = (x - g.x) * Math.cos(g.a) + (z - g.z) * Math.sin(g.a), lz = -(x - g.x) * Math.sin(g.a) + (z - g.z) * Math.cos(g.a);
        if (lz < 0) { if (Math.abs(lx) < 3) { passed++; ctx.setScore(passed); time = Math.min(time + Math.max(2.2, 4.2 - passed * 0.05), 20); ctx.sfx('coin', 1 + (passed % 5) * 0.06); ctx.buzz(10); } else { ctx.toast('Missed the gate'); ctx.sfx('hit'); time -= 2; }
          scene.remove(g.g); gates.shift(); addGate(); } }
      ctx.info(`${Math.max(0, time).toFixed(1)} s`);
      if (time <= 0) { over = true; ctx.sfx('lose'); ctx.end({ note: `You cleared ${passed} gates.` }); }
      boat.position.set(x, Math.sin(performance.now() / 300) * 0.05, z); boat.rotation.y = h; boat.rotation.z = steer * 0.25;
      if ((wt -= dt) <= 0) { wt = 0.06; const w = wake[wi++ % wake.length]; w.position.set(x - Math.sin(h) * 1.3, 0.03, z - Math.cos(h) * 1.3); w.scale.set(1, 0.15, 1); }
      for (const w of wake) { w.scale.x += dt * 1.6; w.scale.z += dt * 1.6; w.scale.y = Math.max(0.001, w.scale.y - dt * 0.2); }
      stage.setView({ target: [x, 0, z - 5], dir: [0, 1, 0.62], width: 16, height: 24 }); stage.shadowArea(16, x, 0, z - 4);
    },
    bot() {
      useBot = true; const g = gates[0]; if (!g) return;
      // Aim a little before the gate and correct for the sideways slide.
      const tx = g.x - vx * 0.35, tz = g.z + 1 - vz * 0.1; let d = Math.atan2(tx - x, tz - z) - h; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      botSteer = clamp(-d * 2.5 + (ctx.attract ? 0 : Math.sin(time * 3.1) * 0.35), -1, 1);
    },
  };
}
