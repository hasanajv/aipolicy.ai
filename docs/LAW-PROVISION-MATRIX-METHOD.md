# AI Law Provision Matrix — methodology (reviewer copy, DRAFT)

**Date:** 1 December 2026 · **Status:** DRAFT wording for the owner's approval. Nothing here is published until approved.
**Owner decision:** docs/architecture/DECISIONS.md, 1 Dec 2026, "Detailed methodology everywhere".
**Page:** `/ai-law-provisions/methodology/` (to be built by the design engineers; this change writes content only, no code).
**Content file:** `site/src/content/law-provisions-method.json` — this document carries the same text, section by section, plus the code basis of each section and three reviewer appendices. Wording entries: `docs/WORDING-PACK-PROVISIONS.md`, section "Methodology page".

How to read this copy: each section has the **plain-language text** shown first on the page, then the **expandable parts** ("Full detail"). The line *Basis* names the code or data the section was written from; it is not shown on the page.

Rules followed: content from the code and the release files, never beyond them; plain language first (US school grade 9 or lower; estimates in Appendix C); no claim of completeness, of review by people outside aipolicy, or of being the only or the first of its kind; "independent check" is always explained as a second run of the same AI model; no visible draft or in-development marker.

---

## Page head

- Page title: How the AI Law Provision Matrix is made — aipolicy
- Description: How aipolicy reads AI laws against 31 questions, what evidence each answer carries, how answers are checked and approved, and how every figure on the page is counted. Information, not legal advice.
- Heading: How the matrix is made
- Lede: This page explains how each answer in the AI Law Provision Matrix is produced, how it is checked, and how every number on the matrix page is counted. Each section starts in plain words. Open the parts below a section for the full detail.
- Notice: **Information, not legal advice.** Each answer records what the official text of a law says, as read on the coding date. It is not an assessment of how a law applies to any person, product or case. For a decision that matters, read the text and ask a lawyer.
- Date line: Method as of 1 December 2026 · codebook version 3

### Words used on this page


- **Law.** Short for any binding text in the matrix: an act, a regulation, a decree, a set of rules or a treaty.
- **Question (provision).** One of the 31 things the matrix looks for in every law, such as a duty to label AI-generated content.
- **Answer (cell).** What one law says on one question: a value, the article, the words of the law, and the date it was read.
- **Codebook.** The written list of the 31 questions, with the rule for each answer.
- **Coding.** Reading a law and writing down the answer to each question under the codebook.
- **Coding date.** The day the text was read. An answer is true for the text as it stood on that day.


---

## 1. What the matrix is, and what it is not

### In plain words

The matrix is a table. Each column is a law about AI. Each row is one of 31 questions, such as "Must AI-generated content be marked?"

Each answer says whether the text of the law has such a rule. With it you get the article, the exact words of the law, a link to the official text and the date we read it. So you can check any answer yourself.

It is information, not legal advice. An answer tells you what the text says. It does not tell you how the law applies to you, your product or your case. For a decision that matters, read the text and ask a lawyer.

The matrix does not score or rank laws. It does not say how a law works in practice, how it is enforced, or what courts have said about it.

### Full detail (expandable parts)

#### What one answer contains

- A value: Present, Partly, Not found, Not applicable or Unclear (section 3).
- The article or section cited.
- The exact words of the official text, at most 600 characters, in the language of the text. Where that language is not English, a working translation by aipolicy stands beside it, marked as not official.
- Recorded values where the question calls for them, such as a date, an amount with its currency, or a list (section 5).
- A coder note. For "Not found" and "Unclear" the note is required: it says what was looked for, or why the text is unclear.
- The address of the official text, the version of the text that was read, and the coding date.
- A version number of the answer, the date it was approved, and a mark when it is under re-check (section 7).

#### Where the facts about the law itself come from

The matrix does not keep its own copy of a law's title, status or dates. It reads them from the law's record in aipolicy's Law & Standards database each time the page loads. The matrix never creates a law record.

A law is shown in the matrix only while its Law & Standards record is public. If the record is taken down, the law leaves the matrix at once.

*Basis:* store.ts (NOTICE, LAW_COLS, RECORD_PUBLIC, PUBLIC_CELL, cellProblems), routes/law-provisions.ts (cellOut, lawOut), codebook.ts (QUOTE_MAX).


---

## 2. Which laws are included, and why

### In plain words

The list is a choice. It is not a full register of every AI law. Laws were picked in three batches. The first nine were chosen for their weight and for the contrast between them. Later batches added more adopted laws and two general laws. More are added as they are read and checked.

A text can be coded when three things hold. It is binding: an act, a regulation, a decree, a set of rules or a treaty. It has been adopted, so bills and lapsed drafts are left out. And its official text could be read from an official source. To be shown, it also needs a record in aipolicy's Law & Standards database.

Most of the laws are about AI as such. Two are general laws that matter for AI, because AI systems often process personal or biometric data: the EU data protection regulation (GDPR) and the Illinois biometric privacy act (BIPA). These two do not mention AI. Their answers say what the text states about personal or biometric data. They are marked as general laws so that nobody reads them as AI duties.

A law appears on the matrix page only when its record in Law & Standards is public and at least one of its answers has been approved. So the page can show fewer laws than the list below.

### Full detail (expandable parts)

#### AI-specific laws and general laws relevant to AI

Every law in the matrix has one of two kinds. "AI-specific" means the text regulates AI, an AI system, a kind of AI service or automated decision-making as such. "General law relevant to AI" means a general law that does not mention AI but covers data that AI systems process. On 1 December 2026 two laws have the second kind: the GDPR and Illinois BIPA.

Which general laws are coded is a short list decided by aipolicy, not a test that a law passes or fails. This keeps the matrix from growing into consumer, equality and labour law in general.

For a general law, each answer is coded on what the text states for its own subject. Every coder note of these two laws starts with the words "General law, not AI-specific:" and says how far the rule reaches AI. A defined kind of automated processing, such as "profiling" in the GDPR, counts as "Partly" for the question on a definition of AI; a definition of data does not count. Rules on the security of data are coded under data governance. The question on general-purpose models is "Not found" unless the text names models.

On the matrix page, AI-specific laws are listed before general laws.

#### The laws coded so far, with the text that was read

Thirty instruments have been coded: 28 AI-specific and 2 general laws. All were read on 1 December 2026. The table gives the version of the text that was read, in the words of the coding record. A law that takes effect later is included once it is adopted; the text version says when it is not yet in force.

This table lists what has been coded. The matrix page shows a law only once its Law & Standards record is public and its answers are approved (section 7).

*Instruments coded as of 1 December 2026*

| Law | Jurisdiction | Kind | Language read | Text version read | Read on | Batch |
|---|---|---|---|---|---|---|
| EU AI Act | European Union | AI-specific | English | Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744 (“Digital Omnibus on AI”): consolidated version of 27 July 2026 (CELEX 02024R1689-20260727), checked against the two Official Journal texts. | 1 December 2026 | 1 |
| Korea AI Basic Act | Republic of Korea | AI-specific | Korean | 인공지능 발전과 신뢰 기반 조성 등에 관한 기본법, as shown on the official current-law page on 1 December 2026: in force as amended by Act No. 21311 of 20 January 2026 (fully applicable from 21 July 2026; original Act No. 20676 of 21 January 2025), and already showing the amendment by Act No. 22076 of 20 October 2026 (Articles 15 and 15-2), which applies from 21 April 2027. | 1 December 2026 | 1 |
| Japan AI Promotion Act | Japan | AI-specific | Japanese | Act No. 53 of 2025 (令和七年法律第五十三号), e-Gov revision 507AC0000000053_20250901 (current, fully in force since 1 September 2025). | 1 December 2026 | 1 |
| China Deep Synthesis Provisions | China | AI-specific | Chinese | 互联网信息服务深度合成管理规定, as promulgated (Order No. 12 of the Cyberspace Administration of China, the Ministry of Industry and Information Technology and the Ministry of Public Security), in force since 10 January 2023. Later amendments were not searched beyond the official page. | 1 December 2026 | 1 |
| China Algorithmic Recommendation Provisions | China | AI-specific | Chinese | 互联网信息服务算法推荐管理规定, as promulgated (Order No. 9 of the Cyberspace Administration of China, the Ministry of Industry and Information Technology, the Ministry of Public Security and the State Administration for Market Regulation), in force since 1 March 2022. Later amendments were not searched beyond the official page. | 1 December 2026 | 1 |
| California SB 53 | United States — California | AI-specific | English | Chaptered bill: Statutes of 2025, Chapter 138 (approved and filed 29 September 2025). California Code history notes checked on 1 December 2026 (Business and Professions Code §§ 22757.10–22757.16: "Added by Stats. 2025, Ch. 138"; no later amendment listed). | 1 December 2026 | 1 |
| Colorado SB 26-189 | United States — Colorado | AI-specific | English | Session Laws of Colorado 2026, Chapter 131 (Senate Bill 26-189, approved 14 May 2026), which repeals and re-enacts Part 17 of Article 1 of Title 6, Colorado Revised Statutes. Takes effect 1 January 2027: not yet in force on the coding date. | 1 December 2026 | 1 |
| Texas TRAIGA (HB 149) | United States — Texas | AI-specific | English | Enrolled bill H.B. No. 149, 89th Legislature, Regular Session (2025), as finally passed. | 1 December 2026 | 1 |
| Utah AI Policy Act | United States — Utah | AI-specific | English | Utah Code as currently published: Title 13, Chapter 72 (Artificial Intelligence Policy Act, as amended by Chapter 127, 2026 General Session) and Title 13, Chapter 77 (Generative Artificial Intelligence — Consumer Disclosures and Enforcement, enacted 2025, amended by Chapter 95, 2026 General Session), with the repeal date in § 63I-2-213. | 1 December 2026 | 1 |
| California SB 243 (companion chatbots) | United States — California | AI-specific | English | California Business and Professions Code, Division 8, Chapter 22.6 (Companion Chatbots), §§ 22601–22606, as in force on 1 December 2026: added by Statutes of 2025, Chapter 677 (SB 243, approved 13 October 2025), not amended on the coding date. Two 2026 statutes change the chapter from 1 January 2027 and are NOT coded: Stats. 2026, ch. 189 (SB 867: new § 22604.5, toys) and ch. 190 (SB 1119: § 22602(c) on minors is removed and a new Chapter 11.6, §§ 21810–21818, is added). | 1 December 2026 | 2 |
| California AI Transparency Act (SB 942) | United States — California | AI-specific | English | California Business and Professions Code, Division 8, Chapter 25 (California AI Transparency Act), §§ 22757–22757.6, as in force on 1 December 2026: added by Stats. 2024, ch. 291 (SB 942), amended by Stats. 2025, ch. 674 (AB 853) and by Stats. 2026, ch. 861 (SB 1000, urgency statute, effective 30 September 2026). Chapter operative since 2 August 2026. Not coded: Stats. 2026, ch. 856 (AB 2713), which rewrites § 22757.3.1 with effect from 1 January 2027. | 1 December 2026 | 2 |
| California CCPA regulations (ADMT, risk assessments, cybersecurity audits) | United States — California | AI-specific | English | California Code of Regulations, Title 11, Division 6, Chapter 1 (CCPA Regulations), as published by the California Privacy Protection Agency under the heading “Effective 1/1/2026”: the cells cover § 7000 (title and scope), § 7001 (definitions), § 7021 (timelines), Article 9 (Cybersecurity Audits, §§ 7120–7124), Article 10 (Risk Assessments, §§ 7150–7157), Article 11 (Automated Decisionmaking Technology, §§ 7200–7222) and Article 13 (Investigations and Enforcement, §§ 7300–7304). The amendments on ADMT, risk assessments and cybersecurity audits were approved by the Office of Administrative Law on 22 September 2025. The Agency lists these regulations as current on 1 December 2026. | 1 December 2026 | 2 |
| New York RAISE Act | United States — New York | AI-specific | English | General Business Law, Article 44-B (Responsible AI Safety and Education (RAISE) Act), §§ 1420–1429, as enacted by Laws of 2026, Chapter 96 (S.8828/A.9449, signed 27 March 2026). Chapter 96 is the chapter amendment: it repeals the Article 44-B added by Laws of 2025, Chapter 699 (S.6953-B/A.6453-B, signed 19 December 2025), adds a new Article 44-B, and sets the effective date at 1 January 2027. By its own terms Chapter 699 took effect on the ninetieth day after it became a law (19 March 2026), eight days before Chapter 96 was signed. Whether the 2025 article had effect after 27 March 2026 was not settled from the texts read. Not yet in force on the coding date. | 1 December 2026 | 2 |
| China Interim Measures for Generative AI Services | China | AI-specific | Chinese | 生成式人工智能服务管理暂行办法, as promulgated on 10 July 2023 (Order No. 15 of the Cyberspace Administration of China, the National Development and Reform Commission, the Ministry of Education, the Ministry of Science and Technology, the Ministry of Industry and Information Technology, the Ministry of Public Security and the National Radio and Television Administration), in force since 15 August 2023. Later amendments were not searched beyond the official page. | 1 December 2026 | 2 |
| Council of Europe Framework Convention on AI (CETS 225) | Council of Europe (international treaty) | AI-specific | English | Council of Europe Framework Convention on Artificial Intelligence and Human Rights, Democracy and the Rule of Law (CETS No. 225), done at Vilnius on 5 September 2024: English text (English and French are equally authentic) as published in the Official Journal of the European Union, OJ L, 2026/1081, 13.5.2026, with Council Decision (EU) 2026/1080 of 21 April 2026 on its conclusion on behalf of the Union. | 1 December 2026 | 2 |
| Korea AI Basic Act Enforcement Decree | Republic of Korea | AI-specific | Korean | 인공지능 발전과 신뢰 기반 조성 등에 관한 기본법 시행령, as shown on the official current-law page on 1 December 2026: in force from 20 August 2026 as amended by Presidential Decree No. 36580 of 18 August 2026 (amendment through another decree); first made by Presidential Decree No. 36053 of 21 January 2026 (in force 22 January 2026) and amended by Presidential Decree No. 36506 of 20 July 2026 (in force 21 July 2026). Articles and addenda only: the annexed tables (Table 1, deemed compliance; Table 2, schedule of administrative fines) and the form are attachments that were not retrieved as text. | 1 December 2026 | 2 |
| Italy Law 132/2025 on AI | Italy | AI-specific | Italian | Legge 23 settembre 2025, n. 132 (Disposizioni e deleghe al Governo in materia di intelligenza artificiale), Gazzetta Ufficiale, Serie Generale n. 223 of 25 September 2025, in force since 10 October 2025: text in force on 1 December 2026 as shown by Normattiva (version of 27 June 2026), after the correction notice of 17 October 2025 (Article 26(1)(a)), Decree-Law 159/2025 as converted by Law 198/2025 (Article 19(6)) and Decree-Law 107/2026 of 26 June 2026 (Article 24(5-bis) and (6)). | 1 December 2026 | 2 |
| Taiwan AI Basic Act | Taiwan | AI-specific | Chinese | 人工智慧基本法 (Artificial Intelligence Basic Act), 20 articles, promulgated on 14 January 2026 (民國 115 年 1 月 14 日) and in force from that date, as shown in the Laws & Regulations Database of the Republic of China (Taiwan); database content compiled up to 20 November 2026. | 1 December 2026 | 2 |
| China AI Content Labelling Measures | China | AI-specific | Chinese | 人工智能生成合成内容标识办法, as issued on 7 March 2025 by the Cyberspace Administration of China, the Ministry of Industry and Information Technology, the Ministry of Public Security and the National Radio and Television Administration (国信办通字〔2025〕2号), in force since 1 September 2025. Later amendments were not searched beyond the official page. The mandatory national standard on labelling methods (GB 45438-2025) is a separate instrument and is not coded. | 1 December 2026 | 2 |
| China Interim Measures for Anthropomorphic AI Interaction Services | China | AI-specific | Chinese | 人工智能拟人化互动服务管理暂行办法, promulgated on 10 April 2026 as Order No. 21 of the Cyberspace Administration of China, the National Development and Reform Commission, the Ministry of Industry and Information Technology, the Ministry of Public Security and the State Administration for Market Regulation, in force since 15 July 2026; text as printed in the State Council Gazette, 2026 No. 17. | 1 December 2026 | 2 |
| Illinois HB 3773 (AI in employment decisions) | United States — Illinois | AI-specific | English | Illinois Public Act 103-0804 (HB 3773 Enrolled, 103rd General Assembly), as enacted: it amends the Illinois Human Rights Act, 775 ILCS 5/2-101 (new definitions of “artificial intelligence” and “generative artificial intelligence”) and 5/2-102 (new subdivision (L), use of artificial intelligence), effective 1 January 2026. The public act reprints the two amended sections in full; cells are coded on what the act adds, and existing text of the Human Rights Act is used only where the note says so. The rest of the Human Rights Act (charges, remedies, penalties) and any rules of the Department of Human Rights were not coded. | 1 December 2026 | 3 |
| New York City Local Law 144 (automated employment decision tools) | United States — New York City | AI-specific | English | Local Laws of the City of New York for the Year 2021, No. 144 (Int. No. 1894-A), as enacted: adds Subchapter 25 (§§ 20-870 to 20-874) to Chapter 5 of Title 20 of the Administrative Code. The rules of the Department of Consumer and Worker Protection (6 RCNY §§ 5-300 to 5-304) are a separate instrument, coded separately (us-nyc-aedt-rules); the notes say where they add detail. | 1 December 2026 | 3 |
| New York City rules on automated employment decision tools (6 RCNY §§ 5-300 to 5-304) | United States — New York City | AI-specific | English | Rules of the City of New York, Title 6, Chapter 5, Subchapter T (Automated Employment Decision Tools), §§ 5-300 to 5-304, as adopted by the Department of Consumer and Worker Protection (Notice of Adoption of Final Rule, 2023). An implementing instrument under Local Law 144 of 2021: under codebook version 3 a provision is “present” only where the rules themselves state the duty. | 1 December 2026 | 3 |
| Illinois Artificial Intelligence Safety Measures Act (SB 315) | United States — Illinois | AI-specific | English | Illinois Public Act 104-0538 (SB 315 Enrolled, 104th General Assembly), as enacted: the Artificial Intelligence Safety Measures Act (Sections 1 to 35), with amendments to the Freedom of Information Act (Section 80) and the Whistleblower Act (Section 90); approved 6 July 2026, effective 1 January 2027. Not yet in force on the coding date. The definition of “artificial intelligence” is taken by reference from the Digital Voice and Likeness Protection Act, which was not coded. | 1 December 2026 | 3 |
| Washington HB 2225 (AI companion chatbots) | United States — Washington | AI-specific | English | Washington Laws of 2026, Chapter 168 (Engrossed Substitute House Bill 2225, artificial intelligence companion chatbots), session law as certified: passed 6 and 11 March 2026, approved 24 March 2026, filed 25 March 2026, effective 1 January 2027. Sections 1 to 6 form a new chapter in Title 19 RCW (not yet numbered in the text read). Not yet in force on the coding date. The Consumer Protection Act (chapter 19.86 RCW), through which the chapter is enforced, was not coded. | 1 December 2026 | 3 |
| California SB 1119, “Adam’s Law” (companion chatbots: children’s safety) | United States — California | AI-specific | English | California Statutes of 2026, Chapter 190 (Senate Bill 1119), chaptered 10 September 2026: Section 2 adds Chapter 11.6 (“Adam’s Law”, §§ 21810 to 21818) to Division 8 of the Business and Professions Code; Section 1 amends § 22602 of the companion chatbot chapter (SB 243). Coded: Chapter 11.6 as enacted. Not an urgency statute and not yet in force on the coding date; §§ 21812, 21812.5 and 21813 become operative on 1 July 2027 by their own terms. The bill enacts § 21814 (child safety audit) in two versions, one of which becomes operative depending on Assembly Bill 1405; both have the same audit duty and dates, and the cells cite text common to both. “Companion chatbot” is defined by reference to § 22601 (SB 243, coded in release 2). | 1 December 2026 | 3 |
| Peru: Regulation of the AI Law (Supreme Decree 115-2025-PCM) | Peru | AI-specific | Spanish | Decreto Supremo N° 115-2025-PCM, which approves the Reglamento de la Ley N° 31814 (6 titles, 36 articles, 6 final complementary provisions), as published in El Peruano on 9 September 2025. An implementing instrument under Law 31814 (2023), which is a short promotion law of five articles; the Regulation itself states the duties coded here. Citations: “Regulation, Article …” for the Reglamento; “Supreme Decree, …” for the approving decree. Law 31814 was read (saved) and not coded separately. | 1 December 2026 | 3 |
| India IT Rules amendment on synthetically generated information (2026) | India | AI-specific | English | Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021, as amended by the Amendment Rules, 2026 (G.S.R. 120(E) of 10 February 2026, in force 20 February 2026) and corrected by G.S.R. 148(E) of 26 February 2026: the Ministry’s consolidated text “updated as on 10.02.2026”. Coded: the provisions on synthetically generated information that the 2026 amendment inserted or changed (rule 2(1)(ca), (wa), (1A), (1B); rule 3(1)(c), (ca), (cb); rule 3(3); rule 4(1A); it also shortened the deadlines of rule 3(1)(d) and rule 3(2) and changed rule 4(4) from “endeavour to deploy” to “deploy”) together with the general provisions of the 2021 Rules through which they operate (grievances, rule 7); the notes say which is which. Part III (digital media) and the Information Technology Act, 2000 were not coded. | 1 December 2026 | 3 |
| EU General Data Protection Regulation (GDPR) | European Union | General law relevant to AI | English | Regulation (EU) 2016/679, consolidated version of 4 May 2016 (CELEX 02016R0679-20160504; the Regulation as published in OJ L 119, 4.5.2016, with the corrigendum OJ L 127, 23.5.2018 incorporated), English. A general law on personal data, coded as an “AI-relevant general law”: it does not mention artificial intelligence, and every cell says what the text states about the processing of personal data, automated processing, profiling and automated decisions. A duty coded here applies to AI only where personal data are processed. | 1 December 2026 | 3 |
| Illinois Biometric Information Privacy Act (BIPA) | United States — Illinois | General law relevant to AI | English | Illinois Compiled Statutes, 740 ILCS 14 (Biometric Information Privacy Act), Sections 1 to 99 as published by the Illinois General Assembly on 1 December 2026: enacted by P.A. 95-994 (effective 3 October 2008); Sections 10 and 20 as amended by P.A. 103-769 (effective 2 August 2024). A general law on biometric data, coded as an “AI-relevant general law”: it does not mention artificial intelligence, and every cell says what the text states about biometric identifiers and information, which face and voice recognition systems process. | 1 December 2026 | 3 |

