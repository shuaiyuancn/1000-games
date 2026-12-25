// Everything the site remembers lives in this browser only.
export interface Settings { sound: boolean; vibrate: boolean; reducedMotion: boolean; colorBlind: boolean }
interface Data {
  likes: string[]; saves: string[];
  history: { slug: string; t: number }[];
  best: Record<string, number>; plays: Record<string, number>;
  kv: Record<string, unknown>;
  settings: Settings; seed: number;
}
const KEY = '1000games:v1';
const fresh = (): Data => ({
  likes: [], saves: [], history: [], best: {}, plays: {}, kv: {},
  settings: { sound: true, vibrate: true, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, colorBlind: false },
  seed: Math.floor(Math.random() * 1e9),
});
let data: Data;
try { data = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { data = fresh(); }
const listeners = new Set<() => void>();
function commit(): void {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* private mode or full: keep going in memory */ }
  listeners.forEach((f) => f());
}
export const store = {
  get settings(): Settings { return data.settings; },
  setSetting<K extends keyof Settings>(k: K, v: Settings[K]): void { data.settings = { ...data.settings, [k]: v }; commit(); },
  get seed(): number { return data.seed; },
  liked: (slug: string) => data.likes.includes(slug),
  saved: (slug: string) => data.saves.includes(slug),
  toggleLike(slug: string): boolean { const on = !data.likes.includes(slug); data.likes = on ? [slug, ...data.likes] : data.likes.filter((s) => s !== slug); commit(); return on; },
  toggleSave(slug: string): boolean { const on = !data.saves.includes(slug); data.saves = on ? [slug, ...data.saves] : data.saves.filter((s) => s !== slug); commit(); return on; },
  get likes(): string[] { return data.likes; },
  get saves(): string[] { return data.saves; },
  /** Most recent first, one entry per game. */
  get history(): { slug: string; t: number }[] { return data.history; },
  played(slug: string): void {
    data.history = [{ slug, t: Date.now() }, ...data.history.filter((h) => h.slug !== slug)].slice(0, 200);
    data.plays[slug] = (data.plays[slug] || 0) + 1; commit();
  },
  plays: (slug: string) => data.plays[slug] || 0,
  best: (slug: string): number | undefined => data.best[slug],
  /** Records a score and says whether it is a new best. */
  submit(slug: string, score: number, lowerBetter = false): boolean {
    const b = data.best[slug];
    const better = b === undefined || (lowerBetter ? score < b : score > b);
    if (better) { data.best[slug] = score; commit(); }
    return better && (lowerBetter || score > 0);
  },
  kvGet<T>(k: string, fallback: T): T { return k in data.kv ? (data.kv[k] as T) : fallback; },
  kvSet(k: string, v: unknown): void { data.kv[k] = v; commit(); },
  clear(): void { const s = data.settings; data = { ...fresh(), settings: s }; commit(); },
  subscribe(f: () => void): () => void { listeners.add(f); return () => listeners.delete(f); },
};
