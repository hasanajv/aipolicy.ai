// AI Law Provision Matrix, release 3 (docs/LAW-PROVISION-MATRIX.md): the seven text styles added to the quotation check
// and the release file beside releases 1 and 2. No database is used here: nothing is imported and nothing is approved.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkLawQuotes, citedSpans, segment, type TextStyle } from '../src/modules/datasets/law-provisions/quote-check.js';
import { cellProblems, releaseQuoteProblems, type Release } from '../src/modules/datasets/law-provisions/store.js';
import { CURRENT_CODEBOOK } from '../src/modules/datasets/law-provisions/codebook.js';

const DATA = new URL('../data/law-provisions/', import.meta.url);
type R3Law = { law: { other_texts?: string[]; scope_type?: string } };
const R3 = JSON.parse(fs.readFileSync(new URL('release-3.json', DATA), 'utf8')) as Release & { laws: R3Law[] };
const R2 = JSON.parse(fs.readFileSync(new URL('release-2.json', DATA), 'utf8')) as Release;

/** Runs the check for one cell against one small text. */
function run(style: TextStyle, text: string, articles: string, quote: string, file = 't.txt'): string[] {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aipolicy-lpm-styles3-'));
  fs.writeFileSync(path.join(dir, file), text);
  return checkLawQuotes({ key: 'k', style, files: [file] }, [{ provision: 'p', articles, quote }], dir).map((x) => x.problem);
}
const ids = (style: TextStyle, text: string, file = '') => segment(style, text, file).map((s) => s.id);
const OUTSIDE = /does not occur inside the cited part/;

