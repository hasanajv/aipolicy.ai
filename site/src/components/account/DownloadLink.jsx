// Every bulk download of the databases (CSV, JSON, Excel, and the ZIP for R) goes through this link.
// Open downloads without login (owner decision 1 Dec 2026): the CC BY data files are served to anyone, with the API's
// rate limits (api/src/account/downloads.ts); no account, no ticket, no dialog. A plain link, so the browser downloads
// the file normally (the API sends it as an attachment); in the app the system opens it.
//
//   <DownloadLink class="hd-btn" data-csv href={imUrl('/export.csv')}>{D.use.csv}</DownloadLink>
// href: the download address (with or without the API's origin).
import { isApp } from '../../lib/app-mode.js';

export default function DownloadLink({ href, children, class: cls, title, ...rest }) {
  return (
    <a class={cls} href={href} title={title} rel="noopener" target={isApp ? '_blank' : undefined} data-download-open {...rest}>
      <span>{children}</span>
    </a>
  );
}
