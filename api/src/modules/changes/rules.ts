// Legal change rules (M2.7; docs/CHANGE-DETECTION.md §5). Deterministic keyword, number and date patterns per language —
// no AI (AI is off; nothing here depends on it). They are applied to the paragraphs a changed official document added,
// and to the titles and summaries of items listed by official legislative sources (gazettes, parliaments). A rule only
// says "this text announces an amendment / a repeal / …"; what it means for a record is proposed to a person.
//
// Languages: en, fr, de, es, it, nl, pt, plus the international forms of numbers and dates. A text in another language
// is matched only by its numbers and dates (no keyword), and says so in the rule name.
import { datesIn, instrumentNumbers } from './text.js';

export type LegalEventType = 'amendment' | 'repeal' | 'draft' | 'consultation' | 'guidance' | 'entry_into_force' | 'institutional_change' | 'new_instrument';
export const EVENT_LABELS: Record<LegalEventType, string> = {
  amendment: 'Amendment', repeal: 'Repeal', draft: 'New draft or bill', consultation: 'Consultation', guidance: 'Guidance',
  entry_into_force: 'Entry-into-force date', institutional_change: 'Institutional change', new_instrument: 'Possible new instrument',
};

type Patterns = Partial<Record<string, RegExp>>;
const P = (s: string) => new RegExp(s, 'iu');
// Word boundaries with accents: \b does not see letters such as é, so the patterns use (?<!\p{L}) / (?!\p{L}).
const W = (s: string) => P(`(?<!\\p{L})(?:${s})(?!\\p{L})`);
export const RULES: Record<Exclude<LegalEventType, 'new_instrument'>, Patterns> = {
  amendment: {
    en: W('amend(?:s|ed|ing|ment|ments)|as amended by'), fr: W('modifi(?:ant|ée?s?|cation|cations|e)|portant modification'), de: W('änder(?:t|n|ung|ungen)|geändert|änderungsgesetz'),
    es: W('modifica(?:n|da|do|ción|ciones)?|por (?:la|el) que se modifica'), it: W('modific(?:a|he|ato|ata|azione|azioni)'), nl: W('wijzig(?:t|ing|ingen|ingswet)|gewijzigd'),
    pt: W('altera(?:ção|ções|do|da)?|alteração'),
  },
  repeal: {
    en: W('repeal(?:s|ed|ing)?|revoked|revocation|ceases? to have effect'), fr: W('abrog(?:e|é|ée|és|ées|ation|eant)'), de: W('aufgehoben|aufhebung|außer kraft|ausser kraft'),
    es: W('deroga(?:n|do|da|ción)?|queda sin efecto'), it: W('abroga(?:to|ta|zione)?'), nl: W('ingetrokken|intrekking|vervalt'), pt: W('revoga(?:do|da|ção)?'),
  },
  draft: {
    en: W('draft (?:bill|law|regulation|act|decree)|bill (?:no\\.?|introduced)|proposal for a (?:regulation|directive|decision)|introduced in (?:the )?(?:house|senate|parliament)'),
    fr: W('projet de loi|proposition de loi|avant-projet|projet de (?:décret|règlement)|proposition de (?:règlement|directive)'), de: W('gesetzentwurf|referentenentwurf|entwurf eines|verordnungsentwurf'),
    es: W('proyecto de ley|anteproyecto|proposición de ley|proyecto de (?:real )?decreto'), it: W('disegno di legge|proposta di legge|schema di decreto'), nl: W('wetsvoorstel|ontwerpbesluit|voorstel van wet'),
    pt: W('projeto de lei|anteprojeto|proposta de lei'),
  },
  consultation: {
    en: W('public consultation|consultation (?:on|paper|document|period)|call for (?:evidence|input|comments)|request for (?:comment|comments|information)|notice of proposed rulemaking'),
    fr: W('consultation publique|appel à contributions'), de: W('öffentliche konsultation|konsultation|anhörung|stellungnahmeverfahren|öffentliche beteiligung'),
    es: W('consulta pública|audiencia pública|información pública'), it: W('consultazione pubblica|consultazione'), nl: W('internetconsultatie|consultatie'), pt: W('consulta pública|audiência pública'),
  },
  guidance: {
    en: W('guidance|guidelines|code of (?:practice|conduct)|best practice'), fr: W('lignes directrices|guide pratique|recommandations?|référentiel'), de: W('leitlinien|leitfaden|handreichung|orientierungshilfe'),
    es: W('guía|directrices|orientaciones|código de buenas prácticas'), it: W('linee guida|codice di condotta'), nl: W('richtsnoeren|leidraad|handreiking|richtlijnen'), pt: W('orientações|diretrizes|guia de boas práticas'),
  },
  entry_into_force: {
    en: W('(?:enter|enters|entered|come|comes|came) into force|entry into force|commencement|(?:takes|take|took) effect|effective (?:on|from|as of)|shall apply from'),
    fr: W('entr(?:e|era|ent|eront|é|ée) en vigueur|entrée en vigueur|applicable à (?:compter|partir) du'), de: W('in kraft|inkrafttreten|tritt am|treten am|gilt ab'),
    es: W('entra(?:rá|n|rán)? en vigor|entrada en vigor|será de aplicación'), it: W('entra(?:re|ta|no)? in vigore|entrata in vigore|si applica a decorrere'),
    nl: W('in werking (?:treedt|treden|getreden)|inwerkingtreding|treedt in werking'), pt: W('entra(?:rá)? em vigor|entrada em vigor|produz efeitos'),
  },
  institutional_change: {
    en: W('(?:is|was|has been|will be) (?:established|abolished|dissolved|renamed|merged)|(?:established|abolished|dissolved|renamed) (?:as|by|under)|replaced by|new (?:authority|agency|office|regulator)'),
    fr: W('(?:est|a été|sera) (?:créée?|supprimée?|dissoute?|renommée?|fusionnée?)|nouvelle autorité|fusion (?:de|des)'), de: W('(?:wird|wurde) (?:errichtet|aufgelöst|umbenannt|zusammengelegt)|neue behörde|errichtung (?:der|des|einer)'),
    es: W('(?:se crea|queda suprimid[oa]|se suprime|pasa a denominarse|se fusiona)|nueva (?:autoridad|agencia)'), it: W('(?:è|viene) (?:istituit[oa]|soppress[oa]|ridenominat[oa])|nuova autorità'),
    nl: W('(?:wordt|is) (?:opgericht|opgeheven|hernoemd|samengevoegd)|nieuwe toezichthouder'), pt: W('(?:é|foi) (?:criad[oa]|extint[oa]|renomead[oa])|nova autoridade'),
  },
};
/** Words that make an item relevant to the database when it is not tied to a record (a possible new instrument). */
export const AI_TERMS = W('artificial intelligence|\\bai\\b|a\\.i\\.|machine learning|algorithm(?:ic|s)?|automated decision|intelligence artificielle|\\bia\\b|künstliche intelligenz|\\bki\\b|inteligencia artificial|intelligenza artificiale|kunstmatige intelligentie|inteligência artificial|algorithme|algoritmo|algoritme|algorithmus');

