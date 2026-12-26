import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { box, cyl, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp, damp } from '../engine/rng';

// Four in a Row. Version "drop-four": classic drop against the computer, which gets sharper each time you win.
const W = 7, H = 6;
type Board = number[][]; // [col][row], 0 empty, 1 you, 2 computer; row 0 is the bottom

const height = (b: Board, c: number) => { let r = 0; while (r < H && b[c][r]) r++; return r; };
function winLine(b: Board, p: number): [number, number][] | null {
  for (let c = 0; c < W; c++) for (let r = 0; r < H; r++) for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const cells: [number, number][] = [];
    for (let k = 0; k < 4; k++) { const cc = c + dc * k, rr = r + dr * k; if (cc < 0 || cc >= W || rr < 0 || rr >= H || b[cc][rr] !== p) break; cells.push([cc, rr]); }
    if (cells.length === 4) return cells;
  }
  return null;
}
function evaluate(b: Board, p: number): number {
  let s = 0; const o = 3 - p;
  for (let r = 0; r < H; r++) if (b[3][r] === p) s += 3; else if (b[3][r] === o) s -= 3;
  for (let c = 0; c < W; c++) for (let r = 0; r < H; r++) for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const ec = c + dc * 3, er = r + dr * 3; if (ec < 0 || ec >= W || er < 0 || er >= H) continue;
    let mine = 0, theirs = 0; for (let k = 0; k < 4; k++) { const v = b[c + dc * k][r + dr * k]; if (v === p) mine++; else if (v === o) theirs++; }
    if (mine && !theirs) s += mine === 3 ? 6 : mine === 2 ? 2 : 0; else if (theirs && !mine) s -= theirs === 3 ? 7 : theirs === 2 ? 2 : 0;
  }
  return s;
}
const ORDER = [3, 2, 4, 1, 5, 0, 6];
function negamax(b: Board, p: number, depth: number, alpha: number, beta: number): number {
  if (winLine(b, 3 - p)) return -1000 - depth;
  if (depth === 0) return evaluate(b, p);
  let best = -1e9, any = false;
  for (const c of ORDER) { const r = height(b, c); if (r >= H) continue; any = true;
    b[c][r] = p; const v = -negamax(b, 3 - p, depth - 1, -beta, -alpha); b[c][r] = 0;
    if (v > best) best = v; if (v > alpha) alpha = v; if (alpha >= beta) break; }
  return any ? best : 0;
}
/** Best column for player p. `wobble` adds noise so lower levels make mistakes. */
function choose(b: Board, p: number, depth: number, wobble: number, rand: () => number): number {
  let best = -1, bs = -1e9;
  for (const c of ORDER) { const r = height(b, c); if (r >= H) continue;
    b[c][r] = p; const v = -negamax(b, 3 - p, depth - 1, -1e9, 1e9) + (Math.abs(rand() - 0.5) * 2) * wobble; b[c][r] = 0;
    if (v > bs) { bs = v; best = c; } }
  return best;
}

