// The Daily Briefing (GET /v1/news/briefing, ?day= for an earlier one) and the list of earlier briefings.
import { useEffect, useState } from 'preact/hooks';
import U from '../../content/news/ui.json';
import { getJson, apiEnabled, articleHref, longDate, categoryName } from '../../lib/news.js';
import { Failed, EmptyNext, SampleBanner } from './parts.jsx';

// `initial`: design preview only (lib/news-design-preview.js) — the labelled sample briefing, kept until a real one exists.
export default function NewsBriefing({ compact = false, initial = null }) {
  const [b, setB] = useState(initial);
  const [list, setList] = useState([]);
  const [state, setState] = useState(initial ? 'ok' : apiEnabled ? 'loading' : 'none');
  const load = async (day) => {
    if (!initial) setState('loading');
    const r = await getJson(`/v1/news/briefing${day ? `?day=${day}` : ''}`);
    if (initial && !(r.ok && r.data?.headline && !r.data.none)) return;
    // No briefing yet: the API answers 200 with an empty briefing ({ none: true }); an older API answered 404.
    if (r.ok && r.data?.headline && !r.data.none) { setB(r.data); setState('ok'); } else setState(r.ok || r.status === 404 ? 'none' : 'failed');
  };
  useEffect(() => {
    if (!apiEnabled) return;
    const day = new URLSearchParams(location.search).get('day');
    load(day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : '');
    if (!compact) getJson('/v1/news/briefings').then((r) => r.ok && r.data?.items && setList(r.data.items));
  }, []);
  const open = (day) => { history.replaceState(null, '', `?day=${day}`); load(day); window.scrollTo({ top: 0 }); };
  return (
    <div class="np-briefing">
      {state === 'loading' && <div class="np-skeleton" aria-busy="true"><span class="visually-hidden">{U.loading}</span></div>}
      {state === 'failed' && <Failed onRetry={() => load('')} />}
      {state === 'none' && <><p class="np-empty__title">{U.briefingNone}</p><EmptyNext /></>}
      {state === 'ok' && b && (
        <article class="np-briefing__doc" aria-labelledby="np-bh">
          {b.designPreview && <SampleBanner text={b.banner} />}
          <p class="np-briefing__date">{longDate(b.day)}</p>
          <h2 id="np-bh" class="np-briefing__title">{b.headline}</h2>
          <p class="np-briefing__intro">{b.intro}</p>
          <ol class="np-briefing__items">
            {b.items.map((i) => (
              <li>
                {i.category && <span class="np-kicker">{categoryName(i.category)}</span>}
                <p>{i.text}</p>
                <a href={articleHref(i.slug)}>{i.headline}<span aria-hidden="true"> →</span></a>
              </li>
            ))}
          </ol>
        </article>
      )}
      {!compact && list.length > 1 && (
        <section class="np-briefing__archive" aria-labelledby="np-ba">
          <h2 id="np-ba" class="np-h3">{U.briefingArchive}</h2>
          <ul>{list.map((x) => <li><button type="button" class="np-linkbtn" aria-current={b?.day === x.day ? 'true' : undefined} onClick={() => open(x.day)}><time datetime={x.day}>{longDate(x.day)}</time> <span>{x.headline}</span></button></li>)}</ul>
        </section>
      )}
    </div>
  );
}
