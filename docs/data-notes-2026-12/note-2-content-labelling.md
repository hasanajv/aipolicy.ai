<!-- DRAFT for the owner. Not published. Wording DRAFT. Every tagged statement [B1]…[B9] maps to matrix cells in notes-sources.json. -->

# How 20 AI laws treat AI-generated content labelling

**aipolicy data note 2 · DRAFT · texts as in force on 1 December 2026**

**The question.** Must AI-generated or AI-altered content be marked as such? We read 20 legal instruments, clause by clause, for one provision.

**The short answer.** Nine of the 20 contain a duty to label. Two more name labelling only as something the State should provide for. Nine contain no such duty. [B2]

## What we counted

The AI Law Provision Matrix codes each instrument against the same list of provisions. This note uses one: "a duty to label, watermark or otherwise mark content as generated or altered by AI, including deepfake disclosure". [B1] The 20 instruments are statutes, regulations, administrative measures, a decree and a treaty; "laws" in the title is shorthand.

![Figure 1. Labelling of AI-generated content in 20 legal instruments](charts/note2-fig1-matrix.svg)

*Figure 1. One row per instrument, with the article cited.*

<details><summary>Table alternative: Figure 1, all 20 instruments</summary>

| Jurisdiction | Instrument | Coded value | Article cited | Matrix cell |
|---|---|---|---|---|
| China | China Deep Synthesis Provisions | Labelling duty found | Articles 16, 17 | `cn-deep-synthesis/content_labelling` (release-1) |
| China | China Algorithmic Recommendation Provisions | Labelling duty found | Article 9(1) | `cn-algorithm-recommendation/content_labelling` (release-1) |
| China | China Interim Measures for Generative AI Services | Labelling duty found | Article 12 | `cn-genai-measures/content_labelling` (release-2) |
| China | China AI Content Labelling Measures | Labelling duty found | Articles 4, 5, 6 | `cn-ai-labelling-measures/content_labelling` (release-2) |
| China | China Interim Measures for Anthropomorphic AI Interaction Services | Labelling duty found | Article 18(1) | `cn-anthropomorphic-ai/content_labelling` (release-2) |
| Republic of Korea | Korea AI Basic Act | Labelling duty found | Article 31(2), (3) | `kr-ai-basic-act/content_labelling` (release-1) |
| Republic of Korea | Korea AI Basic Act Enforcement Decree | Labelling duty found | Article 23(2), (3) | `kr-ai-basic-act-decree/content_labelling` (release-2) |
| European Union | EU AI Act | Labelling duty found | Article 50(2), (4); Article 111(4) | `eu-ai-act/content_labelling` (release-1) |
| United States (state laws and rules) | California SB 53 | Not found in the text | — | `us-ca-sb53/content_labelling` (release-1) |
| United States (state laws and rules) | Colorado SB 26-189 | Not found in the text | — | `us-co-sb26-189/content_labelling` (release-1) |
| United States (state laws and rules) | Texas TRAIGA (HB 149) | Not found in the text | — | `us-tx-hb149/content_labelling` (release-1) |
| United States (state laws and rules) | Utah AI Policy Act | Not found in the text | — | `us-ut-aipa/content_labelling` (release-1) |
| United States (state laws and rules) | California SB 243 (companion chatbots) | Not found in the text | — | `us-ca-sb243/content_labelling` (release-2) |
| United States (state laws and rules) | California AI Transparency Act (SB 942) | Labelling duty found | Bus. & Prof. Code § 22757.3(a) | `us-ca-sb942/content_labelling` (release-2) |
| United States (state laws and rules) | California CCPA regulations (ADMT, risk assessments, cybersecurity audits) | Not found in the text | — | `us-ca-ccpa-admt/content_labelling` (release-2) |
| United States (state laws and rules) | New York RAISE Act | Not found in the text | — | `us-ny-raise/content_labelling` (release-2) |
| Council of Europe (treaty) | Council of Europe Framework Convention on AI (CETS 225) | Partly: binds the State only, no labelling rule | Article 8 | `coe-ai-convention/content_labelling` (release-2) |
| Taiwan | Taiwan AI Basic Act | Partly: binds the State only, no labelling rule | Article 4(5) | `tw-ai-basic-act/content_labelling` (release-2) |
| Italy | Italy Law 132/2025 on AI | Not found in the text | — | `it-l132-2025/content_labelling` (release-2) |
| Japan | Japan AI Promotion Act | Not found in the text | — | `jp-ai-promotion/content_labelling` (release-1) |

</details>

## Where the duties are

![Figure 2. Instruments coded, by jurisdiction](charts/note2-fig2-by-jurisdiction.svg)

*Figure 2. One mark per instrument coded.*

<details><summary>Table alternative: Figure 2, counts by jurisdiction</summary>

