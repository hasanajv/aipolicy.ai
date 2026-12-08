# Letter templates: review status (8 Dec 2026)

All 6 templates are **offline**. A template goes live only when Fable's two checks have passed (every sentence against the
law text; every translation); the database refuses anything else. These checks were not run in this build.

| Template | Covers | Status | What is missing |
|---|---|---|---|
| eu-gdpr | EU 27 (English text; official in IE, MT) | offline | Fable's law check of all sentences; translations into the other 22 official languages |
| eu-institutions-2018-1725 | EU institutions (Regulation 2018/1725) | offline | Article quotes; Fable's checks |
| uk-gdpr | United Kingdom | offline | Quotes; the version in force after the Data (Use and Access) Act 2025 not checked |
| no-personopplysningsloven | Norway | offline | Norwegian text not written; quotes; checks |
| ch-federal-dsg | Swiss federal (FADP/DSG) | offline | German, French and Italian texts not written; quotes; checks |
| ch-cantons | Five Swiss cantons | offline | Cantonal laws, texts and checks |

How to proceed: write the texts in `api/data/office-lookup/letter-templates.json`, load with
`npm run office-lookup -- templates`, have Fable check them and record the results (`recordCheck`), then they go live.
