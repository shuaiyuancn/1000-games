import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cyl, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx } from '../engine/kit';
import { isSolved, move, parseRoom, ROOMS, solveRoom, type Mode, type Room, type St } from './box-pusher-more-logic';

// Box Pusher, four more ways. Swipe or use the arrow keys to walk and push.
//  ice-crates       a pushed crate slides until something stops it
//  twin-pusher      two workers take every step together
//  pull-and-push    switch the magnet on to drag the crate behind you
//  heavy-and-light  two pale crates can be pushed in a row, a dark one only alone
export default function create(ctx: Ctx): Game {
  const { scene } = ctx, V = ctx.variant, mode: Mode = V === 'ice-crates' ? 'ice' : V === 'twin-pusher' ? 'twin' : V === 'pull-and-push' ? 'pull' : 'heavy', fx = new Fx(scene), rooms = ROOMS[mode].map(parseRoom).filter((r) => solveRoom(r, mode, { crates: r.crates, men: r.men })), S = 1.15; scene.add(slab(60, 60, mode === 'ice' ? 0x9fc3e0 : 0xd9c7a3, -0.06));
  const g = new THREE.Group(); scene.add(g); let ri = 0, room: Room = rooms[0], st: St = { crates: [], men: [] }, crateM: THREE.Mesh[] = [], menM: THREE.Group[] = [], hist: St[] = [], moves = 0, magnet = false, over = false, useBot = false, plan: number[] | null = null, botT = 0.7, winT = 0;
  const X = (i: number) => ((i % room.w) - (room.w - 1) / 2) * S, Z = (i: number) => (Math.floor(i / room.w) - (room.h - 1) / 2) * S;
  const load = () => { room = rooms[ri]; g.clear(); st = { crates: room.crates.slice(), men: room.men.slice() }; hist = []; plan = null; moves = 0; for (let i = 0; i < room.w * room.h; i++) { if (room.wall[i]) { const w = box(S, 0.7, S, mode === 'ice' ? 0x6f93b8 : 0x8a6a4a, 0.06); w.position.set(X(i), 0.35, Z(i)); g.add(w); } else { const f = box(S - 0.05, 0.06, S - 0.05, mode === 'ice' ? 0xd8ecfa : 0xefe2c4, 0.02); f.position.set(X(i), 0, Z(i)); f.castShadow = false; g.add(f); if (room.goal[i]) { const m = cyl(0.36, 0.36, 0.03, P.coral, 14); m.position.set(X(i), 0.05, Z(i)); m.castShadow = false; g.add(m); } } }
    crateM = room.crates.map((c, k) => { const m = box(0.86, 0.8, 0.86, room.heavy[k] ? 0x5a4632 : 0xd9a45c, 0.08); m.position.set(X(c), 0.42, Z(c)); g.add(m); return m; }); menM = room.men.map((p, k) => { const m = new THREE.Group(), b = cyl(0.3, 0.36, 0.6, k ? P.grape : P.sky, 10), hd = ball(0.24, P.cream, 1); b.position.y = 0.3; hd.position.y = 0.8; m.add(b, hd); m.position.set(X(p), 0, Z(p)); g.add(m); return m; }); };
  const btn = ctx.buttons([{ id: 'undo', label: 'Undo' }, { id: 'reset', label: 'Restart' }, ...(mode === 'pull' ? [{ id: 'mag', label: 'Magnet off' }] : [])], (id) => { if (over) return; if (id === 'undo' && hist.length) { st = hist.pop()!; moves++; plan = null; ctx.sfx('tap'); } else if (id === 'reset') { const m = moves; load(); moves = m; ctx.sfx('whoosh'); } else if (id === 'mag') { magnet = !magnet; ctx.sfx('blip'); } });
  const go = (d: number, pull = magnet) => { if (over || winT > 0) return false; const n = move(room, mode, st, d, pull); if (!n) { ctx.sfx('thud', 0.6); return false; } hist.push(st); if (hist.length > 200) hist.shift(); const pushed = n.crates.some((c, k) => c !== st.crates[k]); st = n; moves++; ctx.sfx(pushed ? 'thud' : 'tap', pushed ? 1 : 1.3); if (isSolved(room, st)) { winT = 0.9; ctx.sfx('coin'); st.crates.forEach((c) => fx.burst(X(c), 0.8, Z(c), P.sun, 8)); } return true; };
  if (!rooms.length) { ctx.end({ won: false, note: 'No rooms.' }); return { update() { /* nothing to play */ } }; } load();
  return {
    update(dt) { fx.update(dt); ctx.stage.setView({ target: [0, 0, 0.3], dir: [0, 1, 0.5], width: Math.max(7.5, room.w * S + 1), height: Math.max(9, room.h * S + 5.5) }); ctx.stage.shadowArea(8); crateM.forEach((m, k) => { m.position.x += (X(st.crates[k]) - m.position.x) * Math.min(1, dt * (mode === 'ice' ? 10 : 18)); m.position.z += (Z(st.crates[k]) - m.position.z) * Math.min(1, dt * (mode === 'ice' ? 10 : 18)); }); menM.forEach((m, k) => { m.position.x += (X(st.men[k]) - m.position.x) * Math.min(1, dt * 18); m.position.z += (Z(st.men[k]) - m.position.z) * Math.min(1, dt * 18); });
      ctx.info(`Room ${Math.min(rooms.length, ri + 1)}/${rooms.length}  ·  Moves ${moves}`); if (mode === 'pull') btn.set('mag', { label: magnet ? 'Magnet on' : 'Magnet off', active: magnet }); btn.set('undo', { disabled: !hist.length }); if (over) return;
      if (winT > 0) { winT -= dt; if (winT <= 0) { ctx.addScore(100 + Math.max(0, 60 - moves)); ri++; if (ri >= rooms.length) { over = true; ctx.sfx('win'); ctx.end({ won: true, note: `All ${rooms.length} rooms cleared.` }); } else load(); } return; }
      if (!useBot) { const s = ctx.input.swipe; if (s) go(s === 'up' ? 0 : s === 'right' ? 1 : s === 'down' ? 2 : 3); } if (moves > 400) { over = true; ctx.sfx('lose'); ctx.end({ won: ctx.score > 0 ? undefined : false, note: 'Too many moves.' }); } },
    bot(dt) { useBot = true; if (over || winT > 0) return; botT -= dt; if (botT > 0) return; botT = ctx.attract ? 0.28 : 0.2; if (!plan || !plan.length) plan = solveRoom(room, mode, st); if (!plan || !plan.length) { const m = moves; load(); moves = m + 1; return; } const a = plan.shift()!; magnet = a >= 4; if (!go(a % 4, a >= 4)) plan = null; },
  };
}
