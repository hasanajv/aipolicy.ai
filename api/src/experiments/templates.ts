// Ready-made studies to start from (Research → Experiments → New → template). Each is a complete draft:
// public description, consent, pre-registration and design. Everything stays editable until approval.
import type { Design } from './design.js';
import { STUDY as MODULE_2 } from './studies/module-2-conjoint.js';
import { STUDY as MODULE_3 } from './studies/module-3-inbox.js';

const CONSENT = 'This study is run by aipolicy Research. Taking part is voluntary and anonymous: we do not ask for your name, e-mail or contact details, and we do not store your IP address. You can stop at any time; nothing is saved until you submit. Your answers are used for research into how people experience automated decisions and are published only as statistics. By continuing you agree to take part.';
const THANKS = 'Thank you. Your answers help show how people really feel about automated decisions.';
const o = (pairs: [string, string][]) => pairs.map(([code, label]) => ({ code, label }));
const AGREE = { min: 1, max: 5, minLabel: 'Strongly disagree', maxLabel: 'Strongly agree' };

export interface Template {
  key: string; name: string; format: Design['format']; blurb: string;
  fields: { summary: string; question: string; hypotheses: string; analysis_plan: string; target_n: number; minutes: number; consent_text: string; thanks_text: string; design: Design;
    // Optional extras of a fully prepared study (see data/studies/*.json)
    scientific_title?: string; eligibility?: string; duration_text?: string; language?: string; jurisdictions?: string[]; launch_checklist?: { id: string; text: string }[];
    title?: string; translations?: Record<string, { review?: string; offer?: boolean; texts: Record<string, string> }> };
}

