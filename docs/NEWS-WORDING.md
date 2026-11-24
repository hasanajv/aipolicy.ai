# AIPolicy News — wording (APPROVED 24 Nov 2026)

**Approved** by the owner on 24 Nov 2026 (approval pack A3.2 and A3.3, "All recommended"), with one condition: an editor
approves every article until the owner decides otherwise (setting `news.editor_approves_every_article`, on; automatic
publication cannot be switched on while it is on, so `article.disclosureAutomatic` is not shown). The list below is the
wording as it was submitted.

Every visible string added by the AIPolicy News redesign of the website and the app. None of it is approved copy until you say so. Source of truth: `site/src/content/news/ui.json` (edit there; this list is generated from it).

Points to check in particular:

- **AI disclosure** (`article.disclosureEditor`, `article.disclosureAutomatic`, `article.disclosureShort`): articles are written with AI assistance from the listed sources, nobody was interviewed, and either an editor or the automatic checks approved publication. No journalist names are shown; the byline is "AIPolicy News".
- **Bookmarks** (`bookmarks.intro`, `article.saveNote`): saved on this device only, because there are no reader accounts.
- **Notifications** (`app.notificationsIntro` and the `app.notify*` strings): opt-in per device; shown as "not available yet" until push keys are configured on the API.
- **Most read** (`mostRead`, `mostReadNote`): appears only when the API reports enough real page views (it returns nothing otherwise).
- **Newsletter box** (`newsletterTitle` "AIPolicy Weekly", `newsletterIntro`): uses the existing double opt-in sign-up; the name anticipates the AIPolicy Weekly newsletter being built separately.
- **Section names and descriptions** (`categories`): the seven sections from the brief. When the site is built with the API reachable, the API's categories (editable in the admin panel) are used for section pages.
- **Page moves**: AIPolicy News now lives at `/news/`. The existing "In the news" press page moved unchanged from `/news/` to `/in-the-news/` (footer and app "More" links updated; link text unchanged). `/newsroom/` and old `/newsroom/story/?id=` links redirect to the new pages. The header button "AI Policy News" now points to `/news/` (label unchanged).

