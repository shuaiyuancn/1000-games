import * as THREE from 'three';
import { box } from './stage';
import { label, shuffle } from './kit';

// Playing cards shared by the card games: a 52-card deck and a low-poly card that can lie face up or face down.
export const RANK = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'], SUIT = ['♠', '♥', '♦', '♣'];
export const isRed = (s: number) => s === 1 || s === 2, INK = ['#2b2540', '#d83a3f', '#d83a3f', '#2b2540'];
export interface Card { r: number; s: number; g: THREE.Group; up: boolean; tx: number; ty: number; tz: number; w: number; h: number }
/** A new card at the origin. Rank 1 is the ace, 13 the king; suits are spades, hearts, diamonds, clubs. */
export function makeCard(scene: THREE.Scene, r: number, s: number, w = 1, back = 0x3b6fb0): Card {
  const h = w * 1.4, g = new THREE.Group(), body = box(w, 0.04, h, 0xfbf6ea, 0.02), bk = box(w * 0.86, 0.045, h * 0.9, back, 0.02); body.position.y = 0.02; bk.position.y = 0.022; bk.castShadow = false;
  const a = label(RANK[r] + SUIT[s], w * 0.62, INK[s]), b = label(SUIT[s], w * 0.6, INK[s]); a.position.set(-w * 0.14, 0.045, -h * 0.29); b.position.set(w * 0.12, 0.045, h * 0.2);
  g.add(body, bk, a, b); scene.add(g); const c: Card = { r, s, g, up: true, tx: 0, ty: 0, tz: 0, w, h }; return c;
}
export function showCard(c: Card): void { c.g.children[1].visible = !c.up; c.g.children[2].visible = c.g.children[3].visible = c.up; }
/** Moves every card towards its target and shows the right face. */
export function glideCards(cards: Card[], dt: number, k = 14): void { const a = Math.min(1, dt * k); for (const c of cards) { const p = c.g.position; p.x += (c.tx - p.x) * a; p.y += (c.ty - p.y) * a; p.z += (c.tz - p.z) * a; showCard(c); } }
/** The topmost card under a ground point, or null. */
export function cardAt(cards: Card[], p: { x: number; z: number } | null, ok: (c: Card) => boolean = () => true): Card | null { if (!p) return null; let best: Card | null = null; for (const c of cards) if (c.g.visible && ok(c) && Math.abs(p.x - c.tx) < c.w / 2 && Math.abs(p.z - c.tz) < c.h / 2 && (!best || c.ty > best.ty)) best = c; return best; }
export function deck52(rand: () => number, copies = 1): { r: number; s: number }[] { const d: { r: number; s: number }[] = []; for (let k = 0; k < copies; k++) for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) d.push({ r, s }); return shuffle(d, rand); }
