// Shared helpers for the automatic player and the poster maker: serve the built site and open Chromium.
import { createRequire } from 'node:module';
import { preview } from 'vite';
const require = createRequire(import.meta.url);

export async function serve() {
  const server = await preview({ preview: { port: 4173, strictPort: false }, logLevel: 'error' });
  const url = server.resolvedUrls.local[0];
  return { url, close: () => server.close() };
}
export async function launch() {
  const { chromium } = require('playwright');
  // Software GL so this also runs on machines without a graphics card.
  return chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
}
export const SIZES = { phone: { width: 390, height: 780 }, desktop: { width: 1280, height: 760 } };
