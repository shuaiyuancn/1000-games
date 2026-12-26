import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, cyl, fit, loadModels, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp, damp } from '../engine/rng';

// Downhill Rider. "pine-slalom": pass each flag on its own side: left of red, right of blue. Three misses or one tree ends the run.
const HW = 6;
export default async function create(ctx: Ctx): Promise<Game> {
  const { scene, stage } = ctx, models = await loadModels(['young-pine-0d7695'] as const);
  scene.add(slab(400, 800, P.snow, 0)); scene.fog = new THREE.Fog(0xe8f7ff, 50, 95);
  const rider = new THREE.Group(); const sk = [-0.22, 0.22].map((sx) => { const s = box(0.14, 0.06, 1.7, P.coral, 0.03); s.position.set(sx, 0.03, 0); rider.add(s); return s; });
  const bodyM = box(0.5, 0.75, 0.4, ctx.colors[1], 0.15); bodyM.position.y = 0.6; const hd = ball(0.24, P.sand, 1); hd.position.y = 1.2; const hat = cone(0.2, 0.3, P.coral, 6); hat.position.y = 1.48; rider.add(bodyM, hd, hat); scene.add(rider); void sk;
  interface Thing { o: THREE.Object3D; x: number; z: number; kind: 'tree' | 'red' | 'blue'; done?: boolean }
  const things: Thing[] = []; let nextGate = -18, nextTree = -10, gateN = 0, lastGX = 0;
  const flag = (red: boolean) => { const g = new THREE.Group(), pole = cyl(0.06, 0.06, 1.8, P.ink, 5); pole.position.y = 0.9; const f = box(0.7, 0.45, 0.05, red ? P.coral : P.sky, 0.02); f.position.set(red ? 0.38 : -0.38, 1.5, 0); g.add(pole, f); if (ctx.colorBlind) { const mark = red ? box(0.25, 0.25, 0.08, P.white, 0.02) : ball(0.15, P.white, 0); mark.position.copy(f.position); mark.position.z = 0.05; g.add(mark); } return g; };
  let x = 0, z = 0, vx = 0, speed = 11, misses = 0, passed = 0, over = false, botX = 0, useBot = false;
  const spawn = () => {
    while (nextGate > z - 90) { const red = gateN++ % 2 === 0; lastGX = clamp(lastGX + (ctx.rand() - 0.5) * 7, -HW + 1.5, HW - 1.5); const o = flag(red); o.position.set(lastGX, 0, nextGate); scene.add(o); things.push({ o, x: lastGX, z: nextGate, kind: red ? 'red' : 'blue' }); nextGate -= Math.max(9, 15 - gateN * 0.1) + ctx.rand() * 4; }
    while (nextTree > z - 90) { const edge = ctx.rand() < 0.6, tx = edge ? (ctx.rand() < 0.5 ? -1 : 1) * (HW + 1 + ctx.rand() * 8) : (ctx.rand() - 0.5) * HW * 2;
      if (edge || !things.some((t) => t.kind !== 'tree' && Math.abs(t.z - nextTree) < 5 && Math.abs(t.x - tx) < 3.2)) { const src = models['young-pine-0d7695']; const o: THREE.Object3D = src ? fit(src.clone(true), 2.2 + ctx.rand() * 1.5, 'y') : cone(0.8, 2.4, P.moss, 6); o.position.set(tx, 0, nextTree); scene.add(o); things.push({ o, x: tx, z: nextTree, kind: 'tree' }); }
      nextTree -= 1.6 + ctx.rand() * 2.5; }
  };
  const hud = () => ctx.info(`Misses ${misses}/3`); hud();
  const pt = new THREE.Vector3();
  return {
    update(dt) {
      spawn(); if (over) return;
      const inp = ctx.input, ax = inp.axisX();
      const want = useBot ? clamp((botX - x) * 5, -9, 9) : ax ? ax * 8 : inp.down && inp.ground(0, pt) ? clamp((pt.x - x) * 6, -10, 10) : 0;
      vx = damp(vx, want, 7, dt); x = clamp(x + vx * dt, -HW, HW); speed = Math.min(11 + passed * 0.22, 24); z -= speed * dt;
      for (let i = things.length - 1; i >= 0; i--) { const t = things[i];
        if (t.kind === 'tree') { if (Math.abs(t.z - z) < 0.6 && Math.abs(t.x - x) < 0.65) { over = true; ctx.sfx('hit'); ctx.buzz(100); stage.shake(0.5, 0.3); rider.rotation.z = 1.3; ctx.end({ note: `You passed ${passed} flags.` }); return; } }
        else if (!t.done && t.z > z) { t.done = true; const ok = t.kind === 'red' ? x < t.x : x > t.x; if (ok) { passed++; ctx.setScore(passed); ctx.sfx('coin', 1 + (passed % 6) * 0.05); } else { misses++; hud(); ctx.sfx('hit'); ctx.toast(t.kind === 'red' ? 'Pass left of red' : 'Pass right of blue'); if (misses >= 3) { over = true; ctx.end({ note: `Three flags missed. You passed ${passed}.` }); return; } } }
        if (t.z > z + 12) { scene.remove(t.o); things.splice(i, 1); } }
      rider.position.set(x, 0, z); rider.rotation.y = -vx * 0.07; rider.rotation.z = -vx * 0.035;
      stage.setView({ target: [0, 0, z - 8], dir: [0, 0.7, 1], width: HW * 2 + 2, height: 22 }); stage.shadowArea(22, 0, 0, z - 10);
    },
    bot() { useBot = true; const g = things.filter((t) => t.kind !== 'tree' && !t.done).sort((a, b) => b.z - a.z)[0]; let tx = g ? g.x + (g.kind === 'red' ? -1.3 : 1.3) : 0;
      if (!ctx.attract) tx += Math.sin(z * 0.23) * 0.9;
      for (const t of things) if (t.kind === 'tree' && t.z < z && t.z > z - speed * 0.7 && Math.abs(t.x - x) < 1.1) tx = t.x + (x >= t.x ? 1.8 : -1.8);
      botX = tx; },
  };
}