export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx;
  scene.add(slab(80, 80, P.leaf, -0.6));
  const level = ctx.attract ? 2 : clamp(ctx.load('level', 1), 1, 5);
  const col = [0, ctx.colors[0], ctx.colors[2]];
  // The rack: a back panel, dividers between columns, and a base.
  const rack = new THREE.Group(); scene.add(rack);
  const back = box(W + 0.5, H + 0.4, 0.2, 0x3f6fbf, 0.08); back.position.set(0, H / 2 + 0.1, -0.32); rack.add(back);
  for (let c = 0; c <= W; c++) { const d = box(0.14, H + 0.4, 0.5, P.sky, 0.05); d.position.set(c - W / 2, H / 2 + 0.1, -0.12); rack.add(d); }
  const base = box(W + 1.2, 0.5, 1.6, P.sky, 0.15); base.position.set(0, -0.22, 0); rack.add(base);
  for (let c = 0; c < W; c++) for (let r = 0; r < H; r++) { const h = cyl(0.4, 0.4, 0.05, 0x2f5596, 14); h.rotation.x = Math.PI / 2; h.position.set(c - 3, r + 0.6, -0.2); h.castShadow = false; rack.add(h); }
  const cx = (c: number) => c - 3, cy = (r: number) => r + 0.6;

  const board: Board = Array.from({ length: W }, () => new Array(H).fill(0));
  const discs: { m: THREE.Group; y: number; vy: number; c: number; r: number; landed: boolean }[] = [];
  const makeDisc = (p: number): THREE.Group => {
    const g = new THREE.Group(), d = cyl(0.42, 0.42, 0.3, col[p], 16); d.rotation.x = Math.PI / 2; g.add(d);
    const inner = cyl(0.27, 0.27, 0.34, mat(col[p], { rough: 0.5 }), 12); inner.rotation.x = Math.PI / 2; g.add(inner);
    if (p === 2 && ctx.colorBlind) { const ring = box(0.34, 0.34, 0.36, P.ink, 0.03); g.add(ring); } // extra mark for the computer's pieces
    return g;
  };
  const ghost = makeDisc(1); ghost.position.set(0, H + 0.9, 0); scene.add(ghost);
  let turn = 1, cursor = 3, busy = 0, over = false, think = 0, count = 0, win: [number, number][] | null = null, endT = 0, botT = 0.8;
  ctx.info(`Level ${level} · Your turn`);

  const drop = (c: number, p: number): boolean => {
    const r = height(board, c); if (r >= H) return false;
    board[c][r] = p; count++;
    const m = makeDisc(p); m.position.set(cx(c), H + 0.9, 0); scene.add(m);
    discs.push({ m, y: H + 0.9, vy: 0, c, r, landed: false }); busy = 1; ctx.sfx('whoosh');
    return true;
  };
  const afterLanding = () => {
    const last = turn;
    win = winLine(board, last);
    if (win || count === W * H) {
      over = true; endT = 1.3;
      ctx.info(win ? (last === 1 ? 'Four in a row!' : 'The computer made four') : 'Board full');
      if (win && last === 1) { ctx.setScore(100 * level + (W * H - count) * 5); ctx.save('level', Math.min(5, level + 1)); }
      else { ctx.setScore(win ? 0 : 40 * level); if (win) ctx.save('level', Math.max(1, level - 1)); }
      return;
    }
    turn = 3 - turn; ghost.visible = turn === 1;
    if (turn === 2) { think = 0.45; ctx.info(`Level ${level} · Computer is thinking`); } else ctx.info(`Level ${level} · Your turn`);
  };
  const tryPlay = (c: number) => { if (turn === 1 && !busy && !over && drop(c, 1)) ghost.visible = false; };

  stage.setView({ target: [0, H / 2 + 0.5, 0], dir: [0, 0.32, 1], width: W + 1.6, height: H + 5 });
  stage.shadowArea(8, 0, 2, 0);
  const pt = new THREE.Vector3();

  return {
    update(dt) {
      for (const d of discs) if (!d.landed) {
        d.vy -= 42 * dt; d.y += d.vy * dt;
        if (d.y <= cy(d.r)) { d.y = cy(d.r); if (Math.abs(d.vy) > 4) { d.vy = -d.vy * 0.28; ctx.sfx('thud', 1.1); ctx.buzz(10); } else { d.landed = true; busy = 0; afterLanding(); } }
        d.m.position.y = d.y;
      }
      if (win) { const t = performance.now() / 160; for (const d of discs) if (win.some(([c, r]) => c === d.c && r === d.r)) d.m.scale.setScalar(1 + Math.sin(t) * 0.12); }
      if (over) { if (endT > 0 && (endT -= dt) <= 0) { const youWon = !!win && board[win[0][0]][win[0][1]] === 1; ctx.end({ won: win ? youWon : undefined, note: win ? (youWon ? (level < 5 ? `Next time the computer plays at level ${level + 1}.` : 'You beat the top level.') : 'Watch for three in a row with an open end.') : 'A draw. Nobody made four.' }); } return; }
      const inp = ctx.input;
      if (turn === 1 && !busy) {
        if (inp.swipe === 'left') cursor = Math.max(0, cursor - 1); else if (inp.swipe === 'right') cursor = Math.min(W - 1, cursor + 1);
        if (inp.wall(0, pt) && (inp.down || inp.tap || Math.abs(inp.x) + Math.abs(inp.y) > 0) && !inp.keys.size && !inp.swipe && !inp.hit('Space')) { const c = Math.round(pt.x + 3); if (c >= 0 && c < W && (inp.down || inp.tap)) cursor = c; }
        ghost.position.x = damp(ghost.position.x, cx(cursor), 22, dt); ghost.position.y = H + 0.9 + Math.sin(performance.now() / 250) * 0.08;
        if (inp.tap && inp.wall(0, pt)) { const c = Math.round(pt.x + 3); if (c >= 0 && c < W) tryPlay(c); }
        else if (inp.hit('Space') || inp.hit('Enter') || inp.swipe === 'down') tryPlay(cursor);
      }
      if (turn === 2 && !busy && (think -= dt) <= 0) {
        const depth = [0, 2, 3, 4, 5, 6][level], wobble = [0, 9, 5, 2.5, 1, 0][level];
        const c = choose(board, 2, depth, wobble, ctx.rand); if (c >= 0) drop(c, 2);
      }
    },
    bot(dt) {
      if (turn !== 1 || busy || over || (botT -= dt) > 0) return;
      botT = ctx.attract ? 0.9 : 0.3;
      cursor = choose(board, 1, 2, ctx.attract ? 3 : 6, ctx.rand); ghost.position.x = cx(cursor); tryPlay(cursor);
    },
  };
}