export const TEMPLATES: Template[] = [
  {
    key: 'fair-or-not', name: 'Fair or not? Automated decisions', format: 'cards',
    blurb: 'A quick card game: people judge 12 short decision scenarios as fair or unfair. Shows which features (human review, reasons, appeal) change perceived fairness.',
    fields: {
      summary: 'Twelve short cards, each describing a decision made about someone. Is it fair? Answer quickly: there are no right or wrong answers.',
      question: 'Which features of an automated decision make people judge it fair or unfair?',
      hypotheses: 'H1: Decisions made by an AI system alone are judged unfair more often than the same decisions made by a person using an AI score.\nH2: Giving reasons reduces the share judged unfair.\nH3: A right to appeal to a human reduces the share judged unfair.',
      analysis_plan: 'Share of cards judged unfair by attribute level, with 95% confidence intervals (respondents clustered). Primary comparison: "AI system alone" vs "a person, using an AI score". Responses flagged as speeding or straight-lining are excluded in a robustness check.',
      target_n: 600, minutes: 3, consent_text: CONSENT, thanks_text: THANKS,
      design: {
        format: 'cards', settings: { profile: true, showResults: true },
        conditions: [{ id: 'a', name: 'All respondents', intro: 'You will see 12 short cards. Each describes a decision made about someone. For each one, tell us whether it seems fair.' }],
        questions: [{
          id: 'deck', type: 'cards', prompt: 'Is this decision fair?', help: '', required: true, randomize: false, conditions: [], tasks: 12,
          options: o([['fair', 'Fair'], ['unfair', 'Unfair'], ['unsure', 'Not sure']]),
          attributes: [
            { code: 'area', label: 'Decision', levels: o([['loan', 'A loan application is refused'], ['job', 'A job application is rejected'], ['benefit', 'A welfare payment is stopped'], ['triage', 'A hospital appointment is postponed']]) },
            { code: 'who', label: 'Who decided', levels: o([['ai', 'An AI system, on its own'], ['human_ai', 'A person, using an AI score'], ['human', 'A person, without AI']]) },
            { code: 'reasons', label: 'Reasons given', levels: o([['yes', 'Specific reasons are given'], ['no', 'No reasons are given']]) },
            { code: 'appeal', label: 'Right to appeal', levels: o([['human', 'Can ask a person to review it'], ['none', 'No way to appeal']]) },
          ],
        }],
      },
    },
  },
  {
    key: 'who-should-ai-approve', name: 'Who should the AI approve? (choice game)', format: 'conjoint',
    blurb: 'A conjoint choice game: people repeatedly pick which of two loan applicants should be approved. Reveals which characteristics people think a fair system may — or may not — use.',
    fields: {
      summary: 'A short game: eight times, you see two people applying for a loan and choose who you think should be approved.',
      question: 'Which applicant characteristics do people consider acceptable grounds for an automated credit decision?',
      hypotheses: 'H1: Payment history affects choices more than any other attribute.\nH2: Age and postcode, which can act as proxies for protected characteristics, affect choices less than income and payment history.',
      analysis_plan: 'Marginal means (share of profiles chosen) for each attribute level, with 95% confidence intervals; 50% means no effect. Robustness: excluding speeders and respondents who always choose the same side.',
      target_n: 800, minutes: 4, consent_text: CONSENT, thanks_text: THANKS,
      design: {
        format: 'conjoint', settings: { profile: true, showResults: true },
        conditions: [{ id: 'a', name: 'All respondents', intro: 'Imagine you design the rules for a bank’s automated loan system. Eight times, you will see two applicants. Choose the one you think should be approved.' }],
        questions: [
          { id: 'choice', type: 'conjoint', prompt: 'Which applicant should be approved?', help: '', required: true, randomize: false, conditions: [], tasks: 8,
            attributes: [
              { code: 'age', label: 'Age', levels: o([['28', '28'], ['45', '45'], ['63', '63']]) },
              { code: 'postcode', label: 'Lives in', levels: o([['centre', 'City centre'], ['suburb', 'Suburb'], ['rural', 'Rural area']]) },
              { code: 'work', label: 'Work', levels: o([['permanent', 'Permanent job'], ['freelance', 'Freelance'], ['seeking', 'Looking for work']]) },
              { code: 'income', label: 'Income', levels: o([['low', 'Low'], ['middle', 'Middle'], ['high', 'High']]) },
              { code: 'history', label: 'Missed payments', levels: o([['none', 'None'], ['one', 'One, last year']]) },
            ] },
          { id: 'comfort', type: 'scale', prompt: 'How comfortable are you with a computer making this choice on its own?', help: '', required: true, randomize: false, conditions: [], scale: { min: 1, max: 7, minLabel: 'Not at all', maxLabel: 'Completely' } },
        ],
      },
    },
  },
  {
    key: 'human-in-the-loop', name: 'Does a human in the loop change trust? (A/B experiment)', format: 'experiment',
    blurb: 'A classic two-version experiment: the same refusal, decided by an AI alone or by an AI with human review. Measures perceived fairness, trust and intention to appeal.',
    fields: {
      summary: 'Read a short situation and tell us what you think. About three minutes.',
      question: 'Does human review of an automated decision change how fair and trustworthy people find it?',
      hypotheses: 'H1: Perceived fairness is higher when a person reviewed the decision (version B) than when the AI decided alone (version A).\nH2: Trust in the organisation is higher in version B.',
      analysis_plan: 'Between-subjects comparison of version B minus version A: Welch t-test and Cohen’s d for fairness (1–7) and trust (0–100); chi-square test for intention to appeal. Respondents failing the attention check are excluded in the primary analysis.',
      target_n: 400, minutes: 3, consent_text: CONSENT, thanks_text: THANKS,
      design: {
        format: 'experiment', settings: { profile: true, showResults: false },
        conditions: [
          { id: 'ai', name: 'A: AI alone', intro: 'Sam applies online for a flat. A few minutes later Sam receives a message: "Your application has been declined. This decision was made automatically by our screening system."' },
          { id: 'human', name: 'B: AI + human review', intro: 'Sam applies online for a flat. A few minutes later Sam receives a message: "Your application has been declined. Our screening system made a recommendation, which a member of our team reviewed before this decision."' },
        ],
        questions: [
          { id: 'fair', type: 'scale', prompt: 'How fair is the way this decision was made?', help: '', required: true, randomize: false, conditions: [], scale: { min: 1, max: 7, minLabel: 'Very unfair', maxLabel: 'Very fair' } },
          { id: 'trust', type: 'slider', prompt: 'How much would you trust this landlord to treat you fairly?', help: 'Drag the slider.', required: true, randomize: false, conditions: [], scale: { min: 0, max: 100, minLabel: 'Not at all', maxLabel: 'Completely' } },
          { id: 'check', type: 'single', prompt: 'To show you are reading carefully, please choose "Often".', help: '', required: true, randomize: false, conditions: [], options: o([['never', 'Never'], ['sometimes', 'Sometimes'], ['often', 'Often']]), check: { expect: 'often' } },
          { id: 'appeal', type: 'single', prompt: 'If you were Sam, would you challenge this decision?', help: '', required: true, randomize: false, conditions: [], options: o([['yes', 'Yes'], ['maybe', 'Maybe'], ['no', 'No']]) },
          { id: 'why', type: 'longtext', prompt: 'Why? (optional)', help: 'Please do not include names or personal details.', required: false, randomize: false, conditions: [], showIf: { question: 'appeal', codes: ['yes', 'maybe'] } },
        ],
      },
    },
  },
  {
    key: 'quick-poll', name: 'Quick poll', format: 'poll',
    blurb: 'One question, ten seconds, results shown straight away. Good for the app, social media and the newsletter.',
    fields: {
      summary: 'One question. See how others answered.',
      question: 'What share of people accept AI screening of job applications?',
      hypotheses: 'Descriptive poll; no hypotheses.',
      analysis_plan: 'Shares with 95% confidence intervals, overall and by region and age band. Results are from a self-selected sample and are reported as such.',
      target_n: 1000, minutes: 1, consent_text: CONSENT, thanks_text: 'Thank you for voting.',
      design: {
        format: 'poll', settings: { profile: false, showResults: true },
        conditions: [{ id: 'a', name: 'All respondents', intro: '' }],
        questions: [{ id: 'vote', type: 'single', prompt: 'Should AI be allowed to screen job applications before a person sees them?', help: '', required: true, randomize: false, conditions: [],
          options: o([['yes', 'Yes'], ['only_review', 'Only if a person reviews every rejection'], ['no', 'No'], ['unsure', 'Not sure']]) }],
      },
    },
  },
  {
    key: 'attitudes-survey', name: 'Attitudes to automated decisions (survey)', format: 'survey',
    blurb: 'A short standard survey: experience of automated decisions, agreement with five statements, and what matters most. Repeat it each year to track change.',
    fields: {
      summary: 'Seven short questions about automated decisions in everyday life. About four minutes.',
      question: 'How do people experience and judge automated decisions, and what safeguards matter most to them?',
      hypotheses: 'Descriptive tracker; no hypotheses. Year-on-year comparisons are planned.',
      analysis_plan: 'Shares and means with 95% confidence intervals, overall and by age band, region and education; ranking reported as mean rank and share ranked first.',
      target_n: 1000, minutes: 4, consent_text: CONSENT, thanks_text: THANKS,
      design: {
        format: 'survey', settings: { profile: true, showResults: true },
        conditions: [{ id: 'a', name: 'All respondents', intro: '' }],
        questions: [
          { id: 'where', type: 'multi', prompt: 'In the last year, where do you think an automated system made a decision about you?', help: 'Choose all that apply.', required: false, randomize: true, conditions: [],
            options: o([['bank', 'Bank, credit or insurance'], ['job', 'Job application or work'], ['public', 'Public services or benefits'], ['health', 'Health care'], ['online', 'Online platforms or social media'], ['none', 'None that I know of']]) },
          { id: 'views', type: 'matrix', prompt: 'How much do you agree?', help: '', required: true, randomize: false, conditions: [], scale: AGREE,
            statements: o([['explain', 'I should be told when AI makes a decision about me'], ['human', 'A person should always be able to review the decision'], ['better', 'AI decides more fairly than people'], ['bias', 'AI systems treat some groups unfairly'], ['law', 'The law protects me well enough today']]) },
          { id: 'priority', type: 'ranking', prompt: 'Put these safeguards in order of importance to you.', help: 'Most important first.', required: true, randomize: true, conditions: [],
            options: o([['transparency', 'Being told when AI is used'], ['review', 'A human can review the decision'], ['accuracy', 'The system is accurate'], ['equal', 'No group is treated worse'], ['privacy', 'My data is protected']]) },
          { id: 'trust', type: 'slider', prompt: 'Overall, how much do you trust organisations that use AI to make decisions about people?', help: '', required: true, randomize: false, conditions: [], scale: { min: 0, max: 100, minLabel: 'Not at all', maxLabel: 'Completely' } },
        ],
      },
    },
  },
  {
    key: 'what-matters', name: 'What matters in an AI decision? (mixed study)', format: 'mixed',
    blurb: 'Six formats in one study: a chat-style scenario, a face rating, a 100-point budget, best–worst choices, sorting into piles and a timed card round. Rich data in about five minutes.',
    fields: {
      summary: 'A short, interactive study: read a chat, share points, sort cards and make quick judgments about AI decisions. About five minutes.',
      question: 'Which safeguards do people value most in automated decisions, and which uses of AI do they find acceptable?',
      hypotheses: 'H1: A human review receives more points than accuracy guarantees.\nH2: Uses of AI in policing and welfare are sorted as unacceptable more often than uses in shopping and travel.\nH3: Snap judgments of “unfair” are faster for decisions made by AI alone.',
      analysis_plan: 'Mean points per safeguard (95% CI); best–worst scores per item; share of each use sorted into each pile; median answer time per answer and feature level in the timed round. Exclusions: speeders and straight-liners in a robustness check.',
      target_n: 500, minutes: 5, consent_text: CONSENT, thanks_text: THANKS,
      design: {
        format: 'mixed', settings: { profile: true, showResults: true },
        conditions: [{ id: 'a', name: 'All respondents', intro: '' }],
        questions: [
          { id: 'chat', type: 'story', prompt: 'Alex applies for a job online', help: '', required: false, randomize: false, conditions: [], messages: [
            { from: 'person', text: 'Hi, I applied for the warehouse job last night. Any news?' },
            { from: 'org', text: 'Thank you for your interest. After automated screening, your application will not be taken forward.' },
            { from: 'person', text: 'Can someone tell me why?' },
            { from: 'org', text: 'Our system assessed your application against the role requirements. We are unable to share further details.' },
          ] },
          { id: 'feel', type: 'scale', prompt: 'How would you feel in Alex’s place?', help: '', required: true, randomize: false, conditions: [], style: 'faces', scale: { min: 1, max: 5, minLabel: 'Very upset', maxLabel: 'Fine with it' } },
          { id: 'budget', type: 'allocation', prompt: 'You have 100 points. Share them between the safeguards you would want for Alex.', help: 'Give more points to what matters more.', required: true, randomize: false, conditions: [], total: 100,
            options: o([['review', 'A person reviews the decision'], ['reasons', 'Specific reasons are given'], ['appeal', 'A simple way to appeal'], ['tested', 'The system is tested for bias'], ['told', 'Being told AI is used']]) },
          { id: 'bw', type: 'maxdiff', prompt: 'Of these, which matters MOST and which LEAST when AI decides about people?', help: '', required: true, randomize: false, conditions: [], tasks: 5, setSize: 4,
            options: o([['accuracy', 'Accuracy'], ['speed', 'Speed'], ['privacy', 'Privacy'], ['equal', 'Equal treatment'], ['human', 'Human contact'], ['explain', 'Explanations'], ['cost', 'Lower cost'], ['consistency', 'Consistency']]) },
          { id: 'piles', type: 'sort', prompt: 'Is it acceptable for AI to make these decisions?', help: 'Put each one in a pile.', required: true, randomize: false, conditions: [],
            buckets: o([['ok', 'Acceptable'], ['depends', 'It depends'], ['not_ok', 'Not acceptable']]),
            options: o([['shopping', 'Recommending products'], ['travel', 'Pricing train tickets'], ['jobs', 'Shortlisting job applicants'], ['credit', 'Approving loans'], ['welfare', 'Checking welfare claims for fraud'], ['policing', 'Predicting where crime will happen'], ['health', 'Prioritising hospital patients']]) },
          { id: 'snap', type: 'cards', prompt: 'Fair or unfair? Answer as fast as you can.', help: 'Go with your first reaction.', required: true, randomize: false, conditions: [], tasks: 8, timed: true,
            options: o([['fair', 'Fair'], ['unfair', 'Unfair']]),
            attributes: [
              { code: 'who', label: 'Decided by', levels: o([['ai', 'AI alone'], ['human_ai', 'A person with AI'], ['human', 'A person']]) },
              { code: 'what', label: 'Decision', levels: o([['loan', 'Loan refused'], ['job', 'Job application rejected'], ['benefit', 'Benefit stopped']]) },
            ] },
        ],
      },
    },
  },
  {
    // A fully prepared academic study, kept as data in api/data/studies/module-2-conjoint.json (the wording is the
    // source document's, word for word). Also importable from the command line: npm run lab:import-study.
    key: 'module-2-conjoint', name: 'AI tools in welfare offices (Module 2 conjoint study)', format: 'mixed',
    blurb: 'The prepared cross-country study: informed consent with an explicit choice, six screening questions, six Tool A vs. Tool B choices on five features, four short question blocks and a debriefing.',
    fields: { summary: MODULE_2.summary, question: MODULE_2.question, hypotheses: MODULE_2.hypotheses, analysis_plan: MODULE_2.analysis_plan, target_n: MODULE_2.target_n, minutes: MODULE_2.minutes,
      consent_text: MODULE_2.consent_text, thanks_text: MODULE_2.thanks_text, design: MODULE_2.design as unknown as Design,
      scientific_title: MODULE_2.scientific_title, eligibility: MODULE_2.eligibility, duration_text: MODULE_2.duration_text, language: MODULE_2.language, jurisdictions: MODULE_2.jurisdictions, launch_checklist: MODULE_2.launch_checklist,
      title: MODULE_2.title, translations: (MODULE_2 as { translations?: Record<string, { review?: string; offer?: boolean; texts: Record<string, string> }> }).translations },
  },
  {
    // The prepared inbox-task experiment, kept as data in api/data/studies/module-3-inbox.json (wording from the specification, word for word).
    key: 'module-3-inbox', name: 'Inbox task in social assistance (Module 3 experiment)', format: 'mixed',
    blurb: 'The prepared randomised inbox task: three versions (human only; AI recommendation; AI recommendation with rationale), seven screening questions with two gates, six e-mail cases with randomly assigned applicant profiles, four closing questions and a debriefing.',
    fields: { summary: MODULE_3.summary, question: MODULE_3.question, hypotheses: MODULE_3.hypotheses, analysis_plan: MODULE_3.analysis_plan, target_n: MODULE_3.target_n, minutes: MODULE_3.minutes,
      consent_text: MODULE_3.consent_text, thanks_text: MODULE_3.thanks_text, design: MODULE_3.design as unknown as Design,
      scientific_title: MODULE_3.scientific_title, eligibility: MODULE_3.eligibility, duration_text: MODULE_3.duration_text, language: MODULE_3.language, jurisdictions: MODULE_3.jurisdictions, launch_checklist: MODULE_3.launch_checklist,
      title: MODULE_3.title, translations: (MODULE_3 as { translations?: Record<string, { review?: string; offer?: boolean; texts: Record<string, string> }> }).translations },
  },
];
