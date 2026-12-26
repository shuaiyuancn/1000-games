import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx, label, setLabel } from '../engine/kit';
import { Card, cardAt, deck52, glideCards, makeCard } from '../engine/cards';

// Twenty-One. Get as close to twenty-one as you can without going over. No stakes, just points.
//  campfire-twenty-one  five hands against the dealer
//  column-twenty-one    place each card in one of five columns: twenty-one clears a column
//  dungeon-twenty-one   your total is the damage you deal to the monster
//  dice-twenty-one      roll dice instead of drawing cards: roll again or stop
//  path-twenty-one      walk across a grid of cards adding them up
export default function create(ctx: Ctx): Game { const V = ctx.variant; return V === 'column-twenty-one' ? columns(ctx) : V === 'dice-twenty-one' ? dice(ctx) : V === 'path-twenty-one' ? path(ctx) : duel(ctx); }
const total = (cs: { r: number }[]) => { let t = 0, aces = 0; for (const c of cs) { t += c.r === 1 ? 11 : Math.min(10, c.r); if (c.r === 1) aces++; } while (t > 21 && aces) { t -= 10; aces--; } return t; };
function duel(ctx: Ctx): Game {
  const { scene } = ctx, dungeon = ctx.variant === 'dungeon-twenty-one', fx = new Fx(scene), W = 1.25; scene.add(slab(60, 60, dungeon ? 0x3b3350 : 0x2f6b4a, -0.03));
  let deck: Card[] = [], all: Card[] = [], me: Card[] = [], dealer: Card[] = [], round = 0, wins = 0, phase: 'play' | 'dealer' | 'show' = 'play', wait = 0, over = false, useBot = false, botT = 0.7, hp = 40, mon = 0, mhp = 30;
  const MON = [{ n: 'Slime', hp: 30, at: 6, c: P.mint }, { n: 'Bat', hp: 45, at: 8, c: P.grape }, { n: 'Ogre', hp: 60, at: 11, c: P.coral }]; const body = ball(1.1, P.mint, 1), e1 = ball(0.18, P.white, 0), e2 = ball(0.18, P.white, 0); e1.position.set(-0.4, 0.3, 0.95); e2.position.set(0.4, 0.3, 0.95); const monster = new THREE.Group(); monster.add(body, e1, e2); monster.position.set(0, 1.2, -4.2); if (dungeon) scene.add(monster);
  const fresh = () => { all.forEach((c) => scene.remove(c.g)); deck = deck52(ctx.rand).map((d) => { const c = makeCard(scene, d.r, d.s, W); c.g.position.set(-5, 0, -2); c.tx = -5; c.tz = -2; return c; }); all = deck.slice(); };
  const deal = () => { if (deck.length < 12) fresh(); me.concat(dealer).forEach((c) => { c.tx = 8; }); me = [deck.pop()!, deck.pop()!]; dealer = dungeon ? [] : [deck.pop()!, deck.pop()!]; if (!dungeon) dealer[1].up = false; phase = 'play'; if (dungeon) { body.material = mat(MON[mon].c); } if (!dungeon && total(me) === 21) stand(); };
  const settle = () => { const t = total(me), d = total(dealer); phase = 'show'; wait = 1.5; if (dungeon) { const m = MON[mon]; if (t > 21) { hp -= m.at * 2; ctx.toast(`Bust! The ${m.n} hits for ${m.at * 2}`); ctx.sfx('hit'); ctx.stage.shake(0.25, 0.2); } else { const dmg = t === 21 ? 42 : t; mhp -= dmg; ctx.addScore(dmg * 2); fx.burst(0, 1.4, -4, m.c, 12); ctx.sfx('shoot'); if (mhp > 0) { const back = t >= 17 ? Math.ceil(m.at / 2) : m.at; hp -= back; ctx.toast(`You hit for ${dmg}. It hits back for ${back}`); } else ctx.toast(`You hit for ${dmg}. The ${m.n} falls!`); } return; }
    const res = t > 21 ? -1 : d > 21 || t > d ? 1 : t === d ? 0 : -1; if (res > 0) { wins++; ctx.addScore(t === 21 && me.length === 2 ? 150 : 100); ctx.sfx('coin'); ctx.toast(t === 21 && me.length === 2 ? 'Twenty-one!' : 'You win the hand'); } else if (res === 0) { ctx.addScore(30); ctx.toast('A tie'); } else { ctx.sfx('hit', 0.8); ctx.toast(t > 21 ? 'Bust' : 'Dealer wins the hand'); } };
  function stand() { if (phase !== 'play') return; if (dungeon) { settle(); return; } phase = 'dealer'; dealer[1].up = true; wait = 0.6; }
  const hit = () => { if (phase !== 'play' || over) return; me.push(deck.pop()!); ctx.sfx('thud', 1.4); if (total(me) >= 21) { if (dungeon || total(me) > 21) settle(); else stand(); } };
  const btn = ctx.buttons([{ id: 'hit', label: 'Hit' }, { id: 'stand', label: dungeon ? 'Strike' : 'Stand' }], (id) => { if (useBot || over) return; if (id === 'hit') hit(); else stand(); });
  fresh(); deal();
  return {
    update(dt) { fx.update(dt); const inp = ctx.input; void inp; ctx.stage.setView({ target: [0, 0, 0.4], dir: [0, 1, 0.36], width: 9, height: 14.5 }); ctx.stage.shadowArea(13, 0, 0, 0);
      me.forEach((c, i) => { c.up = true; c.tx = (i - (me.length - 1) / 2) * 1.1; c.tz = 3; c.ty = 0.02 + i * 0.02; }); dealer.forEach((c, i) => { c.up = i !== 1 || phase !== 'play'; c.tx = (i - (dealer.length - 1) / 2) * 1.1; c.tz = -3.2; c.ty = 0.02 + i * 0.02; }); deck.forEach((c, i) => { c.up = false; c.tx = -3.4; c.tz = 0; c.ty = 0.02 + i * 0.004; });
      glideCards(all, dt); if (dungeon) { monster.position.y = 1.2 + Math.sin(performance.now() / 300) * 0.1; monster.scale.setScalar(0.8 + mon * 0.2); } btn.set('hit', { disabled: phase !== 'play' }); btn.set('stand', { disabled: phase !== 'play' });
      if (over) return;
      if (phase === 'dealer') { wait -= dt; if (wait <= 0) { if (total(dealer) < 17) { dealer.push(deck.pop()!); ctx.sfx('thud', 1.2); wait = 0.6; } else settle(); } }
      else if (phase === 'show') { wait -= dt; if (wait <= 0) { if (dungeon) { if (hp <= 0) { over = true; ctx.end({ won: false, note: `Beaten by the ${MON[mon].n}.` }); return; } if (mhp <= 0) { mon++; ctx.addScore(100); if (mon >= 3) { over = true; ctx.addScore(hp * 5); ctx.sfx('win'); ctx.end({ won: true, note: `All three monsters beaten with ${hp} health left.` }); return; } mhp = MON[mon].hp; } deal(); } else { round++; if (round >= 5) { over = true; const won = wins >= 3; if (won) { ctx.addScore(200); ctx.sfx('win'); } ctx.end({ won, note: `You won ${wins} of 5 hands.` }); return; } deal(); } } }
      ctx.info(dungeon ? `You ${Math.max(0, hp)}  ·  ${MON[Math.min(2, mon)].n} ${Math.max(0, mhp)}  ·  Hand ${total(me)}` : `${round + 1}/5  ·  You ${total(me)}  ·  Dealer ${phase === 'play' ? '?' : total(dealer)}  ·  Won ${wins}`); },
    bot(dt) { useBot = true; if (over || phase !== 'play') return; botT -= dt; if (botT > 0) return; botT = 0.5; if (total(me) < (ctx.attract ? 16 : 13 + Math.floor(ctx.rand() * 6))) hit(); else stand(); },
  };
}
function columns(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene), W = 1.2, NC = 5; scene.add(slab(60, 60, 0x4a3f6b, -0.03)); const deck = deck52(ctx.rand).map((d) => makeCard(scene, d.r, d.s, W)), all = deck.slice(), cols: Card[][] = Array.from({ length: NC }, () => []), gone: Card[] = []; let cur: Card | null = deck.pop()!, strikes = 0, cleared = 0, over = false, useBot = false, botT = 0.7;
  const cx = (i: number) => (i - 2) * 1.55, sums = Array.from({ length: NC }, (_, i) => { const l = label('0', 0.9, '#ffffff'); l.position.set(cx(i), 0.05, -5.3); scene.add(l); const pad = box(W + 0.1, 0.02, 7, mat(0x2b2540, { opacity: 0.4 }), 0.05); pad.position.set(cx(i), 0, -1.4); pad.castShadow = false; scene.add(pad); return l; });
  const place = (i: number) => { if (over || !cur) return; const col = cols[i]; col.push(cur); const t = total(col); ctx.sfx('thud', 1.4); if (t > 21) { strikes++; gone.push(...col.splice(0)); ctx.sfx('hit'); ctx.toast('Bust'); ctx.stage.shake(0.15, 0.15); } else if (t === 21 || col.length >= 5) { cleared++; ctx.addScore(t === 21 ? 100 + (col.length === 2 ? 100 : 0) : 60); gone.push(...col.splice(0)); ctx.sfx('coin'); fx.burst(cx(i), 0.4, -2, P.sun, 12); } else ctx.addScore(2);
    cur = deck.pop() ?? null; if (strikes >= 3) { over = true; ctx.end({ note: `Three busts. ${cleared} columns cleared.` }); } else if (!cur) { over = true; ctx.addScore(200); ctx.sfx('win'); ctx.end({ won: true, note: `Whole deck placed. ${cleared} columns cleared.` }); } };
  return {
    update(dt) { fx.update(dt); const inp = ctx.input; ctx.stage.setView({ target: [0, 0, 0.2], dir: [0, 1, 0.36], width: 8.6, height: 15 }); ctx.stage.shadowArea(13, 0, 0, 0);
      cols.forEach((col, i) => { col.forEach((c, j) => { c.tx = cx(i); c.tz = -4.2 + j * 0.75; c.ty = 0.02 + j * 0.03; }); setLabel(sums[i], String(total(col)), '#ffffff'); }); deck.forEach((c, j) => { c.up = false; c.tx = -2.4; c.tz = 5; c.ty = 0.02 + j * 0.004; }); if (cur) { cur.up = true; cur.tx = 0; cur.tz = 5; cur.ty = 0.3; } for (const c of gone) { c.tx = 9; c.tz = -2; }
      glideCards(all, dt); if (over) return; if (!useBot && inp.tap) { const p = inp.ground(0.05); if (p && p.z < 3.6) { const i = Math.round(p.x / 1.55 + 2); if (i >= 0 && i < NC) place(i); } }
      ctx.info(`Busts ${strikes}/3  ·  Cleared ${cleared}  ·  Deck ${deck.length}`); },
    bot(dt) { useBot = true; if (over || !cur) return; botT -= dt; if (botT > 0) return; botT = 0.35; let bi = 0, bs = -1e9; for (let i = 0; i < NC; i++) { const t = total([...cols[i], cur]); const s = (t > 21 ? -100 : t === 21 ? 100 : cols[i].length === 4 ? 60 : t <= 11 ? 20 - t * 0.1 : -(t - 11) * 3) + ctx.rand() * (ctx.attract ? 1 : 14); if (s > bs) { bs = s; bi = i; } } place(bi); void cardAt; },
  };
}
function dice(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene); scene.add(slab(60, 60, 0x6b2f3f, -0.03)); const mkDie = (v: number, c: number) => { const g = new THREE.Group(), b = box(0.9, 0.9, 0.9, c, 0.14), l = label(String(v), 0.7, '#2b2540'); b.position.y = 0.45; l.position.y = 0.91; g.add(b, l); scene.add(g); return g; };
  let mine: number[] = [], foe: number[] = [], md: THREE.Group[] = [], fd: THREE.Group[] = [], round = 0, wins = 0, phase: 'play' | 'foe' | 'show' = 'play', wait = 0, over = false, useBot = false, botT = 0.7; const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
  const clear = () => { [...md, ...fd].forEach((g) => scene.remove(g)); md = []; fd = []; mine = []; foe = []; phase = 'play'; };
  const settle = () => { const t = sum(mine), f = sum(foe); phase = 'show'; wait = 1.4; const res = t > 21 ? -1 : f > 21 || t > f ? 1 : t === f ? 0 : -1; if (res > 0) { wins++; ctx.addScore(100 + (t === 21 ? 50 : 0)); ctx.sfx('coin'); ctx.toast('You take the round'); } else if (res === 0) { ctx.addScore(30); ctx.toast('A tie'); } else { ctx.sfx('hit', 0.8); ctx.toast(t > 21 ? 'Bust' : 'The rival takes the round'); } };
  const roll = () => { if (phase !== 'play' || over) return; const v = 1 + Math.floor(ctx.rand() * 6); mine.push(v); md.push(mkDie(v, P.cream)); ctx.sfx('thud', 1.3); if (sum(mine) > 21) settle(); else if (sum(mine) === 21) stop(); };
  const stop = () => { if (phase !== 'play' || !mine.length) return; phase = 'foe'; wait = 0.6; };
  const btn = ctx.buttons([{ id: 'roll', label: 'Roll' }, { id: 'stop', label: 'Stop' }], (id) => { if (useBot || over) return; if (id === 'roll') roll(); else stop(); });
  return {
    update(dt) { fx.update(dt); ctx.stage.setView({ target: [0, 0, 0.4], dir: [0, 1, 0.42], width: 9, height: 14.5 }); ctx.stage.shadowArea(13, 0, 0, 0);
      md.forEach((g, i) => g.position.set((i % 6 - Math.min(5, md.length - 1) / 2) * 1.2, 0, 2.6 + Math.floor(i / 6) * 1.2)); fd.forEach((g, i) => g.position.set((i % 6 - Math.min(5, fd.length - 1) / 2) * 1.2, 0, -3 - Math.floor(i / 6) * 1.2)); btn.set('roll', { disabled: phase !== 'play' }); btn.set('stop', { disabled: phase !== 'play' || !mine.length });
      if (over) return; if (phase === 'foe') { wait -= dt; if (wait <= 0) { if (sum(foe) < sum(mine) && sum(foe) < 21) { const v = 1 + Math.floor(ctx.rand() * 6); foe.push(v); fd.push(mkDie(v, P.coral)); ctx.sfx('thud', 1.1); wait = 0.55; } else settle(); } }
      else if (phase === 'show') { wait -= dt; if (wait <= 0) { round++; if (round >= 5) { over = true; const won = wins >= 3; if (won) { ctx.addScore(200); ctx.sfx('win'); } ctx.end({ won, note: `You took ${wins} of 5 rounds.` }); return; } clear(); } }
      ctx.info(`${Math.min(5, round + 1)}/5  ·  You ${sum(mine)}  ·  Rival ${sum(foe)}  ·  Won ${wins}`); },
    bot(dt) { useBot = true; if (over || phase !== 'play') return; botT -= dt; if (botT > 0) return; botT = 0.45; if (sum(mine) < (ctx.attract ? 17 : 14 + Math.floor(ctx.rand() * 5))) roll(); else stop(); },
  };
}
function path(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene), N = 5, W = 1.15; scene.add(slab(60, 60, 0x2f5a6b, -0.03)); let all: Card[] = [], walked: number[] = [], board = 0, over = false, useBot = false, botT = 0.7, wait = 0, plan: number[] = [];
  const load = () => { all.forEach((c) => scene.remove(c.g)); all = deck52(ctx.rand).slice(0, N * N).map((d) => makeCard(scene, d.r, d.s, W)); walked = []; plan = []; }, val = (i: number) => Math.min(10, all[i].r), sum = () => walked.reduce((s, i) => s + val(i), 0);
  const nexts = () => (walked.length ? (() => { const l = walked[walked.length - 1], c = l % N, r = Math.floor(l / N), o: number[] = []; if (c < N - 1) o.push(l + 1); if (r > 0) o.push(l - N); if (r < N - 1) o.push(l + N); return o.filter((i) => !walked.includes(i)); })() : Array.from({ length: N }, (_, r) => r * N));
  const finish = (bust: boolean) => { const t = sum(); if (bust) { ctx.sfx('hit'); ctx.toast(`${t}: bust`); } else { ctx.addScore(t === 21 ? 200 : t * 5); ctx.sfx(t === 21 ? 'win' : 'coin'); ctx.toast(t === 21 ? 'Twenty-one!' : `Banked ${t}`); } wait = 1.2; };
  const step = (i: number) => { if (over || wait > 0 || !nexts().includes(i)) { ctx.sfx('hit', 0.6); return; } walked.push(i); ctx.sfx('tap'); fx.burst(all[i].tx, 0.3, all[i].tz, P.sun, 4); if (sum() > 21) finish(true); else if (sum() === 21 || !nexts().length) finish(false); };
  ctx.buttons([{ id: 'bank', label: 'Bank' }], () => { if (!useBot && !over && wait <= 0 && walked.length) finish(false); });
  // The automatic player looks for a path that lands on twenty-one.
  const solve = () => { let best: number[] = [], bs = -1; const go = (p: number[], t: number) => { if (t > 21) return; if (t > bs) { bs = t; best = p.slice(); } if (bs === 21) return; const l = p[p.length - 1], c = l % N, r = Math.floor(l / N); for (const n of [c < N - 1 ? l + 1 : -1, r > 0 ? l - N : -1, r < N - 1 ? l + N : -1]) if (n >= 0 && !p.includes(n)) { p.push(n); go(p, t + val(n)); p.pop(); } }; for (let r = 0; r < N && bs < 21; r++) go([r * N], val(r * N)); return best; };
  load();
  return {
    update(dt) { fx.update(dt); const inp = ctx.input; ctx.stage.setView({ target: [0, 0, 0.3], dir: [0, 1, 0.36], width: N * 1.3 + 1.2, height: 14.5 }); ctx.stage.shadowArea(13, 0, 0, 0); const nx = wait > 0 || over ? [] : nexts();
      all.forEach((c, i) => { c.tx = (i % N - 2) * 1.3; c.tz = (Math.floor(i / N) - 2) * 1.75; c.ty = walked.includes(i) ? 0.45 : nx.includes(i) ? 0.15 : 0.02; }); glideCards(all, dt);
      if (over) return; if (wait > 0) { wait -= dt; if (wait <= 0) { board++; if (board >= 3) { over = true; const won = ctx.score >= 400; if (won) ctx.sfx('win'); ctx.end({ won, note: `${ctx.score} points from three boards. 400 wins.` }); } else load(); } return; }
      if (!useBot && inp.tap) { const c = cardAt(all, inp.ground(0.05)); if (c) step(all.indexOf(c)); }
      ctx.info(`Board ${board + 1}/3  ·  Total ${sum()}`); },
    bot(dt) { useBot = true; if (over || wait > 0) return; botT -= dt; if (botT > 0) return; botT = 0.4; if (!plan.length) { plan = solve(); if (!ctx.attract && ctx.rand() < 0.3) plan = plan.slice(0, Math.max(1, plan.length - 1)); } const n = plan[walked.length]; if (n === undefined) finish(false); else step(n); },
  };
}
