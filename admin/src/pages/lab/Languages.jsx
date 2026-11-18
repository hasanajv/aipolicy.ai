// One questionnaire in several languages: the languages panel (complete? reviewed? offered?) and the translation
// editor used by the language switcher on the Protocol and Design tabs. Translations never change what is stored:
// answers are the same codes in every language, and each answer records the language it was given in.
import { useState, useEffect } from 'preact/hooks';
import { api, useLoad, Loading, Button, Icon, toast, errText, fmtDate } from '../../ui.jsx';
import { ISO_639_1, textDirection } from '../../../../api/src/experiments/languages.ts';

const rtl = (code) => (textDirection(code) === 'rtl' ? 'rtl' : undefined);

/** Adds any ISO 639-1 language to the study (it starts empty and switched off). */
function AddLanguage({ e, reload }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const have = new Set((e.languages || []).map((l) => l.code));
  const c = code.trim().toLowerCase().slice(0, 2), known = ISO_639_1[c];
  const add = async () => { setBusy(true); const r = await api('POST', `/experiments/${e.id}/languages`, { code: c }); setBusy(false); if (!r.ok) return toast(r.data?.message ?? (r.data?.error === 'exists' ? 'The study already has this language.' : errText(r)), 'bad'); toast(`${known} added — translate its texts, then switch it on`); setCode(''); reload(); };
  return (
    <div class="row" style="gap:8px; align-items:flex-end">
      <label class="stack" style="gap:4px; font-size:13px; font-weight:600">Add a language (ISO 639-1 code)
        <input class="input" style="width:12em" list="iso-639-1" maxLength={40} placeholder="e.g. es, ar, pl" value={code} onInput={(x) => setCode(x.currentTarget.value.split(' ')[0])} /></label>
      <datalist id="iso-639-1">{Object.entries(ISO_639_1).filter(([k]) => !have.has(k)).map(([k, v]) => <option value={k}>{v}</option>)}</datalist>
      <Button size="sm" disabled={!known || have.has(c)} loading={busy} onClick={add}><Icon name="plus" size={14} />{known ? `Add ${known}` : 'Add'}</Button>
      <span class="muted" style="font-size:12.5px">{c && !known ? 'Not an ISO 639-1 code.' : have.has(c) ? 'Already in this study.' : 'Nothing is translated automatically: you type or paste every text.'}</span>
    </div>
  );
}

