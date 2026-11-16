# Intelligence Hub (platform pages): new public wording, 16 Nov 2026

New text on the new Intelligence Hub pages under /intelligence-hub/ (website; the pages are also in the app build). It is all in `site/src/content/hub/ui.json`; tell me any line to change. Nothing on existing pages was changed.

Rules followed: pre-launch tense (the Hub is "in development"); every figure is "verified in the Hub", never coverage claims; "No verified information yet" is always kept apart from "No regulation identified"; Ask Intelligence Hub and e-mail alerts are marked "in build" and are not offered as part of any subscription.

## Not changed — your decision

- **Link from the existing Intelligence Hub page** (`/intelligence-hub/`, copy unchanged). Proposed: a line under the hero, “Explore the database (in development) →” linking to `/intelligence-hub/overview/`.
- **Header navigation**: none added. Proposed: “Intelligence Hub” in the Services menu could point to `/intelligence-hub/overview/` once you approve the platform pages.
- **App**: the new pages are in the app build but not linked from the app tab bar. Proposed: the app's “Intelligence Hub” screen links to “Explore the database (in development)”.

## Per-country page titles and descriptions (generated)

- Title: “{Country}: AI governance profile — aipolicy Intelligence Hub”
- Header line: “AI governance profile · {subregion}, {region}”
- Description: “{name}: AI laws, strategies, institutions, implementation and international commitments, from verified official sources — aipolicy Intelligence Hub.”

## Shared across all hub pages

- `common.eyebrow`: “Intelligence Hub”
- `common.inDevelopment`: “In development”
- `common.devNote`: “The Intelligence Hub is in development. Only records verified by our editors appear here, so coverage is still being built and is uneven between countries.”
- `common.loading`: “Loading…”
- `common.error`: “This could not be loaded. Please try again later.”
- `common.offline`: “The Intelligence Hub database is not connected in this build.”
- `common.noVerified`: “No verified information yet”
- `common.noVerifiedNote`: “Nothing about this has been verified and published yet. This is not a finding that no regulation exists.”
- `common.noneIdentified`: “No regulation identified”
- `common.seeMethodology`: “How this is defined”
- `common.methodologyLink`: “Methodology”
- `common.lastVerified`: “Last verified”
- `common.verified`: “Verified”
- `common.verifiedBy.human`: “Verified by an editor”
- `common.verifiedBy.automatic`: “Verified by an automatic rule”
- `common.updated`: “Updated”
- `common.source`: “Source”
- `common.sources`: “Sources”
- `common.official`: “Official source”
- `common.international`: “International”
- `common.more`: “More”
- `common.all`: “All”
- `common.any`: “Any”
- `common.apply`: “Apply”
- `common.reset`: “Reset”
- `common.previous`: “Previous”
- `common.next`: “Next”
- `common.page`: “Page {n} of {m}”
- `common.results`: “{n} results”
- `common.result1`: “1 result”
- `common.open`: “Open”
- `common.close`: “Close”
- `common.save`: “Save”
- `common.saved`: “Saved”
- `common.share`: “Copy link”
- `common.copied`: “Link copied”
- `common.download`: “Download”
- `common.print`: “Print or save as PDF”
- `common.aiLabel`: “Analysis — drafted by AI from the sources, checked by an editor”
- `common.editorLabel`: “Analysis — written by an editor”
- `common.mixedLabel`: “Analysis — drafted by AI, edited by an editor”
- `common.officialBlock`: “From the official sources”
- `common.machineTranslation`: “Machine translation — the original-language text is authoritative”
- `common.dateUnknown`: “date not recorded”
- `common.kinds.legal`: “Legislation and regulation”
- `common.kinds.policy`: “Policy and strategy”
- `common.kinds.discussion`: “Political and institutional discussion”
- `common.kinds.consultation`: “Consultation”
- `common.kinds.enforcement`: “Enforcement”
- `common.kinds.court`: “Court decision”
- `common.kinds.agreement`: “International agreement”
- `common.kinds.research`: “Research and innovation”
- `common.aiRelation.ai_specific`: “AI-specific”
- `common.aiRelation.ai_provisions`: “AI provisions in a wider law”
- `common.aiRelation.indirect`: “Indirectly relevant to AI”
- `common.binding`: “Binding”
- `common.nonBinding`: “Not binding”
- `common.positionTypes.official_government`: “Official government position”
- `common.positionTypes.regulator`: “Regulatory authority”
- `common.positionTypes.parliamentary`: “Parliament”
- `common.positionTypes.political`: “Political commentary”
- `common.positionTypes.stakeholder`: “Stakeholder opinion”
- `common.positionTypes.media`: “Media reporting”
- `common.positionTypes.academic`: “Academic”
- `common.yesNo.yes`: “Yes”
- `common.yesNo.no`: “No”
- `common.yesNo.unknown`: “Not recorded”
- `common.yesNo.eu`: “EU law applies”
- `common.yesNo.none_recorded`: “None recorded”
- `common.yesNo.no_information`: “No verified information yet”
- `common.yesNo.none_identified`: “No regulation identified”
- `common.yesNo.none_exists`: “No regulation exists (official source)”
- `common.yesNo.status_uncertain`: “Exists, status uncertain”

