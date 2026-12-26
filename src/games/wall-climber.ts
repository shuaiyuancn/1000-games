import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { box, cone, cyl, mat } from '../engine/stage';
import { P } from '../engine/palette';
import { lerp } from '../engine/rng';
import { person } from '../engine/kit';

// Wall Climber. Leap between the two walls of a shaft with one tap:
//  ninja-shaft    spikes on both walls
//  icicle-shaft   icicles fall down the walls
//  sticky-shaft   you slide down while you wait, and the floor rises
//  coin-shaft     fewer spikes, and coins to route for
//  spinner-shaft  spikes switch sides and bars spin in the middle
interface Hz { o: THREE.Object3D; side: number; h: number; len: number; kind: 'spike' | 'ice' | 'bar' | 'blink' | 'coin'; v?: number; ph?: number }
const WX = 2.1;
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx, V = ctx.variant, ice = V === 'icicle-shaft', sticky = V === 'sticky-shaft', coinV = V === 'coin-shaft', spin = V === 'spinner-shaft';
  const wallCol = ice ? 0xbfe3f5 : sticky ? P.grape : coinV ? P.wood : spin ? P.slate : P.road;
  const walls: THREE.Mesh[] = []; for (let i = 0; i < 12; i++) for (const sd of [-1, 1]) { const w = box(1.6, 3.9, 3, i % 2 ? wallCol : wallCol - 0x0a0a0a, 0.08); w.position.set(sd * (WX + 1.1), i * 4, 0); scene.add(w); walls.push(w); }
  const back = box(WX * 2 + 0.6, 60, 0.3, 0x2b2540, 0.02); back.position.z = -1.6; scene.add(back);
  const me = person(ctx.colors[0]); scene.add(me);
  const lava = sticky ? box(WX * 2 + 0.6, 30, 2.6, mat(P.coral, { emissive: 0x802010 }), 0.05) : null; if (lava) scene.add(lava);
  const hz: Hz[] = []; let h = 0, side = -1, leap = 0, from = -1, over = false, nextH = 7, n = 0, tm = 0, useBot = false, floorH = -6, best = 0, lastSide = 1, sinceLeap = 0;
  const spikeMesh = (sd: number, len: number, col: number) => { const g = new THREE.Group(); const k = Math.max(1, Math.round(len / 0.6)); for (let i = 0; i < k; i++) { const c = cone(0.28, 0.7, col, 4); c.rotation.z = sd * Math.PI / 2; c.position.y = (i - (k - 1) / 2) * 0.6; g.add(c); } return g; };
  const add = (o: THREE.Object3D, z: Omit<Hz, 'o'>) => { o.position.set(z.kind === 'bar' || (z.kind === 'coin' && z.side === 0) ? 0 : z.side * (WX - 0.3), z.h, 0); scene.add(o); hz.push({ o, ...z }); };
  const spawn = () => {
    const d = Math.min(1, n / 50); n++; const sd = ctx.rand() < 0.7 ? -lastSide : lastSide; lastSide = sd;
    const len = 0.6 + Math.floor(ctx.rand() * (1.6 + d * 2)) * 0.6;
    if (ice) { if (n % 2) add(spikeMesh(sd, len, P.stone), { side: sd, h: nextH, len, kind: 'spike' }); const c = cone(0.3, 1.1, 0xe8f7ff, 5); c.rotation.z = Math.PI; add(c, { side: -sd, h: nextH + 16 + ctx.rand() * 8, len: 0.9, kind: 'ice', v: 4.5 + d * 3 + ctx.rand() * 2 }); }
    else if (spin && n % 3 === 0) { const b = box(2.6, 0.3, 0.3, P.sun, 0.1); add(b, { side: 0, h: nextH, len: 0.5, kind: 'bar', ph: ctx.rand() * 6 }); }
    else if (spin && n % 3 === 1) { for (const s2 of [-1, 1]) add(spikeMesh(s2, 1.2, P.coral), { side: s2, h: nextH, len: 1.2, kind: 'blink', ph: s2 > 0 ? 0 : 1 }); }
    else add(spikeMesh(sd, len, P.coral), { side: sd, h: nextH, len, kind: 'spike' });
    if (coinV) { for (let k = 0; k < 3; k++) { const cs = [-1, 0, 1][Math.floor(ctx.rand() * 3)], ch = nextH + 1.4 + k * 0.9; if (cs === sd && k === 0) continue; const c = cyl(0.26, 0.26, 0.08, mat(P.sun, { emissive: 0x9a6a00 }), 10); c.rotation.x = Math.PI / 2; add(c, { side: cs, h: ch, len: 0.5, kind: 'coin' }); } }
    nextH += (sticky ? 3.6 : Math.max(3, 4.6 - d * 1.4)) + ctx.rand() * 2 + len;
  };
  const die = (note: string) => { if (over) return; over = true; ctx.sfx('hit'); ctx.buzz(90); stage.shake(0.45, 0.3); ctx.end({ note }); };
  const press = () => { if (leap > 0 || over) return; leap = 0.24; from = side; side = -side; sinceLeap = 0; ctx.sfx('whoosh'); };
  const blinkOn = (z: Hz) => Math.floor(tm / 1.3 + z.ph!) % 2 === 0;
  return {
    update(dt) {
      while (nextH < h + 26) spawn();
      if (over) return; const inp = ctx.input; tm += dt; sinceLeap += dt;
      if (!useBot && (inp.action || inp.justDown)) press();
      const sp = Math.min(3.4 + best * 0.012, 7);
      if (sticky) { h += leap > 0 ? (2.3 / 0.24) * dt : -1.1 * dt; floorH += (0.9 + best * 0.006) * dt; floorH = Math.max(floorH, h - 9); if (h < floorH + 0.3) return die('The lava caught you. Keep leaping.'); }
      else h += sp * dt;
      let x = side * (WX - 0.35); if (leap > 0) { leap -= dt; const k = 1 - Math.max(0, leap) / 0.24; x = lerp(from, side, k) * (WX - 0.35); }
      for (let i = hz.length - 1; i >= 0; i--) { const z = hz[i];
        if (z.kind === 'ice') { if (z.h - h < 13) z.h -= z.v! * dt; z.o.position.y = z.h; }
        if (z.kind === 'bar') { z.o.rotation.z = tm * 2.2 + z.ph!; }
        if (z.kind === 'blink') { const on = blinkOn(z); z.o.scale.x = on ? 1 : 0.15; }
        const dy = Math.abs(z.h - (h + 0.6));
        if (z.kind === 'coin') { z.o.rotation.y += dt * 4; if (dy < 0.75 && Math.abs(z.o.position.x - x) < 0.75) { scene.remove(z.o); hz.splice(i, 1); ctx.addScore(10); ctx.sfx('coin'); continue; } }
        else if (z.kind === 'bar') { if (dy < 0.6 && Math.abs(x) < 1.3 * Math.abs(Math.cos(z.o.rotation.z)) + 0.2 && Math.abs(Math.sin(z.o.rotation.z)) < 0.75) return die('A spinning bar caught you in mid-air.'); }
        else if (dy < z.len / 2 + 0.55 && leap <= 0.05 && z.side === side && (z.kind !== 'blink' || blinkOn(z))) return die(z.kind === 'ice' ? 'An icicle fell on you.' : 'You touched the spikes.');
        if (z.h < h - 9) { scene.remove(z.o); hz.splice(i, 1); } }
      if (h > best) { const gain = Math.floor(h) - Math.floor(best); best = h; if (gain > 0) ctx.addScore(gain); }
      me.position.set(x, h, 0); me.rotation.y = side * Math.PI / 2 + Math.PI; me.rotation.z = leap > 0 ? side * 0.5 : 0; me.step(sticky && leap <= 0 ? 0 : tm * 10);
      for (const w of walls) { if (w.position.y < h - 12) w.position.y += 48; if (w.position.y > h + 36) w.position.y -= 48; } back.position.y = h; if (lava) lava.position.y = floorH - 15;
      stage.setView({ target: [0, h + 3.2, 0], dir: [0, 0.08, 1], width: WX * 2 + 3, height: 13 }); stage.shadowArea(10, 0, h, 0);
    },
    bot() {
      useBot = true; if (leap > 0) return; const slip = !ctx.attract && ctx.rand() < 0.004;
      const sp = sticky ? 0 : Math.min(3.4 + best * 0.012, 7), land = h + (sticky ? 2.3 : sp * 0.24);
      const danger = (sd: number, at: number, reach: number) => hz.some((z) => (z.kind === 'spike' || z.kind === 'ice' || z.kind === 'blink') && z.side === sd && z.h + z.len / 2 + 0.7 > at - 0.2 && z.h - z.len / 2 - 0.7 - (z.kind === 'ice' ? z.v! * 0.7 : 0) < at + reach);
      const barNear = hz.some((z) => z.kind === 'bar' && Math.abs(z.h - (h + 0.6 + sp * 0.12)) < 1.1 && Math.abs(Math.sin(z.o.rotation.z + 0.25)) < 0.85);
      if (slip) return press();
      if (sticky) { if (!danger(-side, land, 0.6) && !barNear && sinceLeap > 0.3) press(); return; }
      if (danger(side, h + 0.6, sp * 0.4 + 0.5) && !danger(-side, land + 0.6, sp * 0.3) && !barNear) return press();
      if (coinV && sinceLeap > 0.5 && !danger(-side, land + 0.6, sp * 0.8 + 1)) { const c = hz.find((z) => z.kind === 'coin' && z.side !== side && z.h > h + 0.3 && z.h < h + (z.side === 0 ? 1.2 : 2.2)); if (c) press(); }
    },
  };
}
