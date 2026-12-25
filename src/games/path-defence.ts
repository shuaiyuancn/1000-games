import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, cyl, fit, loadModels, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { damp } from '../engine/rng';

// Path Defence. Version "toy-defence": stop the toy parade before it crosses the playroom. Ten waves.
const S = 1.3, COLS = 7, ROWS = 11, WAVES = 10;
const wx = (c: number) => (c - (COLS - 1) / 2) * S, wz = (r: number) => (r - (ROWS - 1) / 2) * S;
const PATH: [number, number][] = [[1, -1.2], [1, 2], [5, 2], [5, 5], [1, 5], [1, 8], [5, 8], [5, 11.4]];
const PADS: [number, number][] = [[3, 1], [0, 1], [6, 3], [3, 3], [3, 4], [0, 6], [3, 6], [3, 7], [6, 6], [6, 9], [3, 9], [2, 0]];
type Kind = 'blaster' | 'cannon' | 'frost';
const TOWER: Record<Kind, { name: string; cost: number; range: number; dmg: number; rate: number; splash: number }> = {
  blaster: { name: 'Blaster', cost: 50, range: 2.7, dmg: 1, rate: 0.42, splash: 0 },
  cannon: { name: 'Cannon', cost: 80, range: 3.1, dmg: 3, rate: 1.45, splash: 1.1 },
  frost: { name: 'Frost', cost: 60, range: 2.3, dmg: 0.35, rate: 0.9, splash: 0 },
};
interface Foe { o: THREE.Object3D; bar: THREE.Mesh; hp: number; max: number; speed: number; seg: number; t: number; x: number; z: number; slow: number; reward: number; bob: number }
interface Tower { kind: Kind; level: number; g: THREE.Group; head: THREE.Object3D; pad: number; cd: number; x: number; z: number }

