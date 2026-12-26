import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, mat } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp } from '../engine/rng';

// Gap Flyer. Stay in the air and thread the gaps:
//  paper-bird     tap to flap
//  bubble-diver   you float up; tap to sink
//  jetpack-miner  hold to rise, collect ore
//  twin-bird      one tap flaps two mirrored birds
//  magnet-flyer   tap swaps the pull between ceiling and floor
interface Gate { o: THREE.Group; s: number; gy: number; gh: number; done: boolean }
const H = 9, PW = 1.3;
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx, V = ctx.variant, bubble = V === 'bubble-diver', jet = V === 'jetpack-miner', twin = V === 'twin-bird', magnet = V === 'magnet-flyer';
  const pillarCol = bubble ? 0x2f9c8f : jet ? P.bark : magnet ? P.slate : P.leaf;
  const floor = box(60, 1, 4, bubble ? P.sand : jet ? P.bark : magnet ? P.coral : P.moss, 0.05), roof = box(60, 1, 4, magnet ? P.sky : jet ? P.bark : pillarCol, 0.05); scene.add(floor); if (jet || magnet || bubble) scene.add(roof);
  const mkBird = (c: number) => { const g = new THREE.Group(); if (bubble) { const b = ball(0.42, mat(0xbfeaff, { opacity: 0.6 }), 1), d = ball(0.2, c, 1); g.add(b, d); } else if (jet) { const b = box(0.5, 0.7, 0.4, c, 0.15), pack = box(0.25, 0.5, 0.3, P.slate, 0.08), h = ball(0.22, P.sand, 1); pack.position.x = -0.35; h.position.y = 0.55; g.add(b, pack, h); } else if (magnet) { const a = box(0.7, 0.3, 0.4, P.coral, 0.08), b = box(0.7, 0.3, 0.4, P.sky, 0.08); a.position.y = 0.16; b.position.y = -0.16; g.add(a, b); } else { const b = cone(0.3, 0.9, c, 4), w = box(0.15, 0.05, 1.1, P.white, 0.02); b.rotation.z = -Math.PI / 2; g.add(b, w); } scene.add(g); return g; };
  const bird = mkBird(ctx.colors[0]), bird2 = twin ? mkBird(ctx.colors[1]) : null;
  const gates: Gate[] = [], ore: { o: THREE.Object3D; s: number; y: number }[] = [];
  let s = 0, y = twin ? H * 0.75 : H / 2, vy = 0, pol = 1, speed = 4.6, over = false, nextS = 12, n = 0, useBot = false, hold = false, lastG = H / 2, cool = 0;
  let gatesMid: THREE.Mesh | undefined;
  if (twin) { const mid = box(60, 0.16, 3, P.sun, 0.04); mid.position.y = H / 2; scene.add(mid); gatesMid = mid; }
  const spawn = () => {
    const d = Math.min(1, n / 40); n++; const gh = (twin ? 2.5 : jet ? 3.4 : 3.3) - d * (twin ? 0.5 : 0.9), lo = twin ? H / 2 + gh / 2 + 0.3 : gh / 2 + 0.6, hi = H - gh / 2 - 0.6;
    const gy = clamp(lastG + (ctx.rand() - 0.5) * (3 + d * 2.5), lo, hi); lastG = gy; const o = new THREE.Group();
    const seg = (y0: number, y1: number) => { if (y1 - y0 < 0.05) return; const b = box(PW, y1 - y0, 2.4, pillarCol, 0.12); b.position.y = (y0 + y1) / 2; o.add(b); };
    if (twin) { seg(gy + gh / 2, H + 1); seg(H - gy + gh / 2, gy - gh / 2); seg(-1, H - gy - gh / 2); } else { seg(gy + gh / 2, H + 1); seg(-1, gy - gh / 2); }
    o.position.x = nextS; scene.add(o); gates.push({ o, s: nextS, gy, gh, done: false });
    if (jet) for (let k = 1; k <= 3; k++) { const os = nextS + k * 1.6 + 0.6, oy = clamp(gy + Math.sin(k + n) * 1.6, 1, H - 1), m = ball(0.26, mat(P.sun, { emissive: 0x9a6a00 }), 0); m.position.set(os, oy, 0); scene.add(m); ore.push({ o: m, s: os, y: oy }); }
    nextS += Math.max(5.2, 7.5 - d * 2) + (jet ? 2 : 0);
  };
  const die = (note: string) => { if (over) return; over = true; ctx.sfx('hit'); ctx.buzz(90); stage.shake(0.45, 0.3); ctx.end({ note }); };
  const press = () => { if (bubble) { vy = -5.2; ctx.sfx('blip', 0.7); } else if (magnet) { if (cool <= 0) { pol = -pol; cool = 0.12; ctx.sfx('whoosh'); } } else if (!jet) { vy = 6.6; ctx.sfx('blip'); } };
  return {
    update(dt) {
      while (nextS < s + 22) spawn();
      if (over) return; const inp = ctx.input; cool -= dt;
      if (!useBot) { if (inp.action || inp.justDown) press(); hold = inp.down || inp.keys.has('Space') || inp.keys.has('ArrowUp'); }
      speed = Math.min(4.6 + n * 0.035, 8); s += speed * dt;
      const acc = bubble ? 9 : jet ? (hold ? 17 : -15) : magnet ? pol * 16 : -17; vy = clamp(vy + acc * dt, -11, 11); y += vy * dt;
      const lo = twin ? H / 2 + 0.3 : 0.35, hi = H - 0.35;
      if (y < lo || y > hi) { if (jet || magnet || (bubble && y > hi)) { y = clamp(y, lo, hi); vy = 0; } else return die(twin ? 'The birds flew into each other or out of the sky.' : bubble ? 'You sank to the sea bed.' : 'You flew out of the sky.'); }
      for (const g of gates) { if (Math.abs(g.s - s) < PW / 2 + 0.28 && Math.abs(y - g.gy) > g.gh / 2 - 0.3) return die('You clipped a pillar.');
        if (!g.done && g.s < s - PW / 2) { g.done = true; ctx.addScore(1); ctx.sfx('coin', 1 + (ctx.score % 10) * 0.03); } }
      for (let i = ore.length - 1; i >= 0; i--) { const o = ore[i]; if (Math.abs(o.s - s) < 0.6 && Math.abs(o.y - y) < 0.7) { scene.remove(o.o); ore.splice(i, 1); ctx.addScore(2); ctx.sfx('pop'); } else if (o.s < s - 9) { scene.remove(o.o); ore.splice(i, 1); } }
      while (gates.length && gates[0].s < s - 9) scene.remove(gates.shift()!.o);
      bird.position.set(s, y, 0); bird.rotation.z = magnet ? (pol > 0 ? 0 : Math.PI) : clamp(vy * 0.07, -0.7, 0.7);
      if (bird2) { bird2.position.set(s, H - y, 0); bird2.rotation.z = -bird.rotation.z; }
      floor.position.set(s, -0.5, 0); roof.position.set(s, H + 0.5, 0); if (gatesMid) gatesMid.position.x = s;
      stage.setView({ target: [s + 1.6, H / 2, 0], dir: [0, 0.05, 1], width: 7.4, height: H + 3.4 }); stage.shadowArea(10, s, 0, 0);
    },
    bot() {
      useBot = true; const g = gates.find((q) => q.s + PW / 2 + 0.3 > s); if (!g) return;
      const wob = ctx.attract ? 0 : Math.sin(s * 0.7) * (0.1 + Math.min(n, 60) * (twin ? 0.008 : 0.016)), ty = g.gy + wob;
      if (bubble) { if (y > ty + 0.75 && vy > -1) press(); }
      else if (jet) hold = y + vy * 0.18 < ty;
      else if (magnet) { const want = y + vy * 0.3 < ty ? 1 : -1; if (want !== pol) press(); }
      else if (y < ty - 0.62 && vy < 1.5) press();
    },
  };
}
