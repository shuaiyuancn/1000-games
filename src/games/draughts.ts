import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { cyl, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx, Grid, shuffle } from '../engine/kit';

// Draughts. Tap a piece, then each square it should land on. Jumps must be taken.
//  village-draughts   the standard game
//  flying-kings       kings slide and jump from any distance
//  giveaway-draughts  lose every piece, or get blocked, to win
//  fox-hunt           one fox slips past four hounds
//  draughts-puzzles   find the jump that takes the most pieces
type Mode = 'std' | 'fly' | 'fox';
interface S { b: number[]; turn: number } // 1 pale man, 2 pale king, 3 dark man, 4 dark king. Pale moves up the board.
interface M { path: number[]; caps: number[] }
const N = 8, side = (p: number) => (p === 0 ? -1 : p > 2 ? 1 : 0), isKing = (p: number) => p === 2 || p === 4, DG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
function moves(mode: Mode, s: S): M[] {
  const me = s.turn, caps: M[] = [], plain: M[] = [], at = (c: number, r: number) => (c < 0 || r < 0 || c >= N || r >= N ? -1 : s.b[c + r * N]);
  for (let i = 0; i < 64; i++) { const p = s.b[i]; if (!p || side(p) !== me) continue; const king = isKing(p), fw = me === 0 ? -1 : 1, dirs = king ? DG : DG.filter((d) => d[1] === fw), fly = king && mode === 'fly';
    for (const [dx, dy] of dirs) { let x = i % N + dx, y = Math.floor(i / N) + dy; while (at(x, y) === 0) { plain.push({ path: [i, x + y * N], caps: [] }); if (!fly) break; x += dx; y += dy; } }
    if (mode === 'fox') continue;
    const jump = (from: number, path: number[], taken: number[]) => { let any = false; const c = from % N, r = Math.floor(from / N); for (const [dx, dy] of king ? DG : dirs) { let x = c + dx, y = r + dy; if (fly) while (at(x, y) === 0 || x + y * N === i) { x += dx; y += dy; } const q = at(x, y), mid = x + y * N; if (q <= 0 || side(q) === me || taken.includes(mid)) continue; x += dx; y += dy; while (at(x, y) === 0 || (x + y * N === i && at(x, y) !== -1)) { any = true; jump(x + y * N, [...path, x + y * N], [...taken, mid]); if (!fly) break; x += dx; y += dy; } } if (!any && taken.length) caps.push({ path, caps: taken }); };
    jump(i, [i], []); }
  return caps.length ? caps : plain;
}
function make(s: S, m: M): S { const b = s.b.slice(), f = m.path[0], t = m.path[m.path.length - 1]; let p = b[f]; b[f] = 0; for (const c of m.caps) b[c] = 0; const r = Math.floor(t / N); if (p === 1 && r === 0) p = 2; if (p === 3 && r === N - 1) p = 4; b[t] = p; return { b, turn: 1 - s.turn }; }
const foxHome = (s: S) => s.b.slice(0, N).includes(2);
function evalS(mode: Mode, s: S): number { let v = 0; for (let i = 0; i < 64; i++) { const p = s.b[i]; if (!p) continue; const r = Math.floor(i / N); if (mode === 'fox') { v += p === 2 ? (N - 1 - r) * 30 : -r * 2; continue; } const x = isKing(p) ? (mode === 'fly' ? 380 : 260) : 100 + (side(p) === 0 ? N - 1 - r : r) * 6; v += side(p) === 0 ? x : -x; } return s.turn === 0 ? v : -v; }
function search(mode: Mode, give: boolean, s: S, d: number, a: number, b: number): number {
  if (mode === 'fox' && foxHome(s)) return s.turn === 0 ? 50000 + d : -50000 - d; const ms = moves(mode, s); if (!ms.length) return give ? 50000 + d : -50000 - d; if (d <= 0 && !ms[0].caps.length) return give ? -evalS(mode, s) : evalS(mode, s);
  let best = -1e9; for (const m of ms) { const v = -search(mode, give, make(s, m), d - 1, -b, -a); if (v > best) best = v; if (v > a) a = v; if (a >= b) break; } return best;
}
function bestMove(mode: Mode, give: boolean, s: S, depth: number, noise: number, rand: () => number): M | null { let best: M | null = null, bv = -1e9; for (const m of shuffle(moves(mode, s), rand)) { const v = -search(mode, give, make(s, m), depth - 1, -1e9, 1e9) + rand() * noise; if (v > bv) { bv = v; best = m; } } return best; }
export default function create(ctx: Ctx): Game {
  const { scene } = ctx, V = ctx.variant, fox = V === 'fox-hunt', give = V === 'giveaway-draughts', puz = V === 'draughts-puzzles', mode: Mode = fox ? 'fox' : V === 'flying-kings' ? 'fly' : 'std', grid = new Grid(N, N, 1), fx = new Fx(scene);
  scene.add(slab(60, 60, 0x3b3350, -0.06)); grid.floor(scene, 0x7a5f48, 0xd9c8a8);
  const start = (): S => { const b: number[] = Array(64).fill(0); if (fox) { for (let c = 1; c < N; c += 2) b[c] = 3; b[4 + 7 * N] = 2; } else for (let i = 0; i < 64; i++) { const c = i % N, r = Math.floor(i / N); if ((c + r) % 2 === 0) continue; if (r < 3) b[i] = 3; if (r > 4) b[i] = 1; } return { b, turn: 0 }; };
  let s = start(), sel: number[] = [], over = false, useBot = false, botT = 1, aiT = 0, plies = 0, tm = 0, puzzle = 0, slips = 0, bestN = 0, wait = 0;
  const genPuzzle = (): S => { for (;;) { const b: number[] = Array(64).fill(0), dark = shuffle(Array.from({ length: 64 }, (_, i) => i).filter((i) => (i % N + Math.floor(i / N)) % 2 === 1), ctx.rand); const nb = 6 + Math.floor(ctx.rand() * 4), nw = 2 + Math.floor(ctx.rand() * 3); dark.slice(0, nb).forEach((i) => (b[i] = Math.floor(i / N) === 7 ? 4 : 3)); dark.slice(nb, nb + nw).forEach((i) => (b[i] = Math.floor(i / N) === 0 || ctx.rand() < 0.3 ? 2 : 1)); const st = { b, turn: 0 }, ms = moves('std', st); if (!ms[0]?.caps.length || ms.length < 2) continue; const L = Math.max(...ms.map((m) => m.caps.length)); if (L < Math.min(4, 2 + Math.floor(puzzle / 2)) || ms.filter((m) => m.caps.length === L).length !== 1) continue; bestN = L; return st; } };
  const meshes: (THREE.Group | null)[] = Array(64).fill(null), dots = Array.from({ length: 16 }, () => { const m = cyl(0.2, 0.2, 0.06, mat(P.mint, { emissive: 0.6 }), 12); m.visible = false; m.castShadow = false; scene.add(m); return m; });
  const px = (i: number) => grid.x(i % N), pz = (i: number) => grid.z(Math.floor(i / N));
  const sync = () => { for (let i = 0; i < 64; i++) { if (meshes[i]) scene.remove(meshes[i]!); meshes[i] = null; const p = s.b[i]; if (!p) continue; const g = new THREE.Group(), c = side(p) === 0 ? P.cream : fox ? P.coral : 0x4a3f6b, d = cyl(0.4, 0.4, 0.2, c, 14); d.position.y = 0.1; g.add(d); if (isKing(p)) { const d2 = cyl(0.4, 0.4, 0.2, c, 14), cr = cyl(0.2, 0.2, 0.08, fox ? P.coral : P.sun, 10); d2.position.y = 0.32; cr.position.y = 0.46; g.add(d2, cr); } g.position.set(px(i), 0, pz(i)); scene.add(g); meshes[i] = g; } };
  if (puz) { s = genPuzzle(); ctx.toast(`Puzzle 1: take ${bestN}`); } sync();
  const finish = (won: boolean | undefined, note: string) => { if (over) return; over = true; if (won) { ctx.addScore(400); ctx.sfx('win'); } ctx.end({ won: won ?? (ctx.score > 0 ? undefined : false), note }); };
  const count = (who: number) => s.b.filter((p) => p && side(p) === who).length;
  const after = () => { plies++; if (fox && foxHome(s)) return finish(true, 'The fox slipped through.'); const ms = moves(mode, s); if (!ms.length) { const loser = give ? 1 - s.turn : s.turn; return finish(loser === 1, fox ? (loser === 1 ? 'The hounds are stuck.' : 'The fox is cornered.') : give ? (loser === 1 ? 'You got rid of everything first.' : 'The rival ran out first.') : loser === 1 ? 'The rival has no move left.' : 'You have no move left.'); } if (plies >= 120) { const d = count(0) - count(1); return finish(give ? d < 0 : d > 0 ? true : d < 0 ? false : undefined, 'Move limit reached: decided on pieces.'); } };
  const play = (m: M) => { const mover = s.turn; s = make(s, m); sync(); for (const c of m.caps) fx.burst(px(c), 0.4, pz(c), mover === 0 ? P.sun : P.coral, 6); if (m.caps.length) { ctx.sfx('hit', 1 + m.caps.length * 0.1); if (mover === (give ? 1 : 0) && !puz) ctx.addScore(20 * m.caps.length); } else ctx.sfx('thud', 1.3); };
  const human = (m: M) => { sel = []; if (puz) { if (m.caps.length < bestN) { slips++; ctx.sfx('lose'); ctx.toast(`That takes ${m.caps.length}. ${bestN} is possible.`); if (slips >= 3) finish(false, `Three slips by puzzle ${puzzle + 1}.`); return; } play(m); ctx.addScore(50 * bestN); puzzle++; if (puzzle >= 6) return finish(true, slips ? `All six solved, slips: ${slips}.` : 'All six solved without a slip.'); wait = 0.9; return; } play(m); if (fox) ctx.addScore(5); after(); aiT = 0.45; };
  const opts = () => moves(mode, s).filter((m) => sel.every((q, i) => m.path[i] === q));
  return {
    update(dt) {
      fx.update(dt); tm += dt; const inp = ctx.input; grid.view(ctx, 0.55, 1, 4.6, 0.2);
      const o = sel.length ? opts() : [], nexts = [...new Set(o.map((m) => m.path[sel.length]))]; dots.forEach((d, i) => { d.visible = i < nexts.length; if (d.visible) d.position.set(px(nexts[i]), 0.06, pz(nexts[i])); }); for (let i = 0; i < 64; i++) if (meshes[i]) meshes[i]!.position.y = i === sel[0] ? 0.25 + Math.sin(tm * 8) * 0.04 : 0;
      if (over) return; if (wait > 0) { wait -= dt; if (wait <= 0) { s = genPuzzle(); sync(); ctx.toast(`Puzzle ${puzzle + 1}: take ${bestN}`); } return; }
      if (!puz && s.turn === 1) { aiT -= dt; if (aiT <= 0) { const m = bestMove(mode, give, s, fox ? 5 : 4, fox ? 25 : 30, ctx.rand); if (m) { play(m); after(); } } return; }
      if (!useBot && inp.tap) { const c = grid.pick(inp, 0.1); if (c) { const i = c.c + c.r * N; if (sel.length && nexts.includes(i)) { sel.push(i); const done = o.find((m) => m.path.length === sel.length && m.path[sel.length - 1] === i); if (done) human(done); else ctx.sfx('blip', 1.2); } else if (s.b[i] && side(s.b[i]) === 0) { sel = [i]; if (!opts().length) { sel = []; ctx.sfx('hit', 0.6); if (moves(mode, s)[0]?.caps.length) ctx.toast('A jump must be taken'); } else ctx.sfx('blip'); } else sel = []; } }
      ctx.info(puz ? `Puzzle ${puzzle + 1}/6  ·  Take ${bestN}  ·  Slips ${slips}/3` : fox ? 'Reach the top row' : `You ${count(0)}  ·  Rival ${count(1)}`);
    },
    bot(dt) { useBot = true; if (over || s.turn !== 0 || wait > 0) return; botT -= dt; if (botT > 0) return; botT = 0.5; const ms = moves(mode, s); if (!ms.length) return; if (puz) { human(!ctx.attract && ctx.rand() < 0.15 ? ms[0] : ms.reduce((a, b) => (b.caps.length > a.caps.length ? b : a))); return; } const m = bestMove(mode, give, s, fox ? 6 : 4, ctx.attract ? 5 : 40, ctx.rand); if (m) human(m); },
  };
}
