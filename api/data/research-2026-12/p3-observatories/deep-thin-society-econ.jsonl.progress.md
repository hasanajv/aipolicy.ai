# deep-thin-society-econ: progress (B2 deep research, thin sections, 8 Dec 2026)
Output: deep-thin-society-econ.jsonl (ids obs-2026-12-b3-tse-NNN), leads in deep-thin-society-econ-leads.jsonl.
Slice: AI & Society observatory: official AI-adoption statistics, labour-market studies (ILO, IMF, OECD, central banks), peer-reviewed RCTs (productivity, education), ministries' AI-in-schools guidance.
Shapes: (1) publication/value records in the shared observatory shape (-> observatory developments, as r2 society);
(2) API series -> record_dataset socioeconomic-indicators with the definition's own fields (no tracker/record_type, so the importer takes the fields as they are);
(3) RCTs -> record_dataset socioeconomic-evidence with definition fields (publication_id not_recorded: a Research Publications record must be made first; DOI given).
Tools: scratchpad/tse/tools (fetch.sh, add.py verifies quotes word for word, dedups, archive lookup, appends one line).
## Done
- tse-001..026: StatCan Daily (3), US Census WP + BTOS AI supplement release, Fed FEDS note, Minneapolis Fed, CBS NL (5), Istat, INSEE (2), Statistics Denmark API (3), SSB Norway API (2), Statistics Finland API (3), SCB Sweden API (3).
- StatCan 11-621-M analysis pages 403 (The Daily used).
## Next
Non-European NSOs (KR, JP, SG, NZ, BR, TR, IL, CN, HK), CSO IE, Statistik Austria, INE ES; OECD/ILO/IMF/central banks; RCTs; education ministries.