## Hub navigation

- `nav.label`: “Intelligence Hub sections”
- `nav.items[0]`: “overview → Overview”
- `nav.items[1]`: “countries → Countries”
- `nav.items[2]`: “regulations → Regulations”
- `nav.items[3]`: “policies → Policies & Strategies”
- `nav.items[4]`: “institutions → Institutions”
- `nav.items[5]`: “developments → Developments”
- `nav.items[6]`: “implementation → Implementation”
- `nav.items[7]`: “international → International”
- `nav.items[8]`: “sectors → Sectors”
- `nav.items[9]`: “compare → Compare”
- `nav.items[10]`: “calendar → Calendar”
- `nav.items[11]`: “atlas → Atlas”
- `nav.items[12]`: “reports → Reports”
- `nav.items[13]`: “ask → Ask”
- `nav.items[14]`: “methodology → Methodology”

## Search box and search results page

- `search.label`: “Search the Intelligence Hub”
- `search.placeholder`: “Search countries, laws, institutions, developments…”
- `search.go`: “Search”
- `search.countries`: “Countries”
- `search.records`: “Records”
- `search.institutions`: “Institutions”
- `search.developments`: “Developments”
- `search.none`: “No verified results for this search yet.”
- `search.semantic`: “Includes meaning-based matches across languages.”
- `search.title`: “Search results”

## Watchlist (this browser only)

- `watch.title`: “Your watchlist”
- `watch.note`: “Saved in this browser only. We do not keep accounts, so nothing is sent to us.”
- `watch.follow`: “Follow”
- `watch.following`: “Following”
- `watch.empty`: “Follow countries and save records to find them here.”
- `watch.countries`: “Countries you follow”
- `watch.records`: “Saved records”
- `watch.searches`: “Saved searches”
- `watch.saveSearch`: “Save this search”
- `watch.alerts`: “E-mail alerts for followed countries — in build”
- `watch.remove`: “Remove”

## /intelligence-hub/overview/ — global dashboard

- `overview.title`: “Global AI governance at a glance”
- `overview.lede`: “A research database of AI laws, strategies, institutions and their implementation, built for every country in the world. Every figure below is calculated from records our editors have verified against official sources.”
- `overview.indicatorsTitle`: “Verified indicators”
- `overview.indicatorsNote`: “Counts of countries with at least one verified, published record that meets the definition. A country without a record may still have one we have not verified yet.”
- `overview.developmentsTitle`: “New developments”
- `overview.d7`: “last 7 days”
- `overview.d30`: “last 30 days”
- `overview.d90`: “last 90 days”
- `overview.mapTitle`: “World map”
- `overview.latestTitle`: “Latest developments”
- `overview.latestEmpty`: “No verified developments yet.”
- `overview.upcomingTitle`: “Upcoming milestones”
- `overview.upcomingEmpty`: “No verified upcoming milestones yet.”
- `overview.recentTitle`: “Recently updated profiles”
- `overview.highlightsTitle`: “Highlights”
- `overview.highlightsNote`: “Observations generated automatically from verified records by fixed rules. Each one links to the records behind it.”
- `overview.highlightsEmpty`: “No highlights yet: they appear as verified records accumulate.”
- `overview.stagesTitle`: “Development stage of AI-specific legislation”
- `overview.allDevelopments`: “All developments”
- `overview.calendar`: “Calendar”
- `overview.totals`: “{records} verified records · {institutions} institutions · {sources} monitored sources”
- `overview.lastCrawl`: “Last source check”
- `overview.lastVerified`: “Last verification”