| Jurisdiction | Instruments coded | Labelling duty found | Partly (State only) | Not found |
|---|---|---|---|---|
| China | 5 | 5 | 0 | 0 |
| Republic of Korea | 2 | 2 | 0 | 0 |
| European Union | 1 | 1 | 0 | 0 |
| United States (state laws and rules) | 8 | 1 | 0 | 7 |
| Council of Europe (treaty) | 1 | 0 | 1 | 0 |
| Taiwan | 1 | 0 | 1 | 0 |
| Italy | 1 | 0 | 0 | 1 |
| Japan | 1 | 0 | 0 | 1 |
| **Total** | **20** | **9** | **2** | **9** |

</details>

All five Chinese instruments contain a labelling duty, as do both Korean texts and the EU AI Act. Of the eight US state texts, one does: California's AI Transparency Act. The laws coded for Italy and Japan contain none. [B3]

Two instruments are coded "partly". The Council of Europe Framework Convention requires transparency requirements "including with regard to the identification of content generated by artificial intelligence systems" (Article 8). Taiwan's AI Basic Act states as a principle that "AI outputs should be appropriately disclosed or marked" (Article 4(5), working translation). Both bind the State, not operators, and set no labelling rule. [B4] [B5]

## What the duties say

The nine duties differ in who must act and what kind of mark is required:

- **EU AI Act, Article 50(2).** Providers "shall ensure that the outputs of the AI system are marked in a machine-readable format and detectable as artificially generated or manipulated." Deployers must also disclose deep fakes (Article 50(4)). [B4] [B7]
- **Korea AI Basic Act, Article 31(2).** An AI business operator "shall indicate that the output was generated by generative AI" (working translation). The Enforcement Decree allows a human-perceivable or machine-readable mark; with the latter, users must also be told at least once (Article 23). [B4] [B7]
- **China Deep Synthesis Provisions, Article 16.** Providers "shall use technical measures to add a mark that does not affect use" to generated or edited content (working translation). Article 17 adds a conspicuous label where the public might be confused. [B4] [B7]
- **China AI Content Labelling Measures, Articles 4 to 6.** Two kinds of label: explicit ones users can perceive, and implicit ones "in the file metadata". [B4] [B7]
- **California AI Transparency Act, § 22757.3(a).** "To the extent it is technically feasible, a covered provider shall include a latent disclosure" in image, video or audio content. Text output is not covered. [B4] [B7]

The other three Chinese instruments state or restate the duty and point to those rules for how to label. [B7] All eleven quotations are in the annex.

Two "not found" texts deal with nearby matters. Italy's Law 132/2025 criminalises spreading deceptive AI-altered content: a ban, not a label. California's SB 243 requires notices about the interaction with a chatbot, not about the content. [B8]

## When the duties apply

![Figure 3. Dates from which the nine labelling duties apply](charts/note2-fig3-applies-from.svg)

*Figure 3. One dot per instrument.*

<details><summary>Table alternative: Figure 3, application dates</summary>

| Instrument | Labelling duty applies from | Basis |
|---|---|---|
| China Algorithmic Recommendation Provisions | 1 March 2022 | cn-algorithm-recommendation/entry_into_force |
| China Deep Synthesis Provisions | 10 January 2023 | cn-deep-synthesis/entry_into_force |
| China Interim Measures for Generative AI Services | 15 August 2023 | provmatrix-b2/timeline.json |
| China AI Content Labelling Measures | 1 September 2025 | provmatrix-b2/timeline.json |
| Korea AI Basic Act | 22 January 2026 | kr-ai-basic-act/entry_into_force |
| Korea AI Basic Act Enforcement Decree | 22 January 2026 | provmatrix-b2/timeline.json |
| China Interim Measures for Anthropomorphic AI Interaction Services | 15 July 2026 | provmatrix-b2/timeline.json |
| California AI Transparency Act (SB 942) | 2 August 2026 | provmatrix-b2/timeline.json |
| EU AI Act | 2 August 2026; 2 December 2026 for systems already on the market before 2 August 2026 | eu-ai-act/application_dates |

</details>

