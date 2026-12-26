import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { box, cyl, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx, Grid, shuffle } from '../engine/kit';

// Disc Flipper. Place a disc so rival discs are trapped in a line between two of yours: they flip.
//  flip-isle          own the most discs at the end
//  corner-block-flip  the four corners are missing
//  tiny-flip          a quick six by six board
//  reverse-flip       own the fewest discs at the end
//  bomb-flip          a disc placed on a bomb square blows away its neighbours
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
export default function create(ctx: Ctx): Game {
  const { scene } = ctx, V = ctx.variant, N = V === 'tiny-flip' ? 6 : 8, rev = V === 'reverse-flip', bombV = V === 'bomb-flip', blockV = V === 'corner-block-flip', grid = new Grid(N, N, 1), fx = new Fx(scene);
  bombMesh.clear(); scene.add(slab(60, 60, 0x3b3350, -0.06)); const tiles = grid.floor(scene, 0x3f8f5f, 0x378556);
  // -1 blocked, 0 empty, 1 you (pale), 2 rival (dark)
  let b: number[] = Array(N * N).fill(0); const h = N / 2; b[h - 1 + (h - 1) * N] = 2; b[h + h * N] = 2; b[h + (h - 1) * N] = 1; b[h - 1 + h * N] = 1;
  if (blockV) for (const i of [0, N - 1, N * (N - 1), N * N - 1]) { b[i] = -1; tiles[i].visible = false; }
  const bombs = new Set<number>(); if (bombV) { for (const i of shuffle(Array.from({ length: N * N }, (_, i) => i).filter((i) => b[i] === 0 && ![0, N - 1].includes(i % N) && ![0, N - 1].includes(Math.floor(i / N))), ctx.rand).slice(0, 6)) { bombs.add(i); const m = cyl(0.3, 0.3, 0.03, mat(P.coral, { emissive: 0.5 }), 8); m.position.set(grid.x(i % N), 0.02, grid.z(Math.floor(i / N))); m.castShadow = false; scene.add(m); bombMesh.set(i, m); } }
  const flips = (bd: number[], i: number, me: number): number[] => { if (bd[i] !== 0) return []; const out: number[] = [], c = i % N, r = Math.floor(i / N); for (const [dx, dy] of D8) { const line: number[] = []; let x = c + dx, y = r + dy; while (x >= 0 && y >= 0 && x < N && y < N && bd[x + y * N] === 3 - me) { line.push(x + y * N); x += dx; y += dy; } if (line.length && x >= 0 && y >= 0 && x < N && y < N && bd[x + y * N] === me) out.push(...line); } return out; };
  const legal = (bd: number[], me: number) => { const out: number[] = []; for (let i = 0; i < N * N; i++) if (flips(bd, i, me).length) out.push(i); return out; };
  const apply = (bd: number[], i: number, me: number, live: Set<number>): number[] => { const n = bd.slice(); for (const f of flips(bd, i, me)) n[f] = me; n[i] = me; if (live.has(i)) { const c = i % N, r = Math.floor(i / N); for (const [dx, dy] of D8) { const x = c + dx, y = r + dy; if (x >= 0 && y >= 0 && x < N && y < N && n[x + y * N] > 0) n[x + y * N] = 0; } } return n; };
  const weight = (i: number) => { const c = i % N, r = Math.floor(i / N), ec = c === 0 || c === N - 1, er = r === 0 || r === N - 1, nc = c === 1 || c === N - 2, nr = r === 1 || r === N - 2; return ec && er ? 30 : (ec && nr) || (er && nc) ? -8 : nc && nr ? -12 : ec || er ? 5 : 1; };
  const evalB = (bd: number[], me: number) => { let v = 0, filled = 0; for (let i = 0; i < N * N; i++) { if (bd[i] > 0) { filled++; v += (bd[i] === me ? 1 : -1) * weight(i); } } if (filled > N * N - 10) { v = 0; for (const p of bd) if (p > 0) v += p === me ? 10 : -10; } return rev ? -v : v; };
  const search = (bd: number[], me: number, d: number, a: number, be: number, live: Set<number>, passed = false): number => { const ms = legal(bd, me); if (!ms.length) { if (passed) { let v = 0; for (const p of bd) if (p > 0) v += p === me ? 1 : -1; return (rev ? -v : v) * 1000; } return -search(bd, 3 - me, d, -be, -a, live, true); } if (d === 0) return evalB(bd, me); let best = -1e9; for (const m of ms) { const v = -search(apply(bd, m, me, live), 3 - me, d - 1, -be, -a, live); if (v > best) best = v; if (v > a) a = v; if (a >= be) break; } return best; };
  const best = (me: number, depth: number, noise: number) => { let bm = -1, bv = -1e9; for (const m of shuffle(legal(b, me), ctx.rand)) { const v = -search(apply(b, m, me, bombs), 3 - me, depth - 1, -1e9, 1e9, bombs) + ctx.rand() * noise; if (v > bv) { bv = v; bm = m; } } return bm; };
  const discs: (THREE.Mesh | null)[] = Array(N * N).fill(null), shown: number[] = Array(N * N).fill(0), mats = [mat(P.cream), mat(0x2b2540)], hints = Array.from({ length: 24 }, () => { const m = cyl(0.16, 0.16, 0.04, mat(P.sun, { emissive: 0.5, opacity: 0.8 }), 10); m.castShadow = false; m.visible = false; scene.add(m); return m; });
  const sync = () => { for (let i = 0; i < N * N; i++) { const p = b[i] > 0 ? b[i] : 0; if (p === shown[i]) continue; if (!p) { scene.remove(discs[i]!); discs[i] = null; } else if (!discs[i]) { const m = cyl(0.4, 0.4, 0.18, mats[p - 1], 16); m.position.set(grid.x(i % N), 0.6, grid.z(Math.floor(i / N))); scene.add(m); discs[i] = m; } else { discs[i]!.material = mats[p - 1]; discs[i]!.position.y = 0.7; } shown[i] = p; } };
  sync(); let turn = 1, over = false, useBot = false, botT = 1, aiT = 0.6, passNote = 0;
  const count = (p: number) => b.filter((x) => x === p).length;
  const next = () => { turn = 3 - turn; if (!legal(b, turn).length) { turn = 3 - turn; if (!legal(b, turn).length) { over = true; const me = count(1), ai = count(2), won = rev ? me < ai : me > ai; ctx.addScore((rev ? N * N - me : me) * 10 + (won ? 300 : 0)); if (won) ctx.sfx('win'); ctx.end({ won: me === ai ? undefined : won, note: `You ${me}, rival ${ai}.${rev ? ' Fewest wins.' : ''}` }); return; } if (passNote <= 0) { ctx.toast(turn === 1 ? 'Rival has no move: you go again' : 'No move for you: rival goes again'); passNote = 1; } } aiT = 0.55; };
  const place = (i: number, me: number) => { if (over || !flips(b, i, me).length) { ctx.sfx('hit', 0.6); return; } const boom = bombs.has(i); b = apply(b, i, me, bombs); if (boom) { bombs.delete(i); const bm = bombMesh.get(i); if (bm) scene.remove(bm); fx.burst(grid.x(i % N), 0.5, grid.z(Math.floor(i / N)), P.coral, 16, 6); ctx.sfx('lose', 1.4); ctx.stage.shake(0.2, 0.2); } else ctx.sfx('thud', 1.3); sync(); next(); };
  return {
    update(dt) {
      fx.update(dt); passNote -= dt; const inp = ctx.input; grid.view(ctx, 0.5, 1, 4.4, 0.2);
      for (const d of discs) if (d) d.position.y += (0.09 - d.position.y) * Math.min(1, dt * 10);
      const ms = !over && turn === 1 ? legal(b, 1) : []; hints.forEach((m, k) => { m.visible = k < ms.length; if (m.visible) m.position.set(grid.x(ms[k] % N), 0.03, grid.z(Math.floor(ms[k] / N))); });
      if (over) return; if (turn === 2) { aiT -= dt; if (aiT <= 0) { const m = best(2, 2, 10); if (m >= 0) place(m, 2); } return; }
      if (!useBot && inp.tap) { const c = grid.pick(inp, 0.1); if (c) place(c.c + c.r * N, 1); }
      ctx.info(`You ${count(1)}  ·  Rival ${count(2)}${rev ? '  ·  Fewest wins' : ''}`);
    },
    bot(dt) { useBot = true; if (over || turn !== 1) return; botT -= dt; if (botT > 0) return; botT = 0.45; const m = best(1, ctx.attract ? 4 : 3, ctx.attract ? 2 : 14); if (m >= 0) place(m, 1); },
  };
}
const bombMesh = new Map<number, THREE.Mesh>(); void box;
