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


if __name__ == '__main__':
    unittest.main()
