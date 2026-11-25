-- Research → Drafts (owner, 25 Nov 2026: "the Research in the admin panel should give me the option to produce or
-- upload a paper or report draft"; docs/ADMIN-CONTROL-CENTRE.md §12). A draft is PRIVATE: no public route reads these
-- tables. A draft reaches the public Research library only through the existing research-output publication path
-- (research_outputs, migrations 022 and 027; admin/research-outputs.ts publishOutput) after the owner's explicit approval.
--
--   research_drafts          one paper, working paper, report, brief or dataset note being written: its metadata, the
--                            current text (Markdown with "## " sections), its status and, once published, the output it
--                            became (research_outputs.id) and the owner's approval (who, when, which version, note).
--   research_draft_versions  every saved version, append-only (the text as saved, who saved it, a note).
--   research_draft_files     uploaded files (the manuscript as PDF or DOCX, attachments): bytes stored in the database as
--                            the Research Lab's ethics documents and the newsroom's images are (bytea), with the sha256,
--                            the declared and the checked type. Never served inline, never executed, never public:
--                            downloads are attachments with X-Content-Type-Options: nosniff, for signed-in staff only.
--
-- Labelling rules (CLAUDE.md): a draft is "not peer-reviewed" by default; "peer-reviewed" can be chosen only with a DOI
-- and a publisher, and the owner confirms it when approving. "specimen" marks sample or illustrative content: the preview
-- and the library entry then carry "Specimen — section N" (rule 5).
--
-- Idempotent; rollback: DROP TABLE research_draft_files, research_draft_versions, research_drafts (no other table
-- refers to them; research_outputs rows created from a draft stay and keep working).
CREATE TABLE IF NOT EXISTS research_drafts (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind            text NOT NULL CHECK (kind IN ('paper','working_paper','report','brief','dataset_note')),
  title           text NOT NULL CHECK (btrim(title) <> ''),
  authors         text,
  institution     text,
  abstract        text,
  key_findings    text,
  body            text NOT NULL DEFAULT '',                 -- Markdown; "## Heading" starts a section
  topics          text[] NOT NULL DEFAULT '{}',
  countries       text[] NOT NULL DEFAULT '{}',
  peer_review     text NOT NULL DEFAULT 'not_peer_reviewed' CHECK (peer_review IN ('peer_reviewed','submitted','preprint','working_paper','not_peer_reviewed')),
  doi             text,
  publisher       text,
  url             text,                                     -- where the final text is hosted, if anywhere (shown in the library)
  specimen        boolean NOT NULL DEFAULT false,           -- sample or illustrative content: labelled "Specimen — section N"
  status          text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','withdrawn')),
  version         integer NOT NULL DEFAULT 1,
  output_id       uuid REFERENCES research_outputs(id) ON DELETE SET NULL,
  approved_by     text,
  approved_by_staff uuid REFERENCES staff_users(id) ON DELETE SET NULL,
  approved_at     timestamptz,
  approved_version integer,
  approval_note   text,
  created_by      text NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_by      text,
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT research_drafts_peer_reviewed_needs_reference CHECK (peer_review <> 'peer_reviewed' OR (doi IS NOT NULL AND publisher IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS research_drafts_updated_idx ON research_drafts (updated_at DESC);

CREATE TABLE IF NOT EXISTS research_draft_versions (
  draft_id        uuid NOT NULL REFERENCES research_drafts(id) ON DELETE CASCADE,
  version         integer NOT NULL,
  snapshot        jsonb NOT NULL,                           -- title, authors, kind, abstract, key_findings, body, labels as saved
  note            text,
  saved_by        text NOT NULL,
  saved_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (draft_id, version)
);

CREATE TABLE IF NOT EXISTS research_draft_files (
  id              bigserial PRIMARY KEY,
  draft_id        uuid NOT NULL REFERENCES research_drafts(id) ON DELETE CASCADE,
  role            text NOT NULL DEFAULT 'manuscript' CHECK (role IN ('manuscript','attachment')),
  filename        text NOT NULL,
  mime            text NOT NULL CHECK (mime IN ('application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document')),
  bytes           integer NOT NULL CHECK (bytes > 0),
  sha256          text NOT NULL,
  data            bytea NOT NULL,
  uploaded_by     text NOT NULL,
  uploaded_at     timestamptz NOT NULL DEFAULT now(),
  removed_by      text,
  removed_at      timestamptz
);
CREATE INDEX IF NOT EXISTS research_draft_files_idx ON research_draft_files (draft_id);
