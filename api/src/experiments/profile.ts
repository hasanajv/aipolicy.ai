// The core profile and design defaults, kept free of server-only imports so the admin demo can use them too.
import type { Design, Question } from './design.js';

/** Older designs have no format or settings; read them with the defaults. */
export const normalise = (raw: unknown): Design => {
  const d = (raw ?? {}) as Partial<Design>;
  return { format: d.format ?? 'survey', settings: { profile: false, showResults: true, ...(d.settings ?? {}) }, conditions: d.conditions ?? [], questions: d.questions ?? [] } as Design;
};

// ---------------------------------------------------------------- core profile
const opts = (pairs: [string, string][]) => pairs.map(([code, label]) => ({ code, label }));
export const PROFILE: Question[] = [
  { id: 'p_age', type: 'single', prompt: 'Your age', help: '', required: false, randomize: false, conditions: [],
    options: opts([['18_24', '18–24'], ['25_34', '25–34'], ['35_44', '35–44'], ['45_54', '45–54'], ['55_64', '55–64'], ['65_plus', '65 or over'], ['pnts', 'Prefer not to say']]) },
  { id: 'p_gender', type: 'single', prompt: 'Your gender', help: '', required: false, randomize: false, conditions: [],
    options: opts([['female', 'Female'], ['male', 'Male'], ['other', 'Non-binary or other'], ['pnts', 'Prefer not to say']]) },
  { id: 'p_region', type: 'single', prompt: 'Where you live', help: '', required: false, randomize: false, conditions: [],
    options: opts([['eu', 'European Union'], ['europe_other', 'Elsewhere in Europe (incl. UK, Switzerland)'], ['north_america', 'North America'], ['latin_america', 'Latin America'],
      ['africa', 'Africa'], ['middle_east', 'Middle East'], ['asia', 'Asia'], ['oceania', 'Oceania'], ['pnts', 'Prefer not to say']]) },
  { id: 'p_education', type: 'single', prompt: 'Your highest level of education', help: '', required: false, randomize: false, conditions: [],
    options: opts([['school', 'Secondary school or less'], ['vocational', 'Vocational or technical'], ['bachelor', 'University degree'], ['postgrad', 'Postgraduate degree'], ['pnts', 'Prefer not to say']]) },
];

