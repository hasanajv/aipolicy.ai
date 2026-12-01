// A stub export of a work package that has not landed yet (docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md §5:
// package P0 wires every shared file to stub exports in NEW files; each later package fills its own files). Calling a
// stub throws this error, so nothing can silently "work" before it is built (content rule 1: what cannot operate is
// not shown). Routes that meet it answer 404 { error: 'not_built' }.
export class NotBuiltError extends Error {
  readonly code = 'not_built';
  constructor(readonly fn: string, readonly pkg: string) {
    super(`${fn} is not built yet (package ${pkg}).`);
  }
}

/** Throws NotBuiltError; typed `never` so a stub can stand in for any return type. */
export function notBuilt(fn: string, pkg: string): never {
  throw new NotBuiltError(fn, pkg);
}
