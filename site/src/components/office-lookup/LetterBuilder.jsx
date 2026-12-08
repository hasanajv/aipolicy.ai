// The letter to ask an office for information (Monday prompt of 7 Dec 2026, Phase 9 A.3). Built ONLY in this browser
// from a checked template (lib/office-letter.js): what the reader types stays in this page; it is never sent anywhere
// and never stored. The reader copies or prints it. api/test/office-lookup.test.ts checks that this file makes no request.
import { useState } from 'preact/hooks';
import { assembleLetter, letterLanguages } from '../../lib/office-letter.js';
import T from '../../content/office-lookup.json';

const L = T.letter;
const fill = (t, o) => String(t).replace(/\{(\w+)\}/g, (_, k) => String(o[k] ?? ''));
const LANG = (code) => { try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code; } catch { return code; } };

export default function LetterBuilder({ template, office }) {
  const langs = letterLanguages(template);
  const [lang, setLang] = useState(langs[0]?.lang ?? 'en');
  const [v, setV] = useState({ name: '', address: '', office_address: '', reference: '' });
  const [copied, setCopied] = useState(false);
  const date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const letter = assembleLetter(template, lang, { ...v, office, date });
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.currentTarget.value }));
  const copy = async () => { try { await navigator.clipboard.writeText(letter?.text ?? ''); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the reader can select the text */ } };
  const id = `ofl-letter-${template.id}`;
  // prints only this letter (office-lookup.css hides the rest while the class is set)
  const printLetter = () => {
    const el = document.getElementById(id), root = document.documentElement;
    el?.classList.add('is-printing'); root.classList.add('ofl-printing');
    window.print();
    el?.classList.remove('is-printing'); root.classList.remove('ofl-printing');
  };
  return (
    <div class="ofl-letter">
      <p class="ofl-small">{L.privacy}</p>
      <div class="ofl-letter__fields">
        <label>{L.name}<input autocomplete="off" value={v.name} onInput={set('name')} /></label>
        <label>{L.address}<textarea rows={2} autocomplete="off" value={v.address} onInput={set('address')} /></label>
        <label>{L.officeAddress}<textarea rows={2} autocomplete="off" value={v.office_address} onInput={set('office_address')} /></label>
        <label>{L.reference}<input autocomplete="off" value={v.reference} onInput={set('reference')} /></label>
        {langs.length > 1 && <label>{L.language}
          <select value={lang} onChange={(e) => setLang(e.currentTarget.value)}>
            {langs.map((l) => <option value={l.lang}>{LANG(l.lang)}{l.official ? '' : ` (${L.readingAid})`}</option>)}
          </select></label>}
      </div>
      {letter && <>
        <p class={letter.official ? 'ofl-tag' : 'ofl-tag ofl-tag--aid'}>{letter.official ? L.official : L.readingAid}</p>
        <pre id={id} class="ofl-letter__text" tabindex="0" aria-label={L.title}>{letter.text}</pre>
        <div class="ofl-letter__actions">
          <button type="button" class="hb-btn" onClick={copy}>{copied ? L.copied : L.copy}</button>
          <button type="button" class="hb-btn hb-btn--ghost" onClick={printLetter}>{L.print}</button>
        </div>
        <details class="ofl-more">
          <summary>{L.basis}</summary>
          <ol class="ofl-basis">{letter.sentences.filter((s) => s.basis).map((s) => (
            <li><span>{s.text.split('\n')[0]}</span> <span class="ofl-small">{s.basis.law}, {s.basis.article}{s.basis.quote ? <>: <q>{s.basis.quote}</q></> : null}</span></li>
          ))}</ol>
        </details>
      </>}
      <p class="ofl-small">{fill(L.checked, { law: template.law, articles: template.articles, version: template.version_date, date: template.checked_on ?? '' })} {L.notAdvice}</p>
    </div>
  );
}
