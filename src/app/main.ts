import '@fontsource-variable/fredoka';
import './style.css';
import { icon } from './icons';
import { Feed } from './feed';
import { renderDiscover } from './discover';
import { renderPlayed } from './played';
import { renderCredits } from './credits';
import { openSettings } from './panel';
import { GAMES, ALL } from './catalogue';

const app = document.getElementById('app')!;
app.innerHTML = `
<nav class="nav" aria-label="Main">
  <a class="logo" href="#/"><svg viewBox="0 0 64 64" width="36" height="36" aria-hidden="true"><path d="M32 6 56 20v24L32 58 8 44V20z" fill="#ffc145"/><path d="M32 6 56 20 32 34 8 20z" fill="#ffd97a"/><path d="M32 34v24L8 44V20z" fill="#ff6b5e"/><path d="M26 23v16l14-8z" fill="#1d1b33"/></svg><span>1000 Games</span></a>
  <a class="tab" data-r="feed" href="#/">${icon.feed}<span>For You</span></a>
  <a class="tab" data-r="discover" href="#/discover">${icon.discover}<span>Discover</span></a>
  <a class="tab" data-r="played" href="#/played">${icon.played}<span>Played</span></a>
  <div class="nav-foot"><button class="tab" id="settings-btn">${icon.gear}<span>Settings</span></button>
  <p>${GAMES.length} of ${ALL.length} games are ready. <a href="#/credits">Credits</a></p></div>
</nav>
<main id="main"><section id="feed-view"></section><section id="page-view" class="page"></section></main>`;

const feedView = document.getElementById('feed-view')!, pageView = document.getElementById('page-view')!;
const feed = new Feed(feedView);
document.getElementById('settings-btn')!.onclick = () => openSettings(() => feed.host.syncSettings());

export interface Route { name: 'feed' | 'discover' | 'played' | 'credits'; slug?: string; q: URLSearchParams }
function parse(): Route {
  const [path, query = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const q = new URLSearchParams(query), parts = path.split('/');
  if (parts[0] === 'g' && parts[1]) return { name: 'feed', slug: parts[1], q };
  if (parts[0] === 'discover' || parts[0] === 'played' || parts[0] === 'credits') return { name: parts[0], q };
  return { name: 'feed', q };
}
function route(): void {
  const r = parse();
  document.body.dataset.route = r.name;
  app.querySelectorAll<HTMLElement>('.tab[data-r]').forEach((t) => t.classList.toggle('on', t.dataset.r === r.name));
  if (r.name === 'feed') { pageView.replaceChildren(); feed.show(r); return; }
  feed.hide();
  pageView.scrollTop = 0;
  if (r.name === 'discover') renderDiscover(pageView);
  else if (r.name === 'played') renderPlayed(pageView);
  else renderCredits(pageView);
}
window.addEventListener('hashchange', route);
route();
