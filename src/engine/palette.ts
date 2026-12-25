// One palette for every game and for the site chrome.
export const P = {
  ink: 0x2b2540, night: 0x1d1b33, cream: 0xfff4dc, white: 0xffffff,
  coral: 0xff6b5e, sun: 0xffc145, mint: 0x4fd1a5, sky: 0x5ab4f0, grape: 0x8f6fe8,
  leaf: 0x58b368, moss: 0x3f8f5a, sand: 0xe9c891, wood: 0xb97a4a, bark: 0x7a5236,
  stone: 0x8d93a8, slate: 0x5a6078, snow: 0xf4f7fb, rose: 0xff9fb2, road: 0x4a4d63,
} as const;

// Game colours in play order. The colour-blind set keeps the same order with safer hues.
export const PLAY = [P.coral, P.sky, P.sun, P.mint, P.grape, P.rose];
export const PLAY_CB = [0xd55e00, 0x0072b2, 0xf0e442, 0x009e73, 0xcc79a7, 0x56b4e9];

export type Backdrop = 'day' | 'dusk' | 'space' | 'room' | 'meadow';
export const BACKDROPS: Record<Backdrop, [string, string]> = {
  day: ['#8fd3f4', '#e8f7ff'],
  dusk: ['#5b4b9a', '#ffb88a'],
  space: ['#141230', '#35296b'],
  room: ['#f6d9b8', '#fff1dc'],
  meadow: ['#a8e0f0', '#e4f6d4'],
};

export function lerpColor(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return (Math.round(ar + (br - ar) * t) << 16) | (Math.round(ag + (bg - ag) * t) << 8) | Math.round(ab + (bb - ab) * t);
}