Per law, with the source note and amendment check in the words of the coding record:

**EU AI Act** (`eu-ai-act`) — European Union · AI-specific · batch 1 · read on 2026-12-01

- Text version read: Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744 (“Digital Omnibus on AI”): consolidated version of 27 July 2026 (CELEX 02024R1689-20260727), checked against the two Official Journal texts.
- Language read: English. English (one of the authentic language versions).
- Official text: https://eur-lex.europa.eu/eli/reg/2024/1689/oj
- Source and amendment check: Publications Office of the European Union. The consolidated version (https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02024R1689-20260727) is a documentation tool without legal effect; the authentic texts are those in the Official Journal (OJ L, 2024/1689, 12.7.2024 and OJ L, 2026/1744, 24.7.2026). Provisions marked “as amended 2026” were changed by Regulation (EU) 2026/1744. Amendment check, 1 December 2026: the Publications Office database lists one act amending Regulation (EU) 2024/1689, namely Regulation (EU) 2026/1744; no consolidated version later than 27 July 2026 exists.
- Answers coded: 31; with a quotation: 31; with a working translation: 0

**Korea AI Basic Act** (`kr-ai-basic-act`) — Republic of Korea · AI-specific · batch 1 · read on 2026-12-01

- Text version read: 인공지능 발전과 신뢰 기반 조성 등에 관한 기본법, as shown on the official current-law page on 1 December 2026: in force as amended by Act No. 21311 of 20 January 2026 (fully applicable from 21 July 2026; original Act No. 20676 of 21 January 2025), and already showing the amendment by Act No. 22076 of 20 October 2026 (Articles 15 and 15-2), which applies from 21 April 2027.
- Language read: Korean. Coded from the official Korean text. An official English translation of this amended version was not retrieved; the English renderings shown are aipolicy working translations, not official.
- Official text: https://www.law.go.kr/법령/인공지능발전과신뢰기반조성등에관한기본법
- Source and amendment check: Korean Law Information Center (Ministry of Government Legislation), current-law page read on 1 December 2026. The Act leaves thresholds and details to its Enforcement Decree, which is a separate Law & Standards record and is not coded here.
- Answers coded: 31; with a quotation: 25; with a working translation: 25

**Japan AI Promotion Act** (`jp-ai-promotion`) — Japan · AI-specific · batch 1 · read on 2026-12-01

- Text version read: Act No. 53 of 2025 (令和七年法律第五十三号), e-Gov revision 507AC0000000053_20250901 (current, fully in force since 1 September 2025).
- Language read: Japanese. Coded from the official Japanese text. No official English translation of the full Act was found (the Cabinet Office publishes only an overview in provisional English translation); the English renderings shown are aipolicy working translations, not official.
- Official text: https://laws.e-gov.go.jp/law/507AC0000000053
- Source and amendment check: e-Gov Law Search (Digital Agency), read through its public API on 1 December 2026. Dates checked against the Cabinet Office page https://www8.cao.go.jp/cstp/ai/ai_act/ai_act.html. The e-Gov text leaves out Articles 3 and 4 of the Supplementary Provisions (amendments to other acts); they were read in the text as enacted on the House of Representatives site (https://www.shugiin.go.jp/internet/itdb_housei.nsf/html/housei/21720250604053.htm) and no cell depends on them.
- Answers coded: 31; with a quotation: 5; with a working translation: 5

**China Deep Synthesis Provisions** (`cn-deep-synthesis`) — China · AI-specific · batch 1 · read on 2026-12-01

- Text version read: 互联网信息服务深度合成管理规定, as promulgated (Order No. 12 of the Cyberspace Administration of China, the Ministry of Industry and Information Technology and the Ministry of Public Security), in force since 10 January 2023. Later amendments were not searched beyond the official page.
- Language read: Chinese. Coded from the official Chinese text. No official English translation was found; the English renderings shown are aipolicy working translations, not official.
- Official text: https://www.cac.gov.cn/2022-12/11/c_1672221949354811.htm
- Source and amendment check: Cyberspace Administration of China, official publication page, read on 1 December 2026. Amendment check, 1 December 2026: the official page shows the text as promulgated with no amendment or repeal notice; the national register of rules was not searched.
- Answers coded: 31; with a quotation: 21; with a working translation: 21

**China Algorithmic Recommendation Provisions** (`cn-algorithm-recommendation`) — China · AI-specific · batch 1 · read on 2026-12-01

- Text version read: 互联网信息服务算法推荐管理规定, as promulgated (Order No. 9 of the Cyberspace Administration of China, the Ministry of Industry and Information Technology, the Ministry of Public Security and the State Administration for Market Regulation), in force since 1 March 2022. Later amendments were not searched beyond the official page.
- Language read: Chinese. Coded from the official Chinese text. No official English translation was found; the English renderings shown are aipolicy working translations, not official.
- Official text: https://www.cac.gov.cn/2022-01/04/c_1642894606364259.htm
- Source and amendment check: Cyberspace Administration of China, official publication page, read on 1 December 2026. Amendment check, 1 December 2026: the official page shows the text as promulgated with no amendment or repeal notice; the national register of rules was not searched.
- Answers coded: 31; with a quotation: 22; with a working translation: 22

**California SB 53** (`us-ca-sb53`) — United States — California · AI-specific · batch 1 · read on 2026-12-01

- Text version read: Chaptered bill: Statutes of 2025, Chapter 138 (approved and filed 29 September 2025). California Code history notes checked on 1 December 2026 (Business and Professions Code §§ 22757.10–22757.16: "Added by Stats. 2025, Ch. 138"; no later amendment listed).
- Language read: English. English (official).
- Official text: https://leginfo.legislature.ca.gov/faces/billNavClient.xhtml?bill_id=202520260SB53
- Source and amendment check: Text taken from the California Legislature’s official bulk data (downloads.leginfo.legislature.ca.gov, pubinfo_2025.zip, BILL_VERSION_TBL 20250SB5390CHP and LAW_SECTION_TBL), because the bill page blocks automated readers. The link opens the same chaptered text. Amendment check, 1 December 2026: the official bulk data of 29 November 2026 shows Business and Professions Code §§ 22757.10–22757.16 only as added by Stats. 2025, ch. 138; the two 2026 chaptered AI bills read (SB 1159, AB 1405) do not amend those sections.
- Answers coded: 31; with a quotation: 15; with a working translation: 0

**Colorado SB 26-189** (`us-co-sb26-189`) — United States — Colorado · AI-specific · batch 1 · read on 2026-12-01

- Text version read: Session Laws of Colorado 2026, Chapter 131 (Senate Bill 26-189, approved 14 May 2026), which repeals and re-enacts Part 17 of Article 1 of Title 6, Colorado Revised Statutes. Takes effect 1 January 2027: not yet in force on the coding date.
- Language read: English. English (official). The session law prints new text in capitals; quotations are given in ordinary case, wording unchanged.
- Official text: https://leg.colorado.gov/bills/sb26-189
- Source and amendment check: Colorado General Assembly bill page; text coded from the Session Laws PDF linked there (Chapter 131). The earlier Colorado AI Act (SB 24-205) is not coded: this Act repeals and re-enacts its provisions with effect from 1 January 2027 (Section 5(1)). Until then the 2024 provisions remain the text of the statute. Their duties applied by their terms from 30 June 2026 (SB 25B-004). Amendment check, 1 December 2026: the session list of the General Assembly shows no 2026 extraordinary session after the Act; later bills amending Part 17 were not otherwise searched.
- Answers coded: 31; with a quotation: 12; with a working translation: 0

**Texas TRAIGA (HB 149)** (`us-tx-hb149`) — United States — Texas · AI-specific · batch 1 · read on 2026-12-01

- Text version read: Enrolled bill H.B. No. 149, 89th Legislature, Regular Session (2025), as finally passed.
- Language read: English. English (official).
- Official text: https://capitol.texas.gov/tlodocs/89R/billtext/html/HB00149F.htm
- Source and amendment check: Texas Legislature Online, enrolled version (HTML; the same text as the PDF linked in the Law & Standards record). Section numbers are those of the Business & Commerce Code as added by the Act. Amendment check, 1 December 2026: not completed. The official statutes site could not be read by program; the next regular session of the Legislature begins in January 2027, and no special-session act was searched.
- Answers coded: 31; with a quotation: 14; with a working translation: 0

**Utah AI Policy Act** (`us-ut-aipa`) — United States — Utah · AI-specific · batch 1 · read on 2026-12-01

