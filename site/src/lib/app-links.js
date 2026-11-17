// Website ↔ installed app. One place for the rules shared by the website build and the app build.
// Store links and signing ids live in content/app-promo.json; empty values switch the feature off.
import promo from '../content/app-promo.json';

export const APP_ID = 'ai.aipolicy.app';
export const SITE_HOSTS = ['aipolicy.ai', 'www.aipolicy.ai'];

/** The numeric App Store id inside a link like https://apps.apple.com/app/aipolicy/id1234567890 (or ''). */
export const iosAppId = (url = promo.iosUrl) => (/\/id(\d{5,})/.exec(url ?? '') ?? [])[1] ?? '';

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
  // Files the website serves but the app has no screen for (app updates, sharing images, sitemap, robots.txt …).
  if (/^\/(app-update|og|\.well-known)\//.test(u.pathname) || /\.[a-z0-9]{2,5}$/i.test(u.pathname)) return null;
  if (u.pathname === '/get-app/' || u.pathname === '/get-app') return '/';       // already in the app
  return `${u.pathname}${u.search}${u.hash}` || '/';
}

/**
 * The download button. Android: an intent link — opens the installed app, otherwise the Play Store.
 * iPhone/iPad: the App Store page, which shows "Open" when the app is already installed.
 * '' when the store link for that phone is not set yet (the button keeps going to /get-app/).
 */
export function downloadTarget(ua, touchMac = false, path = '/') {
  if (/Android/i.test(ua)) {
    if (!promo.androidUrl) return '';
    return `intent://aipolicy.ai${path}#Intent;scheme=https;package=${APP_ID};S.browser_fallback_url=${encodeURIComponent(promo.androidUrl)};end`;
  }
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && touchMac)) return promo.iosUrl || '';
  return '';
}

/** apple-app-site-association: every aipolicy.ai page opens in the app (null until the Team ID is set). */
export function appleAssociation(teamId = promo.appleTeamId) {
  if (!/^[A-Z0-9]{10}$/.test(teamId ?? '')) return null;
  return { applinks: { details: [{ appIDs: [`${teamId}.${APP_ID}`], components: [{ '/': '/admin/*', exclude: true }, { '/': '/app-update/*', exclude: true }, { '/': '/og/*', exclude: true }, { '/': '/.well-known/*', exclude: true }, { '/': '/*' }] }] } };
}

/** Android Digital Asset Links (null until the signing certificate fingerprint is set). */
export function androidAssetLinks(sha = promo.androidCertSha256) {
  const prints = String(sha ?? '').split(/[\s,]+/).map((s) => s.trim().toUpperCase()).filter((s) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(s));
  if (!prints.length) return null;
  return [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: APP_ID, sha256_cert_fingerprints: prints } }];
}
