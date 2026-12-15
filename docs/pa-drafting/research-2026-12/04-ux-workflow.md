# 04 UX / workflow research (compiled 2026-12-14)

## 1. Workflow and burden
- AMA 2025 physician PA survey, https://www.ama-assn.org/press-center/ama-press-releases/ama-survey-prior-authorization-reform-pledge-falls-short-physicians (page dated 2026-05-13). ~40 PAs/physician/week; ~13 h physician+staff time/week; 40% employ staff dedicated only to PA; 32% say often/always denied; 79% say patients abandon treatment.
- AAFP techniques, https://www.aafp.org/practice-operations/administrative-simplification/prior-authorization/techniques-prior-auth (fetched 2026-12-14). "Designate one or more dedicated staff to submit prior authorizations." Recommends prepopulated forms w/ insurer codes+diagnoses, EHR alerts from master lists, log appeals + decision deadlines, peer-to-peer escalation.
- AAFP 2023 FPM guide: ~2 days/week (14 h) on PA, https://www.aafp.org/fpm/2023/1100/prior-authorization (members-only; per search snippet). AAFP 2021 "cheat sheet" so staff quickly recognize/assemble required clinical info: https://www.aafp.org/about/news/20210916papracthack
- NCPDP reject 75 = "Pre-authorization Required"; pharmacy tells prescriber to start PA via ePA or fax. CMS reject-code tool https://www.cms.gov/files/document/medicare-glp-1-bridge-pharmacy-reject-code-reference-tool.pdf ; Prime Therapeutics https://web.primetherapeutics.com/provider/external/commercial/common/src/en-us/pa_auth.html . Medi-Cal Rx: with evidence of approved PA/prior paid claim, resubmit claim instead of new PA (https://medi-calrx.dhcs.ca.gov/cms/medicalrx/static-assets/documents/provider/bulletins/2022.01_A_Reject_Code_75_PA_Required.pdf). Optum Part D: PA created in CoverMyMeds, prescriber gets a PA request key (https://business.optum.com/content/business/en/pharmacy-services/electronic-prior-authorization).
- GAP: could not verify exact MA-to-physician handoff mechanics or r/medicine threads via search; treat as inference (staff assembles, prescriber signs/attests).

## 2. AI letters
- arXiv 2603.29366 (fetched 2026-12-14): GPT-4o/Claude Sonnet 4.5/Gemini on 45 synthetic scenarios, 135 letters. Clinical content strong (>97% rubric) but admin elements missing: CPT/HCPCS, authorization duration, place of service, follow-up plan. "keep physician review in the loop"; deterministic admin layer; supply payer criteria explicitly. Single preprint, synthetic cases, only 5 letters hand-reviewed.
- Vendor claims (70-75% success) unverified: https://intuitionlabs.ai/articles/ai-prior-authorization-appeals-templates
- Consumer LLMs not covered by HIPAA BAA (same source) -> a no-server tool is a selling point.
- Epic SmartPhrase: personal SmartPhrases easy; shared SmartText goes through governance. https://textexpander.com/blog/smartphrase-vs-smarttext ; LMN templates: https://www.aap.org/en/practice-management/practice-policy-tools-and-templates/sample-letter-templates/

## 3. Tools in market
- ePA reality: TechTarget (RTI-linked analysis) says nearly half of clinicians saw no change in phone/fax volume with ePA: https://www.techtarget.com/searchhealthit/news/366579083/Understanding-Electronic-Prior-Authorization-EHR-Integrations . CoverMyMeds: channel choice is "reactive" (fax/phone/ePA): https://www.covermymeds.health/articles/provider-insights/fax-phone-and-epa-why-do-care-teams-balance-all-three . Surescripts claims ~10 min saved/PA (vendor claim). Capterra reviewers praise saving calls/faxes: https://www.capterra.com/p/154792/CoverMyMeds-Platform/reviews/
- Doximity GPT: free for verified physicians, PA/appeal templates, https://blog.doximity.com/articles/4-doximity-gpt-prompts-to-simplify-your-administrative-workload ; PayerProof (Dec 2026) checks notes against payer policy and suggests details to add: https://www.healthcaredive.com/news/doximity-unveils-prior-authorization-feature-for-ai-scribing-tool/876822/ . Lesson: criteria-check-before-letter is where the market is moving.
- Not verified (no useful search hits): Cohere, Infinitus, Develop Health, Tandem, Silna, Glass, OpenEvidence UX details.

## 4. What makes a request credible
- Healio, allergist tips 2025-03-28, https://www.healio.com/news/allergy-asthma/20250328/all-of-us-are-facing-this-burden-tips-to-alleviate-prior-authorization-struggles : "do not submit a prior authorization you know will fail"; build a per-drug template per payer and fill blanks; use correct diagnosis code; verify insurance info and name match.
- AMA 5 tips, https://ama-assn.org/practice-management/sustainability/5-tips-minimize-prior-authorization-delays : check PA need first; uniform chart-documentation protocol; track submissions; appeal should be "organized, concise and well-articulated".
- Patient Advocate Foundation LMN guide: review previous treatments tried and results; restate the prescription and consequence of denial. https://www.patientadvocate.org/wp-content/uploads/Migraine-For-Physicians.pdf
- GAP: no source found that quantifies "AI-sounding" distrust; recommendation is inference from arXiv gaps (missing codes/duration/site) + CLAUDE.md prose rules.

