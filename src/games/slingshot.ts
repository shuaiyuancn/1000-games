import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cyl, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp } from '../engine/rng';
import { Fx } from '../engine/kit';
import { Boxes, type Body } from '../engine/boxes';

// Slingshot. Drag back from anywhere and let go to fling along the dotted arc.
//  fort-flinger    knock out every green target with five shots a fort
//  glass-fort      shatter the glass but leave the gold statues standing
//  bouncy-flinger  the targets hide behind a wall: bounce shots off the pads
//  chain-flinger   two shots only: set off the red crates and let them do the rest
//  feed-the-beast  lob ten snacks into the moving mouths
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx, V = ctx.variant, glass = V === 'glass-fort', bouncy = V === 'bouncy-flinger', chain = V === 'chain-flinger', feed = V === 'feed-the-beast', fx = new Fx(scene), W = new Boxes();
  const SX = -4.2, SY = 1.5, LEVELS = feed ? 1 : 4;
  scene.add(slab(60, 60, feed ? 0x6ec77a : 0x8fcf7a, 0)); const post = cyl(0.1, 0.14, SY, P.bark, 6); post.position.set(SX, SY / 2, 0); scene.add(post); for (const s of [-1, 1]) { const f = cyl(0.05, 0.05, 0.5, P.bark, 5); f.position.set(SX, SY + 0.2, s * 0.18); scene.add(f); }
  const COL: Record<string, number> = { wood: P.wood, glass: 0x9fe0f5, stone: P.stone, target: P.mint, keep: P.sun, tnt: P.coral, wall: P.slate, pad: P.grape, shot: P.coral };
  const HP: Record<string, number> = { wood: 2.2, glass: 0.5, stone: 7, target: 0.7, keep: 1.3, tnt: 0.6, shot: 99 };
  const put = (kind: string, x: number, y: number, w: number, h: number, fixed = false): Body => { const o = kind === 'target' ? ball(w / 2, COL[kind], 1) : box(w, h, kind === 'wall' || kind === 'pad' ? 2 : 0.9, kind === 'glass' ? mat(COL[kind], { opacity: 0.6 }) : COL[kind], 0.05); if (kind === 'target') for (const s of [-1, 1]) { const e = ball(0.06, P.ink, 0); e.position.set(s * 0.1, 0.05, w / 2 - 0.02); o.add(e); } scene.add(o); return W.add({ kind, x, y, w, h, fixed, hp: HP[kind] ?? 99, o, bounce: kind === 'pad' ? 0.95 : 0, m: kind === 'stone' ? w * h * 2.5 : w * h }); };
  let level = 0, shots = 0, over = false, shot: Body | null = null, shotT = 0, aiming = false, ax = 0, ay = 0, useBot = false, botT = 1, fed = 0, tm = 0, lives = 3, calm = 0, nextQ = false;
  const beasts: { o: THREE.Group; x: number; y0: number; a: number; s: number; ph: number; y: number }[] = [];
  const floorT = (x: number, y: number, kind = 'wood', tgt = true) => { put(kind, x - 0.75, y + 0.6, 0.3, 1.2); put(kind, x + 0.75, y + 0.6, 0.3, 1.2); put(kind, x, y + 1.35, 2, 0.3); if (tgt) put(glass ? 'keep' : 'target', x, y + 0.3, 0.6, 0.6); return y + 1.5; };
  const build = () => { for (const b of W.bodies.slice()) { if (b.o) scene.remove(b.o); W.remove(b); } shot = null; calm = 0; nextQ = false; const L = level % LEVELS;
    if (feed) { shots = 10; return; }
    if (bouncy) { shots = 5; put('wall', 0.2, 2.2 + L * 0.3, 0.5, 4.4 + L * 0.6, true); put('pad', 5.6, 3.5, 0.4, 7, true); put('pad', 2.5, 8.2, 6, 0.4, true); const xs = [[1.6, 3.4], [1.4, 2.8, 4.2], [1.3, 2.4, 3.5, 4.6], [1.2, 2.2, 3.2, 4.2]][L]; xs.forEach((x, i) => { if (i % 2 && L > 0) { put('wood', x, 0.5, 0.8, 1); put('target', x, 1.3, 0.6, 0.6); } else put('target', x, 0.3, 0.6, 0.6); }); return; }
    if (chain) { shots = 2; const n = 3 + L; for (let i = 0; i < n; i++) { const x = -0.6 + i * (5.6 / (n - 1)); put('tnt', x, 0.35, 0.7, 0.7); if (i < n - 1) { const mx = x + 5.6 / (n - 1) / 2; put('wood', mx, 0.5, 0.3, 1); put('target', mx, 1.3, 0.6, 0.6); } if (i % 2 === 0 && L > 0) { put('wood', x, 1.0, 0.9, 0.3); put('target', x, 1.45, 0.6, 0.6); } } return; }
    shots = 5; const k = glass ? 'glass' : 'wood';
    if (L === 0) { floorT(2, 0, k); floorT(4.4, 0, k); } else if (L === 1) { const y = floorT(3, 0, k); floorT(3, y, k); floorT(0.6, 0, k); } else if (L === 2) { let y = floorT(1.2, 0, k); floorT(1.2, y, k); y = floorT(3.9, 0, glass ? k : 'stone'); floorT(3.9, y, k); } else { let y = floorT(0.8, 0, k); y = floorT(0.8, y, k); floorT(0.8, y, k, false); y = floorT(3.2, 0, k); floorT(3.2, y, k); put(glass ? 'glass' : 'stone', 5, 0.6, 0.5, 1.2); put(glass ? 'keep' : 'target', 5, 1.5, 0.6, 0.6); }
    if (glass) for (const b of W.bodies) if (b.kind === 'keep') { b.w = 0.5; } };
  if (feed) for (let i = 0; i < 3; i++) { const o = new THREE.Group(), body = ball(0.75, [P.grape, P.sky, P.sun][i], 1), mouth = ball(0.42, P.ink, 1); mouth.position.z = 0.5; mouth.scale.z = 0.4; for (const s of [-1, 1]) { const e = ball(0.14, P.white, 0), p = ball(0.07, P.ink, 0); e.position.set(s * 0.3, 0.55, 0.5); p.position.set(s * 0.3, 0.55, 0.62); o.add(e, p); } o.add(body, mouth); scene.add(o); beasts.push({ o, x: 0.5 + i * 2.2, y0: 2 + i * 1.4, a: 1 + i * 0.4, s: 1.1 + i * 0.5, ph: i * 2, y: 2 }); }
  build();
  const kill = (b: Body) => { if (b.dead) return; W.remove(b); if (b.o) scene.remove(b.o); fx.burst(b.x, b.y, 0, COL[b.kind] ?? P.wood, 7);
    if (b.kind === 'target') { ctx.addScore(chain ? 15 : 20); ctx.sfx('pop'); } else if (b.kind === 'glass') { ctx.sfx('blip', 1.6); if (glass) ctx.addScore(5); } else if (b.kind === 'keep') { lives--; ctx.sfx('hit'); ctx.buzz(60); ctx.toast(`A statue broke: ${Math.max(lives, 0)} left`); } else if (b.kind === 'tnt') { ctx.sfx('thud'); stage.shake(0.25, 0.25); fx.burst(b.x, b.y, 0, P.sun, 14, 7); for (const q of W.bodies.slice()) { if (q.fixed || q.dead) continue; const dx = q.x - b.x, dy = q.y - b.y, d = Math.hypot(dx, dy); if (d < 2.6) { const f = (2.6 - d) * 5; q.vx += dx / (d || 1) * f; q.vy += (dy / (d || 1)) * f + 2; if (q.kind === 'tnt') fx.after(0.18, () => kill(q)); else if (q.kind !== 'shot') { q.hp -= (2.6 - d) * 0.9; if (q.hp <= 0) kill(q); } } } } else ctx.sfx('thud', 0.8); };
  W.onHit = (a, b, sp) => { const hurt = (q: Body | null, o: Body | null) => { if (!q || q.fixed || q.kind === 'shot') return; const by = o?.kind === 'shot'; q.hp -= sp * (by ? 0.3 : o ? 0.07 : 0.09) * (by || sp > 4 ? 1 : 0.4); if (q.hp <= 0) kill(q); }; hurt(a, b); hurt(b, a); if (sp > 3 && (a.kind === 'shot' || b?.kind === 'shot')) ctx.sfx('thud', 1.1); };
  const dots = Array.from({ length: 9 }, () => { const d = ball(0.07, mat(P.white, { emissive: 0xffffff }), 0); d.castShadow = false; scene.add(d); return d; }), held = ball(0.26, feed ? P.sun : P.coral, 1); scene.add(held);
  const fire = (vx: number, vy: number) => { if (shot || over || shots <= 0) return; shots--; const o = ball(0.26, feed ? P.sun : P.coral, 1); scene.add(o); shot = W.add({ kind: 'shot', x: SX, y: SY + 0.3, w: 0.46, h: 0.46, vx, vy, m: 0.9, hp: 99, o, bounce: bouncy ? 0.8 : 0.3 }); shotT = 0; ctx.sfx('whoosh'); };
  const goal = () => glass ? W.bodies.filter((b) => b.kind === 'glass').length : W.bodies.filter((b) => b.kind === 'target').length;
  const settle = () => { if (over) return; const left = goal();
    if (feed) { if (shots <= 0) { over = true; ctx.end({ won: fed >= 5, note: `${fed} of 10 snacks landed.` }); } return; }
    if (glass && lives <= 0) { over = true; return ctx.end({ won: level >= 2, note: 'Too many statues broke.' }); }
    if (left === 0 || (glass && shots <= 0) || (chain && shots <= 0)) { if (left === 0) { ctx.addScore(shots * 10 + 20); ctx.sfx('win'); } level++; if (level >= LEVELS) { over = true; return ctx.end({ won: true, note: left === 0 ? 'Every fort cleared.' : 'All four forts played.' }); } ctx.toast(left === 0 ? `Cleared! Fort ${level + 1}` : `Fort ${level + 1}`); build(); }
    else if (shots <= 0) { over = true; ctx.end({ won: level >= 2, note: `Out of shots on fort ${level + 1}.` }); } };
  // Try many flings against the fixed parts only and keep the one that passes closest to something worth hitting.
  const plan = (): [number, number] => { const aims: [number, number][] = feed ? beasts.map((b) => [b.x, b.y] as [number, number]) : W.bodies.filter((b) => chain ? b.kind === 'tnt' : glass ? b.kind === 'glass' : b.kind === 'target').map((b) => [b.x, b.y] as [number, number]); if (!aims.length) return [8, 8]; const fixed = W.bodies.filter((b) => b.fixed), keeps = W.bodies.filter((b) => b.kind === 'keep'); let best: [number, number] = [8, 8], bs = 1e9; const pick = aims[Math.floor(ctx.rand() * Math.min(aims.length, 2))];
    for (let a = 0.25; a < 1.35; a += 0.05) for (let p = 7; p <= 17; p += 0.5) { const S = new Boxes(); for (const f of fixed) S.add({ ...f, o: undefined }); const q = S.add({ kind: 'shot', x: SX, y: SY + 0.3, w: 0.46, h: 0.46, vx: Math.cos(a) * p, vy: Math.sin(a) * p, m: 0.9, bounce: bouncy ? 0.8 : 0.3 }); let md = 1e9; for (let t = 0; t < 150; t++) { S.step(1 / 50); const d = Math.hypot(q.x - pick[0], q.y - pick[1]); if (d < md) md = d; if (glass && keeps.some((k) => Math.hypot(q.x - k.x, q.y - k.y) < 0.6)) { md += 3; break; } if (q.ground && q.y < 0.3 && !bouncy) break; } if (md < bs) { bs = md; best = [Math.cos(a) * p, Math.sin(a) * p]; } }
    const n = ctx.attract ? 0.2 : 0.9; return [best[0] + (ctx.rand() - 0.5) * n, best[1] + (ctx.rand() - 0.5) * n]; };
  return {
    update(dt) {
      fx.update(dt); tm += dt; const inp = ctx.input, ready = !shot && !over && shots > 0 && !nextQ;
      if (ready && !useBot) { if (inp.down) { const dx = inp.startX - inp.x, dy = inp.startY - inp.y, l = Math.hypot(dx, dy); aiming = l > 0.04; const p = clamp(l * 22, 0, 17); ax = dx / (l || 1) * p; ay = dy / (l || 1) * p; } if (inp.justUp && aiming) { fire(ax, ay); aiming = false; } }
      dots.forEach((d, i) => { d.visible = ready && aiming; const t = (i + 1) * 0.09; d.position.set(SX + ax * t, SY + 0.3 + ay * t - 9 * t * t, 0); }); held.visible = ready; held.position.set(SX - (aiming ? ax * 0.05 : 0), SY + 0.3 - (aiming ? ay * 0.05 : 0), 0);
      W.step(dt);
      for (const b of beasts) { b.y = b.y0 + Math.sin(tm * b.s + b.ph) * b.a; b.o.position.set(b.x, b.y, 0); b.o.rotation.y = -0.5; const open = 0.7 + Math.sin(tm * 3 + b.ph) * 0.3; (b.o.children[b.o.children.length - 1] as THREE.Mesh).scale.set(open, open, 0.4); if (shot && Math.hypot(shot.x - b.x, shot.y - b.y) < 0.8) { fed++; ctx.addScore(10 + Math.round(b.s * 6)); ctx.sfx('coin'); fx.burst(b.x, b.y, 0.6, P.sun, 8); scene.remove(shot.o!); W.remove(shot); shot = null; settle(); } }
      for (const b of W.bodies) if (b.o) { b.o.position.set(b.x, b.y, 0); if (!b.fixed && b.kind !== 'shot') b.o.rotation.z = clamp(-b.vx * 0.06, -0.5, 0.5); if (b.kind === 'shot') b.o.rotation.z -= b.vx * dt * 2; if ((Math.abs(b.x) > 12 || b.y < -2) && !b.fixed) kill(b); }
      if (shot) { shotT += dt; const sp = Math.hypot(shot.vx, shot.vy); if (shot.dead || shotT > (bouncy ? 6 : 5) || (shotT > 0.5 && sp < 0.4 && shot.ground)) { if (!shot.dead) { scene.remove(shot.o!); W.remove(shot); } shot = null; nextQ = true; calm = 0; } }
      if (nextQ) { calm += dt; const still = W.bodies.every((b) => b.fixed || Math.hypot(b.vx, b.vy) < 0.5); if ((still && calm > 0.5) || calm > 3) { nextQ = false; settle(); } }
      ctx.info(feed ? `Snacks ${shots}  ·  Fed ${fed}` : `Fort ${Math.min(level + 1, LEVELS)}/${LEVELS}  ·  Shots ${shots}${glass ? `  ·  Statues ${Math.max(lives, 0)}` : ''}`);
      stage.setView({ target: [0.6, 3.4, 0], dir: [0, 0.12, 1], width: 12, height: 9 }); stage.shadowArea(12, 0.6, 0, 0);
    },
    bot(dt) { useBot = true; if (shot || over || nextQ || shots <= 0) return; botT -= dt; if (botT > 0) return; botT = 0.7; const [vx, vy] = plan(); ax = vx; ay = vy; fire(vx, vy); },
  };
}
