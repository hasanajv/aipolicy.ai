// The curated list of major AI and AI-policy conferences (AI Research Intelligence Observatory, conference calendar).
// A person keeps this list. Each entry was checked on 1 Dec 2026 by fetching its OFFICIAL page (robots.txt allows it):
// `quote` is the dates line exactly as the page shows it once its markup is removed (the collector's own normalisation:
// tags → spaces, entities decoded, whitespace collapsed). Conferences whose dates we could not read on their official page
// on that day are left out (FAccT 2027: no dates on facctconference.org; AIES 2027: no 2027 page).
// The collector fetches each page again in the monthly cycle and creates a candidate only when the quote is still there,
// word for word; otherwise it notes that the page changed and a person looks. Dates can change: the public calendar says
// "as the organiser's official page states it".
export interface Conference {
  key: string; name: string; full_name: string; organiser: string; url: string; quote: string;
  start: string; end: string; location: string; country: string | null; checked_on: string; focus: 'ai_research' | 'ai_policy';
}

export const CONFERENCES: Conference[] = [
  { key: 'neurips-2026', name: 'NeurIPS 2026', full_name: 'Fortieth Annual Conference on Neural Information Processing Systems', organiser: 'NeurIPS Foundation', url: 'https://neurips.cc/',
    quote: 'NeurIPS 2026 The Fortieth Annual Conference on Neural Information Processing Systems Sydney (Main) Dec 6 - 12', start: '2026-12-06', end: '2026-12-12',
    location: 'Sydney (main site); satellites in Atlanta and Paris', country: 'AU', checked_on: '2026-12-01', focus: 'ai_research' },
  { key: 'aaai-27', name: 'AAAI-27', full_name: '41st Annual AAAI Conference on Artificial Intelligence', organiser: 'Association for the Advancement of Artificial Intelligence', url: 'https://aaai.org/conference/aaai/aaai-27/',
    quote: 'February 16 – February 23, 2027 | Montréal, Canada', start: '2027-02-16', end: '2027-02-23', location: 'Montréal, Canada', country: 'CA', checked_on: '2026-12-01', focus: 'ai_research' },
  { key: 'cpdp-2027', name: 'CPDP 2027', full_name: 'Computers, Privacy and Data Protection (CPDP.ai), 20th international conference', organiser: 'CPDP', url: 'https://www.cpdpconferences.org/',
    quote: '8 — 11 March 2027 Brussels, Belgium', start: '2027-03-08', end: '2027-03-11', location: 'Brussels, Belgium', country: 'BE', checked_on: '2026-12-01', focus: 'ai_policy' },
  { key: 'iclr-2027', name: 'ICLR 2027', full_name: 'Fifteenth International Conference on Learning Representations', organiser: 'ICLR', url: 'https://iclr.cc/',
    quote: 'ICLR 2027 The Fifteenth International Conference on Learning Representations California April 26-30, 2027', start: '2027-04-26', end: '2027-04-30',
    location: 'California, United States', country: 'US', checked_on: '2026-12-01', focus: 'ai_research' },
  { key: 'cvpr-2027', name: 'CVPR 2027', full_name: 'IEEE/CVF Conference on Computer Vision and Pattern Recognition', organiser: 'IEEE / CVF', url: 'https://cvpr.thecvf.com/',
    quote: 'CVPR 2027 Seattle WA June 20–24, 2027', start: '2027-06-20', end: '2027-06-24', location: 'Seattle, WA, United States', country: 'US', checked_on: '2026-12-01', focus: 'ai_research' },
  { key: 'icml-2027', name: 'ICML 2027', full_name: 'Forty-Fourth International Conference on Machine Learning', organiser: 'International Machine Learning Society', url: 'https://icml.cc/',
    quote: 'ICML 2027 dates and location confirmed: Riocentro, Rio de Janeiro, Brazil, July 31 – August 6, 2027', start: '2027-07-31', end: '2027-08-06',
    location: 'Riocentro, Rio de Janeiro, Brazil', country: 'BR', checked_on: '2026-12-01', focus: 'ai_research' },
  { key: 'ijcai-27', name: 'IJCAI-27', full_name: 'International Joint Conference on Artificial Intelligence', organiser: 'IJCAI', url: 'https://ijcai.org/',
    quote: 'IJCAI-27 will be held from August 7th until August 13, 2027 in Kyoto, Japan and from August 15th until August 17, 2027 in Hengqin, China', start: '2027-08-07', end: '2027-08-17',
    location: 'Kyoto, Japan (7–13 August) and Hengqin, China (15–17 August)', country: 'JP', checked_on: '2026-12-01', focus: 'ai_research' },
  { key: 'acl-2027', name: 'ACL 2027', full_name: '65th Annual Meeting of the Association for Computational Linguistics', organiser: 'Association for Computational Linguistics', url: 'https://2027.aclweb.org/',
    quote: '(ACL 2027) will take place in Kyoto, Japan from August 17–22, 2027', start: '2027-08-17', end: '2027-08-22', location: 'Kyoto, Japan', country: 'JP', checked_on: '2026-12-01', focus: 'ai_research' },
];

/** The page text the collector compares: markup removed, entities decoded, whitespace collapsed (the same rule as at checking). */
export function pageText(html: string): string {
  const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', eacute: 'é', rsquo: '’', lsquo: '‘', hellip: '…' };
  return html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => e[0] === '#' ? String.fromCodePoint(e[1]?.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : named[e.toLowerCase()] ?? m)
    .replace(/\s+/g, ' ').trim();
}
