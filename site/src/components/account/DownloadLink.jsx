// Every bulk download of the databases (CSV, JSON, Excel, and the ZIP for R) goes through this link.
// Free for anyone signed in with a free reader account (owner decision 4 of 8 Dec 2026, "free download for those signed
// up"; api/src/account/downloads.ts). The link keeps the file's address, so it can be copied and read, but a click:
//   * signed out: goes to the free sign-in (/auth/), which brings the reader back to this page afterwards;
//   * signed in: asks the API for a two-minute download ticket for exactly this file and filters
//     (POST /v1/account/download-ticket) and opens the ticket address, so the browser downloads the file normally
//     (the API sends it as an attachment); in the app the system opens it.
// In a build without reader accounts (feature `accounts` off, or no API) the link is a plain link, for a server that
// serves downloads openly (DOWNLOADS_OPEN=1).
//
//   <DownloadLink class="hd-btn" data-csv href={imUrl('/export.csv')}>{D.use.csv}</DownloadLink>
// href: the download address (with or without the API's origin).
import { isApp } from '../../lib/app-mode.js';
import { on } from '../../lib/features.js';
import { API_BASE } from '../../lib/api.js';
import { apiEnabled, isSignedIn, accountFetch, safeNext } from '../../lib/account.js';

const TITLE = 'Free with a reader account: sign in to download';

/** The sign-in page that returns to the current page. */
function signInHref() {
  const here = typeof location !== 'undefined' ? safeNext(location.pathname + location.search) : '';
  return here ? `/auth/?next=${encodeURIComponent(here)}` : '/auth/';
}

/** The API path with its query (what a ticket is issued for), or '' for an address on another origin. */
function apiPath(href) {
  try {
    const u = new URL(href, typeof location !== 'undefined' ? location.href : 'https://aipolicy.ai/');
    const base = API_BASE ? new URL(API_BASE).origin : (typeof location !== 'undefined' ? location.origin : '');
    return u.origin === base && u.pathname.startsWith('/v1/') ? u.pathname + u.search : '';
  } catch { return ''; }
}

export default function DownloadLink({ href, children, class: cls, title, ...rest }) {
  const gated = apiEnabled && on('accounts');
  const onClick = !gated ? undefined : async (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (!isSignedIn()) { location.href = signInHref(); return; }
    const path = apiPath(href);
    if (!path) { location.href = href; return; }
    const r = await accountFetch('/download-ticket', { method: 'POST', body: { path } });
    if (r.ok && r.data?.url) {
      const url = `${API_BASE}${r.data.url}`;
      if (isApp) window.open(url, '_blank', 'noopener'); else location.href = url;
      return;
    }
    if (r.status === 401) { location.href = signInHref(); return; }
    location.href = href;   // any other answer: the plain address, which answers with its own message
  };
  return (
    <a class={cls} href={href} title={title ?? (gated ? TITLE : undefined)} rel="noopener" target={isApp && !gated ? '_blank' : undefined}
      data-download-open data-download-account={gated ? '' : undefined} onClick={onClick} {...rest}>
      <span>{children}</span>
    </a>
  );
}
