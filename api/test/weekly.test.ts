import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { hashSecret } from '../src/crypto.js';
import { fakeAi } from '../src/ai/llm.js';
import { scan, eligibility } from '../src/weekly/confidential.js';
import { clusters } from '../src/weekly/select.js';
import { weeklyTick } from '../src/weekly/run.js';
import { unsubscribeToken } from '../src/routes/subscriptions.js';
import { totpAt } from '../src/admin/totp.js';
import { writeAiControl } from '../src/ai/control.js';

/** These tests cover the AI drafting path, which a monthly edition takes when the owner's AI switch is on. */
// AI on, and (aipolicy 2.0 Phase 4) a monthly cycle with its AI window open: the newsletter's AI tasks are mode B and run
// only inside a cycle; outside one the monthly edition is drafted from the template.
const aiOn = async (ctx: any) => {
  await writeAiControl(ctx.db, { paused: false, dailyUsd: null, monthlyUsd: null }, 'Test Admin');
  await ctx.db.query(`INSERT INTO mb_cycles (period, trigger, requested_by, ai_state, ai_opened_at) VALUES (to_char(now(), 'YYYY-MM'), 'manual', 'test', 'open', now())`);
};

const W = { 'x-admin-request': '1' };
const today = new Date();
const daysAgo = (n: number) => new Date(today.getTime() - n * 864e5).toISOString();
const ymd = (n: number) => daysAgo(n).slice(0, 10);

// The fake writer: cites the news article (N1) and the Hub development (H1) once; claims the Hub bill is "adopted"
// unless asked to behave (to test the legal status check).
let misstate = false;
const ai = fakeAi((task, input) => {
  if (task === 'weekly.select') return { scores: input.candidates.map((c: any) => ({ id: c.id, section: c.module === 'research' ? 'research' : c.type === 'upcoming_milestone' ? 'watch' : 'policy',
    dims: { global: 7, policy: 8, research: 5, society: 6, novelty: 7, international: 6, evidence: 8 }, confidence: 'high', why: 'Matters' })) };
  if (task === 'weekly.write') {
    const ids = input.material.map((m: any) => m.id);
    const hub = input.material.find((m: any) => m.module === 'hub');
    return {
      headline: 'Brussels opens a consultation as the AI Act moves into its next phase', intro: 'A quieter week, with one consultation that matters for every provider.', editorial_note: 'The week was significant for implementation rather than new law.',
      key_developments: [{ text: 'The Commission opened a consultation on AI Act guidance.', cites: [hub.id] }],
      at_a_glance: [{ label: 'Europe', text: 'Consultation on AI Act guidance opened.', cites: [hub.id] }],
      sections: [{ id: 'policy', title: 'Global AI policy and regulation', intro: null, items: [{ heading: misstate ? 'Example AI bill adopted' : 'Consultation on AI Act guidance opens', what: misstate ? 'The bill was adopted this week.' : 'The Commission asked for comments on draft guidance.',
        where: 'European Union', who: 'European Commission', why: 'Providers will have to follow the guidance.', next: 'Comments close next month.', kind: 'regulatory', cites: [hub.id] }] },
        { id: 'research', title: 'Research, technology and innovation', intro: null, items: ids.filter((i: string) => i.startsWith('R')).map((i: string) => ({ heading: 'A public dataset is released', what: 'The institute released a dataset.', where: null, who: null, why: 'It helps researchers.', next: null, kind: 'research', cites: [i] })) }],
      watch_next: [{ date: null, text: 'Watch the consultation.', cites: [hub.id] }], platform: ids.filter((i: string) => i.startsWith('N')).map((i: string) => ({ text: 'Read our news coverage.', cites: [i] })),
    };
  }
  throw new Error(`unexpected ${task}`);
});