## World map (overview and countries)

- `map.label`: “World map of AI governance”
- `map.layer`: “Show”
- `map.group`: “Highlight”
- `map.noGroup`: “All countries”
- `map.layers.stage`: “Development stage”
- `map.layers.ai_law`: “AI-specific legislation”
- `map.layers.strategy`: “National AI strategy”
- `map.layers.proposals`: “Active legislative proposals”
- `map.layers.sandbox`: “Regulatory sandbox”
- `map.layers.institution`: “Dedicated AI institution”
- `map.layers.enforcement`: “Implementation or enforcement”
- `map.layers.recent`: “Developments in the last 90 days”
- `map.has`: “Recorded”
- `map.hasNot`: “Not recorded”
- `map.outside`: “Outside the selected group”
- `map.noData`: “No verified information yet”
- `map.euApplies`: “EU AI law applies directly”
- `map.hint`: “Select a country to open its profile. The full list of countries is below the map.”
- `map.legend`: “Legend”
- `map.tooltipRecords`: “{n} verified records”

## /intelligence-hub/countries/

- `countries.title`: “Countries”
- `countries.lede`: “Every country has a profile, from the first day. How deeply we have researched it so far is shown by its coverage score — not how much it regulates.”
- `countries.filter`: “Find a country”
- `countries.region`: “Region”
- `countries.stage`: “Stage”
- `countries.records`: “Verified records”
- `countries.coverage`: “Coverage”
- `countries.updated`: “Updated”
- `countries.allRegions`: “All regions”

## /intelligence-hub/countries/<country>/ — country profile (199 pages)

- `profile.titleSuffix`: “AI governance profile”
- `profile.descTemplate`: “{name}: AI laws, strategies, institutions, implementation and international commitments, from verified official sources — aipolicy Intelligence Hub.”
- `profile.region`: “Region”
- `profile.groups`: “Member of”
- `profile.stage`: “Development stage of AI-specific legislation”
- `profile.counts.legal`: “Legal instruments”
- `profile.counts.policies`: “Policies and strategies”
- `profile.counts.proposals`: “Active proposals”
- `profile.counts.institutions`: “Institutions”
- `profile.counts.consultations`: “Open consultations”
- `profile.counts.discussions`: “Discussions”
- `profile.coverage`: “Coverage of our research”
- `profile.coverageParts.sources`: “Official sources monitored”
- `profile.coverageParts.activity`: “Documents in the last 90 days”
- `profile.coverageParts.verified`: “Verified records”
- `profile.coverageParts.recency`: “Recency of verification”
- `profile.coverageNote`: “Coverage measures how well we have researched this country, not how much it regulates.”
- `profile.gaps`: “Known gaps”
- `profile.researchNote`: “Research note”
- `profile.briefing`: “Intelligence briefing”
- `profile.briefingNote`: “Drafted by AI from the verified records listed, checked and published by an editor. Data as of {date}.”
- `profile.briefingRefs`: “Records cited”
- `profile.sections.legal`: “Legislation and regulation”
- `profile.sections.eu`: “EU law that applies directly”
- `profile.sections.policy`: “National AI strategies and policies”
- `profile.sections.research`: “Research and innovation (not regulation)”
- `profile.sections.institutions`: “Institutions and governance actors”
- `profile.sections.implementation`: “Implementation and enforcement”
- `profile.sections.enforcement`: “Enforcement actions and court decisions”
- `profile.sections.discussion`: “Political and institutional discussion”
- `profile.sections.consultation`: “Consultations”
- `profile.sections.international`: “International cooperation and commitments”
- `profile.sections.sectors`: “AI governance by sector”
- `profile.sections.chronology`: “Chronology”
- `profile.sections.findings`: “Research findings”
- `profile.euNote`: “As an EU member state, {name} is bound by EU regulations such as the AI Act directly. They are recorded once, under the European Union.”
- `profile.discussionNote`: “Each item is labelled by whose position it is. Official government positions are kept apart from political commentary, stakeholder opinion and media reporting.”
- `profile.atTitle`: “State of regulation on a date”
- `profile.atLabel`: “Date”
- `profile.atGo`: “Show”
- `profile.atUnknown`: “No dates recorded”
- `profile.atNotYet`: “Not yet introduced”
- `profile.atNote`: “Reconstructed from the dates recorded for each instrument.”
- `profile.chronoFilter`: “Show”
- `profile.chronoAll`: “All developments”
- `profile.role`: “Role”
- `profile.framework`: “Framework”
- `profile.signed`: “Signed”
- `profile.ratified`: “Ratified”
- `profile.powers`: “Supervisory powers”
- `profile.enforcementPowers`: “Enforcement powers”
- `profile.mandate`: “Mandate”
- `profile.website`: “Website”
- `profile.targets`: “Targets and progress”
- `profile.noTargets`: “No measurable targets recorded.”
- `profile.findingsNote`: “When no record exists, researchers record what the search found. These findings are different and are never merged:”
- `profile.sectorsEmpty`: “No sector-specific records yet.”
- `profile.notFound`: “This country is not in the database.”

