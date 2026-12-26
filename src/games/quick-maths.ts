import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { box, cyl, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx, banner, setBanner, shuffle, tile, tileBody } from '../engine/kit';

// Quick Maths.
//  sum-sprint        is the sum right? True or false, as many as you can
//  make-twenty-four  join four numbers with + - x / to make exactly 24
//  scale-balance     add the right weights to level the scale
//  change-counter    count out the exact change
//  number-ninja      slice the number that answers the sum
const tag = (text: string, h: number, x: number, y: number, z: number, parent: THREE.Object3D, color = '#ffffff') => { const b = banner(text, h, color); b.position.set(x, y, z); b.rotation.x = -0.75; parent.add(b); return b; };
const view = (ctx: Ctx, h = 11) => { ctx.stage.setView({ target: [0, 0, 0], dir: [0, 1, 0.7], width: 9.2, height: h }); ctx.stage.shadowArea(12, 0, 0, 0); };
const paint = (t: THREE.Group, color: number) => { const b = tileBody(t); if (!b.userData.own) { b.material = (b.material as THREE.Material).clone(); b.userData.own = true; } (b.material as THREE.MeshStandardMaterial).color.setHex(color); };
const CREAM = 0xf4efe6, ri = (ctx: Ctx, a: number, b: number) => a + Math.floor(ctx.rand() * (b - a + 1));
export default function create(ctx: Ctx): Game { const v = ctx.variant; return v === 'make-twenty-four' ? make24(ctx) : v === 'scale-balance' ? scale(ctx) : v === 'change-counter' ? change(ctx) : v === 'number-ninja' ? ninja(ctx) : sprint(ctx); }

function sprint(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene); scene.add(slab(60, 60, 0x3d5a8a, -0.05)); const board = box(8.4, 0.3, 4, 0x2b3d5f, 0.2); board.position.set(0, 0.1, -1); scene.add(board); const eq = tag('', 1.5, 0, 0.9, -1, scene); let truth = true, time = 45, n = 0, streak = 0, over = false, useBot = false, botT = 0.8;
  const fresh = () => { const lvl = Math.min(3, Math.floor(n / 5)), op = lvl >= 2 && ctx.rand() < 0.4 ? 'x' : ctx.rand() < 0.5 ? '+' : '-'; let a = ri(ctx, 2, 9 + lvl * 8), b = ri(ctx, 2, 9 + lvl * 6); if (op === 'x') { a = ri(ctx, 2, 9); b = ri(ctx, 2, 9); } if (op === '-' && b > a) [a, b] = [b, a]; const real = op === '+' ? a + b : op === '-' ? a - b : a * b; truth = ctx.rand() < 0.5; const shown = truth ? real : real + (ctx.rand() < 0.5 ? -1 : 1) * ri(ctx, 1, op === 'x' ? 6 : 3); setBanner(eq, `${a} ${op} ${b} = ${shown}`); };
  const answer = (v: boolean) => { if (over) return; if (v === truth) { n++; streak++; ctx.addScore(10 + Math.min(10, streak)); ctx.sfx('pop', 1 + Math.min(1, streak * 0.05)); fx.burst(0, 1, -1, P.mint, 6); } else { streak = 0; time -= 3; ctx.sfx('hit'); ctx.stage.shake(0.15, 0.15); ctx.toast('Wrong: 3 seconds lost'); } fresh(); };
  ctx.buttons([{ id: 't', label: 'True' }, { id: 'f', label: 'False' }], (id) => { if (!useBot) answer(id === 't'); }); fresh();
  return {
    update(dt) { fx.update(dt); view(ctx, 9); ctx.info(`Right ${n}  ·  ${Math.max(0, Math.ceil(time))}s`); if (over) return; time -= dt; if (time <= 0) { over = true; ctx.sfx(n ? 'win' : 'lose'); ctx.end({ won: n > 0 ? undefined : false, note: `${n} sums judged correctly.` }); return; } if (!useBot) { if (ctx.input.hit('ArrowLeft') || ctx.input.hit('KeyT')) answer(true); if (ctx.input.hit('ArrowRight') || ctx.input.hit('KeyF')) answer(false); } },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = ctx.attract ? 0.7 : 0.9 + ctx.rand() * 0.6; answer(!ctx.attract && ctx.rand() < 0.08 ? !truth : truth); },
  };
}