async function staff(ctx: any, role: string) {
  const email = `${role}@x.org`;
  await ctx.db.query(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,$4,false)`, [email, role === 'admin' ? 'Ada' : 'Eddie', role, await hashSecret('correct horse battery')]);
  const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email, password: 'correct horse battery' }) });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
  const call = (method: string, path: string, body?: unknown) => ctx.app.request('/admin/api' + path, { method, headers: { 'content-type': 'application/json', cookie, ...W }, body: body === undefined ? undefined : JSON.stringify(body) });
  // A production-mode server requires two-step sign-in (M1.3): enrol an authenticator first.
  if ((await res.json() as { next: string }).next === 'enrol') {
    const { secret } = await (await call('POST', '/auth/two-step/setup')).json() as { secret: string };
    await call('POST', '/auth/two-step/enable', { code: totpAt(secret, Math.floor(Date.now() / 30_000)) });
  }
  return call;
}

async function seed(ctx: any) {
  const db = ctx.db;
  await db.query(`INSERT INTO news_sources (id, name, homepage, category, tier) VALUES ('ec','European Commission','https://ec.example','government',1)`);
  const sid = (await db.query(`INSERT INTO news_stories (status, slug, headline, dek, body, category, jurisdictions, published_at) VALUES ('published','ai-act-guidance','Commission consults on AI Act guidance','Providers are asked to comment.','The Commission opened a consultation.','policy','{EU}',$1) RETURNING id`, [daysAgo(2)])).rows[0].id;
  await db.query(`INSERT INTO news_items (id, source_id, title, url, published_at, story_id) VALUES ('n1','ec','Consultation on AI Act guidance','https://ec.example/consult',$1,$2)`, [daysAgo(2), sid]);
  // a development is public only with its published record; the record itself is older than the week under test
  const guidance = (await db.query(`INSERT INTO intel_records (kind, subtype, country, title, state, published_at) VALUES ('legal','guidance','EU','AI Act guidance for providers','published',$1) RETURNING id`, [daysAgo(60)])).rows[0].id;
  const dev = (await db.query(`INSERT INTO intel_developments (headline, country, category, event_on, summary, significance, status_after, source_url, state, published_at, record_id) VALUES ('Commission opens consultation on AI Act guidance','EU','consultation',$1,'Draft guidance for providers is open for comment.',3,'under_consultation','https://ec.example/consult','published',$2,$3) RETURNING id`, [ymd(3), daysAgo(2), guidance])).rows[0].id;
  await db.query(`INSERT INTO news_story_links (story_id, kind, ref) VALUES ($1,'development',$2)`, [sid, dev]);
  await db.query(`INSERT INTO research_outputs (kind, title, summary, published_on, classification, status, peer_review, created_by) VALUES
    ('dataset','Open dataset of AI incident reports','A public dataset.', $1, 'public', 'published', 'not_applicable', 'x'),
    ('working_paper','Internal draft on hiring audits','Draft findings, not for distribution.', $1, 'internal', 'in_progress', 'working_paper', 'x'),
    ('report','Partner briefing','Shared with a partner.', $1, 'public_with_approval', 'completed', 'not_peer_reviewed', 'x'),
    ('publication','Study with a contact','Contact the author at jane.doe@example.org for data.', $1, 'public', 'published', 'peer_reviewed', 'x')`, [ymd(1)]);
  await db.query(`INSERT INTO subscriptions (email, email_hash, status, unsub_token_hash, confirmed_at) VALUES ('reader@example.org','h1','confirmed','t1',now()), ('pending@example.org','h2','pending','t2',null)`);
}

describe('aipolicy Monthly (formerly Weekly): rules', () => {
  it('scans for personal and internal details; only public (or approved) records are eligible', () => {
    expect(scan('Write to jane.doe@example.org')).toEqual(['email address']);
    expect(scan('Call +44 20 7946 0958 today')).toEqual(['phone number']);
    expect(scan('Draft – internal only, do not share')).toEqual(expect.arrayContaining(['confidentiality marker']));
    expect(scan('In 2026 the EU adopted 3 acts covering 27 member states.')).toEqual([]);
    expect(eligibility('public', null, []).eligible).toBe(true);
    expect(eligibility('public_with_approval', null, []).eligible).toBe(false);
    expect(eligibility('public_with_approval', 'Ada', []).eligible).toBe(true);
    for (const c of ['internal', 'confidential', 'restricted', 'unknown'] as const) expect(eligibility(c, 'Ada', []).eligible).toBe(false);
    expect(eligibility('public', null, ['email address']).eligible).toBe(false);
  });
  it('groups the same development across modules', () => {
    const m = clusters([{ ref: 'news:1', title: 'Commission consults on AI Act guidance', links: ['hub_dev:2'] }, { ref: 'hub_dev:2', title: 'Consultation opens', links: [] }, { ref: 'research:3', title: 'Dataset released', links: [] }]);
    expect(m.get('news:1')).toBe(m.get('hub_dev:2'));
    expect(m.get('research:3')).not.toBe(m.get('news:1'));
  });
});

describe('aipolicy Monthly: workflow with AI drafting (AI switched on)', () => {
  it('collects, filters, selects, writes, checks, needs a version-bound approval, then sends and archives', async () => {
    const sent: any[] = [];
    const mail = async (m: any) => { sent.push(m); };
    const ctx = await setup({}, { ai, mail });
    await seed(ctx);
    await aiOn(ctx);
    const editor = await staff(ctx, 'editor');
    const boss = await staff(ctx, 'admin');
    const { id } = await (await editor('POST', '/newsletter/editions', { start: ymd(7), end: ymd(0) })).json() as any;
    expect((await editor('POST', `/newsletter/editions/${id}/prepare`, {})).status).toBe(200);
    await weeklyTick(ctx.db, ai, mail, ctx.cfg);
    let d = await (await editor('GET', `/newsletter/editions/${id}`)).json() as any;
    const by = Object.fromEntries(d.candidates.map((x: any) => [x.ref.split(':')[0] + ':' + (x.title.startsWith('(') ? x.title : x.title.slice(0, 20)), x]));
    // Internal never reaches the model; approval-only waits; the record with an e-mail address is blocked by the scan.
    const internal = d.candidates.find((x: any) => x.classification === 'internal');
    expect(internal).toMatchObject({ eligible: false, included: false, title: '(internal record)' });
    expect(d.candidates.find((x: any) => x.classification === 'public_with_approval')).toMatchObject({ eligible: false });
    expect(d.candidates.find((x: any) => x.title === 'Study with a contact')).toMatchObject({ eligible: false, pii: ['email address'] });
    expect(d.candidates.filter((x: any) => x.included).map((x: any) => x.module).sort()).toEqual(['datasets', 'hub', 'research']);   // the news article is the same development as the Hub item; "datasets" is the Law & Standards figures line (the development's record is published)
    expect(by).toBeTruthy();
    expect(d.edition.selection.confidentialityExclusions.length).toBe(3);
    expect(d.edition.selection.duplicateClusters).toHaveLength(1);
    expect(d.edition.status).toBe('awaiting_approval');
    expect(d.version.checks.items.filter((x: any) => !x.ok && x.severity === 'block')).toEqual([]);
    expect(d.edition.has_pdf).toBe(true);
    expect(d.edition.pages).toBeGreaterThanOrEqual(1);

    // Editors cannot approve; approval names the exact version; nothing goes out before.
    expect((await editor('POST', `/newsletter/editions/${id}/approve`, { version: 1 })).status).toBe(403);
    expect((await boss('POST', `/newsletter/editions/${id}/schedule`, { now: true })).status).toBe(409);
    expect((await boss('POST', `/newsletter/editions/${id}/approve`, { version: 1 })).status).toBe(200);
    // A change after approval removes it, and the scheduled send is held back.
    const edited = { ...d.content, headline: 'Brussels consults on AI Act guidance as implementation begins' };
    const e = await (await editor('PUT', `/newsletter/editions/${id}/content`, { content: edited, note: 'Sharper headline' })).json() as any;
    expect(e).toMatchObject({ version: 2, approvalRemoved: true });
    expect((await boss('POST', `/newsletter/editions/${id}/schedule`, { now: true })).status).toBe(409);
    expect((await boss('POST', `/newsletter/editions/${id}/approve`, { version: 1 })).status).toBe(409);   // stale version
    expect((await boss('POST', `/newsletter/editions/${id}/approve`, { version: 2 })).status).toBe(200);
    // A test send goes to staff only.
    const staffIds = d.staff.length ? d.staff : (await (await boss('GET', `/newsletter/editions/${id}`)).json() as any).staff;
    const t = await (await boss('POST', `/newsletter/editions/${id}/test`, { staff_ids: [staffIds.find((s: any) => s.role === 'admin').id] })).json() as any;
    expect(t.results).toEqual([{ to: 'Ada', ok: true }]);
    expect(sent.at(-1).subject).toMatch(/^\[Test\] aipolicy Monthly No\. 1:/);
    expect((await boss('POST', `/newsletter/editions/${id}/schedule`, { now: true })).status).toBe(200);
    sent.length = 0;
    await weeklyTick(ctx.db, ai, mail, ctx.cfg);
    expect(sent.map((m) => m.to)).toEqual(['reader@example.org']);                       // confirmed subscribers only
    expect(sent[0].headers['List-Unsubscribe']).toContain('/v1/subscriptions/unsubscribe?token=');
    expect(sent[0].html).toContain('aipolicy MONTHLY');
    expect(sent[0].headers['List-Id']).toBe('aipolicy Monthly <monthly.aipolicy.ai>');
    expect(sent[0].html).toContain('AI-assisted editorial briefing');
    expect(sent[0].html).not.toContain('jane.doe@example.org');
    d = await (await boss('GET', `/newsletter/editions/${id}`)).json() as any;
    expect(d.edition).toMatchObject({ status: 'distributed', number: 1, recipients: 1 });

    // The public archive shows distributed editions only.
    const list = await (await ctx.call('GET', '/v1/newsletter/editions')).json() as any;
    expect(list.items.map((x: any) => x.number)).toEqual([1]);
    expect(list.items[0].headline).toBe('Brussels consults on AI Act guidance as implementation begins');
    expect((await ctx.call('GET', '/v1/newsletter/editions/1.pdf')).headers.get('content-type')).toBe('application/pdf');
    expect(await (await ctx.call('GET', '/v1/newsletter/editions/1.html')).text()).toContain('Reporting period');
  });

  it('blocks a misstated legal status, keeps preferences by token, and suppresses bounced addresses', async () => {
    misstate = true;
    const ctx = await setup({}, { ai });
    await seed(ctx);
    await aiOn(ctx);
    const boss = await staff(ctx, 'admin');
    const { id } = await (await boss('POST', '/newsletter/editions', { start: ymd(7), end: ymd(0) })).json() as any;
    await boss('POST', `/newsletter/editions/${id}/prepare`, {});
    await weeklyTick(ctx.db, ai, async () => {}, ctx.cfg);
    const d = await (await boss('GET', `/newsletter/editions/${id}`)).json() as any;
    expect(d.edition.status).toBe('blocked');
    expect(d.edition.block_reason).toMatch(/Legal status matches the Intelligence Hub/);
    expect((await boss('POST', `/newsletter/editions/${id}/approve`, { version: 1 })).status).toBe(409);
    misstate = false;

    // Preferences: the token in every e-mail.
    const email = 'reader2@example.org';
    const tok = unsubscribeToken(ctx.cfg.hashSecret, email);
    const { hmac } = await import('../src/crypto.js');
    await ctx.db.query(`INSERT INTO subscriptions (email, email_hash, status, unsub_token_hash, confirmed_at) VALUES ($1,$2,'confirmed',$3,now())`, [email, hmac(ctx.cfg.hashSecret, `email|${email}`), hmac(ctx.cfg.hashSecret, `token|${tok}`)]);
    expect((await ctx.call('POST', `/v1/newsletter/preferences?token=${tok}`, { topics: ['policy', 'research'] })).status).toBe(200);
    expect(((await (await ctx.call('GET', `/v1/newsletter/preferences?token=${tok}`)).json()) as any).topics).toEqual(['policy', 'research']);
    // Bounce webhook: needs the shared secret; a permanent bounce removes and suppresses the address.
    expect((await ctx.call('POST', '/v1/newsletter/mail-events', { events: [{ type: 'bounce', email }] })).status).toBe(403);
    process.env.MAIL_WEBHOOK_SECRET = 'a-shared-secret-of-some-length';
    const r = await ctx.app.request('/v1/newsletter/mail-events', { method: 'POST', headers: { 'content-type': 'application/json', 'x-mail-webhook-secret': 'a-shared-secret-of-some-length' }, body: JSON.stringify({ events: [{ type: 'bounce', email, permanent: true }] }) });
    expect(r.status).toBe(200);
    expect((await ctx.db.query(`SELECT count(*)::int AS n FROM subscriptions WHERE email = $1`, [email])).rows[0]).toEqual({ n: 0 });
    expect((await ctx.db.query(`SELECT count(*)::int AS n FROM newsletter_events WHERE kind = 'bounced'`)).rows[0]).toEqual({ n: 1 });
    delete process.env.MAIL_WEBHOOK_SECRET;
  });
});

describe('aipolicy Weekly: the live server without an e-mail service (pre-launch review)', () => {
  it('holds an approved edition instead of recording it as sent and publishing it in the archive', async () => {
    const sent: any[] = [];
    const mail = async (m: any) => { sent.push(m); };
    const ctx = await setup({}, { ai, mail });
    await seed(ctx);
    const boss = await staff(ctx, 'admin');
    const { id } = await (await boss('POST', '/newsletter/editions', { start: ymd(7), end: ymd(0) })).json() as any;
    await boss('POST', `/newsletter/editions/${id}/prepare`, {});
    await weeklyTick(ctx.db, ai, mail, ctx.cfg);
    expect((await boss('POST', `/newsletter/editions/${id}/approve`, { version: 1 })).status).toBe(200);
    expect((await boss('POST', `/newsletter/editions/${id}/schedule`, { now: true })).status).toBe(200);
    sent.length = 0;
    // The same tick on a production server that has no SMTP_URL yet (the mailer there sends nothing and reports no error).
    const live = { ...ctx.cfg, env: 'production' as const, mail: { ...ctx.cfg.mail, smtpUrl: undefined } };
    const out = await weeklyTick(ctx.db, ai, mail, live);
    expect(out[`held:${id}`]).toBe('no e-mail service configured');
    expect(sent).toEqual([]);
    const d = await (await boss('GET', `/newsletter/editions/${id}`)).json() as any;
    expect(d.edition.status).toBe('approved');
    expect(d.edition.last_error).toMatch(/no e-mail service/);
    expect((await (await ctx.call('GET', '/v1/newsletter/editions')).json() as any).items).toEqual([]);
    // With an e-mail service it goes out as before.
    expect((await boss('POST', `/newsletter/editions/${id}/schedule`, { now: true })).status).toBe(200);
    await weeklyTick(ctx.db, ai, mail, { ...live, mail: { ...live.mail, smtpUrl: 'smtp://mail.example' } });
    expect(sent.map((m) => m.to)).toEqual(['reader@example.org']);
  });
  it('refuses to schedule a send on such a server, and says why', async () => {
    const ctx = await setup({ NODE_ENV: 'production' }, { ai, mail: async () => {} });
    const boss = await staff(ctx, 'admin');
    const res = await boss('POST', '/newsletter/editions/00000000-0000-0000-0000-000000000000/schedule', { now: true });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: 'no_mail_service' });
  });
});

describe('aipolicy Weekly: PDF rendering (pre-launch review)', () => {
  it('a browser that cannot start, or dies while printing, means no PDF — not an error', async () => {
    const { printWith } = await import('../src/weekly/render.js');
    const warn = console.warn; console.warn = () => {};
    try {
      expect(await printWith({ launch: async () => { throw new Error('browserType.launch: Host system is missing dependencies'); } }, '<p>x</p>')).toBeNull();
      let closed = false;
      const dying = { launch: async () => ({ newPage: async () => { throw new Error('Target closed'); }, close: async () => { closed = true; } }) };
      expect(await printWith(dying, '<p>x</p>')).toBeNull();
      expect(closed).toBe(true);
    } finally { console.warn = warn; }
  });
});
