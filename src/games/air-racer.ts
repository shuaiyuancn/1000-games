import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp, damp } from '../engine/rng';

// Air Racer. "canyon-rings": fly through every ring in order. Three missed rings end the flight, and it keeps getting faster.
const HW = 5, HH = 3.6;
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx;
  scene.fog = new THREE.Fog(0xe8f7ff, 60, 130); scene.add(slab(400, 2000, 0x6ec3d6, -6));
  const plane = new THREE.Group(); const fus = box(0.5, 0.45, 2, P.coral, 0.2); const wing = box(3, 0.1, 0.6, P.cream, 0.04); wing.position.set(0, 0.1, 0.2); const tail = box(1.1, 0.08, 0.4, P.cream, 0.03); tail.position.set(0, 0.15, 0.95); const fin = box(0.08, 0.5, 0.4, P.coral, 0.03); fin.position.set(0, 0.35, 0.95);
  const prop = box(1.1, 0.08, 0.05, P.ink, 0.02); prop.position.z = -1.05; const nose = cone(0.2, 0.3, P.ink, 6); nose.rotation.x = -Math.PI / 2; nose.position.z = -1.1; plane.add(fus, wing, tail, fin, prop, nose); scene.add(plane);
  const ringGeo = new THREE.TorusGeometry(1.5, 0.14, 6, 20); ringGeo.userData.shared = true;
  interface Ring { m: THREE.Mesh; x: number; y: number; z: number; done: boolean }
  const rings: Ring[] = [], walls: THREE.Mesh[] = []; let nz = -30, lx = 0, ly = 0, n = 0;
  const add = () => { lx = clamp(lx + (ctx.rand() - 0.5) * Math.min(4 + n * 0.1, 7), -HW + 1.3, HW - 1.3); ly = clamp(ly + (ctx.rand() - 0.5) * Math.min(3 + n * 0.1, 5), -HH + 1.3, HH - 1.3);
    const m = new THREE.Mesh(ringGeo, mat(P.sun, { emissive: 0xa06a00 })); m.position.set(lx, ly, nz); scene.add(m); rings.push({ m, x: lx, y: ly, z: nz, done: false }); nz -= Math.max(13, 20 - n * 0.12); n++; };
  for (let i = 0; i < 40; i++) for (const s of [-1, 1]) { const h = 10 + ctx.rand() * 16, w = box(5 + ctx.rand() * 4, h, 8, i % 2 ? P.sand : 0xd9b27c, 0.3); w.position.set(s * (HW + 5 + ctx.rand() * 5), h / 2 - 7, -i * 8); scene.add(w); walls.push(w); }
  let x = 0, y = 0, z = 0, speed = 15, misses = 0, passed = 0, over = false, tx = 0, ty = 0, useBot = false, streak = 0;
  const hud = () => ctx.info(`Missed ${misses}/3`); hud();
  const pt = new THREE.Vector3();
  return {
    update(dt) {
      while (nz > z - 110) add(); if (over) return;
      const inp = ctx.input;
      if (!useBot) { const ax = inp.axisX(), ay = inp.axisY(); if (ax || ay) { tx = clamp(tx + ax * 9 * dt, -HW, HW); ty = clamp(ty + ay * 9 * dt, -HH, HH); } else if (inp.down && inp.wall(z, pt)) { tx = clamp(pt.x, -HW, HW); ty = clamp(pt.y, -HH, HH); } }
      const px = x, py = y; x = damp(x, tx, 5, dt); y = damp(y, ty, 5, dt); speed = Math.min(15 + passed * 0.3, 32); z -= speed * dt;
      plane.position.set(x, y, z); plane.rotation.z = clamp((px - x) / dt * 0.06, -0.8, 0.8); plane.rotation.x = clamp((y - py) / dt * 0.04, -0.5, 0.5); prop.rotation.z += dt * 40;
      for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.m.rotation.z += dt;
        if (!r.done && r.z > z) { r.done = true; if (Math.hypot(r.x - x, r.y - y) < 1.5) { passed++; streak++; ctx.addScore(streak >= 5 ? 2 : 1); ctx.sfx('coin', 1 + Math.min(streak, 10) * 0.05); ctx.buzz(8); r.m.material = mat(P.mint, { emissive: P.mint }); if (streak === 5) ctx.toast('Streak: double points'); }
          else { misses++; streak = 0; hud(); ctx.sfx('hit'); stage.shake(0.2, 0.2); if (misses >= 3) { over = true; ctx.end({ note: `You flew through ${passed} rings.` }); return; } } }
        if (r.z > z + 8) { scene.remove(r.m); rings.splice(i, 1); } }
      for (const w of walls) if (w.position.z > z + 12) w.position.z -= 320;
      stage.setView({ target: [x * 0.35, y * 0.35 + 0.6, z - 6], dir: [0, 0.18, 1], width: HW * 2 + 1.5, height: HH * 2 + 4.6, fov: 55 }); stage.shadowArea(14, 0, 0, z - 6);
    },
    bot() { useBot = true; const r = rings.find((q) => !q.done); if (!r) return; const lag = ctx.attract ? 0 : Math.sin(z * 0.11) * 1.25; tx = r.x + lag; ty = r.y + lag * 0.6; void ball; },
  };
}
