# Reader accounts: text for the privacy page

Update 18 Nov 2026 (night): the owner approved the two sentences on **sign-in by WhatsApp** and **data downloads**;
they are on the privacy page, section 2 (`site/src/content/privacy.json`, Changelog v1.13.1). The section below is still a draft.

**Update 24 Nov 2026: approved and published** (approval pack A3.5, "change: add the mobile number and the record of
data downloads to 'What we store', and the provider names"). The published text is in `site/src/content/privacy.json`
(`readerAccounts`, shown in section 2 of `/privacy/`, Changelog v1.14.5). Provider names: Supabase and Cloudflare, as
section 4 of the privacy page names them; the transactional e-mail provider is not chosen yet (C1) and is named once
chosen. The draft below is kept as it was submitted.

Original status: **draft for the owner**. Nothing below has been added to `site/src/pages/privacy.astro`. The sentences are
written to be pasted there as a new section once approved. They describe what the code does today
(`api/src/routes/account.ts`, `api/src/account/alerts.ts`, `api/migrations/026_reader_accounts.sql`); if the code
changes, change the text with it.

## Section to add: "Reader accounts"

> **Reader accounts**
>
> A reader account is free and optional. You do not need one to read the site, to report AI bias or to subscribe
> to the newsletter.
>
> **What we store.** Your e-mail address; the items you save (their type, title and link); the countries and
> topics you follow; how often you want an e-mail update (weekly, daily or off); the date your account was created
> and the date of your last sign-in; and, for each e-mail update we sent you, the date and the number of items in
> it. We do not store a name, a password, an IP address or a record of the pages you read.
>
> **How it is protected.** Your e-mail address is stored encrypted, and is looked up through a keyed hash, so the
> database on its own does not show who has an account. There is no password: you sign in with a link we send to
> your address. The link works once and expires after 15 minutes. Sign-in links and sign-in sessions are stored
> only as keyed hashes.
>
> **On your device.** When you sign in, a sign-in token is kept in your browser's local storage (or in the app) so
> that you stay signed in on that device for up to 60 days. It is not a cookie, it is sent only to our own server,
> and it is removed when you sign out. We set no tracking cookies for accounts.
>
> **E-mail we send.** A sign-in link when you ask for one, and, if you follow countries or topics, an e-mail
> update listing newly published items for them. Updates are plain text, contain no tracking pixels or tracked
> links, and are sent only when there is something new. Every update has a link that stops them, and you can
> change the frequency or switch them off in your account.
>
> **What we use it for.** Only to provide the account: saving items, following countries and topics, and sending
> the e-mails described above. Account data is not used for advertising or profiling, is not sold, and is not
> combined with Registry reports, which stay anonymous and are never linked to an account.
>
> **Legal basis.** Performance of the service you asked for when you created the account (Art. 6(1)(b) GDPR;
> the equivalent basis under the Swiss FADP).
>
> **How long we keep it.** Until you delete your account. Unused sign-in links are deleted a day after they
> expire, and expired sessions are deleted.
>
> **Deleting your account.** "Delete account" on the account page erases your e-mail address, saved items,
> follows, settings and the log of updates immediately and permanently. A newsletter subscription is separate
> and continues until you unsubscribe from it.
>
> **Who processes it.** Our hosting and database provider and our e-mail delivery provider, as listed in this
> policy. No one else receives account data.

## Ask aipolicy: the free question and the chat history (owner decision of 2 Dec 2026, DRAFT)

Shown on the privacy page under "Reader accounts" only while Ask aipolicy operates (`site/src/content/privacy.json`
`askChat`, DRAFT; docs/WORDING-PACK-LAUNCH.md "Ask aipolicy chat (owner, 2 Dec 2026)"). What is stored: one row per
account that used its free question (`ask_free_questions`: account, date, channel, state, cost; migration 374, deleted
with the account) and, as before, one row per answered request (`ask_requests`: date, mode, number of records, cost,
now also whether it was the free question). No question text, answer or address. The AI cost ledger
(`ai_ledger_entries`) keeps the amount of each answer under the account id, which no longer leads to anyone once the
account is deleted. Conversations are kept only in the reader's browser (localStorage `aipolicy_ask_chats:<pseudonym>`),
never on the server.

## Things the owner must fill in or confirm before publishing

1. **Processors.** Name the actual hosting/database provider and e-mail provider in the last paragraph (the
   existing policy's list), and confirm the location of processing.
2. **Legal basis wording** should be confirmed by whoever signs off the privacy policy (contract vs. consent for
   the e-mail updates; the text above treats updates as part of the requested service, with an opt-out in every
   e-mail and a default of *weekly*, which only starts once the reader follows something).
3. **Inactive accounts.** There is no automatic deletion of accounts that are never used again. If the policy
   should promise one (for example "accounts not used for 24 months are deleted"), it has to be built first.
4. **Backups.** A deleted account disappears from the live database at once but remains in nightly backups until
   they rotate out (30 days, see `api/README.md`). If the policy mentions backups elsewhere, the same sentence
   applies here.
5. **Page-view counter.** The site's anonymous page counter records `/account/` like any other page (path only,
   no identifier); it is not linked to the account.
6. **App store privacy forms.** With accounts, the app collects an e-mail address linked to the user ("Contact
   info → E-mail address", purpose "App functionality"). The App Store and Play Store data forms need updating
   (`app/README.md` currently says "Data not linked to you").
7. **Changelog.** If the privacy page changes, add a dated Changelog entry (CLAUDE.md rule 7).

## Wording already on the site (draft, `site/src/content/account/ui.json`)

The sign-in page says: accounts are free; what is stored; that there is no password; and links to `/privacy/`.
The e-mail updates are described as an "e-mail update" (daily or weekly digest of published items). They are not
the Intelligence Hub "real-time alerts", which stay "in build" (CLAUDE.md rule 4), and nothing is sold.