| Key | Text |
|---|---|
| `name` | AIPolicy News |
| `tagline` | The most important AI developments worldwide |
| `description` | AIPolicy News reports the most important developments in AI governance, regulation, politics, technology, research and society, written from attributed sources. |
| `home` | News home |
| `sectionsLabel` | Sections |
| `menu` | Menu |
| `searchLabel` | Search AIPolicy News |
| `searchPlaceholder` | Search articles |
| `searchButton` | Search |
| `breaking` | Breaking |
| `topStories` | Top stories |
| `latest` | Latest |
| `loadMore` | Load more |
| `pages` | Pages |
| `prevPage` | Previous page |
| `nextPage` | Next page |
| `loading` | Loading… |
| `readMore` | Read the article |
| `minRead` | min read |
| `via` | Reported by |
| `updated` | Updated |
| `published` | Published |
| `regionsTitle` | By region |
| `regionsIntro` | AI developments by where they happen. |
| `articlesCount` | articles in the last 90 days |
| `mostRead` | Most read |
| `mostReadNote` | Based on page views in the last seven days. |
| `briefing` | Daily Briefing |
| `briefingIntro` | The day's most important AI developments in brief, written from the articles AIPolicy News published. |
| `briefingArchive` | Earlier briefings |
| `briefingNone` | No briefing has been published yet. One appears once at least two articles are published in a day. |
| `briefingRead` | Read the Daily Briefing |
| `sectionMore` | More in this section |
| `sectionEmpty` | No articles in this section yet. |
| `regionEmpty` | No articles for this region yet. |
| `empty` | No articles have been published yet. |
| `emptyNote` | AIPolicy News publishes a small number of articles each day, chosen for their importance. The first articles will appear here once they are published. |
| `offline` | The news could not be loaded. Check your connection and try again. |
| `retry` | Try again |
| `notFound` | This article could not be found. It may have been moved or taken down. |
| `backToNews` | Back to AIPolicy News |
| `newsletterTitle` | AIPolicy Weekly |
| `newsletterIntro` | A weekly briefing on what mattered in AI governance, research and technology. Confirm by e-mail; unsubscribe with one click. |
| `newsletterLabel` | Your e-mail address |
| `newsletterPlaceholder` | you@example.org |
| `newsletterButton` | Subscribe |
| `newsletterThanks` | Thank you. Check your inbox to confirm your subscription. |
| `newsletterOffline` | The sign-up is not connected yet on this version of the site. |
| `newsletterError` | Something went wrong. Please try again later. |
| `newsletterRate` | Too many attempts. Please try again in a few minutes. |
| `regions.europe` | Europe |
| `regions.north_america` | North America |
| `regions.latin_america` | Latin America |
| `regions.asia_pacific` | Asia-Pacific |
| `regions.middle_east` | Middle East |
| `regions.africa` | Africa |
| `regions.global` | Global |
| `categories[0].name` | AI Policy & Regulation |
| `categories[0].description` | AI laws, regulation, national strategies, regulators, governance frameworks, accountability, transparency, public administration. |
| `categories[1].name` | Global AI Politics |
| `categories[1].description` | Government decisions, international competition, US–China, European governance, AI diplomacy, defence and national security, cooperation. |
| `categories[2].name` | Technology & Innovation |
| `categories[2].description` | Major model releases, infrastructure and compute, chips, generative AI, robotics, agents, breakthroughs, partnerships and acquisitions. |
| `categories[3].name` | AI Research |
| `categories[3].description` | Academic research, scientific discoveries, evaluation, fundamental capabilities, AI in science. |
| `categories[4].name` | AI Business |
| `categories[4].description` | Investment, start-ups, markets, infrastructure investment, adoption, corporate strategy, economic developments. |
| `categories[5].name` | AI & Society |
| `categories[5].description` | Employment, inequality, education, healthcare, democracy, human rights, public services, social protection, development. |
| `categories[6].name` | AI Safety & Ethics |
| `categories[6].description` | AI safety research and regulation, alignment, algorithmic discrimination, incidents, ethics. |
| `international` | International |
| `europeanUnion` | European Union |
| `article.byline` | AIPolicy News |
| `article.disclosureTitle` | How this article was made |
| `article.disclosureEditor` | This article was written with AI assistance from the sources listed below and reviewed by an AIPolicy News editor before publication. It is a summary of reporting and official material by others; AIPolicy News did not interview anyone for it. |
| `article.disclosureAutomatic` | This article was written with AI assistance from the sources listed below and published after automatic checks that every fact, number and date appears in those sources. It is a summary of reporting and official material by others; AIPolicy News did not interview anyone for it. |
| `article.disclosureShort` | AI-assisted, from attributed sources |
| `article.sourcesTitle` | Sources |
| `article.sourcesIntro` | This article is based on the following reporting and official material. Follow the links to read the originals. |
| `article.official` | Official source |
| `article.originalTitle` | Original title |
| `article.correction` | Correction |
| `article.update` | Update |
| `article.relatedIntel` | Related Intelligence |
| `article.relatedIntelIntro` | What the AIPolicy Intelligence Hub holds on this subject. |
| `article.countryProfile` | Country profile |
| `article.instruments` | Instruments and policies |
| `article.developments` | Recent developments |
| `article.related` | Related articles |
| `article.previous` | Previous article |
| `article.next` | Next article |
| `article.share` | Share |
| `article.copied` | Link copied |
| `article.save` | Save |
| `article.saved` | Saved |
| `article.saveNote` | Saved articles are kept on this device only. |
| `article.imageLicence` | Licence |
| `article.imageSource` | Image source |
| `article.coverLabel` | Section cover |
| `search.title` | Search |
| `search.intro` | Search all published AIPolicy News articles. |
| `search.query` | Search terms |
| `search.category` | Section |
| `search.region` | Region |
| `search.country` | Country |
| `search.from` | From |
| `search.to` | To |
| `search.sort` | Sort by |
| `search.sortDate` | Newest first |
| `search.sortRelevance` | Most relevant |
| `search.any` | Any |
| `search.apply` | Search |
| `search.reset` | Clear |
| `search.results` | results |
| `search.result` | result |
| `search.none` | No articles match your search. |
| `bookmarks.title` | Saved articles |
| `bookmarks.intro` | Articles you save are stored in this browser on this device. There are no accounts on AIPolicy News, so saved articles do not follow you to other devices. |
| `bookmarks.none` | You have not saved any articles yet. Use Save on an article to keep it here. |
| `bookmarks.remove` | Remove |
| `bookmarks.offlineNote` | Saved articles can be read without a connection in the aipolicy app. |
| `app.tabs.top` | Top |
| `app.tabs.latest` | Latest |
| `app.tabs.sections` | Sections |
| `app.tabs.saved` | Saved |
| `app.tabs.search` | Search |
| `app.countryFilter` | Country |
| `app.allCountries` | All countries |
| `app.notifications` | Notifications |
| `app.notificationsIntro` | Get a notification on this device for breaking news or the Daily Briefing. Nothing is sent unless you turn it on, and you can turn it off at any time. |
| `app.notifyBreaking` | Breaking news |
| `app.notifyBriefing` | Daily Briefing |
| `app.notifyOn` | Turn on notifications |
| `app.notifyOff` | Turn off notifications |
| `app.notifyActive` | Notifications are on for this device. |
| `app.notifyDenied` | Notifications are blocked in your browser or device settings. |
| `app.notifyUnavailable` | Notifications are not available yet. |
| `app.notifyUnsupported` | This device does not support web notifications. |
| `app.notifyError` | Notifications could not be turned on. Please try again later. |
| `app.offlineSaved` | You are offline. This is the copy saved on your device. |
| `redirect` | AIPolicy News has moved. If you are not redirected, |
| `redirectLink` | go to AIPolicy News |

