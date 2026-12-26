import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cyl, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx, Grid, shuffle } from '../engine/kit';

// Small Go. Surround more than your rival.
//  pond-go      nine by nine: surround the most ground
//  capture-go   the first capture wins
//  go-problems  one move to capture a group or to save your own
//  hex-path     link your two sides of a hex board before the rival links theirs
//  fence-boxes  draw fence lines: close a square to own it and go again
export default function create(ctx: Ctx): Game { const V = ctx.variant; return V === 'hex-path' ? hex(ctx) : V === 'fence-boxes' ? fences(ctx) : go(ctx); }
function go(ctx: Ctx): Game {
  const { scene } = ctx, V = ctx.variant, capV = V === 'capture-go', prob = V === 'go-problems', N = capV || prob ? 7 : 9, grid = new Grid(N, N, 1), fx = new Fx(scene), KOMI = 2.5;
  scene.add(slab(60, 60, 0x3b3350, -0.06)); const bd0 = box(N + 0.4, 0.2, N + 0.4, 0xd9b877, 0.1); bd0.position.y = -0.1; bd0.castShadow = false; scene.add(bd0);
  for (let i = 0; i < N; i++) { const a = box(N - 1, 0.02, 0.04, 0x6b4a2b), c = box(0.04, 0.02, N - 1, 0x6b4a2b); a.position.set(0, 0.01, grid.z(i)); c.position.set(grid.x(i), 0.01, 0); a.castShadow = c.castShadow = false; scene.add(a, c); }
  const nb = (i: number) => { const c = i % N, r = Math.floor(i / N), o: number[] = []; if (c > 0) o.push(i - 1); if (c < N - 1) o.push(i + 1); if (r > 0) o.push(i - N); if (r < N - 1) o.push(i + N); return o; };
  const group = (b: number[], i: number) => { const col = b[i], st = [i], seen = new Set([i]), libs = new Set<number>(); for (let q = 0; q < st.length; q++) for (const n of nb(st[q])) { if (b[n] === 0) libs.add(n); else if (b[n] === col && !seen.has(n)) { seen.add(n); st.push(n); } } return { st, libs }; };
  /** The board after `me` plays at i, with how many stones were taken, or null if the move is not allowed. */
  const play = (b: number[], i: number, me: number, ko: string): { b: number[]; took: number } | null => { if (b[i]) return null; const n = b.slice(); n[i] = me; let took = 0; for (const q of nb(i)) if (n[q] === 3 - me) { const g = group(n, q); if (!g.libs.size) { took += g.st.length; for (const s of g.st) n[s] = 0; } } if (!group(n, i).libs.size) return null; if (n.join('') === ko) return null; return { b: n, took }; };
  const choose = (b: number[], me: number, ko: string, noise: number): number => { let best = -1, bs = 4; for (let i = 0; i < N * N; i++) { if (b[i]) continue; const res = play(b, i, me, ko); if (!res) continue; const ns = nb(i), c = i % N, r = Math.floor(i / N), line = Math.min(c, r, N - 1 - c, N - 1 - r); let s = ctx.rand() * noise + (line === 0 ? -8 : line >= 2 ? 5 : 0) + res.took * 1000; const mine = group(res.b, i); if (mine.libs.size === 1 && !res.took) s -= 500; if (ns.every((q) => b[q] === me)) s -= 1000; for (const q of ns) { if (b[q] === me) { s += 6; if (group(b, q).libs.size === 1 && mine.libs.size >= 2) s += 800; } else if (res.b[q] === 3 - me) { s += 10; const l = group(res.b, q).libs.size; if (l === 1) s += 60; else if (l === 2) s += 15; } } if (s > bs) { bs = s; best = i; } } return best; };
  const score = (b: number[]) => { let me = 0, ai = 0; const seen = new Set<number>(); for (let i = 0; i < N * N; i++) { if (b[i] === 1) me++; else if (b[i] === 2) ai++; else if (!seen.has(i)) { const reg = [i]; seen.add(i); let t = 0; for (let q = 0; q < reg.length; q++) for (const n of nb(reg[q])) { if (b[n]) t |= b[n]; else if (!seen.has(n)) { seen.add(n); reg.push(n); } } if (t === 1) me += reg.length; if (t === 2) ai += reg.length; } } return { me, ai }; };
  let b: number[] = Array(N * N).fill(0), ko = '', turn = 1, passes = 0, moves = 0, over = false, useBot = false, botT = 1, aiT = 0, caps = [0, 0, 0], pIdx = 0, slips = 0, answers: number[] = [], kindP = 0, wait = 0;
  const stones: (THREE.Mesh | null)[] = Array(N * N).fill(null), shown: number[] = Array(N * N).fill(0), mats = [mat(0x2b2540), mat(P.cream)], marks: THREE.Mesh[] = [];
  const sync = () => { for (let i = 0; i < N * N; i++) { if (b[i] === shown[i]) continue; if (stones[i]) { scene.remove(stones[i]!); stones[i] = null; } if (b[i]) { const m = ball(0.44, mats[b[i] - 1], 1); m.scale.y = 0.5; m.position.set(grid.x(i % N), 0.6, grid.z(Math.floor(i / N))); scene.add(m); stones[i] = m; } shown[i] = b[i]; } };
  // Problems: play out a scrappy game, then stop where one move captures or saves a group.
  const genProblem = () => { for (;;) { let pb: number[] = Array(N * N).fill(0), pk = '', t = 1; for (let m = 0; m < 14 + Math.floor(ctx.rand() * 16); m++) { const i = choose(pb, t, pk, 400); if (i < 0) break; pk = pb.join(''); pb = play(pb, i, t, '')!.b; t = 3 - t; } const seen = new Set<number>(), cap: number[][] = [], save: number[][] = []; for (let i = 0; i < N * N; i++) { if (!pb[i] || seen.has(i)) continue; const g = group(pb, i); g.st.forEach((s) => seen.add(s)); if (g.libs.size !== 1 || g.st.length < 2) continue; const lib = [...g.libs][0]; if (pb[i] === 2) { if (play(pb, lib, 1, '')) cap.push([lib, ...g.st]); } else { const good: number[] = []; for (let q = 0; q < N * N; q++) { const res = play(pb, q, 1, ''); if (res && pb[g.st[0]] === 1 && group(res.b, g.st[0]).libs.size >= 2) good.push(q); } if (good.length && good.length <= 2) save.push([good.length, ...good, ...g.st]); } } const wantSave = pIdx % 2 === 1; if (wantSave && save.length && !cap.length) { const sv = save[0]; kindP = 1; answers = sv.slice(1, 1 + sv[0]); return { pb, mark: sv.slice(1 + sv[0]) }; } if (!wantSave && cap.length === 1 && !save.length) { kindP = 0; answers = [cap[0][0]]; return { pb, mark: cap[0].slice(1) }; } } };
  const loadProblem = () => { const { pb, mark } = genProblem(); b = pb; sync(); marks.forEach((m) => scene.remove(m)); marks.length = 0; for (const i of mark) { const m = cyl(0.5, 0.5, 0.03, mat(kindP ? P.sky : P.coral, { emissive: 0.6 }), 12); m.position.set(grid.x(i % N), 0.02, grid.z(Math.floor(i / N))); m.castShadow = false; scene.add(m); marks.push(m); } ctx.toast(kindP ? 'Save the marked dark group' : 'Capture the marked pale group'); };
  if (prob) loadProblem();
  const btn = prob ? null : ctx.buttons([{ id: 'pass', label: 'Pass' }], () => { if (!over && turn === 1 && !useBot) pass(); }); void btn;
  const finish = () => { if (over) return; over = true; if (capV) return; const sc = score(b), won = sc.me > sc.ai + KOMI; ctx.addScore(sc.me * 10 + (won ? 300 : 0)); if (won) ctx.sfx('win'); ctx.end({ won, note: `You ${sc.me}, rival ${sc.ai} plus ${KOMI} for going second.` }); };
  function pass() { passes++; ctx.toast(turn === 1 ? 'You pass' : 'Rival passes'); turn = 3 - turn; aiT = 0.5; if (passes >= 2) finish(); }
  const put = (i: number): boolean => { const res = play(b, i, turn, ko); if (!res) { ctx.sfx('hit', 0.6); return false; } ko = b.join(''); b = res.b; moves++; passes = 0; caps[turn] += res.took; sync(); if (res.took) { ctx.sfx('pop'); fx.burst(grid.x(i % N), 0.5, grid.z(Math.floor(i / N)), P.sun, 8); if (turn === 1) ctx.addScore(res.took * 20); if (capV) { over = true; const won = turn === 1; if (won) { ctx.addScore(300); ctx.sfx('win'); } ctx.end({ won, note: won ? `First capture is yours, on move ${Math.ceil(moves / 2)}.` : 'The rival captured first.' }); return true; } } else ctx.sfx('thud', 1.4); turn = 3 - turn; aiT = 0.5; if (moves >= (capV ? 44 : 110)) { if (capV) { over = true; ctx.end({ won: false, note: 'Board filled with no capture.' }); } else finish(); } return true; };
  const answer = (i: number) => { if (answers.includes(i)) { turn = 1; const res = play(b, i, 1, '')!; b = res.b; sync(); ctx.addScore(100); ctx.sfx('coin'); fx.burst(grid.x(i % N), 0.5, grid.z(Math.floor(i / N)), P.sun, 10); pIdx++; if (pIdx >= 8) { over = true; ctx.sfx('win'); ctx.end({ won: true, note: slips ? `All eight solved, slips: ${slips}.` : 'All eight solved without a slip.' }); } else wait = 0.9; } else { slips++; ctx.sfx('lose'); ctx.toast(kindP ? 'That group is still in danger' : 'That does not capture it'); if (slips >= 3) { over = true; ctx.end({ won: false, note: `Three slips by problem ${pIdx + 1}.` }); } } };
  return {
    update(dt) {
      fx.update(dt); const inp = ctx.input; grid.view(ctx, 0.5, 1.4, 4.6, 0.2); for (const s of stones) if (s) s.position.y += (0.2 - s.position.y) * Math.min(1, dt * 12);
      if (over) return; if (prob) { if (wait > 0) { wait -= dt; if (wait <= 0) loadProblem(); return; } if (!useBot && inp.tap) { const c = grid.pick(inp, 0.1); if (c && !b[c.c + c.r * N]) answer(c.c + c.r * N); } ctx.info(`${pIdx + 1}/8  ·  ${kindP ? 'Save dark' : 'Capture pale'}  ·  Slips ${slips}/3`); return; }
      if (turn === 2) { aiT -= dt; if (aiT <= 0) { const i = choose(b, 2, ko, 10); if (i < 0 || (moves > 60 && passes === 1 && score(b).ai + KOMI > score(b).me)) pass(); else put(i); } return; }
      if (!useBot && inp.tap) { const c = grid.pick(inp, 0.1); if (c) put(c.c + c.r * N); }
      const sc = score(b); ctx.info(capV ? 'Dark captures first to win' : `You ${sc.me}  ·  Rival ${sc.ai} + ${KOMI}`);
    },
    bot(dt) { useBot = true; if (over || wait > 0) return; botT -= dt; if (botT > 0) return; botT = 0.4; if (prob) { answer(!ctx.attract && ctx.rand() < 0.12 ? shuffle(b.map((p, i) => (p ? -1 : i)).filter((i) => i >= 0), ctx.rand)[0] : answers[0]); return; } if (turn !== 1) return; const i = choose(b, 1, ko, ctx.attract ? 6 : 40); if (i < 0) pass(); else put(i); },
  };
}
function hex(ctx: Ctx): Game {
  const { scene, stage } = ctx, N = 7, fx = new Fx(scene); scene.add(slab(60, 60, 0x3b3350, -0.06));
  const cx = (i: number) => (i % N + Math.floor(i / N) * 0.5 - (N - 1) * 0.75) * 1.02, cz = (i: number) => (Math.floor(i / N) - (N - 1) / 2) * 0.89, b: number[] = Array(N * N).fill(0), mats = [mat(0xd9c8a8), mat(P.sky), mat(P.coral)];
  const cells = b.map((_, i) => { const m = cyl(0.56, 0.56, 0.2, mats[0], 6); m.position.set(cx(i), 0, cz(i)); m.castShadow = false; scene.add(m); return m; });
  for (const r of [0, N - 1]) { const e = box(N * 1.02, 0.14, 0.2, P.sky); e.position.set((cx(r * N) + cx(r * N + N - 1)) / 2, 0, cz(r * N) + (r ? 0.75 : -0.75)); e.castShadow = false; scene.add(e); }
  for (const c of [0, N - 1]) { const dx = cx(N * (N - 1)) - cx(0), dz = cz(N * (N - 1)) - cz(0), e = box(0.2, 0.14, Math.hypot(dx, dz) + 0.9, P.coral); e.position.set((cx(c) + cx(c + N * (N - 1))) / 2 + (c ? 0.8 : -0.8), 0, 0); e.rotation.y = Math.atan2(dx, dz); e.castShadow = false; scene.add(e); }
  const nb = (i: number) => { const c = i % N, r = Math.floor(i / N), o: number[] = []; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]]) { const x = c + dx, y = r + dy; if (x >= 0 && y >= 0 && x < N && y < N) o.push(x + y * N); } return o; };
  // Fewest empty cells `who` still needs: 1 joins top to bottom, 2 joins left to right.
  const dist = (bd: number[], who: number): number => { const d: number[] = Array(N * N).fill(99), q: number[] = []; for (let k = 0; k < N; k++) { const i = who === 1 ? k : k * N; if (bd[i] === 3 - who) continue; d[i] = bd[i] === who ? 0 : 1; q.push(i); } while (q.length) { q.sort((x, y) => d[x] - d[y]); const i = q.shift()!; for (const n of nb(i)) { if (bd[n] === 3 - who) continue; const nd = d[i] + (bd[n] === who ? 0 : 1); if (nd < d[n]) { d[n] = nd; q.push(n); } } } let best = 99; for (let k = 0; k < N; k++) best = Math.min(best, d[who === 1 ? k + (N - 1) * N : k * N + N - 1]); return best; };
  const pickMove = (who: number, noise: number) => { let best = -1, bs = -1e9; for (let i = 0; i < N * N; i++) { if (b[i]) continue; b[i] = who; const a = dist(b, 3 - who) - dist(b, who); b[i] = 3 - who; const bl = dist(b, who) - dist(b, 3 - who); b[i] = 0; const s = a + bl * 0.7 + ctx.rand() * noise - (Math.abs(i % N - 3) + Math.abs(Math.floor(i / N) - 3)) * 0.02; if (s > bs) { bs = s; best = i; } } return best; };
  let turn = 1, over = false, useBot = false, botT = 1, aiT = 0, n = 0;
  const put = (i: number) => { if (over || b[i]) return; b[i] = turn; cells[i].material = mats[turn]; cells[i].position.y = 0.5; n++; ctx.sfx('thud', 1.3); if (turn === 1) ctx.addScore(5); if (dist(b, turn) === 0) { over = true; const won = turn === 1; if (won) { ctx.addScore(400); ctx.sfx('win'); } fx.burst(cx(i), 0.5, cz(i), won ? P.sky : P.coral, 16); ctx.end({ won, note: won ? `Top and bottom joined in ${Math.ceil(n / 2)} moves.` : 'The rival joined left to right.' }); return; } turn = 3 - turn; aiT = 0.5; };
  return {
    update(dt) { fx.update(dt); const inp = ctx.input; stage.setView({ target: [0, 0, 0.3], dir: [0, 1, 0.45], width: 11.4, height: 12.5 }); stage.shadowArea(12, 0, 0, 0); for (const c of cells) c.position.y += (0 - c.position.y) * Math.min(1, dt * 10);
      if (over) return; if (turn === 2) { aiT -= dt; if (aiT <= 0) put(pickMove(2, 0.6)); return; } if (!useBot && inp.tap) { const p = inp.ground(0.1); if (p) { let bi = -1, bd = 0.6; for (let i = 0; i < N * N; i++) { const d = Math.hypot(cx(i) - p.x, cz(i) - p.z); if (d < bd) { bd = d; bi = i; } } if (bi >= 0) put(bi); } } ctx.info('You are blue: join top to bottom'); },
    bot(dt) { useBot = true; if (over || turn !== 1) return; botT -= dt; if (botT > 0) return; botT = 0.4; put(pickMove(1, ctx.attract ? 0.3 : 1.6)); },
  };
}
function fences(ctx: Ctx): Game {
  const { scene, stage } = ctx, B = 5, S = 1.5, fx = new Fx(scene); scene.add(slab(60, 60, 0x4a6b4a, -0.06));
  // Edges: first the (B+1)*B horizontal ones, then the B*(B+1) vertical ones.
  const NH = (B + 1) * B, NE = NH * 2, drawn: number[] = Array(NE).fill(0), owner: number[] = Array(B * B).fill(0), off = B * S / 2, eMats = [mat(0x6f8f6f), mat(P.sky), mat(P.coral)];
  const epos = (e: number): [number, number, boolean] => (e < NH ? [(e % B + 0.5) * S - off, Math.floor(e / B) * S - off, true] : [((e - NH) % (B + 1)) * S - off, (Math.floor((e - NH) / (B + 1)) + 0.5) * S - off, false]);
  const em = drawn.map((_, e) => { const [x, z, hz] = epos(e), m = box(hz ? S - 0.3 : 0.14, 0.14, hz ? 0.14 : S - 0.3, eMats[0], 0.05); m.position.set(x, 0.07, z); m.castShadow = false; scene.add(m); return m; });
  for (let i = 0; i <= B; i++) for (let j = 0; j <= B; j++) { const d = ball(0.16, P.cream, 0); d.position.set(i * S - off, 0.12, j * S - off); scene.add(d); }
  const tiles = owner.map((_, i) => { const m = box(S - 0.3, 0.06, S - 0.3, mat(0x5f7f5f), 0.08); m.position.set((i % B + 0.5) * S - off, 0.02, (Math.floor(i / B) + 0.5) * S - off); m.castShadow = false; scene.add(m); return m; });
  const edgesOf = (bx: number) => { const c = bx % B, r = Math.floor(bx / B); return [c + r * B, c + (r + 1) * B, NH + c + r * (B + 1), NH + c + 1 + r * (B + 1)]; };
  const boxesOf = (e: number) => { const out: number[] = []; for (let i = 0; i < B * B; i++) if (edgesOf(i).includes(e)) out.push(i); return out; };
  const sides = (bx: number) => edgesOf(bx).filter((e) => drawn[e]).length;
  let turn = 1, over = false, useBot = false, botT = 1, aiT = 0;
  const count = (p: number) => owner.filter((o) => o === p).length;
  const draw = (e: number) => { if (over || drawn[e]) return; drawn[e] = turn; em[e].material = eMats[turn]; em[e].scale.y = 2; ctx.sfx('tap'); let got = 0; for (const bx of boxesOf(e)) if (sides(bx) === 4 && !owner[bx]) { owner[bx] = turn; got++; tiles[bx].material = mat(turn === 1 ? P.sky : P.coral); fx.burst(tiles[bx].position.x, 0.3, tiles[bx].position.z, turn === 1 ? P.sky : P.coral, 8); } if (got) { ctx.sfx('coin'); if (turn === 1) ctx.addScore(got * 20); } else turn = 3 - turn; aiT = 0.45; if (owner.every(Boolean)) { over = true; const me = count(1), ai = count(2), won = me > ai; if (won) { ctx.addScore(300); ctx.sfx('win'); } ctx.end({ won, note: `You closed ${me} squares, the rival ${ai}.` }); } };
  const pickEdge = (noise: number) => { const free = shuffle(drawn.map((d, e) => (d ? -1 : e)).filter((e) => e >= 0), ctx.rand); const win = free.find((e) => boxesOf(e).some((bx) => sides(bx) === 3)); if (win !== undefined && ctx.rand() > noise) return win; const safe = free.filter((e) => boxesOf(e).every((bx) => sides(bx) < 2)); if (safe.length && ctx.rand() > noise) return safe[0]; return free[0]; };
  return {
    update(dt) { fx.update(dt); const inp = ctx.input; stage.setView({ target: [0, 0, 0.2], dir: [0, 1, 0.42], width: B * S + 1.6, height: B * S + 6 }); stage.shadowArea(12, 0, 0, 0);
      if (over) return; if (turn === 2) { aiT -= dt; if (aiT <= 0) draw(pickEdge(0.08)); return; } if (!useBot && inp.tap) { const p = inp.ground(0.1); if (p) { let be = -1, bd = 0.55; for (let e = 0; e < NE; e++) { if (drawn[e]) continue; const [x, z] = epos(e), d = Math.hypot(x - p.x, z - p.z); if (d < bd) { bd = d; be = e; } } if (be >= 0) draw(be); } } ctx.info(`You ${count(1)}  ·  Rival ${count(2)}`); },
    bot(dt) { useBot = true; if (over || turn !== 1) return; botT -= dt; if (botT > 0) return; botT = 0.35; draw(pickEdge(ctx.attract ? 0 : 0.15)); },
  };
}
