import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cyl, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp } from '../engine/rng';
import { Fx, person } from '../engine/kit';

// Water Flow. Get the water to where it is needed.
//  dig-the-channel   drag through the sand so the pool drains into the tub
//  fill-the-glass    place slanted planks, then pour
//  pipe-turner       turn the pipes before the water arrives
//  lava-meets-water  pour water on lava to make a stone path, then walk it
//  dam-keeper        open and close three gates as the rain comes and goes
const WATER = 0x3ba7f0;
export default function create(ctx: Ctx): Game { const V = ctx.variant; return V === 'pipe-turner' ? pipes(ctx) : V === 'lava-meets-water' ? lava(ctx) : V === 'dam-keeper' ? dam(ctx) : cells(ctx); }
// Cell kinds for the two falling-water versions.
const E = 0, SAND = 1, ROCK = 2, BS = 3, FS = 4, DRAIN = 5;
function cells(ctx: Ctx): Game {
  const { scene, stage } = ctx, dig = ctx.variant === 'dig-the-channel', fx = new Fx(scene), GW = 9, GH = 13, S = 0.8, LEVELS = 5, g = new THREE.Group(); scene.add(g);
  const back = box(GW * S + 0.6, GH * S + 0.6, 0.3, dig ? 0x5b4a3a : 0xdfeffc, 0.08); back.position.set(0, GH * S / 2, -0.6); scene.add(back); scene.add(slab(40, 40, dig ? 0x7ccf8a : 0xfff4dc, -0.3));
  let level = 0, lives = 3, over = false, grid: number[] = [], wat: { x: number; y: number; d: number; m: THREE.Mesh; gone: boolean; rest: number }[] = [], gx = 4, sx = 4, total = 0, inTub = 0, lost = 0, need = 0, tick = 0, pouring = false, toPour = 0, budget = 0, useBot = false, botT = 0.6, botQ: number[] = [], meshes: (THREE.Object3D | null)[] = [], done = 0; const pt = new THREE.Vector3();
  const id = (x: number, y: number) => y * GW + x, wx = (x: number) => (x - (GW - 1) / 2) * S, wy = (y: number) => (GH - 0.5 - y) * S, at = (x: number, y: number) => (x < 0 || x >= GW || y >= GH ? ROCK : y < 0 ? E : grid[id(x, y)]), wet = (x: number, y: number) => wat.some((w) => !w.gone && w.x === x && w.y === y);
  const tubM = new THREE.Group(); for (const [x, w, h, y] of [[-1.3, 0.14, 1, 0.5], [1.3, 0.14, 1, 0.5], [0, 2.74, 0.14, 0.02]] as const) { const b = box(w, h, 0.7, dig ? P.wood : mat(0xbfe6ff, { opacity: 0.6 }), 0.03); b.position.set(x, y - 0.3, 0); tubM.add(b); } scene.add(tubM);
  const cellMesh = (k: number): THREE.Object3D | null => k === SAND ? box(S, S, 0.5, 0xe8c887, 0.04) : k === ROCK ? box(S, S, 0.55, P.stone, 0.1) : k === DRAIN ? box(S * 0.9, S * 0.3, 0.5, P.ink, 0.04) : k === BS || k === FS ? (() => { const p = box(S * 1.38, 0.12, 0.5, P.wood, 0.03); p.rotation.z = k === BS ? -Math.PI / 4 : Math.PI / 4; return p; })() : null;
  const setCell = (x: number, y: number, k: number) => { const i = id(x, y); grid[i] = k; if (meshes[i]) g.remove(meshes[i]!); const m = cellMesh(k); meshes[i] = m; if (m) { m.position.set(wx(x), wy(y), 0); g.add(m); } };
  const addW = (x: number, y: number) => { const m = ball(S * 0.36, mat(WATER, { opacity: 0.9 }), 1); m.castShadow = false; g.add(m); wat.push({ x, y, d: ctx.rand() < 0.5 ? 1 : -1, m, gone: false, rest: 0 }); total++; };
  const route = (): number[] => { const prev = new Map<number, number>(), q: number[] = []; for (let x = sx - 1; x <= sx + 1; x++) { q.push(id(x, 2)); prev.set(id(x, 2), -1); } while (q.length) { const c = q.shift()!, x = c % GW, y = Math.floor(c / GW); if (y === GH - 1 && Math.abs(x - gx) <= 1) { const out: number[] = []; let k = c; while (k >= 0) { out.unshift(k); k = prev.get(k)!; } return out; } for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || nx >= GW || ny >= GH) continue; const k = grid[id(nx, ny)]; if (k === ROCK || k === DRAIN || prev.has(id(nx, ny))) continue; if (dy === 0 && (at(x, y + 1) === DRAIN || at(nx, y + 1) === DRAIN)) continue; prev.set(id(nx, ny), c); q.push(id(nx, ny)); } } return []; };
  const build = () => { g.clear(); meshes = []; wat = []; grid = Array(GW * GH).fill(E); total = inTub = lost = done = 0; pouring = false; botQ = []; for (let tries = 0; tries < 40; tries++) { sx = 1 + Math.floor(ctx.rand() * (GW - 2)); gx = 1 + Math.floor(ctx.rand() * (GW - 2)); if (dig) { for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) grid[id(x, y)] = y < 2 ? (Math.abs(x - sx) <= 1 ? E : ROCK) : ctx.rand() < 0.1 + level * 0.03 && y > 3 ? ROCK : ctx.rand() < 0.03 + level * 0.015 && y > 3 && y < GH - 1 ? DRAIN : SAND; for (let x = 0; x < GW; x++) if (Math.abs(x - gx) > 1) grid[id(x, GH - 1)] = ROCK; if (route().length) break; } else { for (let i = 0; i < grid.length; i++) grid[i] = E; const n = level; for (let k = 0; k < n; k++) grid[id(Math.floor(ctx.rand() * GW), 4 + Math.floor(ctx.rand() * 6))] = ROCK; if (Math.abs(sx - gx) >= 2 && stairs().length) break; } }
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const k = grid[id(x, y)]; grid[id(x, y)] = E; setCell(x, y, k); }
    if (dig) { for (let y = 0; y < 2; y++) for (let x = sx - 1; x <= sx + 1; x++) addW(x, y); need = 4; } else { toPour = 18; need = 12; budget = stairs().length + (level < 2 ? 1 : 0); total = 18; }
    tubM.position.set(wx(gx), 0, 0); };
  // Planks that carry the stream from the tap's column over to the glass.
  const stairs = (): number[] => { const dir = Math.sign(gx - sx), n = Math.abs(gx - sx) - 1; for (let y0 = 3; y0 < GH - n - 1; y0++) { const out: number[] = []; let ok = true; for (let k = 0; k < n; k++) { const x = sx + dir * k, y = y0 + k; if (at(x, y) !== E || at(x + dir, y - 1) !== E || at(x, y - 1) !== E) ok = false; out.push(id(x, y)); } for (let y = 0; y < y0 && ok; y++) if (at(sx, y) !== E) ok = false; for (let y = y0 + n - 1; y < GH && ok; y++) if (at(sx + dir * n, y) !== E) ok = false; if (ok && n > 0) return out; } return []; };
  build(); const btn = dig ? null : ctx.buttons([{ id: 'go', label: 'Pour' }], () => { if (!pouring && !over) { pouring = true; ctx.sfx('whoosh'); } });
  const used = () => grid.filter((k) => k === BS || k === FS).length;
  const finish = () => { if (inTub >= need) { ctx.addScore(20 + inTub * 2); ctx.sfx('win'); level++; if (level >= LEVELS) { over = true; ctx.end({ won: true, note: 'Five rounds of water delivered.' }); return; } ctx.toast(`Round ${level + 1}`); build(); } else { lives--; ctx.sfx('lose'); if (lives <= 0) { over = true; ctx.end({ won: level >= 3, note: `Not enough water arrived in round ${level + 1}.` }); return; } ctx.toast(`Too little water: ${lives} tries left`); const keep = level; level = keep; build(); } };
  return {
    update(dt) {
      fx.update(dt); const inp = ctx.input; stage.setView({ target: [0, GH * S / 2 - 0.2, 0], dir: [0, 0.05, 1], width: GW * S + 1, height: GH * S + 3.6 }); stage.shadowArea(12, 0, 4, 0);
      if (over) return;
      if (!useBot && inp.wall(0, pt)) { const x = Math.round(pt.x / S + (GW - 1) / 2), y = Math.round(GH - 0.5 - pt.y / S); if (x >= 0 && x < GW && y >= 0 && y < GH) { if (dig && inp.down && grid[id(x, y)] === SAND) { setCell(x, y, E); ctx.sfx('tap', 0.8); } if (!dig && inp.tap && !pouring && y > 1 && y < GH - 1) { const k = grid[id(x, y)]; if (k === E && used() < budget) setCell(x, y, BS); else if (k === BS) setCell(x, y, FS); else if (k === FS) setCell(x, y, E); else if (k === E) ctx.toast('No planks left'); ctx.sfx('tap'); } } }
      tick -= dt; if (tick <= 0) { tick = 0.07; if (pouring && toPour > 0 && !wet(sx, 0)) { toPour--; total--; addW(sx, 0); }
        wat.sort((a, b) => b.y - a.y); for (const w of wat) { if (w.gone) continue; const b = at(w.x, w.y + 1); let moved = true;
          if (w.y >= GH - 1) { w.gone = true; g.remove(w.m); if (Math.abs(w.x - gx) <= 1) { inTub++; ctx.sfx('blip', 1.4); } else lost++; continue; }
          if (b === DRAIN) { w.gone = true; g.remove(w.m); lost++; ctx.sfx('hit', 0.6); continue; }
          if (b === E && !wet(w.x, w.y + 1)) w.y++; else if ((b === BS || b === FS) && at(w.x + (b === BS ? 1 : -1), w.y) === E && !wet(w.x + (b === BS ? 1 : -1), w.y)) w.x += b === BS ? 1 : -1;
          else if (at(w.x + w.d, w.y) === E && !wet(w.x + w.d, w.y)) w.x += w.d; else if (at(w.x - w.d, w.y) === E && !wet(w.x - w.d, w.y)) { w.d = -w.d; w.x += w.d; } else moved = false; w.rest = moved ? 0 : w.rest + 1; }
        wat = wat.filter((w) => !w.gone); const active = wat.length + (dig ? 0 : toPour);
        if (dig) { if (inTub >= need && (active === 0 || wat.every((w) => w.rest > 12))) finish(); else if (total - lost < need) finish(); } else if (pouring && toPour === 0 && (active === 0 || wat.every((w) => w.rest > 25))) finish(); }
      for (const w of wat) { w.m.position.x += (wx(w.x) - w.m.position.x) * Math.min(1, dt * 22); w.m.position.y += (wy(w.y) - w.m.position.y) * Math.min(1, dt * 22); }
      ctx.info(`Round ${Math.min(level + 1, LEVELS)}/${LEVELS}  ·  Water ${inTub}/${need}${dig ? `  ·  Tries ${lives}` : `  ·  Planks ${budget - used()}`}`); void btn; void done;
    },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = 0.09;
      if (dig) { if (!botQ.length) { botQ = route().filter((c) => grid[c] === SAND); if (!botQ.length) { botT = 1; return; } } const c = botQ.shift()!; if (grid[c] === SAND) setCell(c % GW, Math.floor(c / GW), E); }
      else if (!pouring) { const st = stairs(), dir = Math.sign(gx - sx); for (const c of st) setCell(c % GW, Math.floor(c / GW), dir > 0 ? BS : FS); if (!ctx.attract && ctx.rand() < 0.25 && st.length) setCell(st[0] % GW, Math.floor(st[0] / GW), E); pouring = true; } },
  };
}
function pipes(ctx: Ctx): Game {
  const { scene, stage } = ctx, fx = new Fx(scene), GW = 5, GH = 6, S = 1.5, LEVELS = 5, g = new THREE.Group(); scene.add(g); scene.add(slab(40, 40, 0x2c3e50, -0.2));
  const OPEN: number[][] = [[0, 2], [0, 1], [0, 1, 3]], DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
  let level = 0, lives = 3, over = false, type: number[] = [], rot: number[] = [], sol: number[] = [], path: number[] = [], r0 = 0, r1 = 0, tiles: THREE.Group[] = [], flowT = 0, filled: number[] = [], cur = -1, from = 3, wait = 0, useBot = false, botT = 0.5, bi = 0, fast = false; const pt = new THREE.Vector3();
  const wx = (x: number) => (x - (GW - 1) / 2) * S, wz = (y: number) => (y - (GH - 1) / 2) * S, opens = (i: number, r = rot[i]) => OPEN[type[i]].map((d) => (d + r) % 4);
  const tileMesh = (t: number, wet: boolean) => { const o = new THREE.Group(), c = wet ? WATER : 0xcfd8dc; for (const d of OPEN[t]) { const p = cyl(0.22, 0.22, S / 2, wet ? mat(c, { emissive: 0x1565c0 }) : c, 8); p.rotation.x = Math.PI / 2; const h = new THREE.Group(); p.position.z = -S / 4; h.add(p); h.rotation.y = -d * Math.PI / 2; o.add(h); } const hub = ball(0.26, wet ? mat(c, { emissive: 0x1565c0 }) : c, 0); o.add(hub); return o; };
  const draw = () => { g.clear(); tiles = type.map((t, i) => { const o = tileMesh(t, filled.includes(i)), base = box(S * 0.94, 0.12, S * 0.94, 0x455a64, 0.06); base.position.y = -0.2; o.add(base); o.position.set(wx(i % GW), 0.2, wz(Math.floor(i / GW))); o.rotation.y = -rot[i] * Math.PI / 2; (base as THREE.Mesh).rotation.y = 0; g.add(o); return o; }); for (const [x, z, c] of [[wx(-1) + 0.2, wz(r0), WATER], [wx(GW) - 0.2, wz(r1), P.sun]] as const) { const e = cyl(0.3, 0.3, S * 0.6, c, 8); e.rotation.z = Math.PI / 2; e.position.set(x, 0.2, z); g.add(e); } };
  const build = () => { for (;;) { r0 = Math.floor(ctx.rand() * GH); const seen = new Set<number>(); let x = 0, y = r0; path = [id(x, y)]; seen.add(path[0]); let ok = true; while (!(x === GW - 1 && path.length > 6 + level && ctx.rand() < 0.6)) { const opts = [0, 1, 2, 3].filter((d) => { const nx = x + DX[d], ny = y + DY[d]; return nx >= 0 && nx < GW && ny >= 0 && ny < GH && !seen.has(id(nx, ny)); }); if (!opts.length) { ok = false; break; } const d = opts[Math.floor(ctx.rand() * opts.length)]; x += DX[d]; y += DY[d]; path.push(id(x, y)); seen.add(id(x, y)); } if (ok && path.length < 20) { r1 = y; break; } }
    type = Array.from({ length: GW * GH }, () => Math.floor(ctx.rand() * 3)); rot = type.map(() => Math.floor(ctx.rand() * 4)); sol = rot.slice();
    path.forEach((c, k) => { const x = c % GW, y = Math.floor(c / GW), pin = k === 0 ? 3 : dirTo(c, path[k - 1]), pout = k === path.length - 1 ? 1 : dirTo(c, path[k + 1]); type[c] = (pin + 2) % 4 === pout ? 0 : ctx.rand() < 0.2 ? 2 : 1; for (let r = 0; r < 4; r++) { const o = opens(c, r); if (o.includes(pin) && o.includes(pout)) { sol[c] = r; break; } } void x; void y; rot[c] = (sol[c] + 1 + Math.floor(ctx.rand() * 3)) % 4; });
    filled = []; cur = -1; from = 3; flowT = -(7 - level * 0.6); wait = 0; bi = 0; fast = false; draw(); };
  function id(x: number, y: number) { return y * GW + x; }
  const dirTo = (a: number, b: number) => { const dx = b % GW - a % GW, dy = Math.floor(b / GW) - Math.floor(a / GW); return dx === 1 ? 1 : dx === -1 ? 3 : dy === 1 ? 2 : 0; };
  build(); ctx.buttons([{ id: 'fast', label: 'Open the tap' }], () => { fast = true; });
  const fail = () => { lives--; ctx.sfx('lose'); ctx.buzz(60); if (lives <= 0) { over = true; ctx.end({ won: level >= 3, note: `The water spilled in round ${level + 1}.` }); return; } ctx.toast(`Spilled: ${lives} tries left`); filled = []; cur = -1; from = 3; flowT = -5; fast = false; bi = 0; draw(); };
  return {
    update(dt) {
      fx.update(dt); const inp = ctx.input; stage.setView({ target: [0, 0, 0.4], dir: [0, 1, 0.45], width: GW * S + 3, height: GH * S + 4.5 }); stage.shadowArea(12, 0, 0, 0);
      if (over) return;
      if (!useBot && inp.tap && inp.ground(0.2, pt)) { const x = Math.round(pt.x / S + (GW - 1) / 2), y = Math.round(pt.z / S + (GH - 1) / 2); if (x >= 0 && x < GW && y >= 0 && y < GH && !filled.includes(id(x, y))) { rot[id(x, y)] = (rot[id(x, y)] + 1) % 4; ctx.sfx('tap'); } }
      tiles.forEach((t, i) => { const want = -rot[i] * Math.PI / 2; let d = want - t.rotation.y; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; t.rotation.y += d * Math.min(1, dt * 18); });
      if (fast && flowT < 0) flowT = 0; flowT += dt * (fast ? 3 : 1); const stepT = Math.max(0.45, 0.95 - level * 0.1);
      if (flowT >= stepT) { flowT = 0; const nxt = cur < 0 ? id(0, r0) : (() => { const o = opens(cur).find((d) => d !== from); if (o === undefined) return -2; const x = cur % GW + DX[o], y = Math.floor(cur / GW) + DY[o]; if (x === GW && y === r1 && o === 1) return -3; if (x < 0 || x >= GW || y < 0 || y >= GH) return -2; from = (o + 2) % 4; return id(x, y); })();
        if (nxt === -3) { ctx.addScore(40 + path.length * 2 + (fast ? 20 : 0)); ctx.sfx('win'); level++; if (level >= LEVELS) { over = true; ctx.end({ won: true, note: 'Five pipe runs connected.' }); return; } ctx.toast(`Round ${level + 1}`); build(); return; }
        if (nxt === -2 || !opens(nxt).includes(from) || filled.includes(nxt)) { fail(); return; } cur = nxt; filled.push(cur); ctx.sfx('blip', 1 + filled.length * 0.04); const old = tiles[cur]; const o = tileMesh(type[cur], true); o.position.copy(old.position); o.rotation.y = old.rotation.y; g.remove(old); g.add(o); tiles[cur] = o; }
      ctx.info(`Round ${Math.min(level + 1, LEVELS)}/${LEVELS}  ·  ${flowT < 0 ? `Water in ${Math.ceil(-flowT)} s` : 'Flowing'}  ·  Tries ${lives}`); void wait;
    },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = ctx.attract ? 0.15 : 0.22 + level * 0.06; while (bi < path.length && rot[path[bi]] === sol[path[bi]]) bi++; if (bi < path.length) { const c = path[bi]; if (!filled.includes(c)) rot[c] = sol[c]; bi++; } else if (ctx.attract) fast = true; },
  };
}
function lava(ctx: Ctx): Game {
  const { scene, stage } = ctx, fx = new Fx(scene), GW = 7, GH = 9, S = 1.15, LEVELS = 5, g = new THREE.Group(); scene.add(g); scene.add(slab(40, 40, 0x3a2a2a, -0.3));
  let level = 0, lives = 3, over = false, stone: boolean[] = [], buckets = 0, walk: number[] | null = null, wt = 0, useBot = false, botT = 0.6, meshes: THREE.Mesh[] = [], hx = 3, start = 3; const pt = new THREE.Vector3(), hero = person(ctx.colors[0]); scene.add(hero);
  const wx = (x: number) => (x - (GW - 1) / 2) * S, wz = (y: number) => (y - (GH - 1) / 2) * S, id = (x: number, y: number) => y * GW + x, solid = (x: number, y: number) => y === 0 || y === GH - 1 || stone[id(x, y)];
  // Cheapest crossing: free over stone, one bucket per lava square.
  const cheapest = (): { cost: number; path: number[] } => { const dist = Array(GW * GH).fill(1e9), prev = Array(GW * GH).fill(-1), dq: number[] = [id(start, GH - 1)]; dist[dq[0]] = 0; while (dq.length) { const c = dq.shift()!, x = c % GW, y = Math.floor(c / GW); for (const [dx, dy] of [[0, -1], [1, 0], [-1, 0], [0, 1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || nx >= GW || ny < 0 || ny >= GH) continue; const w = solid(nx, ny) ? 0 : 1, n = id(nx, ny); if (dist[c] + w < dist[n]) { dist[n] = dist[c] + w; prev[n] = c; if (w) dq.push(n); else dq.unshift(n); } } } let bestC = id(0, 0); for (let x = 0; x < GW; x++) if (dist[id(x, 0)] < dist[bestC]) bestC = id(x, 0); const path: number[] = []; for (let k = bestC; k >= 0; k = prev[k]) path.unshift(k); return { cost: dist[bestC], path }; };
  const draw = () => { g.clear(); meshes = []; for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const ok = solid(x, y), m = box(S * 0.96, ok ? 0.5 : 0.3, S * 0.96, y === 0 ? 0x7ccf8a : y === GH - 1 ? 0x9c8b6c : ok ? P.stone : mat(0xff6a2b, { emissive: 0xc0392b }), 0.06); m.position.set(wx(x), ok ? 0 : -0.15, wz(y)); g.add(m); meshes.push(m); } };
  const build = () => { stone = Array.from({ length: GW * GH }, () => ctx.rand() < 0.3 - level * 0.03); start = Math.floor(ctx.rand() * GW); buckets = cheapest().cost + (level < 2 ? 1 : 0); if (buckets < 2) { stone = stone.map(() => ctx.rand() < 0.12); buckets = cheapest().cost; } walk = null; hx = start; hero.position.set(wx(start), 0.25, wz(GH - 1)); hero.rotation.y = Math.PI; draw(); };
  build(); const go = () => { if (walk || over) return; const c = cheapest(); let p = c.path; if (c.cost > 0) { const i = p.findIndex((k) => !solid(k % GW, Math.floor(k / GW))); p = p.slice(0, i); } walk = p; wt = 0; ctx.sfx('tap'); };
  ctx.buttons([{ id: 'go', label: 'Walk across' }], go);
  return {
    update(dt) {
      fx.update(dt); const inp = ctx.input; stage.setView({ target: [0, 0, 0.3], dir: [0, 1, 0.55], width: GW * S + 1, height: GH * S + 4 }); stage.shadowArea(12, 0, 0, 0);
      if (over) return;
      if (!walk && !useBot && inp.tap && inp.ground(0.25, pt)) { const x = Math.round(pt.x / S + (GW - 1) / 2), y = Math.round(pt.z / S + (GH - 1) / 2); if (x >= 0 && x < GW && y > 0 && y < GH - 1 && !stone[id(x, y)]) { if (buckets > 0) { buckets--; stone[id(x, y)] = true; ctx.sfx('whoosh', 1.3); fx.burst(wx(x), 0.4, wz(y), P.white, 10); draw(); } else ctx.toast('No water left'); } }
      if (inp.hit('Space')) go();
      if (walk) { wt += dt * 5; const i = Math.min(Math.floor(wt), walk.length - 1), c = walk[i], n = walk[Math.min(i + 1, walk.length - 1)], f = Math.min(1, wt - i); hero.position.set(wx(c % GW) + (wx(n % GW) - wx(c % GW)) * f, 0.25, wz(Math.floor(c / GW)) + (wz(Math.floor(n / GW)) - wz(Math.floor(c / GW))) * f); hero.step(wt * 3);
        if (wt >= walk.length + 0.5) { const end = walk[walk.length - 1]; if (Math.floor(end / GW) === 0) { ctx.addScore(30 + buckets * 15); ctx.sfx('win'); level++; if (level >= LEVELS) { over = true; ctx.end({ won: true, note: 'Five lava fields crossed.' }); return; } ctx.toast(`Field ${level + 1}`); build(); } else { lives--; ctx.sfx('lose'); if (lives <= 0) { over = true; ctx.end({ won: level >= 3, note: `No way across field ${level + 1}.` }); return; } ctx.toast(`No path: ${lives} tries left`); build(); } } }
      ctx.info(`Field ${Math.min(level + 1, LEVELS)}/${LEVELS}  ·  Water ${buckets}  ·  Tries ${lives}`); void hx; void clamp;
    },
    bot(dt) { useBot = true; if (walk || over) return; botT -= dt; if (botT > 0) return; botT = 0.25; const c = cheapest(), nxt = c.path.find((k) => !solid(k % GW, Math.floor(k / GW))); if (nxt !== undefined && buckets > 0 && (ctx.attract || ctx.rand() > 0.06)) { buckets--; stone[nxt] = true; draw(); } else go(); },
  };
}
function dam(ctx: Ctx): Game {
  const { scene, stage } = ctx, fx = new Fx(scene); scene.add(slab(40, 40, 0x7ccf8a, -0.2));
  const lv = [0.5, 0.5, 0.5], open = [false, false, false], tanks: { w: THREE.Mesh; gate: THREE.Mesh; x: number; y: number }[] = []; let lives = 3, over = false, tm = 0, rain = 0.1, useBot = false, press = -1, botT = 0; const pt = new THREE.Vector3(), drops: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) { const x = (i - 1) * 3, y = (2 - i) * 1.5, wall = box(2.6, 3 + y, 1.6, 0x9aa5ad, 0.06); wall.position.set(x, (3 + y) / 2 - 3.2 + 0.0, -0.4); scene.add(wall); const w = box(2.3, 1, 1.3, mat(WATER, { opacity: 0.85 }), 0.04); scene.add(w); const gate = box(0.3, 0.9, 1.5, P.coral, 0.05); scene.add(gate); for (const f of [0.15, 0.9]) { const l = box(2.5, 0.04, 0.05, f < 0.5 ? P.sun : P.coral, 0); l.position.set(x, y - 0.2 + f * 2.6, 0.45); l.castShadow = false; scene.add(l); } tanks.push({ w, gate, x, y: y - 0.2 }); }
  for (let i = 0; i < 14; i++) { const d = box(0.04, 0.3, 0.04, WATER, 0); d.castShadow = false; scene.add(d); drops.push(d); }
  const lose = (why: string, i: number) => { lives--; lv[i] = 0.5; ctx.sfx('lose'); ctx.buzz(60); ctx.toast(why); stage.shake(0.15, 0.25); if (lives <= 0) { over = true; ctx.end({ note: `The dams held for ${Math.floor(tm)} seconds.` }); } };
  return {
    update(dt) {
      fx.update(dt); const inp = ctx.input; stage.setView({ target: [0, 1.6, 0], dir: [0, 0.3, 1], width: 10.5, height: 11 }); stage.shadowArea(12, 0, 0, 0);
      if (over) return; tm += dt; if (Math.floor(tm) > Math.floor(tm - dt)) ctx.addScore(1);
      if (!useBot) { press = -1; if (inp.tap && inp.wall(0.4, pt)) press = clamp(Math.round(pt.x / 3 + 1), 0, 2); for (let i = 0; i < 3; i++) if (inp.hit(`Digit${i + 1}`)) press = i; }
      if (press >= 0) { open[press] = !open[press]; ctx.sfx('tap'); press = -1; }
      rain = clamp(0.1 + 0.09 * Math.sin(tm * 0.37) + 0.08 * Math.sin(tm * 0.11 + 2) + tm * 0.0022 + (Math.sin(tm * 0.05) > 0.8 ? 0.15 : 0), 0, 0.6);
      lv[0] += rain * dt; lv[1] += rain * 0.25 * dt; lv[2] -= 0.05 * dt; for (let i = 0; i < 3; i++) if (open[i]) { const f = Math.min(lv[i], 0.3 * dt); lv[i] -= f; if (i < 2) lv[i + 1] += f; }
      for (let i = 0; i < 3; i++) { if (lv[i] > 1) lose(['The top dam overflowed', 'The middle dam overflowed', 'The town flooded'][i], i); if (i === 2 && lv[i] <= 0.02) lose('The town ran dry', i); lv[i] = Math.max(0, lv[i]); const t = tanks[i], h = 0.05 + lv[i] * 2.6; t.w.scale.y = h; t.w.position.set(t.x, t.y + h / 2, 0); t.gate.position.set(t.x + 1.4, t.y + 0.4 + (open[i] ? 0.9 : 0), 0.2); (t.w.material as THREE.MeshStandardMaterial).color.setHex(lv[i] > 0.9 || (i === 2 && lv[i] < 0.15) ? 0xe5484d : WATER); }
      drops.forEach((d, i) => { d.visible = i < rain * 30; d.position.set(-3 + ((i * 0.37 + tm * 0.3) % 1) * 2.4 - 1.2, 9 - ((tm * 6 + i * 1.7) % 6), 0.5); });
      ctx.info(`Rain ${rain < 0.12 ? 'light' : rain < 0.28 ? 'steady' : 'heavy'}  ·  Lives ${lives}`);
    },
    bot(dt) { useBot = true; botT -= dt; if (botT > 0) return; botT = ctx.attract ? 0.1 : 0.25 + tm * 0.006; for (let i = 0; i < 3; i++) { const want = i < 2 ? lv[i] > 0.55 && lv[i + 1] < 0.8 || lv[i] > 0.9 : lv[2] > 0.7; if (want !== open[i]) { press = i; return; } } },
  };
}
