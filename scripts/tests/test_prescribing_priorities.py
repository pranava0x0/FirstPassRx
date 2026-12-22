"""Small fixtures protect the calculations, rather than freezing today's top-ten names."""
import importlib.util
from pathlib import Path
import unittest

SPEC = importlib.util.spec_from_file_location('priorities', Path(__file__).parents[1] / 'prescribing_priorities.py')
P = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(P)


def rx(event: str = 'r1', name: str = 'DRUG A', weight: str = '10', link: str = 'l1') -> dict:
    return dict(RXRECIDX=event, RXDRGNAM=name, PERWT24F=weight, LINKIDX=link, DUPERSID='p1')


def condition(identity: str = 'c1', code: str = 'I10') -> dict:
    return dict(CONDIDX=identity, DUPERSID='p1', ICD10CDX=code, PERWT24F='10',
                **{f: '1' if f == 'RXCOND' else '2' for f in P.TREATMENT})


def link(identity: str = 'c1', event: str = 'l1') -> dict:
    return dict(CONDIDX=identity, DUPERSID='p1', EVNTIDX=event, EVENTYPE='8')


def product(application_type: str = 'N', code: str = 'AB1', **overrides: str) -> dict:
    return dict({'Type': 'RX', 'Appl_Type': application_type, 'Ingredient': 'MOLECULE',
                 'DF;Route': 'TABLET;ORAL', 'Strength': '10MG', 'Trade_Name': 'BRAND' if application_type == 'N' else 'MOLECULE',
                 'TE_Code': code, 'Appl_No': '123456', 'Product_No': '001'}, **overrides)


class MepsCalculations(unittest.TestCase):
    def test_refills_count_but_people_and_repeated_links_do_not_multiply(self) -> None:
        result = P.aggregate_meps([rx(), rx('r2')], [condition(), condition('c2')],
                                  [link(), link('c2'), link()], {'I10': 'Hypertension'})
        self.assertEqual(result['prescriptions'][0]['estimate'], 20)
        self.assertEqual(result['prescriptions'][0]['sampleEvents'], 2)
        self.assertEqual(result['conditions'][0]['estimate'], 10)
        self.assertEqual(result['conditions'][0]['samplePeople'], 1)
        self.assertEqual(result['conditions'][0]['prescriptions'][0]['estimate'], 20)

    def test_unknowns_and_supplies_are_reported_and_zero_weight_is_excluded(self) -> None:
        result = P.aggregate_meps([rx(name='-9'), rx('r2', 'PEN NEEDLE'), rx('r3', weight='0')], [], [], {})
        self.assertEqual(result['prescriptions'], [])
        self.assertEqual(result['exclusions'], {'unknownOrSupplyEvents': 2, 'zeroWeightEvents': 1})

    def test_cross_person_link_and_duplicate_event_fail_loudly(self) -> None:
        with self.assertRaisesRegex(ValueError, 'duplicate prescription'):
            P.aggregate_meps([rx(), rx()], [], [], {})
        bad = dict(link(), DUPERSID='other')
        with self.assertRaisesRegex(ValueError, 'crosses persons'):
            P.aggregate_meps([rx()], [condition()], [bad], {'I10': 'Hypertension'})

    def test_weight_validation_and_deterministic_ties(self) -> None:
        for weight in ['-1', 'NaN', 'Infinity']:
            with self.assertRaises(ValueError):
                P.micro_weight(weight)
        self.assertEqual(P.micro_weight('1.123456'), 1123456)
        self.assertEqual([r['drug'] for r in P.ranked({'B': 1000000, 'A': 1000000}, 'drug', 2)], ['A', 'B'])