## AIPolicy Weekly (DRAFT — awaiting approval)

New pages: `/newsletter/` (archive), `/newsletter/edition/?n=` (one edition), `/newsletter/preferences/?token=` (e-mail preferences). Source: `site/src/content/weekly/ui.json`. The existing `/newsletter/confirm/` and `/newsletter/unsubscribe/` pages are unchanged.

| Key | Text (DRAFT) |
|---|---|
| `name` | AIPOLICY WEEKLY |
| `tagline` | Your Weekly Briefing on Global Artificial Intelligence |
| `archiveTitle` | AIPolicy Weekly |
| `archiveIntro` | Every edition sent to subscribers, from the first. Each one covers a week of developments in AI governance, regulation, research, technology and society. |
| `archiveEmpty` | No editions published yet. |
| `archiveEmptyNote` | The first edition will appear here once it has been sent to subscribers. |
| `archiveFailed` | The archive could not be loaded. Please try again later. |
| `archiveOffline` | The archive is not connected yet on this version of the site. |
| `edition` | No. |
| `period` | Reporting period |
| `pages` | pages |
| `readOnline` | Read online |
| `pdf` | PDF |
| `sectionsLabel` | Sections |
| `sections.policy` | Global AI policy and regulation |
| `sections.research` | Research, technology and innovation |
| `sections.society` | AI and society |
| `sections.watch` | What to watch and platform intelligence |
| `keyDevelopments` | Key developments |
| `atAGlance` | This week at a glance |
| `editorsNote` | Editor’s note. |
| `whyItMatters` | Why it matters. |
| `next` | Next. |
| `fromThePlatform` | From the platform |
| `watchNext` | What to watch next week |
| `comingUp` | Coming up |
| `sources` | Sources |
| `onAipolicy` | on AIPolicy |
| `disclosure` | AIPolicy Weekly is an AI-assisted editorial briefing: it is written with AI from records the platform has published or approved for public communication, checked automatically, and read and approved by an editor before it is sent. It involves no original interviews. Every factual statement is linked to its source. |
| `corrections` | Spotted an error? Tell us through the |
| `contactPage` | contact page |
| `allEditions` | All editions |
| `previous` | Previous edition |
| `share` | Share |
| `copied` | Link copied |
| `save` | Save |
| `saved` | Saved |
| `savedNote` | Saved on this device only. |
| `notFound` | This edition could not be found. |
| `loading` | Loading the edition… |
| `prefsTitle` | Your e-mail preferences |
| `prefsIntro` | Choose what AIPolicy Weekly covers for you. Every edition is sent once a week, in English. |
| `prefsTopics` | Sections you want |
| `prefsTopicsNote` | Leave all unticked to receive every section. |
| `prefsFrequency` | How often |
| `prefsWeekly` | Weekly |
| `prefsLanguage` | Language |
| `prefsEnglish` | English |
| `prefsSave` | Save preferences |
| `prefsSaved` | Your preferences are saved. |
| `prefsInvalid` | This link is not valid or has expired. Use the link in your most recent edition. |
| `prefsFailed` | Your preferences could not be saved. Please try again later. |
| `prefsUnsubscribe` | Stop receiving AIPolicy Weekly |
| `prefsUnsubscribeNote` | Unsubscribing removes your address; we keep only a scrambled fingerprint so it is never e-mailed again. |
| app More tab, Resources group | AIPolicy Weekly (new link to `/newsletter/`) |

The archive page reuses the AIPolicy News sign-up box (`newsletterTitle` … `newsletterRate` above). The e-mail, web and PDF editions are rendered by the API template (`api/src/weekly/render.ts`); their fixed wording (masthead, section titles, disclosure, footer) is the same as the keys above.
