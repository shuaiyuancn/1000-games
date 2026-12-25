import type * as THREE from 'three';
import type { Stage } from './stage';
import type { Input } from './input';
import type { Sound } from './sfx';

export interface HudButton { id: string; label: string; sub?: string }
export interface HudButtons { set(id: string, s: { label?: string; sub?: string; active?: boolean; disabled?: boolean }): void }

/** Everything a game may touch. Games never reach for the DOM or storage directly. */
export interface Ctx {
  stage: Stage; scene: THREE.Scene; camera: THREE.PerspectiveCamera; input: Input;
  /** Which version of the core game to run, for example "skyline-drop". */
  variant: string;
  /** True when the game is a moving preview in the feed, played by its own bot. */
  attract: boolean;
  rand: () => number;
  /** Player colours in order, already swapped for the colour-blind setting. */
  colors: number[];
  colorBlind: boolean;
  reducedMotion: boolean;
  score: number;
  best: number;
  setScore(n: number): void;
  addScore(n: number): void;
  /** Second line of the score bar, such as "Lives 3" or "Level 2". */
  info(text: string): void;
  /** Short message in the middle of the screen. */
  toast(text: string): void;
  /** A row of buttons under the play area, for games that need tools. */
  buttons(defs: HudButton[], onPress: (id: string) => void): HudButtons;
  sfx(s: Sound, pitch?: number): void;
  buzz(ms?: number): void;
  /** Ends the run and shows the results card. */
  end(o?: { won?: boolean; note?: string }): void;
  /** Small per-game saved values, such as the furthest level. */
  save(key: string, value: unknown): void;
  load<T>(key: string, fallback: T): T;
}
export interface Game {
  update(dt: number): void;
  /** Plays the game by itself: used for the feed preview and the automatic tests. */
  bot?(dt: number): void;
  dispose?(): void;
}
export type GameFactory = (ctx: Ctx) => Game | Promise<Game>;
