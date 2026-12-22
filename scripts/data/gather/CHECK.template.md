# Check brief: {{REGION}}, all topics ({{TODAY}})

You validate gather checkpoint files for ONE payer in {{DIR}}/
(repo root {{ROOT}}): the batch files named in your task (<payerId>-<batch>.json, with
taxonomy-<batch>.json each), written by a fast agent. Read BRIEF.md in that dir first (rules + source
notes). The source documents are local in src/; read status/flags by x-coordinate or by reading the
page's words (PyMuPDF, see BRIEF.md), not from flattened text. Keep the shell at the repo root. Edit
the JSON with a Python script written to DIR/tmp-check-<payerId>/ (json.load/json.dump) — never sed.
Touch only the batch files named in your task.

Check every record against the document:
- the preferred agent is on the document with the stated status/tier; its restriction (PA/ST/QL/age)
  matches; the pick belongs to its class (taxonomy description) and is what a prescriber would actually
  write; when every option needs PA, the common lowest-barrier product; never an obscure drug just
  because it lacks a flag.
- strength is a real marketed strength delivering the sig's starting dose; form named in the INN when it
  matters (ointment, XL, IR, LAI, topical solution).
- paRequired holds only items with PA/ST (or a nonformulary rule quoted from the document); covered
  costlier items belong in alternatives; reasons never contain "non-preferred" or "higher tier".
- a class with no PDL section is "partial", covered on the Medicaid formulary, no barrier inferred.
- provider-administered products absent = likely medical benefit, partial, not "nonformulary".
- no exclusion inferred from absence unless the document says it is complete (quote it).
- combination products not used as single-agent picks/alternatives; BOGL only same product, form, device.
- controlled substances: day-supply/MME/quantity limits recorded only as printed.
- every record keeps non-empty sourceIds/coverageSourceIds/restrictionSourceIds resolving to the file's
  references; no null effectiveDate; exactly one record per taxonomy class; lists are not duplicated
  between alternatives and paRequired.
Spot-check at least 3 alternatives and 3 PA items per record against the page; check every preferred
pick. Lower verification to "partial" where you cannot confirm. Append "[Review {{TODAY}}: …]" to
verificationNote on changed records. Report ≤200 words: changes made, and items a human should confirm.

Added 2026-12-22: no "verified" note may say "human should confirm", "assumed" or "criteria are not
verified here" (move the question to your report, or lower to "partial"); no H. pylori kit in any
acid-reflux list; penicillin pick is plain amoxicillin; picks spelled "Clopidogrel tablet" and
"Risperidone (long-acting injection)" 25 mg/2 mL so the reviewed sig table matches.
