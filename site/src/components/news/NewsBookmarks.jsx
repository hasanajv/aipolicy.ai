// Saved articles: kept in this browser only (localStorage). There are no reader accounts.
import { useEffect, useState } from 'preact/hooks';
import U from '../../content/news/ui.json';
import { savedList, toggleSaved, articleHref, categoryName, longDate } from '../../lib/news.js';
import { isApp } from '../../lib/app-mode.js';
import { brandify } from '../Brand.jsx';

export default function NewsBookmarks() {
  const [list, setList] = useState(null);
  useEffect(() => {
    const f = () => setList(savedList());
    f();
    window.addEventListener('aipolicy-saved', f);
    return () => window.removeEventListener('aipolicy-saved', f);
  }, []);
  if (!list) return null;
  return (
    <div class="np-saved">
      <p class="np-muted">{brandify(U.bookmarks.intro)}{isApp ? '' : <> {brandify(U.bookmarks.offlineNote)}</>}</p>
      {!list.length ? <p class="np-empty__title">{U.bookmarks.none}</p> : (
        <ul class="np-saved__list">
          {list.map((s) => (
            <li class="np-row">
              <div class="np-row__body">
                {s.category && <span class="np-kicker">{categoryName(s.category.slug, s.category.name)}</span>}
                <h3 class="np-row__title"><a href={articleHref(s.slug)}>{s.headline}</a></h3>
                {s.subtitle && <p class="np-row__dek">{s.subtitle}</p>}
                <p class="np-meta">{longDate(s.publishedAt)}</p>
              </div>
              <button type="button" class="np-tool" onClick={() => toggleSaved(s)}>{U.bookmarks.remove}<span class="visually-hidden">: {s.headline}</span></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