function make24(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene); scene.add(slab(60, 60, 0x5a3d6a, -0.05)); type Step = [number, string, number]; const apply = (a: number, o: string, b: number) => (o === '+' ? a + b : o === '-' ? a - b : o === 'x' ? a * b : b !== 0 ? a / b : NaN);
  const solve = (nums: number[]): Step[] | null => { if (nums.length === 1) return Math.abs(nums[0] - 24) < 1e-6 ? [] : null; for (let i = 0; i < nums.length; i++) for (let j = 0; j < nums.length; j++) { if (i === j) continue; for (const o of ['+', '-', 'x', '/']) { if ((o === '+' || o === 'x') && i > j) continue; const v = apply(nums[i], o, nums[j]); if (!isFinite(v) || v < 0 || Math.abs(v - Math.round(v)) > 1e-6) continue; const rest = nums.filter((_, k) => k !== i && k !== j); const s = solve([...rest, v]); if (s) return [[nums[i], o, nums[j]], ...s]; } } return null; };
  let start: number[] = [], nums: number[] = [], tiles: THREE.Group[] = [], a = -1, op = '', round = 0, time = 150, over = false, useBot = false, botT = 1, plan: Step[] = []; const TOTAL = 3, POS = [[-2, -2.6], [2, -2.6], [-2, 0.4], [2, 0.4]], hint = tag('', 0.6, 0, 0.5, 2.6, scene, '#e6d3f0'), reset = tile(3, 0.2, 1, 0xb9b4cc, ''); reset.position.set(0, 0, 3.9); scene.add(reset); tag('START AGAIN', 0.42, 0, 0.5, 3.95, scene, '#2b2540');
  const draw = () => { tiles.forEach((t) => scene.remove(t)); tiles = nums.map((v, i) => { const t = tile(2.6, 0.35, 2.2, CREAM, String(v)); t.position.set(POS[i][0], 0, POS[i][1]); scene.add(t); return t; }); a = -1; op = ''; };
  const fresh = () => { for (;;) { start = Array.from({ length: 4 }, () => ri(ctx, 1, 9)); if (solve(start)) break; } nums = start.slice(); plan = []; draw(); };
  const tapNum = (i: number) => { if (over || i >= nums.length) return; if (a < 0 || !op) { a = i; ctx.sfx('tap'); return; } if (i === a) return; const v = apply(nums[a], op, nums[i]); if (!isFinite(v) || v < 0 || Math.abs(v - Math.round(v)) > 1e-6) { ctx.sfx('hit', 0.6); ctx.toast('That does not give a whole number'); return; } const keep = nums.filter((_, k) => k !== a && k !== i); nums = [...keep, Math.round(v)]; ctx.sfx('pop'); draw();
    if (nums.length === 1) { if (nums[0] === 24) { ctx.addScore(200); ctx.sfx('coin'); fx.burst(POS[0][0], 0.8, POS[0][1], P.sun, 14); round++; if (round >= TOTAL) { over = true; ctx.addScore(Math.round(time) * 2); ctx.sfx('win'); ctx.end({ won: true, note: 'Three sets made into 24.' }); } else fx.after(0.7, fresh); } else { ctx.sfx('hit'); ctx.toast(`${nums[0]} is not 24: try again`); nums = start.slice(); plan = []; fx.after(0.5, draw); } } };
  const btn = ctx.buttons(['+', '-', 'x', '/'].map((o) => ({ id: o, label: o === '/' ? '÷' : o === 'x' ? '×' : o === '-' ? '−' : '+' })), (id) => { if (!useBot && a >= 0) { op = id; ctx.sfx('tap', 1.3); } }); fresh();
  return {
    update(dt) { fx.update(dt); view(ctx, 11.5); tiles.forEach((t, i) => { paint(t, i === a ? P.sun : CREAM); t.position.y += ((i === a ? 0.3 : 0) - t.position.y) * Math.min(1, dt * 14); }); ['+', '-', 'x', '/'].forEach((o) => btn.set(o, { active: op === o, disabled: a < 0 })); setBanner(hint, a < 0 ? 'Tap a number' : !op ? 'Now pick + − × ÷' : 'Tap the second number', '#e6d3f0'); ctx.info(`Make 24  ·  Set ${Math.min(TOTAL, round + 1)}/${TOTAL}  ·  ${Math.max(0, Math.ceil(time))}s`); if (over) return; time -= dt; if (time <= 0) { over = true; ctx.sfx(round ? 'win' : 'lose'); ctx.end({ won: round ? undefined : false, note: `${round} of ${TOTAL} sets solved.` }); return; } if (useBot) return;
      if (ctx.input.tap) { const g = ctx.input.ground(0.3); if (!g) return; if (g.z > 3.2 && Math.abs(g.x) < 1.8) { nums = start.slice(); draw(); ctx.sfx('whoosh'); return; } const i = tiles.findIndex((t) => Math.abs(t.position.x - g.x) < 1.4 && Math.abs(t.position.z - g.z) < 1.2); if (i >= 0) tapNum(i); } },
    bot(dt) { useBot = true; if (over || nums.length < 2) return; botT -= dt; if (botT > 0) return; botT = ctx.attract ? 0.6 : 1.1; if (!plan.length) plan = solve(nums) ?? []; if (!plan.length) { nums = start.slice(); draw(); return; } const [x, o, y] = plan[0]; if (a < 0) { a = nums.indexOf(x); return; } if (!op) { op = o; return; } const j = nums.findIndex((v, k) => v === y && k !== a); plan.shift(); tapNum(j); },
  };
}

