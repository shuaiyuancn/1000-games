import credits from '../data/credits.json';
import { el } from './cards';

export function renderCredits(root: HTMLElement): void {
  root.replaceChildren(el(`<article class="prose"><h1>Credits</h1>
    <p>1000 Games is free and has no ads or accounts. Scores, likes and saves stay in your browser.</p>
    <h2>3D models</h2>
    <p>Some models are free low-poly meshes from <a href="https://polyfork.dev" target="_blank" rel="noopener">Polyfork</a>, used under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. They were scaled and re-lit for these games. Polyfork did not make or endorse this site. Every other shape is generated in code.</p>
    <ul class="credit-list">${(credits as { title: string; page: string }[]).map((c) => `<li><a href="${c.page}" target="_blank" rel="noopener">${c.title}</a> by Polyfork, CC BY 4.0</li>`).join('')}</ul>
    <h2>Software and type</h2>
    <ul><li><a href="https://threejs.org" target="_blank" rel="noopener">three.js</a>, MIT licence</li><li><a href="https://fonts.google.com/specimen/Fredoka" target="_blank" rel="noopener">Fredoka</a> typeface, SIL Open Font Licence</li></ul>
    <p><a href="#/">Back to the games</a></p></article>`));
}