## /intelligence-hub/record/ — record page

- `record.notFound`: “This record is not available.”
- `record.merged`: “This record was merged into another record.”
- `record.goMerged`: “Open the current record”
- `record.originalTitle`: “Original title”
- `record.type`: “Type”
- `record.status`: “Status”
- `record.institution`: “Responsible institution”
- `record.country`: “Country”
- `record.dates.announced_on`: “Announced”
- `record.dates.introduced_on`: “Introduced”
- `record.dates.adopted_on`: “Adopted”
- `record.dates.published_on`: “Published”
- `record.dates.in_force_on`: “In force”
- `record.dates.applicable_on`: “Fully applicable”
- `record.dates.enforcement_on`: “Enforcement from”
- `record.dates.ends_on`: “Ends”
- `record.facts.scope`: “Scope of application”
- `record.facts.regulated_entities`: “Regulated entities”
- `record.facts.technologies`: “AI systems and technologies”
- `record.facts.risk_classification`: “Risk classification”
- `record.facts.main_obligations`: “Main obligations”
- `record.facts.transparency`: “Transparency”
- `record.facts.human_oversight`: “Human oversight”
- `record.facts.data_governance`: “Data governance”
- `record.facts.accountability`: “Accountability”
- `record.facts.rights_implications`: “Fundamental rights”
- `record.facts.penalties`: “Penalties and enforcement”
- `record.facts.objectives`: “Strategic objectives”
- `record.facts.budget`: “Budget”
- `record.facts.responsibilities`: “Implementation responsibilities”
- `record.facts.speaker`: “Institution or speaker”
- `record.facts.main_positions`: “Main positions”
- `record.analysis.summary`: “Summary”
- `record.analysis.summary_detail`: “Detailed summary”
- `record.analysis.key_provisions`: “Key provisions”
- `record.analysis.implications`: “Policy implications”
- `record.officialUrl`: “Official document”
- `record.provisions`: “Provisions”
- `record.provisionsNote`: “Verbatim from the official text, in its original language.”
- `record.milestones`: “Milestones”
- `record.implementation`: “Implementation”
- `record.relationships`: “Related records”
- `record.rel.amends`: “amends”
- `record.rel.implements`: “implements”
- `record.rel.replaces`: “replaces”
- `record.rel.supersedes`: “supersedes”
- `record.rel.refers_to`: “refers to”
- `record.rel.implements_agreement`: “implements”
- `record.rel.updates`: “updates”
- `record.rel.consultation_for`: “is a consultation on”
- `record.rel.enforces`: “enforces”
- `record.rel.interprets`: “interprets”
- `record.rel.related`: “is related to”
- `record.evidence`: “Evidence”
- `record.evidenceNote`: “Every fact above is backed by at least one source. Quotes are verbatim; “found in text” means our system matched the quote word for word in the retrieved document.”
- `record.ev.field`: “Supports”
- `record.ev.source`: “Source”
- `record.ev.grade`: “Grade”
- `record.ev.quote`: “Quote”
- `record.ev.retrieved`: “Retrieved”
- `record.ev.found`: “Found in text”
- `record.ev.human`: “Checked by an editor”
- `record.documents`: “Source documents”
- `record.versions`: “Version history”
- `record.version`: “Version {n}”
- `record.diffTitle`: “Compare versions”
- `record.diffFrom`: “From”
- `record.diffTo`: “To”
- `record.diffFields`: “Changes to the record”
- `record.diffDoc`: “Changes to the source document”
- `record.diffNone`: “No differences between these versions.”
- `record.diffDocNone`: “Only one copy of this document has been retrieved, so there is nothing to compare yet.”
- `record.added`: “added”
- `record.removed`: “removed”
- `record.datesNew`: “New dates in the later version”
- `record.institutions`: “Institutions”
- `record.developments`: “Developments”
- `record.title2`: “Record”

