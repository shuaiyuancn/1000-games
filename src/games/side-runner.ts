import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { box, cone, cyl, mat } from '../engine/stage';
import { P } from '../engine/palette';
import { person } from '../engine/kit';

// Side Runner. A side-on path that scrolls by itself, with one button:
//  dune-dash           jump the cacti, stay low under the birds
//  gravity-dash        tap to flip between floor and ceiling
//  double-jump-forest  floating platforms and a second jump in the air
//  rope-dash           hold to grab a rope and swing across wide gaps
//  reverse-dash        every checkpoint the run turns round and speeds up
interface Ob { o: THREE.Object3D; s: number; w: number; y0: number; y1: number }
interface Plat { o: THREE.Object3D; s0: number; s1: number; y: number; rope?: { s: number; y: number; line: THREE.Mesh } }
const G = 26, CEIL = 4.4;
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx, V = ctx.variant, grav = V === 'gravity-dash', forest = V === 'double-jump-forest', rope = V === 'rope-dash', rev = V === 'reverse-dash', plats = forest || rope;
  const obs: Ob[] = [], pl: Plat[] = [], coins: { o: THREE.Object3D; s: number; y: number }[] = [];
  let dir = 1, s0 = 0, x0 = 0; const X = (s: number) => x0 + dir * (s - s0);
  const groundCol = V === 'dune-dash' ? P.sand : rev ? 0x9ad9c0 : 0x5a6078;
  const ground = plats ? null : box(400, 3, 5, groundCol, 0.05); if (ground) { ground.position.y = -1.5; scene.add(ground); }
  const roof = grav ? box(400, 3, 5, groundCol, 0.05) : null; if (roof) { roof.position.y = CEIL + 1.5; scene.add(roof); }
  const me = person(ctx.colors[0]); me.rotation.y = -Math.PI / 2; scene.add(me);
  let s = 0, y = 0, vy = 0, g = 1, grounded = true, jumps = 0, speed = 7.5, over = false, t = 0, nextS = 14, n = 0, lastY = 0, useBot = false, hold = false, flag = 60, flags = 0, metres = 0;
  let swing: { p: Plat; L: number; th: number; w: number } | null = null, flagMesh: THREE.Object3D | null = null;
  const put = (o: THREE.Object3D, sv: number, yv: number) => { o.position.set(X(sv), yv, 0); scene.add(o); return o; };
  const mkFlag = () => { if (flagMesh) scene.remove(flagMesh); const f = new THREE.Group(), pole = cyl(0.07, 0.07, 3, P.ink, 5); pole.position.y = 1.5; const c = box(0.9, 0.6, 0.06, P.coral, 0.03); c.position.set(0.5, 2.6, 0); f.add(pole, c); flagMesh = put(f, flag, 0); };
  if (rev) mkFlag();
  if (plats) { const o = box(16, 1, 4, P.moss, 0.2); pl.push({ o: put(o, 4, -0.5), s0: -4, s1: 12, y: 0 }); nextS = 12; }
  const spawn = () => {
    const d = Math.min(1, n / 50); n++;
    if (plats) {
      const gap = rope ? 7.5 + ctx.rand() * 2.5 : 2.2 + ctx.rand() * (1.6 + d * 1.6), w = rope ? 6 + ctx.rand() * 3 : Math.max(2.6, 6 - d * 2.5 + ctx.rand() * 2.5);
      const ny = rope ? 0 : Math.max(-1.5, Math.min(3.5, lastY + Math.min(1.9, (ctx.rand() - 0.45) * 3.2))), a = nextS + gap, o = box(w, 1, 4, n % 2 ? P.leaf : P.moss, 0.2), p: Plat = { o: put(o, a + w / 2, ny - 0.5), s0: a, s1: a + w, y: ny };
      if (rope) { const rs = nextS + gap / 2, ry = 6.2, post = cyl(0.12, 0.12, 0.5, P.ink, 6), line = cyl(0.04, 0.04, 1, P.wood, 4); put(post, rs, ry); line.scale.y = 3.4; put(line, rs, ry - 1.7); p.rope = { s: rs, y: ry, line }; obs.push({ o: post, s: rs, w: 0, y0: 99, y1: 99 }); obs.push({ o: line, s: rs, w: 0, y0: 99, y1: 99 }); }
      else if (ctx.rand() < 0.6) { const c = cyl(0.28, 0.28, 0.08, mat(P.sun, { emissive: 0x9a6a00 }), 10); c.rotation.x = Math.PI / 2; coins.push({ o: put(c, a + w / 2, ny + 0.8), s: a + w / 2, y: ny + 0.8 }); }
      pl.push(p); lastY = ny; nextS = a + w; return;
    }
    if (rev && nextS > flag - 5 && nextS < flag + 8) { nextS = flag + 8; return; }
    const r = ctx.rand();
    if (grav) { const top = r < 0.5, h = 0.9 + ctx.rand() * 0.9, w = 0.9 + ctx.rand() * d * 1.6, o = cone(Math.max(0.5, w / 2), h, P.coral, 4); if (top) o.rotation.z = Math.PI; if (r > 0.42 && r < 0.58) { const b = box(1, 1.3, 1, P.grape, 0.15); obs.push({ o: put(b, nextS, CEIL / 2), s: nextS, w: 1, y0: CEIL / 2 - 0.65, y1: CEIL / 2 + 0.65 }); } else obs.push({ o: put(o, nextS, top ? CEIL - h / 2 : h / 2), s: nextS, w: w * 0.6, y0: top ? CEIL - h : 0, y1: top ? CEIL : h }); }
    else if (r < 0.22 && n > 4) { const b = new THREE.Group(), body = box(0.8, 0.3, 0.4, P.grape, 0.1), wing = box(0.3, 0.06, 1.3, P.rose, 0.02); b.add(body, wing); obs.push({ o: put(b, nextS, 1.75), s: nextS, w: 0.7, y0: 1.5, y1: 2 }); }
    else { const tall = r > 0.7, w = tall ? 0.6 : 0.7 + ctx.rand() * (0.6 + d), h = tall ? 1.5 : 0.8, o = V === 'dune-dash' ? cyl(w / 2, w / 2, h, P.leaf, 6) : box(w, h, 0.9, P.coral, 0.12); obs.push({ o: put(o, nextS, h / 2), s: nextS, w: w * 0.8, y0: 0, y1: h * 0.9 }); }
    nextS += Math.max(4.6, 8.5 - d * 3) + ctx.rand() * 4;
  };
  const floorAt = (sv: number): number => { if (!plats) return 0; let f = -99; for (const p of pl) if (sv >= p.s0 - 0.25 && sv <= p.s1 + 0.25) f = Math.max(f, p.y); return f; };
  const die = (note: string) => { if (over) return; over = true; ctx.sfx('hit'); ctx.buzz(90); stage.shake(0.45, 0.3); ctx.end({ note }); };
  const press = () => {
    if (grav) { if (grounded) { g = -g; grounded = false; ctx.sfx('whoosh'); } return; }
    if (grounded) { vy = 10.2; grounded = false; jumps = 1; ctx.sfx('blip'); } else if (forest && jumps < 2) { vy = 9.4; jumps = 2; ctx.sfx('blip', 1.3); }
  };
  return {
    update(dt) {
      while (nextS < s + 34) spawn();
      if (over) return; const inp = ctx.input;
      if (!useBot) { if (inp.action || inp.justDown || inp.hit('ArrowUp')) press(); hold = inp.down || inp.keys.has('Space') || inp.keys.has('ArrowUp'); }
      speed = Math.min((rope ? 7 : 7.5) + (rev ? flags * 1.3 : s * 0.006), 15); t += dt * speed * 1.4;
      if (swing) {
        const sw = swing; sw.w += (-G / sw.L) * Math.sin(sw.th) * dt; sw.th += sw.w * dt; s = sw.p.rope!.s + Math.sin(sw.th) * sw.L; y = sw.p.rope!.y - Math.cos(sw.th) * sw.L - 1;
        if (!hold || sw.th > 1.25) { vy = sw.w * sw.L * Math.sin(sw.th) + 2.5; swing = null; grounded = false; jumps = 1; ctx.sfx('whoosh'); }
      } else {
        s += speed * dt; vy -= G * g * dt; y += vy * dt;
        const f = floorAt(s);
        if (g > 0) { if (y <= f && y - vy * dt >= f - 0.45 && vy <= 0) { y = f; vy = 0; if (!grounded) ctx.sfx('thud'); grounded = true; jumps = 0; } else if (y > f + 0.01) grounded = false; }
        else if (y >= CEIL - 1.25) { y = CEIL - 1.25; vy = 0; grounded = true; }
        if (rope && hold && !grounded) for (const p of pl) if (p.rope && !swing) { const dx = s - p.rope.s, dy = p.rope.y - (y + 1), L = Math.hypot(dx, dy); if (L < 4.3 && L > 1.2 && dy > 0.5 && dx < 0.5) { swing = { p, L, th: Math.atan2(dx, dy), w: (speed * 0.9) / L }; ctx.sfx('pop'); } }
        if (y < -7) return die(rope ? 'You fell into the gap. Hold to grab the rope.' : 'You fell off the platforms.');
      }
      for (const p of pl) if (p.rope) { const on = swing?.p === p, th = on ? swing!.th : Math.sin(t * 0.1 + p.s0) * 0.12, L = on ? swing!.L : 3.4; p.rope.line.scale.y = L; p.rope.line.position.set(X(p.rope.s + Math.sin(th) * L / 2), p.rope.y - Math.cos(th) * L / 2, 0); p.rope.line.rotation.z = dir * th; }
      for (const o of obs) if (Math.abs(o.s - s) < o.w / 2 + 0.28 && y < o.y1 && y + (grounded && g > 0 ? 1.15 : 1.15) > o.y0) return die(o.y0 > 1 && !grav ? 'A bird got you. Stay on the ground under birds.' : 'You hit an obstacle.');
      for (let i = coins.length - 1; i >= 0; i--) { const c = coins[i]; c.o.rotation.y += dt * 4; if (Math.abs(c.s - s) < 0.7 && Math.abs(c.y - y - 0.5) < 1.1) { scene.remove(c.o); coins.splice(i, 1); ctx.addScore(10); ctx.sfx('coin'); } else if (c.s < s - 14) { scene.remove(c.o); coins.splice(i, 1); } }
      if (rev && s >= flag) { flags++; ctx.sfx('win'); ctx.toast('Turn round!'); ctx.addScore(50); for (const o of obs) scene.remove(o.o); obs.length = 0; x0 = X(s); s0 = s; dir = -dir; nextS = s + 14; flag = s + 60 + flags * 8; mkFlag(); me.rotation.y = -dir * Math.PI / 2; }
      while (obs.length && obs[0].s < s - 16) scene.remove(obs.shift()!.o); while (pl.length && pl[0].s1 < s - 16) scene.remove(pl.shift()!.o);
      metres += speed * dt; if (metres >= 1) { const k = Math.floor(metres); metres -= k; ctx.addScore(k); }
      if (rev) ctx.info(`Checkpoint ${flags + 1}`);
      me.position.set(X(s), y + (g < 0 ? 1.25 : 0), 0); me.scale.y = g; if (grounded) me.step(t); if (ground) ground.position.x = X(s); if (roof) roof.position.x = X(s);
      const cy = plats ? Math.max(1.5, y * 0.6 + 1.5) : CEIL / 2;
      stage.setView({ target: [X(s + 2.6), cy, 0], dir: [0, 0.16, 1], width: 9.5, height: plats ? 11 : 7.5 }); stage.shadowArea(12, X(s), 0, 0);
    },
    bot() {
      useBot = true; const slip = !ctx.attract && ctx.rand() < 0.006; if (slip) return;
      if (plats) {
        const next = pl.find((p) => p.s0 > s);
        if (rope) { hold = !swing ? !grounded : !(swing.th > 0.75 && swing.w > 0); if (grounded && floorAt(s + 0.45) < -50) press(); return; }
        if (grounded && floorAt(s + 0.4) < -50) press(); else if (!grounded && jumps === 1 && vy < 0 && next && y < next.y + 0.4 && s < next.s0 && floorAt(s) < -50 && floorAt(s + 1.2) < -50) press();
        return;
      }
      const o = obs.find((q) => q.s + q.w / 2 > s - 0.2 && q.y0 < 90); if (!o) return; const gap = o.s - o.w / 2 - s;
      if (grav) { const mine = g > 0 ? o.y0 < 1.3 : o.y1 > CEIL - 1.3; if (mine && grounded && gap < speed * 0.42) press(); return; }
      if (o.y0 < 1 && grounded && gap < speed * 0.2 + 0.25) press();
    },
  };

}
