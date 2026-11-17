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
  "target_n": 400,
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
      "text": "The project team has confirmed the hypotheses, the analysis plan and the target number of respondents (400 is a placeholder; the source document gives no number)."
    },
    {
      "id": "language",
      "text": "Fielding in English only is accepted for Switzerland, Austria, Sweden and Estonia (no translations exist yet)."
    }
  ],
  "design": {
    "format": "mixed",
    "settings": {
      "profile": false,
      "showResults": false,
      "markOptional": false,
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
  }
};
