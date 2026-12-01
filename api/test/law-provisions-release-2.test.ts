// AI Law Provision Matrix, release 2 (docs/LAW-PROVISION-MATRIX.md): the six text styles added to the quotation check,
// the release file beside release 1, and the import job's choice of release file. No database is used here: nothing is
// imported and nothing is approved.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkLawQuotes, citedSpans, segment, type TextStyle } from '../src/modules/datasets/law-provisions/quote-check.js';
import { cellProblems, releaseQuoteProblems, type Release } from '../src/modules/datasets/law-provisions/store.js';
import { CURRENT_CODEBOOK } from '../src/modules/datasets/law-provisions/codebook.js';
import { readRelease, releaseFile } from '../src/jobs/law-provisions-import.js';

const DATA = new URL('../data/law-provisions/', import.meta.url);
const R2 = JSON.parse(fs.readFileSync(new URL('release-2.json', DATA), 'utf8')) as Release & { laws: { law: { other_texts?: string[] } }[] };

/** Runs the check for one cell against one small text. */
function run(style: TextStyle, text: string, articles: string, quote: string, file = 't.txt'): string[] {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aipolicy-lpm-styles-'));
  fs.writeFileSync(path.join(dir, file), text);
  return checkLawQuotes({ key: 'k', style, files: [file] }, [{ provision: 'p', articles, quote }], dir).map((x) => x.problem);
}
const ids = (style: TextStyle, text: string, file = '') => segment(style, text, file).map((s) => s.id);