class SourceParsing(unittest.TestCase):
    def test_layout_is_read_from_source_and_missing_fields_fail(self) -> None:
        sas = 'INFILE IN1 LRECL=12; INPUT @1 ID $4.0 @5 WEIGHT 8.6;'
        self.assertEqual(P.layout(sas, ['WEIGHT']), ({'WEIGHT': (4, 12)}, 12))
        with self.assertRaisesRegex(ValueError, 'missing'):
            P.layout(sas, ['MISSING'])

    def test_truncated_fixed_record_is_not_silently_dropped(self) -> None:
        raw = P.io.BytesIO()
        with P.ZipFile(raw, 'w') as z:
            z.writestr('sample.dat', 'abc\n')
        with self.assertRaisesRegex(ValueError, 'truncated record'):
            list(P.fixed_rows(raw.getvalue(), {'id': (0, 4)}, 4))

    def test_cms_quoted_fields_aggregation_and_fips(self) -> None:
        text = ('Prscrbr_Geo_Lvl,Prscrbr_Geo_Cd,Brnd_Name,Gnrc_Name,Tot_Clms\n'
                'National,,Brand,"Drug, A",100\nState,25,Brand,"Drug, A",10\nState,25,Generic,"Drug, A",20\n')
        result = P.aggregate_cms(text, [])
        self.assertEqual(result['national'][0]['claims'], 100)
        self.assertEqual(result['genericNames'], ['Drug, A'])
        self.assertEqual(result['states']['MA'][0], {'rank': 1, 'drug': 'Drug, A', 'claims': 30})
        with self.assertRaisesRegex(ValueError, 'invalid CMS claims'):
            P.aggregate_cms(text.replace(',100', ',oops'), [])


class OrangeBookCandidates(unittest.TestCase):
    def test_requires_exact_strength_route_form_and_overlapping_a_code(self) -> None:
        nda = product(code='AB1 AB2')
        generic = product('A', 'AB2')
        self.assertEqual(P.equivalent_products([nda, generic])['brand'][0]['teCodes'], ['AB2'])
        for changed in [dict(Strength='20MG'), {'DF;Route': 'TABLET, EXTENDED RELEASE;ORAL'},
                        dict(TE_Code='AB3'), dict(TE_Code='BX'), dict(Type='DISCN'), dict(Ingredient='OTHER')]:
            self.assertFalse(P.equivalent_products([nda, dict(generic, **changed)]))

    def test_generic_label_claims_cannot_match_same_named_nda_in_another_form(self) -> None:
        text = ('Prscrbr_Geo_Lvl,Prscrbr_Geo_Cd,Brnd_Name,Gnrc_Name,Tot_Clms\n'
                'National,,Molecule,Molecule,999\nNational,,Brand,Molecule,50\n')
        products = [product(), product('A'), product(Trade_Name='MOLECULE')]
        result = P.aggregate_cms(text, products)
        self.assertEqual([r['brand'] for r in result['substitutionCandidates']], ['Brand'])


def ndc_zip(rows: list[tuple[str, str]]) -> bytes:
    raw = P.io.BytesIO()
    with P.ZipFile(raw, 'w') as z:
        z.writestr('product.txt', 'PRODUCTNDC\tNONPROPRIETARYNAME\tSUBSTANCENAME\n' + ''.join(f'{n}\t\t{s}\n' for n, s in rows))
    return raw.getvalue()


def sdud(rows: list[list], suppressed: int = 0) -> dict:
    return {'year': '2025', 'states': {'VT': {'suppressedRows': suppressed, 'rows': rows}}}


