import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx, label, person, setLabel, shuffle } from '../engine/kit';

// Jam Sorter. Send things out in the right order.
//  bus-stop-jam  free a bus, and waiting riders of its colour climb aboard
//  arrow-jam     each car can only drive the way it points
//  yarn-jam      take wool off the top of the piles to finish each jumper
//  dock-jam      send each crate on the belt to the ship of its colour
//  lift-jam      one lift, three places: get everyone to their floor
const COL = [P.coral, P.sky, P.sun, P.mint, P.grape];
export default function create(ctx: Ctx): Game { const V = ctx.variant; return V === 'arrow-jam' ? arrows(ctx) : V === 'yarn-jam' ? yarn(ctx) : V === 'dock-jam' ? dock(ctx) : V === 'lift-jam' ? lift(ctx) : bus(ctx); }
const glide = (o: THREE.Object3D, x: number, y: number, z: number, dt: number, k = 12) => { const p = o.position, a = Math.min(1, dt * k); p.x += (x - p.x) * a; p.y += (y - p.y) * a; p.z += (z - p.z) * a; };
function bus(ctx: Ctx): Game {
  const { scene, stage } = ctx, fx = new Fx(scene), C = 5, R = 4, SEATS = 3; scene.add(slab(60, 60, 0x4a4a58, -0.05));
  interface Bus { c: number; r: number; k: number; m: THREE.Group; state: 'lot' | 'dock' | 'gone'; slot: number; n: number; dots: THREE.Mesh[] } const buses: Bus[] = []; const ks = shuffle(Array.from({ length: C * R }, (_, i) => i % 5), ctx.rand);
  const lx = (c: number) => (c - (C - 1) / 2) * 1.5, lz = (r: number) => 0.6 + r * 1.9, DZ = -2.6, QZ = -4.6;
  for (let i = 0; i < C * R; i++) { const g = new THREE.Group(), b = box(1.1, 0.8, 1.6, COL[ks[i]], 0.2), w = box(0.9, 0.3, 0.5, P.white, 0.06); b.position.y = 0.5; w.position.set(0, 0.85, -0.45); g.add(b, w); const dots: THREE.Mesh[] = []; for (let q = 0; q < SEATS; q++) { const d = ball(0.14, P.ink, 0); d.position.set((q - 1) * 0.3, 1.02, 0.25); d.visible = false; g.add(d); dots.push(d); } g.position.set(lx(i % C), 0, lz(Math.floor(i / C))); scene.add(g); buses.push({ c: i % C, r: Math.floor(i / C), k: ks[i], m: g, state: 'lot', slot: -1, n: 0, dots }); }
  const free = (b: Bus) => b.state === 'lot' && !buses.some((o) => o.state === 'lot' && o.c === b.c && o.r < b.r);
  // Riders arrive in an order that a legal sequence of buses can serve, lightly shuffled.
  const queue: number[] = []; { const live = buses.map((b) => ({ ...b })); const isF = (b: typeof live[0]) => b.state === 'lot' && !live.some((o) => o.state === 'lot' && o.c === b.c && o.r < b.r); for (let n = 0; n < C * R; n++) { const f = live.filter(isF), b = f[Math.floor(ctx.rand() * f.length)]; b.state = 'gone'; for (let q = 0; q < SEATS; q++) queue.push(b.k); } for (let i = 0; i + 2 < queue.length; i++) if (ctx.rand() < 0.35) { const j = i + 1 + Math.floor(ctx.rand() * 2); [queue[i], queue[j]] = [queue[j], queue[i]]; } }
  const riders = queue.map((k) => { const p = person(COL[k]); p.scale.setScalar(0.55); scene.add(p); return p; }); let head = 0, over = false, useBot = false, botT = 1, boardT = 0, tm = 0; const slots: (Bus | null)[] = [null, null, null, null];
  for (let s = 0; s < 4; s++) { const pad = box(1.3, 0.06, 1.8, 0x5d5d70, 0.1); pad.position.set((s - 1.5) * 1.7, 0.01, DZ); pad.castShadow = false; scene.add(pad); }
  const send = (b: Bus) => { if (over || !free(b)) { ctx.sfx('hit', 0.6); return; } const s = slots.indexOf(null); if (s < 0) { ctx.sfx('hit', 0.6); ctx.toast('No free stop'); return; } b.state = 'dock'; b.slot = s; slots[s] = b; ctx.sfx('whoosh'); };
  return {
    update(dt) {
      fx.update(dt); tm += dt; const inp = ctx.input; stage.setView({ target: [0, 0, 1.4], dir: [0, 1, 0.45], width: 8.4, height: 14.5 }); stage.shadowArea(13, 0, 0, 1);
      for (const b of buses) { if (b.state === 'lot') glide(b.m, lx(b.c), 0, lz(b.r), dt); else if (b.state === 'dock') glide(b.m, (b.slot - 1.5) * 1.7, 0, DZ, dt, 8); else { b.m.position.x += dt * 12; if (b.m.position.x > 12) b.m.visible = false; } b.dots.forEach((d, i) => (d.visible = i < b.n)); }
      riders.forEach((p, i) => { const q = i - head; if (q < 0) { p.visible = false; return; } p.visible = q < 14; glide(p, -3.4 + (q % 7) * 1.1 + (Math.floor(q / 7) % 2) * 0.5, 0, QZ - Math.floor(q / 7) * 0.9, dt); p.step(q === 0 ? tm * 6 : 0); });
      if (over) return;
      boardT -= dt; if (boardT <= 0 && head < queue.length) { const b = slots.find((o) => o && o.k === queue[head] && o.n < SEATS && Math.abs(o.m.position.z - DZ) < 0.3); if (b) { b.n++; head++; boardT = 0.14; ctx.addScore(5); ctx.sfx('blip', 0.9 + b.n * 0.1); if (b.n >= SEATS) { slots[b.slot] = null; b.state = 'gone'; ctx.addScore(20); ctx.sfx('coin'); } } else if (slots.every((o) => o && Math.abs(o.m.position.z - DZ) < 0.3)) { over = true; ctx.sfx('lose'); ctx.end({ won: false, note: `All four stops are stuck with ${queue.length - head} riders waiting.` }); return; } }
      if (head >= queue.length) { over = true; ctx.addScore(200); ctx.end({ won: true, note: 'Every rider is on a bus.' }); return; }
      if (!useBot && inp.tap) { const p = inp.ground(0.5); if (p) { const b = buses.find((o) => o.state === 'lot' && Math.abs(o.m.position.x - p.x) < 0.7 && Math.abs(o.m.position.z - p.z) < 0.9); if (b) send(b); } }
      ctx.info(`Riders waiting ${queue.length - head}`);
    },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = 0.5; if (slots.some((o) => o && o.k === queue[head] && o.n < SEATS)) return; const f = buses.filter(free); let b = f.find((o) => o.k === queue[head]); if (!b && slots.filter(Boolean).length < 3) { const want = queue.slice(head, head + 8); b = f.find((o) => want.includes(o.k) && !slots.some((s) => s && s.k === o.k)); } if (!ctx.attract && ctx.rand() < 0.05) b = f[Math.floor(ctx.rand() * f.length)]; if (!b && slots.every((o) => !o || o.k !== queue[head])) { const blk = buses.filter((o) => o.state === 'lot' && o.k === queue[head]).sort((a, c) => a.r - c.r)[0]; if (blk) b = f.find((o) => o.c === blk.c); } if (b) send(b); },
  };
}
function arrows(ctx: Ctx): Game {
  const { scene, stage } = ctx, fx = new Fx(scene), W = 6, H = 7, D = [[0, -1], [1, 0], [0, 1], [-1, 0]]; scene.add(slab(60, 60, 0x4a4a58, -0.05)); const pad = box(W * 1.2 + 0.4, 0.06, H * 1.2 + 0.4, 0x5d5d70, 0.1); pad.castShadow = false; scene.add(pad);
  interface Car { c: number; r: number; d: number; m: THREE.Group; gone: boolean; out: number; bump: number } let cars: Car[] = [];
  const clearOf = (cs: { c: number; r: number; d: number; gone?: boolean }[], a: { c: number; r: number; d: number }) => { let x = a.c + D[a.d][0], y = a.r + D[a.d][1]; while (x >= 0 && y >= 0 && x < W && y < H) { if (cs.some((o) => !o.gone && o.c === x && o.r === y)) return false; x += D[a.d][0]; y += D[a.d][1]; } return true; };
  // Built backwards: each new car can drive out past the ones placed before it, so leaving in reverse order always works.
  const lay: { c: number; r: number; d: number }[] = []; for (let t = 0; t < 400 && lay.length < 28; t++) { const i = Math.floor(ctx.rand() * W * H), c = i % W, r = Math.floor(i / W); if (lay.some((o) => o.c === c && o.r === r)) continue; const ds = shuffle([0, 1, 2, 3], ctx.rand).filter((d) => clearOf(lay, { c, r, d })); if (!ds.length) continue; const inward = ds.filter((d) => { const x = c + D[d][0], y = r + D[d][1]; return x >= 0 && y >= 0 && x < W && y < H; }); lay.push({ c, r, d: (inward.length ? inward : ds)[0] }); }
  const px = (c: number) => (c - (W - 1) / 2) * 1.2, pz = (r: number) => (r - (H - 1) / 2) * 1.2;
  cars = lay.map((l, i) => { const g = new THREE.Group(), b = box(0.8, 0.5, 1, COL[i % 5], 0.16), a = cone(0.26, 0.5, P.white, 4); b.position.y = 0.3; a.position.set(0, 0.62, -0.2); a.rotation.x = -Math.PI / 2; g.add(b, a); g.rotation.y = -l.d * Math.PI / 2; g.position.set(px(l.c), 0, pz(l.r)); scene.add(g); return { ...l, m: g, gone: false, out: 0, bump: 0 }; });
  let lives = 3, over = false, useBot = false, botT = 1;
  const go = (c: Car) => { if (over || c.gone) return; if (clearOf(cars, c)) { c.gone = true; ctx.addScore(20); ctx.sfx('whoosh'); if (cars.every((o) => o.gone)) { over = true; ctx.addScore(lives * 100); ctx.end({ won: true, note: `Car park cleared with ${lives} lives left.` }); } } else { c.bump = 0.3; lives--; ctx.sfx('hit'); ctx.buzz(50); stage.shake(0.15, 0.15); if (lives <= 0) { over = true; ctx.end({ won: false, note: `Three bumps with ${cars.filter((o) => !o.gone).length} cars left.` }); } } };
  return {
    update(dt) {
      fx.update(dt); const inp = ctx.input; stage.setView({ target: [0, 0, 0], dir: [0, 1, 0.42], width: W * 1.2 + 2, height: H * 1.2 + 5 }); stage.shadowArea(12, 0, 0, 0);
      for (const c of cars) { if (c.gone) { c.out += dt * 14; c.m.position.set(px(c.c) + D[c.d][0] * c.out, 0, pz(c.r) + D[c.d][1] * c.out); if (c.out > 14) c.m.visible = false; } else { c.bump = Math.max(0, c.bump - dt); const k = Math.sin(c.bump / 0.3 * Math.PI) * 0.3; c.m.position.set(px(c.c) + D[c.d][0] * k, 0, pz(c.r) + D[c.d][1] * k); } }
      if (over) return; if (!useBot && inp.tap) { const p = inp.ground(0.3); if (p) { const c = cars.find((o) => !o.gone && Math.abs(px(o.c) - p.x) < 0.6 && Math.abs(pz(o.r) - p.z) < 0.6); if (c) go(c); } }
      ctx.info(`Cars ${cars.filter((o) => !o.gone).length}  ·  Lives ${lives}`);
    },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = 0.45; const live = cars.filter((c) => !c.gone), ok = live.filter((c) => clearOf(cars, c)); if (!ctx.attract && ctx.rand() < 0.07) go(live[Math.floor(ctx.rand() * live.length)]); else if (ok.length) go(ok[Math.floor(ctx.rand() * ok.length)]); },
  };
}
function yarn(ctx: Ctx): Game {
  const { scene, stage } = ctx, fx = new Fx(scene), NC = 5, DEPTH = 6, NEED = 3; scene.add(slab(60, 60, 0x5a4a58, -0.05));
  const jumpers = shuffle(Array.from({ length: NC * DEPTH / NEED }, (_, i) => i % 5), ctx.rand), seq: number[] = []; { const q = jumpers.slice(); let a = { k: q.shift()!, n: 0 }, b = { k: q.shift()!, n: 0 }; while (a.k >= 0 || b.k >= 0) { const t = a.k >= 0 && (b.k < 0 || ctx.rand() < 0.5) ? a : b; seq.push(t.k); if (++t.n >= NEED) { t.k = q.length ? q.shift()! : -1; t.n = 0; } } }
  const cols: { k: number; m: THREE.Mesh }[][] = Array.from({ length: NC }, () => []); for (const k of seq) { let c = Math.floor(ctx.rand() * NC); while (cols[c].length >= DEPTH) c = (c + 1) % NC; cols[c].push({ k, m: ball(0.5, COL[k], 1) }); } // index 0 is the top of each pile
  const cx = (c: number) => (c - 2) * 1.35, top = -0.5; cols.forEach((col, c) => col.forEach((b, i) => { b.m.position.set(cx(c), 0.5, top + (DEPTH - 1 - (col.length - 1 - i)) * 0 + i * 1.05); scene.add(b.m); }));
  const rack: { k: number; m: THREE.Mesh }[] = [], RZ = -2.6, JZ = -4.9, active: { k: number; got: { k: number; m: THREE.Mesh }[]; frame: THREE.Mesh }[] = []; const jq = jumpers.slice(); let done = 0, over = false, useBot = false, botT = 1; const leaving: { m: THREE.Object3D; t: number }[] = [];
  const rk = box(5.6, 0.08, 1.2, 0x2b2540, 0.1); rk.position.set(0, 0.02, RZ); rk.castShadow = false; scene.add(rk);
  const newJumper = (slot: number) => { if (!jq.length) { active[slot] = { k: -1, got: [], frame: active[slot]?.frame }; if (active[slot].frame) active[slot].frame.visible = false; return; } const k = jq.shift()!; if (active[slot]?.frame) scene.remove(active[slot].frame); const f = box(3.4, 0.5, 1.4, COL[k], 0.2); f.position.set((slot - 0.5) * 3.8, 0.2, JZ); scene.add(f); active[slot] = { k, got: [], frame: f }; };
  newJumper(0); newJumper(1);
  const give = (b: { k: number; m: THREE.Mesh }): boolean => { const j = active.find((a) => a.k === b.k && a.got.length < NEED); if (!j) return false; j.got.push(b); ctx.addScore(10); ctx.sfx('blip', 1 + j.got.length * 0.1); if (j.got.length >= NEED) { const slot = active.indexOf(j); for (const g of j.got) leaving.push({ m: g.m, t: 0.5 }); done++; ctx.addScore(40); ctx.sfx('coin'); fx.burst((slot - 0.5) * 3.8, 0.8, JZ, COL[j.k], 10); newJumper(slot); for (const r of rack.slice()) if (give(r)) rack.splice(rack.indexOf(r), 1); } return true; };
  const takeCol = (c: number) => { if (over || !cols[c].length) return; const b = cols[c].shift()!; ctx.sfx('tap'); if (!give(b)) { rack.push(b); if (rack.length > 4) { over = true; ctx.sfx('lose'); ctx.end({ won: false, note: `The shelf overflowed with ${done} of ${jumpers.length} jumpers knitted.` }); return; } } if (done >= jumpers.length) { over = true; ctx.addScore(200); ctx.end({ won: true, note: 'Every jumper is knitted.' }); } };
  return {
    update(dt) {
      fx.update(dt); const inp = ctx.input; stage.setView({ target: [0, 0, 0.3], dir: [0, 1, 0.45], width: 8.2, height: 14 }); stage.shadowArea(13, 0, 0, 0);
      cols.forEach((col, c) => col.forEach((b, i) => { glide(b.m, cx(c), 0.5, top + i * 1.05, dt); b.m.scale.setScalar(i === 0 ? 1 : 0.85); }));
      rack.forEach((b, i) => glide(b.m, (i - 1.5) * 1.3, 0.5, RZ, dt)); active.forEach((a, s) => a.got.forEach((b, i) => { if (!leaving.some((l) => l.m === b.m)) glide(b.m, (s - 0.5) * 3.8 + (i - 1) * 1.05, 0.9, JZ, dt); }));
      for (const l of leaving.slice()) { l.t -= dt; l.m.position.z -= dt * 8; if (l.t <= 0) { scene.remove(l.m); leaving.splice(leaving.indexOf(l), 1); } }
      if (over) return; if (!useBot && inp.tap) { const p = inp.ground(0.5); if (p && p.z > top - 0.7) { const c = Math.round(p.x / 1.35 + 2); if (c >= 0 && c < NC) takeCol(c); } }
      ctx.info(`Jumpers ${done}/${jumpers.length}  ·  Shelf ${rack.length}/4`);
    },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = 0.45; const tops = cols.map((c, i) => ({ i, k: c[0]?.k ?? -9 })).filter((t) => t.k >= 0); if (!tops.length) return; let t = tops.find((o) => active.some((a) => a.k === o.k && a.got.length < NEED)); if (!t || (!ctx.attract && ctx.rand() < 0.08)) { const sc = (o: { i: number; k: number }) => { const under = cols[o.i][1]?.k ?? -1; return (active.some((a) => a.k === under) ? 5 : 0) + (rack.some((r) => r.k === o.k) ? 2 : 0) + ctx.rand(); }; t = tops.slice().sort((a, b) => sc(b) - sc(a))[0]; } takeCol(t.i); },
  };
}
function dock(ctx: Ctx): Game {
  const { scene, stage } = ctx, fx = new Fx(scene), CAP = 4; scene.add(slab(60, 60, 0x2f6f8f, -0.05)); const quay = box(9, 0.3, 7.5, 0x8a8a96, 0.1); quay.position.set(0, 0.1, -3.4); scene.add(quay); const belt = box(1.3, 0.12, 7, 0x2b2540, 0.05); belt.position.set(0, 0.3, -3.4); belt.castShadow = false; scene.add(belt);
  const SX = [-2.9, 0, 2.9], SZ = 2.4; interface Ship { k: number; n: number; m: THREE.Group; x: number; leave: number } const ships: Ship[] = []; const mkShip = (i: number, k: number): Ship => { const g = new THREE.Group(), h = box(2.2, 0.6, 3.4, P.cream, 0.3), f = box(2.2, 0.25, 0.8, COL[k], 0.1), fl = box(0.6, 0.5, 0.1, COL[k]); h.position.y = 0.2; f.position.set(0, 0.6, 1.2); fl.position.set(0, 1.4, 1.2); const pole = box(0.08, 1.2, 0.08, P.ink); pole.position.set(-0.3, 1, 1.2); g.add(h, f, fl, pole); g.position.set(SX[i], 0, SZ + 8); scene.add(g); return { k, n: 0, m: g, x: SX[i], leave: 0 }; };
  const freshK = (not: number[]) => { let k = Math.floor(ctx.rand() * 4); while (not.includes(k)) k = (k + 1) % 4; return k; }; for (let i = 0; i < 3; i++) ships.push(mkShip(i, freshK(ships.map((s) => s.k))));
  const bin = box(1.2, 0.8, 1.2, 0x5d5d70, 0.1); bin.position.set(3.4, 0.6, -1.2); scene.add(bin); const bl = label('BIN', 0.5, '#ffffff'); bl.position.set(3.4, 1.05, -1.2); scene.add(bl);
  const crates: { k: number; m: THREE.Mesh }[] = []; const flying: { m: THREE.Mesh; x: number; z: number; t: number }[] = []; let spawnT = 1, tm = 0, strikes = 0, sailed = 0, over = false, useBot = false, botT = 0.5; const old: Ship[] = [];
  const sendTo = (i: number) => { if (over || !crates.length) return; const c = crates.shift()!; if (i === 3) { flying.push({ m: c.m, x: 3.4, z: -1.2, t: 0.25 }); ctx.addScore(-5); ctx.sfx('thud'); return; } const s = ships[i]; if (s.k !== c.k) { strikes++; ctx.sfx('hit'); ctx.buzz(60); stage.shake(0.15, 0.15); flying.push({ m: c.m, x: s.x, z: SZ - 2.6, t: 0.25 }); if (strikes >= 3) { over = true; ctx.end({ note: `Three crates on the wrong ship after ${sailed} ships sailed.` }); } return; } flying.push({ m: c.m, x: s.x + (s.n % 2 - 0.5) * 0.9, z: SZ - 0.9 + Math.floor(s.n / 2) * 0.9, t: 0.25 }); s.n++; ctx.addScore(10); ctx.sfx('blip', 1 + s.n * 0.08); if (s.n >= CAP) { sailed++; ctx.addScore(50); ctx.sfx('coin'); old.push(s); s.leave = 0.35; ships[i] = mkShip(i, freshK(ships.filter((o) => o !== s).map((o) => o.k))); } };
  return {
    update(dt) {
      fx.update(dt); tm += dt; const inp = ctx.input; stage.setView({ target: [0, 0, -0.8], dir: [0, 1, 0.5], width: 9, height: 15 }); stage.shadowArea(13, 0, 0, 0);
      for (const s of ships) glide(s.m, s.x, 0, SZ, dt, 4); for (const s of old.slice()) { s.leave -= dt; if (s.leave < 0) { s.m.position.z += dt * 7; if (s.m.position.z > 14) { scene.remove(s.m); old.splice(old.indexOf(s), 1); } } }
      crates.forEach((c, i) => glide(c.m, 0, 0.75, -0.6 - i * 0.82, dt, 8));
      for (const f of flying.slice()) { f.t -= dt; glide(f.m, f.x, 1.2, f.z, dt, 14); if (f.t <= 0) { fx.burst(f.x, 1, f.z, P.white, 3); scene.remove(f.m); flying.splice(flying.indexOf(f), 1); } }
      if (over) return; spawnT -= dt; if (spawnT <= 0) { spawnT = Math.max(0.5, 1.5 - tm * 0.012); const pool = ships.map((s) => s.k), k = ctx.rand() < 0.85 ? pool[Math.floor(ctx.rand() * 3)] : Math.floor(ctx.rand() * 4), m = box(0.7, 0.7, 0.7, COL[k], 0.08); m.position.set(0, 0.75, -8); scene.add(m); crates.push({ k, m }); if (crates.length > 8) { over = true; ctx.sfx('lose'); ctx.end({ note: `The belt jammed after ${sailed} ships sailed.` }); return; } }
      if (!useBot) { if (inp.tap) { const p = inp.ground(0.5); if (p) { if (p.x > 2.6 && p.z < 0 && p.z > -2.4) sendTo(3); else if (p.z > -0.2) sendTo(p.x < -1.45 ? 0 : p.x > 1.45 ? 2 : 1); } } if (inp.hit('ArrowLeft')) sendTo(0); if (inp.hit('ArrowDown')) sendTo(1); if (inp.hit('ArrowRight')) sendTo(2); if (inp.hit('ArrowUp')) sendTo(3); }
      ctx.info(`Ships ${sailed}  ·  Belt ${crates.length}/8  ·  Slips ${strikes}/3`);
    },
    bot(dt) { useBot = true; if (over || !crates.length) return; botT -= dt; if (botT > 0) return; botT = ctx.attract ? 0.35 : 0.5 + tm * 0.004; if (crates[0].m.position.z < -2.5) return; let i = ships.findIndex((s) => s.k === crates[0].k); if (i < 0) i = 3; if (!ctx.attract && ctx.rand() < 0.03) i = Math.floor(ctx.rand() * 3); sendTo(i); },
  };
}
function lift(ctx: Ctx): Game {
  const { scene, stage } = ctx, fx = new Fx(scene), F = 5, CAP = 3, FH = 2.1; scene.add(slab(60, 60, 0x3b3350, -0.05)); const wall = box(8.6, F * FH + 0.4, 0.3, 0x4a4466, 0.05); wall.position.set(0, F * FH / 2, -1); scene.add(wall);
  for (let f = 0; f < F; f++) { const fl = box(8.6, 0.15, 1.8, 0x6b6488, 0.03); fl.position.set(0, f * FH, 0); scene.add(fl); const n = label(String(f + 1), 0.9, '#ffffff', true); n.position.set(-3.8, f * FH + 1.1, -0.8); scene.add(n); }
  const shaft = box(1.7, F * FH, 0.1, 0x2b2540); shaft.position.set(-2.2, F * FH / 2, -0.8); scene.add(shaft); const car = box(1.6, 1.7, 1.2, P.cream, 0.08); (car.material as THREE.Material) = (car.material as THREE.Material).clone(); (car.material as THREE.MeshStandardMaterial).transparent = true; (car.material as THREE.MeshStandardMaterial).opacity = 0.45; scene.add(car);
  interface Pp { from: number; to: number; m: ReturnType<typeof person>; tag: THREE.Mesh; st: 'wait' | 'ride' | 'done'; t: number } const ppl: Pp[] = []; for (let i = 0; i < 11; i++) { const from = Math.floor(ctx.rand() * F); let to = Math.floor(ctx.rand() * F); while (to === from) to = (to + 1) % F; const m = person(COL[to]); m.scale.setScalar(0.62); const tag = label(String(to + 1), 1.2, '#ffffff', true); tag.position.set(0, 2.55, 0.4); m.add(tag); m.position.set(1 + ctx.rand() * 2, from * FH + 0.08, 0.2); scene.add(m); ppl.push({ from, to, m, tag, st: 'wait', t: 0 }); }
  void setLabel; let at = 0, carY = 0, moving = false, over = false, useBot = false, botT = 1, moves = 0, tm = 0;
  const arrive = () => { moving = false; let any = false; for (const p of ppl) if (p.st === 'ride' && p.to === at) { p.st = 'done'; p.t = 0; ctx.addScore(30); any = true; } let n = ppl.filter((p) => p.st === 'ride').length; for (const p of ppl) if (p.st === 'wait' && p.from === at && n < CAP) { p.st = 'ride'; n++; any = true; } ctx.sfx(any ? 'coin' : 'thud'); if (ppl.every((p) => p.st === 'done')) { over = true; ctx.addScore(Math.max(0, limit - moves) * 40); ctx.end({ won: true, note: `Everyone delivered in ${moves} trips.` }); } else if (moves >= limit) { over = true; ctx.end({ won: false, note: `Out of trips with ${ppl.filter((p) => p.st !== 'done').length} people still waiting.` }); } };
  const goTo = (f: number) => { if (over || moving || f === at || f < 0 || f >= F) return; at = f; moving = true; moves++; ctx.sfx('whoosh'); };
  // Trip limit: what a simple planner needs, plus a little slack.
  const plan = (st: { from: number; to: number; s: number }[], a: number): number => { const ride = st.filter((p) => p.s === 1); if (ride.length) { const cnt = (f: number) => ride.filter((p) => p.to === f).length * 2 + (ride.length < CAP && st.some((p) => p.s === 0 && p.from === f) ? 1 : 0) - Math.abs(f - a) * 0.01; return ride.map((p) => p.to).sort((x, y) => cnt(y) - cnt(x))[0]; } const w = st.filter((p) => p.s === 0); if (!w.length) return -1; const c = (f: number) => w.filter((p) => p.from === f).length; return w.map((p) => p.from).sort((x, y) => c(y) - c(x) || Math.abs(x - a) - Math.abs(y - a))[0]; };
  let limit = 0; { const st = ppl.map((p) => ({ from: p.from, to: p.to, s: 0 })); let a = 0, n = st.filter((p) => p.from === 0).slice(0, CAP); n.forEach((p) => (p.s = 1)); for (let g = 0; g < 60; g++) { const f = plan(st, a); if (f < 0) break; a = f; limit++; st.forEach((p) => { if (p.s === 1 && p.to === a) p.s = 2; }); let r = st.filter((p) => p.s === 1).length; st.forEach((p) => { if (p.s === 0 && p.from === a && r < CAP) { p.s = 1; r++; } }); } limit += 2; }
  for (const p of ppl) if (p.from === 0 && ppl.filter((q) => q.st === 'ride').length < CAP) p.st = 'ride';
  return {
    update(dt) {
      fx.update(dt); tm += dt; const inp = ctx.input; stage.setView({ target: [0, F * FH / 2 - 0.2, 0], dir: [0, 0.12, 1], width: 9.4, height: F * FH + 4.6 }); stage.shadowArea(13, 0, 5, 0);
      const ty = at * FH; if (moving) { carY += Math.sign(ty - carY) * Math.min(Math.abs(ty - carY), dt * 9); if (Math.abs(ty - carY) < 0.01) { carY = ty; arrive(); } } car.position.set(-2.2, carY + 0.95, 0.1);
      let ri = 0; const wi: number[] = Array(F).fill(0), di: number[] = Array(F).fill(0); for (const p of ppl) { if (p.st === 'ride') { glide(p.m, -2.7 + ri++ * 0.5, carY + 0.1, 0.2, dt, moving ? 40 : 10); p.m.position.y = carY + 0.1; } else if (p.st === 'wait') glide(p.m, -0.6 + wi[p.from]++ * 0.75, p.from * FH + 0.08, 0.3, dt); else { p.t += dt; glide(p.m, 3.2 + (di[p.to]++ % 2) * 0.5, p.to * FH + 0.08, -0.3, dt, 5); p.m.scale.setScalar(Math.max(0.3, 0.62 - p.t * 0.3)); p.m.step(tm * 8); } }
      if (over) return; if (!useBot) { if (inp.tap) { const p = inp.wall(0); if (p) goTo(Math.floor((p.y + 0.1) / FH)); } if (inp.hit('ArrowUp')) goTo(at + 1); if (inp.hit('ArrowDown')) goTo(at - 1); }
      ctx.info(`Trips ${moves}/${limit}  ·  Waiting ${ppl.filter((p) => p.st !== 'done').length}`);
    },
    bot(dt) { useBot = true; if (over || moving) return; botT -= dt; if (botT > 0) return; botT = 0.5; let f = plan(ppl.map((p) => ({ from: p.from, to: p.to, s: p.st === 'wait' ? 0 : p.st === 'ride' ? 1 : 2 })), at); if (!ctx.attract && ctx.rand() < 0.1) f = Math.floor(ctx.rand() * F); if (f >= 0) goTo(f); },
  };
}
