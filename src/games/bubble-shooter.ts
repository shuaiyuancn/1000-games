import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp } from '../engine/rng';
import { Fx, label } from '../engine/kit';

// Bubble Shooter. Aim, fire, and match three of a colour; anything left hanging falls.
//  reef-bubbles       clear the ceiling before it creeps down to you
//  spinning-bubbles   the cluster hangs on a turning hub
//  rescue-bubbles     free the fish trapped inside some bubbles
//  countdown-bubbles  thirty shots, as many points as you can
//  bubble-siege       new rows push down on a timer
interface Cell { q: number; r: number; c: number; o: THREE.Object3D; fish: boolean }
const D = 1, RH = 0.866, W = 4, TOP = -6.2, SZ = 6.2, DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]];
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx, V = ctx.variant, spin = V === 'spinning-bubbles', rescue = V === 'rescue-bubbles', count = V === 'countdown-bubbles', siege = V === 'bubble-siege';
  const fx = new Fx(scene), NC = rescue ? 4 : 5; scene.add(slab(W * 2 + 1, 15, spin ? 0x2a2648 : 0x23597a, -0.5));
  for (const s of [-1, 1]) { const w = box(0.3, 1, 14.4, P.sand, 0.1); w.position.set(s * (W + 0.65), 0, 0); scene.add(w); }
  const line = box(W * 2 + 1, 0.05, 0.08, P.coral, 0.01); line.position.set(0, -0.44, SZ - 1.9); if (!spin) scene.add(line);
  const cells = new Map<string, Cell>(), key = (q: number, r: number) => q + ',' + r;
  let topR = 0, theta = 0, shotsLeft = spin ? 60 : 30, misses = 0, over = false, tm = 0, useBot = false, aim = 0, cur = 0, nxt = 0, pushT = 9, fishLeft = 0, botT = 0.6, level = 1;
  const hub = spin ? box(0.5, 0.5, 0.5, P.sun, 0.1) : null; if (hub) { hub.position.set(0, 0, -1.5); scene.add(hub); }
  const local = (q: number, r: number): [number, number] => [D * (q + r / 2), D * RH * r];
  const world = (q: number, r: number): [number, number] => { const [x, z] = local(q, r); if (spin) { const c = Math.cos(theta), s = Math.sin(theta); return [x * c - z * s, -1.5 + x * s + z * c]; } return [x, TOP + 0.5 + (r - topR) * D * RH]; };
  const toLocal = (x: number, z: number): [number, number] => { if (spin) { const c = Math.cos(-theta), s = Math.sin(-theta), dz = z + 1.5; return [x * c - dz * s, x * s + dz * c]; } return [x, (z - TOP - 0.5) + topR * D * RH]; };
  const inRow = (q: number, r: number) => Math.abs(local(q, r)[0]) <= W - 0.45;
  const mk = (q: number, r: number, c: number, fish = false) => { const o = new THREE.Group(), b = ball(0.47, mat(ctx.colors[c], { rough: 0.4 }), 1); o.add(b); if (ctx.colorBlind) { const l = label(['●', '■', '▲', '◆', '✚'][c], 0.5, '#ffffff'); l.position.y = 0.48; o.add(l); } if (fish) { const f = cone(0.2, 0.5, P.white, 4); f.rotation.z = Math.PI / 2; f.position.y = 0.5; o.add(f); fishLeft++; } scene.add(o); cells.set(key(q, r), { q, r, c, o, fish }); };
  const addRow = (r: number) => { for (let q = -8; q <= 8; q++) if (inRow(q, r)) mk(q, r, Math.floor(ctx.rand() * NC), rescue && ctx.rand() < 0.14); };
  const setup = () => { if (spin) { for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) if (Math.abs(q + r) <= 3 && (q || r) && Math.hypot(...local(q, r)) < 2.2 + Math.min(1, level * 0.4)) mk(q, r, Math.floor(ctx.rand() * NC)); mk(0, 0, 0); (cells.get('0,0')!.o.children[0] as THREE.Mesh).material = mat(P.ink); cells.get('0,0')!.c = -1; }
    else for (let r = 0; r < (siege ? 4 : rescue ? 6 : 5); r++) addRow(r); };
  setup();
  const colours = () => { const s = new Set<number>(); for (const c of cells.values()) if (c.c >= 0) s.add(c.c); return s.size ? [...s] : [0]; };
  const pick = () => { const cs = colours(); return cs[Math.floor(ctx.rand() * cs.length)]; };
  cur = pick(); nxt = pick();
  const curM = ball(0.47, ctx.colors[cur], 1), nxtM = ball(0.3, ctx.colors[nxt], 1); curM.position.set(0, 0, SZ); nxtM.position.set(-2.2, 0, SZ + 0.5); scene.add(curM, nxtM);
  const paintQ = () => { (curM.material as THREE.MeshStandardMaterial).color.set(ctx.colors[cur]); (nxtM.material as THREE.MeshStandardMaterial).color.set(ctx.colors[nxt]); };
  const dots = Array.from({ length: 10 }, () => { const d = ball(0.08, mat(P.white, { emissive: 0xffffff }), 0); d.castShadow = false; scene.add(d); return d; });
  let shot: { x: number; z: number; vx: number; vz: number; m: THREE.Mesh } | null = null;
  // Flies a bubble from the shooter and returns the cell where it sticks, or null if it leaves the board.
  const trace = (a: number, path?: [number, number][]): [number, number] | null => { let x = 0, z = SZ, vx = Math.sin(a) * 0.2, vz = -Math.cos(a) * 0.2; for (let i = 0; i < 400; i++) { x += vx; z += vz; if (Math.abs(x) > W - 0.05) { x = Math.sign(x) * (W - 0.05); vx = -vx; } if (path && i % 6 === 0) path.push([x, z]); const st = stick(x, z); if (st) return st; if (z < TOP - 1) return null; } return null; };
  const stick = (x: number, z: number): [number, number] | null => { let touch = !spin && z <= TOP + 0.55; if (!touch) for (const c of cells.values()) { const [cx, cz] = world(c.q, c.r); if ((cx - x) ** 2 + (cz - z) ** 2 < 0.82) { touch = true; break; } } if (!touch) return null;
    const [lx, lz] = toLocal(x, z), r0 = Math.round(lz / (D * RH)), q0 = Math.round(lx / D - r0 / 2); let best: [number, number] | null = null, bd = 1e9;
    for (let dr = -1; dr <= 1; dr++) for (let dq = -1; dq <= 1; dq++) { const q = q0 + dq, r = r0 + dr; if (cells.has(key(q, r)) || (!spin && (r < topR || !inRow(q, r)))) continue; if (!(DIRS.some(([a, b]) => cells.has(key(q + a, r + b))) || (!spin && r === topR))) continue; const [px, pz] = local(q, r), d = (px - lx) ** 2 + (pz - lz) ** 2; if (d < bd) { bd = d; best = [q, r]; } } return best; };
  const group = (q: number, r: number, c: number) => { const seen = new Set<string>([key(q, r)]), st: [number, number][] = [[q, r]], out: [number, number][] = []; while (st.length) { const [a, b] = st.pop()!; out.push([a, b]); for (const [da, db] of DIRS) { const k = key(a + da, b + db), n = cells.get(k); if (n && n.c === c && !seen.has(k)) { seen.add(k); st.push([a + da, b + db]); } } } return out; };
  const remove = (c: Cell, drop: boolean) => { cells.delete(key(c.q, c.r)); const [x, z] = world(c.q, c.r); if (c.fish) { fishLeft--; ctx.addScore(50); ctx.toast('Fish freed'); } if (drop) fx.to(c.o.position, { y: -3 }, 0.4, undefined, () => scene.remove(c.o)); else { scene.remove(c.o); fx.burst(x, 0.3, z, ctx.colors[Math.max(0, c.c)], 5, 3); } };
  const land = (q: number, r: number) => { mk(q, r, cur); const g = group(q, r, cur); let popped = 0;
    if (g.length >= 3) { for (const [a, b] of g) remove(cells.get(key(a, b))!, false); popped = g.length; ctx.addScore(g.length * 10); ctx.sfx('pop', 1 + g.length * 0.05);
      const live = new Set<string>(), st: Cell[] = [...cells.values()].filter((c) => (spin ? c.q === 0 && c.r === 0 : c.r === topR)); st.forEach((c) => live.add(key(c.q, c.r))); while (st.length) { const c = st.pop()!; for (const [da, db] of DIRS) { const k = key(c.q + da, c.r + db), n = cells.get(k); if (n && !live.has(k)) { live.add(k); st.push(n); } } }
      let fell = 0; for (const c of [...cells.values()]) if (!live.has(key(c.q, c.r))) { remove(c, true); fell++; } if (fell) { ctx.addScore(fell * 20); ctx.sfx('coin'); } }
    else { ctx.sfx('thud'); misses++; if (V === 'reef-bubbles' && misses % 5 === 0) pushRow(); if (spin) theta += 0.12; }
    void popped; cur = nxt; nxt = pick(); if (!colours().includes(cur)) cur = pick(); paintQ(); check(); };
  const pushRow = () => { topR--; addRow(topR); ctx.sfx('whoosh'); };
  const finish = (won: boolean, note: string) => { if (over) return; over = true; ctx.sfx(won ? 'win' : 'lose'); fx.after(0.5, () => ctx.end({ won, note })); };
  const check = () => { const real = [...cells.values()].filter((c) => c.c >= 0);
    if (spin) { if (!real.length) { ctx.addScore(200); level++; ctx.toast(`Cluster ${level}`); for (const c of [...cells.values()]) { scene.remove(c.o); cells.delete(key(c.q, c.r)); } setup(); cur = pick(); nxt = pick(); paintQ(); } else if (real.some((c) => Math.hypot(...local(c.q, c.r)) > 5.3)) finish(false, 'The cluster grew too big.'); else if (shotsLeft <= 0) finish(true, `Sixty shots used on ${level} ${level === 1 ? 'cluster' : 'clusters'}.`); return; }
    if (real.some((c) => world(c.q, c.r)[1] > SZ - 2.3)) return finish(false, 'The bubbles reached your line.');
    if (rescue && fishLeft <= 0) return finish(true, 'Every fish is free.');
    if (count && shotsLeft <= 0) return finish(true, 'All thirty shots used.');
    if (!real.length) { if (siege || count) { for (let r = 0; r < 4; r++) addRow(topR + r); ctx.addScore(100); } else { ctx.addScore(300); finish(true, 'You cleared the whole ceiling.'); } } };
  const fire = () => { if (shot || over) return; const m = ball(0.47, ctx.colors[cur], 1); scene.add(m); shot = { x: 0, z: SZ, vx: Math.sin(aim) * 15, vz: -Math.cos(aim) * 15, m }; curM.visible = false; if (count || spin) shotsLeft--; ctx.sfx('shoot'); };
  const pt = new THREE.Vector3();
  return {
    update(dt) {
      fx.update(dt); tm += dt; const inp = ctx.input;
      if (spin && !over) theta += dt * 0.22;
      if (!useBot && !over) { const ax = inp.axisX(); if (ax) aim = clamp(aim + ax * dt * 1.4, -1.3, 1.3); if (inp.down && inp.ground(0, pt) && pt.z < SZ - 0.4) aim = clamp(Math.atan2(pt.x, SZ - pt.z), -1.3, 1.3); if (inp.justUp || inp.hit('Space')) fire(); }
      if (siege && !over) { pushT -= dt; if (pushT <= 0) { pushT = Math.max(0.6, 9 - tm * 0.07); pushRow(); check(); } }
      if (shot) { for (let k = 0; k < 3 && shot; k++) { shot.x += shot.vx * dt / 3; shot.z += shot.vz * dt / 3; if (Math.abs(shot.x) > W - 0.05) { shot.x = Math.sign(shot.x) * (W - 0.05); shot.vx = -shot.vx; ctx.sfx('blip'); } const st = stick(shot.x, shot.z); if (st || shot.z < TOP - 1) { scene.remove(shot.m); shot = null; curM.visible = true; if (st) land(st[0], st[1]); else { cur = nxt; nxt = pick(); paintQ(); check(); } } } if (shot) shot.m.position.set(shot.x, 0, shot.z); }
      for (const c of cells.values()) { const [x, z] = world(c.q, c.r); c.o.position.x = x; c.o.position.z = z; }
      const path: [number, number][] = []; if (!shot && !over) trace(aim, path); dots.forEach((d, i) => { const p = path[i + 1]; d.visible = !!p && !shot; if (p) d.position.set(p[0], 0, p[1]); });
      ctx.info(count ? `Shots ${shotsLeft}` : rescue ? `Fish to free ${fishLeft}` : siege ? `Next row ${Math.ceil(pushT)} s` : spin ? `Cluster ${level}  ·  Shots ${shotsLeft}` : `Row drops in ${5 - (misses % 5)}`);
      stage.setView({ target: [0, 0, 0.3], dir: [0, 1, 0.32], width: W * 2 + 1.8, height: 15.5 }); stage.shadowArea(10, 0, 0, 0);
    },
    bot(dt) {
      useBot = true; if (shot || over) return; botT -= dt; if (botT > 0) return; botT = 0.45;
      let best = 0, bs = -1; for (let a = -1.25; a <= 1.25; a += 0.05) { const st = trace(a); if (!st) continue; const n = DIRS.reduce((s, [da, db]) => { const c = cells.get(key(st[0] + da, st[1] + db)); return s + (c && c.c === cur ? group(c.q, c.r, cur).length : 0); }, 0), sc = Math.min(n, 6) * 10 + ctx.rand() * 4 - (spin ? 0 : st[1] - topR); if (sc > bs) { bs = sc; best = a; } }
      aim = best + (!ctx.attract && ctx.rand() < 0.12 ? (ctx.rand() - 0.5) * 0.5 : 0); fire();
    },
  };
}
