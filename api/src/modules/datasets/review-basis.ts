// On what basis records were approved — the ONE wording the dataset definitions serve (methodology audit of 1 Dec 2026, A1
// and A2; DECISIONS 1 Dec 2026 "Truthful verification wording"). A text may claim an individual review "by a person" only
// where that is what happened. The three actual bases:
//   * the INITIAL COLLECTIONS of five databases (Enforcement, Impact Assessments, Accountability, Standards Implementation,
//     Evaluations) were published on 24 Nov 2026 by the owner's decision after an independent source check (approval basis
//     `owner_decision`, human review "bulk-published, not individually reviewed"; migration 257);
//   * the FIRST RELEASE of the observatories' tracker record types may be approved after an independent AI check, under
//     the account "aipolicy first release — AI-checked" (`first_release_ai_checked`; jobs/first-release-approve.ts);
//   * every MONTHLY UPDATE is approved by a person (the owner's gate per database).
// All DRAFT wording (docs/WORDING-PACK-METHODOLOGY.md, part B). No imports: texts only.

/** The five scaffold databases: added as a DRAFT entry beside their approved rule (an approved sentence is never edited silently). */
export const INITIAL_COLLECTION_BASIS = 'DRAFT — Who approved the records: the first collection was published on 24 November 2026 by the owner\'s decision, after an independent check of each record against its sources; those records are labelled "bulk-published, not individually reviewed". Records added by monthly updates are published after an independent check against their sources and carry the label "not yet reviewed by a person".';

/** The observatories' tracker record types (first release open in the Target Registry). */
export const FIRST_RELEASE_BASIS = 'DRAFT — Every record is checked against its source before it is published. Records of the first release may be approved after an independent AI check of each record against its official source; those approvals are recorded under the account "aipolicy first release — AI-checked", and no person read those records one by one. A record the AI check did not confirm waits for a person. Every monthly update is approved by a person. Nothing is published without a recorded approval.';

/** Short form for one-line rule texts. */
export const CHECKED_BEFORE_PUBLICATION = 'each one is checked against its source before it is published (first release: an independent AI check or a person; monthly updates: approved by a person)';
