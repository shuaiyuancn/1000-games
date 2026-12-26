import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx } from '../engine/kit';

// Object Merger. Drop round things; two alike that touch become one bigger thing.
//  melon-tumble   a bucket: keep the pile under the line
//  planet-tumble  everything falls towards the middle of a round well
//  pet-tumble     the pets wriggle about on their own
//  merge-orders   make the sizes the customers ask for
//  merge-defence  the pile shoots at raiders crossing overhead
interface B { x: number; y: number; vx: number; vy: number; l: number; r: number; m: THREE.Object3D; age: number; over: number; cd: number; dead?: boolean }
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx, V = ctx.variant, planet = V === 'planet-tumble', pets = V === 'pet-tumble', orders = V === 'merge-orders', defence = V === 'merge-defence', fx = new Fx(scene);
  const COL = [P.coral, P.sun, P.mint, P.sky, P.grape, P.rose, P.leaf, P.sand, P.cream], rad = (l: number) => 0.3 + l * 0.15, HW = 3.1, TOP = defence ? 6.2 : 7.4, RING = 4.7, MAXL = 8;
  if (planet) { const bk = box(60, 60, 0.2, 0x1c1a33); bk.position.z = -1.5; scene.add(bk); } else scene.add(slab(60, 60, 0x3b3350, -0.2));
  if (planet) { const ring = new THREE.Mesh(new THREE.TorusGeometry(RING, 0.06, 6, 48), mat(P.white, { emissive: 0.6 })); ring.position.z = -0.3; scene.add(ring); const core = ball(0.35, P.ink, 1); scene.add(core); }
  else { const backW = box(HW * 2 + 0.3, 9.4, 0.3, 0x2b2540, 0.05); backW.position.set(0, 4.6, -1.1); scene.add(backW); for (const sx of [-1, 1]) { const w = box(0.25, 9.2, 2, P.ink, 0.05); w.position.set(sx * (HW + 0.13), 4.6, 0); scene.add(w); } const fl = box(HW * 2 + 0.5, 0.25, 2, P.ink, 0.05); fl.position.y = -0.12; scene.add(fl); const line = box(HW * 2, 0.05, 0.05, mat(P.coral, { emissive: 0.8 })); line.position.set(0, TOP, -0.9); scene.add(line); }
  const mk = (l: number): THREE.Object3D => { const g = new THREE.Group(), b = ball(1, COL[l], pets ? 1 : l % 2); g.add(b); if (pets) { for (const sx of [-1, 1]) { const e = ball(0.16, P.white, 0), p = ball(0.08, P.ink, 0), ear = ball(0.3, COL[l], 0); e.position.set(sx * 0.35, 0.25, 0.85); p.position.set(sx * 0.35, 0.25, 0.98); ear.position.set(sx * 0.65, 0.75, 0); g.add(e, p, ear); } } g.scale.setScalar(rad(l)); scene.add(g); return g; };
  let bs: B[] = [], aim = 0, nextL = 0, cool = 0, over = false, useBot = false, botT = 0.6, tm = 0, ghost = mk(0), drops = 0, order = 3, served = 0, lives = 3; const raiders: { x: number; hp: number; max: number; m: THREE.Mesh }[] = []; let raidT = 4; const shots: { m: THREE.Mesh; t: number }[] = [];
  const orderIcon: THREE.Object3D | null = null;
  const newOrder = () => { order = 3 + Math.floor(ctx.rand() * Math.min(4, 2 + served / 2)); if (orderIcon) { scene.remove(orderIcon); } };
  let oIcon: THREE.Object3D | null = null; const showOrder = () => { if (oIcon) scene.remove(oIcon); oIcon = mk(order); oIcon.scale.multiplyScalar(0.55); oIcon.position.set(HW + 1, TOP + 0.6, 0); }; if (orders) { if (orderIcon) scene.remove(orderIcon); showOrder(); }
  const pickNext = () => { nextL = Math.floor(ctx.rand() * 3 + (ctx.rand() < 0.15 ? 1 : 0)); scene.remove(ghost); ghost = mk(nextL); };
  pickNext();
  const add = (x: number, y: number, l: number, vx = 0, vy = 0): B => { const b: B = { x, y, vx, vy, l, r: rad(l), m: mk(l), age: 0, over: 0, cd: ctx.rand() }; bs.push(b); return b; };
  const drop = () => { if (cool > 0 || over) return; cool = 0.55; drops++; if (planet) { add(Math.cos(aim) * 5.4, Math.sin(aim) * 5.4, nextL, -Math.cos(aim) * 5, -Math.sin(aim) * 5); } else add(Math.max(-HW + rad(nextL), Math.min(HW - rad(nextL), aim)), TOP + 1.3, nextL); ctx.sfx('whoosh', 1.2); pickNext(); };
  const merge = (a: B, b: B) => { a.dead = b.dead = true; scene.remove(a.m); scene.remove(b.m); const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, l = a.l + 1; fx.burst(x, y, 0.5, COL[a.l], 8); ctx.addScore((a.l + 1) * 10); ctx.sfx('pop', 0.8 + a.l * 0.08); if (l > MAXL) { ctx.addScore(300); ctx.toast('Biggest of all!'); return; } if (orders && l === order) { served++; ctx.addScore(100); ctx.sfx('coin'); ctx.toast('Order served!'); fx.burst(x, y, 0.5, P.sun, 14); if (served >= 6) { over = true; ctx.end({ won: true, note: `All six orders served in ${drops} drops.` }); return; } newOrder(); showOrder(); return; } const n = add(x, y, l, (a.vx + b.vx) / 2, (a.vy + b.vy) / 2); n.age = 1; };
  const step = (dt: number) => { for (const b of bs) { if (planet) { const d = Math.hypot(b.x, b.y) || 1; b.vx -= b.x / d * 9 * dt; b.vy -= b.y / d * 9 * dt; b.vx *= 1 - 1.2 * dt; b.vy *= 1 - 1.2 * dt; } else b.vy -= 16 * dt; if (pets && b.age > 0.5) { b.vx += (ctx.rand() - 0.5) * 14 * dt; b.vy += (ctx.rand() - 0.3) * 8 * dt; } b.x += b.vx * dt; b.y += b.vy * dt; }
    for (let it = 0; it < 5; it++) { for (let i = 0; i < bs.length; i++) { const a = bs[i]; if (a.dead) continue; for (let j = i + 1; j < bs.length; j++) { const b = bs[j]; if (b.dead) continue; const dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r, d2 = dx * dx + dy * dy; if (d2 >= rr * rr) continue; if (a.l === b.l) { merge(a, b); if (over) return; break; } const d = Math.sqrt(d2) || 0.001, nx = dx / d, ny = dy / d, ma = a.r * a.r, mb = b.r * b.r, pen = rr - d, ta = mb / (ma + mb); a.x -= nx * pen * ta; a.y -= ny * pen * ta; b.x += nx * pen * (1 - ta); b.y += ny * pen * (1 - ta); const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; if (rv < 0) { const jx = rv * nx, jy = rv * ny; a.vx += jx * ta; a.vy += jy * ta; b.vx -= jx * (1 - ta); b.vy -= jy * (1 - ta); } } }
      if (!planet) for (const b of bs) { if (b.x < -HW + b.r) { b.x = -HW + b.r; if (b.vx < 0) b.vx *= -0.2; } if (b.x > HW - b.r) { b.x = HW - b.r; if (b.vx > 0) b.vx *= -0.2; } if (b.y < b.r) { b.y = b.r; if (b.vy < 0) b.vy *= -0.15; b.vx *= 0.9; } } }
    bs = bs.filter((b) => !b.dead); };
  return {
    update(dt) {
      fx.update(dt); tm += dt; cool -= dt; const inp = ctx.input; dt = Math.min(dt, 0.033);
      if (planet) stage.setView({ target: [0, 0, 0], dir: [0, 0, 1], width: 11.6, height: 13.5 }); else stage.setView({ target: [0, 4.3, 0], dir: [0, 0.05, 1], width: HW * 2 + (orders ? 3.6 : 1.4), height: 12.5 }); stage.shadowArea(12, 0, 4, 0);
      if (!over) { if (!useBot) { const p = inp.wall(0); if (p && (inp.down || inp.justUp)) aim = planet ? Math.atan2(p.y, p.x) : p.x; if (!planet) aim += inp.axisX() * 5 * dt; else aim -= inp.axisX() * 2.5 * dt; if (inp.justUp || inp.hit('Space')) drop(); }
        step(dt / 2); if (!over) step(dt / 2); }
      for (const b of bs) { b.age += dt; b.m.position.set(b.x, b.y, 0); if (pets) b.m.rotation.z = Math.sin(tm * 6 + b.cd * 9) * 0.25; else b.m.rotation.z -= b.vx * dt / b.r; }
      const gr = rad(nextL); ghost.visible = cool <= 0 && !over; if (planet) ghost.position.set(Math.cos(aim) * 5.4, Math.sin(aim) * 5.4, 0); else ghost.position.set(Math.max(-HW + gr, Math.min(HW - gr, aim)), TOP + 1.3, 0);
      if (over) return;
      for (const b of bs) { const out = planet ? Math.hypot(b.x, b.y) + b.r > RING : b.y + b.r > TOP; b.over = out && b.age > 1.6 ? b.over + dt : 0; if (b.over > 1.6) { over = true; ctx.sfx('lose'); ctx.end({ won: orders || defence ? false : undefined, note: planet ? 'The well overflowed.' : orders ? `The bucket overflowed with ${served} of 6 orders served.` : 'The pile crossed the line.' }); return; } }
      if (defence) { raidT -= dt; if (raidT <= 0) { raidT = Math.max(1.6, 4.5 - tm * 0.02); const hp = 3 + Math.floor(tm / 12), m = box(0.6, 0.6, 0.6, P.coral, 0.12); scene.add(m); raiders.push({ x: -HW - 0.6, hp, max: hp, m }); }
        for (const r of raiders.slice()) { r.x += (0.75 + tm * 0.003) * dt; r.m.position.set(r.x, TOP + 2.1 + Math.sin(tm * 4 + r.max) * 0.12, 0); r.m.scale.setScalar(0.7 + 0.3 * r.hp / r.max); if (r.x > HW + 0.6) { raiders.splice(raiders.indexOf(r), 1); scene.remove(r.m); lives--; ctx.sfx('hit'); ctx.buzz(60); stage.shake(0.2, 0.2); if (lives <= 0) { over = true; ctx.end({ won: false, note: 'Three raiders got across.' }); return; } } }
        for (const b of bs) { b.cd -= dt; if (b.cd > 0 || !raiders.length || b.age < 1) continue; const r = raiders.reduce((p, q) => (Math.abs(q.x - b.x) < Math.abs(p.x - b.x) ? q : p)); if (Math.abs(r.x - b.x) > 2.6) continue; b.cd = 1.5; r.hp -= 0.5 + b.l * 0.7; const len = Math.hypot(r.x - b.x, TOP + 2.1 - b.y), s = box(0.05, len, 0.05, mat(COL[b.l], { emissive: 1 })); s.position.set((r.x + b.x) / 2, (TOP + 2.1 + b.y) / 2, 0.6); s.rotation.z = -Math.atan2(r.x - b.x, TOP + 2.1 - b.y); s.castShadow = false; scene.add(s); shots.push({ m: s, t: 0.1 }); if (r.hp <= 0) { raiders.splice(raiders.indexOf(r), 1); scene.remove(r.m); fx.burst(r.x, TOP + 2.1, 0, P.ink, 8); ctx.addScore(25); ctx.sfx('shoot', 0.8); } }
        for (const s of shots.slice()) { s.t -= dt; if (s.t <= 0) { scene.remove(s.m); shots.splice(shots.indexOf(s), 1); } } }
      ctx.info(orders ? `Make the size shown  ·  ${served}/6` : defence ? `Lives ${lives}` : `Dropped ${drops}`);
    },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0 || cool > 0) return; botT = ctx.attract ? 0.7 : 0.6; const same = bs.filter((b) => b.l === nextL && !bs.some((o) => o !== b && (planet ? Math.hypot(o.x, o.y) > Math.hypot(b.x, b.y) + 0.2 && Math.abs(Math.atan2(o.y, o.x) - Math.atan2(b.y, b.x)) < 0.35 : o.y > b.y && Math.abs(o.x - b.x) < o.r + rad(nextL) * 0.6))); const noise = ctx.attract ? 0.1 : 0.5 + tm * 0.01; if (same.length && ctx.rand() < (ctx.attract ? 0.95 : 0.8)) { const t = same[Math.floor(ctx.rand() * same.length)]; aim = planet ? Math.atan2(t.y, t.x) + (ctx.rand() - 0.5) * noise * 0.3 : t.x + (ctx.rand() - 0.5) * noise; } else if (planet) aim = ctx.rand() * Math.PI * 2; else { let bx = 0, bh = 1e9; for (let x = -HW + 0.5; x <= HW - 0.5; x += 0.5) { const h = Math.max(0, ...bs.filter((b) => Math.abs(b.x - x) < b.r + 0.3).map((b) => b.y + b.r)) + ctx.rand() * noise; if (h < bh) { bh = h; bx = x; } } aim = bx; } drop(); },
  };
}
