// Reference list for the Intelligence Hub: every UN member state plus Taiwan, Palestine and the Holy See, grouped by
// the UN M49 regions, and two non-state entries (EU, INT). English names come from the runtime's ISO 3166 data
// (Intl.DisplayNames), so they are never typed by hand.
import type { Db } from './db.js';

const M49: Record<string, Record<string, string[]>> = {
  Africa: {
    'Northern Africa': ['DZ', 'EG', 'LY', 'MA', 'SD', 'TN'],
    'Eastern Africa': ['BI', 'KM', 'DJ', 'ER', 'ET', 'KE', 'MG', 'MW', 'MU', 'MZ', 'RW', 'SC', 'SO', 'SS', 'TZ', 'UG', 'ZM', 'ZW'],
    'Middle Africa': ['AO', 'CM', 'CF', 'TD', 'CG', 'CD', 'GQ', 'GA', 'ST'],
    'Southern Africa': ['BW', 'SZ', 'LS', 'NA', 'ZA'],
    'Western Africa': ['BJ', 'BF', 'CV', 'CI', 'GM', 'GH', 'GN', 'GW', 'LR', 'ML', 'MR', 'NE', 'NG', 'SN', 'SL', 'TG'],
  },
  Americas: {
    'Northern America': ['CA', 'US'],
    Caribbean: ['AG', 'BS', 'BB', 'CU', 'DM', 'DO', 'GD', 'HT', 'JM', 'KN', 'LC', 'VC', 'TT'],
    'Central America': ['BZ', 'CR', 'SV', 'GT', 'HN', 'MX', 'NI', 'PA'],
    'South America': ['AR', 'BO', 'BR', 'CL', 'CO', 'EC', 'GY', 'PY', 'PE', 'SR', 'UY', 'VE'],
  },
  Asia: {
    'Central Asia': ['KZ', 'KG', 'TJ', 'TM', 'UZ'],
    'Eastern Asia': ['CN', 'JP', 'KP', 'KR', 'MN', 'TW'],
    'South-eastern Asia': ['BN', 'KH', 'ID', 'LA', 'MY', 'MM', 'PH', 'SG', 'TH', 'TL', 'VN'],
    'Southern Asia': ['AF', 'BD', 'BT', 'IN', 'IR', 'MV', 'NP', 'PK', 'LK'],
    'Western Asia': ['AM', 'AZ', 'BH', 'CY', 'GE', 'IQ', 'IL', 'JO', 'KW', 'LB', 'OM', 'QA', 'SA', 'PS', 'SY', 'TR', 'AE', 'YE'],
  },
  Europe: {
    'Eastern Europe': ['BY', 'BG', 'CZ', 'HU', 'PL', 'MD', 'RO', 'RU', 'SK', 'UA'],
    'Northern Europe': ['DK', 'EE', 'FI', 'IS', 'IE', 'LV', 'LT', 'NO', 'SE', 'GB'],
    'Southern Europe': ['AL', 'AD', 'BA', 'HR', 'GR', 'IT', 'MT', 'ME', 'MK', 'PT', 'SM', 'RS', 'SI', 'ES', 'VA'],
    'Western Europe': ['AT', 'BE', 'FR', 'DE', 'LI', 'LU', 'MC', 'NL', 'CH'],
  },
  Oceania: {
    'Australia and New Zealand': ['AU', 'NZ'],
    Melanesia: ['FJ', 'PG', 'SB', 'VU'],
    Micronesia: ['KI', 'MH', 'FM', 'NR', 'PW'],
    Polynesia: ['WS', 'TO', 'TV'],
  },
};

const names = new Intl.DisplayNames(['en'], { type: 'region' });
// Formal names where the runtime's short form is informal.
const FORMAL: Record<string, string> = {
  CD: 'Democratic Republic of the Congo', CG: 'Republic of the Congo', PS: 'Palestine', VA: 'Holy See', MM: 'Myanmar',
  FM: 'Micronesia', KN: 'Saint Kitts and Nevis', LC: 'Saint Lucia', VC: 'Saint Vincent and the Grenadines', CZ: 'Czechia',
};
export interface Country { code: string; name: string; region: string; subregion: string; kind: 'country' | 'supranational' | 'international' }

export const COUNTRIES: Country[] = [
  ...Object.entries(M49).flatMap(([region, subs]) => Object.entries(subs).flatMap(([subregion, codes]) =>
    codes.map((code) => ({ code, name: FORMAL[code] ?? names.of(code) ?? code, region, subregion, kind: 'country' as const })))),
  { code: 'EU', name: 'European Union', region: 'Europe', subregion: 'Supranational', kind: 'supranational' },
  { code: 'INT', name: 'International and multilateral', region: 'Global', subregion: 'International', kind: 'international' },
];
export const COUNTRY_BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]));

export async function seedCountries(db: Db) {
  for (const c of COUNTRIES) {
    await db.query(`INSERT INTO countries (code, name, region, subregion, kind) VALUES ($1,$2,$3,$4,$5)
      ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, region = EXCLUDED.region, subregion = EXCLUDED.subregion, kind = EXCLUDED.kind`,
      [c.code, c.name, c.region, c.subregion, c.kind]);
  }
}