function scale(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene); scene.add(slab(60, 60, 0x4a6a5a, -0.05)); const post = cyl(0.15, 0.25, 2.2, 0x7a5a3a, 8), beam = new THREE.Group(), bar = box(6.6, 0.2, 0.3, 0x9a6b3f, 0.08), panL = cyl(1, 0.85, 0.2, 0xd9c7a8, 14), panR = cyl(1, 0.85, 0.2, 0xd9c7a8, 14); post.position.set(0, 1.1, -2.6); panL.position.set(-3, -0.5, 0); panR.position.set(3, -0.5, 0); beam.add(bar, panL, panR); beam.position.set(0, 2.2, -2.6); scene.add(post, beam); const lt = tag('', 1.1, -3, 2.6, -1.2, scene), rt = tag('', 1.1, 3, 2.6, -1.2, scene, '#ffe08a');
  let L = 0, base = 0, ws: { v: number; on: boolean; t: THREE.Group }[] = [], round = 0, time = 80, lock = 0, over = false, useBot = false, botT = 0.9, plan: number[] = []; const TOTAL = 8, sum = () => base + ws.reduce((a, w) => a + (w.on ? w.v : 0), 0);
  const fresh = () => { ws.forEach((w) => scene.remove(w.t)); const n = 4 + Math.min(2, Math.floor(round / 3)), vals = shuffle(Array.from({ length: n }, (_, i) => ri(ctx, 1 + i, 4 + i * 3)), ctx.rand), pick = vals.filter(() => ctx.rand() < 0.5); if (pick.length < 2) pick.push(...vals.slice(0, 2).filter((v) => !pick.includes(v))); base = ri(ctx, 0, 6); L = base + pick.reduce((a, b) => a + b, 0); ws = vals.map((v, i) => { const t = tile(1.3, 0.5, 1.3, P.sky, String(v), '#ffffff'); t.position.set((i - (n - 1) / 2) * 1.5, 0, 2.6); scene.add(t); return { v, on: false, t }; }); plan = []; };
  const toggle = (i: number) => { if (over || lock > 0 || !ws[i]) return; ws[i].on = !ws[i].on; ctx.sfx('tap', ws[i].on ? 1.3 : 0.9); if (sum() === L) { lock = 0.8; ctx.addScore(100); ctx.sfx('coin'); fx.burst(3, 2, -2.6, P.sun, 12); round++; fx.after(0.8, () => { if (round >= TOTAL) { over = true; ctx.addScore(Math.round(time) * 3); ctx.sfx('win'); ctx.end({ won: true, note: 'Eight scales levelled.' }); } else fresh(); }); } };
  fresh();
  return {
    update(dt) { fx.update(dt); lock -= dt; view(ctx, 11); const diff = Math.max(-1, Math.min(1, (sum() - L) / 8)); beam.rotation.z += (-diff * 0.2 - beam.rotation.z) * Math.min(1, dt * 6); ws.forEach((w) => { paint(w.t, w.on ? P.sun : P.sky); w.t.position.y += ((w.on ? 0.5 : 0) - w.t.position.y) * Math.min(1, dt * 12); }); setBanner(lt, String(L)); setBanner(rt, String(sum()), sum() === L ? '#9fd9ae' : '#ffe08a'); ctx.info(`Scale ${Math.min(TOTAL, round + 1)}/${TOTAL}  ·  ${Math.max(0, Math.ceil(time))}s`); if (over) return; time -= dt; if (time <= 0) { over = true; ctx.sfx(round ? 'win' : 'lose'); ctx.end({ won: round ? undefined : false, note: `${round} of ${TOTAL} scales levelled.` }); return; }
      if (!useBot && ctx.input.tap) { const g = ctx.input.ground(0.4); if (g && g.z > 1.4) { const i = ws.findIndex((w) => Math.abs(w.t.position.x - g.x) < 0.75); if (i >= 0) toggle(i); } } },
    bot(dt) { useBot = true; if (over || lock > 0) return; botT -= dt; if (botT > 0) return; botT = ctx.attract ? 0.45 : 0.8; if (!plan.length) { for (let m = 0; m < 1 << ws.length; m++) { let s = base; ws.forEach((w, i) => { if (m & (1 << i)) s += w.v; }); if (s === L) { ws.forEach((w, i) => { if (!!(m & (1 << i)) !== w.on) plan.push(i); }); break; } } } if (plan.length) toggle(plan.shift()!); },
  };
}

