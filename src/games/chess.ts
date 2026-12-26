import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, cyl, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx, Grid, shuffle } from '../engine/kit';

// Chess. Tap a piece, then tap where it should go.
//  chess-lodge  the full game against the computer, at three levels
//  mate-finder  find the checkmate in one, two or three moves
//  mini-chess   a five by six board for quick games
//  pawn-rush    pawns only: get one to the far side
//  solo-chess   every move must capture, until one piece is left
interface Rules { W: number; H: number; kings: boolean; dbl: boolean; castle: boolean }
interface S { b: number[]; turn: number; cr: boolean[]; ep: number }
interface M { f: number; t: number; flag: number } // flag: 0 plain, 1 en passant, 2 castle short, 3 castle long, 4 double step
const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6, VAL = [0, 100, 320, 330, 500, 900, 0];
const side = (p: number) => (p === 0 ? -1 : p > 8 ? 1 : 0), kind = (p: number) => p & 7;
const KN = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]], DG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], ST = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function attacked(R: Rules, s: S, sq: number, by: number): boolean {
  const { W, H } = R, c = sq % W, r = Math.floor(sq / W), at = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : s.b[x + y * W]), own = by * 8;
  const pr = r + (by === 0 ? 1 : -1); if (at(c - 1, pr) === own + PAWN || at(c + 1, pr) === own + PAWN) return true;
  for (const [dx, dy] of KN) if (at(c + dx, r + dy) === own + KNIGHT) return true;
  for (const [dx, dy] of [...DG, ...ST]) if (at(c + dx, r + dy) === own + KING) return true;
  for (const [dx, dy] of DG) { let x = c + dx, y = r + dy; for (;;) { const p = at(x, y); if (p === -1) break; if (p) { if (p === own + BISHOP || p === own + QUEEN) return true; break; } x += dx; y += dy; } }
  for (const [dx, dy] of ST) { let x = c + dx, y = r + dy; for (;;) { const p = at(x, y); if (p === -1) break; if (p) { if (p === own + ROOK || p === own + QUEEN) return true; break; } x += dx; y += dy; } }
  return false;
}
function pseudo(R: Rules, s: S): M[] {
  const { W, H } = R, out: M[] = [], me = s.turn, fw = me === 0 ? -1 : 1;
  for (let i = 0; i < W * H; i++) { const p = s.b[i]; if (!p || side(p) !== me) continue; const c = i % W, r = Math.floor(i / W), k = kind(p);
    const tryTo = (x: number, y: number): boolean => { if (x < 0 || y < 0 || x >= W || y >= H) return false; const q = s.b[x + y * W]; if (q && side(q) === me) return false; out.push({ f: i, t: x + y * W, flag: 0 }); return !q; };
    if (k === PAWN) { const y = r + fw; if (y >= 0 && y < H) { if (!s.b[c + y * W]) { out.push({ f: i, t: c + y * W, flag: 0 }); const home = me === 0 ? H - 2 : 1; if (R.dbl && r === home && !s.b[c + (y + fw) * W]) out.push({ f: i, t: c + (y + fw) * W, flag: 4 }); } for (const dx of [-1, 1]) { const x = c + dx; if (x < 0 || x >= W) continue; const q = s.b[x + y * W]; if (q && side(q) !== me) out.push({ f: i, t: x + y * W, flag: 0 }); else if (x + y * W === s.ep) out.push({ f: i, t: x + y * W, flag: 1 }); } } }
    else if (k === KNIGHT) for (const [dx, dy] of KN) tryTo(c + dx, r + dy);
    else if (k === KING) { for (const [dx, dy] of [...DG, ...ST]) tryTo(c + dx, r + dy); if (R.castle && c === 4 && r === (me === 0 ? H - 1 : 0) && !attacked(R, s, i, 1 - me)) { if (s.cr[me * 2] && !s.b[i + 1] && !s.b[i + 2] && s.b[i + 3] === me * 8 + ROOK && !attacked(R, s, i + 1, 1 - me)) out.push({ f: i, t: i + 2, flag: 2 }); if (s.cr[me * 2 + 1] && !s.b[i - 1] && !s.b[i - 2] && !s.b[i - 3] && s.b[i - 4] === me * 8 + ROOK && !attacked(R, s, i - 1, 1 - me)) out.push({ f: i, t: i - 2, flag: 3 }); } }
    else { const dirs = k === BISHOP ? DG : k === ROOK ? ST : [...DG, ...ST]; for (const [dx, dy] of dirs) { let x = c + dx, y = r + dy; while (tryTo(x, y)) { x += dx; y += dy; } } } }
  return out;
}
function make(R: Rules, s: S, m: M): S {
  const b = s.b.slice(), { W, H } = R, p = b[m.f], me = s.turn, cr = s.cr.slice(); let ep = -1; b[m.t] = p; b[m.f] = 0;
  if (kind(p) === PAWN) { const r = Math.floor(m.t / W); if (r === 0 || r === H - 1) b[m.t] = me * 8 + (R.kings ? QUEEN : PAWN); if (m.flag === 1) b[m.t + (me === 0 ? W : -W)] = 0; if (m.flag === 4) ep = (m.f + m.t) / 2; }
  if (m.flag === 2) { b[m.t - 1] = b[m.t + 1]; b[m.t + 1] = 0; } if (m.flag === 3) { b[m.t + 1] = b[m.t - 2]; b[m.t - 2] = 0; }
  if (R.castle) { if (kind(p) === KING) cr[me * 2] = cr[me * 2 + 1] = false; for (const q of [m.f, m.t]) { if (q === W * H - 1) cr[0] = false; if (q === W * (H - 1)) cr[1] = false; if (q === W - 1) cr[2] = false; if (q === 0) cr[3] = false; } }
  return { b, turn: 1 - me, cr, ep };
}
const kingSq = (s: S, who: number) => s.b.indexOf(who * 8 + KING);
const inCheck = (R: Rules, s: S, who = s.turn) => R.kings && attacked(R, s, kingSq(s, who), 1 - who);
function legal(R: Rules, s: S): M[] { const ms = pseudo(R, s); if (!R.kings) return ms; return ms.filter((m) => { const n = make(R, s, m); return !attacked(R, n, kingSq(n, s.turn), n.turn); }); }
function evalS(R: Rules, s: S): number { let v = 0; const { W, H } = R; for (let i = 0; i < W * H; i++) { const p = s.b[i]; if (!p) continue; const c = i % W, r = Math.floor(i / W), k = kind(p), w = side(p) === 0, adv = w ? H - 1 - r : r; let x = VAL[k] + (k === PAWN ? adv * (R.kings ? 6 : 30) : k === KING ? 0 : 8 - (Math.abs(c - (W - 1) / 2) + Math.abs(r - (H - 1) / 2)) * 3); if (!R.kings && k === PAWN) x += adv * adv * 4; v += w ? x : -x; } return s.turn === 0 ? v : -v; }
const rushWon = (R: Rules, s: S): number => { for (let c = 0; c < R.W; c++) { if (s.b[c] === PAWN) return 0; if (s.b[c + (R.H - 1) * R.W] === 8 + PAWN) return 1; } return -1; };
function search(R: Rules, s: S, d: number, a: number, b: number): number {
  if (!R.kings) { const w = rushWon(R, s); if (w >= 0) return w === s.turn ? 90000 + d : -90000 - d; }
  if (d === 0) return evalS(R, s); const ms = legal(R, s); if (!ms.length) return !R.kings || inCheck(R, s) ? -90000 - d : 0;
  ms.sort((x, y) => VAL[kind(s.b[y.t])] - VAL[kind(s.b[x.t])]); let best = -1e9;
  for (const m of ms) { const v = -search(R, make(R, s, m), d - 1, -b, -a); if (v > best) best = v; if (v > a) a = v; if (a >= b) break; } return best;
}
function bestMove(R: Rules, s: S, depth: number, noise: number, rand: () => number): M | null { const ms = shuffle(legal(R, s), rand); let best: M | null = null, bv = -1e9; for (const m of ms) { const v = -search(R, make(R, s, m), depth - 1, -1e9, 1e9) + rand() * noise; if (v > bv) { bv = v; best = m; } } return best; }
/** A move that forces checkmate within n of the mover's own moves, or null. */
function forced(R: Rules, s: S, n: number): M | null { for (const m of legal(R, s)) { const s2 = make(R, s, m), rep = legal(R, s2); if (!rep.length) { if (inCheck(R, s2)) return m; continue; } if (n > 1 && rep.every((r) => forced(R, make(R, s2, r), n - 1))) return m; } return null; }
function pieceMesh(p: number): THREE.Group {
  const g = new THREE.Group(), c = side(p) === 0 ? P.cream : 0x4a3f6b, k = kind(p), base = cyl(0.3, 0.36, 0.16, c, 10); base.position.y = 0.08; g.add(base); const add = (m: THREE.Mesh, y: number) => { m.position.y = y; g.add(m); return m; };
  if (k === PAWN) { add(cyl(0.14, 0.24, 0.4, c, 8), 0.35); add(ball(0.2, c, 1), 0.66); }
  else if (k === ROOK) { add(cyl(0.22, 0.26, 0.6, c, 8), 0.45); add(cyl(0.3, 0.3, 0.2, c, 6), 0.85); }
  else if (k === KNIGHT) { add(cyl(0.18, 0.26, 0.4, c, 8), 0.35); const h = add(box(0.26, 0.5, 0.5, c, 0.08), 0.78); h.rotation.x = side(p) === 0 ? -0.5 : 0.5; const e = add(box(0.3, 0.14, 0.14, c, 0.03), 1.08); e.position.z = side(p) === 0 ? 0.1 : -0.1; }
  else if (k === BISHOP) { add(cyl(0.14, 0.26, 0.6, c, 8), 0.45); add(cone(0.22, 0.5, c, 8), 0.98); }
  else if (k === QUEEN) { add(cyl(0.16, 0.28, 0.8, c, 8), 0.55); add(cone(0.3, 0.3, c, 8), 1.0).rotation.x = Math.PI; add(ball(0.13, P.sun, 0), 1.25); }
  else { add(cyl(0.18, 0.28, 0.85, c, 8), 0.58); add(box(0.5, 0.14, 0.14, P.sun), 1.2); add(box(0.14, 0.44, 0.14, P.sun), 1.2); }
  return g;
}
export default function create(ctx: Ctx): Game {
  const V = ctx.variant; if (V === 'solo-chess') return solo(ctx);
  const { scene } = ctx, mate = V === 'mate-finder', mini = V === 'mini-chess', rush = V === 'pawn-rush', full = V === 'chess-lodge', fx = new Fx(scene);
  const R: Rules = mini ? { W: 5, H: 6, kings: true, dbl: false, castle: false } : rush ? { W: 6, H: 6, kings: false, dbl: false, castle: false } : { W: 8, H: 8, kings: true, dbl: !mate, castle: full }, { W, H } = R, grid = new Grid(W, H, 1);
  scene.add(slab(60, 60, 0x3b3350, -0.06)); grid.floor(scene, 0xd9c8a8, 0x8a6f58);
  const start = (): S => { const b: number[] = Array(W * H).fill(0); if (rush) for (let c = 0; c < W; c++) { b[c + W] = 8 + PAWN; b[c + (H - 2) * W] = PAWN; } else if (mini) { [ROOK, KNIGHT, BISHOP, QUEEN, KING].forEach((k, c) => { b[c] = 8 + k; b[c + (H - 1) * W] = k; b[c + W] = 8 + PAWN; b[c + (H - 2) * W] = PAWN; }); } else if (full) { [ROOK, KNIGHT, BISHOP, QUEEN, KING, BISHOP, KNIGHT, ROOK].forEach((k, c) => { b[c] = 8 + k; b[c + 56] = k; b[c + 8] = 8 + PAWN; b[c + 48] = PAWN; }); } return { b, turn: 0, cr: [full, full, full, full], ep: -1 }; };
  let s = start(), sel = -1, targets: M[] = [], over = false, useBot = false, botT = 1, aiT = 0, level = Math.min(3, Math.max(1, Number(ctx.load('level', 1)) || 1)), plies = 0, last: M | null = null, tm = 0;
  // Mate puzzles
  let need = 1, puzzle = 0, misses = 0; const PLAN = [1, 1, 2, 2, 3];
  const genPuzzle = (n: number): S => { const sets = n === 1 ? [[QUEEN], [ROOK, ROOK], [QUEEN, ROOK], [ROOK, BISHOP, KNIGHT]] : n === 2 ? [[QUEEN], [QUEEN, ROOK], [ROOK, ROOK], [QUEEN, BISHOP]] : [[QUEEN], [ROOK, ROOK], [QUEEN, KNIGHT]]; const t0 = performance.now(); for (let tries = 0; tries < 4000 && performance.now() - t0 < (n === 3 ? 1500 : 500); tries++) { const b: number[] = Array(64).fill(0), free = () => { let i = Math.floor(ctx.rand() * 64); while (b[i]) i = Math.floor(ctx.rand() * 64); return i; }; const edge = [0, 7][Math.floor(ctx.rand() * 2)], bk = ctx.rand() < 0.5 ? edge + Math.floor(ctx.rand() * 8) * 8 : Math.floor(ctx.rand() * 8) + edge * 8; b[bk] = 8 + KING; const wk = free(); if (Math.abs(wk % 8 - bk % 8) <= 1 && Math.abs(Math.floor(wk / 8) - Math.floor(bk / 8)) <= 1) continue; b[wk] = KING; for (const k of sets[Math.floor(ctx.rand() * sets.length)]) b[free()] = k; if (ctx.rand() < 0.5) { const i = free(); if (i > 15 && i < 56) b[i] = 8 + PAWN; } const st: S = { b, turn: 0, cr: [false, false, false, false], ep: -1 }; if (attacked(R, st, bk, 0)) continue; if (n > 1 && forced(R, st, n - 1)) continue; if (forced(R, st, n)) return st; } return n > 1 ? genPuzzle(n - 1) : start(); };
  const nextPuzzle = () => { need = PLAN[puzzle]; s = genPuzzle(need); let n = 1; while (n < 3 && !forced(R, s, n)) n++; need = n; last = null; sync(); ctx.toast(`Puzzle ${puzzle + 1}: mate in ${need}`); };
  const meshes: (THREE.Group | null)[] = Array(W * H).fill(null), dots: THREE.Mesh[] = Array.from({ length: 28 }, () => { const m = cyl(0.2, 0.2, 0.06, mat(P.mint, { emissive: 0.6 }), 12); m.visible = false; m.castShadow = false; scene.add(m); return m; }), marks = [0, 1].map(() => { const m = box(0.98, 0.04, 0.98, mat(P.sun, { opacity: 0.45 })); m.castShadow = false; m.visible = false; scene.add(m); return m; });
  const px = (i: number) => grid.x(i % W), pz = (i: number) => grid.z(Math.floor(i / W));
  function sync() { for (let i = 0; i < W * H; i++) { if (meshes[i]) scene.remove(meshes[i]!); meshes[i] = null; if (s.b[i]) { const g = pieceMesh(s.b[i]); g.position.set(px(i), 0, pz(i)); scene.add(g); meshes[i] = g; } } marks.forEach((m, k) => { m.visible = !!last; if (last) m.position.set(px(k ? last.t : last.f), 0.03, pz(k ? last.t : last.f)); }); }
  if (mate) nextPuzzle(); else sync();
  const btn = full ? ctx.buttons([{ id: 'l1', label: 'Easy' }, { id: 'l2', label: 'Medium' }, { id: 'l3', label: 'Hard' }], (id) => { level = Number(id[1]); ctx.save('level', level); showLevel(); ctx.sfx('tap'); }) : null; const showLevel = () => { if (btn) for (let l = 1; l <= 3; l++) btn.set('l' + l, { active: level === l }); }; showLevel();
  const material = () => { let v = 0; for (const p of s.b) if (p) v += side(p) === 0 ? VAL[kind(p)] : -VAL[kind(p)]; return v; };
  const finish = (won: boolean | undefined, note: string) => { if (over) return; over = true; if (won) { ctx.addScore(500 * (full ? level : 1)); ctx.sfx('win'); } ctx.end({ won: won ?? (ctx.score > 0 ? undefined : false), note }); };
  const after = () => { plies++; const ms = legal(R, s); if (!R.kings) { const w = rushWon(R, s); if (w >= 0) return finish(w === 0, w === 0 ? 'A pawn made it across.' : 'A rival pawn got through.'); if (!ms.length) return finish(s.turn === 1, s.turn === 1 ? 'The rival has no move left.' : 'You have no move left.'); } else if (!ms.length) { if (inCheck(R, s)) return finish(s.turn === 1, s.turn === 1 ? `Checkmate in ${Math.ceil(plies / 2)} moves.` : 'Checkmated.'); return finish(undefined, 'Stalemate: a draw.'); } else if (plies >= 160) { const m = material(); return finish(m > 150 ? true : m < -150 ? false : undefined, 'Move limit reached: decided on material.'); } else if (inCheck(R, s)) { ctx.toast('Check'); ctx.sfx('blip', 0.7); } };
  const play = (m: M) => { const cap = s.b[m.t] || (m.flag === 1 ? 1 : 0), mover = s.turn; s = make(R, s, m); last = m; sync(); if (cap) { fx.burst(px(m.t), 0.5, pz(m.t), mover === 0 ? P.sun : P.coral, 8); ctx.sfx('hit', 1.1); if (mover === 0) ctx.addScore(Math.max(10, VAL[kind(cap)] / 10)); } else ctx.sfx('thud', 1.3); };
  const human = (m: M) => { if (mate) { const before = s; play(m); const rep = legal(R, s); if (!rep.length && inCheck(R, s)) { ctx.addScore(100 * PLAN[puzzle]); ctx.sfx('win'); puzzle++; if (puzzle >= PLAN.length) return finish(true, misses ? `All five puzzles solved, slips: ${misses}.` : 'All five puzzles solved without a slip.'); aiT = -1; fx.after(0.9, nextPuzzle); return; } const good = need > 1 && rep.length && rep.every((r) => forced(R, make(R, s, r), need - 1)); if (!good) { misses++; ctx.sfx('lose'); ctx.toast(misses >= 3 ? 'Three slips' : `That does not force mate in ${need}. Try again.`); s = before; last = null; fx.after(0.5, sync); if (misses >= 3) finish(false, `Three slips on puzzle ${puzzle + 1}.`); return; } need--; const worst = rep.find((r) => !forced(R, make(R, s, r), Math.max(1, need - 1))) ?? rep[Math.floor(ctx.rand() * rep.length)]; fx.after(0.45, () => { if (!over) play(worst); }); return; }
    play(m); after(); if (!over) aiT = 0.45; };
  return {
    update(dt) {
      fx.update(dt); tm += dt; const inp = ctx.input; grid.view(ctx, 0.55, 1, full ? 5.5 : 4.5, 0.2);
      dots.forEach((d, i) => { const t = targets[i]; d.visible = !!t && sel >= 0; if (t) d.position.set(px(t.t), s.b[t.t] ? 1.5 : 0.06, pz(t.t)); }); for (let i = 0; i < W * H; i++) if (meshes[i]) meshes[i]!.position.y = i === sel ? 0.3 + Math.sin(tm * 8) * 0.04 : 0;
      if (over) return;
      if (!mate && s.turn === 1) { aiT -= dt; if (aiT <= 0) { const d = full ? level : rush ? 3 : 2, m = bestMove(R, s, d, full && level === 1 ? 120 : rush ? 40 : 25, ctx.rand); if (m) { play(m); after(); } sel = -1; } return; }
      if (mate && (s.turn === 1 || fx.busy)) return;
      if (!useBot && inp.tap) { const c = grid.pick(inp, 0.1); if (c) { const i = c.c + c.r * W, m = targets.find((t) => t.t === i); if (sel >= 0 && m) { sel = -1; targets = []; human(m); } else if (s.b[i] && side(s.b[i]) === 0) { sel = i; targets = legal(R, s).filter((t) => t.f === i); ctx.sfx('blip'); } else { sel = -1; targets = []; } } }
      ctx.info(mate ? `Puzzle ${puzzle + 1}/5  ·  Mate in ${need}  ·  Slips ${misses}/3` : rush ? 'Get a pawn to the far side' : `Move ${Math.floor(plies / 2) + 1}${full ? '  ·  ' + ['Easy', 'Medium', 'Hard'][level - 1] : ''}`);
    },
    bot(dt) { useBot = true; if (over || s.turn !== 0 || fx.busy) return; botT -= dt; if (botT > 0) return; botT = 0.5; let m: M | null; if (mate) { m = !ctx.attract && ctx.rand() < 0.12 ? legal(R, s)[0] : forced(R, s, need); if (!m) m = legal(R, s)[0]; } else m = bestMove(R, s, rush ? 4 : mini ? 3 : 2, ctx.attract ? 10 : 50, ctx.rand); if (m) human(m); },
  };
}
function solo(ctx: Ctx): Game {
  const { scene } = ctx, N = 5, R: Rules = { W: N, H: N, kings: false, dbl: false, castle: false }, grid = new Grid(N, N, 1.15), fx = new Fx(scene); scene.add(slab(60, 60, 0x3b3350, -0.06)); grid.floor(scene, 0xd9c8a8, 0x8a6f58);
  let b: number[] = [], meshes: (THREE.Group | null)[] = Array(N * N).fill(null), sel = -1, level = 0, over = false, useBot = false, botT = 1, undo: number[][] = [], tm = 0, sol: [number, number][] = [];
  const canCap = (bd: number[], f: number, t: number) => { if (!bd[f] || !bd[t] || f === t) return false; const tmp = bd.slice(); tmp[t] = 8 + PAWN; return pseudo(R, { b: tmp.map((p, i) => (i === t ? p : p ? kind(p) : 0)), turn: 0, cr: [], ep: -1 }).some((m) => m.f === f && m.t === t); };
  // Built backwards from one piece: each step un-captures, so the puzzle always has an answer.
  const gen = (n: number) => { for (;;) { const bd: number[] = Array(N * N).fill(0); bd[Math.floor(ctx.rand() * N * N)] = [KNIGHT, BISHOP, ROOK, QUEEN][Math.floor(ctx.rand() * 4)]; const path: [number, number][] = []; let ok = true; for (let k = 1; k < n && ok; k++) { ok = false; for (let tries = 0; tries < 60 && !ok; tries++) { const occ = bd.map((p, i) => (p ? i : -1)).filter((i) => i >= 0), sq = occ[Math.floor(ctx.rand() * occ.length)], t = Math.floor(ctx.rand() * N * N); if (bd[t]) continue; const test = bd.slice(), mover = test[sq]; test[t] = mover; test[sq] = [PAWN, KNIGHT, KNIGHT, BISHOP, ROOK, QUEEN, KING][Math.floor(ctx.rand() * 7)]; if (kind(mover) === PAWN && Math.floor(sq / N) === 0) continue; if (!canCap(test, t, sq)) continue; bd.splice(0, bd.length, ...test); path.unshift([t, sq]); ok = true; } } if (ok) { sol = path; return bd; } } };
  const sync = () => { for (let i = 0; i < N * N; i++) { if (meshes[i]) scene.remove(meshes[i]!); meshes[i] = null; if (b[i]) { const g = pieceMesh(b[i]); g.scale.setScalar(1.1); g.position.set(grid.x(i % N), 0, grid.z(Math.floor(i / N))); scene.add(g); meshes[i] = g; } } };
  const load = () => { b = gen(5 + level); undo = []; sel = -1; sync(); ctx.toast(`Board ${level + 1}: ${5 + level} pieces`); }; load();
  const stuck = () => { const occ = b.map((p, i) => (p ? i : -1)).filter((i) => i >= 0); return !occ.some((f) => occ.some((t) => canCap(b, f, t))); };
  const move = (f: number, t: number) => { if (!canCap(b, f, t)) { ctx.sfx('hit', 0.7); return false; } undo.push(b.slice()); b[t] = b[f]; b[f] = 0; ctx.addScore(20); ctx.sfx('hit', 1.2); fx.burst(grid.x(t % N), 0.5, grid.z(Math.floor(t / N)), P.sun, 8); sync(); if (b.filter(Boolean).length === 1) { level++; ctx.addScore(100); ctx.sfx('win'); if (level >= 4) { over = true; ctx.end({ won: true, note: 'All four boards solved.' }); } else fx.after(0.8, load); } else if (stuck()) { ctx.toast('No captures left: board reset'); ctx.sfx('lose'); ctx.addScore(-20 * undo.length); b = undo[0]; undo = []; fx.after(0.6, sync); resets++; if (resets >= 4) { over = true; ctx.end({ won: false, note: `Stuck four times on board ${level + 1}.` }); } } return true; };
  let resets = 0; const btn = ctx.buttons([{ id: 'undo', label: 'Undo' }], () => { if (undo.length && !over) { b = undo.pop()!; ctx.addScore(-20); sel = -1; sync(); ctx.sfx('tap'); } }); void btn;
  return {
    update(dt) { fx.update(dt); tm += dt; const inp = ctx.input; grid.view(ctx, 0.55, 1.2, 5, 0.2); for (let i = 0; i < N * N; i++) if (meshes[i]) meshes[i]!.position.y = i === sel ? 0.3 + Math.sin(tm * 8) * 0.04 : 0; if (over || fx.busy) return;
      if (!useBot && inp.tap) { const c = grid.pick(inp, 0.1); if (c) { const i = c.c + c.r * N; if (sel >= 0 && i !== sel && b[i]) { if (!move(sel, i)) sel = i; else sel = -1; } else if (b[i]) { sel = i; ctx.sfx('blip'); } else sel = -1; } }
      ctx.info(`Board ${level + 1}/4  ·  Pieces ${b.filter(Boolean).length}`); },
    bot(dt) { useBot = true; if (over || fx.busy) return; botT -= dt; if (botT > 0) return; botT = 0.6; const step = sol[undo.length]; if (step && canCap(b, step[0], step[1]) && (ctx.attract || ctx.rand() > 0.1)) { move(step[0], step[1]); return; } const occ = b.map((p, i) => (p ? i : -1)).filter((i) => i >= 0); for (const f of shuffle(occ.slice(), ctx.rand)) for (const t of occ) if (canCap(b, f, t)) { move(f, t); return; } },
  };
}
