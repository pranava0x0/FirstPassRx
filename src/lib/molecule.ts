/**
 * Which molecule(s) a record's generic name (preferredAgent.inn) stands for, whatever salt, form, device or
 * biosimilar suffix it is written with. Looser than productKey on purpose: it answers "do these plans pick the
 * same drug", never "is this the same product". A combination is its own molecule: "empagliflozin / metformin".
 */

// Forms, releases and devices written with a hyphen, removed before "-" is read as "and".
const HYPHENATED = /\b(?:(?:extended|immediate|delayed|osmotic|sustained|modified|controlled)[- ]release|(?:once|twice)[- ](?:weekly|daily|monthly)|(?:long|rapid|short|intermediate)[- ]acting|auto[- ]injector|dry[- ]powder|breath[- ]actuated|single[- ]dose|non[- ]stimulant|u-\d+|\d+[- ]hour)\b/g
// An FDA biologic suffix ("-aooe", "-yfgn"). Only after a biologic's name: "losartan-hctz" is a combination.
const BIOLOGIC_SUFFIX = /(mab|cept|stim|glargine|aspart|lispro)-[a-z]{4}\b/g
const DROP = new Set(
  (
    // salts, esters and hydrates that do not change the drug (fluticasone propionate and furoate do, so they stay)
    'hydrochloride hcl sulfate sodium calcium besylate maleate succinate tartrate bitartrate fumarate potassium mesylate dimesylate ' +
    'dihydrate monohydrate trihydrate hyclate phosphate propanediol acetate saccharate aspartate bromide chloride cypionate citrate dipropionate medoxomil ' +
    // forms, routes, releases, devices
    'tablet tablets capsule capsules caplet pellets oral injection injectable injector autoinjector sureclick solostar pen pens syringe ' +
    'prefilled vial kit infusion piggyback intravenous iv subcutaneous solution suspension reconstitution nebulization nebulizer inhaler inhalation aerosol hfa ' +
    'mdi powder diskus transdermal patch system topical cream gel ointment lotion foam pump vaginal insert inserts ring ophthalmic nasal spray ' +
    'er xr xl sr ir dr la cd odt chewable film packet packets macrocrystals microspheres release extended immediate delayed osmotic weekly monthly month micronized ' +
    // words about the listing
    'mannitol water lantus generic brand unbranded biosimilar authorized ag prescription antidepressant for of or with to only per mg mcg ml g units'
  ).split(' '),
)
const SYNONYM: Record<string, string> = { apap: 'acetaminophen', df: 'disoproxil', tdf: 'disoproxil', hctz: 'hydrochlorothiazide' }

/** The molecules, sorted and joined with " / "; empty when the name holds none. */
export function molecule(inn: string): string {
  let s = inn.toLowerCase().split(' · ')[0]!
  // Here the "salt" words are the drug.
  if (/\bpotassium chloride\b/.test(s)) return 'potassium chloride'
  // "Amphetamine mixed salts" is the amphetamine/dextroamphetamine combination, not amphetamine sulfate.
  if (/\bmixed\b.*\bsalts\b|\bamphetamine salts?\b/.test(s)) return 'amphetamine / dextroamphetamine'
  s = s
    .replace(/\([^()]*\)|\[[^\]]*\]/g, ' ')
    .replace(/[;,]?\s*\b(?:generic|biosimilar) (?:for|of|to)\b.*$/, ' ')
    .replace(HYPHENATED, ' ')
    .replace(BIOLOGIC_SUFFIX, '$1')
    .replace(/\d+(?:\.\d+)?\s*(?:mg|mcg|ml|g|%|units?)?/g, ' ')
  const parts = s
    .split(/\s+and\s+|[/+&,-]/)
    .map((part) =>
      part
        .split(/[^a-z]+/)
        .filter((w) => w && !DROP.has(w))
        .map((w) => SYNONYM[w] ?? w)
        .join(' '),
    )
    .filter(Boolean)
  // Fluticasone with salmeterol is always the propionate, so plans may leave the word out.
  const named = parts.includes('salmeterol') ? parts.map((p) => (p === 'fluticasone propionate' ? 'fluticasone' : p)) : parts
  return [...new Set(named)].sort().join(' / ')
}
