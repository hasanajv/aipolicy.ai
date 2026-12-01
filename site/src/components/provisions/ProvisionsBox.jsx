// "Provisions coded": a small box on a Law & Standards record page (?id=…) when the law is coded in the AI Law
// Provision Matrix. Reads GET /v1/law-provisions/meta (the list of coded laws) and shows nothing for any other record,
// while loading, or when the matrix is not published. Wording: content/law-provisions.json (DRAFT).
import { useEffect, useState } from 'preact/hooks';
import { apiEnabled, fill, getJson } from '../dbviz/lib.js';
import T from '../../content/law-provisions.json';

export default function ProvisionsBox() {
  const [law, setLaw] = useState(null);
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('id');
    if (!apiEnabled || !id) return;
    getJson('/v1/law-provisions/meta').then((m) => setLaw((m.laws ?? []).find((l) => l.record_key === id || l.record_id === id) ?? null)).catch(() => {});
  }, []);
  if (!law) return null;
  const B = T.recordBox;
  return (
    <aside class="lpm-box" aria-labelledby="lpm-box-h">
      <h2 id="lpm-box-h">{B.title}</h2>
      <p>{fill(B.text, { n: law.cells_published })}</p>
      <p><a href={`/ai-law-provisions/?law=${encodeURIComponent(law.id)}`}>{B.link} <span aria-hidden="true">→</span></a> <span class="lpm-box__n">{B.notice}</span></p>
    </aside>
  );
}
