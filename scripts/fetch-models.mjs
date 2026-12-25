// Downloads the free Polyfork GLB meshes used by the games and writes the credits file.
// Mesh files are CC BY 4.0 (https://polyfork.dev/licensing); the credit line travels in src/data/credits.json.
import { writeFile, mkdir } from 'node:fs/promises';
const ids = [
  'town-car-56eeb6', 'compact-hatchback-386417', 'yellow-cab-8df4a0', 'police-cruiser-a2d25e',
  'kei-van-211ed5', 'boxy-delivery-van-a3ceae', 'ambulance-van-29919a', 'model-of-a-gt3-32b70d',
  'young-pine-0d7695', 'street-lamp-29f365', 'traffic-cone-33e81e',
  'small-asteroid-7fc86a', 'medium-asteroid-ba674f', 'escape-pod-49232b', 'comm-satellite-fdc2cd', 'survey-drone-7c71f9',
  'windmill-3aad49', 'corner-flag-0b43b0', 'clipped-hedge-section-11a067',
  'timber-crate-ba0739', 'autonomous-mobile-robot-0d4a64', 'pallet-racking-bay-bf8fc7',
  'deployable-turret-5b8110', 'deck-cannon-17849e', 'rubber-duck-e41831', 'toy-rocket-e51241', 'cone-toy-tree-4a5365', 'lollipop-toy-tree-2cf8d2',
  'towering-cloud-2e00f1',
];
await mkdir('public/models', { recursive: true });
const credits = [];
for (const id of ids) {
  const meta = await (await fetch(`https://polyfork.dev/api/assets/${id}`)).json();
  if (!meta.free) { console.warn('skip (not free):', id); continue; }
  const res = await fetch(meta.download.glb);
  if (!res.ok) { console.warn('skip', id, res.status); continue; }
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(`public/models/${id}.glb`, buf);
  credits.push({ id, title: meta.title, page: meta.page, size: meta.size_m, triangles: meta.triangles,
    credit: `${meta.title} by Polyfork (${meta.page}), CC BY 4.0` });
  console.log(id, (buf.length / 1024).toFixed(0) + ' KB', JSON.stringify(meta.size_m), (meta.preview_pivots || []).join(','));
}
await mkdir('src/data', { recursive: true });
await writeFile('src/data/credits.json', JSON.stringify(credits, null, 1) + '\n');