describe('the six text styles of release 2', () => {
  it('us-ca-code: code sections in force with their history notes, and sections of the bill', () => {
    const text = ['Header line.', '22757.3.', '(a) A covered provider shall include a latent disclosure.', '(Amended by Stats. 2026, Ch. 861.)', '22757.3.1.', '(a) A large online platform shall detect provenance data.',
      '22757.6.', 'This chapter shall become operative on August 2, 2026.', 'SEC. 2.', 'The provisions of this act are severable.'].join('\n');
    expect(ids('us-ca-code', text)).toEqual(['front', 'sec:22757.3', 'sec:22757.3.1', 'sec:22757.6', 'act:2']);
    expect(citedSpans('us-ca-code', 'Bus. & Prof. Code § 22757.3(a)(1)(F); § 22757.3.1(c)', [])).toEqual(['sec:22757.3', 'sec:22757.3.1']);
    expect(run('us-ca-code', text, 'Bus. & Prof. Code § 22757.3(a)', 'a covered provider shall include a latent disclosure')).toEqual([]);
    expect(run('us-ca-code', text, 'California Code history note to Bus. & Prof. Code § 22757.3', 'Amended by Stats. 2026, Ch. 861.')).toEqual([]);
    expect(run('us-ca-code', text, 'Sec. 2 of the Act', 'The provisions of this act are severable.')).toEqual([]);
    // the quotation of § 22757.3.1 is not accepted under § 22757.3, and the other way round
    expect(run('us-ca-code', text, 'Bus. & Prof. Code § 22757.3(a)', 'A large online platform shall detect provenance data.')[0]).toMatch(/does not occur inside the cited part/);
    expect(run('us-ca-code', text, 'Bus. & Prof. Code § 22757.9', 'x')[0]).toMatch(/none of the cited parts/);
  });

  it('us-ccr: sections of the California Code of Regulations, the title page, and a saved official page', () => {
    const text = ['TITLE 11. LAW', 'Effective 1/1/2026', 'ARTICLE 1. GENERAL PROVISIONS', '§ 7000. Title and Scope.', '(b) A violation of these regulations shall constitute a violation of the CCPA.',
      'ARTICLE 11. AUTOMATED DECISIONMAKING TECHNOLOGY', '§ 7200. When a Business’s Use of ADMT is Subject to This Article.', '(a) A business that uses ADMT must comply.', '§ 7220. Pre-use Notice Requirements.', '(a) A business must provide a Pre-use Notice.'].join('\n');
    expect(ids('us-ccr', text)).toEqual(['front', 'chapter', 'sec:7000', 'chapter', 'sec:7200', 'sec:7220']);
    expect(citedSpans('us-ccr', 'Cal. Code Regs. tit. 11, § 7200(b); § 7220(a)', [])).toEqual(['sec:7200', 'sec:7220']); // "tit. 11" is not a section
    expect(run('us-ccr', text, 'Cal. Code Regs. tit. 11, § 7220(a)', 'A business must provide a Pre-use Notice.')).toEqual([]);
    expect(run('us-ccr', text, 'Published regulations, title page (effective-date line)', 'Effective 1/1/2026')).toEqual([]);
    expect(run('us-ccr', text, 'Cal. Code Regs. tit. 11, § 7200(a)', 'A business must provide a Pre-use Notice.')[0]).toMatch(/does not occur inside the cited part/);
    expect(run('us-ccr', text, 'Published regulations, title page (effective-date line)', 'A business must provide a Pre-use Notice.')[0]).toMatch(/does not occur inside the cited part/);
    expect(run('us-ccr', 'Effective Date: January 1, 2026', 'Agency rulemaking page (effective-date line)', 'Effective Date: January 1, 2026', 'agency-page.txt')).toEqual([]);
  });

  it('us-ny: sections of the consolidated law and of the act, as printed in the bill', () => {
    const text = ['STATE OF NEW YORK', 'Section 1. Legislative findings and intent.', '§ 2. Article 44-B is REPEALED and a new article 44-B is added to read as follows:', 'ARTICLE 44-B',
      '§ 1420. Definitions. As used in this article:', '2. "Artificial intelligence model" means an engineered system.', '§ 1425. Scope. This article shall only apply to frontier models operat-ing in New York state.',
      '§ 3. Section 3 of a chapter of the laws of 2025 is amended to read as follows:', '§ 3. This act shall take effect January 1, 2027.'].join('\n');
    expect(ids('us-ny', text)).toEqual(['front', 'act:1', 'act:2', 'chapter', 'sec:1420', 'sec:1425', 'act:3', 'act:3']);
    expect(run('us-ny', text, 'Gen. Bus. Law § 1420(2); see also (6), (9)', '"Artificial intelligence model" means an engineered system.')).toEqual([]);
    // a word split by a line-end hyphen in the print still matches (punctuation is not compared)
    expect(run('us-ny', text, 'Gen. Bus. Law § 1425', 'frontier models operating in New York state')).toEqual([]);
    expect(run('us-ny', text, 'Sec. 3 of the Act (Laws of 2025, ch. 699, as amended by Laws of 2026, ch. 96, sec. 3)', 'This act shall take effect January 1, 2027.')).toEqual([]);
    expect(run('us-ny', text, 'Gen. Bus. Law § 1425', 'This act shall take effect January 1, 2027.')[0]).toMatch(/does not occur inside the cited part/);
  });

  it('kr-decree: articles, "의" articles and the addenda of presidential decrees', () => {
    const text = ['제1장 총칙', '제1조(목적) 이 영은 법에서 위임된 사항을 규정한다.', '제1조의2(인공지능취약계층의 범위) 취약계층이란 다음 각 호의 사람을 말한다.', '제24조(인공지능 안전성 확보 의무) 누적 연산량이 10의 26승 이상일 것',
      ' 부      칙 <대통령령 제36053호, 2026. 1. 21.>', '제1조(시행일) 이 영은 2026년 1월 22일부터 시행한다.', ' 부      칙 <대통령령 제36506호, 2026. 7. 20.>', '이 영은 2026년 7월 21일부터 시행한다.', '[별표 2] 과태료의 부과기준'].join('\n');
    expect(ids('kr-decree', text)).toEqual(['front', 'chapter', 'art:1', 'art:1-2', 'art:24', 'add36053', 'add36053:art:1', 'add36506', 'annex', 'add36053:all', 'add36506:all']);
    expect(run('kr-decree', text, 'Article 24(1), (2)', '누적 연산량이 10의 26승 이상일 것')).toEqual([]);
    expect(run('kr-decree', text, 'Addenda (Presidential Decree No. 36053), Article 1', '이 영은 2026년 1월 22일부터 시행한다.')).toEqual([]);
    expect(run('kr-decree', text, 'Addenda (Presidential Decree No. 36506)', '이 영은 2026년 7월 21일부터 시행한다.')).toEqual([]);
    // the entry-into-force article of the addenda is not Article 1 of the decree
    expect(run('kr-decree', text, 'Article 1', '이 영은 2026년 1월 22일부터 시행한다.')[0]).toMatch(/does not occur inside the cited part/);
    expect(run('kr-decree', text, 'Addenda (Presidential Decree No. 36506)', '이 영은 2026년 1월 22일부터 시행한다.')[0]).toMatch(/does not occur inside the cited part/);
  });

  it('it: articles of an Italian act as exported by Normattiva, with the database header', () => {
    const text = ['LEGGE', 'Entrata in vigore del provvedimento: 10/10/2025', 'Capo I', "Principi e finalita'", 'Art. 1.', "Finalita' e ambito di applicazione", 'La presente legge reca principi.',
      'Art. 10.', '«Art. 12-bis (Intelligenza artificiale nel settore sanitario). - 1. Testo inserito in un altro atto.', 'Art. 20.', "L'ACN e' responsabile per la vigilanza."].join('\n');
    // an article of another act quoted inside Art. 10 ("«Art. 12-bis (…") does not start a new span
    expect(ids('it', text)).toEqual(['front', 'chapter', 'art:1', 'art:10', 'art:20']);
    expect(run('it', text, 'Art. 20(1), (2), (4)', "l'ACN e' responsabile per la vigilanza")).toEqual([]);
    expect(run('it', text, 'Normattiva header (entry-into-force line)', 'Entrata in vigore del provvedimento: 10/10/2025')).toEqual([]);
    expect(run('it', text, 'Art. 10(1)', 'Testo inserito in un altro atto.')).toEqual([]);
    expect(run('it', text, 'Art. 1(1)', "l'ACN e' responsabile per la vigilanza")[0]).toMatch(/does not occur inside the cited part/);
  });

  it('tw: articles of Taiwan’s Laws & Regulations Database, with the promulgation line', () => {
    const text = ['公布日期：', '民國 115 年 01 月 14 日', '第 1 條', '為建設智慧國家，特制定本法。', '第 19 條', '政府使用人工智慧執行業務或提供服務，應進行風險評估。', '第 20 條', '本法自公布之日起施行。', ':::', '最新訊息'].join('\n');
    expect(ids('tw', text)).toEqual(['front', 'art:1', 'art:19', 'art:20', 'tail']);
    expect(run('tw', text, 'Article 19(1)', '政府使用人工智慧執行業務或提供服務，應進行風險評估。')).toEqual([]);
    expect(run('tw', text, 'Article 20; promulgation date line of the Laws & Regulations Database', '民國 115 年 01 月 14 日')).toEqual([]);
    expect(run('tw', text, 'Article 20', '政府使用人工智慧執行業務或提供服務，應進行風險評估。')[0]).toMatch(/does not occur inside the cited part/);
  });

  it('the styles of release 1 read their citations as before', () => {
    expect(citedSpans('eu', 'Article 113 (as amended 2026); Article 111', [])).toEqual(['art:113', 'art:111']);
    expect(citedSpans('cn', 'Articles 16, 17', [])).toEqual(['art:16', 'art:17']);
    expect(citedSpans('us-ca', 'Bus. & Prof. Code § 22757.12(c)(1), (f)(2)', [])).toEqual(['sec:22757.12']);
    expect(citedSpans('us-tx', 'Sec. 7 of the Act (Government Code § 2054.0965(b)(2), as amended)', []).includes('act:7')).toBe(true);
  });
});