- Text version read: Utah Code as currently published: Title 13, Chapter 72 (Artificial Intelligence Policy Act, as amended by Chapter 127, 2026 General Session) and Title 13, Chapter 77 (Generative Artificial Intelligence — Consumer Disclosures and Enforcement, enacted 2025, amended by Chapter 95, 2026 General Session), with the repeal date in § 63I-2-213.
- Language read: English. English (official).
- Official text: https://le.utah.gov/xcode/Title13/Chapter72/13-72.html
- Source and amendment check: Utah Legislature, Utah Code (current version, read on 1 December 2026). SB 149 (2024) created both the Office of AI Policy with its learning laboratory and the generative AI disclosure rules; the disclosure rules now sit in Chapter 77 (https://le.utah.gov/xcode/Title13/Chapter77/13-77.html), so both chapters are coded. Chapter 72a (mental health chatbots) is a separate 2025 law and is not coded. Amendment check, 1 December 2026: current-version markers on le.utah.gov read for chapters 72 and 77 and § 63I-2-213.
- Answers coded: 31; with a quotation: 10; with a working translation: 0

**California SB 243 (companion chatbots)** (`us-ca-sb243`) — United States — California · AI-specific · batch 2 · read on 2026-12-01

- Text version read: California Business and Professions Code, Division 8, Chapter 22.6 (Companion Chatbots), §§ 22601–22606, as in force on 1 December 2026: added by Statutes of 2025, Chapter 677 (SB 243, approved 13 October 2025), not amended on the coding date. Two 2026 statutes change the chapter from 1 January 2027 and are NOT coded: Stats. 2026, ch. 189 (SB 867: new § 22604.5, toys) and ch. 190 (SB 1119: § 22602(c) on minors is removed and a new Chapter 11.6, §§ 21810–21818, is added).
- Language read: English. English (official).
- Official text: https://leginfo.legislature.ca.gov/faces/billNavClient.xhtml?bill_id=202520260SB243
- Source and amendment check: Text taken from the California Legislature’s official bulk data (downloads.leginfo.legislature.ca.gov, pubinfo_2025.zip dated 30 November 2026: LAW_SECTION_TBL for the code sections and their history notes, BILL_VERSION_TBL 20250SB24392CHP for the chaptered bill), because the bill pages block automated readers. Amendment check, 1 December 2026: the code table shows §§ 22601–22606 only as “Added by Stats. 2025, Ch. 677”; the chaptered 2026 bills SB 867 (ch. 189) and SB 1119 (ch. 190) amend §§ 22601 and 22602 and add § 22604.5; neither is an urgency statute and the code table does not yet show them. Their operative date of 1 January 2027 follows the general rule for non-urgency statutes and is not written in the bills.
- Answers coded: 31; with a quotation: 11; with a working translation: 0

**California AI Transparency Act (SB 942)** (`us-ca-sb942`) — United States — California · AI-specific · batch 2 · read on 2026-12-01

- Text version read: California Business and Professions Code, Division 8, Chapter 25 (California AI Transparency Act), §§ 22757–22757.6, as in force on 1 December 2026: added by Stats. 2024, ch. 291 (SB 942), amended by Stats. 2025, ch. 674 (AB 853) and by Stats. 2026, ch. 861 (SB 1000, urgency statute, effective 30 September 2026). Chapter operative since 2 August 2026. Not coded: Stats. 2026, ch. 856 (AB 2713), which rewrites § 22757.3.1 with effect from 1 January 2027.
- Language read: English. English (official).
- Official text: https://leginfo.legislature.ca.gov/faces/codes_displayText.xhtml?lawCode=BPC&division=8.&chapter=25.
- Source and amendment check: Text taken from the California Legislature’s official bulk data (downloads.leginfo.legislature.ca.gov, pubinfo_2025.zip dated 30 November 2026, LAW_SECTION_TBL: current code sections with their history notes). The chaptered bills AB 853 (2025), SB 1000 (2026) and AB 2713 (2026) were read from the same data and are saved beside the coded text. Amendment check, 1 December 2026: history notes show SB 1000 as the last amendment of §§ 22757.1–22757.5; AB 2713 (ch. 856, not an urgency statute) is chaptered and not yet shown in the code table.
- Answers coded: 31; with a quotation: 9; with a working translation: 0

**California CCPA regulations (ADMT, risk assessments, cybersecurity audits)** (`us-ca-ccpa-admt`) — United States — California · AI-specific · batch 2 · read on 2026-12-01

- Text version read: California Code of Regulations, Title 11, Division 6, Chapter 1 (CCPA Regulations), as published by the California Privacy Protection Agency under the heading “Effective 1/1/2026”: the cells cover § 7000 (title and scope), § 7001 (definitions), § 7021 (timelines), Article 9 (Cybersecurity Audits, §§ 7120–7124), Article 10 (Risk Assessments, §§ 7150–7157), Article 11 (Automated Decisionmaking Technology, §§ 7200–7222) and Article 13 (Investigations and Enforcement, §§ 7300–7304). The amendments on ADMT, risk assessments and cybersecurity audits were approved by the Office of Administrative Law on 22 September 2025. The Agency lists these regulations as current on 1 December 2026.
- Language read: English. English (official).
- Official text: https://cppa.ca.gov/regulations/pdf/ccpa_statute_eff_20260101.pdf
- Source and amendment check: California Privacy Protection Agency, published text of the CCPA Regulations “Effective 1/1/2026” (103 pages), read on 1 December 2026. The first coding used the Agency’s rulemaking text of 22 September 2025; after the independent check every quotation was re-anchored in the published text, which also contains the unchanged sections (among them § 7000) and gives 1 January 2026 where the rulemaking text had a placeholder. The rulemaking text and the rulemaking page are kept beside it. The cells cover the regulations only; the statute (Civil Code § 1798.100 and following: who is a “business”, enforcement powers, fines) is outside the cells. Amendment check, 1 December 2026: the Agency’s regulations page lists “CCPA Regulations (Effective January 1, 2026)” as current; open rulemakings (data brokers, employee data, notices, opt-out signals) are not final.
- Answers coded: 31; with a quotation: 15; with a working translation: 0

**New York RAISE Act** (`us-ny-raise`) — United States — New York · AI-specific · batch 2 · read on 2026-12-01

- Text version read: General Business Law, Article 44-B (Responsible AI Safety and Education (RAISE) Act), §§ 1420–1429, as enacted by Laws of 2026, Chapter 96 (S.8828/A.9449, signed 27 March 2026). Chapter 96 is the chapter amendment: it repeals the Article 44-B added by Laws of 2025, Chapter 699 (S.6953-B/A.6453-B, signed 19 December 2025), adds a new Article 44-B, and sets the effective date at 1 January 2027. By its own terms Chapter 699 took effect on the ninetieth day after it became a law (19 March 2026), eight days before Chapter 96 was signed. Whether the 2025 article had effect after 27 March 2026 was not settled from the texts read. Not yet in force on the coding date.
- Language read: English. English (official). Words split by a line-end hyphen in the printed bill are joined in the quotations.
- Official text: https://nyassembly.gov/leg/?default_fld=&leg_video=&bn=S08828&term=2025&Summary=Y&Actions=Y&Text=Y
- Source and amendment check: New York State Assembly, bill information system: text of S.8828 as printed (signed as Chapter 96 of 2026 without a later print), with its actions; the 2025 bill S.6953-B (Chapter 699) is saved beside it and is not coded. Print line numbers and page headers were removed; words hyphenated at a line end are left as printed, and the exponent in “10^26” is printed as a character the page does not render. The New York State Senate site (nysenate.gov, legislation.nysenate.gov) refused automated access or asked for a key, so the consolidated law page was not read. Amendment check, 1 December 2026: not completed beyond the two chapters; a search of 2026 chapters amending Article 44-B needs a person.
- Answers coded: 31; with a quotation: 17; with a working translation: 0

**China Interim Measures for Generative AI Services** (`cn-genai-measures`) — China · AI-specific · batch 2 · read on 2026-12-01

- Text version read: 生成式人工智能服务管理暂行办法, as promulgated on 10 July 2023 (Order No. 15 of the Cyberspace Administration of China, the National Development and Reform Commission, the Ministry of Education, the Ministry of Science and Technology, the Ministry of Industry and Information Technology, the Ministry of Public Security and the National Radio and Television Administration), in force since 15 August 2023. Later amendments were not searched beyond the official page.
- Language read: Chinese. Coded from the official Chinese text. No official English translation was found; the English renderings shown are aipolicy working translations, not official.
- Official text: https://www.cac.gov.cn/2023-07/13/c_1690898327029107.htm
- Source and amendment check: Cyberspace Administration of China, official publication page, read on 1 December 2026. Amendment check: the page shows the text as promulgated and carries no amendment notice; the national register of rules was not searched. No Law & Standards record exists for this instrument: the import will skip it until a record is created.
- Answers coded: 31; with a quotation: 21; with a working translation: 21

**Council of Europe Framework Convention on AI (CETS 225)** (`coe-ai-convention`) — Council of Europe (international treaty) · AI-specific · batch 2 · read on 2026-12-01

- Text version read: Council of Europe Framework Convention on Artificial Intelligence and Human Rights, Democracy and the Rule of Law (CETS No. 225), done at Vilnius on 5 September 2024: English text (English and French are equally authentic) as published in the Official Journal of the European Union, OJ L, 2026/1081, 13.5.2026, with Council Decision (EU) 2026/1080 of 21 April 2026 on its conclusion on behalf of the Union.
- Language read: English. English (one of the two authentic languages).
- Official text: https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=OJ:L_202601081
- Source and amendment check: Publications Office of the European Union (EUR-Lex), read on 1 December 2026. The Council of Europe Treaty Office (www.coe.int, rm.coe.int) refused automated access on that date, so the depositary’s own copy, the list of signatures and ratifications, and the date of entry into force were NOT read. Status and entry into force: not verified — needs a person (https://www.coe.int/en/web/conventions/full-list?module=treaty-detail&treatynum=225). The cells describe the treaty text: it obliges the Parties to adopt or maintain measures and leaves their form to domestic law, so obligations of substance are coded “partly” with the note “binds the State, not operators” (codebook version 3). No Law & Standards record exists for the Convention: the import will skip it until a record is created.
- Answers coded: 31; with a quotation: 22; with a working translation: 0

**Korea AI Basic Act Enforcement Decree** (`kr-ai-basic-act-decree`) — Republic of Korea · AI-specific · batch 2 · read on 2026-12-01

- Text version read: 인공지능 발전과 신뢰 기반 조성 등에 관한 기본법 시행령, as shown on the official current-law page on 1 December 2026: in force from 20 August 2026 as amended by Presidential Decree No. 36580 of 18 August 2026 (amendment through another decree); first made by Presidential Decree No. 36053 of 21 January 2026 (in force 22 January 2026) and amended by Presidential Decree No. 36506 of 20 July 2026 (in force 21 July 2026). Articles and addenda only: the annexed tables (Table 1, deemed compliance; Table 2, schedule of administrative fines) and the form are attachments that were not retrieved as text.
- Language read: Korean. Coded from the official Korean text. No official English translation was retrieved; the English renderings shown are aipolicy working translations, not official.
- Official text: https://www.law.go.kr/법령/인공지능발전과신뢰기반조성등에관한기본법시행령
- Source and amendment check: Korea Ministry of Government Legislation, National Law Information Center (국가법령정보센터), current-law page read on 1 December 2026. The Decree implements the AI Basic Act (coded in release 1): under codebook version 3 a cell says “present” only where the Decree itself states the duty, and “partly” (note: “duty in the parent act”) where it only sets criteria, methods or procedure for a duty that the Act creates. Amendment check: the page header shows Presidential Decree No. 36580 as the latest; the list of versions was not opened separately.
- Answers coded: 31; with a quotation: 18; with a working translation: 18

**Italy Law 132/2025 on AI** (`it-l132-2025`) — Italy · AI-specific · batch 2 · read on 2026-12-01

- Text version read: Legge 23 settembre 2025, n. 132 (Disposizioni e deleghe al Governo in materia di intelligenza artificiale), Gazzetta Ufficiale, Serie Generale n. 223 of 25 September 2025, in force since 10 October 2025: text in force on 1 December 2026 as shown by Normattiva (version of 27 June 2026), after the correction notice of 17 October 2025 (Article 26(1)(a)), Decree-Law 159/2025 as converted by Law 198/2025 (Article 19(6)) and Decree-Law 107/2026 of 26 June 2026 (Article 24(5-bis) and (6)).
- Language read: Italian. Coded from the official Italian text. No official English translation exists; the English renderings shown are aipolicy working translations, not official.
- Official text: https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge:2025-09-23;132
- Source and amendment check: Normattiva (Istituto Poligrafico e Zecca dello Stato), the State’s database of legislation in force: Akoma Ntoso export of the text in force on 1 December 2026, editorial notes left out; the list of updates to the act was read on the same day. Normattiva writes accented letters with an apostrophe (e’, liberta’) and marks amended words with double brackets. Amendment check, 1 December 2026: four updates listed, the last on 26 June 2026; whether Decree-Law 107/2026 was converted into law, and whether the legislative decrees due under Articles 16 and 24 were adopted by October 2026, was not checked. The Law complements Regulation (EU) 2024/1689 and states that it creates no obligations beyond it (Article 3(5)); the EU AI Act is coded separately.
- Answers coded: 31; with a quotation: 20; with a working translation: 20

**Taiwan AI Basic Act** (`tw-ai-basic-act`) — Taiwan · AI-specific · batch 2 · read on 2026-12-01

- Text version read: 人工智慧基本法 (Artificial Intelligence Basic Act), 20 articles, promulgated on 14 January 2026 (民國 115 年 1 月 14 日) and in force from that date, as shown in the Laws & Regulations Database of the Republic of China (Taiwan); database content compiled up to 20 November 2026.
- Language read: Chinese. Coded from the official Chinese text (traditional characters). The database’s English pages are closed to automated readers by its robots.txt and were not read; the English renderings shown are aipolicy working translations, not official.
- Official text: https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=H0160093
- Source and amendment check: Laws & Regulations Database of the Republic of China (Taiwan), Ministry of Justice, read on 1 December 2026. The Act is a framework law: almost every article directs the Government; it places no direct duties on businesses (codebook version 3: such cells are “partly” with the note “binds the State, not operators”). Amendment check: the page shows one promulgation date and no amendment; the history tab (沿革) was not opened. The Law & Standards record gives 23 December 2025 as the adoption date (third reading); the database shows only the promulgation date.
- Answers coded: 31; with a quotation: 17; with a working translation: 17

**China AI Content Labelling Measures** (`cn-ai-labelling-measures`) — China · AI-specific · batch 2 · read on 2026-12-01

- Text version read: 人工智能生成合成内容标识办法, as issued on 7 March 2025 by the Cyberspace Administration of China, the Ministry of Industry and Information Technology, the Ministry of Public Security and the National Radio and Television Administration (国信办通字〔2025〕2号), in force since 1 September 2025. Later amendments were not searched beyond the official page. The mandatory national standard on labelling methods (GB 45438-2025) is a separate instrument and is not coded.
- Language read: Chinese. Coded from the official Chinese text. No official English translation was found; the English renderings shown are aipolicy working translations, not official.
- Official text: https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm
- Source and amendment check: Cyberspace Administration of China, official publication page, read on 1 December 2026. Amendment check: the page shows the text as issued and carries no amendment notice; the national register of rules was not searched. The Measures are a normative document issued by notice (通字), not a ministerial order; they build on three earlier instruments (Algorithmic Recommendation Provisions, Deep Synthesis Provisions, Interim Measures for Generative AI Services).
- Answers coded: 31; with a quotation: 12; with a working translation: 12

**China Interim Measures for Anthropomorphic AI Interaction Services** (`cn-anthropomorphic-ai`) — China · AI-specific · batch 2 · read on 2026-12-01

- Text version read: 人工智能拟人化互动服务管理暂行办法, promulgated on 10 April 2026 as Order No. 21 of the Cyberspace Administration of China, the National Development and Reform Commission, the Ministry of Industry and Information Technology, the Ministry of Public Security and the State Administration for Market Regulation, in force since 15 July 2026; text as printed in the State Council Gazette, 2026 No. 17.
- Language read: Chinese. Coded from the official Chinese text. No official English translation was found; the English renderings shown are aipolicy working translations, not official.
- Official text: https://www.gov.cn/gongbao/2026/issue_12806/202606/content_7072472.html
- Source and amendment check: State Council Gazette (国务院公报) page on the Chinese Government portal, read on 1 December 2026. Amendment check: the page shows the text as promulgated; no amendment notice; the national register of rules was not searched.
- Answers coded: 31; with a quotation: 23; with a working translation: 23

**Illinois HB 3773 (AI in employment decisions)** (`us-il-hb3773`) — United States — Illinois · AI-specific · batch 3 · read on 2026-12-01

- Text version read: Illinois Public Act 103-0804 (HB 3773 Enrolled, 103rd General Assembly), as enacted: it amends the Illinois Human Rights Act, 775 ILCS 5/2-101 (new definitions of “artificial intelligence” and “generative artificial intelligence”) and 5/2-102 (new subdivision (L), use of artificial intelligence), effective 1 January 2026. The public act reprints the two amended sections in full; cells are coded on what the act adds, and existing text of the Human Rights Act is used only where the note says so. The rest of the Human Rights Act (charges, remedies, penalties) and any rules of the Department of Human Rights were not coded.
- Language read: English. English (official).
- Official text: https://www.ilga.gov/Documents/legislation/publicacts/103/PDF/103-0804.pdf
- Source and amendment check: Illinois General Assembly, public act PDF (21 pages). The site sends an incomplete certificate chain; the missing intermediate certificate was fetched from the issuer and the connection verified normally. Amendment check, 1 December 2026, on the Illinois Compiled Statutes pages of the General Assembly (saved): 775 ILCS 5/2-102(L) reads as enacted; the section’s source note lists P.A. 103-804 (eff. 1-1-26), 104-417 (eff. 8-15-25) and 104-793 (eff. 1-1-27), and subdivision (L) is the same in the text before and after P.A. 104-793. In 5/2-101 the two definitions are now lettered (N) and (O) (the public act letters them (M) and (N)). Rules of the Department of Human Rights under subdivision (L) were not searched: needs a person.
- Answers coded: 31; with a quotation: 6; with a working translation: 0

**New York City Local Law 144 (automated employment decision tools)** (`us-nyc-ll144`) — United States — New York City · AI-specific · batch 3 · read on 2026-12-01

- Text version read: Local Laws of the City of New York for the Year 2021, No. 144 (Int. No. 1894-A), as enacted: adds Subchapter 25 (§§ 20-870 to 20-874) to Chapter 5 of Title 20 of the Administrative Code. The rules of the Department of Consumer and Worker Protection (6 RCNY §§ 5-300 to 5-304) are a separate instrument, coded separately (us-nyc-aedt-rules); the notes say where they add detail.
- Language read: English. English (official).
- Official text: https://legistar.council.nyc.gov/LegislationDetail.aspx?ID=4344524&GUID=B051915D-A9AC-451E-81F8-6596032FA3F9
- Source and amendment check: New York City Council legislative file for Int. 1894-2020, attachment “Local Law 144” (the local law as certified by the City Clerk). Enactment date on the file: 11 December 2021. Amendment check, 1 December 2026: NOT completed. The City’s online Administrative Code (American Legal Publishing) and the rules portal refused automated access (HTTP 403), so the current text of §§ 20-870 to 20-874 was not compared with the local law as enacted: needs a person. The Department’s page (saved) still describes the law in the same terms and says enforcement began on 5 July 2023.
- Answers coded: 31; with a quotation: 12; with a working translation: 0

**New York City rules on automated employment decision tools (6 RCNY §§ 5-300 to 5-304)** (`us-nyc-aedt-rules`) — United States — New York City · AI-specific · batch 3 · read on 2026-12-01

- Text version read: Rules of the City of New York, Title 6, Chapter 5, Subchapter T (Automated Employment Decision Tools), §§ 5-300 to 5-304, as adopted by the Department of Consumer and Worker Protection (Notice of Adoption of Final Rule, 2023). An implementing instrument under Local Law 144 of 2021: under codebook version 3 a provision is “present” only where the rules themselves state the duty.
- Language read: English. English (official).
- Official text: https://rules.cityofnewyork.us/wp-content/uploads/2023/04/DCWP-NOA-for-Use-of-Automated-Employment-Decisionmaking-Tools-2.pdf
- Source and amendment check: Notice of Adoption of Final Rule published on the City’s rules portal (PDF, 10 pages), linked from the Department’s page https://www.nyc.gov/site/dca/about/automated-employment-decision-tools.page . The notice carries no adoption date and no effective date. Amendment check, 1 December 2026: NOT completed. The rules portal page for this rule and the online Rules of the City of New York refused automated access (HTTP 403); the Department’s page (saved) links this notice as the rule and lists no later rule. Needs a person.
- Answers coded: 31; with a quotation: 12; with a working translation: 0

**Illinois Artificial Intelligence Safety Measures Act (SB 315)** (`us-il-sb315`) — United States — Illinois · AI-specific · batch 3 · read on 2026-12-01

- Text version read: Illinois Public Act 104-0538 (SB 315 Enrolled, 104th General Assembly), as enacted: the Artificial Intelligence Safety Measures Act (Sections 1 to 35), with amendments to the Freedom of Information Act (Section 80) and the Whistleblower Act (Section 90); approved 6 July 2026, effective 1 January 2027. Not yet in force on the coding date. The definition of “artificial intelligence” is taken by reference from the Digital Voice and Likeness Protection Act, which was not coded.
- Language read: English. English (official). The public act prints the compute threshold with a superscript (10^26); the PDF text layer gives “1026”.
- Official text: https://www.ilga.gov/Documents/legislation/publicacts/104/PDF/104-0538.pdf
- Source and amendment check: Illinois General Assembly, public act PDF (56 pages; most pages reprint the Freedom of Information Act section). The site sends an incomplete certificate chain; the missing intermediate certificate was fetched from the issuer and the connection verified normally. Bill status page read on 1 December 2026 (saved): passed both houses 29 May 2026, sent to the Governor 26 June 2026, approved 6 July 2026, Public Act 104-0538. Amendment check, 1 December 2026: the Act is not yet in force and is not yet in the compiled statutes; later public acts of the 104th General Assembly amending it were not searched.
- Answers coded: 31; with a quotation: 18; with a working translation: 0

**Washington HB 2225 (AI companion chatbots)** (`us-wa-hb2225`) — United States — Washington · AI-specific · batch 3 · read on 2026-12-01

- Text version read: Washington Laws of 2026, Chapter 168 (Engrossed Substitute House Bill 2225, artificial intelligence companion chatbots), session law as certified: passed 6 and 11 March 2026, approved 24 March 2026, filed 25 March 2026, effective 1 January 2027. Sections 1 to 6 form a new chapter in Title 19 RCW (not yet numbered in the text read). Not yet in force on the coding date. The Consumer Protection Act (chapter 19.86 RCW), through which the chapter is enforced, was not coded.
- Language read: English. English (official).
- Official text: https://lawfilesext.leg.wa.gov/biennium/2025-26/Pdf/Bills/Session%20Laws/House/2225-S.SL.pdf
- Source and amendment check: Washington State Legislature, session law PDF (7 pages). Amendment check, 1 December 2026: the Act was passed in the 2026 regular session and is not yet in force; no later session has met that could amend it before 1 January 2027 as far as the session law shows; the Revised Code of Washington was not searched for the codified chapter number. Needs a person for the RCW citation.
- Answers coded: 31; with a quotation: 10; with a working translation: 0

**California SB 1119, “Adam’s Law” (companion chatbots: children’s safety)** (`us-ca-sb1119`) — United States — California · AI-specific · batch 3 · read on 2026-12-01

- Text version read: California Statutes of 2026, Chapter 190 (Senate Bill 1119), chaptered 10 September 2026: Section 2 adds Chapter 11.6 (“Adam’s Law”, §§ 21810 to 21818) to Division 8 of the Business and Professions Code; Section 1 amends § 22602 of the companion chatbot chapter (SB 243). Coded: Chapter 11.6 as enacted. Not an urgency statute and not yet in force on the coding date; §§ 21812, 21812.5 and 21813 become operative on 1 July 2027 by their own terms. The bill enacts § 21814 (child safety audit) in two versions, one of which becomes operative depending on Assembly Bill 1405; both have the same audit duty and dates, and the cells cite text common to both. “Companion chatbot” is defined by reference to § 22601 (SB 243, coded in release 2).
- Language read: English. English (official).
- Official text: https://leginfo.legislature.ca.gov/faces/billNavClient.xhtml?bill_id=202520260SB1119
- Source and amendment check: Text taken from the California Legislature’s official bulk data (downloads.leginfo.legislature.ca.gov, pubinfo_2025.zip dated 30 November 2026, BILL_VERSION_TBL 20250SB111992CHP), saved in batch 2, because the bill pages block automated readers. Amendment check, 1 December 2026: the code table of that bulk file does not yet show Chapter 11.6 (it takes effect on 1 January 2027 under the general rule for non-urgency statutes, which is not written in the bill); which version of § 21814 becomes operative depends on whether Assembly Bill 1405 “is chaptered and takes effect on or before January 1, 2027”. The official bulk data (bill version 20250AB140594CHP, saved) shows AB 1405 chaptered on 9 September 2026 as Statutes of 2026, Chapter 178 (auditors of AI systems: registration), and its text has no urgency clause, so under the general rule it takes effect on 1 January 2027. On that reading the SECOND version of § 21814 printed in the bill (the one whose last subdivision says “is chaptered and takes effect”) is the operative one. The general rule is outside the texts read: a person should confirm.
- Answers coded: 31; with a quotation: 16; with a working translation: 0

**Peru: Regulation of the AI Law (Supreme Decree 115-2025-PCM)** (`pe-l31814-regulation`) — Peru · AI-specific · batch 3 · read on 2026-12-01

- Text version read: Decreto Supremo N° 115-2025-PCM, which approves the Reglamento de la Ley N° 31814 (6 titles, 36 articles, 6 final complementary provisions), as published in El Peruano on 9 September 2025. An implementing instrument under Law 31814 (2023), which is a short promotion law of five articles; the Regulation itself states the duties coded here. Citations: “Regulation, Article …” for the Reglamento; “Supreme Decree, …” for the approving decree. Law 31814 was read (saved) and not coded separately.
- Language read: Spanish. Coded from the official Spanish text. No official English translation was found; the English renderings shown are aipolicy working translations, not official.
- Official text: https://www.gob.pe/institucion/pcm/normas-legales/7133522-115-2025-pcm
- Source and amendment check: Presidencia del Consejo de Ministros, page of the norm on the State’s single digital platform, with the PDF of the El Peruano publication (10 pages, signed by Editora Perú). The PDF is in newspaper columns: in the text layer the last two items of the First Final Complementary Provision appear before its heading, and Article 24.1 runs a), b), e) to j) as printed. Amendment check, 1 December 2026: NOT completed. The page lists no amending norm; El Peruano’s search was not run for later amendments and for the complementary norms the Secretariat must issue. Needs a person. The entry-into-force date is fixed by a rule (90 working days after publication) and was not computed here.
- Answers coded: 31; with a quotation: 23; with a working translation: 23