## /regulations/ and /policies/

- `lists.regulations.title`: “Global regulations”
- `lists.regulations.lede`: “AI-specific laws and regulations, AI provisions in wider laws, bills, decrees, executive orders, guidance and binding decisions — with their exact legal status.”
- `lists.policies.title`: “Policies and strategies”
- `lists.policies.lede`: “National AI strategies, action plans and policy frameworks. Research and innovation programmes are listed separately, so innovation policy is not mistaken for regulation.”
- `lists.policies.research`: “Research and innovation programmes”
- `lists.filters.country`: “Country”
- `lists.filters.group`: “Region or organisation”
- `lists.filters.status`: “Status”
- `lists.filters.type`: “Type”
- `lists.filters.sector`: “Sector”
- `lists.filters.theme`: “Theme”
- `lists.filters.language`: “Original language”
- `lists.filters.grade`: “Best source grade”
- `lists.filters.verification`: “Verification”
- `lists.filters.ai`: “Relation to AI”
- `lists.filters.since`: “From”
- `lists.filters.until`: “To”
- `lists.filters.q`: “Keywords”
- `lists.filters.sort`: “Sort”
- `lists.filters.sortDate`: “Latest first”
- `lists.filters.sortTitle`: “Title”
- `lists.filters.sortUpdated`: “Recently updated”
- `lists.filters.category`: “Type of development”
- `lists.filters.institution`: “Institution”
- `lists.empty`: “No verified records match these filters yet.”

## /institutions/ and /institution/

- `institutions.title`: “Institutions”
- `institutions.lede`: “Ministries, AI authorities, data protection authorities, AI offices, parliamentary committees and other bodies that govern AI.”
- `institutions.type`: “Type”
- `institutions.records`: “Linked records”
- `institutions.notFound`: “This institution is not available.”
- `institutions.legalBasis`: “Legal basis”
- `institutions.established`: “Established”
- `institutions.title2`: “Institution”

## /developments/

- `developments.title`: “Global developments”
- `developments.lede`: “A continuously updated feed of verified AI governance developments: new bills and laws, consultations, guidance, enforcement, court decisions, strategies, institutions and agreements.”
- `developments.event`: “Event”
- `developments.published`: “Reported”
- `developments.significance`: “Routine | Notable | Major”
- `developments.status`: “Status after”
- `developments.confidence`: “Confidence”
- `developments.grade`: “Source grade”
- `developments.record`: “Record”

## /implementation/

- `implementation.title`: “Implementation tracker”
- `implementation.lede`: “Adoption is not implementation. For each adopted AI law, what has actually happened since: implementing acts, guidance, appointments, sandboxes, enforcement — and milestones that passed without confirmation.”
- `implementation.met`: “met”
- `implementation.scheduled`: “scheduled”
- `implementation.delayed`: “delayed or missed”
- `implementation.unconfirmed`: “passed, not confirmed”
- `implementation.updates`: “Implementation steps”
- `implementation.enforcement`: “Enforcement or court records”
- `implementation.empty`: “No adopted AI laws with verified records yet.”

## /international/

- `international.title`: “International governance”
- `international.lede`: “International agreements on AI and each country's participation: signatory, party, member, participant, observer or implementing jurisdiction.”
- `international.agreements`: “Agreements and frameworks”
- `international.commitments`: “Country commitments”
- `international.organisations`: “Organisations and groupings”
- `international.members`: “{n} members”
- `international.emptyAgreements`: “No verified agreements yet.”
- `international.emptyCommitments`: “No verified commitments yet.”

## /sectors/ and /sector/

- `sectors.title`: “Sectoral intelligence”
- `sectors.lede`: “AI governance by policy area: laws, policies, institutions and developments that concern a sector.”
- `sectors.records`: “{n} records”
- `sectors.countries`: “{n} countries”
- `sectors.developments`: “{n} developments”
- `sectors.controversies`: “Enforcement and court decisions”
- `sectors.notFound`: “This sector is not available.”
- `sectors.title2`: “Sector”

