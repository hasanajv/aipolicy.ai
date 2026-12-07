// How many databases the Databases page lists, and in how many groups: ONE source for every sentence that states the
// count (persona review 2, D1, 1 Dec 2026). The source is content/arms/databases.json `cards`: every database with a
// card (`cards.items`), minus those of a feature that is off (the Bias Registry until its intake operates), in the
// groups of `cards.groups`; a database no group names is listed under `cards.otherTitle`, as on the page
// (components/arms/DatabasesArm.jsx). Texts carry the tokens {Count}, {count}, {groups} and {groupList}; read them
// with dbText(). No count is typed into a content file.
import DB from '../content/arms/databases.json';
import { on } from './features.js';

const C = DB.cards;
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const word = (n) => WORDS[n] ?? String(n);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const lower = (s) => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);   // "The rules" → "the rules"; "AI in government" stays

const hidden = new Set([...(on('biasReporting') ? [] : ['bias-registry']), ...(on('whereToTurn') ? [] : ['where-to-turn']), ...(on('publicProcurement') ? [] : ['public-procurement'])]);   // Where to turn: until its go-live threshold (Phase 2 A, 7 Dec 2026)
// Phase 1 regrouping (7 Dec 2026): the databases are the cards of `cards.items` (8); the parts of a merged database
// (`cards.partItems`) are not counted on their own.
const ids = Object.keys(C.items).filter((id) => !hidden.has(id));
const named = C.groups.map((g) => ({ title: g.title, n: g.items.filter((id) => ids.includes(id)).length })).filter((g) => g.n > 0);
const inGroup = new Set(C.groups.flatMap((g) => g.items));
const others = ids.filter((id) => !inGroup.has(id)).length;
const titles = [...named.map((g) => lower(g.title)), ...(others ? [lower(C.otherTitle)] : [])];

/** { databases, groups, groupList } for this build's feature profile. */
export const DB_COUNT = { databases: ids.length, groups: titles.length, groupList: titles.join(', ') };

/** Fills {Count} ("Eleven"), {count} ("eleven"), {groups} ("five") and {groupList} in a text. */
export function dbText(text) {
  const v = { Count: cap(word(DB_COUNT.databases)), count: word(DB_COUNT.databases), groups: word(DB_COUNT.groups), groupList: DB_COUNT.groupList };
  return String(text ?? '').replace(/\{(Count|count|groups|groupList)\}/g, (_, k) => v[k]);
}
