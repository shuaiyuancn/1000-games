import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { box, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx } from '../engine/kit';

// Tower Stacker, four more ways.
//  swing-crane      the block hangs from a swinging hook and keeps its sideways speed when let go
//  balance-tower    crates of different weight tip the tower: keep the lean small
//  two-way-stack    blocks fly past once from four sides in turn: overhang is sliced off
//  blueprint-tower  drop each block inside the pale outline
export default function create(ctx: Ctx): Game {
  const { scene } = ctx, V = ctx.variant, swing = V === 'swing-crane', bal = V === 'balance-tower', two = V === 'two-way-stack', blue = V === 'blueprint-tower', fx = new Fx(scene), H = bal ? 0.66 : 0.5, GOAL = swing ? 16 : bal ? 14 : two ? 22 : 14, COLS = [P.coral, P.sun, P.mint, P.sky, P.grape, P.cream];
  scene.add(slab(80, 80, 0x2b3550, -0.62)); const tower = new THREE.Group(); tower.position.y = -0.6; scene.add(tower); const inner = new THREE.Group(); inner.position.y = 0.6; tower.add(inner); const base = box(bal ? 1.2 : 3.2, 0.6, bal ? 1.8 : 3.2, 0x55607a, 0.08); base.position.y = 0.3; tower.add(base);
  const targets = blue ? Array.from({ length: GOAL }, (_, i) => Math.round(Math.sin(i * 0.9 + 0.4) * (0.6 + ctx.rand() * 1) * 10) / 10) : []; targets.forEach((x, i) => { const g = box(2.2, H - 0.06, 2.2, P.sky, 0.02); g.material = new THREE.MeshBasicMaterial({ color: 0x9fd4ff, transparent: true, opacity: 0.22, depthWrite: false }); g.castShadow = false; g.position.set(x, i * H + H / 2, 0); inner.add(g); });
  const rope = box(0.06, 1, 0.06, 0xdddddd, 0); rope.visible = swing; scene.add(rope);
  let floors = 0, lives = 3, over = false, useBot = false, t = 0, camY = 0, topX = 0, topZ = 0, w = 2.4, d = 2.4, cur: THREE.Mesh | null = null, cx = 0, cz = 0, cy = 0, vx = 0, vy = 0, falling = false, axis = 0, dir = 1, T = 0, wt = 1, c0 = 0, wait = 0.3, perfects = 0;
  const restY = () => floors * H + H / 2 + (bal ? 0.08 : 0);
  const spawn = () => { t = 0; falling = false; vx = vy = 0; const col = COLS[floors % COLS.length]; if (bal) { wt = 1 + Math.floor(ctx.rand() * 3); c0 = (ctx.rand() - 0.5) * 3; cur = box(0.6 + wt * 0.35, H - 0.14, 1.5, wt === 3 ? P.coral : wt === 2 ? P.sun : P.mint, 0.06); } else if (two) { axis = floors % 2; dir = floors % 4 < 2 ? 1 : -1; cur = box(w, H, d, col, 0.04); cx = topX; cz = topZ; } else cur = box(2, H, 2, col, 0.06); scene.add(cur); cy = restY() + 1.1; };
  const end = (won: boolean, note: string) => { over = true; ctx.sfx(won ? 'win' : 'lose'); ctx.end({ won: won ? true : ctx.score > 0 ? undefined : false, note }); };
  const miss = (why: string) => { lives--; ctx.sfx('hit'); ctx.stage.shake(0.2, 0.2); fx.burst(cx, cy, cz, P.coral, 10); if (cur) scene.remove(cur); cur = null; if (lives <= 0) end(false, why); else wait = 0.35; };
  const placed = (pts: number) => { const m = cur!; scene.remove(m); inner.add(m); m.position.set(cx, floors * H + H / 2 + (bal ? 0.08 : 0), cz); if (bal) { const beam = box(5.6, 0.12, 1.7, 0x8a93ad, 0.03); beam.position.y = (floors + 1) * H + 0.02; inner.add(beam); } floors++; ctx.addScore(pts); ctx.sfx('thud', 0.9 + floors * 0.03); cur = null; wait = 0.25; if (floors >= GOAL) { ctx.addScore(lives * 50); end(true, `${GOAL} floors up with ${lives} ${lives === 1 ? 'life' : 'lives'} left.`); } };
  const land = () => { if (!cur) return; if (swing) { const dx = cx - topX; if (Math.abs(dx) > 1.25) { miss('Three blocks dropped off the side.'); return; } const p = Math.abs(dx) < 0.18; if (p) { perfects++; cx = topX; ctx.sfx('coin'); fx.burst(cx, cy, 0, P.sun, 10); } topX = cx; placed(p ? 25 : 10); }
    else if (bal) { T += wt * cx; if (Math.abs(T) > 6) { placed(5); if (!over) { over = true; ctx.sfx('lose'); ctx.stage.shake(0.5, 0.5); ctx.end({ won: ctx.score > 0 ? undefined : false, note: `The tower tipped over at floor ${floors}.` }); } return; } placed(10 + (Math.abs(T) < 1 ? 10 : 0)); }
    else if (two) { const p = axis ? cz : cx, c = axis ? topZ : topX, s = axis ? d : w, delta = p - c, ov = s - Math.abs(delta); if (ov <= 0.08) { miss('Three blocks missed the tower.'); return; } if (Math.abs(delta) < 0.14) { perfects++; if (axis) cz = c; else cx = c; ctx.sfx('coin'); fx.burst(cx, cy, cz, P.sun, 10); placed(25); return; } const nc = c + delta / 2; fx.burst(axis ? cx : c + Math.sign(delta) * s / 2, cy, axis ? c + Math.sign(delta) * s / 2 : cz, COLS[floors % COLS.length], 8); if (axis) { d = ov; cz = topZ = nc; } else { w = ov; cx = topX = nc; } scene.remove(cur); cur = box(w, H, d, COLS[floors % COLS.length], 0.04); scene.add(cur); placed(10); }
    else { const err = Math.abs(cx - targets[floors]); if (err > 1) { miss('Three blocks landed outside the plan.'); return; } const p = err < 0.16; if (p) { perfects++; ctx.sfx('coin'); fx.burst(cx, cy, 0, P.sun, 10); } placed(p ? 30 : err < 0.5 ? 15 : 5); } };
  const sp = () => swing ? 1.5 + floors * 0.05 : bal ? 1.7 + floors * 0.05 : blue ? 1.8 + floors * 0.07 : 3.4 + floors * 0.09;
  const drop = () => { if (!cur || falling || over || t < 0.12) return; falling = true; ctx.sfx('whoosh', 1.1); if (swing) { const a = 0.85 * Math.sin(t * sp()), da = 0.85 * sp() * Math.cos(t * sp()); vx = 3.2 * Math.cos(a) * da; vy = 0; } };
  return {
    update(dt) { fx.update(dt); camY += (floors * H - camY) * Math.min(1, dt * 4); ctx.stage.setView({ target: [0, camY + 1.6, 0], dir: two ? [0.7, 0.7, 1] : [0, 0.3, 1], width: two ? 8.5 : 9, height: 11 }); ctx.stage.shadowArea(12, 0, camY, 0); tower.rotation.z += (-T * 0.028 - tower.rotation.z) * Math.min(1, dt * 5);
      ctx.info(bal ? `Floor ${floors}/${GOAL}  ·  Lean ${T > 0.05 ? 'right' : T < -0.05 ? 'left' : ''} ${Math.abs(T).toFixed(1)}/6` : `Floor ${floors}/${GOAL}  ·  Lives ${Math.max(0, lives)}`); if (over) return; if (!cur) { wait -= dt; if (wait <= 0) spawn(); return; } t += dt; if (!useBot && ctx.input.action) drop();
      if (falling) { vy -= 26 * dt; cy += vy * dt; cx += vx * dt; if (cy <= restY()) { cy = restY(); land(); } }
      else if (swing) { const a = 0.85 * Math.sin(t * sp()), py = restY() + 4.9; cx = 3.2 * Math.sin(a); cy = py - 3.2 * Math.cos(a); rope.scale.y = 3.2; rope.position.set(cx / 2, (py + cy) / 2, 0); rope.rotation.z = a; }
      else if (bal) cx = Math.max(-2.5, Math.min(2.5, c0 + Math.sin(t * sp()) * 1.3)); else if (blue) cx = Math.sin(t * sp() + 1.5) * 2.9;
      else { const p = (-6 + t * sp()) * dir; if (axis) cz = p; else cx = p; if (t * sp() > 12) { miss('Three blocks missed the tower.'); return; } }
      rope.visible = swing && !falling && !!cur; if (cur) { cur.position.set(cx, cy, cz); if (swing && !falling) cur.rotation.z = 0.85 * Math.sin(t * sp()); else cur.rotation.z = 0; } },
    bot() { useBot = true; if (over || !cur || falling) return; const slack = ctx.attract ? 1 : 1 + ctx.rand() * 3; if (swing) { const a = 0.85 * Math.sin(t * sp()), da = 0.85 * sp() * Math.cos(t * sp()), tf = Math.sqrt(Math.max(0, 2 * (cy - restY()) / 26)); if (Math.abs(cx + 3.2 * Math.cos(a) * da * tf - topX) < 0.16 * slack) drop(); }
      else if (bal) { const want = Math.max(c0 - 1.25, Math.min(c0 + 1.25, Math.max(-2.5, Math.min(2.5, -T / wt)))); if (Math.abs(cx - want) < 0.1 * slack) drop(); } else if (blue) { if (Math.abs(cx - targets[floors]) < 0.1 * slack) drop(); } else if ((axis ? cz - topZ : cx - topX) * dir > -0.06 - (slack - 1) * 0.12) drop(); },
  };
}
