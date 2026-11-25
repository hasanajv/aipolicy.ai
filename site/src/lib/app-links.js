// Website ↔ app build (PUBLIC_APP=1): where a website link leads inside the app build.
const SITE_HOSTS = ['aipolicy.ai', 'www.aipolicy.ai'];

/**
 * Where a website link opens inside the app. The app has the same pages at the same paths,
 * except news articles: /news/<slug>/ on the website is /news/article/?slug=<slug> in the app.
 */
const NEWS_FIXED = new Set(['article', 'bookmarks', 'briefing', 'region', 'search', 'section']);
export function appPathFor(href) {
  let u;
  try { u = new URL(href, 'https://aipolicy.ai'); } catch { return '/'; }
  if (u.protocol === 'https:' && !SITE_HOSTS.includes(u.hostname)) return null; // not ours: leave it alone
  const m = /^\/news\/([a-z0-9-]{1,120})\/?$/.exec(u.pathname);
  if (m && !NEWS_FIXED.has(m[1])) return `/news/article/?slug=${m[1]}`;
  if (u.pathname.startsWith('/admin')) return null;                              // the admin panel is not in the app
  // Files the website serves but the app has no screen for (sharing images, sitemap, robots.txt …).
  if (/^\/(og|\.well-known)\//.test(u.pathname) || /\.[a-z0-9]{2,5}$/i.test(u.pathname)) return null;
  if (u.pathname === '/get-app/' || u.pathname === '/get-app') return '/';       // already in the app
  return `${u.pathname}${u.search}${u.hash}` || '/';
}