**India IT Rules amendment on synthetically generated information (2026)** (`in-it-rules-sgi-2026`) — India · AI-specific · batch 3 · read on 2026-12-01

- Text version read: Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021, as amended by the Amendment Rules, 2026 (G.S.R. 120(E) of 10 February 2026, in force 20 February 2026) and corrected by G.S.R. 148(E) of 26 February 2026: the Ministry’s consolidated text “updated as on 10.02.2026”. Coded: the provisions on synthetically generated information that the 2026 amendment inserted or changed (rule 2(1)(ca), (wa), (1A), (1B); rule 3(1)(c), (ca), (cb); rule 3(3); rule 4(1A); it also shortened the deadlines of rule 3(1)(d) and rule 3(2) and changed rule 4(4) from “endeavour to deploy” to “deploy”) together with the general provisions of the 2021 Rules through which they operate (grievances, rule 7); the notes say which is which. Part III (digital media) and the Information Technology Act, 2000 were not coded.
- Language read: English. English (the Rules are published in Hindi and English; the English consolidated text of the Ministry was read).
- Official text: https://www.meity.gov.in/static/uploads/2026/03/0b576f2071694b52e4cd6bb1b6dfab1e.pdf
- Source and amendment check: Ministry of Electronics and Information Technology, consolidated Rules (PDF, 33 pages), the version uploaded in March 2026 that carries the corrigenda of 26 February 2026. The Gazette notification G.S.R. 120(E) itself was retrieved from egazette.gov.in on 1 December 2026 (file CG-DL-E-10022026-269993, Issue No. 114; saved): its rule 1(2) gives the commencement date, and its amending text was compared with the consolidated Rules only for the passages quoted in the cells. The Ministry’s FAQ on the Amendment Rules (saved; an explanatory document, not a legal text) gives the same date. The Gazette of India corrigenda G.S.R. 148(E) of 26 February 2026 was retrieved from egazette.gov.in (saved): it confirms the notification’s number, date (10 February 2026) and issue (No. 114) and corrects one reference in rule 3(1)(c)(iii) and (ca)(ii)(IV). The Ministry’s first upload of February 2026 (the address on the Law & Standards record) differs only by the corrigenda. Amendment check, 1 December 2026: NOT completed. A draft “Second Amendment Rules, 2026” was published for consultation on 30 March 2026 (draft notification and a marked-up consolidated text of April 2026 were read; they change rule 3(3)(a)(ii) on labels, among others); whether it has been notified was not established: needs a person.
- Answers coded: 31; with a quotation: 16; with a working translation: 0

**EU General Data Protection Regulation (GDPR)** (`eu-gdpr`) — European Union · General law relevant to AI · batch 3 · read on 2026-12-01