The earliest of the nine duties applies from 1 March 2022 (China's Algorithmic Recommendation Provisions). Five began to apply in 2026: the Korean Act and Decree on 22 January, China's Anthropomorphic AI measures on 15 July, and the EU AI Act and California's Act on 2 August. Under the EU AI Act, systems already on the market before 2 August 2026 must comply by 2 December 2026 (Article 111(4)). [B6]

## Method

- **Data.** AI Law Provision Matrix, releases 1 (9 instruments) and 2 (11), provision "Labelling of AI-generated content". [B1]
- **Coding.** An AI model (Claude Fable 5.2) coded each cell from the official text, with article and quotation. A program checked that every quotation occurs word for word inside the cited article.
- **Independent check.** An independent run of the model recoded every cell against the saved texts. All 20 labelling cells were confirmed: same value, article correct, quotation supports it. [B1]
- **Dates.** From the Matrix's confirmed entry-into-force and application-date cells and its provision timeline. [B6]
- **Traceability.** Each tagged statement maps to matrix cells in `notes-sources.json`; figures are built by `work/build.py`.

## Limits

- **"Not found" describes one text.** Another instrument of the same jurisdiction may contain a labelling rule. No US federal text is coded.
- **Twenty is a selection,** not a sample of the world's AI law. Shares should not be generalised.
- **Presence, not strength.** We code whether a duty exists, not its reach, enforcement or effect.
- **Translations.** Korean and Chinese texts were coded in the original. English renderings are aipolicy working translations, not official, not yet read by a native-speaker reviewer.
- **Checked by an AI model,** not yet by a person.
- **Treaty status.** The entry into force of the Council of Europe Convention is not verified, so no date is shown for it. [B9]

## Annex: the articles, quoted

| Instrument | Article | Quotation (original) | aipolicy working translation (not official) |
|---|---|---|---|
| EU AI Act | Article 50(2), (4); Article 111(4) | “shall ensure that the outputs of the AI system are marked in a machine-readable format and detectable as artificially generated or manipulated.” | — (original is English) |
| Korea AI Basic Act | Article 31(2), (3) | “인공지능사업자는 생성형 인공지능 또는 이를 이용한 제품 또는 서비스를 제공하는 경우 그 결과물이 생성형 인공지능에 의하여 생성되었다는 사실을 표시하여야 한다.” | “An AI business operator that provides generative AI, or a product or service using it, shall indicate that the output was generated by generative AI.” |
| Korea AI Basic Act Enforcement Decree | Article 23(2), (3) | “기계가 판독할 수 있는 방법. 이 경우 그 결과물이 생성형 인공지능에 의하여 생성되었다는 사실을 1회 이상 안내 문구ㆍ음성 등으로 제공해야 한다.” | “A machine-readable method. In this case, the fact that the output was generated by generative AI must be provided at least once by a notice text, voice or the like.” |
| China Algorithmic Recommendation Provisions | Article 9(1) | “发现未作显著标识的算法生成合成信息的，应当作出显著标识后，方可继续传输。” | “Where algorithm-generated synthetic information without a conspicuous label is found, it may be transmitted further only after a conspicuous label has been added.” |
| China Deep Synthesis Provisions | Articles 16, 17 | “深度合成服务提供者对使用其服务生成或者编辑的信息内容，应当采取技术措施添加不影响用户使用的标识，并依照法律、行政法规和国家有关规定保存日志信息。” | “Providers shall use technical measures to add a mark that does not affect use to content generated or edited with their services, and keep log information as required by laws, administrative regulations and state rules.” |
| China Interim Measures for Generative AI Services | Article 12 | “提供者应当按照《互联网信息服务深度合成管理规定》对图片、视频等生成内容进行标识。” | “Providers shall label generated content such as images and video in accordance with the Provisions on the Administration of Deep Synthesis Internet Information Services.” |
| China AI Content Labelling Measures | Articles 4, 5, 6 | “服务提供者应当按照《互联网信息服务深度合成管理规定》第十六条的规定，在生成合成内容的文件元数据中添加隐式标识，隐式标识包含生成合成内容属性信息、服务提供者名称或者编码、内容编号等制作要素信息。” | “Service providers shall, in accordance with Article 16 of the Deep Synthesis Provisions, add an implicit label in the file metadata of generated or synthetic content; the implicit label contains production information such as the attributes of the content, the name or code of the service provider and the content number.” |
| China Interim Measures for Anthropomorphic AI Interaction Services | Article 18(1) | “拟人化互动服务提供者应当履行人工智能生成合成内容标识义务” | “Providers of anthropomorphic interaction services shall fulfil the obligation to label AI-generated synthetic content” |
| California AI Transparency Act (SB 942) | Bus. & Prof. Code § 22757.3(a) | “To the extent it is technically feasible, a covered provider shall include a latent disclosure that meets all of the following criteria in any image, video, or audio content, or content that is any combination thereof, created or altered, except by minor modification, by the covered provider’s GenAI system:” | — (original is English) |
| Council of Europe Framework Convention on AI (CETS 225) — coded “partly” | Article 8 | “including with regard to the identification of content generated by artificial intelligence systems.” | — (original is English) |
| Taiwan AI Basic Act — coded “partly” | Article 4(5) | “人工智慧之產出應做適當資訊揭露或標記” | “AI outputs should be appropriately disclosed or marked” |

---

**Cite as:** AIPolicy (2026). *How 20 AI laws treat AI-generated content labelling.* aipolicy data note 2, DRAFT of 1 December 2026. Data: aipolicy AI Law Provision Matrix, releases 1 and 2 (codebook version 3), texts as in force on 1 December 2026. Information, not legal advice. Counts and comparisons only; not a score or ranking of any jurisdiction.
