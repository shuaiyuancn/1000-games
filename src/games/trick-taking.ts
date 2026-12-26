import type { Ctx, Game } from '../engine/game';
import { slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx } from '../engine/kit';
import { Card, RANK, SUIT, cardAt, deck52, glideCards, makeCard } from '../engine/cards';

// Trick Taking. Everyone plays one card; you must follow the suit led if you can. The best card takes the trick.
//  hearts-hollow      every heart you take is a point against you, and the queen of spades is thirteen
//  spade-hollow       say how many tricks you will take, then take them: spades beat everything
//  trump-hollow       you and the player opposite are partners: take seven tricks between you
//  misere-hollow      take as few tricks as you can
//  solo-trick-puzzle  both hands are face up: find the line that wins enough tricks
export default function create(ctx: Ctx): Game { return ctx.variant === 'solo-trick-puzzle' ? puzzle(ctx) : table(ctx); }
const hi = (c: Card) => (c.r === 1 ? 14 : c.r);
function table(ctx: Ctx): Game {
  const { scene } = ctx, V = ctx.variant, hearts = V === 'hearts-hollow', spades = V === 'spade-hollow', team = V === 'trump-hollow', mis = V === 'misere-hollow', fx = new Fx(scene), W = 0.98; scene.add(slab(60, 60, hearts ? 0x6b2f3f : spades ? 0x2f3f6b : team ? 0x2f6b4a : 0x4a3f6b, -0.03));
  const trump = spades ? 0 : team ? Math.floor(ctx.rand() * 4) : -1, cards = deck52(ctx.rand).map((d) => makeCard(scene, d.r, d.s, W)), hands: Card[][] = [[], [], [], []]; cards.forEach((c, i) => hands[i % 4].push(c)); hands[0].sort((a, b) => a.s - b.s || hi(a) - hi(b));
  const taken = [0, 0, 0, 0], pts = [0, 0, 0, 0], trick: { c: Card; who: number }[] = [], done: Card[] = []; let turn = Math.floor(ctx.rand() * 4), wait = 0, over = false, useBot = false, botT = 0.6, aiT = 0.6, bid = spades ? 0 : -1, played = 0;
  const btn = spades ? ctx.buttons([2, 3, 4, 5].map((n) => ({ id: 'b' + n, label: `Bid ${n}` })), (id) => { if (!bid && !useBot) setBid(Number(id[1])); }) : null; const setBid = (n: number) => { bid = n; ctx.sfx('tap'); ctx.toast(`You say ${n} tricks`); if (btn) for (const k of [2, 3, 4, 5]) btn.set('b' + k, { disabled: true, active: k === n }); };
  const legal = (who: number) => { if (!trick.length) return hands[who]; const f = hands[who].filter((c) => c.s === trick[0].c.s); return f.length ? f : hands[who]; };
  const power = (c: Card, led: number) => (c.s === trump ? 100 : c.s === led ? 0 : -100) + hi(c);
  const winning = () => trick.reduce((a, b) => (power(b.c, trick[0].c.s) > power(a.c, trick[0].c.s) ? b : a));
  const pen = (c: Card) => (hearts ? (c.s === 1 ? 1 : c.s === 0 && c.r === 12 ? 13 : 0) : 0);
  const choose = (who: number): Card => { const ok = legal(who).slice().sort((a, b) => hi(a) - hi(b)), avoid = hearts || mis, mate = team ? (who + 2) % 4 : -1; if (!trick.length) { if (avoid) return ok[0]; const plain = ok.filter((c) => c.s !== trump); return (plain.length ? plain : ok)[(plain.length ? plain : ok).length - 1]; }
    const led = trick[0].c.s, best = winning(), follows = ok[0].s === led || ok.some((c) => c.s === led);
    if (avoid) { if (follows) { const under = ok.filter((c) => power(c, led) < power(best.c, led)); return under.length ? under[under.length - 1] : trick.length === 3 ? ok[ok.length - 1] : ok[0]; } return ok.slice().sort((a, b) => pen(b) * 20 + hi(b) - pen(a) * 20 - hi(a))[0]; }
    if (best.who === mate) return ok.filter((c) => c.s !== trump)[0] ?? ok[0]; const wins = ok.filter((c) => power(c, led) > power(best.c, led)); return wins.length ? wins[0] : (ok.filter((c) => c.s !== trump)[0] ?? ok[0]); };
  const play = (who: number, c: Card) => { hands[who].splice(hands[who].indexOf(c), 1); c.up = true; trick.push({ c, who }); played++; ctx.sfx('thud', 1.4); if (trick.length === 4) wait = 0.9; else { turn = (who + 1) % 4; aiT = 0.45; } };
  const myScore = () => (hearts ? 26 - pts[0] : mis ? 13 - taken[0] : team ? taken[0] + taken[2] : taken[0]);
  const finish = () => { over = true; let won = false, note = ''; if (hearts) { won = pts[0] <= Math.min(pts[1], pts[2], pts[3]); note = `You took ${pts[0]} points. The others took ${pts[1]}, ${pts[2]} and ${pts[3]}.`; ctx.setScore((26 - pts[0]) * 10 + (won ? 200 : 0)); } else if (spades) { won = taken[0] >= bid; note = won ? `You said ${bid} and took ${taken[0]}.` : `You said ${bid} but took only ${taken[0]}.`; ctx.setScore(won ? bid * 60 + (taken[0] - bid) * 10 + 100 : taken[0] * 10); } else if (team) { const t = taken[0] + taken[2]; won = t >= 7; note = `Your side took ${t} of 13 tricks.`; ctx.setScore(t * 30 + (won ? 200 : 0)); } else { won = taken[0] <= Math.min(taken[1], taken[2], taken[3]); note = `You took ${taken[0]} tricks. The others took ${taken[1]}, ${taken[2]} and ${taken[3]}.`; ctx.setScore((13 - taken[0]) * 20 + (won ? 200 : 0)); } if (won) ctx.sfx('win'); ctx.end({ won, note }); };
  const SEAT = [[0, 1.2], [-1.3, 0], [0, -1.2], [1.3, 0]], HOME = [[0, 9], [-9, 0], [0, -9], [9, 0]];
  return {
    update(dt) { fx.update(dt); const inp = ctx.input; ctx.stage.setView({ target: [0, 0, 1.2], dir: [0, 1, 0.36], width: 9, height: 15 }); ctx.stage.shadowArea(13, 0, 0, 1);
      const ok = !over && turn === 0 && trick.length < 4 && wait <= 0 && bid !== 0 ? legal(0) : []; hands[0].forEach((c, i) => { const n = hands[0].length; c.tx = (i - (n - 1) / 2) * Math.min(0.66, 8 / n); c.tz = 5.6 - (ok.includes(c) ? 0.35 : 0); c.ty = 0.02 + i * 0.02; c.up = true; });
      for (const w of [1, 2, 3]) hands[w].forEach((c, i) => { const n = hands[w].length, o = (i - (n - 1) / 2) * 0.18; c.up = false; c.tx = w === 2 ? o : w === 1 ? -4.1 : 4.1; c.tz = w === 2 ? -4.4 : -0.6 + o; c.ty = 0.02 + i * 0.01; });
      trick.forEach((t, i) => { t.c.tx = SEAT[t.who][0]; t.c.tz = SEAT[t.who][1] - 0.3; t.c.ty = 0.05 + i * 0.03; }); for (const c of done) c.g.visible = Math.hypot(c.g.position.x - c.tx, c.g.position.z - c.tz) > 0.7;
      glideCards(cards, dt); if (over) return;
      if (wait > 0) { wait -= dt; if (wait <= 0) { const w = winning(); taken[w.who]++; for (const t of trick) { pts[w.who] += pen(t.c); t.c.tx = HOME[w.who][0]; t.c.tz = HOME[w.who][1]; done.push(t.c); } ctx.sfx(w.who === 0 || (team && w.who === 2) ? 'coin' : 'blip', 0.9); trick.length = 0; turn = w.who; aiT = 0.5; ctx.setScore(Math.max(0, myScore() * 10)); if (played >= 52) finish(); } return; }
      if (spades && !bid) { ctx.info('How many tricks will you take?'); return; }
      if (turn !== 0) { aiT -= dt; if (aiT <= 0) play(turn, choose(turn)); }
      else if (!useBot && inp.tap) { const c = cardAt(hands[0], inp.ground(0.05)); if (c) { if (ok.includes(c)) play(0, c); else { ctx.sfx('hit', 0.6); ctx.toast(`Follow suit: ${SUIT[trick[0].c.s]}`); } } }
      ctx.info(hearts ? `Points: you ${pts[0]}  ·  ${pts[1]}, ${pts[2]}, ${pts[3]}` : spades ? `Said ${bid}  ·  Taken ${taken[0]}` : team ? `Trumps ${SUIT[trump]}  ·  Your side ${taken[0] + taken[2]}  ·  Rivals ${taken[1] + taken[3]}` : `Tricks: you ${taken[0]}  ·  ${taken[1]}, ${taken[2]}, ${taken[3]}`); },
    bot(dt) { useBot = true; if (over || wait > 0) return; botT -= dt; if (botT > 0) return; botT = 0.35; if (spades && !bid) { setBid(Math.max(2, Math.min(5, hands[0].filter((c) => (c.s === 0 && hi(c) >= 10) || hi(c) >= 13).length))); return; } if (turn !== 0 || trick.length >= 4) return; const ok = legal(0); play(0, !ctx.attract && ctx.rand() < 0.15 ? ok[Math.floor(ctx.rand() * ok.length)] : choose(0)); },
  };
}
function puzzle(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene), W = 1.15; scene.add(slab(60, 60, 0x3f4a6b, -0.03)); let cards: Card[] = [], hands: Card[][] = [[], []], trick: { c: Card; who: number }[] = [], turn = 0, got = 0, need = 0, level = 0, wait = 0, over = false, useBot = false, botT = 0.7, aiT = 0.6, fails = 0, start: Card[][] = [[], []], N = 4;
  const beats = (b: Card, a: Card) => b.s === a.s && hi(b) > hi(a), legal = (h: Card[], led: Card | null) => { if (!led) return h; const f = h.filter((c) => c.s === led.s); return f.length ? f : h; };
  // Most tricks the player (side 0) can still be sure of, with `who` to lead or to answer `led`.
  const best = (h: Card[][], who: number, led: Card | null): number => { if (!h[0].length && !h[1].length) return 0; let v = who === 0 ? -1 : 99; for (const c of legal(h[who], led)) { const nh = [h[0].filter((x) => x !== c), h[1].filter((x) => x !== c)]; let r: number; if (!led) r = best(nh, 1 - who, c); else { const leader = 1 - who, w = beats(c, led) ? who : leader; r = (w === 0 ? 1 : 0) + best(nh, w, null); } v = who === 0 ? Math.max(v, r) : Math.min(v, r); } return v; };
  const load = () => { cards.forEach((c) => scene.remove(c.g)); N = 4 + Math.min(2, level); for (;;) { const d = deck52(ctx.rand).filter((c) => c.s < 3).slice(0, N * 2); hands = [d.slice(0, N), d.slice(N)].map((h) => h.map((c) => makeCard(scene, c.r, c.s, W))); need = best(hands, 0, null); const greedy = hands[0].length; if (need >= 2 && need < greedy) break; hands.flat().forEach((c) => scene.remove(c.g)); } cards = hands.flat(); hands.forEach((h) => h.sort((a, b) => a.s - b.s || hi(a) - hi(b))); start = [hands[0].slice(), hands[1].slice()]; trick = []; turn = 0; got = 0; ctx.toast(`Puzzle ${level + 1}: win ${need} tricks`); };
  const retry = () => { hands = [start[0].slice(), start[1].slice()]; cards.forEach((c) => (c.g.visible = true)); trick = []; turn = 0; got = 0; };
  const play = (who: number, c: Card) => { hands[who].splice(hands[who].indexOf(c), 1); trick.push({ c, who }); ctx.sfx('thud', 1.4); if (trick.length === 2) wait = 0.8; else { turn = 1 - who; aiT = 0.5; } };
  const foe = (): Card => { const led = trick[0]?.c ?? null; let bc = legal(hands[1], led)[0], bv = 99; for (const c of legal(hands[1], led)) { const nh = [hands[0].slice(), hands[1].filter((x) => x !== c)]; let r: number; if (!led) r = best(nh, 0, c); else { const w = beats(c, led) ? 1 : 0; r = (w === 0 ? 1 : 0) + best(nh, w, null); } if (r < bv) { bv = r; bc = c; } } return bc; };
  load();
  return {
    update(dt) { fx.update(dt); const inp = ctx.input; ctx.stage.setView({ target: [0, 0, 0.6], dir: [0, 1, 0.36], width: 9, height: 14 }); ctx.stage.shadowArea(13, 0, 0, 0);
      const ok = !over && turn === 0 && trick.length < 2 && wait <= 0 ? legal(hands[0], trick[0]?.c ?? null) : []; hands.forEach((h, w) => h.forEach((c, i) => { c.tx = (i - (h.length - 1) / 2) * 1.3; c.tz = w ? -4 : 4.6 - (ok.includes(c) ? 0.3 : 0); c.ty = 0.03; })); trick.forEach((t) => { t.c.tx = t.who ? 0.7 : -0.7; t.c.tz = t.who ? -0.4 : 0.6; t.c.ty = 0.05; });
      glideCards(cards, dt); if (over) return;
      if (wait > 0) { wait -= dt; if (wait <= 0) { const w = beats(trick[1].c, trick[0].c) ? trick[1].who : trick[0].who; if (w === 0) { got++; ctx.sfx('coin'); } else ctx.sfx('blip', 0.7); trick.forEach((t) => (t.c.g.visible = false)); trick = []; turn = w; aiT = 0.5; if (!hands[0].length) { if (got >= need) { ctx.addScore(150 + level * 50); level++; fx.burst(0, 0.5, 0, P.sun, 16); if (level >= 4) { over = true; ctx.sfx('win'); ctx.end({ won: true, note: fails ? `All four solved, retries: ${fails}.` : 'All four solved first time.' }); } else load(); } else { fails++; ctx.sfx('lose'); if (fails >= 4) { over = true; ctx.end({ won: false, note: `Four failed tries by puzzle ${level + 1}.` }); } else { ctx.toast(`Only ${got}. Try again for ${need}.`); retry(); } } } } return; }
      if (turn === 1) { aiT -= dt; if (aiT <= 0) play(1, foe()); } else if (!useBot && inp.tap) { const c = cardAt(hands[0], inp.ground(0.05)); if (c) { if (ok.includes(c)) play(0, c); else ctx.sfx('hit', 0.6); } }
      ctx.info(`Puzzle ${level + 1}/4  ·  Tricks ${got}/${need}`); void RANK; },
    bot(dt) { useBot = true; if (over || wait > 0 || turn !== 0 || trick.length >= 2) return; botT -= dt; if (botT > 0) return; botT = 0.45; const led = trick[0]?.c ?? null, ok = legal(hands[0], led); let bc = ok[0], bv = -1; for (const c of ok) { const nh = [hands[0].filter((x) => x !== c), hands[1].slice()]; let r: number; if (!led) r = best(nh, 1, c); else { const w = beats(c, led) ? 0 : 1; r = (w === 0 ? 1 : 0) + best(nh, w, null); } if (r > bv) { bv = r; bc = c; } } play(0, !ctx.attract && ctx.rand() < 0.12 ? ok[Math.floor(ctx.rand() * ok.length)] : bc); },
  };
}
