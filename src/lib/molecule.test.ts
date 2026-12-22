import { expect, it } from 'vitest'
import { molecule } from './molecule'

const same = (a: string, b: string) => expect(molecule(a), `${a} = ${b}`).toBe(molecule(b))
const differ = (a: string, b: string) => expect(molecule(a), `${a} ≠ ${b}`).not.toBe(molecule(b))

it('reads one drug through its salt, form, release, device and biologic suffix', () => {
  same('Evolocumab', 'Evolocumab (Repatha SureClick)')
  same('Erenumab', 'Erenumab-aooe injection')
  same('metformin hydrochloride', 'metformin hcl ER')
  same('Metoprolol succinate extended-release', 'metoprolol tartrate')
  same('naproxen', 'Naproxen sodium')
  same('Adalimumab-atto', 'Adalimumab-adbm')
  same('insulin glargine', 'insulin glargine-yfgn (biosimilar)')
  same('Denosumab', 'Denosumab-nxxp (Bildyos) prefilled syringe, biosimilar to Prolia')
  same('estradiol', 'Estradiol transdermal patch (once-weekly) · 0.05 mg/24 hr')
  same('Testosterone gel', 'Testosterone cypionate injection')
  expect(molecule('Dapagliflozin tablet (generic for Farxiga)')).toBe('dapagliflozin')
})

it('keeps a combination apart from its parts, in any order and with any separator', () => {
  differ('empagliflozin', 'empagliflozin/metformin')
  differ('losartan', 'losartan-hctz')
  same('losartan-hctz', 'Losartan potassium and hydrochlorothiazide')
  same('Bictegravir, emtricitabine, and tenofovir alafenamide', 'Bictegravir/emtricitabine/tenofovir alafenamide (tablet)')
  same('Hydrocodone bitartrate / acetaminophen', 'Hydrocodone/APAP tablet')
  same('fluticasone-salmeterol', 'Salmeterol / fluticasone propionate')
  expect(molecule('empagliflozin + metformin hcl')).toBe('empagliflozin / metformin')
})

it('keeps words that name a different drug', () => {
  differ('Fluticasone furoate', 'Fluticasone propionate')
  differ('Emtricitabine/tenofovir disoproxil fumarate', 'Emtricitabine/tenofovir alafenamide')
  differ('Amphetamine sulfate', 'Amphetamine mixed salts')
  same('Amphetamine mixed salts', 'Dextroamphetamine-amphetamine')
  expect(molecule('Potassium chloride (extended-release tablet)')).toBe('potassium chloride')
  expect(molecule('')).toBe('')
})