function change(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene); scene.add(slab(60, 60, 0x6a5a3d, -0.05)); const COINS = [100, 50, 20, 10, 5], fmt = (v: number) => (v / 100).toFixed(2), till = box(8.4, 0.3, 3, 0x3d3550, 0.2); till.position.set(0, 0.1, -2.6); scene.add(till); const top = tag('', 0.75, 0, 0.8, -3.2, scene), mid = tag('', 1.2, 0, 0.8, -1.9, scene, '#ffe08a'), got = tag('', 0.9, 0, 0.6, 0, scene, '#9fd9ae');
  COINS.forEach((v, i) => { const t = new THREE.Group(), c = cyl(0.78, 0.78, 0.2, v >= 100 ? P.sun : v >= 20 ? 0xcfd6dd : 0xc0703f, 16); c.position.y = 0.1; t.add(c); const l = tag(v >= 100 ? '1.00' : String(v), 0.5, 0, 0, 0.05, t, '#2b2540'); l.position.y = 0.5; t.position.set((i - 2) * 1.75, 0, 2.2); scene.add(t); }); const clearT = tile(2.6, 0.2, 0.9, 0xb9b4cc, ''); clearT.position.set(0, 0, 3.9); scene.add(clearT); tag('TAKE BACK', 0.42, 0, 0.5, 3.95, scene, '#2b2540');
  let due = 0, given = 0, n = 0, time = 80, slips = 0, over = false, useBot = false, botT = 0.9; const TOTAL = 8, fresh = () => { const paid = [200, 500, 1000][Math.min(2, Math.floor(n / 3))], cost = ri(ctx, 4, paid / 5 - 4) * 5; due = paid - cost; given = 0; setBanner(top, `Cost ${fmt(cost)}   Paid ${fmt(paid)}`); };
  const give = (v: number) => { if (over) return; given += v; ctx.sfx('coin', 0.8 + v / 200); if (given === due) { n++; ctx.addScore(100); ctx.sfx('pop'); fx.burst(0, 1, 0, P.sun, 12); if (n >= TOTAL) { over = true; ctx.addScore(Math.round(time) * 3); ctx.sfx('win'); ctx.end({ won: true, note: `Eight customers served with ${slips} slips.` }); } else fresh(); } else if (given > due) { slips++; time -= 3; given = 0; ctx.sfx('hit'); ctx.stage.shake(0.15, 0.15); ctx.toast('Too much: start that one again'); } };
  fresh();
  return {
    update(dt) { fx.update(dt); view(ctx, 11.5); setBanner(mid, `Change due ${fmt(due)}`, '#ffe08a'); setBanner(got, `Given ${fmt(given)}`, '#9fd9ae'); ctx.info(`Customer ${Math.min(TOTAL, n + 1)}/${TOTAL}  ·  ${Math.max(0, Math.ceil(time))}s`); if (over) return; time -= dt; if (time <= 0) { over = true; ctx.sfx(n ? 'win' : 'lose'); ctx.end({ won: n ? undefined : false, note: `${n} of ${TOTAL} customers served.` }); return; }
      if (!useBot && ctx.input.tap) { const g = ctx.input.ground(0.3); if (!g) return; if (g.z > 3.3 && Math.abs(g.x) < 1.6) { given = 0; ctx.sfx('whoosh'); return; } if (Math.abs(g.z - 2.2) < 1) { const i = Math.round(g.x / 1.75 + 2); if (i >= 0 && i < 5) give(COINS[i]); } } },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = ctx.attract ? 0.35 : 0.6; const rest = due - given, c = COINS.find((v) => v <= rest)!; give(!ctx.attract && ctx.rand() < 0.03 ? 100 : c); },
  };
}