/** The respondent runner's own words (Next, Back, Submit …) in a language that has no built-in strings. Shared by every study. */
export function InterfaceEditor({ lang, onClose, me }) {
  const { data, reload } = useLoad(`/experiments/interface/${lang}`);
  const [draft, setDraft] = useState({});
  const [busy, setBusy] = useState('');
  useEffect(() => { setDraft({}); }, [data]);
  if (!data) return <div class="card"><Loading rows={6} /></div>;
  const dirty = Object.keys(draft).length, st = data.state;
  const save = async () => { setBusy('save'); const r = await api('PUT', `/experiments/interface/${lang}`, { texts: draft }); setBusy(''); if (!r.ok) return toast(errText(r), 'bad'); toast(`${data.name} interface: ${r.data.changed.length} saved`); reload(); };
  const review = async (v) => { setBusy('review'); const r = await api('POST', `/experiments/interface/${lang}/review`, { reviewed: v }); setBusy(''); if (!r.ok) return toast(r.data?.error === 'incomplete' ? 'Translate every required string first.' : errText(r), 'bad'); toast(v ? 'Marked as reviewed' : 'Review mark withdrawn'); reload(); };
  const missing = new Set(st?.missing ?? data.items.filter((i) => i.required).map((i) => i.key));
  return (
    <section class="card"><div class="card__head"><h2>Interface translation — {data.name}</h2><Button size="sm" variant="ghost" onClick={onClose}>Close</Button></div>
      <div class="card__pad stack" style="gap:12px">
        <div class="notice notice--info" style="margin:0"><Icon name="info" size={16} /><span>The runner’s own words in {data.name} (buttons, progress, messages). They are shared by every study offered in {data.name}. <strong>{missing.size ? `${missing.size} required ${missing.size === 1 ? 'string is' : 'strings are'} missing` : 'Every required string is translated'}</strong>; a study cannot offer {data.name} until they are. Optional strings that are left empty show in English. {st?.reviewed ? `Reviewed by ${st.reviewed_by}, ${fmtDate(st.reviewed_at)}.` : st ? `Review: ${st.review}.` : ''}</span></div>
        {data.items.map((i) => { const v = draft[i.key] ?? i.text; return (
          <div class={`tr-row${i.required && !v.trim() ? ' is-missing' : ''}`}>
            <div class="tr-src"><small class="muted">{i.key}{i.required ? ' · required' : ' · optional (English if empty)'}</small><span>{i.english}</span></div>
            <div class="tr-dst">{i.required && !v.trim() && <span class="tag tag--warn">missing</span>}<input class="input" lang={lang} dir={rtl(lang)} aria-label={`${i.key} in ${data.name}`} value={v} onInput={(x) => setDraft({ ...draft, [i.key]: x.currentTarget.value })} /></div>
          </div>); })}
        <div style="position:sticky; bottom:16px; z-index:20" class="card card__pad row"><span>{dirty ? `${dirty} changed.` : `Editing the ${data.name} interface.`}</span><span class="spacer" />
          {st && (st.reviewed ? <Button variant="ghost" loading={busy === 'review'} onClick={() => review(false)}>Withdraw review</Button> : <Button loading={busy === 'review'} disabled={!!st.missing.length || dirty > 0} onClick={() => review(true)}>Mark as reviewed by {me?.name}</Button>)}
          {dirty > 0 && <Button variant="ghost" onClick={() => setDraft({})}>Discard</Button>}<Button variant="primary" disabled={!dirty} loading={busy === 'save'} onClick={save}>Save</Button></div>
      </div>
    </section>
  );
}

