// Pictograms for study questions and answer cards: plain line drawings in ink, one weight, no faces, no colour that
// could suggest a "right" answer. Decorative only (aria-hidden) — the words carry the meaning.
const P = {
  // a case file with a small chip (a recommendation) beside it
  case: <><path d="M10 8h17l7 7v25H10z" /><path d="M27 8v7h7" /><path d="M15 22h12M15 28h12M15 34h7" /><rect x="30" y="27" width="12" height="12" /><path d="M34 24v3M38 24v3M34 39v3M38 39v3M27 31h3M27 35h3M42 31h3M42 35h3" /></>,
  // one person
  person: <><circle cx="24" cy="15" r="6" /><path d="M11 40c0-8 6-13 13-13s13 5 13 13" /><path d="M19 34l4 4 7-8" /></>,
  // an office building
  organisation: <><path d="M9 41V13h18v28M27 21h12v20M6 41h36" /><path d="M14 19h3M20 19h3M14 25h3M20 25h3M14 31h3M20 31h3M32 27h3M32 33h3" /></>,
  // a person and a system, linked
  shared: <><circle cx="14" cy="16" r="5" /><path d="M5 36c0-6 4-10 9-10s9 4 9 10" /><rect x="29" y="12" width="13" height="13" /><path d="M33 9v3M38 9v3M33 25v3M38 25v3" /><path d="M23 32h8M27 28l4 4-4 4" /></>,
  // a checklist
  rules: <><rect x="11" y="7" width="26" height="34" /><path d="M16 16l2 2 4-4M16 25l2 2 4-4M16 34l2 2 4-4M26 16h7M26 25h7M26 34h7" /></>,
  // a queue with one item moved to the front
  priority: <><rect x="8" y="10" width="20" height="7" /><rect x="8" y="21" width="20" height="7" /><rect x="8" y="32" width="20" height="7" /><path d="M38 38V12M32 18l6-6 6 6" /></>,
  // a clock over a document
  time: <><path d="M9 8h16l6 6v8M9 8v32h12" /><path d="M14 18h10M14 24h6" /><circle cx="32" cy="32" r="9" /><path d="M32 27v5l3 3" /></>,
  // a document with a second signature
  signoff: <><path d="M10 7h20l8 8v26H10z" /><path d="M30 7v8h8" /><path d="M15 21h14M15 27h14" /><path d="M15 36c2-3 4-3 5 0s3 2 4 0 3-2 5 0h5" /></>,
  document: <><path d="M11 7h18l8 8v26H11z" /><path d="M29 7v8h8" /><path d="M16 22h16M16 28h16M16 34h10" /></>,
  scale: <><path d="M24 8v32M14 40h20M10 14h28" /><path d="M10 14l-5 12h10zM38 14l-5 12h10z" /></>,
  chart: <><path d="M8 40h32M13 40V26M22 40V14M31 40V20" /></>,
  people: <><circle cx="16" cy="16" r="5" /><circle cx="32" cy="16" r="5" /><path d="M6 38c0-7 4-11 10-11s10 4 10 11M26 29c1-1 3-2 6-2 6 0 10 4 10 11" /></>,
};
export const hasIcon = (name) => !!P[name];
export default function Pictogram({ name, size = 44 }) {
  if (!P[name]) return null;
  return <svg class="xr-pic" width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true" focusable="false">{P[name]}</svg>;
}
