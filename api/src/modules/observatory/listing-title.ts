// A newsroom LISTING page often prints the post's date (and a reading time) inside the link text: "Introducing Embed 5 —
// … Sep 30, 2026 7 min read", "Product Jul 29, 2026 Introducing Grok 2.0". The generic listing connector then gives the
// collection day as the item's date. This written rule (1 Dec 2026, after the first observatory collection dated
// September posts "1 December") takes the date the listing itself states and the title without it; the words kept are
// still the source's own. Nothing is guessed: no date in the text → the connector's date stands.
const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const MON = '(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)[a-z]*\\.?';
const TRAIL = new RegExp(`\\s+${MON}\\s+(\\d{1,2}),\\s+(\\d{4})(?:\\s+\\d+\\s+min(?:ute)?s?\\s+read)?\\s*$`, 'i');
const LEAD = new RegExp(`^(?:[A-Z][A-Za-z]+\\s+)?${MON}\\s+(\\d{1,2}),\\s+(\\d{4})\\s+`, 'i');

export function listingTitle(text: string): { title: string; date: string | null } {
  const t = text.replace(/\s+/g, ' ').trim();
  for (const re of [TRAIL, LEAD]) {
    const m = re.exec(t);
    if (!m) continue;
    const mo = MONTHS[m[1]!.slice(0, m[1]!.toLowerCase().startsWith('sept') ? 4 : 3).toLowerCase()];
    const day = Number(m[2]);
    if (!mo || day < 1 || day > 31) continue;
    const rest = (re === TRAIL ? t.slice(0, m.index) : t.slice(m[0].length)).trim();
    if (rest.length < 3) continue;
    return { title: rest, date: `${m[3]}-${String(mo).padStart(2, '0')}-${String(day).padStart(2, '0')}` };
  }
  return { title: t, date: null };
}

// Title cleanup (written rule, 1 Dec 2026; docs/OBSERVATORIES.md §31). A listing's link text often carries page clutter
// around the post's title: a call to action ("Read post :", "Learn more"), a category label, the site's name after a
// separator ("… | OpenAI", "… \ Anthropic", "… — Mistral AI"), quotation marks around the whole title and stray spaces.
// The cleaned title is what the page shows; the text AS FETCHED is kept word for word as the source's quote. Nothing
// else is changed (no case change, no shortening).
const LEAD_CLUTTER = /^(?:(?:read|view|see)\s+(?:the\s+)?(?:post|story|article|more|announcement)|learn more|new|featured|blog|news|press release|announcement|product|research|company|policy)\s*[:\-–—|·>]+\s*/i;
const SITE_SUFFIX = /\s+(?:[|\\·•]|[-–—]\s)\s*(?:OpenAI|Anthropic|Google(?: DeepMind| Blog| AI| Cloud)?|DeepMind|Meta(?: AI)?|Microsoft(?: AI| Research| Azure Blog)?|Mistral(?: AI)?|xAI|SpaceX Super Intelligence|SpaceXSI|DeepSeek(?: API Docs)?|Qwen|Alibaba Cloud|Cohere(?: Blog)?|AI21(?: Labs)?|NVIDIA(?: Blog| Newsroom| Technical Blog)?|IBM(?: Newsroom)?|Amazon(?: Science)?|AWS(?: Machine Learning)? Blog|About Amazon|Aleph Alpha|Hugging Face|Apple Machine Learning Research|AI at Meta|Meta Newsroom)\s*$/i;
const WRAPPING_QUOTES = /^["“”'‘’«](.+)["“”'‘’»]$/;

export function cleanTitle(raw: string): string {
  let t = String(raw ?? '').replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 3; i++) {
    const before = t;
    t = t.replace(LEAD_CLUTTER, '').replace(SITE_SUFFIX, '').trim();
    const m = WRAPPING_QUOTES.exec(t);
    if (m && !/["“”]/.test(m[1]!)) t = m[1]!.trim();
    if (t === before) break;
  }
  return t.length >= 3 ? t : String(raw ?? '').replace(/\s+/g, ' ').trim();
}
