// Rule-based tagging for AI Policy News. Deliberately simple and transparent: every tag can be
// explained by a keyword. Replace with a reviewed model later if needed; keep the codes stable.

const AI = /\b(artificial intelligence|a\.i\.|ai|machine learning|algorithm(ic|s)?|automated decision|generative|large language model|llms?|chatbots?|foundation models?|deepfakes?|facial recognition|biometric)\b/i;
export const isAiRelated = (s: string) => AI.test(s);

export const JURISDICTIONS: Record<string, RegExp> = {
  EU: /\b(EU|European Union|European Commission|AI Act|GDPR|EDPB|European Parliament|Council of the EU|AI Office)\b/i,
  UK: /\b(UK|United Kingdom|Britain|British|ICO|Ofcom|DSIT)\b/,
  US: /\b(US|U\.S\.|United States|federal|FTC|NIST|White House|Congress|Senate|state of [A-Z][a-z]+|California|Colorado|New York)\b/,
  CH: /\b(Switzerland|Swiss|FDPIC|EDÖB|Federal Council)\b/i,
  CA: /\b(Canada|Canadian|AIDA)\b/i,
  CN: /\b(China|Chinese|CAC)\b/,
  SG: /\b(Singapore)\b/i,
  BR: /\b(Brazil|Brazilian)\b/i,
  IN: /\b(India|Indian)\b/,
  JP: /\b(Japan|Japanese)\b/i,
  KR: /\b(South Korea|Korean)\b/i,
  AU: /\b(Australia|Australian)\b/i,
  INT: /\b(OECD|UNESCO|United Nations|\bUN\b|G7|G20|Council of Europe|global|international)\b/i,
};

export const TOPICS: Record<string, RegExp> = {
  legislation: /\b(act|bill|law|legislat\w*|regulation|directive|parliament|vote[sd]?|adopt\w*|enter(s|ed)? into force)\b/i,
  enforcement: /\b(fine[sd]?|penalt\w+|enforce\w*|investigat\w+|sanction\w*|complaint|lawsuit|court|ruling|settle\w*|ban(ned|s)?)\b/i,
  guidance: /\b(guidance|guideline\w*|code of (practice|conduct)|consultation|recommendation\w*|framework|opinion|FAQ)\b/i,
  standards: /\b(standard\w*|ISO|IEC|CEN|CENELEC|NIST|certif\w+|conformity|benchmark)\b/i,
  rights: /\b(discriminat\w+|bias(ed)?|fairness|equality|human rights|privacy|data protection|transparen\w+|explain\w+)\b/i,
};

export function classify(s: string, defaultJurisdiction?: string | null) {
  const jurisdictions = Object.keys(JURISDICTIONS).filter((k) => JURISDICTIONS[k]!.test(s));
  if (defaultJurisdiction && !jurisdictions.includes(defaultJurisdiction)) jurisdictions.unshift(defaultJurisdiction);
  const topics = Object.keys(TOPICS).filter((k) => TOPICS[k]!.test(s));
  return { jurisdictions: jurisdictions.slice(0, 6), topics };
}