describe('the seven text styles of release 3', () => {
  it('us-il: sections of an Illinois public act and the sections of the act it amends', () => {
    const text = ['Header.', 'Section 5. The Illinois Human Rights Act is amended by', 'changing Sections 2-101 and 2-102 as follows:', '    (775 ILCS 5/2-101)', 'Sec. 2-101. Definitions. The following definitions apply.',
      '    (M) Artificial Intelligence. "Artificial intelligence" means a machine-based system.', 'Sec. 2-102. Civil rights violations - employment. It is a', 'civil rights violation:', '        (L) Use of artificial intelligence.',
      'Sec. 7.5. Statutory exemptions. Text of another act reprinted.', 'Section 99. Effective date. This Act takes effect January', '1, 2026.'].join('\n');
    expect(ids('us-il', text)).toEqual(['front', 'act:5', 'sec:2-101', 'sec:2-102', 'other', 'act:99']);
    expect(citedSpans('us-il', '775 ILCS 5/2-101(M), (N)', [])).toEqual(['sec:2-101']);
    expect(citedSpans('us-il', 'Section 10(a), (d); Section 18(a); Section 15(g)', [])).toEqual(['act:10', 'act:18', 'act:15']);
    expect(run('us-il', text, '775 ILCS 5/2-101(M)', '"Artificial intelligence" means a machine-based system.')).toEqual([]);
    expect(run('us-il', text, 'Section 99 of the Act', 'This Act takes effect January 1, 2026.')).toEqual([]); // a line break inside the quotation does not matter
    expect(run('us-il', text, '775 ILCS 5/2-102(L)', '"Artificial intelligence" means a machine-based system.')[0]).toMatch(OUTSIDE);
    expect(run('us-il', text, 'Section 99 of the Act', 'Use of artificial intelligence.')[0]).toMatch(OUTSIDE);
    // a Compiled Statutes page kept beside the public act is one block and is never reached by a section citation
    expect(ids('us-il', text, 'il-ilcs-2-102.txt')).toEqual(['doc']);
  });

  it('us-ilcs: the sections of one act in the Illinois Compiled Statutes', () => {
    const text = ['Header.', '740 ILCS 14/15', '(740 ILCS 14/15)', 'Sec. 15. Retention; collection; disclosure; destruction.', '(c) No private entity may sell a biometric identifier.', '(Source: P.A. 95-994, eff. 10-3-08.)',
      '740 ILCS 14/20', '(740 ILCS 14/20)', 'Sec. 20. Right of action.', '(a) Any person aggrieved by a violation of this Act shall have a right of action.', 'Sec. 99. Effective date. This Act takes effect upon becoming law.'].join('\n');
    expect(ids('us-ilcs', text)).toEqual(['front', 'sec:15', 'sec:20', 'sec:99']);
    expect(citedSpans('us-ilcs', '740 ILCS 14/15(b), (a), (e); 14/25(e)', [])).toEqual(['sec:15', 'sec:25']);
    expect(run('us-ilcs', text, '740 ILCS 14/20(a)', 'Any person aggrieved by a violation of this Act shall have a right of action.')).toEqual([]);
    expect(run('us-ilcs', text, '740 ILCS 14/99', 'This Act takes effect upon becoming law.')).toEqual([]);
    expect(run('us-ilcs', text, '740 ILCS 14/15(c)', 'Any person aggrieved by a violation of this Act shall have a right of action.')[0]).toMatch(OUTSIDE);
    expect(run('us-ilcs', text, '740 ILCS 14/35', 'x')[0]).toMatch(/none of the cited parts/);
  });

  it('us-nyc: a local law, the rules made under it, and a saved official page', () => {
    const law = ['LOCAL LAWS', 'Section 1. Chapter 5 of title 20 is amended by adding a new subchapter 25:', '§ 20-870 Definitions. For the purposes of this subchapter:', 'Bias audit. The term “bias audit” means an impartial evaluation.',
      '§ 20-871 Requirements for automated employment decision tools. a. In the city, it shall be unlawful', 'as defined by § 20-870 of the Code, a line that is not a heading', '§ 20-872 Penalties. a. Any person that violates is liable for a civil penalty.', '§ 2. This local law takes effect on January 1, 2023.'].join('\n');
    expect(ids('us-nyc', law)).toEqual(['front', 'act:1', 'sec:20-870', 'sec:20-871', 'sec:20-872', 'act:2']);
    const rule = ['Notice of Adoption of Final Rule', 'Pursuant to the authority vested in the Commissioner', 'Section 1. Chapter 5 of Title 6 is amended to add Subchapter T:', '§ 5-300. Definitions.', 'Test data. “Test data” means data used to conduct a bias audit.',
      '§ 5-301 Bias Audit.', '(a) An employer may not use an AEDT if more than one year has passed.', '§ 5-304 Notice to Candidates and Employees.', '(d) To comply with § 20-871(b)(3) of the Code, an employer must:'].join('\n');
    expect(ids('us-nyc', rule)).toEqual(['front', 'act:1', 'sec:5-300', 'sec:5-301', 'sec:5-304']);
    expect(citedSpans('us-nyc', 'Admin. Code § 20-871(b)(1); § 20-874', [])).toEqual(['sec:20-871', 'sec:20-874']);
    expect(citedSpans('us-nyc', '6 RCNY § 5-300; § 5-301(a)', [])).toEqual(['sec:5-300', 'sec:5-301']);
    expect(run('us-nyc', law, 'Admin. Code § 20-872(a)', 'is liable for a civil penalty')).toEqual([]);
    expect(run('us-nyc', law, 'Section 2 of the Local Law', 'This local law takes effect on January 1, 2023.')).toEqual([]);
    expect(run('us-nyc', rule, '6 RCNY § 5-301(a)', 'An employer may not use an AEDT if more than one year has passed.')).toEqual([]);
    expect(run('us-nyc', rule, 'Notice of Adoption, preamble', 'Pursuant to the authority vested in the Commissioner')).toEqual([]);
    expect(run('us-nyc', 'DCWP will begin enforcement of this law and rule on July 5, 2023.', 'DCWP page (official note)', 'DCWP will begin enforcement of this law and rule on July 5, 2023.', 'nyc-dcwp-page.txt')).toEqual([]);
    expect(run('us-nyc', law, 'Admin. Code § 20-870', 'is liable for a civil penalty')[0]).toMatch(OUTSIDE);
    expect(run('us-nyc', rule, '6 RCNY § 5-300', 'An employer may not use an AEDT if more than one year has passed.')[0]).toMatch(OUTSIDE);
    expect(run('us-nyc', rule, 'DCWP page (official note)', 'An employer may not use an AEDT')[0]).toMatch(/none of the cited parts/);
  });

  it('us-wa: the sections of a Washington session law', () => {
    const text = ['CERTIFICATION OF ENROLLMENT', 'EFFECTIVE DATE: January 1, 2027', '   NEW SECTION. Sec. 2. The definitions in this section apply.', '(4) "Operator" means any person that makes available an AI companion chatbot for users in this state.',
      'NEW SECTION. Sec. 3. (1) An operator must provide a clear and conspicuous disclosure.', '    NEW SECTION. Sec. 9. This act takes effect January 1, 2027.'].join('\n');
    expect(ids('us-wa', text)).toEqual(['front', 'sec:2', 'sec:3', 'sec:9']);
    expect(citedSpans('us-wa', 'Sec. 3(1), (2); Sec. 4(1)(a), (2)', [])).toEqual(['sec:3', 'sec:4']);
    expect(run('us-wa', text, 'Sec. 3(1)', 'An operator must provide a clear and conspicuous disclosure.')).toEqual([]);
    expect(run('us-wa', text, 'Sec. 9', 'This act takes effect January 1, 2027.')).toEqual([]);
    expect(run('us-wa', text, 'Sec. 2(4)', 'An operator must provide a clear and conspicuous disclosure.')[0]).toMatch(OUTSIDE);
  });

  it('pe: a Peruvian supreme decree, the regulation it approves and their final provisions', () => {
    const text = ['DECRETO SUPREMO', 'Nº 115-2025-PCM', 'DECRETA:', 'Artículo 1.- Aprobación de Reglamento', 'Aprobar el Reglamento de la Ley.', 'DISPOSICIÓN COMPLEMENTARIA FINAL', 'ÚNICA. Vigencia', 'El presente Decreto Supremo entra en vigencia a partir de los noventa días hábiles.',
      'DISPOSICIÓN COMPLEMENTARIA', 'DEROGATORIA', 'ÚNICA. Derogación de la Resolución Ministerial', 'Se deroga la Resolución.', 'REGLAMENTO DE LA LEY N° 31814', 'TÍTULO I', 'Artículo 1. Objeto', 'El presente Reglamento tiene por objeto establecer disposiciones.',
      'Artículo 23. Uso indebido de la IA', '23.1 Un sistema basado en IA, se considera de uso indebido.', 'CAPÍTULO II. OBLIGACIONES', 'Artículo', '31.', 'Obligaciones', 'generales del desarrollador: mantener un registro actualizado.',
      'DISPOSICIONES COMPLEMENTARIAS FINALES', 'PRIMERA. Cronograma de implementación', 'Se implementan de forma gradual.', 'SEGUNDA. Normas complementarias', 'La SGTD dicta las normas.'].join('\n');
    expect(ids('pe', text)).toEqual(['front', 'ds:1', 'dcf-heading', 'ds:dcf:1', 'ddr-heading', 'ds:ddr:1', 'heading', 'chapter', 'art:1', 'art:23', 'chapter', 'art:31', 'dcf-heading', 'dcf:1', 'dcf:2']);
    expect(citedSpans('pe', 'Regulation, Article 30; Article 32', [])).toEqual(['art:30', 'art:32']);
    expect(citedSpans('pe', 'Regulation, First Final Complementary Provision; Supreme Decree, Sole Final Complementary Provision', [])).toEqual(['dcf:1', 'ds:dcf:1']);
    expect(run('pe', text, 'Regulation, Article 23', 'Un sistema basado en IA, se considera de uso indebido.')).toEqual([]);
    expect(run('pe', text, 'Regulation, Article 31', 'mantener un registro actualizado')).toEqual([]); // the heading broken over two lines still opens Article 31
    expect(run('pe', text, 'Supreme Decree, Sole Final Complementary Provision', 'entra en vigencia a partir de los noventa días hábiles')).toEqual([]);
    expect(run('pe', text, 'Regulation, First Final Complementary Provision', 'Se implementan de forma gradual.')).toEqual([]);
    // Article 1 of the decree is not Article 1 of the regulation; the repeal provision is not the final provision
    expect(run('pe', text, 'Regulation, Article 1', 'Aprobar el Reglamento de la Ley.')[0]).toMatch(OUTSIDE);
    expect(run('pe', text, 'Supreme Decree, Article 1', 'El presente Reglamento tiene por objeto establecer disposiciones.')[0]).toMatch(OUTSIDE);
    expect(run('pe', text, 'Supreme Decree, Sole Final Complementary Provision', 'Se deroga la Resolución.')[0]).toMatch(OUTSIDE);
    // a law without an approving decree: "Artículo único" of the preliminary title and the sole final provision
    const law = ['LEY Nº 31814', 'TÍTULO PRELIMINAR', 'Artículo único. Principios', 'Se promueve un enfoque basado en riesgos.', 'Artículo 4. Autoridad Nacional', 'La Presidencia del Consejo de Ministros es la autoridad.', 'DISPOSICIÓN', 'COMPLEMENTARIA FINAL', 'ÚNICA. Aprobación del reglamento', 'El Poder Ejecutivo aprueba el reglamento.'].join('\n');
    expect(ids('pe', law)).toEqual(['front', 'chapter', 'art:unico', 'art:4', 'dcf-heading', 'dcf:1']);
    expect(run('pe', law, 'Preliminary Title, Sole Article', 'Se promueve un enfoque basado en riesgos.')).toEqual([]);
    expect(run('pe', law, 'Sole Final Complementary Provision', 'El Poder Ejecutivo aprueba el reglamento.')).toEqual([]);
  });

  it('in: the rules of an Indian statutory instrument as consolidated by the Ministry, and its FAQ', () => {
    const text = ['The Information Technology Rules, 2021', '1. Short Title and Commencement.—(1) These rules may be called the Rules.', '2. Definitions.—(1) In these rules,—', '[(wa) ‘synthetically generated information’ means audio, visual or audio-visual information.',
      'Ins. by G.S.R. 120(E), dated 10.02.2026.', 'PART II', '3. (1) Due diligence by an intermediary: An intermediary shall observe the following:', '[(3) Due diligence in relation to synthetically generated information: it shall ensure that every such information is prominently labelled.',
      '[3A. Appeal to Grievance Appellate Committee(s).—(1) The Central Government shall establish Committees.', '4. Additional due diligence to be observed by significant social media intermediary.—(1) In addition', '7. Non-observance of Rules.—Where an intermediary fails to observe these rules'].join('\n');
    expect(ids('in', text)).toEqual(['front', 'rule:1', 'rule:2', 'chapter', 'rule:3', 'rule:3A', 'rule:4', 'rule:7']);
    expect(citedSpans('in', 'Rule 3(3)(a)(ii), (b); Rule 4(1A)', [])).toEqual(['rule:3', 'rule:4']);
    expect(citedSpans('in', 'Rule 3A(3)', [])).toEqual(['rule:3A']);
    expect(run('in', text, 'Rule 3(3)(a)(ii)', 'every such information is prominently labelled')).toEqual([]);
    expect(run('in', text, 'Rule 2(1)(wa)', '‘synthetically generated information’ means audio, visual or audio-visual information')).toEqual([]);
    expect(run('in', text, 'Rule 4(1A)', 'every such information is prominently labelled')[0]).toMatch(OUTSIDE);
    expect(run('in', text, 'Rule 3(1)', 'The Central Government shall establish Committees.')[0]).toMatch(OUTSIDE); // rule 3A is not rule 3
    expect(run('in', 'The Amendment Rules, 2026 shall come into force on 20th February, 2026.', 'MeitY FAQ (official explanatory document)', 'Amendment Rules, 2026 shall come into force on 20th February, 2026.', 'in-meity-faq-page.txt')).toEqual([]);
    // the Gazette notification saved as an official page: its own "rule 1(2)" is not rule 1 of the consolidated Rules
    expect(run('in', 'They shall come into force on the 20 th day of February, 2026.', 'Amendment Rules, 2026 (G.S.R. 120(E)), rule 1(2): Gazette of India notification (official page saved)', 'They shall come into force on the 20 th day of February, 2026.', 'in-gsr120-gazette-page.txt')).toEqual([]);
    expect(run('in', text, 'Amendment Rules, 2026 (G.S.R. 120(E)), rule 1(2): Gazette of India notification (official page saved)', 'These rules may be called the Rules.')[0]).toMatch(/none of the cited parts/);
  });

  it('sv: the articles of a Salvadoran legislative decree, with articles added by a reform', () => {
    const text = ['DECRETO N.° 234', 'CAPÍTULO I', 'Objeto', 'Art. 1.- La presente ley tiene por objeto contribuir al avance tecnológico.', 'Art. 8.- La Agencia tendrá las atribuciones siguientes:', 'Art. 8-A.- Para el cumplimiento de sus atribuciones, el patrimonio de la ANIA estará constituido por:',
      'Art. 18.- Cuando se utilice la IA comercialmente, se estará en la obligación de informar al usuario.', 'REFORMAS:', '(1) Decreto Legislativo No. 363.'].join('\n');
    expect(ids('sv', text)).toEqual(['front', 'chapter', 'art:1', 'art:8', 'art:8-A', 'art:18', 'reforms']);
    expect(citedSpans('sv', 'Art. 18; Art. 8-A', [])).toEqual(['art:18', 'art:8-A']);
    expect(run('sv', text, 'Art. 18', 'se estará en la obligación de informar al usuario')).toEqual([]);
    expect(run('sv', text, 'Art. 8', 'el patrimonio de la ANIA estará constituido por')[0]).toMatch(OUTSIDE);
  });

  it('the styles of releases 1 and 2 are cut and read as before', () => {
    expect(citedSpans('eu', 'Article 113 (as amended 2026); Article 111', [])).toEqual(['art:113', 'art:111']);
    expect(citedSpans('us-ca-code', 'Bus. & Prof. Code § 22757.3(a)(1)(F); § 22757.3.1(c)', [])).toEqual(['sec:22757.3', 'sec:22757.3.1']);
    expect(citedSpans('us-ny', 'Gen. Bus. Law § 1420(2); see also (6), (9)', [])).toEqual(['sec:1420']);
    expect(ids('eu', ['Preamble', 'Article 1', 'Subject matter', 'ANNEX I', 'List'].join('\n'))).toEqual(['front', 'art:1', 'annex:I']);
    // a file called "…page…" is one block only for the styles that say so (release 2: us-ccr; release 3: its seven)
    expect(ids('cn', '第一条 为了规范。', 'some-page.txt')).toEqual(['front', 'art:1']);
    expect(releaseQuoteProblems(R2)).toEqual([]);
  });
});