## /compare/

- `compare.title`: “Compare countries and regions”
- `compare.lede`: “Side by side, dimension by dimension, from verified records. Each value links to the records behind it. No ranking is calculated.”
- `compare.countries`: “Countries”
- `compare.regions`: “Regions”
- `compare.add`: “Add”
- `compare.addCountry`: “Add a country”
- `compare.addRegion`: “Add a region”
- `compare.remove`: “Remove {name}”
- `compare.pick`: “Choose at least one country or region.”
- `compare.dimension`: “Dimension”
- `compare.share`: “{n} of {of}”
- `compare.withInfo`: “With verified information”
- `compare.stageDist`: “Stages”
- `compare.convergence`: “Convergence and divergence”
- `compare.convergenceLabel`: “Analysis — computed from recorded features, not a judgement”
- `compare.clusters`: “Groups of similar approaches”
- `compare.similar`: “Most similar pairs”
- `compare.different`: “Most different pairs”
- `compare.shared`: “Shared features”
- `compare.trends`: “Trends over time”
- `compare.trendsNote`: “Verified records per year by governance theme.”
- `compare.noTrends`: “Not enough dated records yet to show trends.”
- `compare.noClusters`: “Not enough recorded features yet to compare approaches.”
- `compare.table`: “Show as a table”
- `compare.year`: “Year”
- `compare.records`: “Records”

## /calendar/

- `calendar.title`: “AI regulation calendar”
- `calendar.lede`: “Upcoming compliance deadlines, entry-into-force and application dates, consultation deadlines, votes and reviews, from verified records.”
- `calendar.from`: “From”
- `calendar.to`: “To”
- `calendar.empty`: “No verified milestones in this period.”
- `calendar.kinds.entry_into_force`: “Entry into force”
- `calendar.kinds.applicability`: “Application date”
- `calendar.kinds.compliance_deadline`: “Compliance deadline”
- `calendar.kinds.implementation_deadline`: “Implementation deadline”
- `calendar.kinds.consultation_close`: “Consultation closes”
- `calendar.kinds.review`: “Review”
- `calendar.kinds.vote`: “Vote”
- `calendar.kinds.reporting`: “Reporting”
- `calendar.kinds.event`: “Event”
- `calendar.kinds.other`: “Milestone”

## /atlas/

- `atlas.title`: “AI governance atlas”
- `atlas.lede`: “How countries, institutions, laws and international agreements connect. Drag to explore; the list below the graph shows the same connections.”
- `atlas.filter`: “Country”
- `atlas.allCountries`: “All countries”
- `atlas.list`: “Connections as a list”
- `atlas.legend.country`: “Country”
- `atlas.legend.record`: “Law or policy”
- `atlas.legend.agreement`: “Agreement”
- `atlas.legend.institution`: “Institution”
- `atlas.legend.framework`: “International framework”
- `atlas.empty`: “No verified connections yet.”

## /reports/

- `reports.title`: “Research reports”
- `reports.lede`: “Build a structured report from verified records: choose countries, regions, sectors and a period. Every report states its method, coverage limits, references and the time the data was extracted.”
- `reports.countries`: “Countries”
- `reports.regions`: “Regions”
- `reports.sectors`: “Sectors”
- `reports.kinds`: “Record types”
- `reports.from`: “From”
- `reports.to`: “To”
- `reports.titleLabel`: “Report title (optional)”
- `reports.build`: “Build report”
- `reports.building`: “Building…”
- `reports.word`: “Download Word (.docx)”
- `reports.export`: “Data exports”
- `reports.exportNote`: “Structured data with sources, for research use.”
- `reports.csv`: “CSV”
- `reports.json`: “JSON”
- `reports.extracted`: “Data extracted”
- `reports.method`: “Method”
- `reports.limits`: “Coverage limitations”
- `reports.references`: “References”
- `reports.comparison`: “Comparison”
- `reports.noRecords`: “No verified records yet (no information found — not a finding of no regulation).”
- `reports.pick`: “Choose at least one country, region or sector.”

## /ask/ — Ask Intelligence Hub (in build)

