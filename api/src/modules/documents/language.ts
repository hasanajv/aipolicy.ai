// Language detection for stored documents (M4.4). No AI and no paid service: the open-source detector `franc`
// (MIT, Titus Wormer; trigram profiles from the Universal Declaration of Human Rights in 163 languages with at least one
// million speakers; scripts such as Greek, Hebrew, Chinese, Japanese, Korean, Thai, Georgian and Armenian by Unicode
// range). Chosen over franc-min (82 languages: it has no Danish, Finnish, Estonian, Slovak or Slovenian) and over the
// platform's own guessLanguage() heuristic in intel/taxonomy.ts (ten Latin-script languages from five function words;
// adequate for its job — the language of a news headline — but not for documents from 100+ jurisdictions).
// Not covered by franc: Irish, Maltese, Icelandic, Luxembourgish, Basque; for those (and for text too short to judge)
// the language the page declares (<html lang>, Content-Language) is used when there is one, else the result is null.
// Text from a closely related pair (Bosnian/Croatian/Serbian in Latin script, Malay/Indonesian, Norwegian/Danish) can be
// mistaken for its neighbour; the confidence is stored with the result so such cases can be reviewed.
import { francAll } from 'franc';

export const LANGUAGE_METHOD = 'franc 6.2.0';
const MIN_CHARS = 40;

/** ISO 639-3 (franc) → ISO 639-1 where a two-letter code exists. Codes without one are kept as three letters. */
const ISO1: Record<string, string> = {
  eng: 'en', deu: 'de', fra: 'fr', spa: 'es', ita: 'it', por: 'pt', nld: 'nl', dan: 'da', swe: 'sv', nob: 'no', nno: 'nn', fin: 'fi', ekk: 'et', est: 'et',
  lvs: 'lv', lav: 'lv', lit: 'lt', pol: 'pl', ces: 'cs', slk: 'sk', slv: 'sl', hrv: 'hr', bos: 'bs', srp: 'sr', mkd: 'mk', bul: 'bg', ron: 'ro', hun: 'hu',
  ell: 'el', als: 'sq', sqi: 'sq', cat: 'ca', glg: 'gl', eus: 'eu', gle: 'ga', mlt: 'mt', isl: 'is', ltz: 'lb', tur: 'tr', rus: 'ru', ukr: 'uk', bel: 'be',
  arb: 'ar', ara: 'ar', heb: 'he', pes: 'fa', fas: 'fa', urd: 'ur', hin: 'hi', ben: 'bn', mar: 'mr', tam: 'ta', tel: 'te', guj: 'gu', kan: 'kn', mal: 'ml',
  pan: 'pa', npi: 'ne', sin: 'si', cmn: 'zh', zho: 'zh', jpn: 'ja', kor: 'ko', tha: 'th', vie: 'vi', ind: 'id', zlm: 'ms', zsm: 'ms', tgl: 'tl', khm: 'km',
  lao: 'lo', mya: 'my', kat: 'ka', hye: 'hy', azj: 'az', aze: 'az', kaz: 'kk', uzn: 'uz', kir: 'ky', tgk: 'tg', tuk: 'tk', mon: 'mn', khk: 'mn', amh: 'am',
  swh: 'sw', hau: 'ha', yor: 'yo', ibo: 'ig', zul: 'zu', xho: 'xh', afr: 'af', som: 'so', kin: 'rw', run: 'rn', nya: 'ny', sna: 'sn', plt: 'mg', lin: 'ln',
  pbu: 'ps', ckb: 'ku', kmr: 'ku', jav: 'jv', sun: 'su', ceb: 'ceb', epo: 'eo', lat: 'la', cym: 'cy', bre: 'br', fao: 'fo', fry: 'fy', oci: 'oc', ast: 'ast',
};
export const iso1 = (code: string) => ISO1[code] ?? code;

export interface DetectedLanguage { language: string | null; confidence: number | null; method: string | null }

/** A declared language tag (de-CH, EN, pt_BR) as its primary subtag, lower case, or null. */
export function primaryTag(tag: string | null | undefined): string | null {
  const m = /^\s*([a-z]{2,3})(?:[-_][a-z0-9]+)*\s*$/i.exec(tag ?? '');
  return m ? m[1]!.toLowerCase() : null;
}

/**
 * The language of a text: franc on the first 6,000 characters. `declared` (the document's own statement) is used when
 * the text is too short or franc cannot tell, and when franc's two best candidates are too close to call.
 */
export function detectLanguage(text: string | null | undefined, declared?: string | null): DetectedLanguage {
  const own = primaryTag(declared);
  const sample = (text ?? '').replace(/https?:\/\/\S+/g, ' ').replace(/[\d\s\p{P}\p{S}]+/gu, ' ').trim().slice(0, 6000);
  const fromDeclared = (): DetectedLanguage => (own ? { language: own, confidence: null, method: 'declared by the document' } : { language: null, confidence: null, method: null });
  // Chinese, Japanese and Korean carry far more per character: a shorter sample is enough.
  const dense = (sample.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g)?.length ?? 0) > sample.length * 0.3;
  const min = dense ? 10 : MIN_CHARS;
  if (sample.length < min) return fromDeclared();
  const ranked = francAll(sample, { minLength: min });
  const [best, second] = ranked;
  if (!best || best[0] === 'und') return fromDeclared();
  const confidence = Math.round((1 - (second?.[1] ?? 0)) * 1000) / 1000;   // franc scores the best candidate 1; the gap to the next is the margin
  const lang = iso1(best[0]);
  if (own && own !== lang && confidence < 0.05) return { language: own, confidence, method: `declared by the document (${LANGUAGE_METHOD} unsure: ${lang})` };
  return { language: lang, confidence, method: LANGUAGE_METHOD };
}
