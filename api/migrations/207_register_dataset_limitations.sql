-- Algorithm Register: the dataset's limitations (GET /v1/datasets, migration 042) restate /v1/algorithms/methodology
-- `limits` (api/src/routes/algorithms.ts LIMITS) verbatim. Two of them changed on 24 Nov 2026 (owner decisions,
-- docs/architecture/DECISIONS.md): what is done to the source's text, stated exactly ("make it exact"; it said "has not
-- been translated or edited"), and keyword-rule codes of policy area, function and role in decisions not published
-- until a person checks them ("Hide until a person checks"; migration 205). Dated Changelog entry on the site.

UPDATE ds_datasets SET limitations = jsonb_build_array(
  $t$It is not a list of all algorithms governments use. It contains only what public bodies have chosen, or been required, to declare. A country with many rows is a country that publishes more, not necessarily one that uses more. Bodies exempt from declaring (for example defence and intelligence) are absent.$t$,
  $t$Names and descriptions in the "as published" fields are taken from the official source's own fields, in their original language; nothing is translated. Where a source describes a system in several fields, they are joined into one description, usually each under a label naming the field; formatting such as HTML tags is removed; descriptions longer than about 4,000 characters are cut, and the cut is marked in the text or in the notes. An empty field means the source does not state it; nothing was guessed.$t$,
  $t$Fields marked "derived" (policy area, what it does, technology, role in decisions) are our classifications. They were assigned only by written keyword and mapping rules, and each has a "basis": source_field (mapped from the source's own category), rule (keyword rule on the source text) or not_coded. They have not been checked row by row by a person. Policy area, what it does and role in decisions are published only where the source states them (source_field) or a person has confirmed them (human_confirmed); a code from a keyword rule alone is not published until a person has checked it (the field is empty and its basis is not_checked).$t$,
  $t$The same system can appear twice when two sources list it (for example a city register and a national one). Such rows are flagged as possibly the same system, not removed.$t$,
  $t$Risk and impact labels are each source's own wording. Labels from different sources are not comparable.$t$,
  $t$Sources without an automatic monthly download are carried forward as they were last retrieved; each source shows its retrieval date.$t$)
WHERE id = 'algorithm-register';
