-- Research Lab: open-ended study languages (owner request, 18 Nov 2026: "make sure experiments can be translated in
-- different versions"). A study can now be translated into any ISO 639-1 language (validated against the static list in
-- api/src/experiments/languages.ts). The respondent runner has built-in interface strings for six languages (en, de,
-- fr, it, sv, et; site/src/content/experiment-runner*.json), which stay exactly as they are. For any other language the
-- runner's own words ("Next", "Submit my answers", …) are an interface translation kept here, edited in the admin,
-- with the same review state as a study translation, served with the study and falling back to English per missing key.
-- Nothing is translated automatically (AI is off). A language is offered to respondents only when the study's texts AND
-- the required interface strings are complete. Answers stay keyed to codes; the response row records the language.
CREATE TABLE IF NOT EXISTS lab_interface_translations (
  lang         text PRIMARY KEY CHECK (lang ~ '^[a-z]{2}$' AND lang NOT IN ('en','de','fr','it','sv','et')),
  texts        jsonb NOT NULL DEFAULT '{}',        -- flat key (e.g. "formats.survey") → text
  review       text NOT NULL DEFAULT 'not yet reviewed by a native-speaking researcher',   -- or 'reviewed'
  reviewed_by  text,
  reviewed_at  timestamptz,
  updated_by   text NOT NULL,
  updated_at   timestamptz NOT NULL DEFAULT now()
);