export default async function create(ctx: Ctx): Promise<Game> {
  const { scene, stage } = ctx;
  const models = await loadModels(['rubber-duck-e41831', 'toy-rocket-e51241', 'deployable-turret-5b8110', 'deck-cannon-17849e', 'lollipop-toy-tree-2cf8d2'] as const);
  scene.add(slab(90, 90, 0x8fd694, -0.02));
  const mat0 = slab(COLS * S + 1.2, ROWS * S + 1.2, 0xa9e3a2, 0); scene.add(mat0);
  // Path tiles.
  const onPath = new Set<string>();
  for (let i = 0; i < PATH.length - 1; i++) { const [c0, r0] = PATH[i], [c1, r1] = PATH[i + 1], n = Math.ceil(Math.max(Math.abs(c1 - c0), Math.abs(r1 - r0)));
    for (let k = 0; k <= n; k++) { const c = Math.round(c0 + ((c1 - c0) * k) / n), r = Math.round(r0 + ((r1 - r0) * k) / n); if (r < 0 || r >= ROWS || onPath.has(`${c},${r}`)) continue; onPath.add(`${c},${r}`);
      const t = box(S * 0.98, 0.12, S * 0.98, (c + r) % 2 ? P.sand : 0xf1d6a6, 0.05); t.position.set(wx(c), 0.02, wz(r)); t.castShadow = false; scene.add(t); } }
  for (let i = 0; i < 16; i++) { const src = models['lollipop-toy-tree-2cf8d2']; if (!src) break;
    const o = fit(src.clone(true), 1.6 + ctx.rand() * 1.2, 'y'), side = i % 2 ? 1 : -1; o.position.set(side * (COLS * S / 2 + 1.2 + ctx.rand() * 4), 0, wz(-1 + ctx.rand() * (ROWS + 2))); scene.add(o); }
  const padMeshes = PADS.map(([c, r]) => { const m = cyl(0.5, 0.56, 0.14, P.cream, 10); m.position.set(wx(c), 0.07, wz(r)); scene.add(m); return m; });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 40), new THREE.MeshBasicMaterial({ color: P.white, transparent: true, opacity: 0.7, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.2; ring.visible = false; scene.add(ring);
  const cursor = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.06, 6, 20), mat(P.sun, { emissive: P.sun })); cursor.rotation.x = Math.PI / 2; cursor.position.y = 0.2; cursor.visible = false; scene.add(cursor);

  const foes: Foe[] = [], towers: (Tower | null)[] = PADS.map(() => null), shots: { m: THREE.Mesh; tx: number; tz: number; dmg: number; splash: number; foe: Foe | null }[] = [];
  let coins = 120, lives = 10, wave = 0, gap = 5, queue: { kind: 'duck' | 'rocket' | 'boss'; at: number }[] = [], waveT = 0, over = false, pick: Kind = 'blaster', ringT = 0, padCur = 0, botT = 1;
  const btn = ctx.buttons((Object.keys(TOWER) as Kind[]).map((k) => ({ id: k, label: TOWER[k].name, sub: `${TOWER[k].cost} coins` })), (id) => select(id as Kind));
  const select = (k: Kind) => { pick = k; (Object.keys(TOWER) as Kind[]).forEach((x) => btn.set(x, { active: x === k })); ctx.sfx('blip'); };
  select('blaster');
  const hud = () => ctx.info(`${wave ? `Wave ${wave}/${WAVES}` : 'Get ready'} · ♥ ${lives} · ${coins} coins`);
  const upCost = (t: Tower) => Math.round(TOWER[t.kind].cost * 0.8 * t.level);
  const stat = (t: Tower) => { const b = TOWER[t.kind], k = t.level - 1; return { range: b.range + k * 0.35, dmg: b.dmg * (1 + k * 0.7), rate: b.rate * (1 - k * 0.12), splash: b.splash }; };

  const build = (pad: number): boolean => {
    const [c, r] = PADS[pad], cur = towers[pad];
    const showRing = (range: number) => { ring.position.set(wx(c), 0.2, wz(r)); ring.scale.setScalar(range); ring.visible = true; ringT = 1.6; };
    if (cur) {
      if (cur.level >= 3) { ctx.toast('Fully upgraded'); showRing(stat(cur).range); return false; }
      const cost = upCost(cur); if (coins < cost) { ctx.toast(`Upgrade costs ${cost} coins`); showRing(stat(cur).range); return false; }
      coins -= cost; cur.level++; cur.g.scale.setScalar(1 + (cur.level - 1) * 0.22); ctx.sfx('coin'); ctx.buzz(15); showRing(stat(cur).range); hud(); return true;
    }
    const def = TOWER[pick]; if (coins < def.cost) { ctx.toast(`${def.name} costs ${def.cost} coins`); return false; }
    coins -= def.cost;
    const g = new THREE.Group(); let head: THREE.Object3D;
    if (pick === 'frost') { head = new THREE.Group(); const c1 = cone(0.32, 0.9, mat(P.sky, { emissive: 0x2a6fb0 }), 5); c1.position.y = 0.75; const b1 = ball(0.2, P.snow, 0); b1.position.y = 1.3; const st = cyl(0.36, 0.42, 0.3, P.slate, 8); st.position.y = 0.2; head.add(c1, b1, st); }
    else { const src = models[pick === 'blaster' ? 'deployable-turret-5b8110' : 'deck-cannon-17849e'];
      if (src) head = fit(src.clone(true), pick === 'blaster' ? 0.95 : 1.15); else { head = new THREE.Group(); const bb = box(0.5, 0.5, 0.9, pick === 'blaster' ? P.grape : P.ink, 0.1); bb.position.y = 0.45; head.add(bb); } }
    g.add(head); g.position.set(wx(c), 0.14, wz(r)); scene.add(g);
    towers[pad] = { kind: pick, level: 1, g, head, pad, cd: 0.2, x: wx(c), z: wz(r) };
    ctx.sfx('thud'); ctx.buzz(15); showRing(def.range); hud(); return true;
  };
  const spawn = (kind: 'duck' | 'rocket' | 'boss') => {
    const src = models[kind === 'rocket' ? 'toy-rocket-e51241' : 'rubber-duck-e41831'], size = kind === 'boss' ? 1.5 : kind === 'rocket' ? 0.85 : 0.72;
    const o: THREE.Object3D = src ? fit(src.clone(true), size) : ball(size / 2, kind === 'rocket' ? P.coral : P.sun, 0);
    const bar = box(0.7, 0.08, 0.12, P.coral, 0.02); bar.castShadow = false; bar.position.y = size + 0.25; bar.visible = false; o.add(bar);
    const scale = 1 + (wave - 1) * 0.3;
    const max = (kind === 'boss' ? 34 : kind === 'rocket' ? 2.2 : 3) * scale;
    scene.add(o);
    foes.push({ o, bar, hp: max, max, speed: kind === 'boss' ? 0.95 : kind === 'rocket' ? 2.7 : 1.55, seg: 0, t: 0, x: wx(PATH[0][0]), z: wz(PATH[0][1]), slow: 0, reward: kind === 'boss' ? 35 : kind === 'rocket' ? 6 : 5, bob: ctx.rand() * 6 });
  };
  const startWave = () => {
    wave++; queue = []; waveT = 0; let at = 0;
    for (let i = 0; i < 5 + wave * 2; i++) { queue.push({ kind: 'duck', at }); at += Math.max(0.45, 0.95 - wave * 0.05); }
    if (wave >= 3) for (let i = 0; i < wave; i++) queue.push({ kind: 'rocket', at: 2 + i * 0.9 });
    if (wave % 5 === 0) for (let i = 0; i < wave / 5; i++) queue.push({ kind: 'boss', at: at + 1 + i * 2.5 });
    queue.sort((a, b) => a.at - b.at); ctx.toast(`Wave ${wave}`); ctx.sfx('blip', 0.7); hud();
  };
  const damage = (f: Foe, d: number) => {
    if (f.hp <= 0) return; f.hp -= d; f.bar.visible = true; f.bar.scale.x = Math.max(0.02, f.hp / f.max);
    if (f.hp <= 0) { coins += f.reward; ctx.addScore(f.reward * 2); ctx.sfx('pop', 0.9 + ctx.rand() * 0.3); scene.remove(f.o); foes.splice(foes.indexOf(f), 1); hud(); }
  };
  hud();
  stage.setView({ target: [0, 0, 0.4], dir: [0, 1, 0.6], width: COLS * S + 0.8, height: ROWS * S + 3.2 });
  stage.shadowArea(11, 0, 0, 0);
  const pt = new THREE.Vector3();

  return {
    update(dt) {
      if (over) return;
      const inp = ctx.input;
      if (inp.hit('Digit1')) select('blaster'); if (inp.hit('Digit2')) select('cannon'); if (inp.hit('Digit3')) select('frost');
      if (inp.swipe && inp.keys.size) { padCur = (padCur + (inp.swipe === 'right' || inp.swipe === 'down' ? 1 : PADS.length - 1)) % PADS.length; cursor.visible = true; cursor.position.set(wx(PADS[padCur][0]), 0.25, wz(PADS[padCur][1])); }
      if ((inp.hit('Space') || inp.hit('Enter')) && cursor.visible) build(padCur);
      if (inp.tap && inp.ground(0.2, pt)) { let best = -1, bd = 0.85; PADS.forEach(([c, r], i) => { const d = Math.hypot(pt.x - wx(c), pt.z - wz(r)); if (d < bd) { bd = d; best = i; } }); if (best >= 0) { cursor.visible = false; build(best); } }
      if (ringT > 0 && (ringT -= dt) <= 0) ring.visible = false;
      padMeshes.forEach((m, i) => { m.scale.y = towers[i] ? 1 : 1 + Math.sin(performance.now() / 300 + i) * 0.15; });

      if (!queue.length && !foes.length) {
        if (wave >= WAVES) { over = true; ctx.addScore(lives * 50); ctx.end({ won: true, note: `The parade is over with ${lives} ${lives === 1 ? 'life' : 'lives'} left.` }); return; }
        gap -= dt; if (gap <= 0) { startWave(); gap = 4; } else if (wave) ctx.info(`Wave ${wave + 1} in ${Math.ceil(gap)} s · ♥ ${lives} · ${coins} coins`);
      }
      waveT += dt; while (queue.length && queue[0].at <= waveT) spawn(queue.shift()!.kind);

      for (let i = foes.length - 1; i >= 0; i--) {
        const f = foes[i]; f.slow = Math.max(0, f.slow - dt);
        let step = f.speed * (f.slow > 0 ? 0.5 : 1) * dt;
        while (step > 0 && f.seg < PATH.length - 1) {
          const [c0, r0] = PATH[f.seg], [c1, r1] = PATH[f.seg + 1], len = Math.hypot(c1 - c0, r1 - r0) * S, left = (1 - f.t) * len;
          if (step >= left) { step -= left; f.seg++; f.t = 0; } else { f.t += step / len; step = 0; }
        }
        if (f.seg >= PATH.length - 1) { lives--; ctx.sfx('hit'); ctx.buzz(60); stage.shake(0.25, 0.2); scene.remove(f.o); foes.splice(i, 1); hud();
          if (lives <= 0) { over = true; ctx.end({ won: false, note: `The parade got through on wave ${wave} of ${WAVES}.` }); return; } continue; }
        const [c0, r0] = PATH[f.seg], [c1, r1] = PATH[f.seg + 1];
        f.x = wx(c0 + (c1 - c0) * f.t); f.z = wz(r0 + (r1 - r0) * f.t); f.bob += dt * 9;
        f.o.position.set(f.x, 0.1 + Math.abs(Math.sin(f.bob)) * 0.12, f.z);
        f.o.rotation.y = damp(f.o.rotation.y, Math.atan2(c1 - c0, r1 - r0), 10, dt); f.bar.rotation.y = -f.o.rotation.y;
      }
      for (const t of towers) {
        if (!t) continue; const st = stat(t); t.cd -= dt;
        let target: Foe | null = null; // the foe furthest along the path within range
        for (const f of foes) if (Math.hypot(f.x - t.x, f.z - t.z) <= st.range && (!target || f.seg + f.t > target.seg + target.t)) target = f;
        if (t.kind === 'frost') { t.head.rotation.y += dt * 1.5;
          if (target && t.cd <= 0) { t.cd = st.rate; for (const f of [...foes]) if (Math.hypot(f.x - t.x, f.z - t.z) <= st.range) { f.slow = 1.6; damage(f, st.dmg); } ring.position.set(t.x, 0.2, t.z); ring.scale.setScalar(st.range); ring.visible = true; ringT = 0.15; }
          continue; }
        if (!target) continue;
        t.head.rotation.y = Math.atan2(target.x - t.x, target.z - t.z);
        if (t.cd <= 0) { t.cd = st.rate;
          const m = ball(t.kind === 'cannon' ? 0.16 : 0.09, mat(t.kind === 'cannon' ? P.ink : P.sun, t.kind === 'cannon' ? {} : { emissive: P.sun }), 0); m.castShadow = false; m.position.set(t.x, 0.8, t.z); scene.add(m);
          shots.push({ m, tx: target.x, tz: target.z, dmg: st.dmg, splash: st.splash, foe: target }); ctx.sfx(t.kind === 'cannon' ? 'thud' : 'shoot', t.kind === 'cannon' ? 0.7 : 1.2); }
      }
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i]; if (s.foe && s.foe.hp > 0) { s.tx = s.foe.x; s.tz = s.foe.z; }
        const dx = s.tx - s.m.position.x, dz = s.tz - s.m.position.z, d = Math.hypot(dx, dz), mv = 13 * dt;
        if (d <= mv) {
          if (s.splash) { for (const f of [...foes]) if (Math.hypot(f.x - s.tx, f.z - s.tz) <= s.splash) damage(f, s.dmg); }
          else if (s.foe) damage(s.foe, s.dmg);
          scene.remove(s.m); s.m.geometry.dispose(); shots.splice(i, 1);
        } else { s.m.position.x += (dx / d) * mv; s.m.position.z += (dz / d) * mv; }
      }
    },
    bot(dt) {
      if (over || (botT -= dt) > 0) return; botT = 0.6;
      // Fill the pads that watch the most path first, then upgrade.
      const order = [3, 4, 6, 7, 0, 10, 2, 8, 5, 9, 1, 11], kinds: Kind[] = ['blaster', 'cannon', 'blaster', 'frost', 'blaster', 'cannon', 'blaster', 'frost', 'cannon', 'blaster', 'blaster', 'blaster'];
      const limit = ctx.attract ? order.length : 7; // the test bot plays a weaker game so some runs are lost
      for (let i = 0; i < limit; i++) if (!towers[order[i]]) { if (coins >= TOWER[kinds[i]].cost) { pick = kinds[i]; build(order[i]); } return; }
      for (let i = 0; i < limit; i++) { const t = towers[order[i]]!; if (t.level < 3 && coins >= upCost(t)) { build(order[i]); return; } }
    },
  };
}