## 5. Form UX
- NN/g accelerators, https://www.nngroup.com/articles/ui-accelerators/ : accelerators are "additional, alternate ways"; keep copy/paste standard; confirm action succeeded + undo.
- NN/g progressive disclosure, https://www.nngroup.com/articles/progressive-disclosure/ : improves learnability, efficiency, error rate; must make path to level 2 obvious.
- GOV.UK dates pattern, https://design-system.service.gov.uk/patterns/dates : allow approximate dates ("December 2017"); never make a calendar the only input; typed date entry.
- OWASP query-string exposure, https://owasp.org/www-community/vulnerabilities/Information_exposure_through_query_strings_in_url : URL params leak via referer, logs, history, cache. HTTPS does not fix it. CWE-598 https://cwe.mitre.org/data/definitions/598
- Not found: USWDS-specific citations; autosave and plain-text export have no authoritative citation (inference).

# UX RECOMMENDATIONS (ranked)
1. Criteria-first checklist before the letter: show payer criteria as tickable items; unticked ones surface as "criterion not met - will likely deny". Source: Healio ("do not submit... you know will fail"); Doximity PayerProof; arXiv recommendation 4.
2. Prior-drug trial picker with presets: drug name typeahead (from the payer's step list), dose, start/stop as month-year, outcome chips (failed/intolerant/contraindicated/inadequate response), one row each, "add another" with Enter. Source: Healio per-drug fill-the-blanks; PAF "previous treatments tried and results".
3. Approximate-date entry: accept "3/2025", "Mar 25", "~6 mo", typed only, no calendar-only widget. Source: GOV.UK dates pattern.
4. Plain-text export first-class: "Copy as EHR text" (no markdown, fixed-width safe, SmartPhrase-friendly with *** blanks for unknowns) beside Copy rich / Print / PDF. Source: Epic SmartPhrase workflow (TextExpander/AAP templates); AAFP prepopulated forms.
5. Deterministic admin block always present: CPT/HCPCS or NDC, qty/days supply, requested approval duration, place of service, follow-up plan, prescriber NPI. Source: arXiv 2603.29366 (these are what drafts omit).
6. Blank-field honesty: unfilled fields render as visible "[ENTER: ...]" and block "ready" state; never invent clinical facts. Source: arXiv hallucination caveat; keep physician in loop.
7. Entry-order that matches the chart/pharmacy message: first field "Pharmacy reject / denial text (optional)", with chips "75 PA required", "step therapy", "non-formulary"; chooses request vs appeal letter. Source: CMS/Prime reject-75 docs.
8. Two-role handoff: "Ready for signature" view (one page, summary of what was asserted + highlighted items physician must confirm) and a shareable local file (download/import JSON) so MA prepares and doctor reviews on another device without server. Source: AAFP dedicated-staff model; AMA 40% dedicated staff. (handoff mechanics inferred)
9. Keyboard-first: Tab order = chart order, Enter adds row, "/" focuses drug search, Ctrl/Cmd+Enter copies the letter, shortcuts shown right-aligned and optional. Source: NN/g accelerators.
10. Autosave to localStorage with explicit "Clear patient data" and auto-expire (e.g. 24 h); never PHI in URL/query/hash/analytics. Source: OWASP/CWE-598; AMA ~40 PAs/wk implies interruption/resume (inference).
11. Smart defaults remembered per clinician (not per patient): prescriber name/NPI/practice/fax, signature block, preferred letter tone; stored locally. Source: AAFP prepopulated forms.
12. Fax cover sheet + attachments checklist (labs, notes, chart-note dates, imaging) printed as page 1; payer fax number from the guide. Source: AMA tip 3 (fax still a channel); CoverMyMeds fax/phone/ePA. 
13. Tracking stub: print/export a "follow-up on [date]" line and payer decision deadline; optional .ics download. Source: AAFP "keep track of appeals and how long until decision"; AMA tip 4.
14. Plain, specific letter voice: short declaratives, numbers and dates not adjectives, no "I am writing to humbly request"; lead with ask + criteria mapping table ("Criterion -> Evidence -> Date"). Source: PAF LMN guide; AMA "organized, concise"; project DESIGN.md prose rules.
15. Peer-to-peer one-pager: a 5-line talking-points card generated from the same fields, shown when denied. Source: AAFP/AMA/Healio all recommend peer-to-peer.
16. Accessible, mobile-ready: labelled inputs, visible focus, 44px targets, no color-only status; print stylesheet forces single page. Source: project CLAUDE.md; GOV.UK pattern of not relying on JS-only widgets.
