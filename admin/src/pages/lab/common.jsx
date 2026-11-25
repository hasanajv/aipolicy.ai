// Shared labels for the Experiments Lab (admin).
export const FORMATS = {
  survey: { label: 'Survey', hint: 'Questions only: opinions, experiences, a yearly tracker.' },
  experiment: { label: 'A/B experiment', hint: 'People are randomly shown one of several versions (scenarios) that differ in one detail — the gold standard for cause and effect.' },
  conjoint: { label: 'Choice game', hint: 'People repeatedly choose between two profiles with randomly drawn features. Shows which features drive decisions.' },
  cards: { label: 'Card game', hint: '“Fair or not?” — people judge a deck of short scenario cards. Fast, playful, many judgments per person.' },
  poll: { label: 'Quick poll', hint: 'One question in ten seconds, results shown at once. For the app, social media and the newsletter.' },
  mixed: { label: 'Mixed study', hint: 'Any combination of the above.' },
};
export const FormatBadge = ({ f }) => <span class={`fmt fmt--${f || 'survey'}`}>{FORMATS[f]?.label ?? 'Survey'}</span>;
export const FLAGS = { speeder: 'Too fast', straightline: 'Same answer everywhere', same_choice: 'Same side in every choice', rushed_case: 'A case decided in under 5 s', same_decision: 'Same decision in every case', timing_mismatch: 'Clocks disagree', failed_check: 'Failed attention check' };
export const SOURCES = { direct: 'Direct / website', newsletter: 'Monthly newsletter', app: 'aipolicy app', social: 'Social media', partner: 'Partner organisation', press: 'Press and media', qr: 'Printed QR code', email: 'Study invitation e-mail', popup: 'Website pop-up', news: 'News section', research: 'Research page', preview: 'Preview' };
export const PROFILE_LABELS = { p_age: 'Age band', p_gender: 'Gender', p_region: 'Region', p_education: 'Education' };
export const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
