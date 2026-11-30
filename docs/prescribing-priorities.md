# Repeatable prescribing priorities

Requested 2026-11-28. This work ranks demand before expanding the formulary. It does not
infer payer coverage or authorize a therapeutic substitution.

## Approach

1. Hand-maintained lists are quick but cannot detect upstream changes.
2. Public microdata plus reviewed mappings take more setup but can be replayed and checked.
3. Immediate guide expansion serves users sooner but risks prioritizing the wrong gaps.

Use approach 2, then burn down the gaps it identifies. Keep the existing static React app,
dependencies, formulary schema and editorial rules. No changes to patient-facing recommendations
follow from a ranking alone.

## Contract and acceptance criteria

- **National prescriptions:** AHRQ MEPS 2024 HC-254A. Sum full-year person weights once per
  purchased prescription event by the supplied Multum generic name. Preserve combinations.
  Report estimates, sample event counts and excluded unknown/supply rows. These are filled or
  obtained prescriptions, not orders, unique patients or a census. No claims of statistically
  significant differences between adjacent ranks.
- **Conditions:** MEPS 2024 HC-255, unique persons per reported three-character ICD-10 category
  with treatment during 2024, weighted once per person/category. Link actual prescription
  events through HC-254I; deduplicate repeated condition links. This is treated prevalence
  among reported categories, not prevalence of every disease in the population. Linked drugs
  describe observed use, not treatment recommendations.
- **States:** CMS Medicare Part D 2024 Geography and Drug. Aggregate brand rows by the complete
  generic name, then rank claims within each jurisdiction. Do not add national rows to state
  rows. Clearly distinguish states with no guides, a mentioned drug, and missing mentions.
  A mention is not a verified coverage finding. Exclude illustrative cells and reference picks
  in no-covered-agent cells. Match individual product labels, never concatenated state text.
- **Substitution research queue:** rank FDA-matched candidate brands by source-brand claims.
  Separate same-ingredient generic candidates from therapeutic alternatives and device/form
  changes. Require the same strength, route, release and FDA therapeutic-equivalence check,
  plus plan/BOGL review before any actual switch. The generated heading explicitly identifies
  an FDA approval research queue, and every row marks market availability Unverified. Actual
  marketed-product/NDC and launch verification remain required. No automatic savings claims.
- **Replay:** pinned source URLs, SHA-256/byte counts and capture dates; explicit fetch step,
  offline generation, byte-for-byte check mode, deterministic ties, strict parse failures.
  A source reissue requires review rather than silently changing a pinned source.
- **Tests:** fixture-based ranking, parsing, deduplication and false-match tests. Replace the
  manually duplicated guide-order array with derived index parity and a reviewable loss gate.
  Map changed files to relevant tests; retain the full suite as the final gate.

## Delivery order

1. Source snapshots, national top 10, condition top 10 with linked prescriptions, state top 10
   and top-50 gaps, reviewed substitution top 10; backlog links to the generated findings.
2. Repair ranking false positives and improve validation/test selection.
3. Work through existing backlog items that the report prioritizes, in focused tested commits.
   New payer claims require actual source review; an absent drug is never called nonformulary.

Raw public-use microdata stay in ignored `data-gathering/`; committed aggregate snapshots and
source manifests suffice for offline report validation in a fresh checkout.

## Commands

```sh
npm run priorities:fetch -- --captured-at=2026-11-28
npm run priorities:extract
npm run priorities:build
npm run top-drugs
npm run priorities:check
python3 scripts/prescribing_priorities.py extract --check
```

Only `fetch` uses the network. Use the actual source retrieval date when refreshing. Unchanged
bytes preserve their capture dates. Changed bytes are saved as `.candidate` and rejected; inspect
them before explicitly accepting with `--accept-source-change`. This flag updates source pins,
not the formulary or generated lists. `extract --check` independently reproduces the committed
aggregate snapshot from the pinned raw bytes. Build twice to check idempotency. `npm test` checks
the offline reports and exercises small fixtures, without needing the raw MEPS files.

MEPS weights are summed in integer millionths before rounding, avoiding float-order drift.
Conditions with zero weight, unclassified ICD codes and unknown medicine names are excluded
explicitly; extraction counts live in `scripts/data/priorities/aggregates.json`. National and
state CMS rows never enter the same accumulator. Source-brand generic labels are excluded from
the generic-review queue: a same-named NDA injection must not match generic oral claims.
Some MEPS supplied generic names identify only a therapeutic class (notably the miscellaneous
sedative entry linked to G47). Preserve that uncertainty; no specific ingredient is inferred.

The broad MEPS name `METOPROLOL` can match either salt for ingredient-mention purposes; CMS
`Metoprolol Succinate` requires that salt. No equivalence between release formulations is inferred.
State matching is conservative for brand-only names and depends on the known ingredient vocabulary;
confirm every flagged gap before gathering a new guide. A negative match is not proof of no coverage.

The vocabulary must use every CMS generic name, not only the ranked shortlist: otherwise an
unranked second ingredient could be missed and a combination mistaken for a single drug. On
each replay, retain the complete supplied generic vocabulary and check each product label for
additional known ingredients. Index roots by their first word and cache label signatures so this
broader validation does not scan the entire vocabulary for every label. Fixture acceptance:
a single-agent query must reject a combination with a component outside the top lists.
Standalone counterions and numeric diluents are not ingredient roots; “with” separates the
components of names such as acetaminophen with codeine.

## Findings used for the backlog (2026-11-28)

All ten national leaders are mentioned somewhere in each of the 18 jurisdictions with guides.
The earlier common-six expansion has closed its top-10 ingredient gaps. The next top-50 topics
are potassium supplementation, antiplatelets, gout, oral asthma controllers, glaucoma, MRA/heart
failure and dementia. The substitution queue also surfaces a missing constipation/IBS-C topic
(Linzess); a generic approval alone does not establish that a product can be dispensed today.

The full ranked lists, source counts and per-state gaps are generated in
[priority-lists.md](priority-lists.md) and [priority-lists.json](priority-lists.json).