export function LanguagesPanel({ e, me, reload, onEdit }) {
  const [busy, setBusy] = useState('');
  const [ui, setUi] = useState(null);   // the interface translation being edited
  const langs = e.languages || [];
  const others = langs.filter((l) => !l.source), offered = langs.filter((l) => l.offered);
  const post = async (code, body, ok) => { setBusy(code); const r = await api('POST', `/experiments/${e.id}/languages/${code}`, body); setBusy(''); if (!r.ok) return toast(r.data?.error === 'incomplete' ? 'Complete the translation first.' : errText(r), 'bad'); toast(ok); reload(); };
  const n = offered.length, word = ['', 'one language', 'two languages', 'three languages', 'four languages', 'five languages', 'six languages'][n] ?? `${n} languages`;
  return (
    <section class="card"><div class="card__head"><h2>Languages — one questionnaire in {word}</h2><span class="muted" style="font-size:12.5px">One study · one link · one dataset</span></div>
      <div class="card__pad stack" style="gap:12px">
        <p style="margin:0">This is <strong>one questionnaire</strong>, not {n > 1 ? n : 'several'} studies: one link, the same questions with the same codes, one set of results. On the very first screen — before the consent text — the respondent chooses the language the questions are shown in{n > 1 ? `: ${offered.map((l) => l.name).join(', ')}` : ''}. Each answer records the language it was given in; results and exports can be filtered by it. A link may carry <code class="kbd">&amp;lang=de</code> to preselect a language; the respondent can still change it on that first screen.</p>
        {!others.length ? <p class="muted" style="margin:0">This study has no translations yet. It is offered in {langs[0]?.name ?? 'its source language'} only.</p> : <div class="table-wrap" tabIndex={0} role="region" aria-label="Languages"><table class="t t--mini"><thead><tr><th>Language</th><th>Translation</th><th>Review</th><th>Interface</th><th>Offer to respondents</th><th></th></tr></thead>
          <tbody>
            {langs.filter((l) => l.source).map((l) => <tr><td><strong>{l.name}</strong></td><td>Source language · {l.total} texts</td><td class="muted">—</td><td class="muted">{l.interface?.builtIn === false ? (l.interface.complete ? 'Interface translation' : `${l.interface.missing.length} interface strings missing`) : 'Built in'}</td><td>Always offered</td><td></td></tr>)}
            {others.map((l) => <tr>
              <td><strong lang={l.code} dir={rtl(l.code)}>{l.name}</strong> <span class="muted" style="font-size:12px">{l.code}{l.dir === 'rtl' ? ' · right to left' : ''}</span></td>
              <td>{l.complete ? <span class="tag tag--ok">Complete</span> : <span class="tag tag--warn">Incomplete: {l.missing.length} of {l.total} missing</span>}{l.stale.length > 0 && <><br /><span class="tag tag--warn">source changed — check {l.stale.length} {l.stale.length === 1 ? 'translation' : 'translations'}</span></>}</td>
              <td>{l.reviewed ? <span class="tag tag--ok">Reviewed by {l.reviewed_by}, {fmtDate(l.reviewed_at)}</span> : <span class="tag tag--warn">{l.review}</span>}</td>
              <td>{!l.interface || l.interface.builtIn ? <span class="muted">Built in</span> : <>{l.interface.complete ? <span class={`tag ${l.interface.reviewed ? 'tag--ok' : 'tag--warn'}`}>{l.interface.reviewed ? 'Complete, reviewed' : 'Complete, not reviewed'}</span> : <span class="tag tag--warn">{l.interface.missing.length} required strings missing</span>}
                <br /><button type="button" class="linkbtn" style="font-size:12.5px" onClick={() => setUi(l.code)}>Edit interface strings</button></>}</td>
              <td><label class="check"><input type="checkbox" checked={l.offer} disabled={busy === l.code} onChange={(x) => post(l.code, { offer: x.currentTarget.checked }, x.currentTarget.checked ? `${l.name} switched on` : `${l.name} switched off`)} /><span>{l.offered ? 'Offered' : l.offer ? `On, but not offered: ${[!l.complete && `${l.missing.length} study texts`, l.missingInterface?.length && `${l.missingInterface.length} interface strings`].filter(Boolean).join(' and ')} missing` : 'Not offered'}</span></label></td>
              <td class="num" style="white-space:nowrap"><Button size="sm" variant="ghost" onClick={() => onEdit(l.code)}><Icon name="edit" size={14} />Edit texts</Button>{' '}
                {l.reviewed ? <Button size="sm" variant="ghost" loading={busy === l.code} onClick={() => post(l.code, { reviewed: false }, 'Review mark withdrawn')}>Withdraw review</Button>
                  : <Button size="sm" loading={busy === l.code} disabled={!l.complete} onClick={() => post(l.code, { reviewed: true }, `${l.name} marked as reviewed`)}>Mark as reviewed by {me.name}</Button>}</td>
            </tr>)}
          </tbody></table></div>}
        {(me?.role === 'admin' || e.status !== 'closed') && <AddLanguage e={e} reload={reload} />}
        {ui && <InterfaceEditor lang={ui} me={me} onClose={() => { setUi(null); reload(); }} />}
        {others.some((l) => l.offered && !l.reviewed) && <div class="notice notice--warn" style="margin:0"><Icon name="alert" size={16} /><span><strong>Translations that are offered but not reviewed.</strong> The prepared languages were produced by machine translation of a research instrument; languages added here are typed by hand. Forward–back translation, or review by a native-speaking researcher, is standard before fielding a study in several countries. This is a warning, not a block: you decide per language whether to offer it.</span></div>}
      </div>
    </section>
  );
}

/** A row of language buttons above the Protocol and Design editors. */
export function LanguageSwitch({ e, value, onChange }) {
  const langs = e.languages || [];
  if (langs.length < 2) return null;
  return (
    <div class="lang-switch" role="group" aria-label="Language to edit"><span class="muted" style="font-size:12.5px">Edit the texts in:</span>
      {langs.map((l) => <button type="button" class="chip" aria-pressed={(value || '') === (l.source ? '' : l.code)} onClick={() => onChange(l.source ? '' : l.code)}>{l.name}{l.source ? ' (source)' : !l.complete ? ' · incomplete' : l.stale.length ? ' · check' : ''}</button>)}
    </div>
  );
}