describe('release 2 beside release 1', () => {
  it('has eleven laws of 31 cells, each with a text style and saved texts that exist', () => {
    expect(R2.release).toBe('release-2');
    expect(R2.codebook_version).toBe(3);   // coded under version 3 (version "3.1", stored as 4, came after it)
    const byKey = new Map(CURRENT_CODEBOOK.provisions.map((p) => [p.key, p]));
    expect(R2.laws.length).toBe(11);
    for (const L of R2.laws) {
      expect(L.cells.length, L.law.key).toBe(31);
      expect(new Set(L.cells.map((c) => c.provision)).size, L.law.key).toBe(31);
      expect(L.law.text_style && L.law.texts?.length, L.law.key).toBeTruthy();
      for (const f of [...(L.law.texts ?? []), ...(L.law.other_texts ?? [])]) expect(fs.existsSync(new URL(`texts/${f}`, DATA)), f).toBe(true);
      // every "present" or "partly" cell has its article and its quotation; a quotation in another language has a working translation
      for (const c of L.cells) {
        expect(cellProblems({ value: c.value, structured: c.structured ?? {}, articles: c.articles, quote: c.quote, quote_language: c.quote ? L.law.language : null, quote_translation: c.translation,
          source_url: L.law.source_url, coded_on: R2.coded_on, coder: R2.coder, note: c.note }, byKey.get(c.provision)!), `${L.law.key}/${c.provision}`).toEqual([]);
        if (c.value === 'present' || c.value === 'partial') expect(Boolean(c.articles && c.quote), `${L.law.key}/${c.provision}`).toBe(true);
        if (c.quote && L.law.language !== 'en') expect(Boolean(c.translation), `${L.law.key}/${c.provision}`).toBe(true);
      }
    }
  });

  it('every quotation sits inside the cited article of the saved official text', () => {
    expect(R2.laws.flatMap((L) => L.cells).filter((c) => c.quote).length).toBeGreaterThan(150);
    expect(releaseQuoteProblems(R2)).toEqual([]);
  });

  it('the check has teeth on the release: a cell given its neighbour’s citation mostly fails', () => {
    const shifted: Release = { ...R2, laws: R2.laws.map((L) => { const q = L.cells.filter((c) => c.quote); return { ...L, cells: q.map((c, i) => ({ ...c, articles: q[(i + 1) % q.length]!.articles })) }; }) };
    const quoted = R2.laws.flatMap((L) => L.cells).filter((c) => c.quote).length;
    expect(releaseQuoteProblems(shifted).length).toBeGreaterThan(quoted / 2);
  });
});