class MedicaidUtilization(unittest.TestCase):
    def test_ingredient_names_collapse_salts_but_keep_combinations_and_metoprolol_salts(self) -> None:
        self.assertEqual(P.ingredient_name(['ATORVASTATIN CALCIUM TRIHYDRATE']), 'Atorvastatin')
        self.assertEqual(P.ingredient_name(['BENAZEPRIL HYDROCHLORIDE', ' AMLODIPINE BESYLATE']), 'Amlodipine/Benazepril')
        self.assertEqual(P.ingredient_name(['METOPROLOL SUCCINATE']), 'Metoprolol Succinate')
        self.assertEqual(P.ingredient_name(['INSULIN GLARGINE']), 'Insulin Glargine')
        self.assertEqual(P.ingredient_name(['HUMAN IMMUNOGLOBULIN G']), 'Human Immunoglobulin')

    def test_ndc_directory_pads_to_5_4_and_the_first_listing_wins(self) -> None:
        directory = P.ndc_directory(ndc_zip([('0002-1433', 'DULAGLUTIDE'), ('0002-1433', 'OTHER'), ('12345-678', 'LISINOPRIL')]))
        self.assertEqual(directory[('00002', '1433')], 'Dulaglutide')
        self.assertEqual(directory[('12345', '0678')], 'Lisinopril')

    def test_products_sum_to_one_ingredient_and_unmapped_or_suppressed_rows_are_never_imputed(self) -> None:
        directory = {('00001', '0001'): 'Atorvastatin', ('00002', '0002'): 'Atorvastatin', ('00003', '0003'): 'Lisinopril'}
        result = P.aggregate_sdud(sdud([['00001', '0001', 'LIPITOR', '10', '100.50'], ['00002', '0002', 'ATORVASTAT', '5', '20.00'],
                                        ['00003', '0003', 'LISINOPRIL', '15', '30.00'], ['09999', '0001', 'MYSTERY', '7', '9.00'],
                                        ['09998', '0001', 'TEST STRIP', '50', '500']], suppressed=4), directory)
        vt = result['states']['VT']
        self.assertEqual([r['drug'] for r in vt['byPrescriptions']], ['Atorvastatin', 'Lisinopril'])  # 15 = 15: tie by name
        self.assertEqual(vt['byPrescriptions'][0], {'rank': 1, 'drug': 'Atorvastatin', 'prescriptions': 15, 'amountReimbursed': 120})
        self.assertEqual([r['drug'] for r in vt['bySpend']], ['Atorvastatin', 'Lisinopril'])
        self.assertEqual((vt['mappedPrescriptions'], vt['unmappedPrescriptions'], vt['supplyPrescriptions'], vt['suppressedRows']), (30, 7, 50, 4))
        self.assertEqual(result['topUnmappedProducts'], [{'product': 'MYSTERY', 'prescriptions': 7}])

    def test_invalid_counts_and_amounts_fail(self) -> None:
        for bad in ['-1', '1.5', 'NaN']:
            with self.assertRaises(ValueError):
                P.count(bad)
        with self.assertRaises(ValueError):
            P.cents('-3')
        self.assertEqual((P.count(None), P.cents('')), (0, 0))


def spending_row(brand: str, generic: str, spend: str, c23: str, c24: str) -> dict:
    return {'Mftr_Name': 'Overall', 'Brnd_Name': brand, 'Gnrc_Name': generic,
            'Tot_Spndng_2024': spend, 'Tot_Clms_2023': c23, 'Tot_Clms_2024': c24}


class NationalSpending(unittest.TestCase):
    def test_brands_sum_by_generic_and_growth_respects_the_floor_and_ties(self) -> None:
        rows = [spending_row('Brand', 'Drug A', '100.00', '60000', '90000'), spending_row('Generic', 'Drug A', '50.00', '40000', '30000'),
                spending_row('B', 'Drug B', '150.00', '100000', '120000'), spending_row('C', 'Drug C', '1.00', '10', '1000'),
                spending_row('D', 'Drug D', '1.00', '50000', '65000'), spending_row('Pen', 'Pen Needle, Diabetic', '999', '1', '1')]
        result = P.aggregate_spending(rows, 2024)
        self.assertEqual([(r['drug'], r['spending']) for r in result['bySpend']], [('Drug A', 150), ('Drug B', 150), ('Drug C', 1), ('Drug D', 1)])
        # Drug C is below the prior-year floor; A and B tie at 20% and sort by name.
        self.assertEqual([r['drug'] for r in result['byClaimGrowth']], ['Drug D', 'Drug A', 'Drug B'])
        self.assertEqual(result['byClaimGrowth'][0]['growthPercent'], 30.0)
        self.assertEqual(result['byClaimGrowth'][1], {'rank': 2, 'drug': 'Drug A', 'claims2023': 100000, 'claims2024': 120000, 'growthPercent': 20.0})

    def test_non_overall_rows_fail(self) -> None:
        with self.assertRaisesRegex(ValueError, 'Overall'):
            P.aggregate_spending([dict(spending_row('a', 'b', '1', '1', '1'), Mftr_Name='Maker')], 2024)


WA_HEADER = 'carrier,year,service_category,request,drug_name,drug_brand_names,number_of_requests_per_code,approval_rate\n'
MOST = P.PA_REQUESTS + ' during the previous plan year'


