import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, cyl, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx, Grid } from '../engine/kit';

// Whack and Grab. "mole-patrol": hit the moles, spare the rabbits. Sixty seconds on the clock.
export default function create(ctx: Ctx): Game {
  const { scene } = ctx, g = new Grid(3, 4, 2.1), fx = new Fx(scene);
  scene.add(slab(60, 60, P.leaf, -0.02));
  interface Hole { c: number; r: number; kind: 'mole' | 'rabbit' | null; t: number; y: number; mole: THREE.Group; rabbit: THREE.Group; hit: boolean; botAt: number }
  const holes: Hole[] = [];
  const critter = (rabbit: boolean) => {
    const o = new THREE.Group(), b = ball(0.55, rabbit ? P.snow : P.bark, 1); b.scale.y = 1.2; o.add(b);
    const nose = ball(0.12, rabbit ? P.rose : P.ink, 0); nose.position.set(0, 0.1, 0.52); o.add(nose);
    for (const s of [-1, 1]) { const e = ball(0.07, P.ink, 0); e.position.set(s * 0.2, 0.3, 0.44); o.add(e);
      if (rabbit) { const ear = box(0.16, 0.7, 0.1, P.snow, 0.06); ear.position.set(s * 0.2, 0.9, 0); o.add(ear); } }
    return o;
  };
  for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
    const mound = cyl(0.8, 0.95, 0.3, P.wood, 12); mound.position.set(g.x(c), 0.15, g.z(r)); scene.add(mound);
    const dark = cyl(0.62, 0.62, 0.04, P.ink, 12); dark.position.set(g.x(c), 0.31, g.z(r)); dark.castShadow = false; scene.add(dark);
    const mole = critter(false), rabbit = critter(true); for (const o of [mole, rabbit]) { o.position.set(g.x(c), -1, g.z(r)); o.visible = false; scene.add(o); }
    holes.push({ c, r, kind: null, t: 0, y: -1, mole, rabbit, hit: false, botAt: 0 });
  }
  const hammer = new THREE.Group(); const hh = box(0.7, 0.5, 0.5, P.coral, 0.12); hh.position.y = 0.9; const hs = cyl(0.07, 0.07, 1, P.cream, 6); hs.position.y = 0.4; hammer.add(hh, hs); hammer.visible = false; scene.add(hammer);
  const flag = cone(0.01, 0.01, P.ink); flag.visible = false; scene.add(flag);
  let time = 60, spawn = 0.6, over = false, combo = 0, clock = 0;
  const whack = (h: Hole) => {
    hammer.visible = true; hammer.position.set(g.x(h.c) + 0.5, 0.6, g.z(h.r)); hammer.rotation.z = 0.9; fx.to(hammer.rotation, { z: 1.9 }, 0.09, undefined, () => fx.after(0.12, () => (hammer.visible = false)));
    if (!h.kind || h.hit || h.y < -0.45) { ctx.sfx('thud', 0.7); combo = 0; return; }
    h.hit = true; h.t = Math.min(h.t, 0.18);
    if (h.kind === 'mole') { combo++; ctx.addScore(10 + Math.min(combo, 10)); ctx.sfx('pop', 1 + Math.min(combo, 10) * 0.05); ctx.buzz(15); fx.burst(g.x(h.c), 0.8, g.z(h.r), P.sun, 6); }
    else { combo = 0; ctx.addScore(-15); if (ctx.score < 0) ctx.setScore(0); time -= 3; ctx.sfx('hit'); ctx.buzz(60); ctx.toast('Not the rabbits! 3 seconds lost'); }
  };
  g.view(ctx, 0.62, 1.2, 3); ctx.stage.shadowArea(8);
  return {
    update(dt) {
      fx.update(dt); if (over) return;
      clock += dt; time -= dt; ctx.info(`${Math.max(0, Math.ceil(time))} s`);
      if (time <= 0) { over = true; ctx.end({ note: 'Time is up.' }); return; }
      if ((spawn -= dt) <= 0) { const idle = holes.filter((h) => !h.kind); if (idle.length) { const h = idle[Math.floor(ctx.rand() * idle.length)]; h.kind = ctx.rand() < 0.24 ? 'rabbit' : 'mole'; h.t = Math.max(0.65, 1.5 - (60 - time) * 0.014); h.hit = false; h.botAt = clock + 0.3 + ctx.rand() * (ctx.attract ? 0.3 : 0.55); } spawn = Math.max(0.28, 0.85 - (60 - time) * 0.009) * (0.6 + ctx.rand() * 0.8); }
      for (const h of holes) {
        if (!h.kind) continue; h.t -= dt; const up = h.t > 0.15 ? 0.55 : -1; h.y += (up - h.y) * Math.min(1, dt * 14);
        const o = h.kind === 'mole' ? h.mole : h.rabbit; o.visible = true; o.position.y = h.y; o.scale.y = h.hit ? 0.6 : 1;
        if (h.t <= 0 && h.y < -0.9) { o.visible = false; if (h.kind === 'mole' && !h.hit) combo = 0; h.kind = null; }
      }
      if (ctx.input.justDown) { const p = g.pick(ctx.input, 0.4); if (p) whack(holes[p.c + p.r * g.cols]); }
    },
    bot() { for (const h of holes) if (h.kind && !h.hit && clock >= h.botAt && (h.kind === 'mole' || (!ctx.attract && ctx.rand() < 0.01))) { whack(h); break; } },
  };
}