describe('the import job chooses its release file', () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aipolicy-lpm-data-'));
  fs.writeFileSync(path.join(dataDir, 'release-1.json'), JSON.stringify({ release: 'release-1', codebook_version: 2, coded_on: '2026-12-01', coder: 'c', laws: [] }));
  fs.writeFileSync(path.join(dataDir, 'release-2.json'), JSON.stringify({ release: 'release-2', codebook_version: 3, coded_on: '2026-12-01', coder: 'c', laws: [] }));
  fs.writeFileSync(path.join(dataDir, 'notes.json'), JSON.stringify({ hello: 'world' }));

  it('release 1 by default, a file name in the data folder, or a path', () => {
    expect(releaseFile(undefined, dataDir)).toBe(path.join(dataDir, 'release-1.json'));
    expect(releaseFile('release-2.json', dataDir)).toBe(path.join(dataDir, 'release-2.json'));
    const elsewhere = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'aipolicy-lpm-patch-')), 'release-1-v3-patch.json');
    fs.writeFileSync(elsewhere, JSON.stringify({ release: 'release-1-v3-patch', codebook_version: 3, coded_on: '2026-12-01', coder: 'c', laws: [] }));
    expect(releaseFile(elsewhere, dataDir)).toBe(elsewhere);
    expect(readRelease(releaseFile(elsewhere, dataDir)).release).toBe('release-1-v3-patch');
    expect(readRelease(releaseFile('release-2.json', dataDir)).codebook_version).toBe(3);
  });

  it('refuses a missing file and a file that is not a release', () => {
    expect(() => releaseFile('release-9.json', dataDir)).toThrow(/release file not found/);
    expect(() => readRelease(path.join(dataDir, 'notes.json'))).toThrow(/not a release file/);
  });

  it('the real data folder holds both releases', () => {
    expect(readRelease(releaseFile(undefined)).release).toBe('release-1');
    expect(readRelease(releaseFile('release-2.json')).release).toBe('release-2');
  });
});
