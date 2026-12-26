import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx, Grid } from '../engine/kit';
import type { Swipe } from '../engine/input';

// Maze Muncher. "lantern-maze": collect every light while three ghosts chase you. A big lantern turns the chase around.
const MAP = ['#############', '#o....#....o#', '#.##.###.##.#', '#...........#', '#.#.##.##.#.#', '#.#...#...#.#', '#...#...#...#', '###.#.G.#.###', '#...#...#...#', '#.#...#...#.#', '#.#.##.##.#.#', '#...........#', '#.##.###.##.#', '#o....P....o#', '#############'];
const DV: Record<Swipe, [number, number]> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
export default function create(ctx: Ctx): Game {
  const { scene } = ctx, g = new Grid(13, 15, 1), fx = new Fx(scene);
  scene.add(slab(60, 60, 0x241f45, -0.2));
  const wall = (c: number, r: number) => MAP[r]?.[c] === '#' || MAP[r]?.[c] === undefined;
  const dots = new Map<number, THREE.Mesh>(); let start: [number, number] = [6, 13], home: [number, number] = [6, 7];
  MAP.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === '#') { const m = box(0.96, 0.6, 0.96, 0x4b4590, 0.16); m.position.set(g.x(c), 0.3, g.z(r)); scene.add(m); return; }
    if (ch === 'P') start = [c, r]; if (ch === 'G') home = [c, r];
    if (ch === '.' || ch === 'o') { const m = ball(ch === 'o' ? 0.26 : 0.11, mat(P.sun, { emissive: P.sun }), 0); m.position.set(g.x(c), 0.3, g.z(r)); m.castShadow = false; m.userData.big = ch === 'o'; scene.add(m); dots.set(c + r * 13, m); }
  }));
  const total = dots.size;
  const hero = ball(0.38, P.sun, 1); const hat = cone(0.2, 0.3, P.coral, 5); hat.position.y = 0.42; hero.add(hat); scene.add(hero);
  interface Mover { c: number; r: number; d: [number, number]; t: number; o: THREE.Object3D }
  const me: Mover = { c: start[0], r: start[1], d: [0, 0], t: 0, o: hero };
  const ghosts: (Mover & { color: number; eaten: number })[] = [P.coral, P.sky, P.rose].map((color, i) => {
    const o = new THREE.Group(), b = ball(0.38, color, 1); b.scale.y = 1.15; o.add(b); for (const s of [-1, 1]) { const e = ball(0.1, P.white, 0); e.position.set(s * 0.15, 0.12, 0.3); o.add(e); } scene.add(o);
    return { c: home[0] + i - 1, r: home[1], d: [0, -1] as [number, number], t: 0, o, color, eaten: 0 };
  });
  let want: [number, number] = [0, 0], lives = 3, level = 1, power = 0, over = false, grace = 1.2, combo = 0;
  const hud = () => ctx.info(`Level ${level} · ${'♥'.repeat(lives)}`); hud();
  const place = (m: Mover) => m.o.position.set(g.x(m.c) + m.d[0] * m.t, 0.4, g.z(m.r) + m.d[1] * m.t);
  const reset = () => { me.c = start[0]; me.r = start[1]; me.d = [0, 0]; me.t = 0; want = [0, 0]; ghosts.forEach((gh, i) => { gh.c = home[0] + i - 1; gh.r = home[1]; gh.t = 0; gh.d = [0, -1]; gh.eaten = 0; }); grace = 1.2; power = 0; };
  const options = (m: Mover) => (Object.values(DV) as [number, number][]).filter((d) => !wall(m.c + d[0], m.r + d[1]));
  g.view(ctx, 0.5, 0.6, 3.2);
  return {
    update(dt) {
      fx.update(dt); if (over) return;
      const s = ctx.input.swipe; if (s) want = DV[s];
      if (grace > 0) { grace -= dt; place(me); ghosts.forEach(place); return; }
      power = Math.max(0, power - dt);
      // The muncher: turn as soon as the wanted way is open, otherwise keep going.
      const sp = 4.6 * dt; me.t += sp;
      if (me.d[0] === 0 && me.d[1] === 0) me.t = 1;
      if (me.t >= 1) { me.c += me.d[0]; me.r += me.d[1]; me.t = 0;
        const k = me.c + me.r * 13, dot = dots.get(k);
        if (dot) { scene.remove(dot); dots.delete(k); if (dot.userData.big) { power = 6; combo = 0; ctx.addScore(50); ctx.sfx('coin'); ctx.toast('Chase them!'); } else { ctx.addScore(10); ctx.sfx('blip', 1 + (dots.size % 2) * 0.2); } }
        if (!wall(me.c + want[0], me.r + want[1]) && (want[0] || want[1])) me.d = want; else if (wall(me.c + me.d[0], me.r + me.d[1])) me.d = [0, 0];
      } else if (want[0] === -me.d[0] && want[1] === -me.d[1] && (want[0] || want[1])) { me.c += me.d[0]; me.r += me.d[1]; me.t = 1 - me.t; me.d = want; }
      place(me); hero.rotation.y = Math.atan2(me.d[0], me.d[1]);
      for (const gh of ghosts) {
        if (gh.eaten > 0) { gh.eaten -= dt; gh.o.visible = false; if (gh.eaten <= 0) { gh.c = home[0]; gh.r = home[1]; gh.t = 0; gh.o.visible = true; } continue; }
        gh.t += (power > 0 ? 2.1 : 3.1 + level * 0.25) * dt;
        if (gh.t >= 1) { gh.c += gh.d[0]; gh.r += gh.d[1]; gh.t = 0;
          let opts = options(gh).filter((d) => !(d[0] === -gh.d[0] && d[1] === -gh.d[1])); if (!opts.length) opts = options(gh);
          const dist = (d: [number, number]) => Math.hypot(gh.c + d[0] - me.c, gh.r + d[1] - me.r) * (power > 0 ? -1 : 1);
          opts.sort((a, b) => dist(a) - dist(b)); gh.d = ctx.rand() < 0.72 ? opts[0] : opts[Math.floor(ctx.rand() * opts.length)]; }
        place(gh); (gh.o.children[0] as THREE.Mesh).material = mat(power > 0 ? (power < 1.5 && Math.floor(power * 8) % 2 ? P.white : 0x3f6fbf) : gh.color);
        if (Math.hypot(gh.o.position.x - hero.position.x, gh.o.position.z - hero.position.z) < 0.62) {
          if (power > 0) { gh.eaten = 3; combo++; ctx.addScore(100 * combo); ctx.sfx('pop'); fx.burst(gh.o.position.x, 0.5, gh.o.position.z, gh.color, 8); }
          else { lives--; hud(); ctx.sfx('hit'); ctx.buzz(100); ctx.stage.shake(0.4, 0.3); if (lives <= 0) { over = true; ctx.end({ note: `You collected ${total - dots.size} of ${total} lights on level ${level}.` }); return; } reset(); }
        }
      }
      if (!dots.size) { over = true; ctx.addScore(500 * level); ctx.end({ won: true, note: 'Every light collected.' }); }
    },
    bot() {
      if (me.t > 0.05 && (me.d[0] || me.d[1])) return;
      // Breadth-first search to the nearest light, treating cells near a ghost as walls.
      const danger = (c: number, r: number) => power <= 0.8 && ghosts.some((gh) => gh.eaten <= 0 && Math.abs(gh.c + gh.d[0] - c) + Math.abs(gh.r + gh.d[1] - r) <= (ctx.attract ? 2 : 1));
      const prev = new Map<number, number>([[me.c + me.r * 13, -1]]), q = [me.c + me.r * 13]; let goal = -1;
      while (q.length) { const k = q.shift()!, c = k % 13, r = Math.floor(k / 13); if (dots.has(k) && k !== me.c + me.r * 13) { goal = k; break; }
        for (const d of Object.values(DV)) { const nc = c + d[0], nr = r + d[1], nk = nc + nr * 13; if (wall(nc, nr) || prev.has(nk) || danger(nc, nr)) continue; prev.set(nk, k); q.push(nk); } }
      if (goal < 0) { const o = options(me).filter((d) => !danger(me.c + d[0], me.r + d[1])); if (o.length) want = o[Math.floor(ctx.rand() * o.length)]; return; }
      let k = goal; while (prev.get(k) !== me.c + me.r * 13) k = prev.get(k)!;
      want = [(k % 13) - me.c, Math.floor(k / 13) - me.r];
    },
  };
}