- `ask.title`: “Ask Intelligence Hub”
- `ask.badge`: “In build”
- `ask.lede`: “A research assistant that answers questions from our verified records and the official documents behind them, with a citation for every factual statement.”
- `ask.notice`: “This assistant is in build. It is not part of any subscription. Check every answer against the sources it cites.”
- `ask.label`: “Your question”
- `ask.placeholder`: “For example: Which countries in the Western Balkans have a national AI strategy?”
- `ask.ask`: “Ask”
- `ask.asking`: “Searching the records…”
- `ask.filters`: “Limit to”
- `ask.fact`: “From the records”
- `ask.analysis`: “Interpretation”
- `ask.gaps`: “What the records do not cover”
- `ask.sources`: “Sources used”
- `ask.followups`: “Follow-up questions”
- `ask.unavailable`: “The assistant is not available at the moment.”
- `ask.rateLimited`: “Too many questions in a short time. Please try again later.”
- `ask.examples`: “Which countries have adopted AI-specific legislation? | Which countries regulate AI in public welfare administration? | What are the latest AI governance developments in the Western Balkans? | Which governments have a dedicated AI supervisory institution?”

## /methodology/

- `methodology.title`: “Methodology”
- `methodology.lede`: “How the Intelligence Hub collects, verifies, classifies and counts. Every indicator on this site is computed from verified records by the rules on this page.”
- `methodology.toc`: “On this page”
- `methodology.how`: “How a record is made”
- `methodology.howSteps`: “Official sources are monitored automatically: government and regulator websites, parliaments, official gazettes, courts and international organisations. Robots.txt and site terms are respected; nothing behind a login or paywall is collected. | Each new or changed document is read by a language model that proposes structured facts. Every fact must come with a verbatim quote from the document; facts without a quote found word for word are removed automatically. | An editor compares the proposal side by side with the original document and approves, corrects or rejects it. New laws, changes of legal status and uncertain classifications always need a person. | Approved records keep every previous version, the reason for each change and the sources behind each field. | Official pages of published records are re-read regularly; a change produces a new proposal, never a silent overwrite.”
- `methodology.aiTitle`: “What is AI-generated”
- `methodology.aiText`: “Summaries, key provisions and implications are drafted by AI from the source documents and checked by an editor; they are labelled on every page and are not the legal text. Translations are machine translations unless stated otherwise; the original-language text is authoritative. Briefings and answers from the assistant are generated from verified records and cite them.”
- `methodology.indicators`: “Indicators”
- `methodology.institutionRule`: “Dedicated AI supervisory institution”
- `methodology.stages`: “Development stages”
- `methodology.statuses`: “Legal status”
- `methodology.statusesNote`: “Adoption is not entry into force, and entry into force is not full applicability.”
- `methodology.grades`: “Source grades”
- `methodology.gradesNote`: “A grade describes the kind of source, not whether a fact is certain. Legal status is only ever established from official sources.”
- `methodology.findings`: “When nothing is recorded”
- `methodology.coverage`: “Coverage score”
- `methodology.regions`: “Regions and groupings”
- `methodology.members`: “{n} members”
- `methodology.limits`: “Limits”
- `methodology.limitsList`: “Coverage is incomplete and uneven: we research priority countries first and more often. | A country with few records is not a country with little regulation. | Indicators count countries, not the strength or quality of their rules. They are not rankings. | Sources in some languages and scripts are harder to monitor automatically; such gaps are recorded per country.”

## Added after the request for country-specific coverage (country profile, `ui.json` → profile)

- `sections.euNational`: “{name}: national measures under EU AI law”
- `euNationalNote`: “What {name} itself has done in relation to EU AI law: national implementing laws, the authorities it designated, national sandboxes, guidance and parliamentary debate. Recorded under {name}, separately from the EU regulation.”
- `euNationalEmpty`: “No national measure of {name} linked to EU AI law has been verified yet. This is not a finding that there is none.”

## Proposed Changelog entry (not added yet — needs your approval)

v1.9.0 · Intelligence Hub · “The Intelligence Hub becomes a source-based database of AI governance in every country”
- Every country has a profile page; what is shown is limited to information verified against its sources, and each page says when it was last verified.
- Information is collected from official sources (governments, parliaments, gazettes, regulators, courts, international organisations) and, for context and debate, from each country's press and civil society, in their own languages.
- Each fact links to the document and passage it comes from. Summaries drafted by AI are labelled and checked by an editor; they are not the legal text.
- “No verified information yet” is kept apart from “no regulation identified”.
- Ask Intelligence Hub and e-mail alerts are in build.
