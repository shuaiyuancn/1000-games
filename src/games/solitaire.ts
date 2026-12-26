import type { Ctx, Game } from '../engine/game';
import { box, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx, shuffle } from '../engine/kit';
import { Card, cardAt, deck52, glideCards, isRed, makeCard } from '../engine/cards';

// Solitaire. Tap a card and it goes to the best place it is allowed to go.
//  klondike-cabin   seven columns, build the four suits up from the ace
//  spider-cabin     build full king-to-ace runs in the columns
//  free-cell-cabin  every card face up and four spare spaces
//  pyramid-cabin    remove pairs that add up to thirteen
//  three-peaks      take cards one higher or one lower than the last
export default function create(ctx: Ctx): Game { const V = ctx.variant; return V === 'pyramid-cabin' ? pyramid(ctx) : V === 'three-peaks' ? peaks(ctx) : V === 'spider-cabin' ? spider(ctx) : columns(ctx); }
const felt = (ctx: Ctx, c = 0x2f6b4a) => ctx.scene.add(slab(60, 60, c, -0.03));
const view = (ctx: Ctx, w: number, h: number, dz = 0) => { ctx.stage.setView({ target: [0, 0, dz], dir: [0, 1, 0.32], width: w, height: h }); ctx.stage.shadowArea(13, 0, 0, dz); };
const spot = (ctx: Ctx, x: number, z: number, w: number) => { const m = box(w, 0.02, w * 1.4, mat(0x1f4a33, { opacity: 0.6 }), 0.04); m.position.set(x, 0, z); m.castShadow = false; ctx.scene.add(m); };
function columns(ctx: Ctx): Game {
  const { scene } = ctx, free = ctx.variant === 'free-cell-cabin', NC = free ? 8 : 7, W = free ? 0.98 : 1.1, GAP = W + 0.1, fx = new Fx(scene); felt(ctx);
  const cards: Card[] = deck52(ctx.rand).map((d) => makeCard(scene, d.r, d.s, W)), tab: Card[][] = Array.from({ length: NC }, () => []), found: Card[][] = [[], [], [], []], stock: Card[] = [], waste: Card[] = [], cells: (Card | null)[] = [null, null, null, null];
  const cx = (i: number) => (i - (NC - 1) / 2) * GAP, TOPZ = -5.2, TABZ = -3.2;
  if (free) cards.forEach((c, i) => tab[i % NC].push(c)); else { let k = 0; for (let i = 0; i < 7; i++) for (let j = 0; j <= i; j++) { const c = cards[k++]; c.up = j === i; tab[i].push(c); } while (k < 52) { cards[k].up = false; stock.push(cards[k++]); } }
  for (let i = 0; i < NC; i++) spot(ctx, cx(i), TABZ, W); for (let s = 0; s < 4; s++) spot(ctx, cx(NC - 4 + s), TOPZ, W); if (free) for (let s = 0; s < 4; s++) spot(ctx, cx(s), TOPZ, W); else spot(ctx, cx(0), TOPZ, W);
  let over = false, useBot = false, botT = 0.6, moves = 0, idle = 0;
  const canFound = (c: Card) => found[c.s].length === c.r - 1, canTab = (c: Card, col: Card[]) => (col.length ? (() => { const t = col[col.length - 1]; return t.up && isRed(t.s) !== isRed(c.s) && t.r === c.r + 1; })() : free || c.r === 13);
  const toFound = (c: Card) => { found[c.s].push(c); ctx.addScore(10); ctx.sfx('coin', 0.9 + c.r * 0.03); fx.burst(cx(NC - 4 + c.s), 0.3, TOPZ, P.sun, 4); };
  const flip = (col: Card[]) => { const t = col[col.length - 1]; if (t && !t.up) { t.up = true; ctx.addScore(5); } };
  const won = () => { if (found.every((f) => f.length === 13)) { over = true; ctx.addScore(500); ctx.sfx('win'); ctx.end({ won: true, note: `Solved in ${moves} moves.` }); } };
  const isRun = (col: Card[], k: number) => { for (let i = k; i < col.length - 1; i++) if (!(col[i].up && isRed(col[i].s) !== isRed(col[i + 1].s) && col[i].r === col[i + 1].r + 1)) return false; return col[k].up; };
  /** Moves the tapped card (and any run below it) to the best allowed place. */
  const tap = (c: Card, tabOnly = false): boolean => { if (over) return false; if (stock.includes(c)) { draw(); return true; }
    const wi = waste.indexOf(c), ci = cells.indexOf(c), col = tab.find((t) => t.includes(c)), k = col ? col.indexOf(c) : -1; if (wi >= 0 && wi !== waste.length - 1) return false; if (!col && wi < 0 && ci < 0) return false; if (col && !isRun(col, k)) return false;
    const single = !col || k === col.length - 1, take = () => { if (wi >= 0) waste.pop(); else if (ci >= 0) cells[ci] = null; else { const run = col!.splice(k); flip(col!); return run; } return [c]; };
    if (single && !tabOnly && canFound(c)) { take(); toFound(c); moves++; won(); return true; }
    const size = col ? col.length - k : 1, room = free ? (cells.filter((x) => !x).length + 1) * (2 ** tab.filter((t) => !t.length).length) : 99;
    const order = tab.map((t, i) => i).filter((i) => tab[i] !== col && canTab(c, tab[i]) && size <= (free && !tab[i].length ? room / 2 : room)).sort((a, b) => (tab[b].length ? 1 : 0) - (tab[a].length ? 1 : 0));
    const dest = order.find((i) => tab[i].length || !(col && k === 0)); if (dest !== undefined) { tab[dest].push(...take()); moves++; ctx.sfx('thud', 1.4); return true; }
    if (free && single && ci < 0 && !tabOnly) { const f = cells.indexOf(null); if (f >= 0) { take(); cells[f] = c; moves++; ctx.sfx('tap'); return true; } }
    ctx.sfx('hit', 0.6); return false; };
  const draw = () => { if (stock.length) { const c = stock.pop()!; c.up = true; waste.push(c); ctx.sfx('blip'); } else if (waste.length) { while (waste.length) { const c = waste.pop()!; c.up = false; stock.push(c); } ctx.sfx('whoosh'); } };
  ctx.buttons([{ id: 'end', label: 'Finish' }], () => { if (!over && !useBot) { over = true; ctx.end({ won: false, note: `${found.reduce((s, f) => s + f.length, 0)} of 52 cards put away.` }); } });
  return {
    update(dt) { fx.update(dt); const inp = ctx.input; view(ctx, NC * GAP + 0.5, 15.5, 0.4);
      tab.forEach((col, i) => { const step = Math.min(0.5, 8.4 / Math.max(1, col.length)); let z = TABZ; col.forEach((c, j) => { c.tx = cx(i); c.tz = z; c.ty = 0.02 + j * 0.03; z += c.up ? step : 0.22; }); });
      found.forEach((f, s) => f.forEach((c, j) => { c.tx = cx(NC - 4 + s); c.tz = TOPZ; c.ty = 0.02 + j * 0.01; })); stock.forEach((c, j) => { c.tx = cx(0); c.tz = TOPZ; c.ty = 0.02 + j * 0.005; }); waste.forEach((c, j) => { c.tx = cx(1) + Math.max(0, j - (waste.length - 3)) * 0.28; c.tz = TOPZ; c.ty = 0.02 + j * 0.005; }); cells.forEach((c, s) => { if (c) { c.tx = cx(s); c.tz = TOPZ; c.ty = 0.03; } });
      glideCards(cards, dt); if (over) return; if (!useBot && inp.tap) { const p = inp.ground(0.05), c = cardAt(cards, p); if (c) tap(c); else if (!free && p && Math.abs(p.x - cx(0)) < W / 2 && Math.abs(p.z - TOPZ) < W * 0.7) draw(); }
      ctx.info(`Put away ${found.reduce((s, f) => s + f.length, 0)}/52  ·  Moves ${moves}`); },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = 0.22; const give = () => { over = true; ctx.end({ won: false, note: `${found.reduce((s, f) => s + f.length, 0)} of 52 cards put away.` }); };
      for (const src of [...tab.map((t) => t[t.length - 1]), waste[waste.length - 1], ...cells]) if (src && canFound(src)) { tap(src); idle = 0; return; }
      for (const col of shuffle(tab.slice(), ctx.rand)) { if (!col.length) continue; let k = col.length - 1; while (k > 0 && isRun(col, k - 1)) k--; if (!free && k === 0 && col[0].r === 13) continue; const c = col[k]; const below = col[k - 1]; if (free && below && below.up && isRed(below.s) !== isRed(c.s) && below.r === c.r + 1) continue; if (tab.some((t) => t !== col && t.length && canTab(c, t)) && tap(c, true)) { idle = free ? idle + 1 : 0; if (idle > 60) give(); return; } }
      for (const c of cells) if (c && tab.some((t) => t.length && canTab(c, t)) && tap(c, true)) { idle++; return; }
      if (!free) { const w = waste[waste.length - 1]; if (w && tab.some((t) => canTab(w, t)) && tap(w, true)) { idle = 0; return; } if (stock.length + waste.length === 0 || idle > (stock.length + waste.length) * 2 + 4) { give(); return; } idle++; draw(); return; }
      const tops = tab.filter((t) => t.length).map((t) => t[t.length - 1]); idle += 4; if (cells.includes(null) && tops.length && idle < 60) { tap(tops[Math.floor(ctx.rand() * tops.length)]); return; } give(); },
  };
}
function spider(ctx: Ctx): Game {
  const { scene } = ctx, NC = 10, W = 0.8, GAP = 0.86, fx = new Fx(scene); felt(ctx, 0x2f4a6b);
  const cards: Card[] = shuffle(Array.from({ length: 104 }, (_, i) => i % 13 + 1), ctx.rand).map((r) => makeCard(scene, r, 0, W)), tab: Card[][] = Array.from({ length: NC }, () => []), stock: Card[] = []; let k = 0; for (let i = 0; i < NC; i++) for (let j = 0; j < (i < 4 ? 6 : 5); j++) { const c = cards[k++]; c.up = j === (i < 4 ? 5 : 4); tab[i].push(c); } while (k < 104) { cards[k].up = false; stock.push(cards[k++]); }
  const cx = (i: number) => (i - (NC - 1) / 2) * GAP, TABZ = -4.6, SZ = 5.6; let over = false, useBot = false, botT = 0.6, runs = 0, moves = 0;
  const isRun = (col: Card[], from: number) => { for (let i = from; i < col.length - 1; i++) if (col[i].r !== col[i + 1].r + 1 || !col[i].up) return false; return col[from].up; };
  const settle = (col: Card[]) => { const t = col[col.length - 1]; if (t && !t.up) { t.up = true; ctx.addScore(5); } if (col.length >= 13 && col[col.length - 13].r === 13 && isRun(col, col.length - 13)) { const done = col.splice(col.length - 13); for (const c of done) { c.g.visible = false; } runs++; ctx.addScore(100); ctx.sfx('win'); fx.burst(cx(tab.indexOf(col)), 0.4, 0, P.sun, 16); const t2 = col[col.length - 1]; if (t2 && !t2.up) t2.up = true; if (runs >= 8) { over = true; ctx.addScore(300); ctx.end({ won: true, note: `All eight runs built in ${moves} moves.` }); } } };
  const tap = (c: Card): boolean => { if (over) return false; if (stock.includes(c)) { deal(); return true; } const col = tab.find((t) => t.includes(c)); if (!col) return false; const from = col.indexOf(c); if (!isRun(col, from)) { ctx.sfx('hit', 0.6); return false; } const fits = tab.filter((t) => t !== col && t.length && t[t.length - 1].r === c.r + 1).sort((a, b) => b.length - a.length), dest = fits[0] ?? (from > 0 ? tab.find((t) => !t.length) : undefined); if (!dest) { ctx.sfx('hit', 0.6); return false; } dest.push(...col.splice(from)); moves++; ctx.sfx('thud', 1.4); settle(col); settle(dest); return true; };
  const deal = () => { if (!stock.length || over) return; for (let i = 0; i < NC && stock.length; i++) { const c = stock.pop()!; c.up = true; tab[i].push(c); } ctx.sfx('whoosh'); tab.forEach(settle); };
  const give = () => { if (over) return; over = true; ctx.end({ won: false, note: `${runs} of 8 runs built.` }); }; ctx.buttons([{ id: 'deal', label: 'Deal a row' }, { id: 'end', label: 'Finish' }], (id) => { if (useBot) return; if (id === 'deal') deal(); else give(); });
  return {
    update(dt) { fx.update(dt); const inp = ctx.input; view(ctx, NC * GAP + 0.3, 15.5, 0.3);
      tab.forEach((col, i) => { const step = Math.min(0.42, 8.6 / Math.max(1, col.length)); let z = TABZ; col.forEach((c, j) => { c.tx = cx(i); c.tz = z; c.ty = 0.02 + j * 0.03; z += c.up ? step : 0.16; }); }); stock.forEach((c, j) => { c.tx = cx(9) - Math.floor(j / 10) * 0.25; c.tz = SZ; c.ty = 0.02 + j * 0.004; });
      glideCards(cards, dt); if (over) return; if (!useBot && inp.tap) { const c = cardAt(cards, inp.ground(0.05)); if (c) tap(c); } ctx.info(`Runs ${runs}/8  ·  Deals left ${Math.ceil(stock.length / 10)}`); },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = 0.2; for (const col of shuffle(tab.slice(), ctx.rand)) { if (!col.length) continue; let from = col.length - 1; while (from > 0 && isRun(col, from - 1)) from--; const c = col[from], below = col[from - 1]; if (below && below.up && below.r === c.r + 1) continue; const fit = tab.some((t) => t !== col && t.length && t[t.length - 1].r === c.r + 1); if ((fit || (from > 0 && tab.some((t) => !t.length))) && tap(c)) return; } if (stock.length) deal(); else give(); },
  };
}
function pyramid(ctx: Ctx): Game {
  const { scene } = ctx, W = 1.05, fx = new Fx(scene); felt(ctx, 0x6b4a2f);
  const cards: Card[] = deck52(ctx.rand).map((d) => makeCard(scene, d.r, d.s, W)); interface Slot { c: Card; row: number; i: number; gone: boolean } const pyr: Slot[] = []; let k = 0; for (let row = 0; row < 7; row++) for (let i = 0; i <= row; i++) pyr.push({ c: cards[k++], row, i, gone: false }); const stock = cards.slice(k), waste: Card[] = []; stock.forEach((c) => (c.up = false));
  let sel: Card | null = null, passes = 1, over = false, useBot = false, botT = 0.6, cleared = 0; const SZ = 5.3;
  const open = (s: Slot) => !s.gone && !pyr.some((o) => !o.gone && o.row === s.row + 1 && (o.i === s.i || o.i === s.i + 1));
  const avail = (): Card[] => [...pyr.filter(open).map((s) => s.c), ...(waste.length ? [waste[waste.length - 1]] : [])];
  const remove = (c: Card) => { const s = pyr.find((q) => q.c === c); if (s) { s.gone = true; cleared++; } else waste.pop(); c.g.visible = false; fx.burst(c.tx, 0.3, c.tz, P.sun, 5); };
  const check = () => { if (pyr.every((s) => s.gone)) { over = true; ctx.addScore(300 + stock.length * 5); ctx.sfx('win'); ctx.end({ won: true, note: 'The pyramid is cleared.' }); } };
  const stuck = () => { const a = avail(); return !a.some((c) => c.r === 13 || a.some((o) => o !== c && o.r + c.r === 13)); };
  const tap = (c: Card) => { if (over) return; if (stock.includes(c)) { draw(); return; } if (!avail().includes(c)) { ctx.sfx('hit', 0.6); return; } if (c.r === 13) { remove(c); ctx.addScore(15); ctx.sfx('pop'); sel = null; check(); return; } if (sel && sel !== c && sel.r + c.r === 13) { remove(sel); remove(c); ctx.addScore(20); ctx.sfx('coin'); sel = null; check(); return; } sel = sel === c ? null : c; ctx.sfx('blip'); };
  const draw = () => { if (over) return; sel = null; if (stock.length) { const c = stock.pop()!; c.up = true; waste.push(c); ctx.sfx('blip'); } else if (passes > 0 && waste.length) { passes--; while (waste.length) { const c = waste.pop()!; c.up = false; stock.push(c); } ctx.sfx('whoosh'); } if (!stock.length && passes <= 0 && stuck()) { over = true; ctx.end({ won: false, note: `${28 - cleared} cards left in the pyramid.` }); } };
  return {
    update(dt) { fx.update(dt); const inp = ctx.input; view(ctx, 8.6, 15, 0.6);
      for (const s of pyr) { s.c.tx = (s.i - s.row / 2) * 1.14; s.c.tz = -4.6 + s.row * 1.02; s.c.ty = 0.02 + s.row * 0.03 + (s.c === sel ? 0.3 : 0); } stock.forEach((c, j) => { c.tx = -1.4; c.tz = SZ; c.ty = 0.02 + j * 0.005; }); waste.forEach((c, j) => { c.tx = 0.6; c.tz = SZ; c.ty = 0.02 + j * 0.005 + (c === sel ? 0.3 : 0); });
      glideCards(cards, dt); if (over) return; if (!useBot && inp.tap) { const p = inp.ground(0.05), c = cardAt(cards, p); if (c) tap(c); else if (p && Math.abs(p.x + 1.4) < 0.6 && Math.abs(p.z - SZ) < 0.8) draw(); } ctx.info(`Stock ${stock.length}  ·  Redeals ${passes}`); },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = 0.3; const a = avail(), kg = a.find((c) => c.r === 13); if (kg) { tap(kg); return; } for (const c of a) { const o = a.find((q) => q !== c && q.r + c.r === 13); if (o) { sel = null; tap(c); tap(o); return; } } draw(); },
  };
}
function peaks(ctx: Ctx): Game {
  const { scene } = ctx, W = 0.84, fx = new Fx(scene); felt(ctx, 0x2f5a6b);
  const cards: Card[] = deck52(ctx.rand).map((d) => makeCard(scene, d.r, d.s, W)); interface Slot { c: Card; row: number; x: number; gone: boolean } const lay: Slot[] = [], xs = [[1.5, 4.5, 7.5], [1, 2, 4, 5, 7, 8], [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5, 8.5], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]]; let k = 0; xs.forEach((row, r) => row.forEach((x) => lay.push({ c: cards[k++], row: r, x, gone: false }))); const stock = cards.slice(k), waste: Card[] = [stock.pop()!]; stock.forEach((c) => (c.up = false));
  let streak = 0, over = false, useBot = false, botT = 0.6; const SZ = 3.4;
  const open = (s: Slot) => !s.gone && !lay.some((o) => !o.gone && o.row === s.row + 1 && Math.abs(o.x - s.x) < 0.6), fits = (c: Card) => { const t = waste[waste.length - 1].r, d = Math.abs(c.r - t); return d === 1 || d === 12; };
  const tap = (c: Card) => { if (over) return; if (stock.includes(c)) { draw(); return; } const s = lay.find((q) => q.c === c); if (!s || !open(s) || !fits(c)) { ctx.sfx('hit', 0.6); return; } s.gone = true; waste.push(c); streak++; ctx.addScore(10 * streak); ctx.sfx('pop', 0.9 + streak * 0.06); if (lay.every((q) => q.gone)) { over = true; ctx.addScore(300 + stock.length * 10); ctx.sfx('win'); ctx.end({ won: true, note: `All three peaks cleared with ${stock.length} cards in hand.` }); } };
  const draw = () => { if (over) return; if (stock.length) { const c = stock.pop()!; c.up = true; waste.push(c); streak = 0; ctx.sfx('blip'); } if (!stock.length && !lay.some((s) => open(s) && fits(s.c))) { over = true; ctx.end({ won: false, note: `${lay.filter((s) => !s.gone).length} cards left on the peaks.` }); } };
  return {
    update(dt) { fx.update(dt); const inp = ctx.input; view(ctx, 9, 14, 0.4);
      for (const s of lay) { if (s.gone) continue; s.c.up = open(s); s.c.tx = (s.x - 4.5) * 0.88; s.c.tz = -4 + s.row * 0.8; s.c.ty = 0.02 + s.row * 0.03; } stock.forEach((c, j) => { c.tx = -1.6 + j * 0.03; c.tz = SZ; c.ty = 0.02 + j * 0.005; }); waste.forEach((c, j) => { c.up = true; c.tx = 0.8; c.tz = SZ; c.ty = 0.02 + j * 0.005; });
      glideCards(cards, dt); if (over) return; if (!useBot && inp.tap) { const p = inp.ground(0.05), c = cardAt(cards, p); if (c) tap(c); } ctx.info(`Stock ${stock.length}  ·  Streak ${streak}`); },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = 0.3; const ok = lay.filter((s) => open(s) && fits(s.c)); if (ok.length) tap(ok[Math.floor(ctx.rand() * ok.length)].c); else draw(); },
  };
}
