import raw from '../data/catalogue.json';
import { CORES, type CoreMeta } from '../games/registry';

export interface Entry { n: number; genre: string; core: string; coreId: string; how: string; title: string; slug: string; change: string }
export const ALL = raw as Entry[];
/** Games that are built. Only these are listed on the site. */
export const GAMES: Entry[] = ALL.filter((e) => CORES[e.coreId]?.ready.includes(e.slug));
export const bySlug = new Map(GAMES.map((e) => [e.slug, e]));
export const GENRES: string[] = [...new Set(GAMES.map((e) => e.genre))];
export const meta = (e: Entry): CoreMeta => ({ ...CORES[e.coreId], ...CORES[e.coreId].per?.[e.slug] });
export const describe = (e: Entry): string => `${e.how}. ${e.change[0].toUpperCase()}${e.change.slice(1)}.`;
export const poster = (e: Entry): string => `${import.meta.env.BASE_URL}posters/${e.slug}.jpg`;
/** Same genre first, then the rest, never the game itself. */
export function related(e: Entry, n = 6): Entry[] {
  return [...GAMES.filter((g) => g.slug !== e.slug && (g.coreId === e.coreId || g.genre === e.genre)), ...GAMES.filter((g) => g.slug !== e.slug && g.genre !== e.genre)].slice(0, n);
}
