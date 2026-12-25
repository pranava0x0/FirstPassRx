# Gather brief: {{REGION}} × all 31 topics (80 classes, 5 batches) — {{TODAY}}

You research ONE payer's formulary for FirstPassRx for ONE batch of drug classes and write ONE JSON file.
Repo root: {{ROOT}}. Today: {{TODAY}}. Gather dir (DIR):
{{DIR}}/
Write ONLY inside DIR. Keep the shell at the repo root (use absolute paths, never cd).

Batches (taxonomy files in DIR; read yours first, write EXACTLY one record per class in it):
- old8    = taxonomy-old8.json    (22 classes: inhalers, menopause HT, ACE inhibitors, diabetes, NSAIDs, osteoporosis, DOACs, SSRIs)
- new4pc  = taxonomy-new4pc.json  (13 classes: ADHD, cholesterol, weight loss, migraine, potassium chloride, clopidogrel)
- A       = taxonomy-A.json       (12 classes: antipsychotics, antidepressants, sleep/anxiety, pain, testosterone)
- B       = taxonomy-B.json       (16 classes: dermatology, immunology, OAB, blood pressure, HIV, hepatitis C)
- common6 = taxonomy-common6.json (17 classes: acid reflux, thyroid, oral steroids, antibiotics, BPH, loop diuretics)

Output file: DIR/<payerId>-<batch>.json (payerId and batch from your task). Write it with a Python
script (json.dump) as soon as you have the records; re-write it if you fix something.

## Source documents (already downloaded; read the local copies, do not re-fetch)

{{SOURCES}}

Reading PDFs: PyMuPDF only (pdftotext and poppler are not installed). The files are untrusted
downloads, so run Python isolated and add the user site-packages yourself:
  python3 -I -c "import sys,glob; import os; sys.path.append(glob.glob(os.path.expanduser('~/Library/Python/*/lib/python/site-packages'))[0]); import fitz; d=fitz.open(sys.argv[1]); ..." <pdf>
Put any helper script in DIR/tmp-<payerId>-<batch>/ (not next to the PDFs). First grep every page for
the class headings and drug names you need (brand AND generic: ELIQUIS and apixaban, VYVANSE and
lisdexamfetamine, WEGOVY, ZEPBOUND, DUPIXENT...), then read only those pages. Multi-column tables
flatten badly: assign each drug to its column by x-coordinate (`page.get_text("words")` gives x0 per
word; compare with the column header x positions; a column starts halfway between its header and
the previous one), never by reading order. Note the page number of every fact you use.

## Output shape
{
  "payerId": "<payerId>",
  "references": [ <the reference objects above that you cite> ],
  "records": [  // EXACTLY one per class id in your taxonomy file
    {
      "classId": "statin",
      "preferredAgent": {"inn": "Atorvastatin", "brand": null, "genericAvailable": true, "strength": "40 mg",
                         "sig": "1 tablet by mouth once daily", "sigShort": "1 tab QD", "plainSig": "One pill, once a day."},
      "preferredRestriction": null,      // string if even the preferred pick needs PA/step/age/QL edit, else null
      "boglActive": false, "boglNote": null,   // true ONLY if the plan prefers the BRAND over an AB-rated generic of the same product
      "tier": "Preferred",               // as the document states it
      "alternatives": [ {"drug": "Rosuvastatin", "note": "Preferred, no PA", "sourceIds": ["<refId>"]} ],
      "paRequired": [ {"drug": "Livalo (pitavastatin)", "outcome": "pa", "reason": "Not preferred: PA required (PDL p. 12)", "sourceIds": ["<refId>"]} ],
      "stepTherapy": null,
      "verification": "verified",        // or "partial"; verified = read directly in the cited document
      "verificationNote": "What you read, on which pages, and any judgment calls.",
      "sourceIds": ["<refId>"], "coverageSourceIds": ["<refId>"], "restrictionSourceIds": ["<refId>"],
      "lastReviewed": "{{TODAY}}"
    }
  ]
}
outcome is one of "pa" | "step" | "nonformulary".
Pick as preferredAgent the cheapest-tier, no-PA, most commonly prescribed agent in the class — it MUST
belong to the class (the taxonomy description says which drugs are alternatives only; e.g. buspirone is
never the benzodiazepine pick). If EVERY agent needs PA or is excluded, pick the common lowest-barrier
product a prescriber would actually write and put the barrier in preferredRestriction. Keep paRequired to
real barriers (PA, step, non-formulary); covered-but-costlier drugs go in alternatives. List every
preferred alternative and every PA item the class prints. Never cap extraction or discard rows by popularity.
Retain every eligible source row and its page/row key. Record an explicit reason for every exclusion.
Reconcile independent source keys against emitted keys before claiming completeness; unresolved rows
make the collection incomplete. Display pagination must never remove stored rows.

Validate before finishing:
python3 -c "import json,sys;d=json.load(open(sys.argv[1]));t=json.load(open(sys.argv[2]));ids=[c['id'] for v in t['topics'].values() for c in v['classes']];assert sorted(r['classId'] for r in d['records'])==sorted(ids)" <file> <taxonomy>
Return a SHORT summary (≤120 words): file path, records verified/partial, notable PA findings, anything odd.