def wa_row(carrier: str, drug: str, brands: str, requests: int, rate: str, year: str = '2024', category: str = 'Prescription Drugs') -> str:
    return f'{carrier},{year},{category},{MOST},{drug},{brands},{requests},{rate}\n'


class WashingtonPriorAuthorization(unittest.TestCase):
    MAP = {'semaglutide | ozempic': 'Semaglutide', 'semaglutide | wegovy': 'Semaglutide (weight management)',
           'dexcom | dexcom g7': None, 'tretinoin | retin-a': 'Tretinoin'}

    def test_brand_decides_the_generic_and_newest_year_carriers_sum(self) -> None:
        text = WA_HEADER + ''.join([wa_row('A', 'Semaglutide', 'Ozempic', 300, '0.5'), wa_row('B', 'semaglutide', 'OZEMPIC', 100, '1'),
                                    wa_row('A', 'semaglutide', 'Wegovy', 300, '0.1'), wa_row('A', 'Dexcom', 'Dexcom G7', 900, '0.5'),
                                    wa_row('A', 'tretinoin', 'Retin-A', 400, '0.5', year='2023'),
                                    wa_row('A', 'tretinoin', 'Retin-A', 999, '0.5', category='DME')])
        result = P.aggregate_wa_pa(text, self.MAP)
        self.assertEqual(result['year'], 2024)
        self.assertEqual([(r['drug'], r['requests'], r['carriers']) for r in result['byRequests']],
                         [('Semaglutide', 400, 2), ('Semaglutide (weight management)', 300, 1)])
        self.assertEqual(result['byRequests'][0]['denialRatePercent'], 37.5)
        self.assertEqual([r['drug'] for r in result['byDenialRate']], ['Semaglutide (weight management)', 'Semaglutide'])
        self.assertIn('not national', result['scope'])

    def test_unreviewed_names_fail_and_small_counts_are_not_ranked_by_denial(self) -> None:
        with self.assertRaisesRegex(ValueError, 'need review'):
            P.aggregate_wa_pa(WA_HEADER + wa_row('A', 'newdrug', 'Newbrand', 10, '0.5'), self.MAP)
        result = P.aggregate_wa_pa(WA_HEADER + wa_row('A', 'tretinoin', 'Retin-A', 100, '0'), self.MAP)
        self.assertEqual((len(result['byRequests']), result['byDenialRate']), (1, []))


def brfss(state: str, year: str, value: str, question: str = 'DIABETE4') -> dict:
    return {'locationabbr': state, 'year': year, 'questionid': question, 'responseid': 'RESP046', 'data_value': value}


class ConditionPrevalence(unittest.TestCase):
    CONDITIONS = {'DIABETE4': {'responseid': 'RESP046', 'condition': 'Diabetes', 'topics': ['diabetes']}}

    def test_newest_two_years_median_over_states_and_change(self) -> None:
        rows = [brfss('AL', '2023', '14.0'), brfss('AL', '2024', '15.0'), brfss('AK', '2024', '9.0'), brfss('AZ', '2024', '11.0'),
                brfss('AZ', '2022', '1.0'), brfss('PR', '2024', '30.0'), brfss('US', '2024', '12.0'), brfss('CA', '2024', '')]
        result = P.aggregate_brfss(rows, self.CONDITIONS)
        self.assertEqual(result['conditions']['Diabetes']['nationalMedian'], 11.0)
        self.assertEqual((result['conditions']['Diabetes']['previousYear'], result['conditions']['Diabetes']['latestYear']), (2023, 2024))
        al = result['states']['AL'][0]
        self.assertEqual((al['prevalence'], al['vsNationalMedian'], al['change']), (15.0, 4.0, 1.0))
        self.assertEqual((result['states']['AK'][0]['change'], result['states']['CA'][0]['prevalence']), (None, None))
        self.assertNotIn('PR', result['states'])

    def test_an_unmapped_question_fails(self) -> None:
        with self.assertRaisesRegex(ValueError, 'no reviewed condition'):
            P.aggregate_brfss([brfss('AL', '2024', '1', 'OTHER')], self.CONDITIONS)


if __name__ == '__main__':
    unittest.main()
