// The aipolicy design system (design pass, 1 Dec 2026): one import for every component. docs/DESIGN-SYSTEM.md,
// "Design pass". Styles: styles/ds.css (loaded by each component). Behaviour: <DsRuntime /> once per page.
export { StatusChip } from './StatusChip.jsx';
export { Callout, NumberMarker, Tick } from './Callout.jsx';
export { LeaderLines } from './LeaderLines.jsx';
export { Stamp } from './Stamp.jsx';
export { DimensionLine } from './DimensionLine.jsx';
export { TitleBlock } from './TitleBlock.jsx';
export { Sheet, Quote, KeyLabel, Tag } from './Sheet.jsx';
export { PeelLayers, PeelPanels } from './PeelLayers.jsx';
export { Stepper } from './Stepper.jsx';
export { Figure, Headline, Legend, Chart, DataTable, MethodSheet } from './Figure.jsx';
export { hbars, cols, dots, contrast, C as CHART_COLORS } from './charts.js';
export { Term, Defined } from './Term.jsx';
export { PlainWords } from './PlainWords.jsx';
export { GLOSSARY, GLOSSARY_HREF, TERMS, termHref, markTerms, appearsOn } from './glossary.js';
export { Blueprint } from './blueprint/Blueprint.jsx';
// part 2 (record sheets, the Assay): import these from their own files inside an island, so that an island does not
// pull in the whole system
export { RecordSheet, ObservationNotes } from './record/RecordSheet.jsx';
export { approvalOf, checksOf, notesOf } from './record/model.js';
export { Assay } from './assay/Assay.jsx';
export { methodology, methodologyPages, METHOD_HREF } from './method/pages.js';
