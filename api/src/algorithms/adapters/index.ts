// The sources the monthly refresh downloads again by itself. A source without an adapter here is "manual": its rows
// are carried forward each month and the API shows their retrieval date.
import type { Adapter } from './types.js';
import { usFederal } from './us-federal.js';
import { nlAlgoritmeregister } from './nl.js';
import { euPstw } from './eu-pstw.js';
import { caGcRegister, caQuebec, caOntario } from './canada.js';
import { ukAtrs } from './uk-atrs.js';
import { usNyc, usCt, usNyState, usSf, esCatalonia } from './open-data.js';

export const ADAPTERS: Record<string, Adapter> = { usFederal, nlAlgoritmeregister, euPstw, caQuebec, caGcRegister, ukAtrs, usNyc, usCt, usNyState, usSf, esCatalonia, caOntario };
export const automaticSourceIds = () => Object.values(ADAPTERS).flatMap((a) => a.sources);
export const adapterFor = (sourceId: string) => Object.values(ADAPTERS).find((a) => a.sources.includes(sourceId)) ?? null;
