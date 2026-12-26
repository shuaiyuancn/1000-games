import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { box, cyl, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx, label, shuffle } from '../engine/kit';
import { Card, RANK, SUIT, cardAt, deck52, glideCards, makeCard } from '../engine/cards';

// Shedding. Be the first to get rid of every card.
//  colour-clash       match the colour or the number: skips, draw-twos and wild cards
//  crazy-eights-camp  match the suit or the rank: eights are wild
//  climbing-cards     beat the last play with something higher, or pass
//  bluff-barn         cards go down unseen and you may lie about them
//  speed-piles        no turns: play one up or one down as fast as you can
export default function create(ctx: Ctx): Game { const V = ctx.variant; return V === 'climbing-cards' ? climb(ctx) : V === 'bluff-barn' ? bluff(ctx) : V === 'speed-piles' ? speed(ctx) : match(ctx); }
const fan = (h: Card[], x: number, z: number, up: boolean, spread = 0.2, vertical = false) => h.forEach((c, i) => { const o = (i - (h.length - 1) / 2) * spread; c.up = up; c.tx = x + (vertical ? 0 : o); c.tz = z + (vertical ? o : 0); c.ty = 0.02 + i * 0.012; });
const handRow = (h: Card[], z: number, lift: (c: Card) => number) => h.forEach((c, i) => { const per = Math.min(11, h.length), row = Math.floor(i / 11), n = row === Math.floor((h.length - 1) / 11) ? h.length - row * 11 : per; c.up = true; c.tx = (i % 11 - (n - 1) / 2) * Math.min(0.78, 8 / Math.max(n, 1)); c.tz = z + row * 1.0 - lift(c); c.ty = 0.02 + i * 0.015 + row * 0.2; });
function match(ctx: Ctx): Game {
  const { scene } = ctx, clash = ctx.variant === 'colour-clash', fx = new Fx(scene), W = 1; scene.add(slab(60, 60, clash ? 0x3b3350 : 0x2f6b4a, -0.03));
  const CC = [P.coral, P.sky, P.sun, P.mint], CN = ['red', 'blue', 'yellow', 'green'];
  // In Colour Clash a card's suit is its colour; rank 10 is skip, 11 is draw two, and suit 4 is wild.
  const mkClash = (r: number, s: number): Card => { const h = W * 1.4, g = new THREE.Group(), body = box(W, 0.04, h, s === 4 ? 0x2b2540 : CC[s], 0.02), bk = box(W * 0.86, 0.045, h * 0.9, 0x5d5d70, 0.02), t = s === 4 ? '★' : r === 10 ? '⊘' : r === 11 ? '+2' : String(r), a = label(t, W * 0.5, '#ffffff'), b = label(t, W * 0.8, '#ffffff'); body.position.y = 0.02; bk.position.y = 0.022; a.position.set(-W * 0.22, 0.045, -h * 0.32); b.position.set(0, 0.045, h * 0.1); g.add(body, bk, a, b); scene.add(g); return { r, s, g, up: true, tx: 0, ty: 0, tz: 0, w: W, h }; };
  let deck: Card[]; if (clash) { const d: [number, number][] = []; for (let s = 0; s < 4; s++) { for (let r = 0; r <= 9; r++) d.push([r, s]); for (let r = 1; r <= 9; r += 2) d.push([r, s]); d.push([10, s], [11, s]); } for (let k = 0; k < 4; k++) d.push([12, 4]); deck = shuffle(d, ctx.rand).map(([r, s]) => mkClash(r, s)); } else deck = deck52(ctx.rand).map((d) => makeCard(scene, d.r, d.s, W));
  const all = deck.slice(), hands: Card[][] = [[], [], []]; for (let k = 0; k < 7; k++) for (const h of hands) h.push(deck.pop()!); const pile: Card[] = []; let first = deck.pop()!; while (clash ? first.s === 4 || first.r >= 10 : first.r === 8) { deck.unshift(first); first = deck.pop()!; } pile.push(first);
  let col = first.s, turn = 0, over = false, useBot = false, botT = 0.6, aiT = 0.7, drew = false; const chip = cyl(0.35, 0.35, 0.1, P.white, 12); chip.position.set(2.2, 0.05, -1); scene.add(chip);
  const isWild = (c: Card) => (clash ? c.s === 4 : c.r === 8), ok = (c: Card) => { const t = pile[pile.length - 1]; return isWild(c) || c.s === col || (c.r === t.r && !isWild(t)); };
  const take = (who: number, n: number) => { for (let k = 0; k < n; k++) { if (!deck.length) { const top = pile.pop()!; deck = shuffle(pile.splice(0), ctx.rand); pile.push(top); if (!deck.length) return; } hands[who].push(deck.pop()!); } };
  const sortHand = () => hands[0].sort((a, b) => a.s - b.s || a.r - b.r); sortHand();
  const next = (skip = false) => { turn = (turn + (skip ? 2 : 1)) % 3; aiT = 0.7; drew = false; };
  const play = (who: number, c: Card) => { hands[who].splice(hands[who].indexOf(c), 1); pile.push(c); col = c.s; ctx.sfx('thud', 1.4); if (who === 0) ctx.addScore(10); if (isWild(c)) { const cnt = [0, 1, 2, 3].map((s) => hands[who].filter((x) => x.s === s).length); col = cnt.indexOf(Math.max(...cnt)); ctx.toast(`${who === 0 ? 'You pick' : 'Rival picks'} ${clash ? CN[col] : SUIT[col]}`); }
    if (!hands[who].length) { over = true; const won = who === 0; if (won) { ctx.addScore(300); ctx.sfx('win'); } ctx.end({ won, note: won ? 'Hand emptied first.' : `A rival went out. You had ${hands[0].length} cards left.` }); return; }
    if (clash && c.r === 11 && c.s !== 4) { const v = (who + 1) % 3; take(v, 2); if (v === 0) { sortHand(); ctx.toast('You draw two and miss a turn'); } next(true); } else if (clash && c.r === 10) { if ((who + 1) % 3 === 0) ctx.toast('You are skipped'); next(true); } else next(); };
  const drawTurn = (who: number) => { take(who, 1); ctx.sfx('blip'); if (who === 0) sortHand(); const c = hands[who].find(ok); if (who !== 0 && c) play(who, c); else if (who === 0 && c) drew = true; else next(); };
  return {
    update(dt) { fx.update(dt); const inp = ctx.input; ctx.stage.setView({ target: [0, 0, 1], dir: [0, 1, 0.36], width: 9, height: 15 }); ctx.stage.shadowArea(13, 0, 0, 1);
      handRow(hands[0], 5.2, (c) => (!over && turn === 0 && ok(c) ? 0.3 : 0)); fan(hands[1], -2.6, -4.6, false); fan(hands[2], 2.6, -4.6, false); deck.forEach((c, i) => { c.up = false; c.tx = -1.2; c.tz = -1; c.ty = 0.02 + i * 0.004; }); pile.forEach((c, i) => { c.up = true; c.tx = 0.6; c.tz = -1; c.ty = 0.02 + i * 0.004; });
      chip.material = chipMat(clash ? CC[col] : col === 1 || col === 2 ? P.coral : 0x2b2540);
      glideCards(all, dt); if (over) return;
      if (turn !== 0) { aiT -= dt; if (aiT <= 0) { const h = hands[turn], c = h.filter(ok).sort((a, b) => (isWild(a) ? 1 : 0) - (isWild(b) ? 1 : 0) || b.r - a.r)[0]; if (c) play(turn, c); else drawTurn(turn); } }
      else if (!useBot && inp.tap) { const p = inp.ground(0.05), c = cardAt(hands[0], p); if (c) { if (ok(c)) play(0, c); else ctx.sfx('hit', 0.6); } else if (p && Math.abs(p.x + 1.2) < 0.7 && Math.abs(p.z + 1) < 0.9) { if (drew) next(); else drawTurn(0); } }
      ctx.info(`${clash ? 'Colour' : 'Suit'} ${clash ? CN[col] : SUIT[col]}  ·  Rivals ${hands[1].length} and ${hands[2].length}${turn === 0 ? (drew ? '  ·  Play or tap deck to pass' : '') : ''}`); void RANK; },
    bot(dt) { useBot = true; if (over || turn !== 0) return; botT -= dt; if (botT > 0) return; botT = 0.4; const c = hands[0].filter(ok).sort((a, b) => (isWild(a) ? 1 : 0) - (isWild(b) ? 1 : 0))[0]; if (c && (ctx.attract || ctx.rand() > 0.1 || drew)) play(0, c); else if (drew) next(); else drawTurn(0); },
  };
}
const chipMats = new Map<number, THREE.Material>(); function chipMat(c: number): THREE.Material { let m = chipMats.get(c); if (!m) { m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }); chipMats.set(c, m); } return m; }
function climb(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene), W = 1; scene.add(slab(60, 60, 0x6b4a2f, -0.03)); const val = (c: Card) => (c.r + 10) % 13, all = deck52(ctx.rand).slice(0, 39).map((d) => makeCard(scene, d.r, d.s, W)), hands: Card[][] = [[], [], []]; all.forEach((c, i) => hands[i % 3].push(c)); hands.forEach((h) => h.sort((a, b) => val(a) - val(b)));
  let turn = Math.floor(ctx.rand() * 3), cur: { n: number; v: number; who: number } | null = null, passes = 0, shown: Card[] = [], old: Card[] = [], sel: Card[] = [], over = false, useBot = false, botT = 0.6, aiT = 0.8;
  const legalSel = (cs: Card[]) => cs.length >= 1 && cs.length <= 2 && cs.every((c) => c.r === cs[0].r) && (!cur || (cs.length === cur.n && val(cs[0]) > cur.v));
  const lay = (who: number, cs: Card[]) => { for (const c of cs) hands[who].splice(hands[who].indexOf(c), 1); old.push(...shown); shown = cs; cur = { n: cs.length, v: val(cs[0]), who }; passes = 0; sel = []; ctx.sfx('thud', 1.4); if (who === 0) ctx.addScore(10 * cs.length); if (!hands[who].length) { over = true; const won = who === 0; if (won) { ctx.addScore(300); ctx.sfx('win'); } ctx.end({ won, note: won ? 'You climbed out first.' : `A rival went out. You had ${hands[0].length} cards left.` }); return; } turn = (who + 1) % 3; aiT = 0.8; };
  const pass = (who: number) => { passes++; if (who === 0) ctx.toast('You pass'); turn = (who + 1) % 3; aiT = 0.8; if (passes >= 2 && cur) { turn = cur.who; cur = null; passes = 0; old.push(...shown); shown = []; ctx.sfx('whoosh'); } };
  const pickAI = (h: Card[]): Card[] | null => { const groups = new Map<number, Card[]>(); for (const c of h) groups.set(c.r, [...(groups.get(c.r) ?? []), c]); const gs = [...groups.values()].sort((a, b) => val(a[0]) - val(b[0])); if (!cur) { const pair = gs.find((g) => g.length >= 2 && val(g[0]) < 7); return pair ? pair.slice(0, 2) : [gs[0][0]]; } const g = gs.find((x) => x.length >= cur!.n && val(x[0]) > cur!.v); return g ? g.slice(0, cur.n) : null; };
  const btn = ctx.buttons([{ id: 'play', label: 'Play' }, { id: 'pass', label: 'Pass' }], (id) => { if (over || useBot || turn !== 0) return; if (id === 'play') { if (legalSel(sel)) lay(0, sel.slice()); else ctx.sfx('hit', 0.6); } else if (cur) pass(0); });
  return {
    update(dt) { fx.update(dt); const inp = ctx.input; ctx.stage.setView({ target: [0, 0, 1], dir: [0, 1, 0.36], width: 9, height: 15 }); ctx.stage.shadowArea(13, 0, 0, 1);
      handRow(hands[0], 4.6, (c) => (sel.includes(c) ? 0.4 : 0)); fan(hands[1], -2.6, -4.6, false); fan(hands[2], 2.6, -4.6, false); shown.forEach((c, i) => { c.up = true; c.tx = (i - (shown.length - 1) / 2) * 1.1; c.tz = -1; c.ty = 0.3; }); old.forEach((c) => { c.tx = 0; c.tz = -12; });
      glideCards(all, dt); btn.set('play', { disabled: turn !== 0 || !legalSel(sel) }); btn.set('pass', { disabled: turn !== 0 || !cur }); if (over) return;
      if (turn !== 0) { aiT -= dt; if (aiT <= 0) { const p = pickAI(hands[turn]); if (p) lay(turn, p); else pass(turn); } }
      else if (!useBot && inp.tap) { const c = cardAt(hands[0], inp.ground(0.05)); if (c) { if (sel.includes(c)) sel.splice(sel.indexOf(c), 1); else { if (sel.length && sel[0].r !== c.r) sel = []; if (sel.length < 2) sel.push(c); } ctx.sfx('tap'); } }
      ctx.info(`${cur ? `Beat ${cur.n === 2 ? 'a pair of ' : ''}${RANK[shown[0].r]}` : turn === 0 ? 'Your lead: one card or a pair' : 'Rival leads'}  ·  Rivals ${hands[1].length}, ${hands[2].length}`); },
    bot(dt) { useBot = true; if (over || turn !== 0) return; botT -= dt; if (botT > 0) return; botT = 0.4; const p = pickAI(hands[0]); if (p && (ctx.attract || !cur || ctx.rand() > 0.15)) lay(0, p); else if (cur) pass(0); else lay(0, [hands[0][0]]); },
  };
}
function bluff(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene), W = 1.05; scene.add(slab(60, 60, 0x6b5a2f, -0.03)); const all = shuffle(deck52(ctx.rand).filter((d) => d.r <= 6), ctx.rand).map((d) => makeCard(scene, d.r, d.s, W)), hands: Card[][] = [[], [], []]; all.forEach((c, i) => hands[i % 3].push(c)); hands[0].sort((a, b) => a.r - b.r);
  let turn = 0, want = 1, pile: Card[] = [], last: { who: number; cs: Card[] } | null = null, phase: 'play' | 'ask' | 'show' = 'play', sel: Card[] = [], wait = 0, over = false, useBot = false, botT = 0.6, aiT = 0.9, plays = 0, pending: (() => void) | null = null;
  const resolve = (caller: number) => { const lie = last!.cs.some((c) => c.r !== want), loser = lie ? last!.who : caller; last!.cs.forEach((c) => (c.up = true)); phase = 'show'; wait = 1.3; ctx.sfx(lie ? 'hit' : 'blip'); ctx.toast(`${lie ? 'A lie' : 'True'}! ${loser === 0 ? 'You take' : 'A rival takes'} the pile`); if (caller === 0 && lie) ctx.addScore(40); if (last!.who === 0 && !lie) ctx.addScore(40); pending = () => { hands[loser].push(...pile); pile = []; hands[0].sort((a, b) => a.r - b.r); advance(); }; };
  const advance = () => { const who = last!.who; if (!hands[who].length) { over = true; const won = who === 0; if (won) { ctx.addScore(300); ctx.sfx('win'); } ctx.end({ won, note: won ? 'Your last card got through.' : `A rival emptied their hand. You held ${hands[0].length}.` }); return; } if (plays >= 45) { over = true; const won = hands[0].length <= Math.min(hands[1].length, hands[2].length); ctx.end({ won, note: `Time called: you hold ${hands[0].length}, rivals ${hands[1].length} and ${hands[2].length}.` }); return; } want = want % 6 + 1; turn = (who + 1) % 3; phase = 'play'; aiT = 0.9; last = null; };
  const put = (who: number, cs: Card[]) => { for (const c of cs) { hands[who].splice(hands[who].indexOf(c), 1); c.up = false; pile.push(c); } last = { who, cs }; plays++; sel = []; ctx.sfx('thud', 1.3); if (who === 0) ctx.addScore(5 * cs.length);
    // Rivals decide whether to call.
    const callers = [1, 2].filter((a) => a !== who).filter((a) => { const held = hands[a].filter((c) => c.r === want).length; return held + cs.length > 4 || ctx.rand() < (hands[who].length === 0 ? 0.7 : 0.14 + cs.length * 0.05); }); if (callers.length) { wait = 0.7; phase = 'show'; pending = () => resolve(callers[0]); } else if (who !== 0) phase = 'ask'; else { wait = 0.6; phase = 'show'; pending = advance; } };
  const btn = ctx.buttons([{ id: 'a', label: 'Play' }, { id: 'b', label: 'Let it go' }], (id) => { if (over || useBot) return; if (phase === 'play' && turn === 0 && id === 'a' && sel.length) put(0, sel.slice()); else if (phase === 'ask') { if (id === 'a') resolve(0); else { phase = 'show'; wait = 0.2; pending = advance; } } });
  return {
    update(dt) { fx.update(dt); const inp = ctx.input; ctx.stage.setView({ target: [0, 0, 1], dir: [0, 1, 0.36], width: 9, height: 15 }); ctx.stage.shadowArea(13, 0, 0, 1);
      handRow(hands[0], 4.6, (c) => (sel.includes(c) ? 0.4 : 0)); fan(hands[1], -2.6, -4.6, false); fan(hands[2], 2.6, -4.6, false); pile.forEach((c, i) => { const mine = last?.cs.includes(c); c.tx = mine ? (last!.cs.indexOf(c) - (last!.cs.length - 1) / 2) * 1.15 : -2.6 + (i % 5) * 0.1; c.tz = mine ? -0.6 : -1.4; c.ty = 0.02 + i * 0.01; if (!mine) c.up = false; });
      glideCards(all, dt); btn.set('a', { label: phase === 'ask' ? 'Call bluff' : `Play as ${RANK[want]}`, disabled: !(phase === 'ask' || (phase === 'play' && turn === 0 && sel.length > 0)) }); btn.set('b', { disabled: phase !== 'ask' });
      if (over) return; if (phase === 'show') { wait -= dt; if (wait <= 0) { const f = pending; pending = null; f?.(); } return; }
      if (phase === 'play' && turn !== 0) { aiT -= dt; if (aiT <= 0) { const h = hands[turn], real = h.filter((c) => c.r === want); put(turn, real.length ? real.slice(0, 2) : [h[Math.floor(ctx.rand() * h.length)]]); } }
      else if (phase === 'play' && !useBot && inp.tap) { const c = cardAt(hands[0], inp.ground(0.05)); if (c) { if (sel.includes(c)) sel.splice(sel.indexOf(c), 1); else if (sel.length < 2) sel.push(c); ctx.sfx('tap'); } }
      ctx.info(phase === 'ask' ? `Rival says ${last!.cs.length} × ${RANK[want]}` : `Needed: ${RANK[want]}  ·  Pile ${pile.length}  ·  Rivals ${hands[1].length}, ${hands[2].length}`); },
    bot(dt) { useBot = true; if (over || phase === 'show') return; botT -= dt; if (botT > 0) return; botT = 0.45; if (phase === 'ask') { const held = hands[0].filter((c) => c.r === want).length; if (held + last!.cs.length > 4 || ctx.rand() < 0.2) resolve(0); else { phase = 'show'; wait = 0.2; pending = advance; } } else if (turn === 0) { const real = hands[0].filter((c) => c.r === want); put(0, real.length ? real.slice(0, 2) : [hands[0][hands[0].length - 1]]); } },
  };
}
function speed(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene), W = 1.2; scene.add(slab(60, 60, 0x2f4a6b, -0.03)); const all = deck52(ctx.rand).map((d) => makeCard(scene, d.r, d.s, W)), stock = [all.slice(0, 20), all.slice(20, 40)], spare = all.slice(40), hands: Card[][] = [[], []], piles: Card[][] = [[spare.pop()!], [spare.pop()!]];
  let over = false, useBot = false, botT = 0.6, aiT = 1.6, stuckT = 0, tm = 0; const refill = (p: number) => { while (hands[p].length < 5 && stock[p].length) hands[p].push(stock[p].pop()!); }; refill(0); refill(1);
  const fits = (c: Card, pile: Card[]) => { const d = Math.abs(c.r - pile[pile.length - 1].r); return d === 1 || d === 12; }, can = (p: number) => hands[p].some((c) => piles.some((q) => fits(c, q)));
  const play = (p: number, c: Card): boolean => { const q = piles.find((x) => fits(c, x)); if (over || !q) { if (p === 0) ctx.sfx('hit', 0.6); return false; } hands[p].splice(hands[p].indexOf(c), 1); q.push(c); refill(p); ctx.sfx(p === 0 ? 'pop' : 'blip', p === 0 ? 1.1 : 0.7); if (p === 0) ctx.addScore(10); stuckT = 0; if (!hands[p].length && !stock[p].length) { over = true; const won = p === 0; if (won) { ctx.addScore(300); ctx.sfx('win'); } ctx.end({ won, note: won ? `Out first in ${Math.round(tm)} seconds.` : `The rival got out first. You had ${hands[0].length + stock[0].length} cards left.` }); } return true; };
  return {
    update(dt) { fx.update(dt); tm += dt; const inp = ctx.input; ctx.stage.setView({ target: [0, 0, 0.6], dir: [0, 1, 0.36], width: 9, height: 14.5 }); ctx.stage.shadowArea(13, 0, 0, 0);
      for (const p of [0, 1]) { hands[p].forEach((c, i) => { c.up = p === 0; c.tx = (i - (hands[p].length - 1) / 2) * (p ? 0.9 : 1.45); c.tz = p ? -4.8 : 4.6; c.ty = 0.02 + i * 0.01; }); stock[p].forEach((c, i) => { c.up = false; c.tx = p ? -3.4 : 3.4; c.tz = p ? -2.6 : 2.4; c.ty = 0.02 + i * 0.006; }); } piles.forEach((q, k) => q.forEach((c, i) => { c.up = true; c.tx = k ? 0.9 : -0.9; c.tz = -0.2; c.ty = 0.02 + i * 0.006; })); spare.forEach((c, i) => { c.up = false; c.tx = -3.4; c.tz = -0.2 + i * 0.0; c.ty = 0.02 + i * 0.006; });
      glideCards(all, dt, 18); if (over) return;
      aiT -= dt; if (aiT <= 0) { aiT = Math.max(0.7, 1.7 - tm * 0.01) * (0.7 + ctx.rand() * 0.6); const c = hands[1].find((x) => piles.some((q) => fits(x, q))); if (c) play(1, c); }
      if (!can(0) && !can(1)) { stuckT += dt; if (stuckT > 1.2) { stuckT = 0; for (const q of piles) { const c = spare.pop() ?? q.shift()!; q.push(c); } ctx.sfx('whoosh'); ctx.toast('Nobody can play: new cards'); } }
      if (!useBot && inp.tap) { const c = cardAt(hands[0], inp.ground(0.05)); if (c) play(0, c); }
      ctx.info(`You ${hands[0].length + stock[0].length}  ·  Rival ${hands[1].length + stock[1].length}`); },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = ctx.attract ? 0.7 : 0.9 + ctx.rand() * 0.9; const c = hands[0].find((x) => piles.some((q) => fits(x, q))); if (c) play(0, c); },
  };
}