/** Every text of one part of the study (the study's own texts, or the questions) in one language, beside its source. */
export function TranslationEditor({ e, lang, part, reload }) {
  const { data, reload: again } = useLoad(`/experiments/${e.id}/translations/${lang}`);
  const [draft, setDraft] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { setDraft({}); }, [lang, data]);
  if (!data) return <div class="card"><Loading rows={6} /></div>;
  const items = data.items.filter((i) => (part === 'study' ? i.group === 'study' : i.group !== 'study'));
  const groups = []; for (const i of items) { const g = groups.find((x) => x.id === i.group); if (g) g.items.push(i); else groups.push({ id: i.group, items: [i] }); }
  const dirty = Object.keys(draft).length;
  const save = async () => { setBusy(true); const r = await api('PUT', `/experiments/${e.id}/translations/${lang}`, { texts: draft }); setBusy(false); if (!r.ok) return toast(errText(r), 'bad'); toast(`${data.name}: ${r.data.changed.length} ${r.data.changed.length === 1 ? 'text' : 'texts'} saved`); again(); reload(); };
  const qName = (id) => { const q = e.design.questions.find((x) => `q.${x.id}` === id); return q ? `${e.design.questions.indexOf(q) + 1}. ${q.label || q.id}` : id; };
  return (
    <div class="stack" style="gap:14px">
      <div class="notice notice--info"><Icon name="info" size={16} /><span><strong>{data.name}</strong> — {data.status?.complete ? 'complete' : `${data.status?.missing.length ?? 0} texts missing`}; {data.status?.reviewed ? `reviewed by ${data.status.reviewed_by}` : data.status?.review}. The left column is the source text ({e.languages?.[0]?.name}); type the translation on the right. Codes, options and scale points are those of the source: only the words differ. Changes are saved at any time and listed in the History.</span></div>
      {groups.map((g) => <section class="card card__pad stack" style="gap:10px">
        {part !== 'study' && <strong>{qName(g.id)}</strong>}
        {g.items.map((i) => { const v = draft[i.key] ?? i.text, long = i.source.length > 90; return (
          <div class={`tr-row${i.stale ? ' is-stale' : ''}${!v.trim() ? ' is-missing' : ''}`}>
            <div class="tr-src"><small class="muted">{i.what}</small><span>{i.source}</span></div>
            <div class="tr-dst">{i.stale && <span class="tag tag--warn">source changed — check translation</span>}{!v.trim() && <span class="tag tag--warn">missing</span>}
              {long ? <textarea class="textarea" style={`min-height:${Math.min(360, 46 + Math.ceil(i.source.length / 70) * 21)}px`} lang={lang} dir={rtl(lang)} aria-label={`${i.what} in ${data.name}`} value={v} onInput={(x) => setDraft({ ...draft, [i.key]: x.currentTarget.value })} />
                : <input class="input" lang={lang} dir={rtl(lang)} aria-label={`${i.what} in ${data.name}`} value={v} onInput={(x) => setDraft({ ...draft, [i.key]: x.currentTarget.value })} />}
              {i.stale && draft[i.key] === undefined && <button type="button" class="linkbtn" style="font-size:12.5px" onClick={() => setDraft({ ...draft, [i.key]: i.text })}>The translation is still right — clear the mark</button>}</div>
          </div>); })}
      </section>)}
      <div style="position:sticky; bottom:16px; z-index:20" class="card card__pad row"><Icon name="info" size={18} /><span>{dirty ? `${dirty} ${dirty === 1 ? 'text' : 'texts'} changed in ${data.name}.` : `Editing ${data.name}.`}</span><span class="spacer" />{dirty > 0 && <Button variant="ghost" onClick={() => setDraft({})}>Discard</Button>}<Button variant="primary" disabled={!dirty} loading={busy} onClick={save}>Save {data.name}</Button></div>
    </div>
  );
}
