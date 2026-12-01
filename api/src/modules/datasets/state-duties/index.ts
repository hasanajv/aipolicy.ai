// Duties on the state (S3): the module's public surface (docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md §3).
// A part of the AI Law Provision Matrix (lead decision D4: no catalogue entry of its own); a module of its own for the
// boundary rules (R1: it never imports modules/datasets/law-provisions). Bodies: P7 (codebook, store, delivery), P8 (check).
export * from './codebook.js';
export * from './store.js';
export * from './delivery.js';
export * from './check.js';
