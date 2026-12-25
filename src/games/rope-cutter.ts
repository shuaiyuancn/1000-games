import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx } from '../engine/kit';

// Rope Cutter. Tap or swipe across a rope to cut it, so the snack falls into the frog's mouth.
//  snack-drop    one or two ropes and a hungry frog
//  balloon-rope  a balloon lifts the snack: cut the rope to rise, tap the balloon to drop
//  pendulum-cut  the snack is already swinging: cut at the right moment
//  twin-drop     two snacks and two frogs
//  elastic-drop  stretchy ropes fling the snack when one is cut
interface C { x: number; y: number; vx: number; vy: number; bal: boolean; fed: boolean; lost: boolean }
interface Rp { ax: number; ay: number; len: number; c: number; alive: boolean }
interface St { cs: C[]; rs: Rp[]; frogs: { x: number; y: number; full: boolean }[]; elastic: boolean }
type Act = { t: number; kind: 'cut' | 'pop'; i: number };
const DT = 1 / 60;
function step(s: St): void {
  for (const c of s.cs) { if (c.fed || c.lost) continue; c.vy += (c.bal ? 5 : -14) * DT; if (c.bal) { c.vx *= 0.985; c.vy *= 0.985; }
    if (s.elastic) for (const r of s.rs) { if (!r.alive || s.cs[r.c] !== c) continue; const dx = r.ax - c.x, dy = r.ay - c.y, d = Math.hypot(dx, dy); if (d > r.len) { const f = (d - r.len) * 38; c.vx += dx / d * f * DT; c.vy += dy / d * f * DT; } c.vx *= 0.996; c.vy *= 0.996; }
    c.x += c.vx * DT; c.y += c.vy * DT;
    if (!s.elastic) for (const r of s.rs) { if (!r.alive || s.cs[r.c] !== c) continue; const dx = c.x - r.ax, dy = c.y - r.ay, d = Math.hypot(dx, dy); if (d > r.len) { const nx = dx / d, ny = dy / d; c.x = r.ax + nx * r.len; c.y = r.ay + ny * r.len; const vn = c.vx * nx + c.vy * ny; if (vn > 0) { c.vx -= vn * nx; c.vy -= vn * ny; } } }
    for (const f of s.frogs) if (!f.full && Math.hypot(c.x - f.x, c.y - f.y) < 0.7) { c.fed = true; f.full = true; }
    if (c.y < -0.6 || Math.abs(c.x) > 5 || c.y > 11.5) c.lost = true; }
}
const clone = (s: St): St => ({ cs: s.cs.map((c) => ({ ...c })), rs: s.rs.map((r) => ({ ...r })), frogs: s.frogs.map((f) => ({ ...f })), elastic: s.elastic });
const acts = (s: St): Act[] => [...s.rs.map((r, i) => ({ t: 0, kind: 'cut' as const, i, ok: r.alive })).filter((a) => a.ok), ...s.cs.map((c, i) => ({ t: 0, kind: 'pop' as const, i, ok: c.bal && !c.fed && !c.lost })).filter((a) => a.ok)];
const apply = (s: St, a: Act) => { if (a.kind === 'cut') s.rs[a.i].alive = false; else s.cs[a.i].bal = false; };
// Search for up to `depth` well-timed cuts that feed every frog.
function solve(s0: St, depth: number, t0 = 0): Act[] | null {
  const s = clone(s0);
  for (let k = 0; k < 190; k++) { if (s.cs.every((c) => c.fed)) return []; if (s.cs.some((c) => c.lost)) return null;
    if (depth > 0 && k % 6 === 0) for (const a of acts(s)) { const q = clone(s); apply(q, a); const r = solve(q, depth - 1, t0 + k * DT); if (r) return [{ ...a, t: t0 + k * DT }, ...r]; }
    step(s); }
  return null;
}
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx, V = ctx.variant, balloon = V === 'balloon-rope', pend = V === 'pendulum-cut', twin = V === 'twin-drop', elastic = V === 'elastic-drop', fx = new Fx(scene), LEVELS = 6, R = ctx.rand;
  scene.add(slab(40, 40, 0x7ccf8a, 0)); const back = box(11, 12, 0.3, 0xfff4dc, 0.1); back.position.set(0, 5.4, -1.2); back.receiveShadow = true; scene.add(back);
  const g = new THREE.Group(); scene.add(g);
  let st: St, plan: Act[] = [], level = 0, lives = 3, over = false, tm = 0, lt = 0, useBot = false, hold = 0.6, stars: { x: number; y: number; o: THREE.Object3D; got: boolean }[] = [], got = 0, botLag = 0, bi = 0;
  let cm: THREE.Object3D[] = [], rm: THREE.Mesh[] = [], bm: THREE.Object3D[] = [], fm: THREE.Group[] = [];
  const gen = (): St => { for (let tries = 0; tries < 60; tries++) { const n = twin ? 2 : 1, s: St = { cs: [], rs: [], frogs: [], elastic };
      for (let i = 0; i < n; i++) { const ox = twin ? (i ? 2.1 : -2.1) : 0, span = twin ? 1.4 : 3.2, fy = balloon && R() < 0.6 ? 7 + R() * 1.5 : 0.6; s.frogs.push({ x: ox + (R() - 0.5) * 2 * span * (twin ? 0.9 : 1), y: fy, full: false });
        const cx = ox + (R() - 0.5) * span * 1.2, cy = balloon ? 2.5 + R() * 2 : 5.2 + R() * 2; const c: C = { x: cx, y: cy, vx: 0, vy: 0, bal: balloon, fed: false, lost: false }; s.cs.push(c);
        const nr = twin || pend ? 1 : balloon ? 1 + (level > 2 ? 1 : 0) : elastic ? 2 : 1 + (level > 0 ? 1 : 0);
        for (let r = 0; r < nr; r++) { const ax = balloon ? cx + (R() - 0.5) * 4 : ox + (r ? 1 : -1) * (nr > 1 ? 1 + R() * 2 : (R() - 0.5) * 3) * (twin ? 0.5 : 1), ay = balloon ? 0.3 : 8.6 + R() * 0.8, d = Math.hypot(ax - cx, ay - cy); s.rs.push({ ax, ay, len: elastic ? d * 0.55 : d, c: i, alive: true }); }
        if (pend || twin) { const r = s.rs[s.rs.length - 1]; c.x = r.ax + Math.sin(0.9 + R() * 0.3) * r.len * (R() < 0.5 ? 1 : -1); c.y = r.ay - Math.cos(1) * r.len; } }
      if (s.frogs.some((f, i) => Math.abs(f.x - s.cs[i].x) < (pend || twin ? 0.4 : 0.9) && !balloon)) continue; if (twin && Math.abs(s.frogs[0].x - s.frogs[1].x) < 1.6) continue;
      const still = clone(s); let ok = true; for (let k = 0; k < 200; k++) { step(still); if (still.cs.some((c) => c.fed || c.lost)) { ok = false; break; } } if (!ok) continue;
      const p = solve(s, 1) ?? solve(s, 2); if (p && p.length) { plan = p; return s; } }
    plan = [{ t: 0.5, kind: 'cut', i: 0 }]; return { cs: [{ x: 0, y: 6, vx: 0, vy: 0, bal: false, fed: false, lost: false }], rs: [{ ax: 0, ay: 9, len: 3, c: 0, alive: true }], frogs: [{ x: 0, y: 0.6, full: false }], elastic: false }; };
  let fresh: St;
  const show = () => { g.clear(); cm = []; rm = []; bm = []; fm = []; stars = []; st = clone(fresh); lt = 0; bi = 0; hold = 0.5; botLag = ctx.attract ? 0 : (R() - 0.35) * 0.2;
    for (const f of st.frogs) { const o = new THREE.Group(), b = ball(0.6, 0x4fb96a, 1), m = ball(0.36, P.ink, 1); m.position.set(0, 0.12, 0.38); m.scale.set(1, 0.6, 0.5); for (const s of [-1, 1]) { const e = ball(0.17, P.white, 0), p = ball(0.08, P.ink, 0); e.position.set(s * 0.28, 0.52, 0.2); p.position.set(s * 0.28, 0.55, 0.33); o.add(e, p); } o.add(b, m); o.position.set(f.x, f.y, 0); if (f.y > 2) { const l = box(1.6, 0.25, 1, P.wood, 0.05); l.position.y = -0.7; o.add(l); } g.add(o); fm.push(o); }
    for (const c of st.cs) { const o = new THREE.Group(), s = ball(0.32, ctx.colors[0], 1), w1 = cone(0.16, 0.3, ctx.colors[0], 5), w2 = cone(0.16, 0.3, ctx.colors[0], 5); w1.rotation.z = Math.PI / 2; w1.position.x = -0.42; w2.rotation.z = -Math.PI / 2; w2.position.x = 0.42; o.add(s, w1, w2); g.add(o); cm.push(o); const b = ball(0.5, mat(P.sky, { opacity: 0.85 }), 1); b.visible = c.bal; g.add(b); bm.push(b); }
    for (const r of st.rs) { const m = box(1, 0.07, 0.07, elastic ? P.rose : P.bark, 0.02); m.castShadow = false; g.add(m); rm.push(m); const pin = ball(0.14, P.ink, 0); pin.position.set(r.ax, r.ay, 0); g.add(pin); }
    // Stars sit along the path of the known solution.
    const sim = clone(fresh); let k = 0, pi = 0; const pts: [number, number][] = []; while (k < 400 && !sim.cs.every((c) => c.fed)) { while (pi < plan.length && plan[pi].t <= k * DT) apply(sim, plan[pi++]); step(sim); if (pi > 0 && k % 5 === 0) pts.push([sim.cs[0].x, sim.cs[0].y]); k++; }
    for (const f of [0.35, 0.7]) { const p = pts[Math.floor(pts.length * f)]; if (!p) continue; const o = cone(0.25, 0.12, P.sun, 5); o.rotation.x = Math.PI / 2; o.position.set(p[0], p[1], 0); g.add(o); stars.push({ x: p[0], y: p[1], o, got: false }); } };
  const next = () => { fresh = gen(); show(); }; next();
  const pt = new THREE.Vector3(); let px = 0, py = 0;
  const cut = (i: number) => { if (!st.rs[i].alive) return; st.rs[i].alive = false; ctx.sfx('whoosh', 1.4); }, pop = (i: number) => { if (!st.cs[i].bal) return; st.cs[i].bal = false; ctx.sfx('pop'); fx.burst(st.cs[i].x, st.cs[i].y + 0.9, 0, P.sky, 8); };
  const seg = (qx: number, qy: number, ax: number, ay: number, bx: number, by: number) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((qx - ax) * dx + (qy - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(qx - ax - dx * t, qy - ay - dy * t); };
  return {
    update(dt) {
      fx.update(dt); tm += dt; const inp = ctx.input;
      stage.setView({ target: [0, 4.9, 0], dir: [0, 0.06, 1], width: 9.4, height: 11.5 }); stage.shadowArea(12, 0, 0, 0);
      if (over) return; hold -= dt;
      if (hold <= 0) { lt += DT;
        if (!useBot && inp.down && inp.wall(0, pt)) { const moved = inp.justDown ? 0 : Math.hypot(pt.x - px, pt.y - py); const n = Math.max(1, Math.ceil(moved / 0.2)); for (let k = 1; k <= n; k++) { const qx = inp.justDown ? pt.x : px + (pt.x - px) * k / n, qy = inp.justDown ? pt.y : py + (pt.y - py) * k / n; st.cs.forEach((c, i) => { if (c.bal && inp.justDown && Math.hypot(qx - c.x, qy - c.y - 0.95) < 0.65) pop(i); }); st.rs.forEach((r, i) => { const c = st.cs[r.c]; if (r.alive && seg(qx, qy, r.ax, r.ay, c.x, c.y) < (inp.justDown ? 0.4 : 0.2) && Math.hypot(qx - c.x, qy - c.y) > 0.45) cut(i); }); } px = pt.x; py = pt.y; }
        const fedBefore = st.cs.filter((c) => c.fed).length; step(st); const fedNow = st.cs.filter((c) => c.fed).length; if (fedNow > fedBefore) { ctx.sfx('coin'); ctx.addScore(10); }
        for (const s of stars) if (!s.got && st.cs.some((c) => Math.hypot(c.x - s.x, c.y - s.y) < 0.6)) { s.got = true; s.o.visible = false; got++; ctx.addScore(5); ctx.sfx('blip', 1.5); }
        if (st.cs.every((c) => c.fed)) { level++; ctx.sfx('win'); if (level >= LEVELS) { over = true; ctx.end({ won: true, note: `All six snacks delivered with ${got} stars.` }); return; } ctx.toast(`Level ${level + 1}`); next(); }
        else if (st.cs.some((c) => c.lost)) { lives--; ctx.sfx('lose'); ctx.buzz(50); if (lives <= 0) { over = true; ctx.end({ won: level >= 3, note: `The snack got away on level ${level + 1}.` }); return; } ctx.toast(`Try again: ${lives} left`); show(); } }
      st.cs.forEach((c, i) => { cm[i].visible = !c.fed; cm[i].position.set(c.x, c.y, 0); bm[i].visible = c.bal && !c.fed; bm[i].position.set(c.x, c.y + 0.95, 0); });
      st.rs.forEach((r, i) => { const c = st.cs[r.c], m = rm[i]; m.visible = r.alive; const dx = c.x - r.ax, dy = c.y - r.ay, d = Math.hypot(dx, dy); m.position.set(r.ax + dx / 2, r.ay + dy / 2, -0.05); m.scale.x = d; m.rotation.z = Math.atan2(dy, dx); });
      st.frogs.forEach((f, i) => { fm[i].scale.setScalar(f.full ? 1.15 : 1 + Math.sin(tm * 4 + i) * 0.03); }); for (const s of stars) s.o.rotation.z += dt * 2;
      ctx.info(`Level ${Math.min(level + 1, LEVELS)}/${LEVELS}  ·  Tries ${lives}  ·  Stars ${got}`);
    },
    bot() { useBot = true; if (over || hold > 0) return; while (bi < plan.length && lt + DT / 2 >= plan[bi].t + botLag) { const a = plan[bi++]; if (a.kind === 'cut') cut(a.i); else pop(a.i); } },
  };
}
