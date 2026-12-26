import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, cyl, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx, Grid, person } from '../engine/kit';

// Light Beam. Puzzles made of light.
//  mirror-temple  tap mirrors to turn them until the beam lights every crystal
//  prism-temple   two coloured beams: purple crystals need both
//  light-switch   a tap flips a lamp and its neighbours: switch them all off
//  shadow-shape   turn the block until its shadow matches the target
//  beam-stealth   step across the hall between the flickering beams
export default function create(ctx: Ctx): Game { const V = ctx.variant; return V === 'light-switch' ? lights(ctx) : V === 'shadow-shape' ? shadow(ctx) : V === 'beam-stealth' ? stealth(ctx) : mirrors(ctx); }
function mirrors(ctx: Ctx): Game {
  const { scene } = ctx, prism = ctx.variant === 'prism-temple', N = 7, grid = new Grid(N, N, 1.25), fx = new Fx(scene), g = new THREE.Group(), bg = new THREE.Group(), LEVELS = 4, S = grid.cell; scene.add(g, bg); grid.floor(scene, 0x3b3350, 0x443a5c);
  const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0], turn = (d: number, m: number) => (m === 0 ? [1, 0, 3, 2][d] : [3, 2, 1, 0][d]), BC = [0, P.coral, P.sky, P.grape];
  interface Src { c: number; d: number; bit: number } let mir = new Map<number, number>(), want = new Map<number, number>(), srcs: Src[] = [], crys = new Map<number, number>(), mm = new Map<number, THREE.Object3D>(), cm = new Map<number, THREE.Mesh>(), round = 0, over = false, wait = 0, moves = 0, useBot = false, botT = 0.8;
  const trace = (s: Src, m: Map<number, number>, each: (c: number, d: number) => void) => { let c = s.c, d = s.d; for (let k = 0; k < 120; k++) { if (m.has(c)) d = turn(d, m.get(c)!); each(c, d); const x = c % N + DX[d], y = Math.floor(c / N) + DY[d]; if (x < 0 || y < 0 || x >= N || y >= N) return; c = x + y * N; } };
  const build = () => { for (;;) { mir = new Map(); srcs = []; const paths: number[][] = []; let ok = true; for (let b = 0; b < (prism ? 2 : 1) && ok; b++) { ok = false; for (let t = 0; t < 60 && !ok; t++) { const side = Math.floor(ctx.rand() * 4), k = 1 + Math.floor(ctx.rand() * (N - 2)), c = side === 0 ? k + (N - 1) * N : side === 1 ? k * N : side === 2 ? k : k * N + N - 1, s: Src = { c, d: side, bit: 1 << b }, trial = new Map(mir), path: number[] = []; let at = c, d = side, fine = !paths.some((p) => p.includes(c)) && !mir.has(c), turns = 0; for (let n = 0; n < 40 && fine; n++) { if (path.includes(at) && trial.has(at)) { fine = false; break; } if (trial.has(at)) { if (b === 1) { fine = false; break; } d = turn(d, trial.get(at)!); } else if (n > 0 && !path.includes(at) && !paths.some((p) => p.includes(at)) && ctx.rand() < 0.32) { const o = ctx.rand() < 0.5 ? 0 : 1; trial.set(at, o); d = turn(d, o); turns++; } path.push(at); const x = at % N + DX[d], y = Math.floor(at / N) + DY[d]; if (x < 0 || y < 0 || x >= N || y >= N) break; at = x + y * N; } if (fine && turns >= 2 + Math.min(round, 2) && path.length >= 9) { let same = true; const chk: number[] = []; trace(s, trial, (q) => chk.push(q)); same = chk.join() === path.join(); if (same) { mir = trial; srcs.push(s); paths.push(path); ok = true; } } } }
      if (!ok) continue; if (prism) { const p0: number[] = []; trace(srcs[0], mir, (q) => p0.push(q)); if (p0.join() !== paths[0].join()) continue; }
      crys = new Map(); const hit = new Map<number, number>(); paths.forEach((p, b) => p.forEach((c) => { if (!mir.has(c) && !srcs.some((s) => s.c === c)) hit.set(c, (hit.get(c) ?? 0) | (1 << b)); })); const by = (bits: number) => [...hit].filter(([, v]) => v === bits).map(([c]) => c).sort(() => ctx.rand() - 0.5); for (const c of by(1).slice(0, prism ? 2 : 3)) crys.set(c, 1); if (prism) { for (const c of by(2).slice(0, 2)) crys.set(c, 2); for (const c of by(3).slice(0, 1)) crys.set(c, 3); if (![...crys.values()].includes(2)) continue; } if (crys.size < 3) continue;
      want = new Map(mir); for (let k = 0; k < 2 + round; k++) { const c = Math.floor(ctx.rand() * N * N); if (!hit.has(c) && !mir.has(c) && !srcs.some((s) => s.c === c)) mir.set(c, ctx.rand() < 0.5 ? 0 : 1); } for (const c of want.keys()) if (ctx.rand() < 0.6) mir.set(c, 1 - want.get(c)!); if ([...want].every(([c, o]) => mir.get(c) === o)) mir.set([...want.keys()][0], 1 - [...want.values()][0]); break; }
    g.clear(); mm = new Map(); cm = new Map(); moves = 0; for (const [c] of mir) { const p = new THREE.Group(), m = box(S * 1.1, 0.7, 0.1, 0xcfe8ff, 0.03); m.position.y = 0.4; p.add(m); p.position.set(grid.x(c % N), 0, grid.z(Math.floor(c / N))); g.add(p); mm.set(c, p); }
    for (const [c, bits] of crys) { const m = cone(0.3, 0.8, mat(BC[bits]).clone(), 5); m.position.set(grid.x(c % N), 0.45, grid.z(Math.floor(c / N))); g.add(m); cm.set(c, m); } for (const s of srcs) { const m = cyl(0.3, 0.3, 0.5, BC[s.bit], 8); m.position.set(grid.x(s.c % N) - DX[s.d] * S * 0.8, 0.25, grid.z(Math.floor(s.c / N)) - DY[s.d] * S * 0.8); g.add(m); } redraw(); };
  const redraw = () => { bg.clear(); const got = new Map<number, number>(); for (const s of srcs) { let pc = -1; trace(s, mir, (c, d) => { got.set(c, (got.get(c) ?? 0) | s.bit); const horiz = d % 2 === 1, seg = box(horiz ? S : 0.1, 0.1, horiz ? 0.1 : S, mat(BC[s.bit], { emissive: BC[s.bit] }), 0); seg.castShadow = false; seg.position.set(grid.x(c % N) + DX[d] * S / 2, 0.42 + s.bit * 0.03, grid.z(Math.floor(c / N)) + DY[d] * S / 2); bg.add(seg); if (pc < 0) { const first = box(horiz ? S * 0.7 : 0.1, 0.1, horiz ? 0.1 : S * 0.7, mat(BC[s.bit], { emissive: BC[s.bit] }), 0); first.castShadow = false; first.position.set(grid.x(c % N) - DX[s.d] * S * 0.4, 0.42 + s.bit * 0.03, grid.z(Math.floor(c / N)) - DY[s.d] * S * 0.4); bg.add(first); } pc = c; }); }
    let lit = 0; for (const [c, bits] of crys) { const on = got.get(c) === bits; if (on) lit++; const m = cm.get(c)!.material as THREE.MeshStandardMaterial; m.emissive.setHex(on ? BC[bits] : 0); m.emissiveIntensity = on ? 0.9 : 0; cm.get(c)!.scale.setScalar(on ? 1.25 : 1); } for (const [c, o] of mir) mm.get(c)!.rotation.y = o === 0 ? Math.PI / 4 : -Math.PI / 4; return lit; };
  const flip = (c: number) => { if (!mir.has(c) || over || wait > 0) return; mir.set(c, 1 - mir.get(c)!); moves++; ctx.sfx('tap'); if (redraw() === crys.size) { ctx.addScore(Math.max(20, 60 - moves * 2)); ctx.sfx('win'); wait = 1.2; } };
  build();
  return {
    update(dt) {
      fx.update(dt); const inp = ctx.input; grid.view(ctx, 0.45, 2.4, 5);
      if (over) return; if (wait > 0) { wait -= dt; if (wait <= 0) { round++; if (round >= LEVELS) { over = true; ctx.end({ won: true, note: 'Four temples lit.' }); return; } ctx.toast(`Temple ${round + 1}`); build(); } return; }
      if (!useBot && inp.tap) { const c = grid.pick(inp, 0.3); if (c) flip(c.c + c.r * N); }
      ctx.info(`Temple ${round + 1}/${LEVELS}  ·  Turns ${moves}`);
    },
    bot(dt) { useBot = true; if (over || wait > 0) return; botT -= dt; if (botT > 0) return; botT = 0.35; const bad = [...want].find(([c, o]) => mir.get(c) !== o); if (bad) flip(bad[0]); },
  };
}
function lights(ctx: Ctx): Game {
  const { scene } = ctx, N = 5, grid = new Grid(N, N, 1.7), fx = new Fx(scene), LEVELS = 4; const base = box(N * 1.7 + 0.4, 0.3, N * 1.7 + 0.4, P.ink, 0.08); base.position.y = -0.2; scene.add(base);
  let on: boolean[] = Array(N * N).fill(false), plan = new Set<number>(), round = 0, moves = 0, over = false, wait = 0, useBot = false, botT = 0.8;
  const lamps = on.map((_, i) => { const m = box(1.5, 0.3, 1.5, mat(P.slate).clone(), 0.12); m.position.set(grid.x(i % N), 0.1, grid.z(Math.floor(i / N))); scene.add(m); return m; });
  const paint = () => lamps.forEach((m, i) => { const q = m.material as THREE.MeshStandardMaterial; q.color.setHex(on[i] ? P.sun : 0x4a5568); q.emissive.setHex(on[i] ? 0xffc93c : 0); q.emissiveIntensity = on[i] ? 0.7 : 0; m.position.y = on[i] ? 0.2 : 0.1; });
  const press = (i: number, quiet = false) => { for (const j of [i, i - 1, i + 1, i - N, i + N]) if (j >= 0 && j < N * N && (j === i || Math.abs(j % N - i % N) + Math.abs(Math.floor(j / N) - Math.floor(i / N)) === 1)) on[j] = !on[j]; if (plan.has(i)) plan.delete(i); else plan.add(i); if (quiet) return; moves++; ctx.sfx('tap', on[i] ? 1.2 : 0.9); paint(); if (on.every((v) => !v)) { ctx.addScore(Math.max(20, 70 - moves * 2)); ctx.sfx('win'); wait = 1; } };
  const build = () => { on.fill(false); plan = new Set(); moves = 0; const k = 3 + round * 2; while (plan.size < k) press(Math.floor(ctx.rand() * N * N), true); paint(); }; build();
  return {
    update(dt) {
      fx.update(dt); const inp = ctx.input; grid.view(ctx, 0.4, 1, 4);
      if (over) return; if (wait > 0) { wait -= dt; if (wait <= 0) { round++; if (round >= LEVELS) { over = true; ctx.end({ won: true, note: 'Four rooms switched off.' }); return; } ctx.toast(`Room ${round + 1}`); build(); } return; }
      if (!useBot && inp.tap) { const c = grid.pick(inp, 0.2); if (c) press(c.c + c.r * N); }
      ctx.info(`Room ${round + 1}/${LEVELS}  ·  Lamps on ${on.filter(Boolean).length}  ·  Taps ${moves}`);
    },
    bot(dt) { useBot = true; if (over || wait > 0) return; botT -= dt; if (botT > 0) return; botT = 0.3; const i = [...plan][0]; if (i !== undefined) press(i); },
  };
}
function shadow(ctx: Ctx): Game {
  const { scene, stage } = ctx, fx = new Fx(scene), LEVELS = 5, obj = new THREE.Group(), wall = new THREE.Group(); scene.add(obj, wall); scene.add(slab(40, 40, 0x6b5b7b, 0));
  type V3 = [number, number, number]; let cubes: V3[] = [], target = '', round = 0, moves = 0, over = false, wait = 0, useBot = false, botT = 1, plan: string[] = [], q = new THREE.Quaternion();
  const ROT: Record<string, (v: V3) => V3> = { turn: ([x, y, z]) => [z, y, -x], tip: ([x, y, z]) => [x, -z, y], roll: ([x, y, z]) => [-y, x, z] }, AX: Record<string, THREE.Vector3> = { turn: new THREE.Vector3(0, 1, 0), tip: new THREE.Vector3(1, 0, 0), roll: new THREE.Vector3(0, 0, 1) };
  const sil = (cs: V3[]) => { const s = new Set(cs.map(([x, y]) => `${x},${y}`)); return [...s].sort().join(' '); };
  const panel = (px: number, col: number) => { const tiles: THREE.Mesh[] = []; const b = box(2.5, 2.5, 0.1, 0xf3ead6, 0.04); b.position.set(px, 4.2, -2.6); wall.add(b); for (let y = 1; y >= -1; y--) for (let x = -1; x <= 1; x++) { const t = box(0.7, 0.7, 0.06, mat(col).clone(), 0.02); t.position.set(px + x * 0.76, 4.2 + y * 0.76, -2.52); t.castShadow = false; wall.add(t); tiles.push(t); } return tiles; };
  const cur = panel(-1.45, P.ink), tgt = panel(1.45, P.grape); const showSil = (tiles: THREE.Mesh[], s: string) => { let k = 0; for (let y = 1; y >= -1; y--) for (let x = -1; x <= 1; x++) tiles[k++].visible = s.split(' ').includes(`${x},${y}`); };
  const draw = () => { obj.clear(); for (const [x, y, z] of cubes) { const m = box(0.78, 0.78, 0.78, ctx.colors[0], 0.06); m.position.set(x * 0.8, y * 0.8, z * 0.8); obj.add(m); } showSil(cur, sil(cubes)); };
  const search = (): string[] | null => { let front: [V3[], string[]][] = [[cubes, []]]; for (let d = 0; d < 5; d++) { const next: [V3[], string[]][] = []; for (const [cs, path] of front) { if (sil(cs) === target) return path; for (const k of ['turn', 'tip', 'roll']) next.push([cs.map(ROT[k]), [...path, k]]); } front = next; } return null; };
  const build = () => { for (;;) { cubes = [[0, 0, 0]]; const n = 4 + Math.min(round, 2); while (cubes.length < n) { const b = cubes[Math.floor(ctx.rand() * cubes.length)], d = Math.floor(ctx.rand() * 6), c: V3 = [b[0] + (d === 0 ? 1 : d === 1 ? -1 : 0), b[1] + (d === 2 ? 1 : d === 3 ? -1 : 0), b[2] + (d === 4 ? 1 : d === 5 ? -1 : 0)]; if (c.every((v) => Math.abs(v) <= 1) && !cubes.some((q2) => q2.join() === c.join())) cubes.push(c); } let t = cubes; for (let k = 0; k < 3 + Math.floor(ctx.rand() * 3); k++) t = t.map(ROT[['turn', 'tip', 'roll'][Math.floor(ctx.rand() * 3)]]); target = sil(t); if (target !== sil(cubes) && (search()?.length ?? 0) >= 2) break; } moves = 0; plan = []; obj.quaternion.identity(); q.identity(); draw(); showSil(tgt, target); };
  const act = (k: string) => { if (over || wait > 0) return; cubes = cubes.map(ROT[k]); moves++; ctx.sfx('tap'); draw(); obj.quaternion.setFromAxisAngle(AX[k], k === 'roll' ? -Math.PI / 2 : k === 'turn' ? -Math.PI / 2 : -Math.PI / 2); if (sil(cubes) === target) { ctx.addScore(Math.max(15, 50 - moves * 3)); ctx.sfx('win'); wait = 1.1; } };
  build(); ctx.buttons([{ id: 'turn', label: 'Turn' }, { id: 'tip', label: 'Tip' }, { id: 'roll', label: 'Roll' }], act);
  return {
    update(dt) {
      fx.update(dt); const inp = ctx.input; stage.setView({ target: [0, 2.6, 0], dir: [0, 0.3, 1], width: 7, height: 9.5 }); stage.shadowArea(10, 0, 0, 0); obj.position.set(0, 1.6, 0); obj.quaternion.slerp(q, Math.min(1, dt * 12));
      if (over) return; if (wait > 0) { wait -= dt; if (wait <= 0) { round++; if (round >= LEVELS) { over = true; ctx.end({ won: true, note: 'Five shadows matched.' }); return; } ctx.toast(`Shape ${round + 1}`); build(); } return; }
      if (!useBot) { const s = inp.swipe; if (s === 'left' || s === 'right') act('turn'); else if (s === 'up' || s === 'down') act('tip'); if (inp.hit('Space')) act('roll'); }
      ctx.info(`Shape ${round + 1}/${LEVELS}  ·  Moves ${moves}`);
    },
    bot(dt) { useBot = true; if (over || wait > 0) return; botT -= dt; if (botT > 0) return; botT = 0.5; if (!plan.length) plan = search() ?? ['turn']; act(plan.shift()!); },
  };
}
function stealth(ctx: Ctx): Game {
  const { scene } = ctx, W = 7, H = 10, grid = new Grid(W, H, 1.1), fx = new Fx(scene), g = new THREE.Group(), LEVELS = 5; scene.add(g); grid.floor(scene, 0x2f3542, 0x353c4a);
  interface Bm { row: number; per: number; ph: number; duty: number; m: THREE.Mesh; on: boolean } let beams: Bm[] = [], hx = 3, hy = H - 1, lives = 3, round = 0, over = false, tm = 0, useBot = false, botT = 0.5, cool = 0; const hero = person(ctx.colors[0]); scene.add(hero); const gem = ball(0.3, mat(P.sun, { emissive: P.sun }), 0); scene.add(gem); let gemX = 3;
  const build = () => { g.clear(); beams = []; for (let r = 1; r < H - 1; r++) { if (r % 3 === 0 && round < 3) continue; const m = box(W * 1.1, 0.08, 0.08, mat(P.coral, { emissive: P.coral }).clone(), 0); m.castShadow = false; m.position.set(0, 0.5, grid.z(r)); g.add(m); for (const s of [-1, 1]) { const e = box(0.25, 0.8, 0.25, P.slate, 0.04); e.position.set(s * (W * 0.55 + 0.1), 0.4, grid.z(r)); g.add(e); } beams.push({ row: r, per: Math.max(1.3, 2.6 - round * 0.25) * (0.8 + ctx.rand() * 0.5), ph: ctx.rand() * 3, duty: 0.45 + round * 0.03, m, on: false }); } hx = 3; hy = H - 1; gemX = Math.floor(ctx.rand() * W); gem.position.set(grid.x(gemX), 0.5, grid.z(0)); };
  const state = (b: Bm, t: number) => ((t + b.ph) % b.per) / b.per; build();
  const move = (dx: number, dy: number) => { if (over || cool > 0) return; const nx = hx + dx, ny = hy + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) return; hx = nx; hy = ny; cool = 0.12; ctx.sfx('tap'); hero.rotation.y = dx > 0 ? Math.PI / 2 : dx < 0 ? -Math.PI / 2 : dy < 0 ? Math.PI : 0; };
  return {
    update(dt) {
      fx.update(dt); tm += dt; cool -= dt; const inp = ctx.input; grid.view(ctx, 0.5, 1.6, 4.2);
      if (over) return; if (!useBot) { const s = inp.swipe; if (s) move(s === 'left' ? -1 : s === 'right' ? 1 : 0, s === 'up' ? -1 : s === 'down' ? 1 : 0); else if (inp.tap) move(0, -1); }
      for (const b of beams) { const f = state(b, tm); b.on = f < b.duty; const warn = f > 0.85; b.m.visible = b.on || (warn && Math.floor(tm * 16) % 2 === 0); (b.m.material as THREE.MeshStandardMaterial).opacity = b.on ? 1 : 0.4; b.m.scale.y = b.on ? 1 : 0.4; if (b.on && b.row === hy) { lives--; ctx.sfx('lose'); ctx.buzz(60); fx.burst(grid.x(hx), 0.5, grid.z(hy), P.coral, 10); if (lives <= 0) { over = true; ctx.end({ won: round >= 3, note: `Caught in hall ${round + 1}.` }); return; } ctx.toast(`Zapped: ${lives} lives left`); hx = 3; hy = H - 1; } }
      hero.position.x += (grid.x(hx) - hero.position.x) * Math.min(1, dt * 18); hero.position.z += (grid.z(hy) - hero.position.z) * Math.min(1, dt * 18); hero.step(tm * 8); gem.rotation.y += dt * 2;
      if (hy === 0 && hx === gemX) { ctx.addScore(30 + lives * 5); ctx.sfx('win'); round++; if (round >= LEVELS) { over = true; ctx.end({ won: true, note: 'Five halls crossed unseen.' }); return; } ctx.toast(`Hall ${round + 1}`); build(); }
      ctx.info(`Hall ${round + 1}/${LEVELS}  ·  Lives ${lives}`);
    },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = 0.16; if (hy === 0) { move(Math.sign(gemX - hx), 0); return; } const safeAt = (row: number, t0: number, t1: number) => { const b = beams.find((q) => q.row === row); if (!b) return true; for (let t = t0; t <= t1; t += 0.05) if (state(b, tm + t) < b.duty + 0.03) return false; return true; }; const nextFree = !beams.some((q) => q.row === hy - 1), margin = ctx.attract ? 0.5 : 0.34 - round * 0.03; if (safeAt(hy - 1, 0, nextFree ? margin : margin) && (nextFree || safeAt(hy - 2, 0.15, 0.15 + margin) || safeAt(hy - 1, 0, 0.9))) move(0, -1); },
  };
}