function ninja(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene); scene.add(slab(60, 60, 0x2f3a4f, -0.05)); const q = tag('', 1.3, 0, 0.8, -5, scene, '#ffe08a'); interface Fl { v: number; x: number; z: number; vx: number; vz: number; t: THREE.Group } let fl: Fl[] = [], ans = 0, spawn = 0.6, time = 60, lives = 3, n = 0, over = false, useBot = false, botT = 0.5, sent = false;
  const fresh = () => { const op = ctx.rand() < 0.35 && n > 3 ? 'x' : ctx.rand() < 0.5 ? '+' : '-'; let a = ri(ctx, 3, 12 + n), b = ri(ctx, 2, 9); if (op === 'x') { a = ri(ctx, 2, 9); } if (op === '-' && b > a) [a, b] = [b, a]; ans = op === '+' ? a + b : op === '-' ? a - b : a * b; setBanner(q, `${a} ${op === 'x' ? '×' : op === '-' ? '−' : '+'} ${b}`, '#ffe08a'); sent = false; };
  const toss = () => { const right = !sent && (ctx.rand() < 0.4 || fl.length >= 2); const v = right ? ans : Math.max(0, ans + (ctx.rand() < 0.5 ? -1 : 1) * ri(ctx, 1, 6)); if (v === ans) sent = true; const x = (ctx.rand() - 0.5) * 6, t = tile(1.4, 0.4, 1.4, [P.coral, P.sky, P.mint, P.grape][Math.floor(ctx.rand() * 4)], String(v), '#ffffff'); scene.add(t); fl.push({ v, x, z: 5.6, vx: -x * 0.12 + (ctx.rand() - 0.5), vz: -(7.6 + ctx.rand() * 1.6), t }); };
  const slice = (f: Fl) => { if (over) return; fx.burst(f.x, 0.6, f.z, P.white, 10); scene.remove(f.t); fl.splice(fl.indexOf(f), 1); if (f.v === ans) { n++; ctx.addScore(20 + Math.min(20, n)); ctx.sfx('pop'); fresh(); } else { lives--; ctx.sfx('hit'); ctx.stage.shake(0.2, 0.2); if (lives <= 0) { over = true; ctx.sfx('lose'); ctx.end({ won: ctx.score > 0 ? undefined : false, note: `${n} right answers sliced.` }); } } };
  fresh();
  return {
    update(dt) { fx.update(dt); ctx.stage.setView({ target: [0, 0, 0], dir: [0, 1, 0.6], width: 9.2, height: 13 }); ctx.stage.shadowArea(12, 0, 0, 0); ctx.info(`Right ${n}  ·  Lives ${Math.max(0, lives)}  ·  ${Math.max(0, Math.ceil(time))}s`); if (over) return; time -= dt; if (time <= 0) { over = true; ctx.sfx(n ? 'win' : 'lose'); ctx.end({ won: n ? undefined : false, note: `${n} right answers sliced.` }); return; }
      spawn -= dt; if (spawn <= 0) { spawn = Math.max(0.5, 0.95 - n * 0.015); toss(); } for (const f of fl.slice()) { f.vz += 6.2 * dt; f.x += f.vx * dt; f.z += f.vz * dt; f.t.position.set(f.x, 0.3, f.z); if (f.z > 6.5 && f.vz > 0) { scene.remove(f.t); fl.splice(fl.indexOf(f), 1); if (f.v === ans) sent = false; } }
      if (!useBot && (ctx.input.down || ctx.input.tap)) { const g = ctx.input.ground(0.4); if (g) { const f = fl.find((k) => Math.hypot(k.x - g.x, k.z - g.z) < 0.95); if (f && (ctx.input.tap || ctx.input.justDown || Math.hypot(ctx.input.x - ctx.input.startX, ctx.input.y - ctx.input.startY) > 0.05)) slice(f); } } },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = ctx.attract ? 0.25 : 0.45; const f = fl.find((k) => k.v === ans && k.z < 4.5); if (f) slice(f); else if (!ctx.attract && ctx.rand() < 0.02 && fl[0]) slice(fl[0]); },
  };
}