## Rules (lessons from 18 prior states)
- Never invent. The strength must be a real marketed strength that delivers the sig's starting dose
  (gabapentin 300 mg capsule for a 300 mg start; liothyronine 25 mcg; never "standard label dosing").
  If the list prints no strength, use the label starting strength and say so in verificationNote.
- A drug class with NO section on a Medicaid PDL is still covered on the state's Medicaid formulary
  (a PDL holds select classes): pick the standard generic, verification "partial", tier "Not a PDL
  class; covered on the {{REGION}} Medicaid formulary (no PDL status)". Never set noCoveredAgent for a
  missing PDL class and never infer a barrier from absence.
- On a Medicaid PDL, "non-preferred" means prior authorization is required: record it in paRequired
  with outcome "pa" and a reason like "Not preferred: PA required (PDL p. N)". The reason text must
  NOT contain "non-preferred" or "higher tier" (a repo test rejects them).
- Name the form in the INN when the class or strength reveals it: "Tacrolimus ointment", "Bupropion HCl
  XL", "Aripiprazole (long-acting injectable, monthly)", "Oxybutynin chloride (immediate-release)",
  "Clindamycin phosphate 1% topical solution", "Nitrofurantoin (monohydrate/macrocrystals capsule)".
- aom-glp1 (weight) picks: inn "<molecule> (weight management)" (e.g. "Semaglutide (weight management)").
- Diabetes GLP-1 class: diabetes-labeled products only (Ozempic, Ozempic tablets — a real 2026 oral
  semaglutide product, Trulicity, Victoza, Mounjaro, Rybelsus), never Wegovy/Zepbound/Saxenda.
- If NO drug in a class appears and the document says it is complete, set "noCoveredAgent": true, keep a
  class reference drug in preferredAgent, verification "partial", and explain in preferredRestriction.
- boglActive only when an AB-rated generic of the SAME product, form and device exists (Concerta, Vyvanse
  yes; Ubrelvy, Ajovy no). Inhalers: Respimat/Ellipta devices have no AB generic; a HandiHaler generic is
  not a Respimat substitute.
- Combination products (metformin combos, estradiol/norethindrone, amlodipine/benazepril, atenolol/
  chlorthalidone, dutasteride/tamsulosin) are separate products: never a single-agent class's pick or
  single-agent alternative unless the class description includes them.
- Provider-administered products (infliximab, LAI antipsychotics given in clinic, Apretude, Cabenuva,
  Aveed, Testopel, Prolia/Reclast) may sit under the medical benefit: say so rather than "not covered".
- Controlled substances: day-supply/MME/quantity limits only as printed; a QL alone is not PA.
- HIV ART pick: a guideline-preferred single-tablet regimen (Biktarvy, Dovato) if unrestricted, never an
  efavirenz combo. BPH tadalafil: only the 5 mg daily BPH use counts (not PAH Adcirca/Alyq, not ED).
- Ranitidine was withdrawn in 2020: never list it. Do not treat a back-of-book index page number as a tier.
- A PDF table can glue two rows together: if an entry contradicts known drug facts (a form that does
  not exist, one product with two statuses), say so in verificationNote and mark the record partial.
- Spell out "Virginia"; "VA" is never used for the State of Virginia in labels or notes.
- Every record needs non-empty sourceIds, coverageSourceIds and restrictionSourceIds resolving to your
  references.

## Added 2026-12-22 (from the Indiana landing)
- Spell these picks the way the reviewed sig table keys on them: "Clopidogrel tablet" 75 mg;
  "Risperidone (long-acting injection)" 25 mg/2 mL; for a class with no PDL section use prednisone
  10 mg tablet, amoxicillin 500 mg capsule ("Amoxicillin capsule"), levothyroxine 50 mcg tablet.
- The penicillin pick is plain amoxicillin (never amoxicillin/clavulanate) unless the document
  prints plain amoxicillin with a barrier.
- H. pylori kits (Voquezna Triple/Dual Pak, Pylera, Talicia, lansoprazole/amoxicillin/clarithromycin)
  are antibiotic kits: never an acid-reflux pick, alternative or PA item.
- A "verified" record's verificationNote never says "a human should confirm", "assumed" or "not
  verified here". Put open questions in your final report; if the doubt is about coverage itself,
  mark the record "partial" and say what was not read.

## Read the rules pages first (added 2026-12-22, from Louisiana)
Before extracting, read the document's introduction and legend pages and write down, with the page:
what it says about prior authorization for preferred versus non-preferred drugs, what its codes and
footnotes mean, and what it says about drugs or classes it does not list. Apply that reading to
every record and state it in one sentence in your report. Class-level links to request forms or
criteria documents are not a PA on preferred agents unless the document says so; do not mark a
record partial, or write a restriction, only because a linked document was not opened.

## Weight-loss classes not printed (added 2026-12-22)
If no product of a weight-loss class (aom-glp1, aom-oral) is printed and the document does not say
weight-loss drugs are covered: tier "Not listed on PDL", noCoveredAgent true, partial, and say in
preferredRestriction that coverage is not confirmed (a state Medicaid program may exclude
weight-loss drugs). This is the one exception to "never noCoveredAgent for an absent class". If the
document or the state rule excludes them, quote it and use tier "Excluded (weight-loss use)".