describe('release 3 beside releases 1 and 2', () => {
  it('has ten laws of 31 cells, each with a text style, saved texts that exist and a scope type', () => {
    expect(R3.release).toBe('release-3');
    expect(R3.codebook_version).toBe(3);
    const byKey = new Map(CURRENT_CODEBOOK.provisions.map((p) => [p.key, p]));
    expect(R3.laws.length).toBe(10);
    for (const L of R3.laws) {
      expect(L.cells.length, L.law.key).toBe(31);
      expect(new Set(L.cells.map((c) => c.provision)).size, L.law.key).toBe(31);
      expect(L.law.text_style && L.law.texts?.length, L.law.key).toBeTruthy();
      expect(['ai_specific', 'general_law_ai_relevant'], L.law.key).toContain(L.law.scope_type);
      for (const f of [...(L.law.texts ?? []), ...(L.law.other_texts ?? [])]) expect(fs.existsSync(new URL(`texts/${f}`, DATA)), f).toBe(true);
      for (const c of L.cells) {
        expect(cellProblems({ value: c.value, structured: c.structured ?? {}, articles: c.articles, quote: c.quote, quote_language: c.quote ? L.law.language : null, quote_translation: c.translation,
          source_url: L.law.source_url, coded_on: R3.coded_on, coder: R3.coder, note: c.note }, byKey.get(c.provision)!), `${L.law.key}/${c.provision}`).toEqual([]);
        if (c.value === 'present' || c.value === 'partial') expect(Boolean(c.articles && c.quote), `${L.law.key}/${c.provision}`).toBe(true);
        if (c.quote && L.law.language !== 'en') expect(Boolean(c.translation), `${L.law.key}/${c.provision}`).toBe(true);
      }
    }
    // the two general laws carry the flag and say so in every note; no AI-specific law carries it
    const general = R3.laws.filter((L) => L.law.scope_type === 'general_law_ai_relevant');
    expect(general.map((L) => L.law.key).sort()).toEqual(['eu-gdpr', 'us-il-bipa']);
    for (const L of general) for (const c of L.cells) expect(c.note ?? '', `${L.law.key}/${c.provision}`).toMatch(/^General law, not AI-specific: /);
  });

  it('a lowest penalty amount is recorded only where the text states a minimum', () => {
    const withMin = R3.laws.flatMap((L) => L.cells.filter((c) => c.provision === 'penalties' && (c.structured as { min_amount?: unknown } | undefined)?.min_amount != null).map(() => L.law.key));
    expect(withMin).toEqual(['us-nyc-ll144']); // "not less than $500 nor more than $1,500"
  });

  it('every quotation sits inside the cited article, section or rule of the saved official text', () => {
    expect(R3.laws.flatMap((L) => L.cells).filter((c) => c.quote).length).toBe(143);
    expect(releaseQuoteProblems(R3)).toEqual([]);
  });

  it('the check has teeth on the release: a cell given its neighbour’s citation mostly fails', () => {
    const shifted: Release = { ...R3, laws: R3.laws.map((L) => { const q = L.cells.filter((c) => c.quote); return { ...L, cells: q.map((c, i) => ({ ...c, articles: q[(i + 1) % q.length]!.articles })) }; }) };
    expect(releaseQuoteProblems(shifted).length).toBeGreaterThan(143 / 2);
  });
});
