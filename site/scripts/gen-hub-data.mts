// Generates the Intelligence Hub's static data (run when the country list or the map source changes):
//   src/data/hub-countries.json   every country in the database (code, name, slug, region, subregion), same slugs as the API
//   public/intelligence-hub/map.json   world map paths (Natural Earth 1 projection, 960×470), keyed by ISO 3166-1 alpha-2
// Usage (from site/): npx tsx scripts/gen-hub-data.mts
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { feature } from 'topojson-client';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { COUNTRIES } from '../../api/src/countries.ts';
import { slugOf } from '../../api/src/intel/taxonomy.ts';
const require = createRequire(import.meta.url);
const world = require('world-atlas/countries-110m.json');
const iso = require('i18n-iso-countries');

const list = [...COUNTRIES, { code: 'XK', name: 'Kosovo', region: 'Europe', subregion: 'Southern Europe', kind: 'country' }]
  .map((c: any) => ({ code: c.code, name: c.name, slug: c.code === 'EU' ? 'european-union' : c.code === 'INT' ? 'international' : slugOf(c.name), region: c.region, subregion: c.subregion, kind: c.kind }))
  .sort((a, b) => a.name.localeCompare(b.name));
fs.writeFileSync('src/data/hub-countries.json', JSON.stringify(list));

const W = 960, H = 470;
const fc: any = feature(world, world.objects.countries);
fc.features = fc.features.filter((f: any) => f.properties.name !== 'Antarctica');
const proj = geoNaturalEarth1().fitExtent([[4, 4], [W - 4, H - 4]], fc);
const path = geoPath(proj);
const BY_NAME: Record<string, string> = { Kosovo: 'XK', 'N. Cyprus': 'CY', Somaliland: 'SO' };
const known = new Set(list.map((c) => c.code));
const shapes: { c: string; d: string }[] = [];
for (const f of fc.features) {
  const code = f.id ? iso.numericToAlpha2(f.id) : BY_NAME[f.properties.name];
  const d = path(f);
  if (!d) continue;
  shapes.push({ c: code && known.has(code) ? code : '', d: d.replace(/(\d+\.\d)\d+/g, '$1') });
}
fs.writeFileSync('public/intelligence-hub/map.json', JSON.stringify({ w: W, h: H, shapes }));
console.log(list.length, 'countries;', shapes.length, 'shapes;', shapes.filter((s) => !s.c).length, 'without a database country;', (fs.statSync('public/intelligence-hub/map.json').size / 1024).toFixed(0), 'KB');
