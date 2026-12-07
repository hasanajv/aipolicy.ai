// "Use the data" block of an observatory's explorer (Enforcement, Impact Assessments, …): the same panel, buttons and download
// gate as the Algorithm Register's and the Law & Standards dashboards (hub.css hd-panel / hd-use / hd-btn;
// components/account/DownloadLink.jsx: free reader account, two-minute ticket, logged in reader_downloads).
// CSV, Excel, JSON and R (a ZIP: data, labelled base-R script, codebook) of the published records, with the current filters; every row carries two licences (aipolicy's
// work under CC BY 4.0, and the source content's own licence). Shown even while nothing is published: the files then
// hold the column headers only, which is what the database holds.
import DownloadLink from '../account/DownloadLink.jsx';
import LicenceText from '../LicenceText.jsx';
import { brandify } from '../Brand.jsx';
import { API_BASE } from '../../lib/api.js';
import AU from '../../content/account/ui.json';

export default function UseData({ T, api, base, method, qs = "" }) {
  const E = T.explorer, C = T.common;
  const licence = T.methodology.sections.find((s) => /^Licence/.test(s.h))?.p;
  const q = qs ? `?${qs}` : '';
  return (
    <section class="hd-panel" aria-labelledby="ob-use" data-use>
      <div class="hd-use">
        <div>
          <h2 class="hd-h" id="ob-use">{E.useTitle}</h2>
          <p class="hd-note">{E.download}</p>
          {licence && <p class="hd-note" data-licence><LicenceText text={licence} /></p>}
          <p class="hd-note">{brandify(E.licenceColumns)}</p>
        </div>
        <div>
          <p class="hd-use__a">
            <DownloadLink class="hd-btn" data-csv href={`${API_BASE}${api}/export.csv${q}`}>{E.formats.csv}</DownloadLink>
            <DownloadLink class="hd-btn hd-btn--line" data-xlsx href={`${API_BASE}${api}/export.xlsx${q}`}>{E.formats.xlsx}</DownloadLink>
            <DownloadLink class="hd-btn hd-btn--line" data-json href={`${API_BASE}${api}/export.json${q}`}>{E.formats.json}</DownloadLink>
            <DownloadLink class="hd-btn hd-btn--line" data-r href={`${API_BASE}${api}/export.r.zip${q}`}>{AU.download.formats.r}</DownloadLink>
          </p>
          <p class="hd-use__a"><a class="hd-btn hd-btn--line" href={method ?? `${base}methodology/`}>{C.methodologyLink}</a></p>
        </div>
      </div>
    </section>
  );
}
