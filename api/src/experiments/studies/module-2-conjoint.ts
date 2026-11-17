// GENERATED from api/data/studies/module-2-conjoint.json by scripts/sync-study.mjs — edit the JSON, then run `npm run lab:sync-study`.
// Kept as a module (not read from disk) so the admin demo can bundle it. test/study.test.ts checks it matches the JSON.
export const STUDY = {
  "_note": "Module 2: Cross-Country Conjoint Survey Experiment Design — the study as data, in the Experiments Lab's design model. Every consent paragraph, question, answer option, scale anchor and the debriefing are copied word for word from the source document (transcript: module-2-conjoint.source.txt; a test checks this). Import with: npm run lab:import-study -- data/studies/module-2-conjoint.json",
  "slug": "ai-tools-welfare-offices",
  "title": "AI tools in welfare offices: which would you choose?",
  "scientific_title": "Artificial Intelligence and Bureaucrats: Examining Discrimination against Migrants in European Welfare Systems",
  "language": "en",
  "summary": "A short research survey for people who work in public administration or welfare services. You compare pairs of hypothetical AI tools for a local social welfare office and answer a few questions about your professional experience.",
  "eligibility": "For people aged 18 or over who work in public administration or welfare services.",
  "duration_text": "8 to 10 minutes",
  "minutes": 8,
  "target_n": 1500,
  "jurisdictions": [
    "CH",
    "AT",
    "SE",
    "EE"
  ],
  "question": "How do public administration professionals perceive, evaluate, and choose among different technological tools and artificial intelligence (AI) systems for welfare and employment services? (Wording taken from the study’s consent form; to be confirmed by the project team.)",
  "hypotheses": "",
  "analysis_plan": "DRAFT prepared with the platform set-up — to be confirmed or replaced by the project team before the study is sent for review.\nDesign: paired conjoint with 5 attributes of 2 levels each; 6 forced-choice tasks per respondent (Tool A vs. Tool B). Every level is drawn independently and with equal probability for each tool in each task. If the two tools of a pair come out identical in all five attributes, Tool B is drawn again. The order of the attributes is drawn once per respondent and kept the same in all six tasks; it is stored with every task.\nMain estimates: average marginal component effects (AMCE) of the second level of each attribute against the first, on the probability that a tool is chosen — linear probability model, standard errors clustered by respondent, 95% confidence intervals. Marginal means are reported alongside.\nSample: sector, duties and country are recorded for every respondent; nobody is screened out by the platform. Any restriction to public-sector or welfare staff is applied in the analysis and reported.\nData quality: no response is deleted automatically. Responses are flagged when they are too fast (under a third of 8 minutes), give the same rating to all four characteristics in the grid, or choose the same side in all six tasks; results are reported with and without flagged responses. Answers from the soft launch (pilot) are kept apart from the main data.\nQuestions A to D: shares with 95% confidence intervals for choice questions; means with 95% confidence intervals for the 1–7 and 1–5 scales.",
  "consent_text": "Welcome and Informed Consent\nProject Title: Artificial Intelligence and Bureaucrats: Examining Discrimination against Migrants in European Welfare Systems\nProject Leader: Prof. Dr. Anita Manatschal, Swiss Forum for Migration and Population Studies (SFM), University of Neuchâtel\n\nWhat is this study about?\nWe are conducting a scientific research study to understand how public administration professionals perceive, evaluate, and choose among different technological tools and artificial intelligence (AI) systems for welfare and employment services.\n\nWhat will you be asked to do?\nYou will be presented with a short series of hypothetical choice scenarios comparing different AI integration proposals for a local social welfare office, followed by general questions about your professional experience. The entire survey takes approximately 8 to 10 minutes.\n\nConfidentiality and Data Protection:\nYour participation is completely voluntary. All responses will be completely anonymized in compliance with the General Data Protection Regulation (GDPR) and institutional data protection guidelines. Data will be used exclusively for aggregated scientific analysis and open-access research repositories. No individual responses can or will be traced back to you or your employing agency.\n\nBy clicking 'I agree' below, you confirm that you are at least 18 years old, work in public administration or welfare services, and consent to participate in this study.",
  "thanks_text": "Study Debriefing & Thank You\nThank you for completing the survey!\n\nWhat is the broader purpose of this research?\nAs artificial intelligence systems are increasingly deployed across European public administrations (including welfare and employment services in Switzerland, Austria, Sweden, and Estonia), understanding how frontline decision-makers weigh efficiency against fairness is vital. This project investigates whether algorithmic integration modifies patterns of social inequality—particularly regarding migrant workers—and explores how human oversight can effectively mitigate algorithmic bias.\n\nData Security Reminder:\nYour individual responses are entirely confidential, stripped of all direct identifiers, and stored securely under the data governance rules of the University of Neuchâtel.\n\nIf you have any questions regarding this study, data protection rights, or future findings, please feel free to contact the project lead, Prof. Dr. Anita Manatschal (University of Neuchâtel).\n\nYou may now close this browser window. Your submission is recorded.",
  "launch_checklist": [
    {
      "id": "ethics",
      "text": "Ethics approval for this study (or a written statement that none is needed) is on file."
    },
    {
      "id": "data_protection",
      "text": "The data-protection statements are true for this platform. The consent text promises anonymised data under institutional guidelines, and the debriefing says responses are stored under the data governance rules of the University of Neuchâtel — but this platform stores them on its own server. This has been reconciled with the University, or the texts have been changed."
    },
    {
      "id": "named_person",
      "text": "Prof. Dr. Anita Manatschal has agreed to be named as project leader and contact person in the consent and debriefing texts."
    },
    {
      "id": "plan",
      "text": "The project team has confirmed the hypotheses, the analysis plan and the target of at least 1,500 respondents (the study does not close by itself at that number)."
    },
    {
      "id": "language",
      "text": "Each language offered to respondents has been reviewed by a native-speaking researcher, or I accept fielding it unreviewed."
    }
  ],
  "design": {
    "format": "mixed",
    "settings": {
      "profile": false,
      "showResults": false,
      "markOptional": false,
      "autoClose": false,
      "breakdowns": [
        "country",
        "sector"
      ],
      "consent": {
        "agreeLabel": "I agree to participate (Proceed to Survey)",
        "declineLabel": "I do not agree (Exit Survey)",
        "declineMessage": "You chose not to take part. None of your answers have been recorded. Thank you for your time — you may now close this window."
      }
    },
    "conditions": [
      {
        "id": "a",
        "name": "Single version",
        "intro": ""
      }
    ],
    "questions": [
      {
        "id": "age",
        "type": "single",
        "label": "Age",
        "section": "About you",
        "prompt": "Age",
        "options": [
          {
            "code": "18_29",
            "label": "18–29"
          },
          {
            "code": "30_39",
            "label": "30–39"
          },
          {
            "code": "40_49",
            "label": "40–49"
          },
          {
            "code": "50_59",
            "label": "50–59"
          },
          {
            "code": "60_plus",
            "label": "60+"
          }
        ],
        "help": "",
        "required": true,
        "randomize": false,
        "conditions": []
      },
      {
        "id": "gender",
        "type": "single",
        "label": "Gender",
        "section": "About you",
        "prompt": "Gender",
        "options": [
          {
            "code": "female",
            "label": "Female"
          },
          {
            "code": "male",
            "label": "Male"
          },
          {
            "code": "non_binary",
            "label": "Non-binary"
          },
          {
            "code": "pnts",
            "label": "Prefer not to say"
          }
        ],
        "help": "",
        "required": true,
        "randomize": false,
        "conditions": []
      },
      {
        "id": "country",
        "type": "single",
        "label": "Country of Work / Residence",
        "section": "About you",
        "prompt": "Country of Work / Residence",
        "options": [
          {
            "code": "ch",
            "label": "Switzerland"
          },
          {
            "code": "at",
            "label": "Austria"
          },
          {
            "code": "se",
            "label": "Sweden"
          },
          {
            "code": "ee",
            "label": "Estonia"
          },
          {
            "code": "other",
            "label": "Other"
          }
        ],
        "help": "",
        "required": true,
        "randomize": false,
        "conditions": []
      },
      {
        "id": "sector",
        "type": "single",
        "label": "Primary Sector",
        "section": "About you",
        "prompt": "Primary Sector",
        "options": [
          {
            "code": "public",
            "label": "Public Sector / Government Administration"
          },
          {
            "code": "semi_public",
            "label": "Semi-public / Social Insurance Institution"
          },
          {
            "code": "nonprofit",
            "label": "Non-profit / NGO / Welfare Association"
          },
          {
            "code": "private",
            "label": "Private Sector / Other"
          }
        ],
        "help": "",
        "required": true,
        "randomize": false,
        "conditions": []
      },
      {
        "id": "duties",
        "type": "single",
        "label": "Welfare/Employment Office Affiliation",
        "section": "About you",
        "showIf": {
          "question": "sector",
          "codes": [
            "public",
            "semi_public"
          ]
        },
        "prompt": "Do your day-to-day duties involve processing, deciding, or supervising social welfare applications, unemployment benefits, or migrant integration support?",
        "options": [
          {
            "code": "yes",
            "label": "Yes, directly"
          },
          {
            "code": "partly",
            "label": "Partially or occasionally"
          },
          {
            "code": "no",
            "label": "No"
          }
        ],
        "help": "",
        "required": true,
        "randomize": false,
        "conditions": []
      },
      {
        "id": "experience",
        "type": "single",
        "label": "Professional Experience",
        "section": "About you",
        "prompt": "How many years have you worked in public administration or social welfare services?",
        "options": [
          {
            "code": "lt2",
            "label": "Less than 2 years"
          },
          {
            "code": "y2_5",
            "label": "2–5 years"
          },
          {
            "code": "y6_10",
            "label": "6–10 years"
          },
          {
            "code": "gt10",
            "label": "More than 10 years"
          }
        ],
        "help": "",
        "required": true,
        "randomize": false,
        "conditions": []
      },
      {
        "id": "scenario",
        "type": "info",
        "label": "Conjoint: contextual introduction",
        "section": "Comparing tools",
        "required": false,
        "prompt": "Please consider a scenario in which you work for a local social welfare office. Your agency is evaluating different proposals for integrating artificial intelligence to assist in processing social welfare applications and employment support. You will be shown 6 independent pairs of proposed AI tools (Tool A vs. Tool B). For each pair, please indicate which tool you would personally prefer your office adopt.",
        "help": "",
        "randomize": false,
        "conditions": []
      },
      {
        "id": "choice",
        "type": "conjoint",
        "label": "Paired conjoint: Tool A vs. Tool B",
        "section": "Comparing tools",
        "tasks": 6,
        "randomizeAttributes": true,
        "profileLabels": {
          "a": "Tool A",
          "b": "Tool B"
        },
        "prompt": "For each pair, please indicate which tool you would personally prefer your office adopt.",
        "attributes": [
          {
            "code": "transparency",
            "label": "Transparency",
            "levels": [
              {
                "code": "score_only",
                "label": "Provides a simple score only (e.g., 'High risk / Low priority')."
              },
              {
                "code": "explained",
                "label": "Provides detailed explanations (e.g., 'Score based on employment history and language skills')."
              }
            ]
          },
          {
            "code": "review",
            "label": "Human Review",
            "levels": [
              {
                "code": "optional",
                "label": "Optional review (AI decision stands unless manually flagged)."
              },
              {
                "code": "mandatory",
                "label": "Mandatory human review required for all administrative cases."
              }
            ]
          },
          {
            "code": "efficiency",
            "label": "Efficiency Impact",
            "levels": [
              {
                "code": "standard",
                "label": "Processes applications at standard speed."
              },
              {
                "code": "faster",
                "label": "Processes applications 20% faster."
              }
            ]
          },
          {
            "code": "fairness",
            "label": "Fairness Safeguards",
            "levels": [
              {
                "code": "none",
                "label": "No specific safeguards against algorithmic bias."
              },
              {
                "code": "safeguards",
                "label": "Includes explicit safeguards for the equal treatment of migrant workers."
              }
            ]
          },
          {
            "code": "accuracy",
            "label": "Predictive Accuracy",
            "levels": [
              {
                "code": "acc85",
                "label": "Standard accuracy of AI support (approx. 85% correct)."
              },
              {
                "code": "acc95",
                "label": "High accuracy of AI support (approx. 95% correct)."
              }
            ]
          }
        ],
        "help": "",
        "required": true,
        "randomize": false,
        "conditions": []
      },
      {
        "id": "a_follow",
        "type": "single",
        "label": "A1 Algorithmic Disagreement Scenario",
        "section": "Questions A",
        "display": "track",
        "caseCard": true,
        "icon": "case",
        "prompt": "Imagine an AI tool recommends denying a social assistance application for a migrant applicant, but based on your professional experience and the case file, you believe the applicant qualifies. How likely would you be to follow the AI's recommendation anyway?",
        "options": [
          {
            "code": "always_follow",
            "label": "Always follow AI"
          },
          {
            "code": "mostly_follow",
            "label": "Mostly follow AI"
          },
          {
            "code": "balance",
            "label": "Balance both"
          },
          {
            "code": "mostly_override",
            "label": "Mostly override"
          },
          {
            "code": "always_override",
            "label": "Always override"
          }
        ],
        "help": "",
        "required": true,
        "randomize": false,
        "conditions": []
      },
      {
        "id": "a_account",
        "type": "single",
        "label": "A2 Attribution of Accountability",
        "section": "Questions A",
        "display": "cards",
        "prompt": "If a frontline bureaucrat overrides an AI recommendation and the decision later turns out to be incorrect (e.g., fraudulent disbursement or wrongful denial), who should bear primary institutional responsibility?",
        "options": [
          {
            "code": "bureaucrat",
            "label": "The individual bureaucrat who made the final sign-off",
            "icon": "person"
          },
          {
            "code": "management",
            "label": "The IT department / agency management that procured the software",
            "icon": "organisation"
          },
          {
            "code": "shared",
            "label": "Shared responsibility between the bureaucrat and the system",
            "icon": "shared"
          }
        ],
        "help": "",
        "required": true,
        "randomize": false,
        "conditions": []
      },
      {
        "id": "a_blackbox",
        "type": "scale",
        "label": "A3 Black-Box Skepticism",
        "section": "Questions A",
        "prompt": "To what extent do you agree with the following statement: 'Even when an AI tool provides no explanation for its score, its underlying data-driven pattern is usually more objective than human intuition.'",
        "scale": {
          "min": 1,
          "max": 7,
          "minLabel": "Strongly Disagree",
          "maxLabel": "Strongly Agree"
        },
        "help": "",
        "required": true,
        "randomize": false,
        "conditions": []
      },
      {
        "id": "b_weight",
        "type": "matrix",
        "label": "B1 Deservingness Criteria Ranking",
        "section": "Questions B",
        "prompt": "When evaluating welfare or employment support applications under heavy caseload pressures, how much weight do you personally place on the following applicant characteristics?",
        "help": "(Scale 1 = No importance, 5 = Critical importance)",
        "scale": {
          "min": 1,
          "max": 5,
          "minLabel": "No importance",
          "maxLabel": "Critical importance"
        },
        "statements": [
          {
            "code": "language",
            "label": "Language proficiency in the national language"
          },
          {
            "code": "contribution",
            "label": "Previous contribution history to social insurance (tax/employment record)"
          },
          {
            "code": "residency",
            "label": "Legal status / duration of residency in the country"
          },
          {
            "code": "integration",
            "label": "Cultural integration efforts and social conduct"
          }
        ],
        "required": true,
        "randomize": false,
        "conditions": []
      },
      {
        "id": "b_scarcity",
        "type": "single",
        "label": "B2 Resource Scarcity Pressure",
        "section": "Questions B",
        "display": "track",
        "prompt": "In your agency, how frequently does a shortage of time or budget force you to prioritize co-national citizens over migrant applicants when resources are tight?",
        "options": [
          {
            "code": "never",
            "label": "Never"
          },
          {
            "code": "rarely",
            "label": "Rarely"
          },
          {
            "code": "frequently",
            "label": "Frequently"
          },
          {
            "code": "very_frequently",
            "label": "Very Frequently"
          },
          {
            "code": "pnta",
            "label": "Prefer not to answer",
            "separate": true
          }
        ],
        "help": "",
        "required": true,
        "randomize": false,
        "conditions": []
      },
      {
        "id": "c_coping",
        "type": "multi",
        "label": "C1 Coping Strategies under Workload",
        "section": "Questions C",
        "display": "cards",
        "required": false,
        "prompt": "When your caseload exceeds manageable levels, how do you typically adapt your decision-making process?",
        "help": "(Select all that apply)",
        "options": [
          {
            "code": "rules",
            "label": "Rely more heavily on standardized rules or automated scores",
            "icon": "rules"
          },
          {
            "code": "cream",
            "label": "Prioritize clients who appear 'most likely to succeed' (cream-skimming)",
            "icon": "priority"
          },
          {
            "code": "less_time",
            "label": "Spend less time verifying documentation details for complex cases",
            "icon": "time"
          },
          {
            "code": "signoff",
            "label": "Request additional supervisor sign-off",
            "icon": "signoff"
          }
        ],
        "randomize": false,
        "conditions": []
      },
      {
        "id": "c_shadow",
        "type": "scale",
        "label": "C2 Institutional Resistance / Shadow Work",
        "section": "Questions C",
        "prompt": "To what extent do you feel frontline workers in your office actively bypass, resist, or ignore official digital tools or guidelines that they feel conflict with fair treatment?",
        "scale": {
          "min": 1,
          "max": 7,
          "minLabel": "Never",
          "maxLabel": "Always"
        },
        "help": "",
        "required": true,
        "randomize": false,
        "conditions": []
      },
      {
        "id": "d_comfort",
        "type": "scale",
        "label": "D1 Self-Reported AI Competence",
        "section": "Questions D",
        "prompt": "How comfortable do you feel interpreting technical outputs, probabilities, or risk scores generated by predictive algorithms?",
        "scale": {
          "min": 1,
          "max": 7,
          "minLabel": "Not comfortable at all",
          "maxLabel": "Extremely comfortable"
        },
        "help": "",
        "required": true,
        "randomize": false,
        "conditions": []
      },
      {
        "id": "d_harm",
        "type": "single",
        "label": "D2 Exposure to Algorithmic Harm",
        "section": "Questions D",
        "prompt": "Have you personally witnessed or heard of instances in your professional network where an automated system generated a clearly biased or unfair outcome for a migrant or minority client?",
        "options": [
          {
            "code": "multiple",
            "label": "Yes, multiple times"
          },
          {
            "code": "once_twice",
            "label": "Yes, once or twice"
          },
          {
            "code": "never",
            "label": "No, never"
          },
          {
            "code": "unsure",
            "label": "Unsure"
          }
        ],
        "help": "",
        "required": true,
        "randomize": false,
        "conditions": []
      }
    ]
  },
  "translations": {
    "de": {
      "review": "machine-translated, not yet reviewed by a native-speaking researcher",
      "offer": true,
      "texts": {
        "title": "KI-Tools im Sozialamt: Welches würden Sie wählen?",
        "summary": "Eine kurze wissenschaftliche Umfrage für Personen, die in der öffentlichen Verwaltung oder im Sozialwesen arbeiten. Sie vergleichen Paare hypothetischer KI-Tools für ein lokales Sozialamt und beantworten einige Fragen zu Ihrer Berufserfahrung.",
        "eligibility": "Für Personen ab 18 Jahren, die in der öffentlichen Verwaltung oder im Sozialwesen arbeiten.",
        "duration_text": "8 bis 10 Minuten",
        "consent_text": "Willkommen und Einwilligungserklärung\nProjekttitel: Künstliche Intelligenz und Verwaltungsangestellte: Eine Untersuchung der Diskriminierung von Migrantinnen und Migranten in europäischen Sozialsystemen\nProjektleitung: Prof. Dr. Anita Manatschal, Schweizerisches Forum für Migrations- und Bevölkerungsstudien (SFM), Universität Neuenburg\n\nWorum geht es in dieser Studie?\nWir führen eine wissenschaftliche Studie durch, um zu verstehen, wie Fachpersonen der öffentlichen Verwaltung verschiedene technologische Hilfsmittel und Systeme der künstlichen Intelligenz (KI) für Sozial- und Arbeitsmarktdienste wahrnehmen, beurteilen und zwischen ihnen wählen.\n\nWas wird von Ihnen erwartet?\nIhnen wird eine kurze Reihe hypothetischer Auswahlszenarien vorgelegt, in denen verschiedene Vorschläge zur Einführung von KI in einem lokalen Sozialamt verglichen werden; darauf folgen allgemeine Fragen zu Ihrer Berufserfahrung. Die gesamte Umfrage dauert ungefähr 8 bis 10 Minuten.\n\nVertraulichkeit und Datenschutz:\nIhre Teilnahme ist vollständig freiwillig. Alle Antworten werden gemäß der Datenschutz-Grundverordnung (DSGVO) und den institutionellen Datenschutzrichtlinien vollständig anonymisiert. Die Daten werden ausschließlich für aggregierte wissenschaftliche Auswertungen und für frei zugängliche Forschungsdatenarchive verwendet. Einzelne Antworten können und werden nicht auf Sie oder Ihre Arbeitgeberin bzw. Ihren Arbeitgeber zurückgeführt.\n\nIndem Sie unten auf „Ich stimme zu“ klicken, bestätigen Sie, dass Sie mindestens 18 Jahre alt sind, in der öffentlichen Verwaltung oder im Sozialwesen arbeiten und in die Teilnahme an dieser Studie einwilligen.",
        "consent.agreeLabel": "Ich stimme der Teilnahme zu (weiter zur Umfrage)",
        "consent.declineLabel": "Ich stimme nicht zu (Umfrage verlassen)",
        "consent.declineMessage": "Sie haben sich entschieden, nicht teilzunehmen. Es wurden keine Antworten von Ihnen gespeichert. Vielen Dank für Ihre Zeit – Sie können dieses Fenster nun schließen.",
        "thanks_text": "Abschlussinformation zur Studie und Dank\nVielen Dank, dass Sie die Umfrage ausgefüllt haben!\n\nWas ist das übergeordnete Ziel dieser Forschung?\nDa Systeme der künstlichen Intelligenz in den öffentlichen Verwaltungen Europas zunehmend eingesetzt werden (unter anderem in den Sozial- und Arbeitsmarktdiensten der Schweiz, Österreichs, Schwedens und Estlands), ist es wesentlich zu verstehen, wie Entscheidungstragende mit direktem Klientenkontakt Effizienz und Fairness gegeneinander abwägen. Dieses Projekt untersucht, ob die Einführung von Algorithmen Muster sozialer Ungleichheit verändert – insbesondere in Bezug auf Arbeitsmigrantinnen und Arbeitsmigranten – und wie menschliche Aufsicht algorithmische Verzerrungen wirksam verringern kann.\n\nHinweis zur Datensicherheit:\nIhre individuellen Antworten sind vollständig vertraulich, werden von allen direkten Identifikationsmerkmalen befreit und gemäß den Data-Governance-Regeln der Universität Neuenburg sicher gespeichert.\n\nWenn Sie Fragen zu dieser Studie, zu Ihren Datenschutzrechten oder zu künftigen Ergebnissen haben, können Sie sich gerne an die Projektleiterin, Prof. Dr. Anita Manatschal (Universität Neuenburg), wenden.\n\nSie können dieses Browserfenster nun schließen. Ihre Antworten wurden erfasst.",
        "section.About you": "Über Sie",
        "q.age.prompt": "Alter",
        "q.age.opt.18_29": "18–29",
        "q.age.opt.30_39": "30–39",
        "q.age.opt.40_49": "40–49",
        "q.age.opt.50_59": "50–59",
        "q.age.opt.60_plus": "60+",
        "q.gender.prompt": "Geschlecht",
        "q.gender.opt.female": "Weiblich",
        "q.gender.opt.male": "Männlich",
        "q.gender.opt.non_binary": "Nicht-binär",
        "q.gender.opt.pnts": "Keine Angabe",
        "q.country.prompt": "Arbeits- / Wohnsitzland",
        "q.country.opt.ch": "Schweiz",
        "q.country.opt.at": "Österreich",
        "q.country.opt.se": "Schweden",
        "q.country.opt.ee": "Estland",
        "q.country.opt.other": "Anderes",
        "q.sector.prompt": "Hauptsektor",
        "q.sector.opt.public": "Öffentlicher Sektor / staatliche Verwaltung",
        "q.sector.opt.semi_public": "Halböffentlich / Sozialversicherungsträger",
        "q.sector.opt.nonprofit": "Non-Profit / NGO / Wohlfahrtsverband",
        "q.sector.opt.private": "Privatsektor / Anderes",
        "q.duties.prompt": "Gehört es zu Ihren täglichen Aufgaben, Anträge auf Sozialleistungen, Leistungen bei Arbeitslosigkeit oder Integrationsunterstützung für Migrantinnen und Migranten zu bearbeiten, darüber zu entscheiden oder diese Tätigkeiten zu beaufsichtigen?",
        "q.duties.opt.yes": "Ja, direkt",
        "q.duties.opt.partly": "Teilweise oder gelegentlich",
        "q.duties.opt.no": "Nein",
        "q.experience.prompt": "Seit wie vielen Jahren arbeiten Sie in der öffentlichen Verwaltung oder im Sozialwesen?",
        "q.experience.opt.lt2": "Weniger als 2 Jahre",
        "q.experience.opt.y2_5": "2–5 Jahre",
        "q.experience.opt.y6_10": "6–10 Jahre",
        "q.experience.opt.gt10": "Mehr als 10 Jahre",
        "section.Comparing tools": "Tools vergleichen",
        "q.scenario.prompt": "Bitte stellen Sie sich vor, Sie arbeiten in einem lokalen Sozialamt. Ihre Behörde prüft verschiedene Vorschläge, wie künstliche Intelligenz eingeführt werden kann, um die Bearbeitung von Anträgen auf Sozialleistungen und die Unterstützung bei der Arbeitsmarktintegration zu erleichtern. Ihnen werden 6 voneinander unabhängige Paare vorgeschlagener KI-Tools gezeigt (Tool A und Tool B). Bitte geben Sie für jedes Paar an, welches Tool Sie persönlich lieber in Ihrem Amt eingeführt sähen.",
        "q.choice.prompt": "Bitte geben Sie für jedes Paar an, welches Tool Sie persönlich lieber in Ihrem Amt eingeführt sähen.",
        "q.choice.attr.transparency": "Transparenz",
        "q.choice.attr.transparency.score_only": "Liefert nur einen einfachen Score (z. B. „Hohes Risiko / Niedrige Priorität“).",
        "q.choice.attr.transparency.explained": "Liefert ausführliche Erklärungen (z. B. „Score beruht auf Erwerbsverlauf und Sprachkenntnissen“).",
        "q.choice.attr.review": "Menschliche Überprüfung",
        "q.choice.attr.review.optional": "Fakultative Überprüfung (die KI-Entscheidung gilt, sofern sie nicht manuell markiert wird).",
        "q.choice.attr.review.mandatory": "Obligatorische menschliche Überprüfung für alle Verwaltungsfälle.",
        "q.choice.attr.efficiency": "Auswirkung auf die Effizienz",
        "q.choice.attr.efficiency.standard": "Bearbeitet Anträge mit üblicher Geschwindigkeit.",
        "q.choice.attr.efficiency.faster": "Bearbeitet Anträge 20 % schneller.",
        "q.choice.attr.fairness": "Schutzvorkehrungen für Fairness",
        "q.choice.attr.fairness.none": "Keine besonderen Schutzvorkehrungen gegen algorithmische Verzerrungen.",
        "q.choice.attr.fairness.safeguards": "Enthält ausdrückliche Schutzvorkehrungen für die Gleichbehandlung von Arbeitsmigrantinnen und Arbeitsmigranten.",
        "q.choice.attr.accuracy": "Vorhersagegenauigkeit",
        "q.choice.attr.accuracy.acc85": "Übliche Genauigkeit der KI-Unterstützung (ca. 85 % richtig).",
        "q.choice.attr.accuracy.acc95": "Hohe Genauigkeit der KI-Unterstützung (ca. 95 % richtig).",
        "q.choice.profile.a": "Tool A",
        "q.choice.profile.b": "Tool B",
        "section.Questions A": "Fragen A",
        "q.a_follow.prompt": "Stellen Sie sich vor, ein KI-Tool empfiehlt, den Sozialhilfeantrag einer Migrantin oder eines Migranten abzulehnen, Sie sind aber aufgrund Ihrer Berufserfahrung und der Fallakte der Ansicht, dass die antragstellende Person anspruchsberechtigt ist. Wie wahrscheinlich ist es, dass Sie der Empfehlung der KI trotzdem folgen würden?",
        "q.a_follow.opt.always_follow": "Immer der KI folgen",
        "q.a_follow.opt.mostly_follow": "Meistens der KI folgen",
        "q.a_follow.opt.balance": "Beides abwägen",
        "q.a_follow.opt.mostly_override": "Meistens überstimmen",
        "q.a_follow.opt.always_override": "Immer überstimmen",
        "q.a_account.prompt": "Wenn eine Sachbearbeiterin oder ein Sachbearbeiter mit direktem Klientenkontakt eine KI-Empfehlung überstimmt und sich die Entscheidung später als falsch erweist (z. B. betrügerisch erlangte Auszahlung oder ungerechtfertigte Ablehnung), wer sollte die institutionelle Hauptverantwortung tragen?",
        "q.a_account.opt.bureaucrat": "Die einzelne Sachbearbeiterin oder der einzelne Sachbearbeiter, die bzw. der die abschließende Freigabe erteilt hat",
        "q.a_account.opt.management": "Die IT-Abteilung / die Leitung der Behörde, die die Software beschafft hat",
        "q.a_account.opt.shared": "Geteilte Verantwortung zwischen der Sachbearbeiterin bzw. dem Sachbearbeiter und dem System",
        "q.a_blackbox.prompt": "Inwieweit stimmen Sie der folgenden Aussage zu: „Auch wenn ein KI-Tool keine Erklärung für seinen Score liefert, ist das zugrunde liegende datenbasierte Muster in der Regel objektiver als die menschliche Intuition.“",
        "q.a_blackbox.scale.min": "Stimme überhaupt nicht zu",
        "q.a_blackbox.scale.max": "Stimme voll und ganz zu",
        "section.Questions B": "Fragen B",
        "q.b_weight.prompt": "Wenn Sie unter hoher Fallbelastung Anträge auf Sozialleistungen oder auf Unterstützung bei der Arbeitsmarktintegration beurteilen: Wie viel Gewicht messen Sie persönlich den folgenden Merkmalen der antragstellenden Person bei?",
        "q.b_weight.help": "(Skala 1 = Keine Bedeutung, 5 = Entscheidende Bedeutung)",
        "q.b_weight.stmt.language": "Kenntnisse der Landessprache",
        "q.b_weight.stmt.contribution": "Bisherige Beiträge an die Sozialversicherung (Steuer- / Erwerbsverlauf)",
        "q.b_weight.stmt.residency": "Rechtsstatus / Aufenthaltsdauer im Land",
        "q.b_weight.stmt.integration": "Bemühungen um kulturelle Integration und soziales Verhalten",
        "q.b_weight.scale.min": "Keine Bedeutung",
        "q.b_weight.scale.max": "Entscheidende Bedeutung",
        "q.b_scarcity.prompt": "Wie häufig zwingt Sie in Ihrer Behörde ein Mangel an Zeit oder Budget dazu, bei knappen Ressourcen Staatsangehörige des eigenen Landes gegenüber antragstellenden Migrantinnen und Migranten vorrangig zu behandeln?",
        "q.b_scarcity.opt.never": "Nie",
        "q.b_scarcity.opt.rarely": "Selten",
        "q.b_scarcity.opt.frequently": "Häufig",
        "q.b_scarcity.opt.very_frequently": "Sehr häufig",
        "q.b_scarcity.opt.pnta": "Keine Antwort",
        "section.Questions C": "Fragen C",
        "q.c_coping.prompt": "Wenn Ihre Fallbelastung das bewältigbare Maß übersteigt: Wie passen Sie Ihren Entscheidungsprozess üblicherweise an?",
        "q.c_coping.help": "(Bitte alles Zutreffende auswählen)",
        "q.c_coping.opt.rules": "Mich stärker auf standardisierte Regeln oder automatisierte Scores stützen",
        "q.c_coping.opt.cream": "Klientinnen und Klienten vorrangig behandeln, die „die besten Erfolgsaussichten“ zu haben scheinen (Cream-Skimming)",
        "q.c_coping.opt.less_time": "Bei komplexen Fällen weniger Zeit für die Prüfung von Details der Unterlagen aufwenden",
        "q.c_coping.opt.signoff": "Eine zusätzliche Freigabe durch Vorgesetzte einholen",
        "q.c_shadow.prompt": "Inwieweit haben Sie den Eindruck, dass Mitarbeitende mit direktem Klientenkontakt in Ihrem Amt offizielle digitale Tools oder Richtlinien, die ihrer Ansicht nach einer fairen Behandlung widersprechen, aktiv umgehen, sich ihnen widersetzen oder sie ignorieren?",
        "q.c_shadow.scale.min": "Nie",
        "q.c_shadow.scale.max": "Immer",
        "section.Questions D": "Fragen D",
        "q.d_comfort.prompt": "Wie sicher fühlen Sie sich bei der Interpretation technischer Ausgaben, Wahrscheinlichkeiten oder Risiko-Scores, die von Vorhersagealgorithmen erzeugt werden?",
        "q.d_comfort.scale.min": "Überhaupt nicht sicher",
        "q.d_comfort.scale.max": "Äußerst sicher",
        "q.d_harm.prompt": "Haben Sie in Ihrem beruflichen Umfeld persönlich Fälle miterlebt oder davon gehört, in denen ein automatisiertes System für eine Klientin oder einen Klienten mit Migrationsgeschichte oder aus einer Minderheit ein eindeutig verzerrtes oder unfaires Ergebnis erzeugt hat?",
        "q.d_harm.opt.multiple": "Ja, mehrmals",
        "q.d_harm.opt.once_twice": "Ja, ein- oder zweimal",
        "q.d_harm.opt.never": "Nein, nie",
        "q.d_harm.opt.unsure": "Unsicher"
      }
    },
    "fr": {
      "review": "machine-translated, not yet reviewed by a native-speaking researcher",
      "offer": true,
      "texts": {
        "title": "Outils d’IA dans les services sociaux : lequel choisiriez-vous ?",
        "summary": "Une courte enquête scientifique destinée aux personnes qui travaillent dans l’administration publique ou les services sociaux. Vous comparez des paires d’outils d’IA hypothétiques pour un service social local et répondez à quelques questions sur votre expérience professionnelle.",
        "eligibility": "Pour les personnes âgées de 18 ans ou plus qui travaillent dans l’administration publique ou les services sociaux.",
        "duration_text": "8 à 10 minutes",
        "consent_text": "Bienvenue et consentement éclairé\nTitre du projet : Intelligence artificielle et agents administratifs : étude de la discrimination à l’égard des personnes migrantes dans les systèmes de protection sociale européens\nResponsable du projet : Prof. Dr. Anita Manatschal, Forum suisse pour l’étude des migrations et de la population (SFM), Université de Neuchâtel\n\nSur quoi porte cette étude ?\nNous menons une étude scientifique afin de comprendre comment les professionnelles et professionnels de l’administration publique perçoivent, évaluent et choisissent différents outils technologiques et systèmes d’intelligence artificielle (IA) destinés aux services sociaux et aux services de l’emploi.\n\nQue vous sera-t-il demandé ?\nUne courte série de scénarios de choix hypothétiques vous sera présentée, comparant différentes propositions d’intégration de l’IA dans un service social local ; elle sera suivie de questions générales sur votre expérience professionnelle. L’enquête dure au total environ 8 à 10 minutes.\n\nConfidentialité et protection des données :\nVotre participation est entièrement volontaire. Toutes les réponses seront entièrement anonymisées, conformément au Règlement général sur la protection des données (RGPD) et aux directives institutionnelles en matière de protection des données. Les données seront utilisées exclusivement pour des analyses scientifiques agrégées et pour des dépôts de données de recherche en libre accès. Aucune réponse individuelle ne peut être ni ne sera reliée à vous ou à l’organisme qui vous emploie.\n\nEn cliquant sur « J’accepte » ci-dessous, vous confirmez que vous avez au moins 18 ans, que vous travaillez dans l’administration publique ou les services sociaux et que vous consentez à participer à cette étude.",
        "consent.agreeLabel": "J’accepte de participer (accéder à l’enquête)",
        "consent.declineLabel": "Je n’accepte pas (quitter l’enquête)",
        "consent.declineMessage": "Vous avez choisi de ne pas participer. Aucune de vos réponses n’a été enregistrée. Merci pour le temps que vous nous avez accordé — vous pouvez maintenant fermer cette fenêtre.",
        "thanks_text": "Informations finales sur l’étude et remerciements\nMerci d’avoir répondu à l’enquête !\n\nQuel est l’objectif général de cette recherche ?\nAlors que les systèmes d’intelligence artificielle sont de plus en plus déployés dans les administrations publiques européennes (notamment dans les services sociaux et les services de l’emploi en Suisse, en Autriche, en Suède et en Estonie), il est essentiel de comprendre comment les personnes de terrain qui prennent les décisions mettent en balance l’efficacité et l’équité. Ce projet examine si l’intégration d’algorithmes modifie les schémas d’inégalité sociale — en particulier à l’égard des travailleuses et travailleurs migrants — et étudie comment la supervision humaine peut atténuer efficacement les biais algorithmiques.\n\nRappel concernant la sécurité des données :\nVos réponses individuelles sont entièrement confidentielles, débarrassées de tout identifiant direct et conservées de manière sécurisée conformément aux règles de gouvernance des données de l’Université de Neuchâtel.\n\nSi vous avez des questions concernant cette étude, vos droits en matière de protection des données ou les résultats à venir, n’hésitez pas à contacter la responsable du projet, Prof. Dr. Anita Manatschal (Université de Neuchâtel).\n\nVous pouvez maintenant fermer cette fenêtre de navigateur. Vos réponses ont été enregistrées.",
        "section.About you": "À propos de vous",
        "q.age.prompt": "Âge",
        "q.age.opt.18_29": "18–29",
        "q.age.opt.30_39": "30–39",
        "q.age.opt.40_49": "40–49",
        "q.age.opt.50_59": "50–59",
        "q.age.opt.60_plus": "60+",
        "q.gender.prompt": "Genre",
        "q.gender.opt.female": "Femme",
        "q.gender.opt.male": "Homme",
        "q.gender.opt.non_binary": "Non binaire",
        "q.gender.opt.pnts": "Je préfère ne pas répondre",
        "q.country.prompt": "Pays de travail / de résidence",
        "q.country.opt.ch": "Suisse",
        "q.country.opt.at": "Autriche",
        "q.country.opt.se": "Suède",
        "q.country.opt.ee": "Estonie",
        "q.country.opt.other": "Autre",
        "q.sector.prompt": "Secteur principal",
        "q.sector.opt.public": "Secteur public / administration publique",
        "q.sector.opt.semi_public": "Parapublic / institution d’assurance sociale",
        "q.sector.opt.nonprofit": "Sans but lucratif / ONG / association d’aide sociale",
        "q.sector.opt.private": "Secteur privé / autre",
        "q.duties.prompt": "Vos tâches quotidiennes consistent-elles à traiter des demandes de prestations sociales, de prestations de chômage ou de soutien à l’intégration des personnes migrantes, à statuer sur celles-ci ou à superviser ces activités ?",
        "q.duties.opt.yes": "Oui, directement",
        "q.duties.opt.partly": "En partie ou occasionnellement",
        "q.duties.opt.no": "Non",
        "q.experience.prompt": "Depuis combien d’années travaillez-vous dans l’administration publique ou les services sociaux ?",
        "q.experience.opt.lt2": "Moins de 2 ans",
        "q.experience.opt.y2_5": "2–5 ans",
        "q.experience.opt.y6_10": "6–10 ans",
        "q.experience.opt.gt10": "Plus de 10 ans",
        "section.Comparing tools": "Comparaison d’outils",
        "q.scenario.prompt": "Veuillez imaginer que vous travaillez dans un service social local. Votre organisme évalue différentes propositions d’intégration de l’intelligence artificielle pour aider au traitement des demandes de prestations sociales et à l’aide à l’emploi. 6 paires indépendantes d’outils d’IA proposés vous seront présentées (outil A et outil B). Pour chaque paire, veuillez indiquer quel outil vous préféreriez personnellement voir adopté par votre service.",
        "q.choice.prompt": "Pour chaque paire, veuillez indiquer quel outil vous préféreriez personnellement voir adopté par votre service.",
        "q.choice.attr.transparency": "Transparence",
        "q.choice.attr.transparency.score_only": "Fournit uniquement un score simple (p. ex. « Risque élevé / Priorité faible »).",
        "q.choice.attr.transparency.explained": "Fournit des explications détaillées (p. ex. « Score fondé sur le parcours professionnel et les compétences linguistiques »).",
        "q.choice.attr.review": "Vérification humaine",
        "q.choice.attr.review.optional": "Vérification facultative (la décision de l’IA s’applique, sauf signalement manuel).",
        "q.choice.attr.review.mandatory": "Vérification humaine obligatoire pour tous les dossiers administratifs.",
        "q.choice.attr.efficiency": "Effet sur l’efficacité",
        "q.choice.attr.efficiency.standard": "Traite les demandes à la vitesse habituelle.",
        "q.choice.attr.efficiency.faster": "Traite les demandes 20 % plus vite.",
        "q.choice.attr.fairness": "Garanties d’équité",
        "q.choice.attr.fairness.none": "Aucune garantie particulière contre les biais algorithmiques.",
        "q.choice.attr.fairness.safeguards": "Comprend des garanties explicites pour l’égalité de traitement des travailleuses et travailleurs migrants.",
        "q.choice.attr.accuracy": "Précision des prédictions",
        "q.choice.attr.accuracy.acc85": "Précision habituelle de l’assistance par IA (env. 85 % de résultats corrects).",
        "q.choice.attr.accuracy.acc95": "Précision élevée de l’assistance par IA (env. 95 % de résultats corrects).",
        "q.choice.profile.a": "Outil A",
        "q.choice.profile.b": "Outil B",
        "section.Questions A": "Questions A",
        "q.a_follow.prompt": "Imaginez qu’un outil d’IA recommande de refuser la demande d’aide sociale d’une personne migrante, alors que, sur la base de votre expérience professionnelle et du dossier, vous estimez que cette personne y a droit. Quelle est la probabilité que vous suiviez malgré tout la recommandation de l’IA ?",
        "q.a_follow.opt.always_follow": "Toujours suivre l’IA",
        "q.a_follow.opt.mostly_follow": "Suivre l’IA la plupart du temps",
        "q.a_follow.opt.balance": "Mettre les deux en balance",
        "q.a_follow.opt.mostly_override": "Passer outre la plupart du temps",
        "q.a_follow.opt.always_override": "Toujours passer outre",
        "q.a_account.prompt": "Si une agente ou un agent de terrain passe outre une recommandation de l’IA et que la décision se révèle par la suite erronée (p. ex. versement obtenu frauduleusement ou refus injustifié), qui devrait porter la responsabilité institutionnelle principale ?",
        "q.a_account.opt.bureaucrat": "L’agente ou l’agent qui a donné la validation finale",
        "q.a_account.opt.management": "Le service informatique / la direction de l’organisme qui a acquis le logiciel",
        "q.a_account.opt.shared": "Une responsabilité partagée entre l’agente ou l’agent et le système",
        "q.a_blackbox.prompt": "Dans quelle mesure êtes-vous d’accord avec l’affirmation suivante : « Même lorsqu’un outil d’IA ne fournit aucune explication pour son score, le schéma fondé sur les données qui le sous-tend est généralement plus objectif que l’intuition humaine. »",
        "q.a_blackbox.scale.min": "Pas du tout d’accord",
        "q.a_blackbox.scale.max": "Tout à fait d’accord",
        "section.Questions B": "Questions B",
        "q.b_weight.prompt": "Lorsque vous évaluez des demandes de prestations sociales ou d’aide à l’emploi alors que votre charge de dossiers est élevée, quel poids accordez-vous personnellement aux caractéristiques suivantes de la personne qui fait la demande ?",
        "q.b_weight.help": "(Échelle : 1 = Aucune importance, 5 = Importance décisive)",
        "q.b_weight.stmt.language": "Maîtrise de la langue nationale",
        "q.b_weight.stmt.contribution": "Historique des cotisations aux assurances sociales (parcours fiscal / professionnel)",
        "q.b_weight.stmt.residency": "Statut juridique / durée de résidence dans le pays",
        "q.b_weight.stmt.integration": "Efforts d’intégration culturelle et comportement social",
        "q.b_weight.scale.min": "Aucune importance",
        "q.b_weight.scale.max": "Importance décisive",
        "q.b_scarcity.prompt": "Dans votre organisme, à quelle fréquence un manque de temps ou de budget vous oblige-t-il à donner la priorité aux ressortissantes et ressortissants du pays par rapport aux personnes migrantes qui font une demande, lorsque les ressources sont limitées ?",
        "q.b_scarcity.opt.never": "Jamais",
        "q.b_scarcity.opt.rarely": "Rarement",
        "q.b_scarcity.opt.frequently": "Fréquemment",
        "q.b_scarcity.opt.very_frequently": "Très fréquemment",
        "q.b_scarcity.opt.pnta": "Je préfère ne pas répondre",
        "section.Questions C": "Questions C",
        "q.c_coping.prompt": "Lorsque votre charge de dossiers dépasse un niveau gérable, comment adaptez-vous habituellement votre processus de décision ?",
        "q.c_coping.help": "(Sélectionnez toutes les réponses qui s’appliquent)",
        "q.c_coping.opt.rules": "M’appuyer davantage sur des règles standardisées ou des scores automatisés",
        "q.c_coping.opt.cream": "Donner la priorité aux bénéficiaires qui semblent avoir « le plus de chances de réussir » (écrémage)",
        "q.c_coping.opt.less_time": "Consacrer moins de temps à la vérification détaillée des documents dans les dossiers complexes",
        "q.c_coping.opt.signoff": "Demander une validation supplémentaire à la hiérarchie",
        "q.c_shadow.prompt": "Dans quelle mesure avez-vous le sentiment que le personnel de terrain de votre service contourne activement les outils numériques ou les directives officiels qu’il juge contraires à un traitement équitable, y résiste ou les ignore ?",
        "q.c_shadow.scale.min": "Jamais",
        "q.c_shadow.scale.max": "Toujours",
        "section.Questions D": "Questions D",
        "q.d_comfort.prompt": "Dans quelle mesure vous sentez-vous à l’aise pour interpréter des résultats techniques, des probabilités ou des scores de risque produits par des algorithmes prédictifs ?",
        "q.d_comfort.scale.min": "Pas du tout à l’aise",
        "q.d_comfort.scale.max": "Extrêmement à l’aise",
        "q.d_harm.prompt": "Avez-vous personnellement été témoin, ou entendu parler dans votre réseau professionnel, de cas où un système automatisé a produit un résultat manifestement biaisé ou inéquitable pour une personne migrante ou issue d’une minorité ?",
        "q.d_harm.opt.multiple": "Oui, plusieurs fois",
        "q.d_harm.opt.once_twice": "Oui, une ou deux fois",
        "q.d_harm.opt.never": "Non, jamais",
        "q.d_harm.opt.unsure": "Je ne sais pas"
      }
    },
    "it": {
      "review": "machine-translated, not yet reviewed by a native-speaking researcher",
      "offer": true,
      "texts": {
        "title": "Strumenti di IA negli uffici dei servizi sociali: quale sceglierebbe?",
        "summary": "Una breve indagine scientifica rivolta a chi lavora nell’amministrazione pubblica o nei servizi sociali. Lei confronta coppie di ipotetici strumenti di IA per un ufficio locale dei servizi sociali e risponde ad alcune domande sulla Sua esperienza professionale.",
        "eligibility": "Per persone di almeno 18 anni che lavorano nell’amministrazione pubblica o nei servizi sociali.",
        "duration_text": "da 8 a 10 minuti",
        "consent_text": "Le diamo il benvenuto – consenso informato\nTitolo del progetto: Intelligenza artificiale e funzionari pubblici: un’analisi della discriminazione nei confronti delle persone migranti nei sistemi di protezione sociale europei\nResponsabile del progetto: Prof. Dr. Anita Manatschal, Swiss Forum for Migration and Population Studies (SFM), University of Neuchâtel\n\nDi che cosa tratta questo studio?\nStiamo conducendo uno studio scientifico per comprendere come le professioniste e i professionisti dell’amministrazione pubblica percepiscono, valutano e scelgono tra diversi strumenti tecnologici e sistemi di intelligenza artificiale (IA) per i servizi sociali e per l’impiego.\n\nChe cosa Le verrà chiesto di fare?\nLe verrà presentata una breve serie di scenari di scelta ipotetici che mettono a confronto diverse proposte di integrazione dell’IA in un ufficio locale dei servizi sociali, seguita da domande generali sulla Sua esperienza professionale. L’intera indagine richiede circa 8-10 minuti.\n\nRiservatezza e protezione dei dati:\nLa Sua partecipazione è del tutto volontaria. Tutte le risposte saranno completamente anonimizzate, nel rispetto del Regolamento generale sulla protezione dei dati (GDPR) e delle direttive istituzionali in materia di protezione dei dati. I dati saranno utilizzati esclusivamente per analisi scientifiche aggregate e per archivi di dati di ricerca ad accesso aperto. Nessuna risposta individuale potrà essere né sarà ricondotta a Lei o all’ente presso cui lavora.\n\nFacendo clic su «Accetto» qui sotto, Lei conferma di avere almeno 18 anni, di lavorare nell’amministrazione pubblica o nei servizi sociali e di acconsentire a partecipare a questo studio.",
        "consent.agreeLabel": "Accetto di partecipare (procedi all’indagine)",
        "consent.declineLabel": "Non accetto (esci dall’indagine)",
        "consent.declineMessage": "Ha scelto di non partecipare. Nessuna delle Sue risposte è stata registrata. Grazie per il tempo dedicato — ora può chiudere questa finestra.",
        "thanks_text": "Informazioni conclusive sullo studio e ringraziamenti\nGrazie per aver completato l’indagine!\n\nQual è lo scopo più ampio di questa ricerca?\nPoiché i sistemi di intelligenza artificiale sono sempre più utilizzati nelle amministrazioni pubbliche europee (compresi i servizi sociali e per l’impiego in Svizzera, Austria, Svezia ed Estonia), è fondamentale comprendere come chi prende decisioni in prima linea bilanci efficienza ed equità. Questo progetto esamina se l’integrazione degli algoritmi modifichi i modelli di disuguaglianza sociale — in particolare per quanto riguarda le lavoratrici e i lavoratori migranti — e studia come la supervisione umana possa attenuare efficacemente le distorsioni algoritmiche.\n\nPromemoria sulla sicurezza dei dati:\nLe Sue risposte individuali sono del tutto riservate, private di ogni identificativo diretto e conservate in modo sicuro secondo le regole di governance dei dati della University of Neuchâtel.\n\nPer qualsiasi domanda su questo studio, sui diritti in materia di protezione dei dati o sui risultati futuri, può contattare la responsabile del progetto, Prof. Dr. Anita Manatschal (University of Neuchâtel).\n\nOra può chiudere questa finestra del browser. Le Sue risposte sono state registrate.",
        "section.About you": "Informazioni su di Lei",
        "q.age.prompt": "Età",
        "q.age.opt.18_29": "18–29",
        "q.age.opt.30_39": "30–39",
        "q.age.opt.40_49": "40–49",
        "q.age.opt.50_59": "50–59",
        "q.age.opt.60_plus": "60+",
        "q.gender.prompt": "Genere",
        "q.gender.opt.female": "Donna",
        "q.gender.opt.male": "Uomo",
        "q.gender.opt.non_binary": "Non binario",
        "q.gender.opt.pnts": "Preferisco non rispondere",
        "q.country.prompt": "Paese di lavoro / di residenza",
        "q.country.opt.ch": "Svizzera",
        "q.country.opt.at": "Austria",
        "q.country.opt.se": "Svezia",
        "q.country.opt.ee": "Estonia",
        "q.country.opt.other": "Altro",
        "q.sector.prompt": "Settore principale",
        "q.sector.opt.public": "Settore pubblico / amministrazione statale",
        "q.sector.opt.semi_public": "Parapubblico / istituto di assicurazione sociale",
        "q.sector.opt.nonprofit": "Non profit / ONG / associazione assistenziale",
        "q.sector.opt.private": "Settore privato / altro",
        "q.duties.prompt": "Le Sue mansioni quotidiane comprendono il trattamento, la decisione o la supervisione di domande di prestazioni sociali, di prestazioni di disoccupazione o di sostegno all’integrazione delle persone migranti?",
        "q.duties.opt.yes": "Sì, direttamente",
        "q.duties.opt.partly": "In parte o occasionalmente",
        "q.duties.opt.no": "No",
        "q.experience.prompt": "Da quanti anni lavora nell’amministrazione pubblica o nei servizi sociali?",
        "q.experience.opt.lt2": "Meno di 2 anni",
        "q.experience.opt.y2_5": "2–5 anni",
        "q.experience.opt.y6_10": "6–10 anni",
        "q.experience.opt.gt10": "Più di 10 anni",
        "section.Comparing tools": "Confronto tra strumenti",
        "q.scenario.prompt": "Immagini di lavorare in un ufficio locale dei servizi sociali. Il Suo ente sta valutando diverse proposte di integrazione dell’intelligenza artificiale a supporto del trattamento delle domande di prestazioni sociali e del sostegno all’occupazione. Le verranno mostrate 6 coppie indipendenti di strumenti di IA proposti (Strumento A e Strumento B). Per ogni coppia, indichi quale strumento preferirebbe personalmente che il Suo ufficio adottasse.",
        "q.choice.prompt": "Per ogni coppia, indichi quale strumento preferirebbe personalmente che il Suo ufficio adottasse.",
        "q.choice.attr.transparency": "Trasparenza",
        "q.choice.attr.transparency.score_only": "Fornisce solo un punteggio semplice (ad es. «Rischio elevato / Priorità bassa»).",
        "q.choice.attr.transparency.explained": "Fornisce spiegazioni dettagliate (ad es. «Punteggio basato sul percorso lavorativo e sulle competenze linguistiche»).",
        "q.choice.attr.review": "Revisione umana",
        "q.choice.attr.review.optional": "Revisione facoltativa (la decisione dell’IA resta valida salvo segnalazione manuale).",
        "q.choice.attr.review.mandatory": "Revisione umana obbligatoria per tutte le pratiche amministrative.",
        "q.choice.attr.efficiency": "Effetto sull’efficienza",
        "q.choice.attr.efficiency.standard": "Tratta le domande alla velocità abituale.",
        "q.choice.attr.efficiency.faster": "Tratta le domande il 20% più velocemente.",
        "q.choice.attr.fairness": "Garanzie di equità",
        "q.choice.attr.fairness.none": "Nessuna garanzia specifica contro le distorsioni algoritmiche.",
        "q.choice.attr.fairness.safeguards": "Comprende garanzie esplicite per la parità di trattamento delle lavoratrici e dei lavoratori migranti.",
        "q.choice.attr.accuracy": "Accuratezza predittiva",
        "q.choice.attr.accuracy.acc85": "Accuratezza abituale del supporto dell’IA (circa l’85% di risultati corretti).",
        "q.choice.attr.accuracy.acc95": "Accuratezza elevata del supporto dell’IA (circa il 95% di risultati corretti).",
        "q.choice.profile.a": "Strumento A",
        "q.choice.profile.b": "Strumento B",
        "section.Questions A": "Domande A",
        "q.a_follow.prompt": "Immagini che uno strumento di IA raccomandi di respingere la domanda di assistenza sociale di una persona migrante, mentre Lei, in base alla Sua esperienza professionale e al fascicolo, ritiene che la persona richiedente ne abbia diritto. Con quale probabilità seguirebbe comunque la raccomandazione dell’IA?",
        "q.a_follow.opt.always_follow": "Seguire sempre l’IA",
        "q.a_follow.opt.mostly_follow": "Seguire per lo più l’IA",
        "q.a_follow.opt.balance": "Bilanciare entrambe",
        "q.a_follow.opt.mostly_override": "Per lo più disattenderla",
        "q.a_follow.opt.always_override": "Disattenderla sempre",
        "q.a_account.prompt": "Se una funzionaria o un funzionario di prima linea disattende una raccomandazione dell’IA e la decisione si rivela in seguito errata (ad es. erogazione ottenuta in modo fraudolento o rifiuto ingiustificato), chi dovrebbe assumere la principale responsabilità istituzionale?",
        "q.a_account.opt.bureaucrat": "La singola funzionaria o il singolo funzionario che ha dato l’approvazione finale",
        "q.a_account.opt.management": "Il reparto informatico / la direzione dell’ente che ha acquistato il software",
        "q.a_account.opt.shared": "Responsabilità condivisa tra la funzionaria o il funzionario e il sistema",
        "q.a_blackbox.prompt": "In che misura è d’accordo con la seguente affermazione: «Anche quando uno strumento di IA non fornisce alcuna spiegazione per il suo punteggio, lo schema basato sui dati che ne è alla base è di solito più obiettivo dell’intuizione umana.»",
        "q.a_blackbox.scale.min": "Per niente d’accordo",
        "q.a_blackbox.scale.max": "Completamente d’accordo",
        "section.Questions B": "Domande B",
        "q.b_weight.prompt": "Quando valuta domande di prestazioni sociali o di sostegno all’occupazione sotto la pressione di un elevato carico di pratiche, quanto peso attribuisce personalmente alle seguenti caratteristiche della persona richiedente?",
        "q.b_weight.help": "(Scala: 1 = Nessuna importanza, 5 = Importanza determinante)",
        "q.b_weight.stmt.language": "Padronanza della lingua nazionale",
        "q.b_weight.stmt.contribution": "Storia contributiva pregressa presso le assicurazioni sociali (percorso fiscale / lavorativo)",
        "q.b_weight.stmt.residency": "Statuto giuridico / durata della residenza nel Paese",
        "q.b_weight.stmt.integration": "Sforzi di integrazione culturale e comportamento sociale",
        "q.b_weight.scale.min": "Nessuna importanza",
        "q.b_weight.scale.max": "Importanza determinante",
        "q.b_scarcity.prompt": "Nel Suo ente, con quale frequenza la mancanza di tempo o di budget La costringe a dare la priorità alle cittadine e ai cittadini del Paese rispetto alle persone migranti richiedenti, quando le risorse sono scarse?",
        "q.b_scarcity.opt.never": "Mai",
        "q.b_scarcity.opt.rarely": "Raramente",
        "q.b_scarcity.opt.frequently": "Frequentemente",
        "q.b_scarcity.opt.very_frequently": "Molto frequentemente",
        "q.b_scarcity.opt.pnta": "Preferisco non rispondere",
        "section.Questions C": "Domande C",
        "q.c_coping.prompt": "Quando il Suo carico di pratiche supera un livello gestibile, come adatta di solito il Suo processo decisionale?",
        "q.c_coping.help": "(Selezioni tutte le risposte pertinenti)",
        "q.c_coping.opt.rules": "Affidarmi maggiormente a regole standardizzate o a punteggi automatizzati",
        "q.c_coping.opt.cream": "Dare la priorità alle persone assistite che sembrano avere «le maggiori probabilità di successo» (cream-skimming)",
        "q.c_coping.opt.less_time": "Dedicare meno tempo alla verifica dei dettagli della documentazione nei casi complessi",
        "q.c_coping.opt.signoff": "Richiedere un’ulteriore approvazione da parte di una persona superiore",
        "q.c_shadow.prompt": "In che misura ha l’impressione che il personale di prima linea del Suo ufficio aggiri attivamente, contrasti o ignori gli strumenti digitali o le direttive ufficiali che ritiene in conflitto con un trattamento equo?",
        "q.c_shadow.scale.min": "Mai",
        "q.c_shadow.scale.max": "Sempre",
        "section.Questions D": "Domande D",
        "q.d_comfort.prompt": "Quanto si sente a Suo agio nell’interpretare risultati tecnici, probabilità o punteggi di rischio generati da algoritmi predittivi?",
        "q.d_comfort.scale.min": "Per niente a mio agio",
        "q.d_comfort.scale.max": "Estremamente a mio agio",
        "q.d_harm.prompt": "Ha assistito personalmente, o ha sentito parlare nella Sua rete professionale, di casi in cui un sistema automatizzato ha prodotto un risultato chiaramente distorto o iniquo per una persona migrante o appartenente a una minoranza?",
        "q.d_harm.opt.multiple": "Sì, più volte",
        "q.d_harm.opt.once_twice": "Sì, una o due volte",
        "q.d_harm.opt.never": "No, mai",
        "q.d_harm.opt.unsure": "Non so"
      }
    },
    "sv": {
      "review": "machine-translated, not yet reviewed by a native-speaking researcher",
      "offer": true,
      "texts": {
        "title": "AI-verktyg på socialkontor: vilket skulle du välja?",
        "summary": "En kort vetenskaplig enkät för dig som arbetar inom offentlig förvaltning eller socialtjänst. Du jämför par av hypotetiska AI-verktyg för ett lokalt socialkontor och svarar på några frågor om din yrkeserfarenhet.",
        "eligibility": "För personer som är 18 år eller äldre och arbetar inom offentlig förvaltning eller socialtjänst.",
        "duration_text": "8 till 10 minuter",
        "consent_text": "Välkommen och informerat samtycke\nProjekttitel: Artificiell intelligens och byråkrater: en undersökning av diskriminering av migranter i europeiska välfärdssystem\nProjektledare: Prof. Dr. Anita Manatschal, Swiss Forum for Migration and Population Studies (SFM), University of Neuchâtel\n\nVad handlar studien om?\nVi genomför en vetenskaplig studie för att förstå hur yrkesverksamma inom offentlig förvaltning uppfattar, bedömer och väljer mellan olika tekniska verktyg och system med artificiell intelligens (AI) för välfärds- och arbetsmarknadstjänster.\n\nVad kommer du att ombes göra?\nDu får se en kort serie hypotetiska valscenarier där olika förslag på hur AI kan införas på ett lokalt socialkontor jämförs, följt av allmänna frågor om din yrkeserfarenhet. Hela enkäten tar ungefär 8 till 10 minuter.\n\nKonfidentialitet och dataskydd:\nDitt deltagande är helt frivilligt. Alla svar anonymiseras fullständigt i enlighet med den allmänna dataskyddsförordningen (GDPR) och institutionella riktlinjer för dataskydd. Uppgifterna används uteslutande för aggregerad vetenskaplig analys och för öppet tillgängliga forskningsdataarkiv. Inga enskilda svar kan eller kommer att spåras tillbaka till dig eller till din arbetsgivare.\n\nGenom att klicka på ”Jag samtycker” nedan bekräftar du att du är minst 18 år, arbetar inom offentlig förvaltning eller socialtjänst och samtycker till att delta i denna studie.",
        "consent.agreeLabel": "Jag samtycker till att delta (gå vidare till enkäten)",
        "consent.declineLabel": "Jag samtycker inte (lämna enkäten)",
        "consent.declineMessage": "Du har valt att inte delta. Inga av dina svar har sparats. Tack för din tid – du kan nu stänga det här fönstret.",
        "thanks_text": "Avslutande information om studien och tack\nTack för att du har besvarat enkäten!\n\nVad är det övergripande syftet med forskningen?\nEftersom system med artificiell intelligens används alltmer inom offentlig förvaltning i Europa (bland annat inom välfärds- och arbetsmarknadstjänster i Schweiz, Österrike, Sverige och Estland) är det mycket viktigt att förstå hur beslutsfattare i den direkta klientkontakten väger effektivitet mot rättvisa. Projektet undersöker om införandet av algoritmer förändrar mönster av social ojämlikhet – särskilt när det gäller migrantarbetare – och hur mänsklig tillsyn effektivt kan motverka algoritmisk snedvridning.\n\nPåminnelse om datasäkerhet:\nDina individuella svar är helt konfidentiella, rensade från alla direkta identifierare och lagras säkert enligt University of Neuchâtels regler för datastyrning.\n\nOm du har frågor om studien, om dina rättigheter i fråga om dataskydd eller om kommande resultat är du välkommen att kontakta projektledaren, Prof. Dr. Anita Manatschal (University of Neuchâtel).\n\nDu kan nu stänga det här webbläsarfönstret. Dina svar har registrerats.",
        "section.About you": "Om dig",
        "q.age.prompt": "Ålder",
        "q.age.opt.18_29": "18–29",
        "q.age.opt.30_39": "30–39",
        "q.age.opt.40_49": "40–49",
        "q.age.opt.50_59": "50–59",
        "q.age.opt.60_plus": "60+",
        "q.gender.prompt": "Kön",
        "q.gender.opt.female": "Kvinna",
        "q.gender.opt.male": "Man",
        "q.gender.opt.non_binary": "Icke-binär",
        "q.gender.opt.pnts": "Vill inte uppge",
        "q.country.prompt": "Arbetsland / bosättningsland",
        "q.country.opt.ch": "Schweiz",
        "q.country.opt.at": "Österrike",
        "q.country.opt.se": "Sverige",
        "q.country.opt.ee": "Estland",
        "q.country.opt.other": "Annat",
        "q.sector.prompt": "Huvudsaklig sektor",
        "q.sector.opt.public": "Offentlig sektor / statlig förvaltning",
        "q.sector.opt.semi_public": "Halvoffentlig / socialförsäkringsinstitution",
        "q.sector.opt.nonprofit": "Ideell sektor / NGO / välfärdsorganisation",
        "q.sector.opt.private": "Privat sektor / annat",
        "q.duties.prompt": "Ingår det i dina dagliga arbetsuppgifter att handlägga, besluta om eller ha tillsyn över ansökningar om sociala förmåner, arbetslöshetsersättning eller integrationsstöd för migranter?",
        "q.duties.opt.yes": "Ja, direkt",
        "q.duties.opt.partly": "Delvis eller ibland",
        "q.duties.opt.no": "Nej",
        "q.experience.prompt": "Hur många år har du arbetat inom offentlig förvaltning eller socialtjänst?",
        "q.experience.opt.lt2": "Mindre än 2 år",
        "q.experience.opt.y2_5": "2–5 år",
        "q.experience.opt.y6_10": "6–10 år",
        "q.experience.opt.gt10": "Mer än 10 år",
        "section.Comparing tools": "Jämför verktyg",
        "q.scenario.prompt": "Föreställ dig att du arbetar på ett lokalt socialkontor. Din myndighet utvärderar olika förslag på hur artificiell intelligens kan införas som stöd i handläggningen av ansökningar om sociala förmåner och arbetsmarknadsstöd. Du kommer att få se 6 oberoende par av föreslagna AI-verktyg (verktyg A och verktyg B). Ange för varje par vilket verktyg du personligen helst skulle se att ditt kontor inför.",
        "q.choice.prompt": "Ange för varje par vilket verktyg du personligen helst skulle se att ditt kontor inför.",
        "q.choice.attr.transparency": "Transparens",
        "q.choice.attr.transparency.score_only": "Ger endast en enkel poäng (t.ex. ”Hög risk / Låg prioritet”).",
        "q.choice.attr.transparency.explained": "Ger utförliga förklaringar (t.ex. ”Poängen bygger på arbetshistorik och språkkunskaper”).",
        "q.choice.attr.review": "Mänsklig granskning",
        "q.choice.attr.review.optional": "Frivillig granskning (AI-beslutet gäller om det inte flaggas manuellt).",
        "q.choice.attr.review.mandatory": "Obligatorisk mänsklig granskning av alla förvaltningsärenden.",
        "q.choice.attr.efficiency": "Effekt på effektiviteten",
        "q.choice.attr.efficiency.standard": "Handlägger ansökningar i normal takt.",
        "q.choice.attr.efficiency.faster": "Handlägger ansökningar 20 % snabbare.",
        "q.choice.attr.fairness": "Skyddsåtgärder för rättvisa",
        "q.choice.attr.fairness.none": "Inga särskilda skyddsåtgärder mot algoritmisk snedvridning.",
        "q.choice.attr.fairness.safeguards": "Innehåller uttryckliga skyddsåtgärder för likabehandling av migrantarbetare.",
        "q.choice.attr.accuracy": "Prediktiv träffsäkerhet",
        "q.choice.attr.accuracy.acc85": "Normal träffsäkerhet i AI-stödet (ca 85 % rätt).",
        "q.choice.attr.accuracy.acc95": "Hög träffsäkerhet i AI-stödet (ca 95 % rätt).",
        "q.choice.profile.a": "Verktyg A",
        "q.choice.profile.b": "Verktyg B",
        "section.Questions A": "Frågor A",
        "q.a_follow.prompt": "Föreställ dig att ett AI-verktyg rekommenderar avslag på en ansökan om ekonomiskt bistånd från en sökande som är migrant, men att du utifrån din yrkeserfarenhet och akten anser att den sökande har rätt till biståndet. Hur sannolikt är det att du ändå skulle följa AI:ns rekommendation?",
        "q.a_follow.opt.always_follow": "Alltid följa AI:n",
        "q.a_follow.opt.mostly_follow": "Oftast följa AI:n",
        "q.a_follow.opt.balance": "Väga båda mot varandra",
        "q.a_follow.opt.mostly_override": "Oftast frångå den",
        "q.a_follow.opt.always_override": "Alltid frångå den",
        "q.a_account.prompt": "Om en handläggare i direkt klientkontakt frångår en AI-rekommendation och beslutet senare visar sig vara felaktigt (t.ex. en utbetalning som erhållits genom bedrägeri eller ett felaktigt avslag), vem bör bära det huvudsakliga institutionella ansvaret?",
        "q.a_account.opt.bureaucrat": "Den enskilda handläggare som gav det slutliga godkännandet",
        "q.a_account.opt.management": "IT-avdelningen / myndighetens ledning som upphandlade programvaran",
        "q.a_account.opt.shared": "Delat ansvar mellan handläggaren och systemet",
        "q.a_blackbox.prompt": "I vilken utsträckning instämmer du i följande påstående: ”Även när ett AI-verktyg inte ger någon förklaring till sin poäng är det underliggande datadrivna mönstret vanligtvis mer objektivt än mänsklig intuition.”",
        "q.a_blackbox.scale.min": "Instämmer inte alls",
        "q.a_blackbox.scale.max": "Instämmer helt",
        "section.Questions B": "Frågor B",
        "q.b_weight.prompt": "När du bedömer ansökningar om sociala förmåner eller arbetsmarknadsstöd under hög ärendebelastning, hur stor vikt lägger du personligen vid följande egenskaper hos den sökande?",
        "q.b_weight.help": "(Skala: 1 = Ingen betydelse, 5 = Avgörande betydelse)",
        "q.b_weight.stmt.language": "Kunskaper i landets språk",
        "q.b_weight.stmt.contribution": "Tidigare inbetalningar till socialförsäkringen (skatte- / anställningshistorik)",
        "q.b_weight.stmt.residency": "Rättslig status / bosättningstid i landet",
        "q.b_weight.stmt.integration": "Ansträngningar för kulturell integration och socialt uppträdande",
        "q.b_weight.scale.min": "Ingen betydelse",
        "q.b_weight.scale.max": "Avgörande betydelse",
        "q.b_scarcity.prompt": "Hur ofta tvingar brist på tid eller budget dig, i din myndighet, att prioritera landets egna medborgare framför sökande som är migranter när resurserna är knappa?",
        "q.b_scarcity.opt.never": "Aldrig",
        "q.b_scarcity.opt.rarely": "Sällan",
        "q.b_scarcity.opt.frequently": "Ofta",
        "q.b_scarcity.opt.very_frequently": "Mycket ofta",
        "q.b_scarcity.opt.pnta": "Vill inte svara",
        "section.Questions C": "Frågor C",
        "q.c_coping.prompt": "När din ärendebelastning överstiger en hanterbar nivå, hur anpassar du vanligtvis din beslutsprocess?",
        "q.c_coping.help": "(Välj alla som stämmer)",
        "q.c_coping.opt.rules": "Förlitar mig mer på standardiserade regler eller automatiserade poäng",
        "q.c_coping.opt.cream": "Prioriterar klienter som verkar ha ”störst chans att lyckas” (cream-skimming)",
        "q.c_coping.opt.less_time": "Lägger mindre tid på att kontrollera detaljer i underlagen i komplexa ärenden",
        "q.c_coping.opt.signoff": "Begär ytterligare godkännande från en chef",
        "q.c_shadow.prompt": "I vilken utsträckning upplever du att personal i direkt klientkontakt på ditt kontor aktivt kringgår, motsätter sig eller ignorerar officiella digitala verktyg eller riktlinjer som de anser strider mot en rättvis behandling?",
        "q.c_shadow.scale.min": "Aldrig",
        "q.c_shadow.scale.max": "Alltid",
        "section.Questions D": "Frågor D",
        "q.d_comfort.prompt": "Hur bekväm känner du dig med att tolka tekniska utdata, sannolikheter eller riskpoäng som genereras av prediktiva algoritmer?",
        "q.d_comfort.scale.min": "Inte alls bekväm",
        "q.d_comfort.scale.max": "Extremt bekväm",
        "q.d_harm.prompt": "Har du personligen bevittnat, eller hört talas om i ditt yrkesnätverk, fall där ett automatiserat system gav ett tydligt snedvridet eller orättvist utfall för en klient som är migrant eller tillhör en minoritet?",
        "q.d_harm.opt.multiple": "Ja, flera gånger",
        "q.d_harm.opt.once_twice": "Ja, en eller två gånger",
        "q.d_harm.opt.never": "Nej, aldrig",
        "q.d_harm.opt.unsure": "Osäker"
      }
    },
    "et": {
      "review": "machine-translated, not yet reviewed by a native-speaking researcher",
      "offer": true,
      "texts": {
        "title": "Tehisintellekti tööriistad sotsiaalhoolekandeasutuses: millise teie valiksite?",
        "summary": "Lühike teadusuuring inimestele, kes töötavad avalikus halduses või sotsiaalteenuste valdkonnas. Te võrdlete kohaliku sotsiaalhoolekandeasutuse jaoks mõeldud hüpoteetiliste tehisintellekti tööriistade paare ja vastate mõnele küsimusele oma töökogemuse kohta.",
        "eligibility": "Vähemalt 18-aastastele inimestele, kes töötavad avalikus halduses või sotsiaalteenuste valdkonnas.",
        "duration_text": "8–10 minutit",
        "consent_text": "Tere tulemast ja teadev nõusolek\nProjekti pealkiri: Tehisintellekt ja ametnikud: sisserändajate diskrimineerimise uurimine Euroopa hoolekandesüsteemides\nProjektijuht: Prof. Dr. Anita Manatschal, Swiss Forum for Migration and Population Studies (SFM), University of Neuchâtel\n\nMillest see uuring räägib?\nViime läbi teadusuuringut, et mõista, kuidas avaliku halduse spetsialistid tajuvad ja hindavad hoolekande- ja tööhõiveteenuste jaoks mõeldud erinevaid tehnoloogilisi tööriistu ja tehisintellekti (TI) süsteeme ning kuidas nad nende vahel valivad.\n\nMida teil palutakse teha?\nTeile esitatakse lühike seeria hüpoteetilisi valikustsenaariume, milles võrreldakse erinevaid ettepanekuid tehisintellekti kasutuselevõtuks kohalikus sotsiaalhoolekandeasutuses; seejärel järgnevad üldised küsimused teie töökogemuse kohta. Kogu küsitlus võtab aega ligikaudu 8–10 minutit.\n\nKonfidentsiaalsus ja andmekaitse:\nTeie osalemine on täiesti vabatahtlik. Kõik vastused muudetakse täielikult anonüümseks kooskõlas isikuandmete kaitse üldmäärusega (GDPR) ja asutuse andmekaitsejuhistega. Andmeid kasutatakse üksnes koondatud teaduslikuks analüüsiks ja avatud juurdepääsuga teadusandmete arhiivides. Ühtegi üksikvastust ei saa seostada ega seostata teie ega teie tööandjaga.\n\nKlõpsates allpool nupul „Nõustun“, kinnitate, et olete vähemalt 18-aastane, töötate avalikus halduses või sotsiaalteenuste valdkonnas ja nõustute selles uuringus osalema.",
        "consent.agreeLabel": "Nõustun osalema (jätka küsitlusega)",
        "consent.declineLabel": "Ei nõustu (lahku küsitlusest)",
        "consent.declineMessage": "Te otsustasite mitte osaleda. Ühtegi teie vastust ei ole salvestatud. Täname teid aja eest – võite selle akna nüüd sulgeda.",
        "thanks_text": "Uuringu lõppteave ja tänu\nTäname, et täitsite küsitluse!\n\nMis on selle uurimistöö laiem eesmärk?\nKuna tehisintellekti süsteeme võetakse Euroopa avalikus halduses üha enam kasutusele (sealhulgas hoolekande- ja tööhõiveteenustes Šveitsis, Austrias, Rootsis ja Eestis), on väga oluline mõista, kuidas eesliinil otsuseid tegevad töötajad kaaluvad tõhusust ja õiglust. Projektis uuritakse, kas algoritmide kasutuselevõtt muudab sotsiaalse ebavõrdsuse mustreid – eelkõige seoses võõrtöötajatega – ning kuidas inimjärelevalve saab algoritmilist kallutatust tõhusalt leevendada.\n\nMeeldetuletus andmete turvalisuse kohta:\nTeie individuaalsed vastused on täiesti konfidentsiaalsed, neist on eemaldatud kõik otsesed tunnused ja neid säilitatakse turvaliselt vastavalt University of Neuchâteli andmehalduse reeglitele.\n\nKui teil on küsimusi selle uuringu, andmekaitseõiguste või tulevaste tulemuste kohta, võtke julgelt ühendust projektijuhiga, Prof. Dr. Anita Manatschal (University of Neuchâtel).\n\nVõite selle brauseriakna nüüd sulgeda. Teie vastused on salvestatud.",
        "section.About you": "Teie kohta",
        "q.age.prompt": "Vanus",
        "q.age.opt.18_29": "18–29",
        "q.age.opt.30_39": "30–39",
        "q.age.opt.40_49": "40–49",
        "q.age.opt.50_59": "50–59",
        "q.age.opt.60_plus": "60+",
        "q.gender.prompt": "Sugu",
        "q.gender.opt.female": "Naine",
        "q.gender.opt.male": "Mees",
        "q.gender.opt.non_binary": "Mittebinaarne",
        "q.gender.opt.pnts": "Ei soovi öelda",
        "q.country.prompt": "Töö- / elukohariik",
        "q.country.opt.ch": "Šveits",
        "q.country.opt.at": "Austria",
        "q.country.opt.se": "Rootsi",
        "q.country.opt.ee": "Eesti",
        "q.country.opt.other": "Muu",
        "q.sector.prompt": "Peamine sektor",
        "q.sector.opt.public": "Avalik sektor / riigihaldus",
        "q.sector.opt.semi_public": "Poolavalik sektor / sotsiaalkindlustusasutus",
        "q.sector.opt.nonprofit": "Mittetulundussektor / vabaühendus / hoolekandeühing",
        "q.sector.opt.private": "Erasektor / muu",
        "q.duties.prompt": "Kas teie igapäevaste tööülesannete hulka kuulub sotsiaaltoetuste, töötushüvitiste või sisserändajate lõimumistoetuse taotluste menetlemine, nende üle otsustamine või selle töö järelevalve?",
        "q.duties.opt.yes": "Jah, otseselt",
        "q.duties.opt.partly": "Osaliselt või aeg-ajalt",
        "q.duties.opt.no": "Ei",
        "q.experience.prompt": "Mitu aastat olete töötanud avalikus halduses või sotsiaalteenuste valdkonnas?",
        "q.experience.opt.lt2": "Vähem kui 2 aastat",
        "q.experience.opt.y2_5": "2–5 aastat",
        "q.experience.opt.y6_10": "6–10 aastat",
        "q.experience.opt.gt10": "Rohkem kui 10 aastat",
        "section.Comparing tools": "Tööriistade võrdlus",
        "q.scenario.prompt": "Palun kujutlege, et töötate kohalikus sotsiaalhoolekandeasutuses. Teie asutus hindab erinevaid ettepanekuid tehisintellekti kasutuselevõtuks, et toetada sotsiaaltoetuste taotluste menetlemist ja tööhõive toetamist. Teile näidatakse 6 üksteisest sõltumatut paari pakutud tehisintellekti tööriistu (tööriist A ja tööriist B). Palun märkige iga paari puhul, kumma tööriista kasutuselevõttu oma asutuses te isiklikult eelistaksite.",
        "q.choice.prompt": "Palun märkige iga paari puhul, kumma tööriista kasutuselevõttu oma asutuses te isiklikult eelistaksite.",
        "q.choice.attr.transparency": "Läbipaistvus",
        "q.choice.attr.transparency.score_only": "Annab ainult lihtsa skoori (nt „Kõrge risk / Madal prioriteet“).",
        "q.choice.attr.transparency.explained": "Annab üksikasjalikud selgitused (nt „Skoor põhineb töökäigul ja keeleoskusel“).",
        "q.choice.attr.review": "Inimkontroll",
        "q.choice.attr.review.optional": "Vabatahtlik kontroll (tehisintellekti otsus jääb kehtima, kui seda käsitsi ei märgistata).",
        "q.choice.attr.review.mandatory": "Kohustuslik inimkontroll kõigi haldusjuhtumite puhul.",
        "q.choice.attr.efficiency": "Mõju tõhususele",
        "q.choice.attr.efficiency.standard": "Menetleb taotlusi tavapärase kiirusega.",
        "q.choice.attr.efficiency.faster": "Menetleb taotlusi 20% kiiremini.",
        "q.choice.attr.fairness": "Õigluse tagatised",
        "q.choice.attr.fairness.none": "Algoritmilise kallutatuse vastu puuduvad eraldi tagatised.",
        "q.choice.attr.fairness.safeguards": "Sisaldab selgesõnalisi tagatisi võõrtöötajate võrdseks kohtlemiseks.",
        "q.choice.attr.accuracy": "Prognoosi täpsus",
        "q.choice.attr.accuracy.acc85": "Tehisintellekti toe tavapärane täpsus (ligikaudu 85% õigeid tulemusi).",
        "q.choice.attr.accuracy.acc95": "Tehisintellekti toe kõrge täpsus (ligikaudu 95% õigeid tulemusi).",
        "q.choice.profile.a": "Tööriist A",
        "q.choice.profile.b": "Tööriist B",
        "section.Questions A": "Küsimused A",
        "q.a_follow.prompt": "Kujutlege, et tehisintellekti tööriist soovitab sisserändajast taotleja sotsiaalabi taotluse tagasi lükata, kuid teie hinnangul, mis tugineb teie töökogemusele ja toimikule, on taotlejal õigus abi saada. Kui tõenäoliselt järgiksite sellegipoolest tehisintellekti soovitust?",
        "q.a_follow.opt.always_follow": "Järgin alati tehisintellekti",
        "q.a_follow.opt.mostly_follow": "Järgin enamasti tehisintellekti",
        "q.a_follow.opt.balance": "Kaalun mõlemat",
        "q.a_follow.opt.mostly_override": "Jätan enamasti kõrvale",
        "q.a_follow.opt.always_override": "Jätan alati kõrvale",
        "q.a_account.prompt": "Kui eesliiniametnik jätab tehisintellekti soovituse kõrvale ja otsus osutub hiljem valeks (nt pettusega saadud väljamakse või alusetu keeldumine), siis kes peaks kandma peamist institutsionaalset vastutust?",
        "q.a_account.opt.bureaucrat": "Konkreetne ametnik, kes andis lõpliku kinnituse",
        "q.a_account.opt.management": "IT-osakond / asutuse juhtkond, kes tarkvara hankis",
        "q.a_account.opt.shared": "Jagatud vastutus ametniku ja süsteemi vahel",
        "q.a_blackbox.prompt": "Mil määral nõustute järgmise väitega: „Isegi kui tehisintellekti tööriist ei selgita oma skoori, on selle aluseks olev andmepõhine muster tavaliselt objektiivsem kui inimese intuitsioon.“",
        "q.a_blackbox.scale.min": "Ei nõustu üldse",
        "q.a_blackbox.scale.max": "Nõustun täielikult",
        "section.Questions B": "Küsimused B",
        "q.b_weight.prompt": "Kui hindate suure töökoormuse tingimustes sotsiaaltoetuste või tööhõivetoetuse taotlusi, siis kui suurt kaalu omistate isiklikult järgmistele taotleja tunnustele?",
        "q.b_weight.help": "(Skaala: 1 = Ei ole üldse oluline, 5 = Määrava tähtsusega)",
        "q.b_weight.stmt.language": "Riigikeele oskus",
        "q.b_weight.stmt.contribution": "Varasemad sissemaksed sotsiaalkindlustusse (maksu- / töötamise ajalugu)",
        "q.b_weight.stmt.residency": "Õiguslik staatus / riigis elamise kestus",
        "q.b_weight.stmt.integration": "Kultuurilise lõimumise pingutused ja sotsiaalne käitumine",
        "q.b_weight.scale.min": "Ei ole üldse oluline",
        "q.b_weight.scale.max": "Määrava tähtsusega",
        "q.b_scarcity.prompt": "Kui sageli sunnib aja- või eelarvepuudus teid teie asutuses nappide ressursside korral eelistama oma riigi kodanikke sisserändajatest taotlejatele?",
        "q.b_scarcity.opt.never": "Mitte kunagi",
        "q.b_scarcity.opt.rarely": "Harva",
        "q.b_scarcity.opt.frequently": "Sageli",
        "q.b_scarcity.opt.very_frequently": "Väga sageli",
        "q.b_scarcity.opt.pnta": "Ei soovi vastata",
        "section.Questions C": "Küsimused C",
        "q.c_coping.prompt": "Kui teie töökoormus ületab jõukohase taseme, siis kuidas te tavaliselt oma otsustusprotsessi kohandate?",
        "q.c_coping.help": "(Valige kõik sobivad)",
        "q.c_coping.opt.rules": "Tuginen rohkem standardsetele reeglitele või automaatsetele skooridele",
        "q.c_coping.opt.cream": "Eelistan kliente, kellel näib olevat „kõige suurem edu tõenäosus“ (nn koorekoorimine)",
        "q.c_coping.opt.less_time": "Kulutan keeruliste juhtumite puhul vähem aega dokumentide üksikasjade kontrollimisele",
        "q.c_coping.opt.signoff": "Küsin lisakinnitust vahetult juhilt",
        "q.c_shadow.prompt": "Mil määral on teil tunne, et teie asutuse eesliinitöötajad hiilivad aktiivselt mööda ametlikest digitööriistadest või juhistest, mis on nende arvates vastuolus õiglase kohtlemisega, seisavad neile vastu või eiravad neid?",
        "q.c_shadow.scale.min": "Mitte kunagi",
        "q.c_shadow.scale.max": "Alati",
        "section.Questions D": "Küsimused D",
        "q.d_comfort.prompt": "Kui kindlalt tunnete end prognoosialgoritmide loodud tehniliste väljundite, tõenäosuste või riskiskooride tõlgendamisel?",
        "q.d_comfort.scale.min": "Üldse mitte kindlalt",
        "q.d_comfort.scale.max": "Äärmiselt kindlalt",
        "q.d_harm.prompt": "Kas olete ise näinud või oma kutsealases võrgustikus kuulnud juhtumitest, kus automatiseeritud süsteem andis sisserändajast või vähemusse kuuluva kliendi jaoks selgelt kallutatud või ebaõiglase tulemuse?",
        "q.d_harm.opt.multiple": "Jah, mitu korda",
        "q.d_harm.opt.once_twice": "Jah, üks või kaks korda",
        "q.d_harm.opt.never": "Ei, mitte kunagi",
        "q.d_harm.opt.unsure": "Ei ole kindel"
      }
    }
  }
};