export interface LegalMatch { type: Exclude<LegalEventType, 'new_instrument'>; language: string; rule: string; sentence: string; date: string | null; number: string | null }
const sentences = (s: string) => s.split(/(?<=[^\d\s][.;!?])\s+(?=[\p{Lu}\d(])|\n+/u).map((x) => x.trim()).filter((x) => x.length > 3);

/**
 * Every rule that matches a text, one per (type, sentence), with the date written in that sentence (entry into force:
 * required) and the first instrument number. `languages` limits the keyword languages (the document's own language and
 * English by default: a French text is not matched with Dutch words); `types` limits the event types.
 */
export function matchLegalEvents(text: string, o: { language?: string | null; types?: LegalMatch['type'][] } = {}): LegalMatch[] {
  const langs = o.language && o.language !== 'en' && RULES.amendment[o.language] ? [o.language, 'en'] : o.language === 'en' ? ['en'] : Object.keys(RULES.amendment);
  const out: LegalMatch[] = [];
  const seen = new Set<string>();
  for (const s of sentences(text.slice(0, 200_000))) {
    for (const [type, pats] of Object.entries(RULES) as [LegalMatch['type'], Patterns][]) {
      if (o.types && !o.types.includes(type)) continue;
      const lang = langs.find((l) => pats[l]?.test(s));
      if (!lang) continue;
      const date = datesIn(s)[0]?.value ?? null;
      if (type === 'entry_into_force' && !date) continue;   // "enters into force" without a date says nothing new
      const key = `${type}|${s}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ type, language: lang, rule: `${type}:${lang}`, sentence: s.length > 500 ? `${s.slice(0, 500)}…` : s, date, number: instrumentNumbers(s)[0] ?? null });
    }
  }
  return out;
}
export const mentionsAi = (s: string) => AI_TERMS.test(s);
