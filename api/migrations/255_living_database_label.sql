-- Databases are labelled as living databases (owner decision of 24 November 2026; docs/architecture/DECISIONS.md;
-- Changelog v1.14.24). The databases are no longer labelled "In development": GET /v1/datasets now carries the same
-- texts as the site (test/datasets.test.ts checks they match verbatim): each observatory's description ends "A living
-- database, updated monthly." and its coverage note is the standard note ("A living database: it is updated every
-- month, and new records are added only after they have been checked against their sources. It is not a complete
-- list.", with the noun of each database). Accuracy correction: the notes no longer say that "a person has checked"
-- each record; the initial collection was published after an independent check against the sources.
--
-- The Accountability and Governance Implementation descriptions also take the shorter page descriptions the site carries
-- since the SEO metadata pass of 24 Nov 2026 (site/src/content/accountability.json explorer.description,
-- governance-implementation.json home.description), so the API and the site stay identical.
--
-- Texts only. The status code ('in_development') is unchanged: listing and publishing logic depend on it.
-- Only a row that still holds the earlier migration text is changed (an edit made by a person is never overwritten).
-- Rollback: set the earlier texts (migrations 042, 110, 125, 130, 136, 141, 146) back WHERE updated_by = 'migration 255'.

UPDATE ds_datasets SET description = $t$Regulatory enforcement and court cases concerning AI systems, with official sources and procedural status. A living database, updated monthly.$t$, updated_by = 'migration 255', updated_at = now()
  WHERE id = 'enforcement' AND description = $t$Regulatory enforcement and court cases concerning AI systems, with official sources and procedural status. In development.$t$;
UPDATE ds_datasets SET coverage = $t$A living database: it is updated every month, and new actions are added only after they have been checked against their official sources. It is not a complete list.$t$, updated_by = 'migration 255', updated_at = now()
  WHERE id = 'enforcement' AND coverage = $t$The tracker is in development. It lists only actions that a person has checked against their official sources and published. It is not a complete list.$t$;
UPDATE ds_datasets SET description = $t$Public procurement of AI systems and services, with stages, suppliers, values and disclosed clauses, each with its source. A living database, updated monthly.$t$, updated_by = 'migration 255', updated_at = now()
  WHERE id = 'procurement' AND description = $t$Public procurement of AI systems and services, with stages, suppliers, values and disclosed clauses, each with its source. In development.$t$;
UPDATE ds_datasets SET coverage = $t$A living database: it is updated every month, and new procurement records are added only after they have been checked against their sources. It is not a complete list.$t$, updated_by = 'migration 255', updated_at = now()
  WHERE id = 'procurement' AND coverage = $t$The database is in development. It lists only procurement records that a person has checked against their sources and published. It is not a complete list.$t$;
UPDATE ds_datasets SET description = $t$Impact assessments of AI and algorithmic systems, with their framework, completion, availability and contents, each with its source. A living database, updated monthly.$t$, updated_by = 'migration 255', updated_at = now()
  WHERE id = 'impact-assessments' AND description = $t$Impact assessments of AI and algorithmic systems, with their framework, completion, availability and contents, each with its source. In development.$t$;
UPDATE ds_datasets SET coverage = $t$A living database: it is updated every month, and new assessments are added only after they have been checked against their sources. It is not a complete list.$t$, updated_by = 'migration 255', updated_at = now()
  WHERE id = 'impact-assessments' AND coverage = $t$The registry is in development. It lists only assessments that a person has checked against their sources and published. It is not a complete list.$t$;
UPDATE ds_datasets SET description = $t$Published evaluations and audits of AI systems and models, with the version, configuration and date tested, the evaluator and its independence, each with its source. A living database, updated monthly.$t$, updated_by = 'migration 255', updated_at = now()
  WHERE id = 'evaluations' AND description = $t$Published evaluations and audits of AI systems and models, with the version, configuration and date tested, the evaluator and its independence, each with its source. In development.$t$;
UPDATE ds_datasets SET coverage = $t$A living database: it is updated every month, and new evaluations are added only after they have been checked against their sources. It is not a complete list.$t$, updated_by = 'migration 255', updated_at = now()
  WHERE id = 'evaluations' AND coverage = $t$The observatory is in development. It lists only evaluations that a person has checked against their sources and published. It is not a complete list.$t$;
UPDATE ds_datasets SET description = $t$Evidence of how AI-related standards are referenced in law, adopted and used, version by version, each with the official reference or the body that states it. A living database, updated monthly.$t$, updated_by = 'migration 255', updated_at = now()
  WHERE id = 'standards-implementation' AND description = $t$Evidence of how AI-related standards are referenced in law, adopted and used, version by version, each with the official reference or the body that states it. In development.$t$;
UPDATE ds_datasets SET coverage = $t$A living database: it is updated every month, and new records are added only after they have been checked against their sources. It is not a complete list.$t$, updated_by = 'migration 255', updated_at = now()
  WHERE id = 'standards-implementation' AND coverage = $t$The tracker is in development. It lists only records that a person has checked against their sources and published. It is not a complete list.$t$;
UPDATE ds_datasets SET description = $t$Rights to explanation and human review, complaint routes and remedies for automated decisions, each with its legal basis and source. A living database, updated monthly.$t$, updated_by = 'migration 255', updated_at = now()
  WHERE id = 'accountability' AND description = $t$Rights to explanation and human review, complaint routes to data protection authorities, ombuds and equality bodies, appeals, judicial remedies and transparency obligations, each with its legal basis and its practical availability as the sources state them. In development.$t$;
UPDATE ds_datasets SET coverage = $t$A living database: it is updated every month, and new records are added only after they have been checked against their sources. It is not a complete list.$t$, updated_by = 'migration 255', updated_at = now()
  WHERE id = 'accountability' AND coverage = $t$The observatory is in development. It lists only records that a person has checked against their sources and published. It is not a complete list.$t$;
UPDATE ds_datasets SET description = $t$Indicators of how AI governance is implemented in each jurisdiction, each observation with its source. Not a ranking. A living database, updated monthly.$t$, updated_by = 'migration 255', updated_at = now()
  WHERE id = 'governance-implementation' AND description = $t$A researcher-controlled framework of indicators on AI governance (legislation, institutions, registers, impact assessments, procurement, oversight, complaints, enforcement, standards, participation, research), each observed per jurisdiction with its source. Not a ranking. In development.$t$;
UPDATE ds_datasets SET coverage = $t$A living database: it is updated every month, and new values are added only for indicators a researcher has approved, and only after they have been checked against their sources. Jurisdictions in scope are not all covered.$t$, updated_by = 'migration 255', updated_at = now()
  WHERE id = 'governance-implementation' AND coverage = $t$The observatory is in development. Values appear only for indicators a researcher has approved, and only once a person has checked them against their sources. Jurisdictions in scope are not all covered.$t$;
UPDATE ds_datasets SET coverage = $t$A living database, updated monthly, built to cover 100+ jurisdictions in scope.$t$, updated_by = 'migration 255', updated_at = now()
  WHERE id = 'law-and-standards' AND coverage = $t$In development, built to cover 100+ jurisdictions in scope.$t$;
