import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cyl, fit, loadModels, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx } from '../engine/kit';
import { clamp, damp } from '../engine/rng';

// Claw Machine. "prize-claw": steer the claw, drop it, and win as many prizes as you can in one minute.
const HW = 3.4, HD = 3, TOP = 5.2;
export default async function create(ctx: Ctx): Promise<Game> {
  const { scene, stage } = ctx, fx = new Fx(scene), models = await loadModels(['rubber-duck-e41831', 'toy-rocket-e51241'] as const);
  scene.add(slab(60, 60, 0xe9cfa6, -0.6));
  const cab = box(HW * 2 + 0.8, 0.6, HD * 2 + 0.8, P.coral, 0.2); cab.position.y = -0.31; scene.add(cab);
  const felt = slab(HW * 2, HD * 2, 0x6fd1c0, 0.002); scene.add(felt);
  const chute = box(1.7, 0.08, 1.7, P.ink, 0.03); chute.position.set(-HW + 0.95, 0.03, HD - 0.95); scene.add(chute);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = cyl(0.1, 0.1, TOP + 0.6, P.cream, 6); p.position.set(x * (HW + 0.25), TOP / 2, z * (HD + 0.25)); scene.add(p); }
  for (const z of [-1, 1]) { const rail = box(HW * 2 + 0.9, 0.2, 0.2, P.coral, 0.08); rail.position.set(0, TOP + 0.5, z * (HD + 0.25)); scene.add(rail); }
  interface Prize { o: THREE.Object3D; x: number; z: number; r: number; value: number; held: boolean }
  const prizes: Prize[] = [];
  const addPrize = () => {
    const kind = Math.floor(ctx.rand() * 4); let o: THREE.Object3D, value = 10, r = 0.42;
    if (kind === 0 && models['rubber-duck-e41831']) { o = fit(models['rubber-duck-e41831']!.clone(true), 0.9); value = 20; }
    else if (kind === 1 && models['toy-rocket-e51241']) { o = fit(models['toy-rocket-e51241']!.clone(true), 1); value = 30; r = 0.34; }
    else if (kind === 2) { const b = box(0.7, 0.7, 0.7, ctx.colors[Math.floor(ctx.rand() * 4)], 0.14); b.position.y = 0.35; o = new THREE.Group(); o.add(b); }
    else { const b = ball(0.42, ctx.colors[Math.floor(ctx.rand() * 4)], 1); b.position.y = 0.42; o = new THREE.Group(); o.add(b); }
    for (let i = 0; i < 40; i++) { const x = (ctx.rand() - 0.5) * (HW * 2 - 1), z = (ctx.rand() - 0.5) * (HD * 2 - 1); if (x < -HW + 2.2 && z > HD - 2.2) continue; if (prizes.some((p) => Math.hypot(p.x - x, p.z - z) < 0.95)) continue;
      o.position.set(x, 0, z); o.rotation.y = ctx.rand() * 6; scene.add(o); prizes.push({ o, x, z, r, value, held: false }); return; }
  };
  for (let i = 0; i < 11; i++) addPrize();
  const claw = new THREE.Group(), rope = cyl(0.04, 0.04, 1, P.ink, 5), hub = cyl(0.3, 0.2, 0.3, P.slate, 8); claw.add(hub);
  const fingers = [0, 1, 2].map((i) => { const f = new THREE.Group(), m = box(0.1, 0.8, 0.16, P.slate, 0.04); m.position.y = -0.4; f.add(m); f.rotation.y = (i * Math.PI * 2) / 3; claw.add(f); return m; });
  scene.add(claw, rope);
  let cx = 0, cz = 0, cy = TOP, phase: 'aim' | 'down' | 'up' | 'carry' | 'release' = 'aim', held: Prize | null = null, time = 60, over = false, open = 0.5, won = 0, botT = 0.5, tx = 0, tz = 0, useBot = false;
  const drop = () => { if (phase !== 'aim' || over) return; phase = 'down'; ctx.sfx('whoosh'); };
  stage.setView({ target: [0, 2.3, 0], dir: [0, 0.75, 1], width: HW * 2 + 1.6, height: 10.5 }); stage.shadowArea(7, 0, 0, 0);
  const pt = new THREE.Vector3();
  return {
    update(dt) {
      fx.update(dt); if (over) return;
      time -= dt; ctx.info(`${Math.max(0, Math.ceil(time))} s · ${won} won`);
      if (time <= 0 && phase === 'aim') { over = true; ctx.end({ note: `You won ${won} ${won === 1 ? 'prize' : 'prizes'}.` }); return; }
      const inp = ctx.input;
      if (phase === 'aim') {
        if (useBot) { cx = damp(cx, tx, 5, dt); cz = damp(cz, tz, 5, dt); }
        else { cx += inp.axisX() * 3.6 * dt; cz -= inp.axisY() * 3.6 * dt; if (inp.down && inp.ground(0.5, pt)) { cx = damp(cx, pt.x, 6, dt); cz = damp(cz, pt.z, 6, dt); } if (inp.hit('Space') || inp.hit('Enter') || inp.justUp) drop(); }
        cx = clamp(cx, -HW + 0.4, HW - 0.4); cz = clamp(cz, -HD + 0.4, HD - 0.4); open = damp(open, 0.5, 8, dt);
      } else if (phase === 'down') { cy -= 5 * dt; if (cy <= 1) { cy = 1; phase = 'up';
          // A grab works when the claw is close to the middle of a prize; the further off, the more likely it slips.
          let best: Prize | null = null, bd = 9; for (const p of prizes) { const d = Math.hypot(p.x - cx, p.z - cz); if (d < bd) { bd = d; best = p; } }
          if (best && bd < best.r + 0.22 && ctx.rand() > (bd / (best.r + 0.22)) ** 2 * 0.8) { held = best; best.held = true; ctx.sfx('tap'); ctx.buzz(15); } else ctx.sfx('thud', 0.7); }
      } else if (phase === 'up') { open = damp(open, 0.12, 12, dt); cy += 4 * dt; if (cy >= TOP) { cy = TOP; phase = held ? 'carry' : 'aim'; } }
      else if (phase === 'carry') { cx = damp(cx, -HW + 0.95, 4, dt); cz = damp(cz, HD - 0.95, 4, dt); if (Math.hypot(cx + HW - 0.95, cz - HD + 0.95) < 0.15) phase = 'release'; }
      else if (phase === 'release') { open = damp(open, 0.5, 12, dt); if (held) { const h = held; held = null; won++; ctx.addScore(h.value); ctx.sfx('coin'); fx.burst(cx, 0.6, cz, P.sun, 10); fx.to(h.o.position, { y: -1.2 }, 0.3, undefined, () => { scene.remove(h.o); prizes.splice(prizes.indexOf(h), 1); addPrize(); }); fx.after(0.35, () => (phase = 'aim')); } }
      claw.position.set(cx, cy, cz); rope.position.set(cx, (cy + TOP + 0.5) / 2, cz); rope.scale.y = Math.max(0.01, TOP + 0.5 - cy);
      fingers.forEach((f) => (f.parent!.rotation.z = open));
      if (held) held.o.position.set(cx, cy - 1, cz);
    },
    bot(dt) {
      useBot = true; if (phase !== 'aim' || over) return;
      if ((botT -= dt) > 0) return;
      const p = prizes.filter((q) => !q.held).sort((a, b) => b.value - a.value + Math.hypot(a.x - cx, a.z - cz) * 4 - Math.hypot(b.x - cx, b.z - cz) * 4)[0]; if (!p) return;
      const off = ctx.attract ? 0.05 : 0.2; tx = p.x + (ctx.rand() - 0.5) * off; tz = p.z + (ctx.rand() - 0.5) * off;
      if (Math.hypot(cx - p.x, cz - p.z) < 0.2) { drop(); botT = 0.4; }
    },
  };
}
