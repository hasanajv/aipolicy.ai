// aipolicy Monthly newsletter centre (#/newsletter/…): shared labels and small components.
// Everything shown comes from /admin/api/newsletter; nothing is computed or estimated in the browser.
import { ERRORS, Icon } from '../../ui.jsx';

export const href = (sub) => `#/newsletter${sub ? `/${sub}` : ''}`;

/** The edition's status, in the order of the workflow. */
const PIPELINE = [
  ['draft', 'Draft'], ['data_check', 'Data check'], ['generating', 'AI generation'], ['quality_review', 'Quality review'], ['confidentiality_review', 'Confidentiality review'],
  ['awaiting_approval', 'Awaiting approval'], ['approved', 'Approved'], ['scheduled', 'Scheduled'], ['sending', 'Sending'], ['distributed', 'Distributed'],
];
export const ED_STATUS = {
  draft: ['off', 'Draft'], data_check: ['work', 'Data check'], generating: ['work', 'AI generation'], quality_review: ['work', 'Quality review'], confidentiality_review: ['work', 'Confidentiality review'],
  awaiting_approval: ['new', 'Awaiting approval'], approved: ['ok', 'Approved'], scheduled: ['ok', 'Scheduled'], sending: ['work', 'Sending'], distributed: ['ok', 'Distributed'],
  blocked: ['bad', 'Blocked'], failed: ['bad', 'Failed'], archived: ['off', 'Archived'],
};
export const CLASS = {
  public: ['ok', 'Public'], public_with_approval: ['work', 'Public with approval'], internal: ['off', 'Internal'], confidential: ['bad', 'Confidential'], restricted: ['bad', 'Restricted'], unknown: ['off', 'Uncertain'],
};
export const MODULE = { news: 'AI Policy News', hub: 'Intelligence Hub', research: 'Research', registry: 'Bias Registry', datasets: 'Databases' };
export const SECTION = { policy: 'Global AI policy and regulation', research: 'Research, technology and innovation', society: 'AI and society', watch: 'What to watch and platform intelligence', platform: 'Platform intelligence' };
export const DIMS = { global: 'Global significance', policy: 'Policy and regulatory importance', research: 'Research significance', society: 'Societal and economic implications', novelty: 'Novelty', international: 'International relevance', evidence: 'Evidence quality' };
export const SEGMENT = { all: 'All confirmed subscribers', test: 'Test group only', topics: 'Subscribers whose topics match this edition' };
const GROUP = { quality: 'Quality', confidentiality: 'Confidentiality', design: 'Design and length' };
export const REQUEST = { prepare: 'Prepare the edition (collect, select, write, check)', select: 'Run the selection again', section: 'Rewrite a section', regenerate: 'Draft again (collect what is published now, build the monthly draft, check)' };

const MSG = {
  stale_version: 'That is not the current version. Reload and approve what you see.', checks_failed: 'Blocking checks have failed: fix them before approving.', records_pending: 'Some included records still need approval for publication.',
  not_approved: 'Only an approved edition can be scheduled, test-sent or sent — and only while the approved version is the current one.', not_approvable: 'This record cannot be approved for publication here.',
  not_eligible: 'Manual inclusion never overrides confidentiality.', no_version: 'There is no written version yet.', wrong_status: 'That step isn’t possible at this stage. Reload the page.',
  time_required: 'Choose a date and time.', invalid_period: 'The period must end on or after its start.', not_scheduled: 'The edition is not scheduled.', forbidden: 'Only admins can do this.',
  version_required: 'Say which version you approve.', not_monthly: 'Only a monthly edition is drafted from the template.', pdf_unavailable: 'No browser is available on the server to render the PDF.',
};
/** The message the API sent, or a plain one for its error code. */
export const msg = (r) => r?.data?.message || MSG[r?.data?.error] || ERRORS[r?.data?.error] || ERRORS.error;

/** The workflow as a row of steps, with blocked / failed / archived shown as their own state. */
export function Pipeline({ status, reason }) {
  const at = PIPELINE.findIndex(([k]) => k === status);
  const off = ['blocked', 'failed', 'archived'].includes(status);
  return (
    <div>
      <ol class="wk-pipe" aria-label="Where this edition is in the workflow">
        {PIPELINE.map(([k, l], i) => <li class={!off && i < at ? 'is-done' : !off && i === at ? 'is-now' : ''} aria-current={!off && i === at ? 'step' : undefined}>{l}</li>)}
      </ol>
      {off && <div class={`notice ${status === 'archived' ? 'notice--info' : 'notice--red'}`} role="status" style="margin-top:10px"><Icon name={status === 'archived' ? 'info' : 'alert'} size={18} />
        <span><strong>{ED_STATUS[status][1]}.</strong> {reason || (status === 'archived' ? 'This edition is archived and will not be sent.' : 'See the details below.')}</span></div>}
    </div>
  );
}

/** Quality and confidentiality results, grouped, blocking first. */
export function Checks({ checks }) {
  if (!checks?.items) return <p class="muted" style="margin:0">No checks yet: they run when a version is written or saved.</p>;
  const order = { block: 0, review: 1, info: 2 };
  return (
    <div class="stack" style="gap:12px">
      <div class={`notice ${checks.ok ? 'notice--info' : 'notice--red'}`}><Icon name={checks.ok ? 'check' : 'alert'} size={18} />
        <span>{checks.ok ? 'No blocking check failed.' : 'A blocking check failed: this version cannot be approved.'} {checks.words != null && <>· {checks.words} words, about {checks.estimatedPages} pages estimated</>}</span></div>
      {Object.entries(GROUP).map(([g, label]) => {
        const items = checks.items.filter((c) => c.group === g).sort((a, b) => Number(a.ok) - Number(b.ok) || order[a.severity] - order[b.severity]);
        if (!items.length) return null;
        return <div><h3 class="nr-h" style="font-size:13.5px">{label}</h3>
          <ul class="wk-checks">{items.map((c) => <li class={c.ok ? 'is-ok' : `is-${c.severity}`}>
            <Icon name={c.ok ? 'check' : 'alert'} size={15} /><span><strong>{c.label}</strong>{!c.ok && <> — <span class="muted">{c.severity === 'block' ? 'blocks approval' : c.severity === 'review' ? 'needs a look' : 'note'}</span>{c.detail && <div class="muted" style="font-size:12.5px">{c.detail}</div>}</>}</span></li>)}</ul></div>;
      })}
    </div>
  );
}

export const day = (d) => (d ? new Date(`${String(d).slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—');
export const period = (e) => `${day(e.period_start)} – ${day(e.period_end)}`;