- Text version read: Regulation (EU) 2016/679, consolidated version of 4 May 2016 (CELEX 02016R0679-20160504; the Regulation as published in OJ L 119, 4.5.2016, with the corrigendum OJ L 127, 23.5.2018 incorporated), English. A general law on personal data, coded as an “AI-relevant general law”: it does not mention artificial intelligence, and every cell says what the text states about the processing of personal data, automated processing, profiling and automated decisions. A duty coded here applies to AI only where personal data are processed.
- Language read: English. English (one of the authentic language versions).
- Official text: https://eur-lex.europa.eu/eli/reg/2016/679/oj
- Source and amendment check: Text taken from the Publications Office of the European Union (https://publications.europa.eu/resource/celex/02016R0679-20160504, XHTML), because eur-lex.europa.eu answered automated requests with an empty HTTP 202 on the coding date. A consolidated text is a documentation tool; the Official Journal text is authentic (the consolidated file was not compared with the Official Journal file word by word; the Official Journal XHTML was retrieved and kept). Amendment check, 1 December 2026, on the Publications Office database (SPARQL endpoint; results saved in src/): no act is recorded as amending 32016R0679, and the only consolidated version of the Regulation is 02016R0679-20160504, the one coded. Both queries were run with a control: for the AI Act (32024R1689) they return the amending Regulation (EU) 2026/1744 and the consolidated version of 27 July 2026. The check is complete as far as that database goes; an act adopted but not yet recorded there would not show.
- Answers coded: 31; with a quotation: 24; with a working translation: 0

**Illinois Biometric Information Privacy Act (BIPA)** (`us-il-bipa`) — United States — Illinois · General law relevant to AI · batch 3 · read on 2026-12-01

- Text version read: Illinois Compiled Statutes, 740 ILCS 14 (Biometric Information Privacy Act), Sections 1 to 99 as published by the Illinois General Assembly on 1 December 2026: enacted by P.A. 95-994 (effective 3 October 2008); Sections 10 and 20 as amended by P.A. 103-769 (effective 2 August 2024). A general law on biometric data, coded as an “AI-relevant general law”: it does not mention artificial intelligence, and every cell says what the text states about biometric identifiers and information, which face and voice recognition systems process.
- Language read: English. English (official).
- Official text: https://www.ilga.gov/Documents/legislation/ilcs/documents/074000140K15.htm
- Source and amendment check: Illinois General Assembly, Illinois Compiled Statutes, one page per section (Sections 1, 5, 10, 15, 20, 25, 30 and 99; markup removed). The site sends an incomplete certificate chain; the missing intermediate certificate was fetched from the issuer and the connection verified normally. Amendment check, 1 December 2026: the compiled statutes are the current official compilation; the source notes show P.A. 95-994 and, for Sections 10 and 20, P.A. 103-769 (eff. 8-2-24); no later amendment is shown. The compiled statutes may lag recent public acts; not otherwise searched.
- Answers coded: 31; with a quotation: 6; with a working translation: 0

#### Texts that were looked at and not coded

- Colorado SB 24-205 (the Colorado AI Act): SB 26-189 repeals and re-enacts its provisions from 1 January 2027, and SB 26-189 is coded instead. The 2024 provisions stay in the statute until 31 December 2026; their duties applied from 30 June 2026.
- Brazil Bill 2338/2023 and Canada's AIDA: a bill and a lapsed bill. Neither is law.
- Peru's Law 31814: read and saved, and not coded on its own. It is a short promotion law; its Regulation states the duties and is coded.
- Implementing rules, guidance and other laws of the same jurisdiction are outside an answer unless they are coded as their own column. Three implementing instruments are coded this way: Korea's Enforcement Decree, New York City's rules on automated employment decision tools, and Peru's Regulation.
- A law whose official text could not be read from an official source is not coded. It is never coded from a summary.

*Basis:* docs/LAW-PROVISION-MATRIX.md §2; store.ts (importRelease: a law without a Law & Standards record is skipped; SCOPE_TYPES; publicLaws: record public AND at least one published cell; ORDER BY scope_type); migration 363 (scope_type); release-1-v3.json, release-2.json, release-3.json (law.text_version, law.scope_type). The general-law convention is a lead decision of 1 Dec 2026 applied to release 3; it is not yet a sentence in codebook.ts.


---

## 3. The 31 questions

### In plain words

Every law is read against the same list of 31 questions. The list is called the codebook. The questions fall into six themes: scope and definitions, risk approach, obligations, general-purpose and frontier models, rights and remedies, and governance and enforcement.

Each answer is one of five values. "Present" means the text has the rule. "Partly" means it covers the subject only in part. "Not found" means the rule is not in this text. "Not applicable" means the question cannot arise for this law. "Unclear" means the text is ambiguous and we did not choose.

"Partly" is its own value. It is never counted as half, and never counted as "Present".

Where two values could both be defended, a written rule in the codebook decides. These rules are called boundary sentences. They are added when a check finds a doubtful case, and they then apply to every law.

A released codebook version is never edited. A change of meaning makes a new version, and each answer keeps the number of the version it was coded under.

### Full detail (expandable parts)

#### The five values, and what each one needs

| Value shown | Value in the data | What it means | What the answer must carry |
|---|---|---|---|
| Present | present | The text has the rule as the codebook defines it, for the people the law regulates. | The article and an exact quotation. The database refuses the answer without them. |
| Partly | partial | The text deals with the subject only in part. This is the case when it sets a duty to try or a principle; when it binds a narrow group only; when it points to another law for the rule; or when it leaves the detail to later rules. Since version 3 it is also the case when the duty binds only the State and not operators, and when an implementing text only sets criteria or procedure for a duty that its parent act creates. | The article and an exact quotation, as for "Present". The note says which of these reasons applies. |
| Not found | absent | The rule was not found in this text on the coding date. It is a statement about the text that was read. It is not a view on the law in practice, and other laws of the same place may cover the subject. | A note that says what was looked for. A quotation is attached only where the text itself rules something out, for example "no private right of action". |
| Not applicable | not_applicable | The question cannot arise, because it depends on another question that is answered "Not found" for the same law. One question works this way today: the threshold for the most capable models depends on obligations for general-purpose models. | A note. The value is refused for any question that has no such link. |
| Unclear | unclear | The text is ambiguous on the point and the coder did not choose. It is never a guess. | A note that explains the ambiguity. |

#### All 31 questions with their definitions

Each entry gives the key used in the data, the question in plain words, the full definition in codebook version 3, the sentences of that definition that say when an answer is "Partly" or "Not found", or belongs under another question, and the values recorded beside the answer. Where a definition names no special case, the general meaning of the five values applies.

**Theme: Scope and definitions**

**1. Definition of AI** (`ai_definition`)

- The question: Does the text define artificial intelligence, an AI system or the technology it regulates?
- Definition (codebook version 3): An express definition of "artificial intelligence", "AI system", "AI model" or of the regulated technology (for example "automated decision-making technology"). The term defined is recorded.
- No special case is named: the general meaning of the five values applies.
- Values recorded: Term defined (`term`, text)

**2. Territorial scope** (`territorial_scope`)

- The question: Does the text say where, or to whom by place, it applies?
- Definition (codebook version 3): A statement of reach by territory: established in, doing business in, placed on the market in, used in or having effects in the jurisdiction. Whether the text reaches actors outside the jurisdiction is recorded as yes, no or not stated.
- No special case is named: the general meaning of the five values applies.
- Values recorded: Reaches actors outside the jurisdiction (`extraterritorial`, text)

**3. Exemption: military, defence, national security** (`exempt_defence`)

- The question: Does the text exclude military, defence or national security uses?
- Definition (codebook version 3): An express exclusion of AI developed or used for military, defence or national security purposes. Narrower carve-outs for government activity are coded "partly".
- Coded "Partly" when: Narrower carve-outs for government activity are coded "partly".
- Values recorded: None

**4. Exemption: research and development** (`exempt_research`)

- The question: Does the text exclude research, development or testing?
- Definition (codebook version 3): An express exclusion or lighter regime for scientific research, development or testing before a system is placed on the market or deployed. A rule that merely delays duties until deployment is coded "partly".
- Coded "Partly" when: A rule that merely delays duties until deployment is coded "partly".
- Values recorded: None

**5. Exemption: open source** (`exempt_open_source`)

- The question: Does the text exclude or treat more lightly open-source AI?
- Definition (codebook version 3): An express exclusion or lighter treatment for AI systems or models released under free or open-source terms.
- No special case is named: the general meaning of the five values applies.
- Values recorded: None

**Theme: Risk approach**

**6. Risk classification** (`risk_tiers`)

- The question: Does the text sort AI into classes with different legal consequences?
- Definition (codebook version 3): Two or more named classes of AI systems, models or uses, defined by risk or impact, each with its own legal consequences. A single regulated class is coded "not found"; one heightened group without a wider scheme is coded "partly". Classes of operator by size are coded under the threshold provision.
- Coded "Partly" when: A single regulated class is coded "not found"; one heightened group without a wider scheme is coded "partly".
- Coded "Not found" when: A single regulated class is coded "not found"; one heightened group without a wider scheme is coded "partly".
- Coded under another question, or not counted: Classes of operator by size are coded under the threshold provision.
- Values recorded: Classes (`tiers`, list)

**7. Prohibited practices** (`prohibited_practices`)

- The question: Does the text ban specified AI uses or practices outright?
- Definition (codebook version 3): An outright ban on specified AI uses, practices or kinds of system (not conditions for lawful use). The banned practices are listed. A ban on tampering with labels, watermarks or provenance data (removing, altering, forging or hiding them) is conduct around labelling, not a banned AI use: it is noted under labelling of AI-generated content and is not listed here.
- Coded under another question, or not counted: A ban on tampering with labels, watermarks or provenance data (removing, altering, forging or hiding them) is conduct around labelling, not a banned AI use: it is noted under labelling of AI-generated content and is not listed here.
- No special case is named: the general meaning of the five values applies.
- Values recorded: Practices banned (`practices`, list)
- Added in version 3: A ban on tampering with labels, watermarks or provenance data (removing, altering, forging or hiding them) is conduct around labelling, not a banned AI use: it is noted under labelling of AI-generated content and is not listed here.

**8. High-risk categories** (`high_risk_categories`)

- The question: Does the text define a class of high-risk or high-impact AI by listed areas?
- Definition (codebook version 3): A defined class of high-risk, high-impact or consequential AI uses, set out by areas or sectors. The term used by the text and the areas are recorded. A heightened group defined by another kind of criterion is coded "partly".
- Coded "Partly" when: A heightened group defined by another kind of criterion is coded "partly".
- Values recorded: Term used (`term`, text), Areas listed (`areas`, list)

**Theme: Obligations**

**9. Risk management** (`risk_management`)

- The question: Must regulated persons run a process to identify, assess and reduce risks?
- Definition (codebook version 3): A duty to establish a risk management system, programme, framework or plan covering the identification, assessment and mitigation of risks. A framework that matters only as a defence is coded "partly". Duties to keep information-security or management systems that are not framed as identifying, assessing and reducing risks are coded "partly". A mandatory protocol against one named harm, or the periodic review of an assessment where no standing risk programme is required, is coded "partly".
- Coded "Partly" when: A framework that matters only as a defence is coded "partly". Duties to keep information-security or management systems that are not framed as identifying, assessing and reducing risks are coded "partly". A mandatory protocol against one named harm, or the periodic review of an assessment where no standing risk programme is required, is coded "partly".
- Values recorded: None
- Added in version 2: Duties to keep information-security or management systems that are not framed as identifying, assessing and reducing risks are coded "partly".
- Added in version 3: A mandatory protocol against one named harm, or the periodic review of an assessment where no standing risk programme is required, is coded "partly".

**10. Impact assessment** (`impact_assessment`)

- The question: Must the effect on people or their rights be assessed?
- Definition (codebook version 3): A duty to assess the impact of an AI system on individuals, fundamental rights or society before or during use (impact assessment, fundamental rights impact assessment). Assessments of technical or security risk are coded under risk management or conformity assessment. An assessment of risks to privacy that weighs the effects on the persons concerned is coded here.
- Coded under another question, or not counted: Assessments of technical or security risk are coded under risk management or conformity assessment.
- No special case is named: the general meaning of the five values applies.
- Values recorded: None
- Added in version 3: An assessment of risks to privacy that weighs the effects on the persons concerned is coded here.

**11. Data governance** (`data_governance`)

- The question: Does the text set requirements for training or input data?
- Definition (codebook version 3): Requirements on the quality, lawfulness, security or management of the data used to train, validate, test or operate AI. A duty only to describe the data is coded under documentation.
- Coded under another question, or not counted: A duty only to describe the data is coded under documentation.
- No special case is named: the general meaning of the five values applies.
- Values recorded: None

**12. Transparency to users** (`transparency_users`)

- The question: Must people be told that they are dealing with AI?
- Definition (codebook version 3): A duty to inform a person that they are interacting with an AI system, or that AI is used in a decision or service that concerns them. Coded "partly" when it binds only a narrow group of actors or arises only through content labelling.
- Coded "Partly" when: Coded "partly" when it binds only a narrow group of actors or arises only through content labelling.
- Values recorded: None

**13. Labelling of AI-generated content** (`content_labelling`)

- The question: Must AI-generated or manipulated content be marked?
- Definition (codebook version 3): A duty to label, watermark or otherwise mark content as generated or altered by AI, including deepfake disclosure.
- No special case is named: the general meaning of the five values applies.
- Values recorded: None

**14. Human oversight** (`human_oversight`)

- The question: Must a human be able to oversee or intervene in the operation of AI?
- Definition (codebook version 3): A duty to design for, or to exercise, human oversight, supervision or intervention over an AI system in operation. A person's right to have one decision reviewed by a human is coded under redress. A duty only to pass on instructions for human review to another operator is documentation, not oversight, and is coded "not found" here.
- Coded "Not found" when: A duty only to pass on instructions for human review to another operator is documentation, not oversight, and is coded "not found" here.
- Coded under another question, or not counted: A person's right to have one decision reviewed by a human is coded under redress.
- Values recorded: None
- Added in version 2: A duty only to pass on instructions for human review to another operator is documentation, not oversight, and is coded "not found" here.

**15. Accuracy, robustness and cybersecurity** (`accuracy_security`)

- The question: Does the text set requirements for accuracy, robustness, safety or cybersecurity?
- Definition (codebook version 3): Requirements on the technical performance of the AI itself: accuracy, robustness, safety or cybersecurity. The note says which of these the text covers. Safeguards on the content of outputs against named harms only (for example self-harm content) are coded "partly".
- Coded "Partly" when: Safeguards on the content of outputs against named harms only (for example self-harm content) are coded "partly".
- Values recorded: None
- Added in version 3: Safeguards on the content of outputs against named harms only (for example self-harm content) are coded "partly".

**16. Documentation and record-keeping** (`documentation_logging`)

- The question: Must documentation be drawn up, or records or logs kept?
- Definition (codebook version 3): A duty to draw up technical documentation or published reports about the AI, to keep records, or to retain logs. Retention periods are recorded. Each retention period is recorded with what it applies to.
- No special case is named: the general meaning of the five values applies.
- Values recorded: Retention periods (`retention`, list) Version 1 held one retention period as text. Since version 2 the field is a list: each period with what it applies to.
- Added in version 2: Each retention period is recorded with what it applies to.

**17. Conformity or prior assessment** (`conformity_assessment`)

- The question: Must the AI be assessed against the requirements before it is offered or used?
- Definition (codebook version 3): A check, by the provider or a third party, that requirements are met before placing on the market, launch or deployment: conformity assessment, certification, verification, security assessment. A duty to endeavour is coded "partly". An assessment with no element of "before placing on the market, launch or deployment", or one imposed only by reference to other rules, is coded "partly".
- Coded "Partly" when: A duty to endeavour is coded "partly". An assessment with no element of "before placing on the market, launch or deployment", or one imposed only by reference to other rules, is coded "partly".
- Values recorded: None
- Added in version 2: An assessment with no element of "before placing on the market, launch or deployment", or one imposed only by reference to other rules, is coded "partly".

**18. Registration or filing** (`registration`)

- The question: Must the AI, its provider or its algorithm be registered or filed with an authority?
- Definition (codebook version 3): A duty to register or file a system, model, algorithm or provider in a database or with an authority.
- No special case is named: the general meaning of the five values applies.
- Values recorded: Deadline (`deadline`, text)

**19. Monitoring after deployment** (`post_market_monitoring`)

- The question: Must the AI be monitored or reviewed after it is in use?
- Definition (codebook version 3): A duty to monitor, or periodically review, an AI system or model after it is placed on the market or deployed.
- No special case is named: the general meaning of the five values applies.
- Values recorded: None

**20. Serious-incident reporting** (`incident_reporting`)

- The question: Must serious incidents be reported to an authority?
- Definition (codebook version 3): A duty to report serious or safety incidents involving the AI to a public authority. Reporting of unlawful content alone is coded "partly". The deadline and the recipient are recorded.
- Coded "Partly" when: Reporting of unlawful content alone is coded "partly".
- Values recorded: Deadline (`deadline`, text), Reported to (`recipient`, text)

**21. Local representative** (`local_representative`)

- The question: Must operators from abroad appoint a representative in the jurisdiction?
- Definition (codebook version 3): A duty for operators without an establishment in the jurisdiction to appoint a domestic or authorised representative.
- No special case is named: the general meaning of the five values applies.
- Values recorded: None

**Theme: General-purpose and frontier models**

**22. Obligations for general-purpose models** (`gpai_obligations`)

- The question: Does the text place duties on developers or providers of general-purpose, foundation, frontier or generative models as such?
- Definition (codebook version 3): Obligations addressed to those who develop or provide general-purpose, foundation, frontier or generative AI models as such. Duties on people who merely use generative AI towards the public are coded under transparency or labelling.
- Coded under another question, or not counted: Duties on people who merely use generative AI towards the public are coded under transparency or labelling.
- No special case is named: the general meaning of the five values applies.
- Values recorded: None

**23. Threshold for the most capable models** (`systemic_risk_threshold`)

- The question: Is there a threshold that triggers further duties for the most capable models or the largest developers?
- Definition (codebook version 3): A quantitative or qualitative threshold (training compute, revenue, users, designation by an authority) above which further duties apply. The figures are recorded as written. "Partly" when the text fixes the criterion and leaves the figure to later rules. A threshold in numbers of users is recorded in the users field.
- Coded "Partly" when: "Partly" when the text fixes the criterion and leaves the figure to later rules.
- Not applicable: "Not applicable" when the answer to "Obligations for general-purpose models" (gpai_obligations) is "Not found" for the same law.
- Values recorded: Compute (`compute`, text), Revenue (`revenue`, text), Users (`users`, text) The users field was added in version 3.
- Added in version 3: A threshold in numbers of users is recorded in the users field.

**Theme: Rights and remedies**

**24. Right to an explanation** (`right_explanation`)

- The question: Can a person obtain an explanation of, or information about, a decision made with AI?
- Definition (codebook version 3): A right of the person affected to an explanation of, or meaningful information about, a decision taken with AI, or a matching duty on the operator. A principle without a procedure is coded "partly". An enforceable duty on the operator to explain to the person affected is coded "present" even where the text sets no request procedure. A duty only to adopt and carry out an explanation plan, with no duty towards the person in the individual case, is coded "partly".
- Coded "Present" when: An enforceable duty on the operator to explain to the person affected is coded "present" even where the text sets no request procedure.
- Coded "Partly" when: A principle without a procedure is coded "partly". A duty only to adopt and carry out an explanation plan, with no duty towards the person in the individual case, is coded "partly".
- Values recorded: Deadline (`deadline`, text)
- Added in version 2: An enforceable duty on the operator to explain to the person affected is coded "present" even where the text sets no request procedure. A duty only to adopt and carry out an explanation plan, with no duty towards the person in the individual case, is coded "partly".

**25. Complaint mechanism** (`complaint_mechanism`)

- The question: Is there a route to complain about a breach?
- Definition (codebook version 3): A stated route to complain: to a public authority, or to the operator where the text requires a complaints procedure.
- No special case is named: the general meaning of the five values applies.
- Values recorded: None

**26. Redress** (`redress`)

- The question: What can an affected person obtain: review of a decision, a right of action, compensation?
- Definition (codebook version 3): Individual remedies in the text: appeal or human review of a decision, correction, a private right of action, damages or compensation. Whether a private right of action exists is recorded as written, including when the text excludes it. A collective redress route created by amending another act (for example adding the text to the list of a representative-actions law) is coded "partly".
- Coded "Partly" when: A collective redress route created by amending another act (for example adding the text to the list of a representative-actions law) is coded "partly".
- Values recorded: Private right of action (`private_right_of_action`, text)
- Added in version 2: A collective redress route created by amending another act (for example adding the text to the list of a representative-actions law) is coded "partly".

**Theme: Governance and enforcement**

**27. Enforcement authority** (`enforcement_authority`)

- The question: Which body supervises and enforces the text?
- Definition (codebook version 3): The public body or bodies named as responsible for supervision or enforcement. "Partly" when a body is named without powers to sanction.
- Coded "Partly" when: "Partly" when a body is named without powers to sanction.
- Values recorded: Authority (`authority`, text)

**28. Penalties** (`penalties`)

- The question: What sanctions does the text state?
- Definition (codebook version 3): Sanctions for breach as stated in the text. The highest amount is recorded as written, in the currency of the text, never converted; a share of turnover is recorded separately. "Partly" when the text only refers to penalties in another act. The highest amount is the highest figure stated anywhere in the text for any violation, including breach of an order; the basis says which violation it belongs to. Statutory damages recovered by a private person are coded under redress, not here.
- Coded "Partly" when: "Partly" when the text only refers to penalties in another act.
- Coded under another question, or not counted: Statutory damages recovered by a private person are coded under redress, not here.
- Values recorded: Highest amount (`max_amount`, number), Lowest amount (`min_amount`, number), Currency (`currency`, text), Share of turnover (%) (`turnover_percent`, number), Basis (`basis`, text), Kind of sanction (`type`, text)
- Added in version 2: The highest amount is the highest figure stated anywhere in the text for any violation, including breach of an order; the basis says which violation it belongs to.
- Added in version 3: Statutory damages recovered by a private person are coded under redress, not here.

**29. Regulatory sandbox** (`sandboxes`)

- The question: Does the text provide for a regulatory sandbox or a comparable controlled regime?
- Definition (codebook version 3): A regulatory sandbox, controlled testing environment or regulatory mitigation scheme in which rules are relaxed or applied under supervision. Testing facilities without regulatory relief are not counted. A sandbox created in another act and supported or mandated by cross-reference is coded "partly".
- Coded "Partly" when: A sandbox created in another act and supported or mandated by cross-reference is coded "partly".
- Coded under another question, or not counted: Testing facilities without regulatory relief are not counted.
- Values recorded: None
- Added in version 2: A sandbox created in another act and supported or mandated by cross-reference is coded "partly".

**30. Entry into force** (`entry_into_force`)

- The question: When does the text enter into force?
- Definition (codebook version 3): The date, or the rule that fixes the date, of entry into force. The resulting date is recorded.
- No special case is named: the general meaning of the five values applies.
- Values recorded: Date (`date`, date)

**31. Application dates by provision** (`application_dates`)

- The question: Do parts of the text apply on other dates?
- Definition (codebook version 3): Provisions that apply, lapse or are repealed on dates other than the general date of entry into force. Each date is recorded with the part it concerns.
- No special case is named: the general meaning of the five values applies.
- Values recorded: Dates (`dates`, dates)

#### Two rules that apply to every question (since version 3)

- Who is bound. A duty addressed only to the State or government is coded "partly" with the note "binds the State, not operators"; where the State is bound as a deployer of AI systems, code the duty as for any deployer and note "applies to public bodies as deployers".
- Implementing instruments. For a decree, regulation or other instrument made under a parent act, a provision is "present" only where the instrument itself states the duty; where it sets only criteria, methods or procedure for a duty created by the parent act, it is coded "partly" with the note "duty in the parent act".

#### Codebook versions 1 to 3

| Version | Released | What changed |
|---|---|---|
| 1 | 1 December 2026 | The 31 questions in six themes, each with a question, a definition and, where needed, recorded values. |
| 2 | 1 December 2026 | Eight boundary sentences added after the check of batch 1: risk management, human oversight, conformity assessment, right to an explanation, redress, penalties, sandboxes, and retention periods (now a list). No definition of version 1 was taken away. |
| 3 | 1 December 2026 | Added after the check of batch 2: two general rules (who is bound; implementing instruments), six boundary sentences (prohibited practices, threshold, accuracy and security, risk management, impact assessment, penalties) and a users field for thresholds. No definition of version 2 was taken away. |

All three versions carry the same date because the three batches were coded and checked on the same day. Answers of batch 1 stay under version 2, except five that were coded again under version 3. Batches 2 and 3 are under version 3.

The database stores a fingerprint of each released version. If the text of a released version were edited, the system would refuse to load it.

#### Rules decided on 1 December 2026 that are not yet in the published codebook

After the checks of batch 3, aipolicy's lead decided four further rules. They were applied to the answers of batch 3. For batch 2 they change two answers: the penalties of the New York RAISE Act and the threshold of California SB 942. The second run confirmed both changes. The rules are not yet part of the published codebook text, which is version 3. They will enter it as a new version, because a released version is never edited.

- Penalties: the lowest amount is recorded only where the text states a minimum, for example "not less than". The ceiling of a lower tier, or a fixed amount per day, is not a lowest amount; it is named in the basis.
- Prohibited practices and accuracy: a duty to take reasonable measures against a named practice or technique is "Partly" under prohibited practices. A duty to take measures against named output content, such as self-harm content, is coded under accuracy, robustness and cybersecurity only.
- Threshold: a threshold stated in numbers of users is coded "Partly" with the users field filled.
- General laws: the convention in section 2.

Note: Two more points of batch 2 are decided and not yet carried out in the data files: the threshold answer of China's Anthropomorphic AI Measures (still "Present" with a users figure; to become "Partly"), and the lowest penalty amount recorded for California SB 942 (a fixed amount, to be removed from that field).

*Basis:* codebook.ts (THEMES, VALUES, V1, ADD, ADD3, RULES_V3, CODEBOOKS); store.ts (cellProblems, syncCodebook: content hash); release-1-v3.json (cells[].codebook_version); LEAD-DECISIONS-2026-12-01.md and release-1-2-v31-patch.json for the rules not yet in codebook.ts.

#### Coding-rule clarifications of 1 December 2026 (DRAFT)

*DRAFT, for the owner's approval. Adopted by the matrix lead on 1 December 2026 after the blind second coding of four earlier texts (Wave A: the EU AI Act proposal of 2021 and Official Journal text of 2024, the New York RAISE Act as first enacted in 2025, California SB 1047). They are not yet in the published codebook; like the rules above, they will enter it as a new version.*

The blind coding agreed with the first coding on 118 of 124 answers (95.2 %). Five of the six differences sat on questions where the wording of the definition left room for two readings. Four sentences now settle them:

- Prohibited practices: a ban defined by a risk standard, and not by a named use, counts as a prohibited practice only where the text is worded as a prohibition ("shall not deploy … if"). The note says that the ban is defined by a risk standard. A duty to make a system safe before it is deployed is not a ban.
- Registration or filing: sending a policy document (a protocol, a framework) to an authority is documentation, not registration. A duty to send an authority a statement that identifies the model or its developer on first use, where there is no register, is "Partly".
- Monitoring after deployment: a yearly review of the developer's own protocol, framework or compliance is not monitoring. A periodic review counts only where it must assess the system or model itself while it is in use, and is then "Present".
- Human oversight: a duty only to keep the capability to stop or shut down the AI, with no duty to oversee it in operation, is "Partly".

*Basis:* api/data/law-provisions/text-versions/wave-a-blind/ (COMPARISON.md, verdicts.json); wave-a-final/FINAL.json (rules R1 to R4 and the final values); LEAD-NOTES.md section 4. codebook.ts is unchanged until the owner approves the wording.


---

## 4. How a law is read

### In plain words

A law is read from its official text only: an official journal, a government gazette, a legislature's site or an official code. It is never coded from memory, from a summary or from a news report. If the official text cannot be read, the law is not coded.

For each law the matrix names the version of the text that was read and the day it was read. A copy of that text is saved on the same day, so that every quotation can be checked against it later.

The text is read in its original language. A quotation stays in that language. Where it is not English, an English version stands beside it. That version is a working translation by aipolicy. It is not official, and it is marked that way everywhere.

On the coding date we also look for later changes to the law. The note for each law says what was checked. Where the check could not be finished, the note says so.

### Full detail (expandable parts)

#### Official sources and saved copies

Texts were taken from sources such as the Publications Office of the European Union, Korea's National Law Information Center, Japan's e-Gov Law Search, the Cyberspace Administration of China, the California Legislature's official bulk data, other state legislature sites, Normattiva (Italy), Taiwan's Laws & Regulations Database, Peru's government platform with the El Peruano publication, and India's Ministry of Electronics and Information Technology with the Gazette of India. The address is stored with every answer.

Where an official site refused automated reading, the text was taken from another official channel where one exists, or the point was left for a person. The note says which.

A consolidated text, such as the EU's, is a documentation tool. The authentic text is the one in the official journal. The text version says which was read.

For batches 2 and 3, each saved text file is listed with its official address, the day it was fetched and a checksum of its content. Batch 1 texts are saved in the same place without such a list.

#### Languages and working translations

Of the 30 instruments, 19 were read in English, 6 in Chinese, 2 in Korean and one each in Japanese, Italian and Spanish. 207 answers carry a working translation.

The database refuses a quotation that is not in English unless a working translation is attached. The data and the download name the translation column "working_translation_not_official".

The working translations were made by the AI model that coded the law. In batch 1 a second run of the model read the Korean, Japanese and Chinese translations against the originals. In batch 2 it read them only where they were shown in the comparison. The Spanish translations of Peru's Regulation were not read by the first check of batch 3. No native speaker has checked any of them.

#### Checks for later amendments

The amendment check is written into each law's source note, which is shown with the law. Examples of a finished check: for the EU AI Act, the Publications Office database lists one amending act, Regulation (EU) 2026/1744, and no consolidated version later than 27 July 2026. For California SB 53, the official bulk data of 29 November 2026 shows the sections only as first added.

For some laws the check could not be finished on the coding date, and the note says so. This is the case for Texas HB 149, the New York RAISE Act, New York City Local Law 144 and its rules, and Peru's Regulation. For the Chinese instruments the official page was read and the national register of rules was not searched.

Changes that are adopted but apply later are named in the text version and are not coded until they apply. One example is California SB 243, which two 2026 statutes change from 1 January 2027.

#### What an answer covers

An answer covers the instrument itself. Decrees, guidance and other laws are outside it. Where that matters, the note says so. For example, Korea's AI Basic Act leaves a compute threshold to its decree, so the Act is coded "Partly" for the threshold and the figure is not recorded there.

*Basis:* docs/LAW-PROVISION-MATRIX.md §1 (coding rules) and §2 (texts and amendment checks); release files (law.text_version, law.language_note, law.source_note); texts/SOURCES-release-2.json, SOURCES-release-3.json (file, sha256, retrieved_on); store.ts cellProblems and constraint lpm_translation_marked; check reports (translations).


---

## 5. Evidence for each answer

### In plain words

An answer of "Present" or "Partly" must show its proof: the article, and the exact words of the law. The database refuses such an answer without both. A quotation is short on purpose, at most 600 characters.

A program then tests each quotation. It looks up the article the answer cites in the saved copy of the law, and checks that the quoted words sit inside that article, word for word. An answer whose quotation fails this test is not taken in.

An answer of "Not found", "Not applicable" or "Unclear" must carry a note instead. The note says what was looked for, or why the text is unclear.

Some questions also record a fact in a fixed field, such as a date, an amount or a threshold. These are written as the law states them. Amounts keep the currency of the text and are never converted.

### Full detail (expandable parts)

#### How the quotation check works

- Each saved text is cut into parts at its own headings: articles for the EU, the Council of Europe Convention, Korea, Japan, China, Italy, Taiwan and Peru; sections for United States laws; rules for India. A part runs from its heading to the next one. The program knows 21 heading patterns; 20 are in use.
- The citation of the answer is read into the parts it names. A range such as "Articles 24–26" covers every article in between. Annexes, addenda and a few named places (a title page, a history note, an official page saved beside the text) can be cited too.
- Only letters and digits are compared. Upper and lower case, spaces, line breaks and punctuation are ignored, because session laws print new text in capitals and files break lines in odd places.
- The answer passes when the whole quotation occurs, in one piece, inside at least one of the cited parts. A quotation with words left out in the middle does not pass.
- The answer fails when the citation cannot be read, when none of the cited parts exists in the saved text, or when the words are in the law but under another article.

On 1 December 2026 all 483 quotations in the three release files passed. To show that the test can fail, each answer of batch 1 was once given its neighbour's citation: 116 of 152 then failed, and the rest cited the same article.

Limits of the test. The unit is the article or section, not the paragraph, so a quotation can pass while sitting in another paragraph of the same article. A few citations point at a whole document, such as a code history note. The test proves that the words are in the cited article of the saved copy. It does not prove that the words support the answer; that is the job of the second reading in section 6.

The test runs when a batch is loaded and again at first-release approval; both refuse an answer that fails. When a person later corrects an answer by hand, the program test is not run again: the person reads the quotation against the text.

The database keeps the official address and the coding date with each answer. It does not keep the time of retrieval or a checksum of the text per answer; for batches 2 and 3 those are kept in the file list of the saved texts.

#### Recorded values: dates, amounts, thresholds

*Fields recorded beside an answer (codebook version 3)*

| Question | Field | Key in the data | Kind |
|---|---|---|---|
| Definition of AI | Term defined | term | text |
| Territorial scope | Reaches actors outside the jurisdiction | extraterritorial | text |
| Risk classification | Classes | tiers | list |
| Prohibited practices | Practices banned | practices | list |
| High-risk categories | Term used | term | text |
| High-risk categories | Areas listed | areas | list |
| Documentation and record-keeping | Retention periods | retention | list |
| Registration or filing | Deadline | deadline | text |
| Serious-incident reporting | Deadline | deadline | text |
| Serious-incident reporting | Reported to | recipient | text |
| Threshold for the most capable models | Compute | compute | text |
| Threshold for the most capable models | Revenue | revenue | text |
| Threshold for the most capable models | Users | users | text |
| Right to an explanation | Deadline | deadline | text |
| Redress | Private right of action | private_right_of_action | text |
| Enforcement authority | Authority | authority | text |
| Penalties | Highest amount | max_amount | number |
| Penalties | Lowest amount | min_amount | number |
| Penalties | Currency | currency | text |
| Penalties | Share of turnover (%) | turnover_percent | number |
| Penalties | Basis | basis | text |
| Penalties | Kind of sanction | type | text |
| Entry into force | Date | date | date |
| Application dates by provision | Dates | dates | list of dates |

- A field can be filled only if the codebook defines it for that question. Any other field is refused.
- Penalties. The highest amount is the highest figure stated anywhere in the text for any violation, including the breach of an order. The basis says which violation it belongs to. A share of turnover is recorded on its own. The currency is the one in the text.
- Lowest amount. This field is filled only where the text states a minimum. A fixed amount per day, or the ceiling of a lower tier, is not a minimum and goes in the basis. (Rule of 1 December 2026; see "Rules decided … not yet in the published codebook" in section 3.)
- Thresholds. Compute and revenue figures are recorded as written. A threshold in numbers of users goes in the users field, added in version 3.
- Dates. Entry into force holds one date. Application dates hold a list: each date with the part of the law it concerns.
- Retention periods are a list: each period with what it applies to.
- Statutory damages that a private person can recover are coded under redress, not under penalties.

*Basis:* quote-check.ts (segment, citedSpans, checkLawQuotes, norm); store.ts (cellProblems, importRelease, releaseQuoteProblems, updateCell: no quotation check on a manual correction); jobs/law-provisions-approve-first-release.ts; database constraints lpm_evidence_required, lpm_quote_has_article, lpm_note_required, lpm_quote_short; codebook.ts structured fields; docs/LAW-PROVISION-MATRIX.md §2 (116 of 152); the check was re-run on the three release files on 1 Dec 2026 (155 + 185 + 143 quotations, 0 problems).


---

## 6. How answers are checked

### In plain words

Each law goes through four steps before any answer can be shown.

Step 1. An AI model, Claude Fable 5.2, reads the official text and answers the 31 questions. It then goes over every answer a second time, against its quotation and against the answers for other laws.

Step 2. A program tests that every quotation sits inside the article it cites (section 5).

Step 3. A second, separate run of the same AI model answers the questions again from the saved text. Then the two sets of answers are compared, one by one. For most laws the second run gave its own answers before it saw the first ones. We call that a blind check, and we say below where the check was not blind.

Step 4. Where the two runs disagree, or the second run is unsure, the answer is held. aipolicy's lead settles the point with a written rule, and the rule goes into the codebook for all laws. Changed answers are checked again. Answers that are still in doubt wait for a person.

What "AI-checked" means here: two separate readings by the same AI model agreed, and a program confirmed the quotation. It does not mean that a person has reviewed the answer. The same model can make the same mistake twice. No lawyer and no native speaker has read each answer. This is why every answer shows its article, its words and its link.

### Full detail (expandable parts)

#### Results of the checks, batch by batch

*Checks of 1 December 2026*

| Batch | Size | Coder's second pass | Same value in the second run | After the first comparison | After rules and re-checks |
|---|---|---|---|---|---|
| 1 | 9 laws, 279 answers | 277 of 279 unchanged | 273 of 279 (97.8 %) | 270 confirmed, 9 held | 277 confirmed; 2 wait for a person |
| 2 | 11 instruments, 341 answers | 337 of 341 unchanged | 337 of 341 (98.8 %) | 335 confirmed, 6 held | 340 confirmed; 1 waits for a person |
| 3 | 10 instruments, 310 answers | 308 of 310 unchanged | 307 of 310 (99.0 %) | 304 confirmed, 6 held | 308 confirmed; 2 wait for a person |

"Same value" means the two runs chose the same one of the five values. "Confirmed" is stricter: the second run accepted the value, the article, the quotation and the recorded fields. An answer can have the same value and still be held, for example when an amount was put in the wrong field.

The second pass is by the same coder, so it shows consistency and nothing more.

Batch 1. The nine held answers were decided by the eight boundary sentences of codebook version 2. Eleven answers changed, and the second run confirmed all eleven. One other answer became doubtful under a new sentence. Five answers were later coded again under version 3 and re-checked.

Batch 2. After the comparison the lead decided the open points under codebook version 3. Fifty-seven answers changed, and the second run read each of them again.

Batch 3. After the first comparison, four laws that had not been checked blind went through a second, blind check (next part). Sixty-two answers changed in all. Fifty-nine changed after the first comparison: 58 were confirmed on a new reading and one waits for a person. Three more changed after the blind check, and all three were confirmed.

In all, 930 answers were coded and 925 stand confirmed by the second run. Five wait for a person. The counts in the last column for batch 3 are our own sum of the two check reports.

#### Where the second run was blind, and where it was not

- Batch 1. Blind for seven laws: Korea, Japan, China's Deep Synthesis Provisions, California, Colorado, Texas and Utah. The text was read in full in its original language and the 31 values were set before the first answers were opened. Not blind for China's Algorithmic Recommendation Provisions: the first answers were on screen while the text was read. For the EU AI Act the values were first set from the model's knowledge of the Regulation, and then every cited article was read again in the consolidated text; that text, about 390,000 characters, was not read from end to end.
- Batch 2. Blind for all eleven instruments, with limits. Parts of Korea's Decree were read by headings only. Long paragraphs of the Italian law were cut and the passages behind each answer read again. Of California's privacy regulations, the articles on risk assessments and on automated decision-making were read in full and most of the rest was not; every quotation was then checked against the published text. For the Council of Europe Convention the entry into force could not be checked, because the Treaty Office refused automated requests.
- Batch 3, first check. Blind for six laws: Illinois HB 3773, New York City Local Law 144, Washington HB 2225, California SB 1119, Illinois BIPA and Illinois SB 315 (reprinted sections of other acts were read in part or not at all). Not blind for the GDPR, Peru's Regulation, India's IT Rules amendment and the New York City rules.
- Batch 3, second check. Those four laws, 124 answers, were then coded blind by a further run, from the saved texts, before the release file was opened. The two runs chose the same value for 113 of 124 answers (91 %). In nine of the eleven differences the second run judged both values defensible under the codebook and kept the first. After three answers were changed and read again, 122 of the 124 stand confirmed and two wait for a person.

The blind check of four laws gave a lower rate (91 %) than the checks in which the second run could see the first answers or relied on memory (97.8 % to 99.0 %). The blind figure is the more cautious guide to how often two careful readings of a law choose the same value.

#### Answers that wait for a person

These answers are not approved under the first-release rule. They stay out of the matrix until a person decides them.

| Law | Question | Why it is held |
|---|---|---|
| Japan AI Promotion Act | Risk management | Two readings are possible under the rule on who is bound; the note gives both. |
| China Deep Synthesis Provisions | Conformity or prior assessment | "Present" or "Partly" under the version 2 sentence on assessments with no before-launch element. |
| Council of Europe Framework Convention | Entry into force | The status and the date could not be read from the Treaty Office. |
| New York City rules on automated employment decision tools | Entry into force | The notice read carries no effective date; the date recorded is the start of enforcement stated on the Department's page. |
| Peru, Regulation of the AI Law | Entry into force | The value is confirmed; the exact day rests on a count of 90 working days and is not proven. |

#### Who did what

- Coder: Claude Fable 5.2, an AI model, in two passes. The owner of aipolicy chose this model for the job on 1 December 2026.
- Program check: code written for the matrix (section 5).
- Second reading: separate runs of Claude Fable 5.2, set up as independent of the coder. Their reports state what each run read and what it did not.
- Rules for disputed points: decided by aipolicy's engineering lead and written into the codebook. The engineering lead is itself an AI system (Claude) working under the owner's decisions.
- People: a person approves every later change (section 7) and decides the answers that are held.

*Basis:* Check reports of 1 Dec 2026: fable-verify-matrix/report.md (also api/data/verification/2026-12-01/matrix-report-b1.md, matrix-cells.json, matrix-cells-b1-v3.json), fable-verify-matrix-b2/report.md (matrix-report-b2.md, matrix-cells-b2.json), fable-verify-matrix-b3/report.md, fable-verify-matrix-b3-blind/report.md; LEAD-DECISIONS-2026-12-01.md; release files (second_pass, method, changed_since_independent_check); docs/architecture/DECISIONS.md, 1 Dec 2026 (model choice; first-release approval delegated to the lead engineer, "an AI model, Claude").


---

## 7. Approval and updates

### In plain words

Nothing is shown without an approval recorded in the database. There are two kinds of approval.

First release of a law. When a law enters the matrix for the first time, an answer is approved on the AI check, and only if the check confirmed it. This follows a decision of aipolicy's owner of 1 December 2026. No person reads each answer at this stage. The approval is recorded under an account named "aipolicy first release — AI-checked", so the record always shows what kind of approval it was.

Every later change. After a law's first release, each new or changed answer is approved by a person at aipolicy, who reads it against the official text.

When a law's record changes in Law & Standards, for example through an amendment or a new date, the answers that may be affected are marked "under re-check". They stay visible with that mark until a person has read them against the text again.

An answer that is more than 365 days old is listed for a routine re-check by a person. Nothing changes by itself.

### Full detail (expandable parts)

#### The conditions for a first-release approval

A program approves an answer under the first-release rule only when all of these hold. Anything else stays in review for a person.

- The second run lists the answer as confirmed, with the same value.
- The answer is still exactly as it was loaded: nobody has changed it since.
- Its quotation passes the program test against the saved text.
- If the answer was changed after the second run first saw it, the second run has read it again.
- The law's first release is still open. It closes after the law's first approval run and cannot be reopened.
- The answer has never been published before, and it did not come in with a monthly update.

Note: The database itself enforces the last two points, and it refuses an answer that was changed after loading. The first-release account cannot sign in and can do nothing except this kind of approval. Each approval names the check results it rests on, and it can be reversed by a person in the admin.

#### What a person can do with an answer

- Approve it, after reading it against the official text.
- Reject it, with a reason.
- Correct it. The same evidence rules are applied, the version number of the answer goes up, and the change is written to its history. A published answer that is corrected stays published under the name of the person who corrected it.
- Unpublish it, with a reason, or reopen it.
- Confirm a re-check: "still correct".

Every change is kept in the history of the answer: who made it, when, which fields changed and how the answer stood. The history and the names of reviewers are not part of the public data.

#### What starts a re-check

| Change in the law's Law & Standards record | Answers marked |
|---|---|
| A date changes: in force, applicable, enforcement or end date | The two date answers: entry into force and application dates |
| The title, status, binding nature, adoption date, publication date, official address or gazette reference changes | Every answer of the law |
| The record is unpublished, merged or deleted | Every answer of the law |
| Another record is linked as one that amends, replaces, supersedes or updates the law (or the other way round) | Every answer of the law |

The mark is set by the database itself, with the reason. It changes no value and unpublishes nothing. A person clears it by reading the answer against the current text and either confirming or correcting it. When no marked answer is left for a law, the record's current fields become the new starting point.

The monthly update of Law & Standards is what finds amendments and new dates. The matrix has no separate collector.

#### The routine re-check after 365 days

The 365 days are counted from the coding date of a published answer. Such an answer is listed as "routine re-check due" for reviewers. It keeps its value and stays public. The matrix page does not show this listing; it shows the coding date on every answer.

#### What is public, and the off switch

The public page and the public data hold approved answers only, and only for laws whose Law & Standards record is public. Answers in review, rejected answers and unpublished answers are never sent. aipolicy can switch the public data of the matrix off as a whole; the page then says the matrix is not published.

*Basis:* docs/architecture/DECISIONS.md (1 Dec 2026: first-release approval delegated to the lead engineer); jobs/law-provisions-approve-first-release.ts; migration 363 (lpm_laws.first_release_open per law; lpm_cells_law_first_release_guard); migration 359; store.ts (decideCells, updateCell, STALE, publicCells, publicApiOn); migration 342 (lpm_record_changed, lpm_relationship_added, lpm_flag_recheck); codebook.ts STALE_AFTER_DAYS = 365.


---

## 8. How every figure is counted

### In plain words

Every number on the matrix page is a plain count of approved answers. There are no scores, no weights and no percentages.

An answer counts only if it is approved and its law's record is public. Answers that wait for a person, rejected answers and unpublished answers are left out of every figure. So are laws that have been coded but are not yet shown.

"Partly" is always counted as "Partly". It is never added to "Present", and never counted as half.

In Compare, a row "differs" when the laws you chose do not all have the same value for that question. Only the value is compared, not the article, the words or the amounts.

The figures are worked out from the live data each time. They can trail a new approval by up to five minutes.

### Full detail (expandable parts)

#### Each figure and its rule

| Figure | Where | How it is counted |
|---|---|---|
| Laws coded | Summary line | The number of laws that have a public Law & Standards record and at least one approved answer. |
| Provisions per law | Summary line | The number of questions in the current codebook: 31. It is not a count of the answers a law has. |
| Cells published | Summary line | The number of approved answers of the laws shown. The most it can be is laws × 31. It is lower when answers are still held or in review. |
| With a quotation | Summary line | The approved answers whose quotation field is not empty. That is every "Present" and "Partly" answer, plus the few "Not found" answers that quote words which rule something out. |
| Coded {from} to {to} | Summary line | The earliest and the latest coding date among the approved answers shown. |
| Codebook version | Summary line | The number of the current codebook. Some answers were coded under an earlier version; the download gives the version of each answer. |
| {n} under re-check | Summary line | The approved answers that carry the re-check mark. Shown only when there is at least one. |
| Counts per value | Public data (/meta, "by_value") | For each of the five values, the number of approved answers with that value. The five counts add up to "cells published". "Partly" is counted in its own class. |
| Counts per law | Public data ("cells_published") | The number of approved answers of that law, from 1 to 31. |
| {n} of {total} provisions differ | Compare laws | See "How Compare counts differences" below. |

#### How Compare counts differences

- You choose two to four laws. If you choose none, the first three laws in the page order are shown.
- For each question, the page takes the value of each chosen law. A question "differs" when these values are not all the same.
- "Present" against "Partly" is a difference. So is "Not found" against "Not applicable".
- Where a law has no approved answer for a question, the page treats that as its own value, "Not published". It differs from any real value, and two laws that both lack the answer are the same on that question. A difference can therefore come from an answer that is still held, and not from the laws themselves.
- Only the value is compared. Two laws that are both "Present" count as the same, even if their articles, amounts or dates are far apart.
- In "{n} of {total} provisions differ", the total is the number of questions in view: 31, or the number in the theme you picked.
- "Show differences only" hides the questions on which the chosen laws have the same value. It does not change the count.

#### What the totals leave out

- Answers awaiting review, including those held for a person (section 6).
- Rejected and unpublished answers.
- Laws that are coded but have no public Law & Standards record, or no approved answer yet.
- Empty places in the grid. An empty place is shown as "Not published"; it is not counted as "Not found".

Because held answers are left out, counts per value describe the approved answers, not the laws as a whole. A law with 29 approved answers shows 29, not 31.

Counts taken across laws mix AI-specific and general laws when both are shown. Penalty amounts and thresholds of a general law, such as the GDPR's, are not AI-law figures and should not be listed among them without saying so.

The matrix page and the public data do not give counts per question. Anyone can make them from the download by counting rows per question and value; the same rules apply.

#### The order of laws and questions

AI-specific laws come first, then general laws. Within each group, laws are ordered by their place in the batch they came in, and then by their key. Questions follow the codebook order, grouped by theme.

*Basis:* site/src/components/provisions/ProvisionMatrix.jsx (summary line: laws.length, provisions.length, all.length, all.filter(quote), under_recheck; differs = new Set(chosen.map(value ?? "none")).size > 1; compareRows; diffCount; default laws.slice(0, 3), max 4); routes/law-provisions.ts (/meta by_value, cells, cells_with_quote, cells_under_recheck; head: coded_from, coded_to, codebook_version = CURRENT; Cache-Control max-age=300); store.ts (publicLaws, publicCells: state = published AND record public; ORDER BY). Neither the page nor the public routes compute per-provision counts, and the public routes take no scope filter (store.ts supports one).


---

## 9. Limits

### In plain words

It is not legal advice. The matrix tells you what a text says. It cannot tell you what the law means for your case.

"Not found" means not found in this text on the coding date. Another law of the same place may cover the subject. So may a decree or a guidance paper that the matrix does not read.

Implementing rules are not coded, unless they are listed as a column of their own.

Translations are working translations. They are not official and no native speaker has checked them. The original words are always shown, and they are what counts.

The check is by an AI model, not by a person. Two runs of the same model can share a blind spot. A first-release answer has not been read by a lawyer.

The list of laws is a choice and is far from complete. The matrix does not show how a law is applied or enforced.

### Full detail (expandable parts)

#### More limits, in detail

- Coding date. Every answer is true for the text version named, as read on its coding date. A later amendment is picked up only when the law's record in Law & Standards changes, or at the routine re-check.
- Amendment checks. For some laws the search for later amendments could not be finished on the coding date; the law's note says so (section 4).
- Laws not yet in force. Several coded laws take effect later, for example on 1 January 2027. They are coded as adopted, and the text version says so.
- The quotation test works at the level of the article or section, not the paragraph, and it proves where the words are, not what they mean (section 5).
- Reading in full. For very long texts the second run did not read the whole text. It read the cited articles and the parts each answer relies on (section 6).
- One answer per law and question. A law that treats a subject in several ways still gets one value; the note carries the detail.
- Judgement. Some answers sit near the line between two values. The blind check of four laws chose the same value in 91 % of answers (section 6). Boundary sentences reduce such cases but cannot remove them.
- General laws. The GDPR and Illinois BIPA do not mention AI. Their answers apply to AI only where personal or biometric data are processed.
- Timing. The codebook, the three batches and all checks carry the date 1 December 2026. The method has not yet been through a cycle of monthly updates.
- No outside review. The method and the answers have not been reviewed by people outside aipolicy.

*Basis:* codebook.ts (VALUES.absent definition; CODEBOOKS notes); check reports (limits); release files (source notes); docs/codebooks/law-provision-matrix.md §9; CLAUDE.md content rules 1 and 3.


---

## 10. Versions, citing and downloads

### In plain words

You can download the whole matrix, or the laws you are comparing, as a CSV file. You can also read it as JSON. You do not need an account.

aipolicy's own work in the matrix — the values, the recorded fields, the notes and the codebook — may be reused under the CC BY 4.0 licence, with credit to aipolicy. The quoted words of a law stay under the terms of its official source.

When you cite an answer, give the law, the question, the coding date and the codebook version. The answer can change later, and these four things say exactly what you saw.

Each answer has its own version number. The codebook has version numbers too. A correction to an answer raises the answer's number; a change of meaning in the codebook makes a new codebook version.

### Full detail (expandable parts)

#### Files and addresses

| What | Address | Notes |
|---|---|---|
| CSV, all approved answers | /v1/law-provisions/matrix.csv | One row per answer. The first line is the notice "Information, not legal advice…"; the column names are on the second line. Add ?laws=, ?provisions= or ?theme= to narrow it. |
| JSON, the matrix | /v1/law-provisions/matrix | Laws, questions and answers, with the same filters. |
| JSON, summary | /v1/law-provisions/meta | Laws shown, counts per value, coding dates, codebook version. |
| JSON, codebook | /v1/law-provisions/codebook | Themes, values with their definitions, and the 31 questions with definitions and fields (current version). |
| JSON, one law | /v1/law-provisions/laws/{id}/provisions | By matrix key, Law & Standards record id or public key. |
| JSON, one question | /v1/law-provisions/provisions/{key} | One question across every law shown. |

CSV columns: law, law_title, jurisdiction, theme, provision, provision_label, value, articles, quote, quote_language, working_translation_not_official, structured_values, coder_note, source_url, text_version, coded_on, codebook_version, under_recheck.

In the data the values are written present, partial, absent, not_applicable and unclear. "partial" is shown as "Partly" and "absent" as "Not found".

The CSV is in UTF-8. A field that starts with =, +, - or @ is given a leading apostrophe, so that a spreadsheet does not run it as a formula.

The CSV gives the codebook version of each answer. The JSON gives the current codebook version once, at the top.

There is a limit of 240 requests in ten minutes per reader. Answers are cached for five minutes.

#### How to cite

The whole matrix: aipolicy (2026). AI Law Provision Matrix, codebook version 3. https://aipolicy.ai/ai-law-provisions/ (accessed [date]).

One answer: aipolicy (2026). AI Law Provision Matrix: [law], [question], coded on [coding date], codebook version [n], version [n] of the answer. https://aipolicy.ai/ai-law-provisions/ (accessed [date]).

For the wording of a law, cite the law itself. The matrix gives the article and the official address for that purpose.

#### Change log of the method and the data

| Date | Change |
|---|---|
| 1 December 2026 | Codebook version 1: 31 questions in six themes. |
| 1 December 2026 | Batch 1 coded: 9 laws, 279 answers. Second reading by a separate AI run. |
| 1 December 2026 | Codebook version 2: eight boundary sentences. Eleven answers of batch 1 changed and read again. |
| 1 December 2026 | Batch 2 coded: 11 instruments, 341 answers. Second reading, blind. |
| 1 December 2026 | Codebook version 3: two general rules, six boundary sentences, a users field. Five answers of batch 1 and 57 of batch 2 changed and read again. |
| 1 December 2026 | Batch 3 coded: 10 instruments, 310 answers, among them two general laws relevant to AI. Two second readings; 62 answers changed and read again. |
| 1 December 2026 | Rules on the lowest penalty amount, on measures against named practices and named content, on user-number thresholds and on general laws decided; to enter the codebook as a new version. |
| 1 December 2026 | This method page written. |

Each answer also shows its own version number and its coding date.

*Basis:* routes/law-provisions.ts (routes, CSV header and csv(), rate limit hit(…, 240, 10), Cache-Control); docs/architecture/DECISIONS.md (1 Dec 2026: open downloads without login); docs/codebooks/law-provision-matrix.md §8 (CC BY 4.0; quotations under the source's terms) and §10 (no catalogue citation template: the citation lines here are a new DRAFT proposal); codebook.ts CODEBOOKS; release files; CLAUDE.md rule 7.

---

## Appendix A — Where the code, the data and the documents disagree (for the owner and the engineers)

Found while writing this page. The page text follows the **code and the release files**; none of these points is papered over in it.

| # | Point | What the code or data does | What a document or brief says | Effect on the method page |
|---|---|---|---|---|
| A1 | Codebook "version 3.1" | `codebook.ts` has versions 1, 2 and 3 only. `GET /v1/law-provisions/codebook` serves version 3. | `LEAD-DECISIONS-2026-12-01.md`, `release-1-2-v31-patch.json` and the batch-3 reports speak of "codebook v3.1" (lowest penalty amount only for a statutory minimum; user-number threshold = partly; practice vs output-content split; general-law convention). Release 3 was coded under these rules but is stamped `codebook_version: 3`. | Section 3 lists them as "rules decided on 1 December 2026 that are not yet in the published codebook". A new codebook version is needed before the page can call them codebook rules. |
| A2 | Two lead decisions not carried out in the files | `release-2.json` still has China Anthropomorphic AI `systemic_risk_threshold` = present, and California SB 942 `penalties.min_amount` = 5000. The patch file lists both as "open questions". | `LEAD-DECISIONS-2026-12-01.md` (written two minutes after the patch) decides both: threshold → partly; remove `min_amount`. | Stated in the note of section 3. |
| A3 | General laws "filterable" | `store.ts` (`publicLaws`, `publicCells`) accepts a `scope_type` filter, and general laws are sorted last. The public routes do not read a `scope_type` query, `lawOut` does not return `scope_type`, the CSV has no such column, and the page has no filter, divider or "General law" line. | The batch-3 requirements R2–R4 and the brief for this page ("general laws filterable"). | The page says only that AI-specific laws are listed first. Wording for the filter is kept under `whenBuilt` and must stay hidden until it operates. Until then a GDPR penalty can appear beside AI-law penalties without a label (R4). |
| A4 | Per-law first release and `scope_type` in the decisions file | Migration 363 makes the first release per law and adds `scope_type`, citing "lead decisions of 1 Dec 2026" and "docs/LAW-PROVISION-MATRIX.md, release 3 R1–R7". | `docs/architecture/DECISIONS.md` has no entry for either; `docs/LAW-PROVISION-MATRIX.md` has no release 2 or release 3 section and no R1–R7, and its §4a still describes one first release for the whole matrix (`aip_targets.first_release_open`). Its §1 is headed "Codebook (version 2)". | Section 7 follows migration 363. The two documents need updating. |
| A5 | "Approved by a person" | The first-release account is of kind `ai_check`, not a person. | Comments in `store.ts` and `routes/law-provisions.ts` ("only cells a person approved"), the constraint name `lpm_published_by_a_person`, and the page string `states.empty` ("Cells appear here once a person has approved them"). | Section 7 says plainly that no person reads each answer at first release. `states.empty` should be reworded. |
| A6 | Who approves the first release | DECISIONS: "the lead engineer (an AI model, Claude)". | The current page text (`method.items[2]`) says "approved for publication by aipolicy's lead engineer" without saying that the lead is an AI system. | Sections 6 and 7 say so. **Owner to confirm this wording.** |
| A7 | "Differ" in Compare | A law with no published answer for a question counts as the value "none", so it differs from any law that has one. | `compare.diffNote`: "{n} of {total} provisions differ between the laws chosen." | Section 8 explains it. Consider not counting, or marking, rows where an answer is missing. |
| A8 | Counts per law and per provision | Only `/meta.by_value` (all laws together) and `cells_published` per law exist. Nothing computes counts per value per law, or per provision. `summary.provisions` ("provisions per law") is the size of the codebook, not a count of a law's answers. | The brief for this page asks for "counts per value, per law, per provision". | Section 8 defines only what exists and says that per-question counts are not given. |
| A9 | Codebook version of an answer | The CSV has `codebook_version` per row. The JSON `cellOut` does not; the JSON head gives the current version (3) although most batch-1 answers are under version 2. | — | Said in section 10. Suggest adding the field to `cellOut`. |
| A10 | Order of laws | `position` is (index + 1) × 10 inside each release file, so laws of different batches share positions and are then sorted by key: batches interleave. | "in the order loaded" would be the natural reading. | Section 8 describes the real order. |
| A11 | Routine re-check after 365 days | Staleness is `coded_on` older than 365 days. "Re-checked: still correct" clears the re-check mark but does not change `coded_on`, so a confirmed answer stays listed as due. | `docs/LAW-PROVISION-MATRIX.md` §6. | Section 7 says the days are counted from the coding date. Engineers may want a "last re-checked" date. |
| A12 | Quotation test on manual corrections | `updateCell` applies the evidence rules but not the article-span test. | — | Said in section 5. |
| A13 | Check files of batch 3 | The two batch-3 check reports and their cell files are only in the session scratchpad. `api/data/verification/2026-12-01/` and the data-release manifest hold batches 1 and 2 only. | The first-release approval needs a check file per batch. | The figures of section 6 for batch 3 rest on files that are not yet in the repository. Copy them in before approval. |
| A14 | GDPR hold | — | The first batch-3 check says "Hold the law" until a person confirms that no amending act is in force. The coder's source note records a database search with no amending act; the blind check did not look at amendment status. | Not stated as a hold on the page. **Owner or lead to decide** whether the GDPR column waits for a person. |
| A15 | Stale wording in the pack and on the page | — | `WORDING-PACK-PROVISIONS.md` §2 ("codebook version 2"), §4 (nine law names), §5 (279 cells) and `method.limits` ("nine instruments in this first batch; implementing rules are not coded") describe batch 1 only. Three implementing instruments are now coded. `docs/codebooks/law-provision-matrix.md` lacks `scope_type` and `first_release_open` and says "nine laws". | The method page uses the current facts. The older strings need a pass. |
| A16 | "Source fetched" | The second runs read the **saved** official texts, and in places relied on the model's memory of a law (EU AI Act, GDPR, India, New York City rules in the first batch-3 check). | DECISIONS: an independent check "against the official source (source fetched, quotation found word for word, date and facts confirmed)". | Section 6 states exactly what each run read. |
| A17 | `/meta` `method` string | — | "every cell was coded again by an independent AI check" does not say that it is the same model, and "only cells on which both agreed were approved" leaves out the program conditions. | Suggest aligning it with section 6 (DRAFT, not changed here). |

## Appendix B — Points for the owner's approval

1. **Naming the AI lead (A6).** Sections 6 and 7 say that the engineering lead is an AI system and that no person reads each answer at first release. This is the honest reading of the decision of 1 Dec 2026; confirm the words.
2. **The blind agreement rate.** Section 6 gives 91 % (113 of 124) beside the 97.8–99.0 % of the other checks and calls it the more cautious guide. Confirm that it is shown in the plain-language detail.
3. **The list of 30 instruments** is what has been coded, not what is published. The page should read the laws shown from the live data and use this file for the text versions. Confirm that coded-but-not-shown laws may be listed.
4. **Citation lines** (section 10) are new; no catalogue citation template exists for the matrix yet. No DOI is claimed.
5. **Licence line.** CC BY 4.0 for aipolicy's coding is taken from `docs/codebooks/law-provision-matrix.md` §8.
6. **"Words used on this page"**: the page says "answer" and "question" in plain text and gives "cell" and "provision" as the terms used in the data and on the matrix page.
7. **A Changelog entry** is due when the page is published (CLAUDE.md rule 7), and `method.items` on the matrix page should link here.

## Appendix C — Reading level of the plain-language text

Flesch–Kincaid grade, estimated by program (syllables counted with a hyphenation dictionary, which tends to read a little low; the readability library used elsewhere could not load its word list in this session).

| Section | Words | Estimated grade |
|---|---|---|
| Lede | 44 | 5.7 |
| 1. What the matrix is, and what it is not | 141 | 3.8 |
| 2. Which laws are included, and why | 225 | 4.3 |
| 3. The 31 questions | 175 | 4.5 |
| 4. How a law is read | 166 | 4.7 |
| 5. Evidence for each answer | 147 | 4.7 |
| 6. How answers are checked | 239 | 3.8 |
| 7. Approval and updates | 182 | 5.6 |
| 8. How every figure is counted | 137 | 4.7 |
| 9. Limits | 157 | 3.4 |
| 10. Versions, citing and downloads | 139 | 5.5 |

The expandable parts are technical by design and are not held to grade 9.
