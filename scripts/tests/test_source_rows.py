import importlib.util
import json
import re
from pathlib import Path
from typing import Optional
import unittest
from tempfile import TemporaryDirectory
from unittest.mock import patch, MagicMock
from types import ModuleType, SimpleNamespace

SPEC = importlib.util.spec_from_file_location('source_rows', Path(__file__).parents[1] / 'source_rows.py')
P = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(P)


def word(x: float, y: float, text: str) -> tuple:
    return (x, y, x + len(text) * 5, y + 10, text, 0, 0, 0)


class HighmarkHtml(unittest.TestCase):
    def fixture(self) -> str:
        return '''<html><p>2 drug(s) found</p><table id="tblResults"><tr>
        <th>Brand Name<br>Generic Name</th><th>Therapeutic Class<br>Sub-Class</th>
        <th>Dose/Strength</th><th>Status</th><th>Notes &amp; Restrictions</th></tr>
        <tr><td><span class="brandName">Example Brand Tablet 10 Mg</span>
        <span class="genericName">reference generic</span><a>mobile class</a></td>
        <td>Class / Subclass</td><td>Tablet 10 mg</td>
        <td><img src="images/icon_set1_T3.gif" title="Tier 3 /Non-Formulary Drug"></td>
        <td><img src="/images/icon_set1_QL.gif" title="Quantity Limit"></td></tr>
        <tr><td><span class="genericName">Example Generic Tablet 20 Mg</span></td>
        <td>Class / Subclass</td><td>Tablet 20 mg</td>
        <td><img src="images/icon_set1_T1.gif" title="Tier 1/ Formulary Generic Drug"></td>
        <td><img src="/images/icon_set1_PA.gif" title="Prior Authorization">
        <img src="images/icon_restriction_note_1.gif"></td></tr></table>
        <table id="tblRestrictionDefinition"><tr><td><img src="images/icon_set1_PA.gif"
        title="Prior Authorization">Legend, not another drug</td></tr></table></html>'''

    def test_result_cells_keep_product_status_and_independent_icons(self) -> None:
        rows, stats = P.extract_highmark_html(self.fixture())
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0]['drug'], 'Example Brand Tablet 10 Mg')
        self.assertEqual(rows[0]['genericReference'], 'reference generic')
        self.assertNotIn('mobile class', rows[0]['drug'])
        self.assertEqual(rows[0]['tier'], '3')
        self.assertEqual(rows[0]['formularyStatus'], 'nonformulary')
        self.assertEqual(rows[0]['flags'], ['QL'])
        self.assertEqual(rows[1]['flags'], ['PA'])
        self.assertTrue(rows[1]['requiresPolicyReview'])
        self.assertEqual(stats['declared_rows'], 2)

    def test_unknown_icons_headers_counts_and_unreadable_rows_fail_closed(self) -> None:
        for bad in [self.fixture().replace('2 drug(s)', '3 drug(s)'),
                    self.fixture().replace('Dose/Strength', 'Unknown column'),
                    self.fixture().replace('icon_set1_T3.gif', 'unknown.gif'),
                    self.fixture().replace('Tier 3 /Non-Formulary Drug', 'Changed tier meaning'),
                    self.fixture().replace('class="brandName"', 'class="unknownName"'),
                    self.fixture().replace('<td>Tablet 10 mg</td>', '')]:
            with self.subTest(bad=bad[:80]), self.assertRaises(ValueError):
                P.extract_highmark_html(bad)

    def test_scoped_driver_and_failed_extraction_do_not_write_rows(self) -> None:
        url = 'https://client.formularynavigator.com/Search.aspx?siteCode=8103967260&targetScreen=3&drugBrandListBaseTC=fixture'
        with TemporaryDirectory() as d:
            out = Path(d); archive = out / 'fixture.html'; archive.write_text(self.fixture())
            index = {}
            with patch.object(P, 'fetch', return_value=(archive, 'fixture', 'capture')):
                P.process(url, out, True, index)
                self.assertEqual(index[url]['layout'], 'highmark-results-html')
                (out / 'fixture.json').unlink(); index.clear()
                archive.write_text(self.fixture().replace('2 drug(s)', '3 drug(s)'))
                with self.assertRaises(ValueError):
                    P.process(url, out, True, index)
            self.assertEqual(index, {})
            self.assertFalse((out / 'fixture.json').exists())


class FormularyNavigatorJson(unittest.TestCase):
    def payload(self, records: Optional[list[dict]] = None) -> bytes:
        item = {'ndc': '00000000001', 'ndc_label_name': 'Example Tablet 10 MG Oral',
                'drug_tier': 'Preferred', 'prior_authorization': False, 'step_therapy': False,
                'quantity_limit': True, 'otc': False}
        return json.dumps({'Profile_Information': {'public_name': 'Fixture', 'formulary_version': 1},
                           'Drug_Information': records if records is not None else [item]}).encode()

    def test_json_groups_only_identical_products_and_retains_ndcs_and_independent_gates(self) -> None:
        first = json.loads(self.payload())['Drug_Information'][0]
        second = {**first, 'ndc': '00000000002'}
        third = {**first, 'ndc': '00000000003', 'ndc_label_name': 'Example Tablet 20 MG Oral',
                 'drug_tier': 'Non-Preferred', 'prior_authorization': True, 'step_therapy': True}
        rows, stats = P.extract_formulary_json(self.payload([first, second, third]), 'Fixture')
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0]['ndcs'], ['00000000001', '00000000002'])
        self.assertEqual(rows[0]['flags'], ['QL'])
        self.assertEqual(rows[1]['flags'], ['PA', 'ST', 'QL'])
        self.assertEqual(rows[1]['tier'], 'Non-Preferred')
        self.assertEqual(stats['input_records'], 3)
        self.assertEqual(stats['unique_ndcs'], 3)

    def test_json_does_not_infer_pa_from_nonpreferred_or_merge_coverage_conflicts(self) -> None:
        first = json.loads(self.payload())['Drug_Information'][0]
        row = {**first, 'drug_tier': 'State PDL Non-Preferred'}
        rows, _ = P.extract_formulary_json(self.payload([row]), 'Fixture')
        self.assertEqual(rows[0]['flags'], ['QL'])
        alias = {**first, 'ndc_label_name': 'Example Alternative Label'}
        rows, stats = P.extract_formulary_json(self.payload([first, alias]), 'Fixture')
        self.assertEqual(len(rows), 2)
        self.assertEqual(stats['unique_ndcs'], 1)
        with self.assertRaisesRegex(ValueError, 'conflicting coverage.*00000000001'):
            P.extract_formulary_json(self.payload([first, {**alias, 'prior_authorization': True}]), 'Fixture')

    def test_json_flags_both_readings_of_a_listed_contradictory_export(self) -> None:
        first = json.loads(self.payload())['Drug_Information'][0]
        other = {**first, 'drug_tier': 'State PDL Non-Preferred', 'quantity_limit': False}
        clean = {**first, 'ndc': '00000000002', 'ndc_label_name': 'Untouched Tablet'}
        rows, stats = P.extract_formulary_json(self.payload([first, other, clean]), 'Fixture', flag_conflicts=True)
        self.assertEqual(len(rows), 3)
        self.assertEqual([r.get('requiresPolicyReview', False) for r in rows], [True, True, False])
        self.assertEqual(stats['conflicting_ndcs'], ['00000000001'])
        many = [{**item, 'ndc': f'{n:011d}'} for n in range(P.MAX_CONTRADICTORY_NDCS + 1) for item in (first, other)]
        with self.assertRaisesRegex(ValueError, 'conflicting coverage'):
            P.extract_formulary_json(self.payload(many), 'Fixture', flag_conflicts=True)

    def test_json_rejects_wrong_profile_missing_empty_or_malformed_fields(self) -> None:
        with self.assertRaisesRegex(ValueError, 'profile'):
            P.extract_formulary_json(self.payload(), 'Another plan')
        with self.assertRaisesRegex(ValueError, 'Drug_Information'):
            P.extract_formulary_json(self.payload([]), 'Fixture')
        first = json.loads(self.payload())['Drug_Information'][0]
        for key, value in [('ndc', '123'), ('ndc', '٠٠٠٠٠٠٠٠٠٠١'), ('ndc_label_name', ''), ('drug_tier', 'Unknown tier'),
                           ('prior_authorization', 'false'), ('quantity_limit', None)]:
            with self.subTest(key=key):
                with self.assertRaises(ValueError):
                    P.extract_formulary_json(self.payload([{**first, key: value}]), 'Fixture')
        del first['step_therapy']
        with self.assertRaises(ValueError):
            P.extract_formulary_json(self.payload([first]), 'Fixture')

    def test_json_driver_scopes_identity_to_cited_url_and_writes_only_after_validation(self) -> None:
        url = 'https://fm.formularynavigator.com/FBO/4/VA%20Anthem%20Common%20Core%20Formulary.json'
        payload = self.payload().replace(b'Fixture', b'VA Anthem Cardinal Care Formulary')
        with TemporaryDirectory() as folder:
            root = Path(folder)
            source = root / 'source.bin'
            source.write_bytes(payload)
            sha = P.sha256_bytes(payload)
            index: dict = {}
            with patch.object(P, 'fetch', return_value=(source, sha, '2026-11-29T00:00:00Z')):
                P.process(url, root, True, index)
            self.assertEqual(index[url]['rows'], 1)
            self.assertEqual(index[url]['layout'], 'formularynavigator-json')
            source.write_bytes(self.payload())
            with patch.object(P, 'fetch', return_value=(source, 'bad', '2026-11-29T00:00:00Z')):
                with self.assertRaisesRegex(ValueError, 'profile'):
                    P.process(url, root, True, index)
            self.assertFalse((root / 'bad.json').exists())
            self.assertEqual(index[url]['sha256'], sha)


class SourceFetchReplay(unittest.TestCase):
    def test_unchanged_archive_refresh_preserves_fetch_date_but_new_bytes_do_not(self) -> None:
        url = 'https://example.com/pinned.pdf'
        data = b'%PDF-fixture'
        sha = P.sha256_bytes(data)
        captured = '2026-01-01T00:00:00Z'
        index = {url: {'sha256': sha, 'fetched_at': captured}}
        with TemporaryDirectory() as folder, patch.object(P, 'archived_bytes', return_value=data), \
                patch.object(P.time, 'strftime', return_value='2026-11-29T12:00:00Z'):
            for refresh in [False, True]:
                with self.subTest(refresh=refresh):
                    path, actual_sha, actual_date = P.fetch(url, Path(folder), refresh, index)
                    self.assertEqual(path.read_bytes(), data)
                    self.assertEqual(actual_sha, sha)
                    self.assertEqual(actual_date, captured)
            with patch.object(P, 'archived_bytes', return_value=b'%PDF-new edition'):
                _, changed_sha, changed_date = P.fetch(url, Path(folder), True, index)
            self.assertNotEqual(changed_sha, sha)
            self.assertEqual(changed_date, '2026-11-29T12:00:00Z')


class CareFirstRows(unittest.TestCase):
    def illinois_grid(self) -> tuple[list[tuple], list[tuple]]:
        words = [word(26, 57, 'Drug'), word(51, 57, 'Name'), word(382, 57, 'Tier'),
                 word(423, 57, 'Coverage'), word(470, 57, 'Requirements'),
                 word(536, 57, 'and'), word(556, 57, 'Limits'),
                 word(30, 80, 'Pain medicines'),
                 word(30, 108, 'celecoxib cap 50 mg'), word(387, 105, '1'),
                 word(434, 104, 'QL (60 capsules/30 days)'),
                 word(30, 133, 'HYDROCODONE/IBUPROFEN (hydrocodone-ibuprofen'),
                 word(30, 145, 'tab 5-200 mg)'), word(387, 130, '4'),
                 word(434, 131, 'PA, QL (120 tablets/30 days)'),
                 word(30, 170, 'ibuprofen tab 400 mg'), word(387, 167, '1'),
                 word(30, 710, 'KEY PA = Prior Authorization')]
        rects = [(x, lo, x, hi) for x in [362.1, 418.2] for lo, hi in
                 [(48.2, 71.3), (104.9, 130), (130, 166), (166, 190)]]
        return words, rects

    def test_illinois_prime_header_keeps_physical_products_and_limits(self) -> None:
        words, rects = self.illinois_grid()
        rows = P.parse_prime_words(words, rects)
        self.assertEqual([r['tier'] for r in rows], ['1', '4', '1'])
        self.assertEqual(rows[1]['drug'], 'HYDROCODONE/IBUPROFEN (hydrocodone-ibuprofen tab 5-200 mg)')
        self.assertEqual(rows[1]['flags'], ['PA', 'QL'])
        self.assertEqual(rows[2]['notes'], '')
        self.assertFalse(any('KEY' in r['drug'] or 'Pain medicines' in r['drug'] for r in rows))

    def test_illinois_prime_requires_complete_header_and_physical_rules(self) -> None:
        words, rects = self.illinois_grid()
        for missing in ['Coverage', 'Requirements', 'Tier']:
            with self.subTest(missing=missing):
                self.assertEqual(P.parse_prime_words([w for w in words if w[4] != missing], rects), [])
        self.assertEqual(P.parse_prime_words(words, []), [])

    def test_illinois_driver_fails_on_unreadable_grid_and_dispatches_pinned_url(self) -> None:
        words, rects = self.illinois_grid()
        document = MagicMock()
        document.__enter__.return_value = document
        document.__len__.return_value = 1
        for missing in ['Tier', 'Name', 'rules']:
            with self.subTest(missing=missing):
                page = SimpleNamespace(get_text=lambda mode: [w for w in words if w[4] != missing],
                    get_drawings=lambda: [] if missing == 'rules' else [{'rect': r} for r in rects])
                document.__iter__.return_value = iter([page])
                with patch('fitz.open', return_value=document):
                    with self.assertRaisesRegex(ValueError, 'Unrecognized Prime formulary grid'):
                        P.extract_prime_pdf(Path('fixture.pdf'))
        # The introduction also has a "Coverage Requirements and Limits" heading at the left.
        page = SimpleNamespace(get_text=lambda mode: [word(30, 60, 'Coverage'),
            word(80, 60, 'Requirements'), word(150, 60, 'Limits')], get_drawings=lambda: [])
        document.__iter__.return_value = iter([page])
        with patch('fitz.open', return_value=document):
            rows, stats = P.extract_prime_pdf(Path('fixture.pdf'))
        self.assertEqual(rows, [])
        self.assertEqual(stats['skipped_pages'], [1])
        url = 'https://www.myprime.com/content/dam/prime/memberportal/WebDocs/2026/Formularies/HIM/2026_IL_6T_HIM.pdf'
        with patch.object(P, 'extract_prime_pdf', return_value=([], {})) as reader:
            P.extract_pdf(Path('fixture.pdf'), source_url=url)
            reader.assert_called_once_with(Path('fixture.pdf'))

    def nc_grid(self) -> tuple[list[tuple], list[tuple]]:
        words: list[tuple] = []
        rects: list[tuple] = []
        for left, name_left in [(195.6, 25.6), (479.1, 309.1)]:
            words.extend([word(name_left+4, 132.5, 'Drug'), word(name_left+30, 132.5, 'Name')])
            headers = [('Drug', 123), ('Tier', 102), ('Specialty', 103), ('Prior', 123),
                       ('Review', 87), ('Restricted', 99), ('Access', 63), ('Quantity', 107),
                       ('Limits', 77), ('ACA', 124), ('Limited', 112), ('Distribution', 58)]
            offsets = [0, 0, 16, 32, 32, 48, 48, 64, 64, 80, 96, 96]
            for (text, y), dx in zip(headers, offsets):
                words.append((left + dx + .3, y, left + dx + 10.3, y + len(text)*1.5, text, 0, 0, 0))
            rects.extend((left+dx, 48.2, left+dx, 146.8) for dx in range(0, 97, 16))
            rects.append((name_left, 146.8, left, 146.8))
            rects.extend([(left, 146.8, left, 190), (left, 190, left, 220)])
        words.extend([word(30, 150, 'potassium'), word(30, 165, 'chloride'), word(201, 150, '1'),
                      word(213, 150, '•'), word(30, 195, 'PREVENTIVE'), word(201, 195, 'A'),
                      word(229, 195, '•'), word(277, 195, '•'), word(293, 195, '•'),
                      word(315, 150, 'CLOPIDOGREL'), word(484, 150, '2'), word(529, 150, '•'), word(545, 150, '•')])
        return words, rects

    def test_nc_rotated_columns_preserve_letter_tier_and_separate_indicators(self) -> None:
        words, rects = self.nc_grid()
        rows = P.parse_north_carolina_words(words, rects)
        self.assertEqual([r['tier'] for r in rows], ['1', 'A', '2'])
        self.assertEqual(rows[0]['drug'], 'potassium chloride')
        self.assertEqual(rows[0]['flags'], ['SP'])
        self.assertEqual(rows[1]['flags'], ['PA', 'LD'])
        self.assertIn('ACA', rows[1]['notes'])
        self.assertEqual(rows[2]['flags'], ['ST', 'QL'])

    def test_nc_unknown_headers_missing_rules_and_unknown_indicators_fail_closed(self) -> None:
        words, rects = self.nc_grid()
        self.assertEqual(P.parse_north_carolina_words(words, []), [])
        self.assertEqual(P.parse_north_carolina_words([w for w in words if w[4] != 'ACA'], rects), [])
        bad = words + [word(229, 150, 'X')]
        with self.assertRaisesRegex(ValueError, 'unexpected indicator'):
            P.parse_north_carolina_words(bad, rects)

    def test_nc_driver_does_not_silently_skip_an_unrecognized_main_grid(self) -> None:
        words, rects = self.nc_grid()
        for missing in ['ACA', 'Tier', 'Name']:
            with self.subTest(missing=missing):
                page = SimpleNamespace(get_text=lambda mode: [w for w in words if w[4] != missing],
                                       get_drawings=lambda: [{'rect': r} for r in rects])
                document = MagicMock()
                document.__enter__.return_value = document
                document.__iter__.return_value = iter([page])
                document.__len__.return_value = 1
                with patch('fitz.open', return_value=document):
                    with self.assertRaisesRegex(ValueError, 'Unrecognized North Carolina formulary grid'):
                        P.extract_prime_pdf(Path('fixture.pdf'), north_carolina=True)

    def test_ruled_rows_preserve_wrapped_drug_and_notes_without_contaminating_next_row(self) -> None:
        words = [word(90, 50, 'Drug'), word(120, 50, 'Name'), word(340, 50, 'Drug'),
                 word(370, 50, 'Tier'), word(410, 50, 'Requirements/Limits'),
                 word(95, 70, 'atorvastatin calcium tab 40 mg'), word(95, 82, '(base equivalent)'),
                 word(350, 75, 'Tier'), word(380, 75, '1'), word(415, 70, 'PA**'),
                 word(415, 82, 'if step not met'), word(95, 105, 'rosuvastatin tab 5 mg'),
                 word(350, 105, 'Tier'), word(380, 105, '2')]
        rows = P.parse_carefirst_words(words, [62, 98, 120])
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0]['drug'], 'atorvastatin calcium tab 40 mg (base equivalent)')
        self.assertEqual(rows[0]['flags'], ['PA'])
        self.assertEqual(rows[0]['notes'], 'PA** if step not met')
        self.assertEqual(rows[1]['drug'], 'rosuvastatin tab 5 mg')
        self.assertEqual(rows[1]['tier'], '2')

    def test_index_and_headerless_pages_never_become_tier_rows(self) -> None:
        words = [word(90, 10, 'atorvastatin ........ 49'), word(350, 10, 'Tier 1')]
        self.assertEqual(P.parse_carefirst_words(words, [1, 30]), [])

    def test_countycare_literal_status_and_wrapped_limits_stay_in_their_cells(self) -> None:
        words = [word(80, 50, 'Drug'), word(110, 50, 'Name'), word(350, 50, 'Drug'), word(380, 50, 'Tier'),
                 word(424, 50, 'Requirements/Limits'), word(80, 80, 'atorvastatin'), word(350, 80, 'Preferred'),
                 word(424, 80, 'QL'), word(80, 110, 'ROSUVASTATIN'), word(350, 110, 'Preferred-PA'),
                 word(424, 110, 'AGE (Min 6,'), word(424, 125, 'Max 18)')]
        self.assertEqual(P.parse_carefirst_words(words, [70, 100, 140]), [])
        rows = P.parse_carefirst_words(words, [70, 100, 140], preferred_tiers=True)
        self.assertEqual([r['tier'] for r in rows], ['Preferred', 'Preferred-PA'])
        self.assertEqual(rows[0]['flags'], ['QL'])
        self.assertEqual(rows[1]['flags'], ['PA', 'AGE'])
        self.assertEqual(rows[1]['notes'], 'AGE (Min 6, Max 18)')

    def test_countycare_rejects_unknown_or_missing_physical_tier_cells(self) -> None:
        import fitz
        for status in ['Unknown', None]:
            page = MagicMock()
            page.get_text.return_value = [word(80, 50, 'Drug'), word(110, 50, 'Name'), word(350, 50, 'Drug'),
                                          word(380, 50, 'Tier'), word(424, 50, 'Requirements/Limits'), word(80, 80, 'drug')]
            if status:
                page.get_text.return_value.append(word(350, 80, status))
            page.get_drawings.return_value = [{'items': [('re', fitz.Rect(350, 70, 424, 100))]}] if status else []
            document = MagicMock()
            document.__enter__.return_value = document
            document.__len__.return_value = 1
            document.__iter__.return_value = iter([page])
            with patch.object(fitz, 'open', return_value=document):
                with self.assertRaisesRegex(ValueError, 'CountyCare tier cells?'):
                    P.extract_countycare_pdf(Path('fixture.pdf'))

    def test_generic_tiered_parser_still_skips_compact_and_spaced_index_leaders(self) -> None:
        for dots in ['.......', '. . . . .']:
            rows, _ = P.parse_tiered_page(f'Drug Name                       Tier   Requirements\ndoxycycline {dots}          3\n', None)
            self.assertEqual(rows, [])

    def test_product_description_lists_keep_headings_out_of_names_and_read_tier_zero(self) -> None:
        pad = ' ' * 40
        page = (f'Product Description{pad}Tier{pad}Limits/Restrictions/Notes\n'
                'ANORECTAL - HEMORRHOIDAL RECTAL GLUCOCORTICOID-LOCAL\nANESTHETIC COMB\n'
                f'lidocaine-hc 3-0.5% cream inner{pad}1\n'
                f'CHELATING AGENTS - LEAD POISONING\nCHEMET{pad}3\n'
                f'camrese{pad}0{pad}Covered in full; PV\n')
        rows, _ = P.parse_tiered_page(page, None)
        self.assertEqual([(r['drug'], r['tier'], r['section']) for r in rows], [
            ('lidocaine-hc 3-0.5% cream inner', '1', 'ANORECTAL - HEMORRHOIDAL RECTAL GLUCOCORTICOID-LOCAL ANESTHETIC COMB'),
            ('CHEMET', '3', 'CHELATING AGENTS - LEAD POISONING'),
            ('camrese', '0', 'CHELATING AGENTS - LEAD POISONING')])
        # a "Drug Name" list keeps wrapped all-caps brand names and never reads 0 as a tier
        rows, _ = P.parse_tiered_page(f'Drug Name{pad}Tier{pad}Requirements\nADVAIR DISKUS\nINHALATION POWDER{pad}3\nfoo{pad}0\n', None)
        self.assertEqual([(r['drug'], r['tier']) for r in rows], [('ADVAIR DISKUS INHALATION POWDER', '3')])

    def test_product_description_lists_keep_wrapped_caps_product_names(self) -> None:
        # Excellus Metal Plans p.20: a three-line XPOVIO name carries its tier on the middle line
        pad = ' ' * 40
        page = (f'Product Description{pad}Tier{pad}Limits/Restrictions/Notes\n'
                'ANTINEOPLASTIC - ER AND CRBN HETEROBIFUNCTIONAL PROTEIN\nDEGRADER\n'
                f'VEPPANU{pad}3{pad}PA; QL\n'
                'ANTINEOPLASTIC - EXPORTIN-1 (XPO1) INHIBITORS\n'
                'XPOVIO ORAL TABLET 100 MG/WEEK (50 MG X 2), 40MG TWICE WEEK (40\n'
                f'MG X 2), 60 MG/WEEK (60 MG X 1), 60MG TWICE WEEK (120 MG/WEEK),{pad}3{pad}PA; QL\n'
                '80 MG/WEEK (40 MG X 2), 80MG TWICE WEEK (160 MG/WEEK)\n'
                f'XPOVIO ORAL TABLET 40 MG/WEEK (10 MG X 4){pad}3{pad}PA; QL\n'
                'ANTINEOPLASTIC - FIBROBLAST GROWTH FACTOR RECEPTOR (FGFR)\n'
                f'BALVERSA{pad}3\n')
        rows, _ = P.parse_tiered_page(page, None)
        self.assertEqual([(r['drug'], r['section']) for r in rows], [
            ('VEPPANU', 'ANTINEOPLASTIC - ER AND CRBN HETEROBIFUNCTIONAL PROTEIN DEGRADER'),
            ('XPOVIO ORAL TABLET 100 MG/WEEK (50 MG X 2), 40MG TWICE WEEK (40 MG X 2), 60 MG/WEEK (60 MG X 1), '
             '60MG TWICE WEEK (120 MG/WEEK), '
             '80 MG/WEEK (40 MG X 2), 80MG TWICE WEEK (160 MG/WEEK)', 'ANTINEOPLASTIC - EXPORTIN-1 (XPO1) INHIBITORS'),
            ('XPOVIO ORAL TABLET 40 MG/WEEK (10 MG X 4)', 'ANTINEOPLASTIC - EXPORTIN-1 (XPO1) INHIBITORS'),
            ('BALVERSA', 'ANTINEOPLASTIC - FIBROBLAST GROWTH FACTOR RECEPTOR (FGFR)')])
        self.assertIn('80MG TWICE WEEK', rows[1]['raw'])

    def test_title_case_class_headings_stay_out_of_lower_case_generic_names(self) -> None:
        # Excellus Medicare 5T: Title Case class headings sit on their own untiered lines
        pad = ' ' * 40
        page = (f'DRUG\tNAME{pad}DRUG\tTIER{pad}REQUIREMENTS/LIMITS\n'
                'Histamine2 (H2) Receptor Antagonists\n'
                f'cimetidine\ttablet{pad}2\n'
                'Proton Pump Inhibitors\n'
                'esomeprazole\tmagnesium\toral\tcapsule,delayed\n'
                f'release(dr/ec){pad}4{pad}QL (60 EA per 30 days)\n'
                'Sodium-Glucose Co-Transporter 2 Inhibitors\n(Sglt2i)\n'
                f'FARXIGA{pad}3\n')
        rows, _ = P.parse_tiered_page(page, None)
        self.assertEqual([(r['drug'], r['tier'], r['section']) for r in rows], [
            ('cimetidine tablet', '2', 'Histamine2 (H2) Receptor Antagonists'),
            ('esomeprazole magnesium oral capsule,delayed release(dr/ec)', '4', 'Proton Pump Inhibitors'),
            ('FARXIGA', '3', 'Sodium-Glucose Co-Transporter 2 Inhibitors (Sglt2i)')])
        # a Title Case line carrying a strength is a wrapped name, not a heading
        rows, _ = P.parse_tiered_page(f'Drug Name{pad}Tier{pad}Notes\nInsulin Lispro 100 units/mL\npen{pad}3\nfoo bar{pad}1\n', None)
        self.assertEqual(rows[0]['drug'], 'Insulin Lispro 100 units/mL pen')

    def test_empty_specialized_parse_or_font_exception_recovers_through_independent_reader(self) -> None:
        scan = P.PageScan()
        scan.spans = [(1, 1, 'plain text still looks populated ' * 20)]
        class Document:
            def __getitem__(self, index: int) -> object:
                return object()
            def close(self) -> None:
                return None
        modules = {'pypdf': SimpleNamespace(PdfReader=lambda _path: SimpleNamespace(pages=[object()])),
                   'fitz': SimpleNamespace(open=lambda _path: Document())}
        for error in [None, ZeroDivisionError('font height')]:
            with self.subTest(error=error), patch.dict('sys.modules', modules), \
                 patch.object(P, 'scan_page', return_value=scan, side_effect=error), \
                 patch.object(P, 'detect_layout', return_value=('bcbs', 1)), \
                 patch.object(P, 'parse_bcbs_page', return_value=[]), \
                 patch.object(P, 'extract_carefirst_page', return_value=[{'drug': 'atorvastatin', 'tier': '1'}]):
                rows, stats = P.extract_pdf(Path('fixture.pdf'))
                self.assertEqual(rows, [{'drug': 'atorvastatin', 'tier': '1', 'page': 1}])
                self.assertEqual(stats['layouts'], {'carefirst-mupdf': 1})

    def test_blank_page_preserves_inherited_tiers_but_index_clears_them(self) -> None:
        for gap, expected in [('', ['first drug', 'third drug']), ('Index\nfirst drug .......... 2', ['first drug'])]:
            with self.subTest(gap=gap):
                texts = ['Drug Name          Tier          Requirements\nfirst drug          1', gap, 'third drug          2']
                pages = [SimpleNamespace(extract_text=lambda *args, _text=t, **kwargs: _text) for t in texts]
                document = MagicMock()
                document.__getitem__.return_value = SimpleNamespace(get_text=lambda: gap)
                modules = {'pypdf': SimpleNamespace(PdfReader=lambda _path: SimpleNamespace(pages=pages)),
                           'fitz': SimpleNamespace(open=lambda _path: document)}
                with patch.dict('sys.modules', modules), patch.object(P, 'scan_page', return_value=[]), \
                     patch.object(P, 'detect_layout', return_value=None), patch.object(P, 'extract_carefirst_page', return_value=[]):
                    rows, _stats = P.extract_pdf(Path('fixture.pdf'))
                self.assertEqual([r['drug'] for r in rows], expected)


class MassHealthAlphabeticRows(unittest.TestCase):
    def test_wrapped_limits_brand_markers_and_footer_separation(self) -> None:
        blocks = [(36, 40, 290, 65, 'potassium chloride 40 mEq powder packet - PA;\nA90; See Table 83, Page 938'),
                  (312, 40, 560, 65, 'Klor-Con (potassium chloride extended-release\ntablet); #, A90'),
                  (36, 80, 290, 95, 'clopidogrel; A90; See Table 58, Page 697'),
                  (46, 97, 290, 108, 'continued note from a separate PDF block'),
                  (36, 774, 290, 785, '68\nNovember 16, 2026'),
                  (36, 30, 60, 38, 'K')]
        rows = P.parse_mhdl_alphabetic_blocks(blocks, 792)
        self.assertEqual(len(rows), 3)
        self.assertEqual(rows[0]['drug'], 'potassium chloride 40 mEq powder packet')
        self.assertEqual(rows[0]['flags'], ['PA'])
        self.assertEqual(rows[1]['drug'], 'clopidogrel')
        self.assertEqual(rows[1]['flags'], [])
        self.assertIn('continued note', rows[1]['notes'])
        self.assertIn('particular form lacks', rows[2]['notes'])
        self.assertEqual(rows[2]['flags'], ['PA'])

    def test_cross_page_indented_line_extends_previous_row_without_becoming_a_drug(self) -> None:
        prior = {'raw': 'drug - PA;', 'page': 20}
        rows = P.parse_mhdl_alphabetic_blocks([(46, 40, 290, 65, '> 4 units/28 days; A90'),
                                               (36, 80, 290, 95, 'next drug')], 792, prior)
        self.assertEqual([r['drug'] for r in rows], ['next drug'])
        self.assertIn('> 4 units/28 days', prior['notes'])
        self.assertEqual(prior['page'], 20)

    def test_conditional_pa_keeps_its_threshold(self) -> None:
        rows = P.parse_mhdl_alphabetic_blocks([(36, 40, 290, 70, 'drug oral solution - PA > 4 units/28 days; A90')], 792)
        self.assertEqual(rows[0]['drug'], 'drug oral solution')
        self.assertIn('PA > 4 units/28 days', rows[0]['notes'])

    def test_stops_before_clinical_criteria(self) -> None:
        page = SimpleNamespace(rect=SimpleNamespace(height=792), get_text=lambda mode=None:
            {'blocks': [{'lines': [{'bbox': (36, 40, 290, 60), 'spans': [{'text': 'clopidogrel; A90'}]}]}]}
            if mode else 'Alphabetic List \nA')
        contents = SimpleNamespace(get_text=lambda: 'Therapeutic Class and Clinical Criteria Tables\nAlphabetic List .... 20')
        policy = SimpleNamespace(get_text=lambda: 'Therapeutic Class and Clinical Criteria Tables')
        class Document(list):
            def __enter__(self) -> object:
                return self
            def __exit__(self, *args: object) -> None:
                return None
        with patch.dict('sys.modules', {'fitz': SimpleNamespace(open=lambda _: Document([contents, page, policy]))}):
            rows, stats = P.extract_mhdl_pdf(Path('fixture.pdf'))
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]['page'], 2)
        self.assertEqual(stats['table_pages'], 1)


class SourceRxRows(unittest.TestCase):
    def test_rotated_columns_keep_bullets_out_of_tier_and_join_name(self) -> None:
        words = []
        lines = []
        for left in [25, 315]:
            words += [word(left, 132, 'Drug'), word(left + 26, 132, 'Name')]
            columns = [left + 150 + 20 * i for i in range(6)]
            for x, label in zip(columns, ['Tier', 'Authorization', 'Therapy', 'Dispensing', 'Preventive', 'Distribution']):
                words.append(word(x + 2, 90, label))
            words.append(word(columns[3] + 2, 70, 'Limits'))
            for x in columns:
                lines.append((x, 48, 147))
                lines.extend([(x, 147, 190), (x, 190, 220)])
            words += [word(left + 5, 150, 'potassium chloride tab er'), word(left + 5, 166, '20 meq'),
                      word(columns[0] + 5, 160, '1'), word(columns[1] + 5, 160, '•'),
                      word(columns[3] + 5, 160, '30/30'), word(left + 5, 196, 'clopidogrel 75 mg'),
                      word(columns[0] + 5, 196, '1')]
        rows = P.parse_sourcerx_words(words, lines)
        self.assertEqual(len(rows), 4)
        self.assertEqual(rows[0]['drug'], 'potassium chloride tab er 20 meq')
        self.assertEqual(rows[0]['tier'], '1')
        self.assertEqual(rows[0]['flags'], ['PA', 'QL'])
        self.assertEqual(rows[0]['notes'], 'PA; QL: 30/30')
        self.assertEqual(rows[1]['flags'], [])
        self.assertEqual(P.parse_sourcerx_words([w for w in words if w[4] != 'Authorization'], lines), [])


class AlabamaRows(unittest.TestCase):
    def test_numeric_tier_is_source_scoped_and_wrapped_limits_survive(self) -> None:
        words = [word(29, 60, 'Drug'), word(54, 60, 'Name'), word(363, 60, 'Drug'),
                 word(390, 60, 'Tier'), word(450, 60, 'Requirements/Limits'),
                 word(30, 80, 'potassium chloride tab er'), word(30, 92, '20 meq'),
                 word(388, 86, '2'), word(420, 80, 'QL (30 tablets/'), word(420, 92, '30 days)'),
                 word(30, 114, 'clopidogrel tab 75 mg'), word(388, 114, '1')]
        self.assertEqual(P.parse_carefirst_words(words, [75, 105, 130]), [])
        rows = P.parse_carefirst_words(words, [75, 105, 130], numeric_tiers=True, column_edges=(361, 417))
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0]['drug'], 'potassium chloride tab er 20 meq')
        self.assertEqual(rows[0]['tier'], '2')
        self.assertEqual(rows[0]['notes'], 'QL (30 tablets/ 30 days)')
        self.assertEqual(rows[0]['flags'], ['QL'])
        self.assertEqual(rows[1]['tier'], '1')

    def test_pdl_columns_preserve_pa_and_clinical_criteria_without_none_rows(self) -> None:
        def span(x: float, y: float, text: str, bold: bool = False) -> tuple:
            return (x, y, x + 100, y + 10, text, 'Arial-BoldMT' if bold else 'ArialMT')
        spans = [span(254, 40, 'Preferred Generic', True), span(436, 34, 'Non-Preferred Brand or', True),
                 span(220, 59, 'Platelet inhibitors', True), span(32, 82, 'none'),
                 span(199, 82, 'clopidogrel'), span(404, 82, 'Plavix*'),
                 span(32, 102, 'Example cc'), span(199, 102, 'generic'), span(404, 102, 'PA generic')]
        rows = P.parse_alabama_pdl_spans(spans, [58, 78, 98, 118])
        self.assertEqual(len(rows), 5)
        self.assertEqual(rows[0]['drug'], 'clopidogrel')
        self.assertEqual(rows[0]['flags'], [])
        self.assertEqual(rows[0]['section'], 'Platelet inhibitors')
        self.assertEqual(rows[1]['flags'], ['PA'])
        self.assertIn('clinical criteria apply', rows[2]['notes'])
        self.assertEqual(rows[2]['flags'], [])
        self.assertEqual(P.parse_alabama_pdl_spans(spans[2:], [58, 78, 98, 118]), [])
        # A grey class header may include regular-font policy prose; never emit it as a drug.
        spans.append(span(220, 69, 'Availability depends on indication'))
        rows = P.parse_alabama_pdl_spans(spans, [58, 80, 98, 118], [(58, 80)])
        self.assertEqual(len(rows), 5)
        self.assertIn('Availability depends', rows[0]['section'])


class DistrictRows(unittest.TestCase):
    def test_pdl_bullets_wrap_within_their_column_and_table_border(self) -> None:
        lines = [(54, 42, 500, 54, 'Platelet inhibitors'), (155, 72, 205, 87, 'Preferred'),
                 (357, 72, 507, 87, 'Requires Prior Authorization'),
                 (55, 92, 190, 105, '• clopidogrel'), (307, 92, 315, 105, '•'),
                 (325, 92, 400, 105, 'Plavix'),
                 (307, 106, 500, 118, '(brand)'), (55, 125, 200, 137, '• aspirin-dipyridamole'),
                 (54, 165, 500, 178, 'Next class heading'), (55, 760, 200, 775, 'Page 22')]
        rows = P.parse_dc_pdl_lines(lines, [89, 150], [(306, 70, 150)])
        self.assertEqual([r['drug'] for r in rows], ['clopidogrel', 'aspirin-dipyridamole', 'Plavix (brand)'])
        self.assertEqual(rows[0]['flags'], [])
        self.assertEqual(rows[2]['flags'], ['PA'])
        self.assertEqual(rows[0]['section'], 'Platelet inhibitors')
        self.assertEqual(P.parse_dc_pdl_lines(lines[3:], [89, 150], [(306, 70, 150)]), [])

    def test_amerihealth_status_and_wrapped_notes_are_separate_from_names(self) -> None:
        words = [word(34, 108, 'Drug'), word(328, 108, 'Tier'), word(408, 108, 'Notes'),
                 word(34, 130, 'potassium chloride oral packet'), word(34, 142, '20 meq'),
                 word(338, 136, 'F'), word(408, 130, 'QL (150 EA per'), word(408, 142, '30 days)'),
                 word(34, 166, 'example brand'), word(338, 166, 'NF'),
                 word(34, 190, 'state carve-out drug'), word(338, 190, 'CO')]
        rows = P.parse_amerihealth_words(words, [125, 158, 182, 210], [278, 405])
        self.assertEqual(len(rows), 3)
        self.assertEqual(rows[0]['drug'], 'potassium chloride oral packet 20 meq')
        self.assertEqual(rows[0]['notes'], 'QL (150 EA per 30 days)')
        self.assertEqual(rows[0]['flags'], ['QL'])
        self.assertEqual(rows[1]['flags'], ['PA'])
        self.assertEqual(rows[2]['tier'], 'CO')
        self.assertEqual(rows[2]['flags'], [])
        self.assertEqual(P.parse_amerihealth_words(words[3:], [125, 158, 182, 210], [278, 405]), [])


class KaiserRows(unittest.TestCase):
    def test_mixed_tiers_preserve_medical_benefit_and_wrapped_rows(self) -> None:
        words = [word(170, 70, 'Name of drug'), word(380, 70, 'Drug Tier'),
                 word(455, 70, 'Restrictions/Limits'), word(56, 87, 'furosemide'),
                 word(358, 87, '1, 3'), word(450, 87, 'MB'),
                 word(56, 110, 'potassium chloride'), word(358, 110, '1, 2, 3, MSD'),
                 word(450, 110, 'MB'), word(56, 137, 'wrapped drug'),
                 word(56, 149, 'oral tablet'), word(358, 137, '3'),
                 word(450, 137, 'PA,'), word(450, 149, 'QL'),
                 word(56, 170, 'invalid drug'), word(358, 170, 'MB')]
        rows = P.parse_kaiser_words(words, [84, 104, 132, 165, 190], [356, 447])
        self.assertEqual([r['drug'] for r in rows], ['furosemide', 'potassium chloride', 'wrapped drug oral tablet'])
        self.assertEqual([r['tier'] for r in rows], ['1, 3', '1, 2, 3, MSD', '3'])
        self.assertEqual(rows[0]['notes'], 'MB')
        self.assertEqual(rows[0]['flags'], ['MB'])
        self.assertEqual(rows[2]['flags'], ['PA', 'QL'])
        self.assertEqual(P.parse_kaiser_words(words[3:], [84, 104, 132, 165], [356, 447]), [])
        self.assertEqual(P.parse_kaiser_words(words, [84, 104, 132, 165], []), [])

    def test_shaded_class_rectangles_close_rows_on_both_sides(self) -> None:
        words = [word(170, 70, 'Name of drug'), word(380, 70, 'Drug Tier'),
                 word(455, 70, 'Restrictions/Limits'), word(56, 90, 'first drug'),
                 word(358, 90, '1'), word(56, 113, 'DIURETICS'),
                 word(56, 140, 'second drug'), word(358, 140, '2')]
        def drawing(x: float, y: float, width: float, height: float) -> dict:
            return {'rect': SimpleNamespace(x0=x, y0=y, x1=x+width, y1=y+height,
                                            width=width, height=height)}
        drawings = [drawing(54, 84, 501, 0), drawing(54, 109, 501, 20),
                    drawing(54, 164, 501, 0), drawing(356, 65, .8, 19), drawing(447, 65, .8, 19)]
        page = SimpleNamespace(get_text=lambda _kind: words, get_drawings=lambda: drawings)
        document = MagicMock()
        document.__enter__.return_value = document
        document.__len__.return_value = 1
        document.__iter__.return_value = iter([page])
        with patch.dict('sys.modules', {'fitz': SimpleNamespace(open=lambda _path: document)}):
            rows, stats = P.extract_kaiser_pdf(Path('fixture.pdf'))
        self.assertEqual([r['drug'] for r in rows], ['first drug', 'second drug'])
        self.assertEqual([r['tier'] for r in rows], ['1', '2'])
        self.assertEqual(rows[1]['section'], 'DIURETICS')
        self.assertEqual(stats['table_pages'], 1)


    def test_a_narrower_table_reads_and_a_short_rule_does_not_split_a_row(self) -> None:
        # The 12/01/2026 Mid-Atlantic edition draws its row rules 455 points wide; earlier ones drew 501.
        words = [word(170, 70, 'Name of drug'), word(380, 70, 'Drug Tier'),
                 word(455, 70, 'Restrictions/Limits'), word(56, 90, 'first drug'),
                 word(56, 102, 'oral tablet'), word(358, 90, '1'),
                 word(56, 128, 'second drug'), word(358, 128, '2')]
        def drawing(x: float, y: float, width: float, height: float) -> dict:
            return {'rect': SimpleNamespace(x0=x, y0=y, x1=x+width, y1=y+height,
                                            width=width, height=height)}
        drawings = [drawing(54, 84, 455, 0), drawing(54, 100, 200, 0), drawing(54, 118, 455, 0),
                    drawing(54, 150, 455, 0), drawing(356, 65, .8, 19), drawing(447, 65, .8, 19)]
        page = SimpleNamespace(get_text=lambda _kind: words, get_drawings=lambda: drawings)
        document = MagicMock()
        document.__enter__.return_value = document
        document.__len__.return_value = 1
        document.__iter__.return_value = iter([page])
        with patch.dict('sys.modules', {'fitz': SimpleNamespace(open=lambda _path: document)}):
            rows, _ = P.extract_kaiser_pdf(Path('fixture.pdf'))
        self.assertEqual([r['drug'] for r in rows], ['first drug oral tablet', 'second drug'])
        self.assertEqual([r['tier'] for r in rows], ['1', '2'])


class UhcRows(unittest.TestCase):
    def test_independent_halves_wrapping_and_class_boundaries(self) -> None:
        def line(x: float, y: float, text: str, bold: bool = False) -> tuple:
            return (x, y, x + 20, y + 10, text, bold)
        lines = [line(38, 38, 'Drug Name'), line(198, 38, 'Drug'), line(230, 38, 'Requirements'),
                 line(314, 38, 'Drug Name'), line(474, 38, 'Drug'), line(506, 38, 'Requirements'),
                 line(29, 65, 'g'), line(38, 65, 'clopidogrel bisulfate oral'), line(209, 65, '1'),
                 line(38, 85, 'New class', True), line(38, 105, 'wrapped drug'), line(38, 117, 'dispersible'),
                 line(209, 105, '2'), line(230, 105, 'PA,'), line(230, 117, 'QL'),
                 line(314, 65, 'PLAVIX'), line(485, 65, 'E'), line(506, 65, 'ST'),
                 line(314, 87, 'next drug'), line(485, 87, '3'), line(38, 750, 'footer')]
        rows = P.parse_uhc_lines(lines)
        self.assertEqual([r['drug'] for r in rows], ['clopidogrel bisulfate oral', 'wrapped drug dispersible', 'PLAVIX', 'next drug'])
        self.assertEqual([r['tier'] for r in rows], ['1', '2', 'E', '3'])
        self.assertEqual(rows[1]['flags'], ['PA', 'QL'])
        self.assertEqual(rows[1]['section'], 'New class')
        self.assertEqual(P.parse_uhc_lines(lines[6:]), [])

    def test_pdp_keeps_bold_brands_and_wrapped_names_but_rejects_appendices(self) -> None:
        def line(x: float, y: float, text: str, bold: bool = False) -> tuple:
            return (x, y, x + 20, y + 10, text, bold)
        lines = [line(65, 78, 'Drug name'), line(359, 67, 'Brand'),
                 line(414, 85, 'tier'), line(453, 73, 'Coverage rules'),
                 line(55, 110, 'C1'), line(65, 109, 'clopidogrel 75 mg oral tablet'),
                 line(380, 109, 'G'), line(428, 109, '1'), line(453, 109, 'QL'),
                 line(65, 132, 'Cardiovascular drugs', True), line(65, 158, 'BRAND (Oral Capsule', True),
                 line(65, 170, 'Extended Release)', True), line(380, 158, 'B'),
                 line(428, 158, '3'), line(453, 158, 'PA;'), line(453, 170, 'QL')]
        rows = P.parse_uhc_pdp_lines(lines, [(130, 150)])
        self.assertEqual([r['drug'] for r in rows], ['clopidogrel 75 mg oral tablet', 'BRAND (Oral Capsule Extended Release)'])
        self.assertEqual([r['tier'] for r in rows], ['1', '3'])
        self.assertEqual([r['generic'] for r in rows], [True, False])
        self.assertEqual(rows[1]['flags'], ['PA', 'QL'])
        self.assertEqual(rows[1]['section'], 'Cardiovascular drugs')
        for missing in ['tier', 'Brand', 'Coverage rules', 'Drug name']:
            self.assertEqual(P.parse_uhc_pdp_lines([l for l in lines if l[4] != missing], []), [])


class PdlColumnRows(unittest.TestCase):
    def test_a_column_heading_repeated_inside_a_table_is_not_a_product(self) -> None:
        text = "\n".join([
            "Preferred Agents                       Non-Preferred Agents",
            "clopidogrel                            Plavix",
            "Preferred Agents – PA Required         Non-Preferred Agents – PA Required",
            "prasugrel                              Brilinta",
        ])
        rows, _cols = P.parse_pdlcols_page(text, None)
        self.assertEqual([r['drug'] for r in rows], ['clopidogrel', 'Plavix', 'prasugrel', 'Brilinta'])


    def test_a_line_closing_a_parenthesis_joins_its_row_with_its_limits(self) -> None:
        text = "\n".join([
            "Preferred Agents                       Non-Preferred Agents",
            "ziprasidone capsule                    ZYPREXA ZYDIS 5 MG (brand for",
            "quetiapine tablet                      olanzapine) - Tier 2; PA; AL",
        ])
        rows, _cols = P.parse_pdlcols_page(text, None)
        self.assertEqual([r['drug'] for r in rows],
                         ['ziprasidone capsule', 'ZYPREXA ZYDIS 5 MG (brand for olanzapine) - Tier 2; PA; AL', 'quetiapine tablet'])
        self.assertEqual(rows[1]['flags'], ['PA', 'AL'])
        self.assertEqual(rows[2]['flags'], [])

    def test_an_index_page_is_recognized_by_its_dot_leaders(self) -> None:
        index = "\n".join(f"drug {n}..............................{n}" for n in range(12))
        self.assertTrue(P._index_page(index))
        self.assertFalse(P._index_page("Preferred Agents   Non-Preferred Agents\nclopidogrel   Plavix"))


class RuledPlanRows(unittest.TestCase):
    def test_ohio_status_columns_stop_before_criteria_and_preserve_wrapped_names(self) -> None:
        words = [word(42, 85, 'Preferred'), word(100, 85, 'Agents'), word(389, 85, 'Non-Preferred'), word(480, 85, 'Agents'),
                 word(42, 100, '(no PA required unless noted)'), word(389, 100, '(PA required)'),
                 word(42, 117, 'clopidogrel 75mg'), word(389, 117, 'clopidogrel 300mg'),
                 word(42, 138, 'wrapped product'), word(42, 150, 'oral tablet PA'),
                 word(36, 173, 'Length'), word(90, 173, 'of Authorization: 365 days'),
                 word(42, 197, 'Treatment failure with preferred drug')]
        rects = [(383.8, 84, 384.2, 115), (36, 116, 36.5, 135), (36, 135, 36.5, 168), (36, 190, 36.5, 220)]
        rows = P.parse_ohio_words(words, rects)
        self.assertEqual([r['drug'] for r in rows], ['clopidogrel 75mg', 'clopidogrel 300mg', 'wrapped product oral tablet PA'])
        self.assertEqual([r['flags'] for r in rows], [[], ['PA'], ['PA']])
        self.assertEqual(P.parse_ohio_words(words[4:], rects), [])
        self.assertEqual(P.parse_ohio_words([w for w in words if w[4] != '(PA required)'], rects), [])

    def test_ohio_reads_each_table_once_when_two_share_a_page(self) -> None:
        # No criteria prose separates these tables, so the first heading must stop at the second.
        heading = lambda y: [word(42, y, 'Preferred'), word(100, y, 'Agents'), word(389, y, 'Non-Preferred'),
                             word(480, y, 'Agents'), word(42, y + 15, '(no PA required unless noted)'),
                             word(389, y + 15, '(PA required)')]
        words = heading(85) + [word(42, 117, 'bupropion XL'), word(389, 117, 'Forfivo XL')]
        words += heading(150) + [word(42, 182, 'citalopram tab'), word(389, 182, 'citalopram cap')]
        rects = [(383.8, 84, 384.2, 115), (36, 116, 36.5, 135), (383.8, 149, 384.2, 180),
                 (36, 149, 36.5, 180), (36, 181, 36.5, 200)]
        rows = P.parse_ohio_words(words, rects)
        self.assertEqual([r['drug'] for r in rows], ['bupropion XL', 'Forfivo XL', 'citalopram tab', 'citalopram cap'])

    def test_georgia_nonpreferred_does_not_imply_pa_and_ql_is_independent(self) -> None:
        words = [word(254, 197, 'Preferred'), word(310, 197, 'Non-Preferred'), word(429, 197, 'PA'), word(510, 197, 'QLL'),
                 word(56, 213, 'potassium chloride generic'), word(274, 213, 'P'),
                 word(56, 234, 'clopidogrel generic'), word(274, 234, 'P'), word(510, 234, 'QLL'),
                 word(56, 254, 'NONPREFERRED'), word(339, 254, 'NP'),
                 word(56, 274, 'RESTRICTED'), word(339, 274, 'NP'), word(429, 274, 'PA***')]
        words.insert(0, word(80, 120, 'Preferred'))  # prose legend precedes the table header
        rows = P.parse_georgia_words(words, [210, 230, 250, 270, 290])
        self.assertEqual([r['flags'] for r in rows], [[], ['QL'], [], ['PA']])
        self.assertEqual(rows[2]['status'], 'NP')
        self.assertTrue(all(r['tier'] is None for r in rows))
        self.assertEqual(P.parse_georgia_words(words[5:], [210, 230, 250, 270, 290]), [])

    def test_caresource_requires_wrapped_header_and_preserves_numeric_otc_tiers(self) -> None:
        words = [word(34, 32, 'Drug'), word(64, 32, 'Name'), word(176, 32, 'Tier'),
                 word(220, 32, 'Restrictions'), word(285, 32, '/'), word(220, 47, 'Limits'),
                 word(34, 68, 'potassium chloride oral'), word(34, 82, 'tablet extended release'),
                 word(34, 96, '10 meq, 20 meq, 8 meq'), word(184, 82, '1'),
                 word(34, 124, 'OTC PRODUCT'), word(176, 124, 'OTC'), word(220, 124, 'QL (30/30 days)')]
        rects = [(155.5, 65, 218, 116), (155.5, 116, 218, 145)]
        rows = P.parse_anthem_words(words, rects, caresource=True)
        self.assertEqual([r['tier'] for r in rows], ['1', 'OTC'])
        self.assertIn('20 meq, 8 meq', rows[0]['drug'])
        self.assertEqual(P.parse_anthem_words(words, rects), [])
        self.assertEqual(P.parse_anthem_words([w for w in words if w[4] != 'Limits'], rects, caresource=True), [])

    def test_texas_stops_before_new_section_criteria_and_footer_and_retains_wrapping(self) -> None:
        words = [word(100, 100, 'PREFERRED'), word(170, 100, 'AGENTS'), word(369, 100, 'NON-PREFERRED'), word(470, 100, 'AGENTS'),
                 word(78, 82, 'Treatment failure with preferred drug'),
                 word(78, 118, 'clopidogrel'), word(324, 118, 'PLAVIX'), word(324, 130, '(clopidogrel)'),
                 word(78, 149, 'See separate Preferred Prenatal Vitamins listing.'),
                 word(78, 178, 'NEXT SECTION'), word(78, 200, 'PA CRITERIA'), word(78, 220, 'Treatment failure'),
                 word(78, 715, 'To verify formulary coverage')]
        rectangles = [(72, 114, 72.5, 142), (72, 142, 72.5, 165), (72, 175, 72.5, 190),
                      (72, 195, 72.5, 235), (72, 700, 72.5, 735)]
        rectangles += [(551.4, lo, 551.9, hi) for lo, hi in [(114, 142), (142, 165), (175, 190), (195, 235), (700, 735)]]
        rectangles += [(318, 99, 318.5, 113)]
        rows = P.parse_texas_words(words, rectangles, [175])
        self.assertEqual([r['drug'] for r in rows], ['clopidogrel', 'PLAVIX (clopidogrel)'])
        self.assertEqual([r['status'] for r in rows], ['Preferred', 'Non-preferred'])
        self.assertEqual(rows[1]['flags'], ['PA'])
        self.assertEqual(P.parse_texas_words(words[4:], rectangles, [175]), [])
        # A continuing class can restart PA criteria without another green title band.
        no_band = P.parse_texas_words(words, rectangles, [], [(175, 190)])
        self.assertEqual([r['drug'] for r in no_band], ['clopidogrel', 'PLAVIX (clopidogrel)'])
        continuation = P.parse_texas_words(words[4:], rectangles, [175], [], [(318, 114, 142)])
        self.assertEqual([r['drug'] for r in continuation], ['clopidogrel', 'PLAVIX (clopidogrel)'])
        # The other column can wrap over two independently ruled rows on this side.
        independent = [r for r in rectangles if r[0] > 300] + [(72, 114, 72.5, 128), (72, 128, 72.5, 142)]
        right = [r for r in P.parse_texas_words(words, independent, [175]) if r['status'] == 'Non-preferred']
        self.assertEqual([r['drug'] for r in right], ['PLAVIX (clopidogrel)'])
        shifted = [(x - 8 if x >= 318 and x < 500 else x, y0, x1 - 8 if x >= 318 and x < 500 else x1, y1, *rest)
                   for x, y0, x1, y1, *rest in words]
        moved = [(310, 99, 310.5, 113) if r[0] == 318 else r for r in rectangles]
        self.assertEqual([r['drug'] for r in P.parse_texas_words(shifted, moved, [175])], ['clopidogrel', 'PLAVIX (clopidogrel)'])

    def test_texas_keeps_a_last_row_that_ends_just_above_the_footer(self) -> None:
        # PDL p.38: the Anoro Ellipta / Duaklir Pressair row is ruled from 679 to 691, footer text at 694.
        words = [word(100, 100, 'PREFERRED'), word(170, 100, 'AGENTS'), word(369, 100, 'NON-PREFERRED'), word(470, 100, 'AGENTS'),
                 word(78, 118, 'STIOLTO RESPIMAT'), word(324, 118, 'BEVESPI AEROSPHERE'),
                 word(78, 681, 'ANORO ELLIPTA'), word(324, 681, 'DUAKLIR PRESSAIR'),
                 word(78, 694, 'Texas Medicaid PDL'), word(300, 694, 'txvendordrug.com')]
        rectangles = [(318, 99, 318.5, 113)]
        for edge in (72, 551.4):
            rectangles += [(edge, 114, edge + .5, 142), (edge, 679, edge + .5, 691.2), (edge, 693, edge + .5, 706)]
        rows = P.parse_texas_words(words, rectangles, [])
        self.assertEqual([r['drug'] for r in rows],
                         ['STIOLTO RESPIMAT', 'ANORO ELLIPTA', 'BEVESPI AEROSPHERE', 'DUAKLIR PRESSAIR'])

    def test_florida_age_numbers_never_become_tiers_and_no_does_not_mean_pa(self) -> None:
        words = [word(20, 56, 'HIC3'), word(58, 56, 'HIC3'), word(73, 56, 'Desc'),
                 word(272, 56, 'Label'), word(289, 56, 'Name'), word(403, 56, 'Generic'), word(426, 56, 'Name'),
                 word(554, 56, 'Medicaid'), word(581, 56, 'Min'), word(594, 56, 'Age'),
                 word(633, 56, 'Medicaid'), word(660, 56, 'Max'), word(674, 56, 'Age'),
                 word(717, 56, 'PA'), word(727, 56, 'Required'),
                 word(278, 66, 'CLOPIDOGREL 75 MG TABLET'), word(408, 66, 'CLOPIDOGREL'),
                 word(570, 66, '0'), word(650, 66, '999'), word(735, 66, 'No'),
                 word(278, 78, 'BRAND TABLET'), word(408, 78, 'ingredient'),
                 word(570, 78, '18'), word(650, 78, '65'), word(735, 78, 'Yes'),
                 word(278, 90, 'CALCIUM TABLET'), word(408, 90, 'CALCIUM'),
                 word(650, 90, '999'), word(703, 90, 'Cystic Fib Diag Auto PA')]
        rows = P.parse_florida_words(words)
        self.assertEqual(len(rows), 3)
        self.assertIsNone(rows[0]['tier'])
        self.assertEqual(rows[0]['flags'], [])
        self.assertEqual(rows[1]['flags'], ['PA'])
        self.assertIn('minimum age 18; maximum age 65', rows[1]['notes'])
        self.assertIn('Cystic Fib Diag Auto PA', rows[2]['notes'])
        self.assertIn('minimum age not printed', rows[2]['notes'])
        self.assertEqual(P.parse_florida_words(words[15:]), [])
        shifted = [(w[0], w[1] + 370, w[2], w[3] + 370, *w[4:]) for w in words]
        self.assertEqual(len(P.parse_florida_words(shifted)), 3)

    def test_prime_reads_unshaded_rows_and_keeps_specialty_and_literal_tiers(self) -> None:
        words = [word(25, 56, 'Drug'), word(55, 56, 'Name'), word(307, 56, 'Drug'),
                 word(333, 56, 'Tier'), word(364, 56, 'Specialty'), word(456, 56, 'Requirements/Limits'),
                 word(26, 75, 'clopidogrel bisulfate tabs'), word(26, 87, '75mg, 300mg'), word(331, 75, '1'),
                 word(26, 110, 'BRAND'), word(331, 110, 'NP'), word(380, 110, 'SP'),
                 word(460, 110, 'PA;'), word(460, 122, 'QL (30/30 days)')]
        rects = [(306, 71, 306, 102), (362, 71, 362, 102), (306, 102, 306, 140), (362, 102, 362, 140)]
        rows = P.parse_prime_words(words, rects)
        self.assertEqual([r['drug'] for r in rows], ['clopidogrel bisulfate tabs 75mg, 300mg', 'BRAND'])
        self.assertEqual([r['tier'] for r in rows], ['1', 'NP'])
        self.assertEqual(rows[1]['notes'], 'SP PA; QL (30/30 days)')
        self.assertEqual(rows[1]['flags'], ['SP', 'PA', 'QL'])
        self.assertEqual(P.parse_prime_words(words[6:], rects), [])
        self.assertEqual(P.parse_prime_words(words, []), [])

    def test_humana_requires_full_header_and_preserves_wrapped_names_and_limits(self) -> None:
        words = [word(180, 40, 'DRUG'), word(215, 40, 'NAME'), word(406, 40, 'TIER'),
                 word(470, 40, 'UTILIZATION'), word(470, 55, 'MANAGEMENT'), word(470, 70, 'REQUIREMENTS'),
                 word(38, 90, 'clopidogrel 75 mg TABLET'), word(300, 89, 'MO'), word(416, 90, '1'), word(449, 90, 'QL(30 per 30 days)'),
                 word(38, 113, 'BRAND 10 mg TABLET'), word(38, 125, 'EXTENDED RELEASE MO'),
                 word(416, 118, '3'), word(460, 113, 'PA,'), word(460, 125, 'ST'),
                 word(38, 670, 'footer'), word(416, 670, '4')]
        rows = P.parse_humana_words(words, [84.7, 108, 145, 664, 690])
        self.assertEqual([r['drug'] for r in rows], ['clopidogrel 75 mg TABLET', 'BRAND 10 mg TABLET EXTENDED RELEASE'])
        self.assertEqual(rows[0]['flags'], ['QL'])
        self.assertEqual(rows[1]['flags'], ['PA', 'ST'])
        self.assertEqual([r['generic'] for r in rows], [True, False])
        self.assertEqual(P.parse_humana_words(words[6:], [84.7, 108, 145]), [])

    def test_anthem_tier_rectangles_keep_wrapped_strengths_and_halves_separate(self) -> None:
        words = []
        rectangles = []
        for left in [0, 279]:
            words += [word(left + 34, 32, 'Drug'), word(left + 64, 32, 'Name'), word(left + 176, 32, 'Tier'),
                      word(left + 220, 32, 'Notes'), word(left + 34, 60, 'potassium chloride er oral'),
                      word(left + 34, 72, 'tablet extended release 10'), word(left + 34, 84, 'meq, 20 meq, 8 meq'),
                      word(left + 174, 72, 'Tier'), word(left + 196, 72, '1'),
                      word(left + 34, 103, 'clopidogrel oral tablet'), word(left + 174, 103, 'Tier'),
                      word(left + 196, 103, '2'), word(left + 220, 103, 'QL')]
            rectangles += [(left + 155.5, 52, left + 218, 98), (left + 155.5, 98, left + 218, 120)]
        rows = P.parse_anthem_words(words, rectangles)
        self.assertEqual(len(rows), 4)
        self.assertEqual(rows[0]['drug'], 'potassium chloride er oral tablet extended release 10 meq, 20 meq, 8 meq')
        self.assertEqual(rows[1]['drug'], 'clopidogrel oral tablet')
        self.assertEqual(rows[1]['flags'], ['QL'])
        self.assertEqual(P.parse_anthem_words([w for w in words if w[4] != 'Notes'], rectangles), [])
        shifted = [(w[0], w[1] + 55, w[2], w[3] + 55, *w[4:]) for w in words]
        self.assertEqual(len(P.parse_anthem_words(shifted, [(x0, y0 + 55, x1, y1 + 55) for x0, y0, x1, y1 in rectangles])), 4)

    def test_kaiser_ca_multiline_header_and_individual_column_rules(self) -> None:
        words = [word(126, 36, 'Prescription'), word(197, 36, 'Drug'), word(227, 36, 'Name'),
                 word(354, 30, 'Drug'), word(357, 43, 'Tier'), word(428, 30, 'Coverage'),
                 word(398, 43, 'Requirements/Limits'), word(48, 62, 'PENICILLIN G'),
                 word(48, 75, 'SOLN 20000 UNIT/ML'), word(348, 69, '2'), word(398, 62, 'MB'),
                 word(48, 95, 'clopidogrel tabs 75 mg'), word(348, 95, '1'), word(398, 95, 'QL')]
        rows = P.parse_kaiser_words(words, [58, 87, 114], [342.7, 392.4], california=True)
        self.assertEqual([r['tier'] for r in rows], ['2', '1'])
        self.assertEqual(rows[0]['drug'], 'PENICILLIN G SOLN 20000 UNIT/ML')
        self.assertEqual(rows[0]['flags'], ['MB'])
        self.assertEqual(rows[1]['flags'], ['QL'])
        with self.assertRaisesRegex(ValueError, 'Unexpected California Kaiser tier'):
            P.parse_kaiser_words([(w[0], w[1], w[2], w[3], '7' if w[4] == '2' else w[4], *w[5:]) for w in words], [58, 87, 114], [342.7, 392.4], california=True)
        self.assertEqual(P.parse_kaiser_words(words, [58, 87, 114], [342.7, 392.4]), [])
        for missing in ['Coverage', 'Prescription', 'Tier']:
            self.assertEqual(P.parse_kaiser_words([w for w in words if w[4] != missing], [58, 87, 114], [342.7, 392.4], california=True), [])

    def test_kaiser_ca_dispatch_and_unreadable_main_grid_fail_closed(self) -> None:
        url = 'https://healthy.kaiserpermanente.org/content/dam/kporg/final/documents/formularies/ca/commercial-hmo-formulary-ncal-en.pdf'
        with patch.object(P, 'extract_kaiser_pdf', return_value=([], {})) as reader:
            P.extract_pdf(Path('fixture.pdf'), url)
            reader.assert_called_once_with(Path('fixture.pdf'), california=True)
        page = SimpleNamespace(get_text=lambda mode: [word(126, 36, 'Prescription'),
            word(398, 43, 'Requirements/Limits')], get_drawings=lambda: [])
        document = MagicMock()
        document.__enter__.return_value = document
        document.__len__.return_value = 1
        document.__iter__.return_value = iter([page])
        with patch('fitz.open', return_value=document):
            with self.assertRaisesRegex(ValueError, 'Unrecognized California Kaiser grid'):
                P.extract_kaiser_pdf(Path('fixture.pdf'), california=True)

    def test_california_anthem_full_width_grid_preserves_wrapped_products_and_flags(self) -> None:
        words = [word(34, 40, 'Prescription'), word(108, 40, 'Drug'), word(140, 40, 'Name'),
                 word(366, 40, 'Drug'), word(397, 40, 'Tier'),
                 word(430, 33, 'Coverage'), word(489, 33, 'Requirements'),
                 word(430, 47, 'and'), word(456, 47, 'Limits'),
                 word(34, 68, 'BRAND oral tablet'), word(34, 81, '(ingredient 10 mg)'),
                 word(380, 68, 'Tier'), word(400, 68, '4;'), word(411, 68, 'OC'), word(430, 68, 'PA; SP; QL'),
                 word(430, 81, '(1 tablet per day)'),
                 word(34, 104, 'generic oral tablet'), word(380, 104, 'Tier'), word(400, 104, '1')]
        rectangles = [(356.5, 65.5, 428, 98), (356.5, 98, 428, 120)]
        rows = P.parse_anthem_words(words, rectangles, california=True)
        self.assertEqual([r['tier'] for r in rows], ['4', '1'])
        self.assertEqual(rows[0]['drug'], 'BRAND oral tablet (ingredient 10 mg)')
        self.assertEqual(rows[0]['flags'], ['PA', 'SP', 'QL'])
        self.assertIn('(1 tablet per day)', rows[0]['notes'])
        self.assertIn('OC', rows[0]['notes'])
        self.assertEqual(rows[1]['notes'], '')
        with self.assertRaisesRegex(ValueError, 'Unexpected California Anthem tier'):
            P.parse_anthem_words([(w[0], w[1], w[2], w[3], '7;' if w[4] == '4;' else w[4], *w[5:]) for w in words], rectangles, california=True)
        self.assertEqual(P.parse_anthem_words(words, rectangles), [])
        self.assertEqual(P.parse_anthem_words([w for w in words if w[4] != 'Limits'], rectangles, california=True), [])

    def test_california_anthem_dispatch_and_unreadable_grid_fail_closed(self) -> None:
        url = 'https://fm.formularynavigator.com/FBO/143/2026_Select_4_Tier_CA_IND.pdf'
        with patch.object(P, 'extract_ruled_plan_pdf', return_value=([], {})) as reader:
            P.extract_pdf(Path('fixture.pdf'), url)
            reader.assert_called_once_with(Path('fixture.pdf'), humana=False, california=True)
        page = SimpleNamespace(get_text=lambda mode: [word(34, 40, 'Prescription'),
            word(397, 40, 'Tier')], get_drawings=lambda: [])
        document = MagicMock()
        document.__enter__.return_value = document
        document.__len__.return_value = 1
        document.__iter__.return_value = iter([page])
        with patch('fitz.open', return_value=document):
            with self.assertRaisesRegex(ValueError, 'Unrecognized California Anthem grid'):
                P.extract_ruled_plan_pdf(Path('fixture.pdf'), humana=False, california=True)


class MolinaIllinois(unittest.TestCase):
    def fixture(self) -> list[tuple]:
        return [word(34, 40, 'Drug Name'), word(364, 34, 'Formulary'), word(374, 46, 'Status'),
                word(430, 40, 'Requirements/Limits'), word(34, 65, '*EXAMPLE CLASS***'),
                word(34, 85, 'BRAND TABLET (reference generic)'), word(34, 97, '10 MG'),
                word(380, 85, 'Non-'), word(369, 97, 'Preferred'), word(430, 85, 'QL (2 EA per 1 day)'),
                word(34, 120, 'generic tablet'), word(369, 120, 'Preferred'), word(430, 120, 'PA; SP')]

    def test_status_cells_close_wrapped_products_and_preserve_explicit_restrictions(self) -> None:
        rows, section = P.parse_molina_illinois_words(self.fixture(), [(356.25, 61, 428.25, 80), (356.5, 80, 428, 110), (356.5, 110, 428, 140)], '')
        self.assertEqual(section, '*EXAMPLE CLASS***')
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0]['drug'], 'BRAND TABLET (reference generic) 10 MG')
        self.assertEqual(rows[0]['status'], 'Non-Preferred')
        self.assertEqual(set(rows[0]['flags']), {'PA', 'QL'})
        self.assertEqual(rows[1]['flags'], ['PA', 'SP'])
        self.assertFalse(rows[1]['requiresPolicyReview'])
        self.assertEqual(rows[1]['formularyStatus'], 'formulary')

    def test_preferred_does_not_imply_pa_and_opaque_notes_need_review(self) -> None:
        words = [w for w in self.fixture() if w[4] != 'PA; SP']
        row = P.parse_molina_illinois_words(words, [(356.5, 110, 428, 140)], 'PRIOR CLASS')[0][0]
        self.assertEqual(row['flags'], [])
        words.append(word(430, 120, 'Diagnosis-specific criteria'))
        row = P.parse_molina_illinois_words(words, [(356.5, 110, 428, 140)], 'PRIOR CLASS')[0][0]
        self.assertTrue(row['requiresPolicyReview'])

    def test_bad_headers_unknown_status_and_orphan_products_fail(self) -> None:
        for words in [[w for w in self.fixture() if w[4] != 'Formulary'],
                      [(*w[:4], 'UNKNOWN', *w[5:]) if w[4] == 'Preferred' and w[1] == 120 else w for w in self.fixture()],
                      [w for w in self.fixture() if w[4] != 'generic tablet']]:
            with self.assertRaises(ValueError):
                P.parse_molina_illinois_words(words, [(356.5, 110, 428, 140)], 'PRIOR CLASS')

    def test_missing_header_on_a_physical_table_page_cannot_be_skipped(self) -> None:
        import fitz
        page = MagicMock()
        page.get_text.return_value = [w for w in self.fixture() if w[4] != 'Formulary']
        page.get_drawings.return_value = [{"items": [("re", fitz.Rect(356.5, 110, 428, 140), 1)]}]
        cover = MagicMock(); cover.get_text.return_value = 'Molina Healthcare of Illinois Medicaid'
        legend = MagicMock(); legend.get_text.return_value = 'Non-Preferred product, requires Prior Authorization and documentation of medical necessity'
        document = MagicMock(); document.__enter__.return_value = document
        document.__len__.return_value = 6; document.__getitem__.side_effect = lambda i: cover if i == 0 else legend
        document.__iter__.return_value = iter([page])
        with patch('fitz.open', return_value=document):
            with self.assertRaisesRegex(ValueError, 'Missing Molina Illinois table header'):
                P.extract_molina_illinois_pdf(Path('fixture.pdf'))


class IllinoisHfs(unittest.TestCase):
    def fixture(self) -> list[tuple]:
        return [word(15, 30, 'Drug Class'), word(300, 30, 'Drug Name'),
                word(470, 30, 'Dosage Form'), word(545, 30, 'Preferred'),
                word(610, 30, 'Preferred With PA'), word(710, 30, 'Non-Preferred'),
                word(15, 45, 'FIRST CLASS'), word(15, 56, 'CONTINUED'),
                word(184, 45, 'EXAMPLE'), word(184, 55, 'EXTENDED RELEASE'),
                word(462, 45, 'CP24'), word(596, 45, 'PREFERRED_WITH_PA'),
                word(184, 65, 'OTHER'), word(462, 65, 'TABS'), word(699, 65, 'NON_PREFERRED')]

    def test_physical_rows_preserve_class_wrapping_form_and_literal_status(self) -> None:
        rows, section = P.parse_illinois_words(self.fixture(), [43, 63, 83], [43, 83], '')
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0]['drug'], 'EXAMPLE EXTENDED RELEASE')
        self.assertEqual(rows[0]['dosageForm'], 'CP24')
        self.assertEqual(rows[0]['section'], 'FIRST CLASS CONTINUED')
        self.assertEqual(section, 'FIRST CLASS CONTINUED')
        self.assertEqual(rows[0]['flags'], ['PA'])
        self.assertEqual(rows[1]['flags'], [])
        self.assertEqual(rows[1]['status'], 'NON_PREFERRED')
        self.assertTrue(all(r['requiresPolicyReview'] for r in rows))

    def test_headerless_class_continuations_keep_the_previous_class(self) -> None:
        words = [w for w in self.fixture() if w[0] > 180 or w[1] < 40]
        rows, section = P.parse_illinois_words(words, [43, 63, 83], [43, 83], 'PRIOR PAGE CLASS')
        self.assertEqual(section, 'PRIOR PAGE CLASS')
        self.assertEqual(rows[1]['section'], section)
        preferred = [(*w[:4], 'PREFERRED', *w[5:]) if w[4] == 'PREFERRED_WITH_PA' else w for w in words]
        preferred = [(530, *w[1:]) if w[4] == 'PREFERRED' else w for w in preferred]
        self.assertEqual(P.parse_illinois_words(preferred, [43, 63, 83], [43, 83], section)[0][0]['flags'], [])

    def test_headerless_page_and_qualified_preferred_status_keep_literal_text(self) -> None:
        words = [(w[0], w[1]-28.12, w[2], w[3]-28.12, *w[4:]) for w in self.fixture() if w[1] > 40 and w[0] > 180]
        words += [word(700, 37, '(only scabies under 4 y/o)')]
        rows, _ = P.parse_illinois_words(words, [14.88, 34.88, 54.88], [14.879999, 54.879999], 'PRIOR CLASS', header_required=False)
        self.assertEqual(len(rows), 2)
        self.assertIn('(only scabies under 4 y/o)', rows[1]['notes'])
        self.assertEqual(rows[0]['section'], 'PRIOR CLASS')

    def test_bad_headers_status_columns_or_incomplete_products_fail_closed(self) -> None:
        for words in [[w for w in self.fixture() if w[4] != 'Dosage Form'],
                      [w for w in self.fixture() if w[4] != 'CP24'],
                      [(*w[:4], 'UNKNOWN', *w[5:]) if w[4] == 'NON_PREFERRED' else w for w in self.fixture()],
                      [(530, *w[1:]) if w[4] == 'NON_PREFERRED' else w for w in self.fixture()]]:
            with self.assertRaises(ValueError):
                P.parse_illinois_words(words, [43, 63, 83], [43, 83], '')


class IbxSelect(unittest.TestCase):
    def fixture(self) -> list[tuple]:
        words = []
        for offset in [0, 275]:
            words.extend([word(40+offset, 40, 'DRUG'), word(78+offset, 40, 'NAME'), word(118+offset, 40, '+'),
                word(145+offset, 34, 'DRUG'), word(148+offset, 46, 'TIER'),
                word(200+offset, 34, 'REQUIREMENTS/'), word(200+offset, 46, 'LIMITS')])
        return words + [word(40, 70, 'example extended'), word(45, 82, 'release'),
            word(150, 76, 'NPD, SP'), word(210, 76, 'PA, QL'),
            word(315, 70, 'another cream'), word(425, 70, 'G'), word(485, 70, 'R')]

    def test_tier_cells_keep_wrapping_letter_tiers_and_independent_flags(self) -> None:
        rows = P.parse_ibx_words(self.fixture(), [(130, 65, 198, 100), (405, 65, 473, 100)])
        self.assertEqual(rows[0]['drug'], 'example extended release')
        self.assertEqual(rows[0]['tier'], 'NPD, SP')
        self.assertEqual(rows[0]['flags'], ['PA', 'QL', 'SP'])
        self.assertEqual(rows[1]['flags'], ['R'])
        self.assertTrue(rows[1]['requiresPolicyReview'])

    def test_nonpreferred_alone_is_not_pa_and_unknown_cells_fail(self) -> None:
        plain = [w for w in self.fixture() if w[4] != 'PA, QL']
        row = P.parse_ibx_words(plain, [(130, 65, 198, 100)])[0]
        self.assertNotIn('PA', row['flags'])
        for words in [[(*w[:4], 'UNKNOWN', *w[5:]) if w[4] == 'NPD, SP' else w for w in plain],
                      [w for w in plain if w[4] not in ['example extended', 'release']],
                      [w for w in plain if w[4] != 'LIMITS']]:
            with self.assertRaises(ValueError):
                P.parse_ibx_words(words, [(130, 65, 198, 100)])

    def test_overprinted_complete_header_and_empty_last_half(self) -> None:
        words = [w for w in self.fixture() if w[0] < 307]
        duplicate = words + [w for w in words if w[1] < 60]
        self.assertEqual(len(P.parse_ibx_words(duplicate, [(130, 65, 198, 100)])), 1)


class WellcarePdp(unittest.TestCase):
    def fixture(self) -> list[tuple]:
        return [word(34, 29, 'Drug'), word(74, 29, 'Name'), word(338, 29, 'Drug'),
                word(342, 51, 'Tier'), word(386, 29, 'Requirements'), word(495, 29, '/'),
                word(507, 29, 'Limits'), word(34, 80, 'ANTIFUNGALS'),
                word(34, 110, 'example extended'), word(34, 125, 'release 10 mg'),
                word(350, 117, '5^'), word(386, 117, 'PA-NS; QL'),
                word(34, 150, 'another injection'), word(350, 150, '4'), word(386, 150, 'B/D')]

    def test_physical_bands_preserve_tiers_supply_and_conditional_flags(self) -> None:
        rows = P.parse_wellcare_words(self.fixture(), [76, 106, 145, 180])
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0]['drug'], 'example extended release 10 mg')
        self.assertEqual(rows[0]['tier'], '5')
        self.assertIn('30-day', rows[0]['notes'])
        self.assertEqual(rows[0]['flags'], ['PA', 'QL'])
        self.assertTrue(rows[0]['requiresPolicyReview'])
        self.assertEqual(rows[1]['flags'], ['PA'])
        self.assertTrue(rows[1]['requiresPolicyReview'])

    def test_missing_name_unknown_tier_and_header_fail(self) -> None:
        for words in [[w for w in self.fixture() if w[0] != 34],
                      [(*w[:4], '9', *w[5:]) if w[4] == '5^' else w for w in self.fixture()],
                      [w for w in self.fixture() if w[4] != 'Limits']]:
            with self.assertRaises(ValueError):
                P.parse_wellcare_words(words, [76, 106, 145, 180])

    def test_numeric_tier_mail_limit_and_prose_policy_notes(self) -> None:
        for notes, flags, review in [('NM', ['NM'], False),
                ('A third dose requires PA', ['PA'], True), ('Only NDC 00000000001 covered', [], True)]:
            words = [(*w[:4], notes, *w[5:]) if w[4] == 'B/D' else w for w in self.fixture()]
            row = P.parse_wellcare_words(words, [76, 106, 145, 180])[1]
            self.assertEqual(row['flags'], flags)
            self.assertEqual(row['requiresPolicyReview'], review)


class WellcareRowRules(unittest.TestCase):
    @staticmethod
    def rule(y: float, height: float, width: float = 548) -> dict:
        start = SimpleNamespace(x=30, y=y)
        return {'rect': SimpleNamespace(height=height), 'items': [('l', start, SimpleNamespace(x=30 + width, y=y))]}

    def test_closing_rule_stroked_on_its_own_keeps_the_last_row(self) -> None:
        drawings = [self.rule(106, 500), self.rule(145, 500), self.rule(180, 0)]
        self.assertEqual(P.wellcare_boundaries(drawings), [76.0, 106, 145, 180])

    def test_other_thin_lines_are_not_row_rules(self) -> None:
        # above the table, a short underline below it, and a second line under the closing rule
        drawings = [self.rule(60, 0), self.rule(106, 500), self.rule(145, 500), self.rule(150, 0, 90),
                    self.rule(180, 0), self.rule(700, 0)]
        self.assertEqual(P.wellcare_boundaries(drawings), [76.0, 106, 145, 180])
        self.assertEqual(P.wellcare_boundaries([self.rule(180, 0)]), [76.0])


class TennCarePdl(unittest.TestCase):
    def fixture(self, annotation: str = 'PA < 18 years, QL') -> list[dict]:
        return [{'bbox': (42, 90, 130, 99), 'origin': (42, 97), 'size': 9,
                 'text': 'example extended', 'font': 'Calibri'},
                {'bbox': (42, 101, 130, 110), 'origin': (42, 108), 'size': 9,
                 'text': 'release tablet', 'font': 'Calibri'},
                {'bbox': (140, 100, 210, 106), 'origin': (140, 105), 'size': 6,
                 'text': annotation, 'font': 'Calibri'}]

    def test_whole_cell_retains_conditional_pa_and_wrapped_name(self) -> None:
        row = P.parse_tenncare_cell(self.fixture(), 36, 306, 85, 115, True, 'Class')[0]
        self.assertEqual(row['drug'], 'example extended release tablet')
        self.assertEqual(row['flags'], ['PA', 'QL'])
        self.assertTrue(row['notes'].startswith('PA < 18 years, QL'))
        self.assertFalse(row['requiresPolicyReview'])
        self.assertIsNone(row['tier'])

    def test_nonpreferred_legend_and_special_conditions_are_distinct(self) -> None:
        row = P.parse_tenncare_cell(self.fixture('QL'), 36, 306, 85, 115, False, 'Class')[0]
        self.assertEqual(row['flags'], ['QL', 'PA'])
        self.assertTrue(P.parse_tenncare_cell(self.fixture('ID'), 36, 306, 85, 115, True, 'Class')[0]['requiresPolicyReview'])
        self.assertTrue(P.parse_tenncare_cell(self.fixture('QL'), 36, 306, 85, 115, True,
            'BESMART Network Providers Only')[0]['requiresPolicyReview'])
        self.assertTrue(P.parse_tenncare_cell(self.fixture('QL'), 36, 306, 85, 115, False,
            'Class', header_notes='ID')[0]['requiresPolicyReview'])

    def test_empty_na_and_orphaned_annotations(self) -> None:
        self.assertEqual(P.parse_tenncare_cell([], 36, 306, 85, 115, True, 'Class'), [])
        na = self.fixture()[:1]; na[0]['text'] = 'N/A'
        self.assertEqual(P.parse_tenncare_cell(na, 36, 306, 85, 115, True, 'Class'), [])
        with self.assertRaises(ValueError):
            P.parse_tenncare_cell(self.fixture()[2:], 36, 306, 85, 115, True, 'Class')
        with self.assertRaises(ValueError):
            P.parse_tenncare_cell(self.fixture('UNKNOWN'), 36, 306, 85, 115, True, 'Class')

    def test_small_form_word_stays_after_name_and_opaque_note_stays_unresolved(self) -> None:
        spans = self.fixture()[:1]
        spans[0].update(text='Flagyl®', bbox=(42, 90, 70, 99))
        spans.append({'bbox': (70, 89.8, 90, 95.8), 'origin': (70, 94),
                      'size': 6, 'text': ' caps', 'font': 'Calibri'})
        row = P.parse_tenncare_cell(spans, 36, 306, 85, 115, False, 'Class')[0]
        self.assertEqual(row['drug'], 'Flagyl® caps')
        opaque = P.parse_tenncare_cell(self.fixture('PAW'), 36, 306, 85, 115, False, 'Class')[0]
        self.assertTrue(opaque['requiresPolicyReview'])
        self.assertIn('PAW', opaque['notes'])
        self.assertTrue(P.parse_tenncare_cell(self.fixture('PA, Q'), 36, 306, 85, 115,
            False, 'Class')[0]['requiresPolicyReview'])

    def test_driver_preserves_cross_page_context_and_requires_known_header(self) -> None:
        def page(product: str, section: str, changed_header: bool = False) -> MagicMock:
            spans = []
            for x, y, text, size in [(42, 53, 'Changed' if changed_header else 'Preferred Drugs', 11),
                    (311, 53, 'Non-Preferred Drugs', 11), (42, 72, product, 9),
                    (311, 72, 'Other product', 9)]:
                spans.append({'bbox': (x, y, x + 50, y + size), 'origin': (x, y + size),
                              'size': size, 'text': text, 'font': 'Calibri'})
            result = MagicMock()
            result.get_text.side_effect = lambda mode=None, clip=None: (
                {'blocks': [{'lines': [{'spans': spans}]}]} if mode == 'dict' else section if clip else 'table')
            result.get_drawings.return_value = [{'rect': SimpleNamespace(x0=x, y0=t, y1=b, height=b-t, width=.5)}
                for t, b in [(52, 66), (67, 95)] for x in [36, 305.8, 575.5]]
            return result

        cover = MagicMock(); cover.get_text.return_value = 'TennCare Preferred Drug List'
        for changed in [False, True]:
            pages = [cover, page('Abbott Diabetes Care products', 'Diabetic Supplies', changed),
                     page('(Covered Strips Include: Example strips)', '')]
            document = MagicMock(); document.__enter__.return_value = document
            document.__len__.return_value = len(pages); document.__getitem__.side_effect = pages.__getitem__
            document.__iter__.return_value = iter(pages)
            with patch('fitz.open', return_value=document):
                if changed:
                    with self.assertRaises(ValueError):
                        P.extract_tenncare_pdf(Path('fixture.pdf'))
                else:
                    rows, _ = P.extract_tenncare_pdf(Path('fixture.pdf'))
                    self.assertEqual(len(rows), 3)
                    self.assertIn('Covered Strips Include:', rows[0]['drug'])
                    self.assertEqual(rows[0]['continuationPages'], [3])
                    self.assertEqual(rows[0]['page'], 2)
                    self.assertTrue(rows[0]['requiresPolicyReview'])


class MarylandPdl(unittest.TestCase):
    def span(self, x: float, y: float, text: str, size: float = 11) -> dict:
        return {'bbox': (x, y, x + len(text) * 4, y + size),
                'origin': (x, y + size), 'size': size, 'text': text, 'font': 'Calibri'}

    def test_hanging_names_and_superscript_flags_preserve_status(self) -> None:
        spans = [self.span(154.5, 90, 'example patches (all strengths except'),
                 self.span(159, 104, '10 mg)'), self.span(210, 103, 'cc,ql', 7),
                 self.span(156, 120, 'another (Step Therapy)')]
        rows = P.parse_maryland_cell(spans, 152.5, 364.1, 85, 145, 'Class', preferred=True)
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0]['drug'], 'example patches (all strengths except 10 mg)')
        self.assertEqual(rows[0]['flags'], ['QL'])
        self.assertTrue(rows[0]['requiresPolicyReview'])
        self.assertEqual(rows[1]['drug'], 'another')
        self.assertEqual(rows[1]['flags'], ['ST'])
        self.assertNotIn('PA', rows[1]['flags'])
        nonpreferred = P.parse_maryland_cell([self.span(366.1, 90, 'Brand')],
            364.1, 576, 85, 145, 'Class', preferred=False)
        self.assertEqual(nonpreferred[0]['flags'], ['PA'])
        self.assertIsNone(nonpreferred[0]['tier'])

    def test_orphaned_wrap_and_unknown_superscript_fail(self) -> None:
        for spans in [[self.span(159, 90, 'orphan')],
                      [self.span(154.5, 90, 'example'), self.span(205, 89, 'xx', 7)]]:
            with self.assertRaises(ValueError):
                P.parse_maryland_cell(spans, 152.5, 364.1, 85, 145, 'Class', preferred=True)

    def test_step_annotation_split_across_pdf_spans(self) -> None:
        spans = [self.span(154.5, 90, 'eszopiclone (Lunesta)('),
                 self.span(254, 90, 'Step Therapy'), self.span(315, 90, ')')]
        row = P.parse_maryland_cell(spans, 152.5, 364.1, 85, 145, 'Class', preferred=True)[0]
        self.assertEqual(row['drug'], 'eszopiclone (Lunesta)')
        self.assertEqual(row['flags'], ['ST'])


class VirginiaEnglishPdl(unittest.TestCase):
    def fixture(self) -> list[tuple]:
        return [word(35, 32, 'Drug'), word(65, 32, 'Name'), word(277, 32, 'Reference'),
                word(421, 32, 'Notes'), word(35, 55, '*CLASS***'),
                word(35, 82, 'example tablet extended'), word(35, 96, 'release 10 mg'),
                word(277, 89, 'Reference Brand'), word(421, 89, 'PA; QL'),
                word(35, 125, 'another tablet')]

    def test_physical_rows_preserve_wrapping_blank_notes_and_reference(self) -> None:
        rows = P.parse_virginia_words(self.fixture(), [52, 78, 120, 145])
        self.assertEqual([r['drug'] for r in rows], ['example tablet extended release 10 mg', 'another tablet'])
        self.assertEqual(rows[0]['genericReference'], 'Reference Brand')
        self.assertEqual(rows[0]['flags'], ['PA', 'QL'])
        self.assertEqual(rows[1]['flags'], [])
        self.assertIsNone(rows[0]['tier'])
        self.assertEqual(rows[0]['section'], '*CLASS***')

    def test_unknown_notes_missing_rules_and_orphaned_cells_fail(self) -> None:
        for words, rules in [(self.fixture() + [word(421, 125, 'UNKNOWN')], [52, 78, 120, 145]),
                             (self.fixture(), [52, 78, 120]),
                             ([w for w in self.fixture() if w[1] not in [82, 96]], [52, 78, 120, 145])]:
            with self.subTest(rules=rules), self.assertRaises(ValueError):
                P.parse_virginia_words(words, rules)


class VirginiaCriteriaPdl(unittest.TestCase):
    HEADER = [word(87, 112, 'Preferred'), word(223, 112, 'Non-Preferred'), word(755, 545, '|')]

    def parse(self, words: list[tuple], fills: Optional[list[tuple]] = None) -> list[dict]:
        bars = [((82, 133, 763, 145), (0.55, 0.7, 0.89))]
        state = P.VaPdlState()
        P.parse_virginia_pdl_page(self.HEADER + [word(90, 134, '*Growth'), word(130, 134, 'Hormone')] + words,
                                  bars + (fills or []), state, 2)
        return P.virginia_pdl_rows(state)

    def test_columns_give_status_and_wrapped_names_join(self) -> None:
        rows = self.parse([word(87, 150, 'Example\u2122'), word(87, 162, 'sulfate'),
                           word(223, 150, 'other'), word(250, 150, '(generic'), word(223, 162, 'Brandname)'),
                           word(375, 150, 'ALL Growth Hormone drugs require a Clinical SA.')])
        self.assertEqual([(r['drug'], r['status']) for r in rows],
                         [('Example sulfate', 'Preferred'), ('other (generic Brandname)', 'Non-preferred')])
        self.assertEqual(rows[0]['flags'], ['PA'])
        self.assertTrue(rows[0]['classCriteria'])
        self.assertEqual(rows[1]['flags'], ['PA'])

    def test_conditional_and_subgroup_rules_are_notes_not_pa(self) -> None:
        for sentence in ('All Growth Hormone drugs require a Clinical SA if the member is under 18.',
                         'All Antisense Oligonucleotides require submission of a Clinical SA.'):
            with self.subTest(sentence=sentence):
                row = self.parse([word(87, 150, 'somatropin'), word(375, 150, sentence)])[0]
                self.assertEqual(row['flags'], [])
                self.assertTrue(row['classCriteria'])
                self.assertIn('Clinical SA', row['notes'])

    def test_blue_highlight_means_brand_over_generic(self) -> None:
        rows = self.parse([word(87, 150, 'Branded'), word(87, 175, 'plain')],
                          [((87, 150, 140, 160), (0.0, 1.0, 1.0))])
        self.assertEqual([r.get('genericNonPreferred', False) for r in rows], [True, False])

    def test_unknown_layout_fails(self) -> None:
        with self.assertRaises(ValueError):
            P.parse_virginia_pdl_page([word(87, 112, 'Preferred')], [], P.VaPdlState(), 2)
        with self.assertRaises(ValueError):
            self.parse([], [((82, 200, 763, 212), (0.5, 0.1, 0.1))])
        with self.assertRaises(ValueError):
            self.parse([word(87, 150, 'A sentence of prose that runs far past the preferred column edge')])

    def test_archived_october_edition(self) -> None:
        rows = committed_rows(self, 'va-acid-reflux-va-pdl-criteria-2026-10-01.pdf', 'extract_virginia_pdl_pdf')
        by_name = {r['drug']: r for r in rows}
        self.assertEqual(len(rows), len({(r['page'], r['raw']) for r in rows}))
        self.assertEqual(by_name['Butrans (buprenorphine) Transdermal Patch']['status'], 'Preferred')
        self.assertEqual(by_name['lisdexamfetamine(generic Vyvanse)']['status'], 'Non-preferred')
        self.assertTrue(by_name['Vyvanse capsule (lisdexamfetamine)']['ownIngredientRow'])
        self.assertTrue(by_name['Symbicort']['genericNonPreferred'])
        self.assertIn('All methylphenidate IR generic', by_name)
        self.assertIn('methylphenidate soln', by_name)
        self.assertNotIn('Typical', by_name)  # a heading bar in the page-header colour


REPO = Path(__file__).parents[2]


def seg(x: float, y: float, text: str, bold: bool = False, x1: Optional[float] = None) -> dict:
    return {'x0': x, 'x1': x1 if x1 is not None else x + len(text) * 5, 'y': y, 'text': text,
            'fonts': {'Arial-BoldMT' if bold else 'Calibri'}, 'size': 11}


def committed_rows(test: unittest.TestCase, name: str, reader: str) -> list[dict]:
    """Rows from a PDF committed under sources/ (skipped when PyMuPDF is not installed)."""
    try:
        import fitz  # noqa: F401
    except ImportError:
        test.skipTest('PyMuPDF not installed')
    path = REPO / 'sources' / name
    rows, stats = getattr(P, reader)(path)
    test.assertFalse(stats.get('failed_pages'))
    return rows


def find_row(test: unittest.TestCase, rows: list[dict], drug: str, page: int) -> dict:
    found = [r for r in rows if r['drug'] == drug and r['page'] == page]
    test.assertEqual(len(found), 1, f'{drug} on p.{page}: {len(found)} rows')
    return found[0]


class MinnesotaPdl(unittest.TestCase):
    def test_side_by_side_columns_headings_and_continuations(self) -> None:
        segments = [seg(36, 10, 'ANGIOTENSIN MODULATORS section updated 8-4-2026', bold=True),
                    seg(41.6, 25, 'Preferred', bold=True), seg(311, 25, 'Nonpreferred', bold=True),
                    seg(41.6, 40, 'LISINOPRIL (ORAL)'), seg(311, 40, 'EXFORGE HCT (ORAL)LOTREL (ORAL)'),
                    seg(311, 53, 'LOTREL (ORAL)'), seg(311, 66, 'CLINDAMYCIN / BENZOYL PEROXIDE (BENZACLIN)'),
                    seg(311, 79, 'W/PUMP (TOPICAL)'), seg(41.6, 53, 'INSULIN ASPART PROTAMINE INSULIN', x1=293),
                    seg(41.6, 66, 'PEN (AG) (SUBCUTANE.)'), seg(41.6, 80, '* Not all OTC products are covered'),
                    seg(59.6, 93, 'NDC lookup website'), seg(311, 92, 'NONE')]
        rows, section = P.parse_minnesota_segments(segments, '')
        self.assertEqual(section, 'ANGIOTENSIN MODULATORS')
        self.assertEqual([(r['drug'], r['status']) for r in rows], [
            ('LISINOPRIL (ORAL)', 'Preferred'), ('EXFORGE HCT (ORAL)', 'Non-preferred'),
            ('LOTREL (ORAL)', 'Non-preferred'), ('CLINDAMYCIN / BENZOYL PEROXIDE (BENZACLIN) W/PUMP (TOPICAL)', 'Non-preferred'),
            ('INSULIN ASPART PROTAMINE INSULIN PEN (AUTHORIZED GENERIC) (SUBCUTANEOUS)', 'Preferred')])
        self.assertEqual(rows[0]['flags'], [])
        self.assertEqual(rows[1]['flags'], ['PA'])

    def test_products_need_a_heading_and_continuations_need_a_product(self) -> None:
        with self.assertRaises(ValueError):
            P.parse_minnesota_segments([seg(41.6, 40, 'LISINOPRIL (ORAL)')], '')
        with self.assertRaises(ValueError):
            P.parse_minnesota_segments([seg(41.6, 40, '(ORAL)')], 'CLASS')
        with self.assertRaises(ValueError):
            P.parse_minnesota_segments([seg(330, 25, 'Preferred', bold=True)], 'CLASS')

    def test_committed_edition_pins_known_rows(self) -> None:
        rows = committed_rows(self, 'mn-medicaid-pdl-2026-08.pdf', 'extract_minnesota_pdf')
        self.assertEqual(len({(r['page'], r['raw']) for r in rows}), len(rows))
        self.assertGreaterEqual(len(rows), 1900)
        expect = [('LISINOPRIL (ORAL)', 5, 'Preferred', 'ANGIOTENSIN MODULATORS'),
                  ('EXFORGE HCT (ORAL)', 5, 'Non-preferred', 'ANGIOTENSIN MODULATOR COMBINATIONS'),
                  ('NEXIUM SUSPENSION (ORAL)', 32, 'Preferred', 'PROTON PUMP INHIBITORS'),
                  ('PROTONIX (ORAL)', 32, 'Non-preferred', 'PROTON PUMP INHIBITORS'),
                  ('MICONAZOLE NITRATE/ZINC OXIDE/PETROLATUM (VUSION) (TOPICAL)', 10, 'Non-preferred', 'ANTIFUNGALS, TOPICAL'),
                  ('NEFFY SPRAY (NASAL)', 19, 'Non-preferred', 'EPINEPHRINE, SELF-INJECTED'),
                  ('LEVALBUTEROL NEBULIZER SOLUTION CONCENTRATE (INHALATION)', 15, 'Non-preferred', 'BRONCHODILATORS, BETA AGONIST')]
        for drug, page, status, section in expect:
            with self.subTest(drug=drug):
                row = find_row(self, rows, drug, page)
                self.assertEqual((row['status'], row['section']), (status, section))
                self.assertEqual(row['flags'], [] if status == 'Preferred' else ['PA'])
        self.assertFalse([r for r in rows if re.search(r'section updated|^(?:Non)?preferred$', r['drug'], re.I)])


def in_seg(x: float, y: float, text: str, font: str = 'Calibri', size: float = 11, open_: bool = True) -> dict:
    return {'x0': x, 'x1': x + len(text) * 5, 'y': y, 'text': text, 'fonts': {font}, 'size': size, 'open': open_}


class IndianaPdl(unittest.TestCase):
    BOUNDS = (180.0, 385.0, 640.0)

    def page(self) -> list[dict]:
        bullet = lambda x, y: in_seg(x, y, '•', 'SymbolMT')
        return [in_seg(660, 44, 'PA CRITERIA', 'Calibri-Bold', 16),
                # row 1: ACE Inhibitors
                in_seg(40, 90, 'ACE Inhibitors', 'Calibri-Bold'),
                bullet(184.8, 90), in_seg(202.8, 90, 'lisinopril'),
                bullet(184.8, 101), in_seg(202.8, 101, 'enalapril oral'), in_seg(202.8, 112, 'soln'),
                in_seg(395.6, 90, 'PA criteria must be met for the following:'),
                bullet(394.6, 101), in_seg(412.6, 101, 'Qbrelis'),
                in_seg(412.6, 113, 'o', 'CourierNewPSMT'), in_seg(430.6, 112, 'ST – must be 6 years of age'),
                in_seg(430.6, 123, 'or older'),
                bullet(394.6, 134), in_seg(412.6, 134, 'adalimumab products'),
                in_seg(412.6, 146, 'o', 'CourierNewPSMT'), in_seg(430.6, 145, 'Humira'),
                in_seg(412.6, 157, 'o', 'CourierNewPSMT'), in_seg(430.6, 156, 'Hyrimoz'),
                # row 2: an SSRI list whose heading's "*" points at the PA CRITERIA column
                in_seg(40, 210, 'Antidepressants', 'Calibri-Bold'),
                in_seg(185.8, 210, 'SSRI', 'Calibri-BoldItalic'),
                in_seg(185.8, 222, 'PA criteria must be met for the following*:'),
                bullet(184.8, 234), in_seg(202.8, 234, 'sertraline tab'),
                in_seg(648, 222, '*PA is required for'), in_seg(648, 234, 'duplicate therapy', open_=False),
                in_seg(40, 560, 'Effective for FFS and Managed Care')]

    def rows(self, segments: list[dict]) -> list[dict]:
        state = P.IndianaState()
        P.parse_indiana_segments(segments, self.BOUNDS, [80, 200], state, 13)
        return P.indiana_rows(state.out)

    def test_columns_headings_notes_and_sub_products(self) -> None:
        rows = {r['drug']: r for r in self.rows(self.page())}
        self.assertEqual(list(rows), ['lisinopril', 'enalapril oral soln', 'Qbrelis', 'Humira', 'Hyrimoz',
                                      'sertraline tab'])
        self.assertEqual((rows['lisinopril']['status'], rows['lisinopril']['flags']), ('Preferred', []))
        self.assertEqual(rows['Qbrelis']['status'], 'Non-preferred')
        self.assertEqual(rows['Qbrelis']['flags'], ['PA', 'ST'])
        self.assertIn('ST – must be 6 years of age or older', rows['Qbrelis']['notes'])
        self.assertEqual(rows['Humira']['section'], 'ACE Inhibitors')
        self.assertTrue(rows['Hyrimoz']['raw'].startswith('adalimumab products: Hyrimoz'))
        sertraline = rows['sertraline tab']
        self.assertEqual((sertraline['section'], sertraline['subsection'], sertraline['flags']),
                         ('Antidepressants', 'SSRI', []))
        self.assertIn('PA only when: PA is required for duplicate therapy', sertraline['notes'])

    def test_products_need_a_class_and_a_list(self) -> None:
        header = [in_seg(660, 44, 'PA CRITERIA', 'Calibri-Bold', 16)]
        with self.assertRaises(ValueError):
            self.rows(header + [in_seg(184.8, 90, '•', 'SymbolMT'), in_seg(202.8, 90, 'lisinopril')])
        with self.assertRaises(ValueError):
            self.rows(header + [in_seg(40, 90, 'ACE Inhibitors', 'Calibri-Bold'), in_seg(250, 90, 'stray text')])
        with self.assertRaises(ValueError):
            self.rows([in_seg(40, 90, 'ACE Inhibitors', 'Calibri-Bold')])

    def test_committed_edition_pins_known_rows(self) -> None:
        rows = committed_rows(self, 'in-medicaid-pdl-2026-08.pdf', 'extract_indiana_pdf')
        self.assertEqual(len({(r['page'], r['raw']) for r in rows}), len(rows))
        self.assertGreaterEqual(len(rows), 1450)
        expect = [('lisinopril', 13, 'Preferred', 'ACE Inhibitors', []),
                  ('captopril', 13, 'Non-preferred', 'ACE Inhibitors', ['PA']),
                  ('Qbrelis', 13, 'Non-preferred', 'ACE Inhibitors', ['PA', 'ST']),
                  ('Edarbi', 13, 'Preferred', 'Angiotensin Receptor Blockers', ['QL']),
                  ('sertraline tab', 24, 'Preferred', 'Mental Health Agents: Antidepressant Agents', []),
                  ('Vyvanse cap', 29, 'Preferred', 'Mental Health Agents: Stimulants', ['PA']),
                  ('Leukine', 53, 'Non-preferred', 'Leukocyte Stimulants', ['PA', 'ST']),
                  ('adalimumab-adaz', 61, 'Preferred', 'Targeted Immunomodulators', ['PA']),
                  ('Hyrimoz', 61, 'Non-preferred', 'Targeted Immunomodulators', ['PA'])]
        for drug, page, status, section, flags in expect:
            with self.subTest(drug=drug):
                row = find_row(self, rows, drug, page)
                self.assertEqual((row['status'], row['section'], row['flags']), (status, section, flags))
        self.assertIn('PA only when: PA is required for duplication of SSRI/SNRI/NRI therapy',
                      find_row(self, rows, 'sertraline tab', 24)['notes'])
        self.assertFalse([r for r in rows if re.search(r'criteria must be met|^(?:NON-)?PREFERRED$|^(?:•|o\b)', r['drug'])])


def span(x: float, y: float, text: str, font: str = 'ArialMT', size: float = 11) -> tuple:
    return (x, y, x + len(text) * 5.2, y + 12, text, font, size)


class SouthCarolinaPdl(unittest.TestCase):
    """Fixture modelled on pp.3, 14, 19 and 42 of the 2026-12-01 SC Medicaid PDL."""

    def page(self) -> list[tuple]:
        bullet = lambda x, y: span(x, y, '\uf09f', 'Wingdings-Regular')
        bold = 'Arial-BoldMT'
        header = lambda y: [span(146.1, y, 'PREFERRED', bold), span(384.1, y, 'NON-PREFERRED', bold)]
        return [span(54, 121, 'ANALGESICS', bold), span(54, 149, 'NEUROPATHIC PAIN AND SELECT AGENTS', bold),
                *header(175),
                bullet(55.4, 192), span(60.5, 192, ' duloxetine capsule (generic for Cymbalta)'),
                bullet(307.5, 192), span(312.5, 192, ' Drizalma Sprinkle'),
                bullet(55.4, 207), span(60.5, 207, ' gabapentin solution/tablet (generic for'),
                span(69.9, 221, 'Neurontin)'),
                bullet(307.5, 207), span(312.5, 207, ' Humira injection'), span(400, 205, '1', size=7),
                bullet(55.4, 236), span(60.5, 236, ' Fycompa tablet – '), span(160, 236, 'Clinical Criteria', bold),
                span(69.9, 250, 'Applies', bold),
                span(307.5, 236, 'Trial and failure of 1 Preferred product required', bold),
                span(307.5, 250, 'prior to Non-Preferred products', bold),
                span(54, 300, 'ANTIHYPERLIPIDEMICS – PCSK9 INHIBITORS', bold),
                span(54, 325, 'Clinical Criteria applies to all medications in this class', bold),
                *header(350),
                bullet(55.4, 367), span(73.5, 367, 'Repatha injection'),
                bullet(307.5, 367), span(325.5, 367, 'Praluent injection'),
                span(54, 747, '© 2026 Prime Therapeutics Management LLC')]

    def rows(self, spans: list[tuple]) -> list[dict]:
        state = P.SouthCarolinaState()
        P.parse_southcarolina_spans(spans, state, 3)
        P._sc_flush(state)
        return state.out

    def test_side_by_side_lists_continuations_and_class_notes(self) -> None:
        rows = {r['drug']: r for r in self.rows(self.page())}
        self.assertEqual(list(rows), ['duloxetine capsule (generic for Cymbalta)', 'Drizalma Sprinkle',
                                      'gabapentin solution/tablet (generic for Neurontin)', 'Humira injection',
                                      'Fycompa tablet', 'Repatha injection', 'Praluent injection'])
        expect = {'duloxetine capsule (generic for Cymbalta)': ('Preferred', []),
                  'Drizalma Sprinkle': ('Non-preferred', ['PA']),
                  'gabapentin solution/tablet (generic for Neurontin)': ('Preferred', []),
                  'Fycompa tablet': ('Preferred', ['PA']),
                  'Repatha injection': ('Preferred', ['PA']),
                  'Praluent injection': ('Non-preferred', ['PA'])}
        for drug, (status, flags) in expect.items():
            with self.subTest(drug=drug):
                self.assertEqual((rows[drug]['status'], rows[drug]['flags']), (status, flags))
        self.assertEqual(rows['duloxetine capsule (generic for Cymbalta)']['section'], 'NEUROPATHIC PAIN AND SELECT AGENTS')
        self.assertIn('Clinical Criteria Applies', rows['Fycompa tablet']['notes'])
        self.assertIn('marked 1 (see class note)', rows['Humira injection']['notes'])
        self.assertIn('class note: Trial and failure of 1 Preferred product required prior to Non-Preferred products',
                      rows['Drizalma Sprinkle']['notes'])
        self.assertEqual(rows['Repatha injection']['section'], 'ANTIHYPERLIPIDEMICS – PCSK9 INHIBITORS')

    def test_products_need_a_table(self) -> None:
        with self.assertRaises(ValueError):
            self.rows([span(55.4, 192, '\uf09f', 'Wingdings-Regular'), span(60.5, 192, ' duloxetine capsule')])


class LouisianaPdl(unittest.TestCase):
    """Fixture modelled on pp.3, 4, 31-32 and 46 of the 2026-07-01 (updated 10/23/2026) LA PDL/NPDL."""

    def page(self) -> list[dict]:
        return [seg(76.7, 75.9, 'ADD/ADHD', bold=True),
                seg(183.9, 75.9, 'Amphetamine Salt Combo ER Capsule(AG; Generic)'),
                seg(434.1, 75.9, 'Amphetamine ODT (Adzenys XR ODT®)'),
                seg(41.5, 91.7, 'Stimulants and Related Agents', bold=True),
                seg(183.9, 91.7, 'Atomoxetine Capsule (Generic)'),
                seg(434.1, 91.7, 'MVI/Minerals No.89/Iron/FA (DermacinRx – Folitin-Z™ /'),
                seg(24.5, 107.6, '*Criteria'), seg(436.3, 107.6, 'Ribotin-E™)'),
                seg(274, 123.5, 'ORAL AGENTS', bold=True), seg(436.3, 123.5, 'NONE', bold=True),
                seg(183.9, 139.4, 'Linagliptin/Empagliflozin (Glyxambi®) (See SGLT2 Criteria)'),
                seg(187.3, 316.8, 'Clonidine Patch (AG; Generic)'),
                seg(25.8, 317.0, 'HEART DISEASE, HYPERLIPIDEMIA', bold=True),
                seg(436.3, 316.8, 'Clonidine ER Tablet (AG; Nexiclon XR®)'),
                seg(71.3, 334.1, 'Sympatholytics', bold=True)]

    def rows(self, segments: list[dict]) -> list[dict]:
        state = P.LouisianaState()
        P.parse_louisiana_segments(segments, state, 3)
        return P.louisiana_rows(state.items)

    def test_class_column_wrapped_products_and_subheadings(self) -> None:
        rows = {r['drug']: r for r in self.rows(self.page())}
        self.assertEqual(list(rows), [
            'Amphetamine Salt Combo ER Capsule(AG; Generic)', 'Amphetamine ODT (Adzenys XR ODT)',
            'Atomoxetine Capsule (Generic)', 'MVI/Minerals No.89/Iron/FA (DermacinRx – Folitin-Z / Ribotin-E)',
            'Linagliptin/Empagliflozin (Glyxambi)', 'Clonidine Patch (AG; Generic)',
            'Clonidine ER Tablet (AG; Nexiclon XR)'])
        stim = rows['Amphetamine Salt Combo ER Capsule(AG; Generic)']
        self.assertEqual((stim['status'], stim['flags'], stim['section']),
                         ('Preferred', [], 'ADD/ADHD – Stimulants and Related Agents'))
        self.assertEqual((rows['Amphetamine ODT (Adzenys XR ODT)']['status'],
                          rows['Amphetamine ODT (Adzenys XR ODT)']['flags']), ('Non-preferred', ['PA']))
        self.assertEqual(rows['Linagliptin/Empagliflozin (Glyxambi)']['subsection'], 'ORAL AGENTS')
        self.assertIn('See SGLT2 Criteria', rows['Linagliptin/Empagliflozin (Glyxambi)']['notes'])
        # The class name sits 0.2pt below its first row; the row still belongs to it.
        self.assertEqual(rows['Clonidine Patch (AG; Generic)']['section'], 'HEART DISEASE, HYPERLIPIDEMIA – Sympatholytics')
        self.assertEqual(rows['Clonidine ER Tablet (AG; Nexiclon XR)']['status'], 'Non-preferred')

    def test_continued_class_keeps_its_name(self) -> None:
        rows = self.rows([seg(45.8, 75.9, 'ACNE AGENTS, TOPICAL', bold=True), seg(187.3, 75.9, 'Adapalene Gel (Generic)'),
                          seg(25, 600, 'ACNE AGENTS, TOPICAL Continued', bold=True),
                          seg(200, 600, '(Preferred agents listed on page 1)', bold=True),
                          seg(436.3, 600, 'Tazarotene Foam (AG; Fabior®)')])
        self.assertEqual([(r['drug'], r['section']) for r in rows],
                         [('Adapalene Gel (Generic)', 'ACNE AGENTS, TOPICAL'),
                          ('Tazarotene Foam (AG; Fabior)', 'ACNE AGENTS, TOPICAL')])
        with self.assertRaises(ValueError):
            self.rows([seg(187.3, 75.9, 'Adapalene Gel (Generic)')])


class ArkansasPdl(unittest.TestCase):
    """Fixture modelled on pp.7, 9 and 11 of the 2026-10-01 Arkansas Medicaid PDL."""

    def page(self) -> list[dict]:
        b = '\uf09f '
        return [seg(54, 42.9, 'ANALGESICS', bold=True),
                seg(54, 68.9, 'Medications marked with an asterisk (*) may be subject to clinical criteria', bold=True),
                seg(54, 124.4, 'NARCOTIC AGONIST ANALGESICS – LONG-ACTING OPIOIDS', bold=True),
                seg(54, 149.1, 'Updated: 07/01/2025'),
                seg(54, 174.2, 'PREFERRED AGENTS', bold=True),
                seg(54, 196.1, b + 'BUTRANS (buprenorphine)* BRAND ONLY'),
                seg(54, 213.4, b + 'morphine sulfate ER tablet (generic for MS CONTIN)*'),
                seg(54, 251.6, 'NON-PREFERRED AGENTS', bold=True),
                seg(54, 273.6, b + 'buprenorphine patch (generic for BUTRANS)'),
                seg(54, 290.8, b + 'diclofenac sodium 1% topical gel (generic for VOLTAREN) – As of 03/20/2026, there are no'),
                seg(68.4, 306.0, 'rebate eligible products.'),
                seg(54, 323.0, b + 'NONE'),
                seg(54, 360.0, 'MAY BILL THROUGH PHARMACY OR MEDICAL BENEFITS', bold=True),
                seg(54, 380.0, 'PREFERRED MAT INJECTABLES – NO PA REQUIRED (PHARMACY)', bold=True),
                seg(54, 400.0, b + 'VIVITROL IM (naltrexone)'),
                seg(54, 500.0, 'REVISION HISTORY', bold=True),
                seg(54, 520.0, b + 'Updated PDL classes')]

    def rows(self, segments: list[dict]) -> list[dict]:
        state = P.ArkansasState()
        P.parse_arkansas_segments(segments, state, 7)
        return P.arkansas_rows(state.items)

    def test_lists_asterisks_and_wrapped_remarks(self) -> None:
        rows = {r['drug']: r for r in self.rows(self.page())}
        self.assertEqual(list(rows), ['BUTRANS (buprenorphine)', 'morphine sulfate ER tablet (generic for MS CONTIN)',
                                      'buprenorphine patch (generic for BUTRANS)',
                                      'diclofenac sodium 1% topical gel (generic for VOLTAREN)', 'VIVITROL IM (naltrexone)'])
        for row in rows.values():
            self.assertEqual(row['section'], 'NARCOTIC AGONIST ANALGESICS – LONG-ACTING OPIOIDS')
        self.assertEqual((rows['BUTRANS (buprenorphine)']['status'], rows['BUTRANS (buprenorphine)']['flags']),
                         ('Preferred', ['PA']))
        self.assertIn('BRAND ONLY', rows['BUTRANS (buprenorphine)']['notes'])
        self.assertEqual(rows['buprenorphine patch (generic for BUTRANS)']['status'], 'Non-preferred')
        self.assertIn('As of 03/20/2026, there are no rebate eligible products.',
                      rows['diclofenac sodium 1% topical gel (generic for VOLTAREN)']['notes'])
        vivitrol = rows['VIVITROL IM (naltrexone)']
        self.assertEqual((vivitrol['status'], vivitrol['flags']), ('Preferred', []))
        self.assertIn('class note: MAY BILL THROUGH PHARMACY OR MEDICAL BENEFITS', vivitrol['notes'])

    def test_products_need_a_class_and_a_list(self) -> None:
        with self.assertRaises(ValueError):
            self.rows([seg(54, 196.1, '\uf09f BUTRANS (buprenorphine)')])
        with self.assertRaises(ValueError):
            self.rows([seg(54, 149.1, 'Updated: 07/01/2025')])


class IdahoPdl(unittest.TestCase):
    """Fixture modelled on pp.2, 3, 23 and 25 of the 2026-09-01 Idaho Medicaid PDL."""

    COLS = (36.0, 216.0, 396.0)

    def page(self) -> list[dict]:
        return [seg(35.8, 124, 'ANALGESICS, OPIOID – LONG-ACTING {CC}'),
                seg(90.4, 136, 'Preferred Agents'), seg(260.6, 136, 'Non-Preferred Agents'),
                seg(448.3, 136, 'Additional Criteria'),
                seg(35.8, 147, 'BELBUCA (buprenorphine buccal film)'), seg(216.0, 147, 'buprenorphine transdermal'),
                seg(396.0, 147, '■ Link to PA Form for Opioid Analgesics'),
                seg(35.8, 159, 'morphine ER tablets'), seg(216.0, 159, 'fentanyl transdermal {CC}'),
                seg(432.0, 159, 'continued criteria'),
                seg(35.8, 341, 'ANALGESICS, OPIOID – SHORT-ACTING {CC,}'), seg(35.8, 353, 'QTY'),
                seg(90.4, 363, 'Preferred Agents'), seg(255.0, 363, 'Non-Preferred Agents {CC}'),
                seg(35.8, 375, 'oxycodone tablets, capsules, solution,'), seg(39.1, 386, 'concentrate and oral syringe'),
                seg(35.8, 500, 'HIV AGENTS'),
                seg(90.4, 512, 'Preferred Agents'), seg(260.6, 512, 'Non-Preferred Agents'),
                seg(219.0, 523, 'Combination Products – Multiple Classes'),
                seg(35.8, 535, 'BIKTARVY'), seg(216.0, 535, 'efavirenz/lamivudine/tenofovir disoproxil'),
                seg(35.8, 546, '(bictegravir/emtricitabine/tenofovir'), seg(216.0, 546, 'fumarate (SYMFI)'),
                seg(35.8, 557, 'alafenamide)'), seg(216.0, 557, 'INVOKAMET XR (canagliflozin/metformin'),
                seg(216.0, 568, 'SEGLUROMET (ertugliflozin/metformin)'),
                seg(35.8, 579, 'REPATHA sureclick, syringe'), seg(39.4, 590, '(evolocumab){PC}')]

    def rows(self, segments: list[dict]) -> list[dict]:
        state = P.IdahoState()
        headings = {'ANALGESICS, OPIOID – LONG-ACTING {CC}', 'ANALGESICS, OPIOID – SHORT-ACTING {CC,}', 'QTY', 'HIV AGENTS'}
        P.parse_idaho_segments(segments, lambda g: g['text'] in headings, self.COLS, state, 3,
                               lambda g: g['text'].startswith('Combination Products'))
        return P.idaho_rows(state.items)

    def test_columns_codes_criteria_and_wraps(self) -> None:
        rows = {r['drug']: r for r in self.rows(self.page())}
        self.assertEqual(list(rows), [
            'BELBUCA (buprenorphine buccal film)', 'buprenorphine transdermal', 'morphine ER tablets',
            'fentanyl transdermal', 'oxycodone tablets, capsules, solution, concentrate and oral syringe',
            'BIKTARVY (bictegravir/emtricitabine/tenofovir alafenamide)',
            'efavirenz/lamivudine/tenofovir disoproxil fumarate (SYMFI)', 'INVOKAMET XR (canagliflozin/metformin',
            'SEGLUROMET (ertugliflozin/metformin)', 'REPATHA sureclick, syringe (evolocumab)'])
        belbuca = rows['BELBUCA (buprenorphine buccal film)']
        self.assertEqual((belbuca['status'], belbuca['flags'], belbuca['section']),
                         ('Preferred', ['PA'], 'ANALGESICS, OPIOID – LONG-ACTING'))
        self.assertIn('criteria: Link to PA Form for Opioid Analgesics continued criteria', belbuca['notes'])
        fentanyl = rows['fentanyl transdermal']
        self.assertEqual((fentanyl['status'], fentanyl['flags']), ('Non-preferred', ['PA']))
        self.assertIn('codes: CC', fentanyl['notes'])
        oxy = rows['oxycodone tablets, capsules, solution, concentrate and oral syringe']
        self.assertEqual(oxy['section'], 'ANALGESICS, OPIOID – SHORT-ACTING')
        biktarvy = rows['BIKTARVY (bictegravir/emtricitabine/tenofovir alafenamide)']
        self.assertEqual((biktarvy['status'], biktarvy['flags'], biktarvy['subsection']),
                         ('Preferred', [], 'Combination Products – Multiple Classes'))
        self.assertEqual(rows['efavirenz/lamivudine/tenofovir disoproxil fumarate (SYMFI)']['status'], 'Non-preferred')
        repatha = rows['REPATHA sureclick, syringe (evolocumab)']
        self.assertEqual((repatha['status'], repatha['flags']), ('Preferred', ['PA']))

    def test_a_class_code_marked_on_the_non_preferred_column_leaves_preferred_products_without_pa(self) -> None:
        rows = {r['drug']: r for r in self.rows(self.page())}
        oxy = rows['oxycodone tablets, capsules, solution, concentrate and oral syringe']
        self.assertEqual(oxy['flags'], ['QL'])
        self.assertIn('class codes: CC, QTY', oxy['notes'])

    def criteria_page(self, *criteria: str) -> list[dict]:
        return [seg(35.8, 124, 'STIMULANTS AND RELATED DRUGS {CC}'),
                seg(90.4, 136, 'Preferred Agents'), seg(260.6, 136, 'Non-Preferred Agents'),
                seg(35.8, 147, 'dexmethylphenidate IR'), seg(216.0, 147, 'ZENZEDI (dextroamphetamine)'),
                seg(35.8, 159, 'modafinil {PC}'),
                *(seg(396.0, 171 + 12 * i, text) for i, text in enumerate(criteria))]

    def test_diagnosis_code_and_non_preferred_criteria_are_not_pa_for_preferred_products(self) -> None:
        state = P.IdahoState()
        claim = 'member’s record or submitted with pharmacy claim'
        P.parse_idaho_segments(self.criteria_page(
            '■ Clinical Criteria', f'\uf076 ICD-10 diagnosis of ADHD in {claim}',
            '■ Criteria for Non-Preferred Agent', '\uf076 Adequate trial and failure of a preferred agent',
            '■ Link to PA Form for Oxybate Salts'),
            lambda g: g['text'].startswith('STIMULANTS'), self.COLS, state, 40)
        rows = {r['drug']: r['flags'] for r in P.idaho_rows(state.items)}
        self.assertEqual(rows, {'dexmethylphenidate IR': [], 'ZENZEDI (dextroamphetamine)': ['PA'], 'modafinil': ['PA']})
        self.assertTrue(P.idaho_rows(state.items)[0]['classCriteria'])

    def test_own_pc_marker_is_not_pa_when_its_subclass_asks_only_for_a_diagnosis_code(self) -> None:
        claim = 'member’s record or submitted with pharmacy claim'
        segments = [
            seg(35.8, 124, 'PULMONARY ARTERIAL HYPERTENSION AGENTS'),
            seg(90.4, 136, 'Preferred Agents'), seg(260.6, 136, 'Non-Preferred Agents'),
            seg(219.0, 147, 'Endothelin Receptor Antagonists'),
            seg(35.8, 159, 'ambrisentan {PC}'),
            seg(396.0, 159, '■ Criteria for Preferred Agent'),
            seg(396.0, 171, '\uf076 Submission of chart notes documenting diagnosis'),
            seg(219.0, 200, 'PDE-5 Inhibitors'),
            seg(35.8, 212, 'tadalafil {PC}'),
            seg(396.0, 212, '■ Criteria for Preferred Agent'),
            seg(396.0, 224, f'\uf076 ICD-10 diagnosis of PAH in {claim}'),
            seg(219.0, 250, 'Other Inhibitors'),
            seg(35.8, 262, 'sildenafil {PC}'),
        ]
        state = P.IdahoState()
        P.parse_idaho_segments(segments, lambda g: g['text'].startswith('PULMONARY'), self.COLS, state, 37,
                               lambda g: g['x0'] == 219.0)
        rows = {r['drug']: r for r in P.idaho_rows(state.items)}
        self.assertEqual({drug: row['flags'] for drug, row in rows.items()},
                         {'ambrisentan': ['PA'], 'tadalafil': [], 'sildenafil': ['PA']})
        self.assertTrue(rows['tadalafil']['classCriteria'])
        self.assertTrue(rows['tadalafil']['diagnosisCodeOnly'])
        self.assertNotIn('diagnosisCodeOnly', rows['ambrisentan'])
        self.assertIn('codes: PC', rows['tadalafil']['notes'])

    def test_a_pa_form_or_chart_notes_still_apply_to_preferred_products(self) -> None:
        for criteria in (('■ Link to PA Form for Growth Hormone',),
                         ('■ Criteria for Preferred Agent', '\uf076 Submission of chart notes documenting diagnosis',
                          '■ Criteria for Non-Preferred Agent', '\uf076 Trial of a preferred agent')):
            state = P.IdahoState()
            P.parse_idaho_segments(self.criteria_page(*criteria), lambda g: g['text'].startswith('STIMULANTS'),
                                   self.COLS, state, 40)
            self.assertEqual(P.idaho_rows(state.items)[0]['flags'], ['PA'], criteria)

    def test_products_need_a_class(self) -> None:
        with self.assertRaises(ValueError):
            self.rows([seg(35.8, 147, 'BELBUCA (buprenorphine buccal film)')])
        with self.assertRaises(ValueError):
            self.rows([seg(35.8, 124, 'ANALGESICS, OPIOID – LONG-ACTING {CC}'), seg(39.4, 147, 'syringe')])


def mt_seg(x: float, y: float, text: str, font: str = 'Calibri') -> dict:
    return {'x0': x, 'x1': x + 100, 'y': y, 'text': text, 'fonts': {font}, 'size': 10}


class MontanaPdl(unittest.TestCase):
    """Fixture modelled on pp.1, 15 and 17 of the 2026-07-30 Montana Medicaid PDL."""

    def page(self) -> list[dict]:
        b, i = 'Calibri-Bold', 'Calibri-Italic'
        header = lambda y: [mt_seg(37.4, y, 'Preferred Agents', b), mt_seg(217.4, y, 'Non-Preferred', b),
                            mt_seg(343.4, y, 'Non-Preferred Cont.', b), mt_seg(469.4, y - 3, 'Limitations', b)]
        return [mt_seg(36.0, 101.9, 'ANALGESICS', b), mt_seg(36.0, 116.6, 'ANALGESICS, OPIOID – LONG-ACTING', b),
                *header(133.3),
                mt_seg(469.4, 150.5, 'No more than one long', b), mt_seg(37.4, 150.6, 'Butrans Patch #'),
                mt_seg(217.4, 150.6, 'Belbuca #', i), mt_seg(343.4, 162.6, 'morphine sulfate ER cap', i),
                mt_seg(469.4, 161.4, 'acting opioid allowed.', b), mt_seg(347.0, 173.5, '(Kadian) #', i),
                mt_seg(469.4, 185.4, '# Quantity limits apply', b), mt_seg(217.4, 186.5, 'Duragesic patch * #', i),
                mt_seg(217.4, 222.5, 'hydrocodone ER tab # %', i),
                mt_seg(36.0, 300.0, 'MOVEMENT DISORDER DRUGS', b), *header(316.0),
                mt_seg(469.4, 333.0, 'Clinical criteria applies to', b), mt_seg(37.4, 333.0, 'Austedo'),
                mt_seg(217.4, 333.0, 'saxagliptin-metformin ER (gen', i), mt_seg(343.4, 333.0, 'N/A', i),
                mt_seg(469.4, 344.0, 'this class', b), mt_seg(217.4, 345.0, 'Kombiglyze)', i),
                mt_seg(37.4, 345.0, 'Ingrezza Sprinkles @'),
                mt_seg(36.0, 370.0, 'ESTROGEN, OTHERS: ORAL/TRANSDERMAL', b), *header(386.0),
                mt_seg(37.4, 400.0, 'TRANSDERMAL', b), mt_seg(469.4, 400.0, 'N/A', b),
                mt_seg(217.4, 400.0, 'Climara', i), mt_seg(37.4, 412.0, 'estradiol patch (generic for Climara)'),
                mt_seg(343.4, 412.0, 'piperonyl butoxide/pyrethrins kit', i), mt_seg(343.4, 424.0, 'OTC', i)]

    def rows(self, segments: list[dict]) -> list[dict]:
        state = P.MontanaState()
        P.parse_montana_segments(segments, state, 1)
        return P.montana_rows(state.items)

    def test_columns_markers_class_notes_and_wraps(self) -> None:
        rows = {r['drug']: r for r in self.rows(self.page())}
        self.assertEqual(list(rows), [
            'Butrans Patch', 'Belbuca', 'morphine sulfate ER cap (Kadian)', 'Duragesic patch', 'hydrocodone ER tab',
            'Austedo', 'saxagliptin-metformin ER (gen Kombiglyze)', 'Ingrezza Sprinkles', 'Climara',
            'estradiol patch (generic for Climara)', 'piperonyl butoxide/pyrethrins kit OTC'])
        butrans = rows['Butrans Patch']
        self.assertEqual((butrans['status'], butrans['flags'], butrans['section']),
                         ('Preferred', ['QL'], 'ANALGESICS, OPIOID – LONG-ACTING'))
        self.assertIn('class note: No more than one long acting opioid allowed.', butrans['notes'])
        self.assertNotIn('# Quantity limits apply', butrans['notes'])
        self.assertEqual(rows['hydrocodone ER tab']['flags'], ['PA', 'QL'])
        self.assertIn('* generic available without PA', rows['Duragesic patch']['notes'])
        self.assertEqual(rows['morphine sulfate ER cap (Kadian)']['status'], 'Non-preferred')
        austedo = rows['Austedo']
        self.assertEqual((austedo['status'], austedo['flags']), ('Preferred', ['PA']))
        self.assertEqual(rows['Ingrezza Sprinkles']['flags'], ['PA'])
        estradiol = rows['estradiol patch (generic for Climara)']
        self.assertEqual((estradiol['status'], estradiol['flags'], estradiol['subsection']),
                         ('Preferred', [], 'TRANSDERMAL'))
        self.assertEqual(estradiol['section'], 'ESTROGEN, OTHERS: ORAL/TRANSDERMAL')

    def test_age_conditions_in_limitations_and_names_are_pa(self) -> None:
        b, i = 'Calibri-Bold', 'Calibri-Italic'
        table = lambda y, name, note, preferred, other: [
            mt_seg(36.0, y, name, b), mt_seg(37.4, y + 16, 'Preferred Agents', b), mt_seg(217.4, y + 16, 'Non-Preferred', b),
            mt_seg(343.4, y + 16, 'Non-Preferred Cont.', b), mt_seg(469.4, y + 16, 'Limitations', b),
            mt_seg(37.4, y + 32, preferred), mt_seg(217.4, y + 32, other, i), mt_seg(469.4, y + 32, note, b)]
        rows = {r['drug']: r for r in self.rows([
            *table(100, 'TOPICAL RETINOIDS', 'Requires clinical PA if > 26 years old.', 'adapalene gel 0.3% Rx', 'Aklief'),
            *table(200, 'ATYPICAL ANTIPSYCHOTICS', 'PA for class required for members eight and under', 'risperidone tablet', 'Caplyta'),
            *table(300, 'CORTICOSTEROIDS INHALED', 'N/A', 'fluticasone HFA 44mcg (<=5y.o.)', 'fluticasone HFA 44mcg (>=6y.o.)')])}
        self.assertEqual(rows['adapalene gel 0.3% Rx']['flags'], ['PA'])
        self.assertIn('; PA age condition: Requires clinical PA if > 26 years old.', rows['adapalene gel 0.3% Rx']['notes'])
        self.assertIn('; PA age condition: PA for class required for members eight and under', rows['risperidone tablet']['notes'])
        self.assertIn('; PA age condition: preferred only for the age in its name', rows['fluticasone HFA 44mcg (<=5y.o.)']['notes'])
        # a non-preferred product needs PA at every age
        self.assertNotIn('PA age condition', rows['Aklief']['notes'])
        self.assertNotIn('PA age condition', rows['fluticasone HFA 44mcg (>=6y.o.)']['notes'])

    def test_products_need_a_table(self) -> None:
        with self.assertRaises(ValueError):
            self.rows([mt_seg(37.4, 150.6, 'Butrans Patch #')])
        with self.assertRaises(ValueError):
            self.rows([mt_seg(36.0, 116.6, 'ANALGESICS', 'Calibri-Bold'),
                       mt_seg(37.4, 133.3, 'Preferred Agents', 'Calibri-Bold'), mt_seg(217.4, 133.3, 'Non-Preferred', 'Calibri-Bold'),
                       mt_seg(343.4, 133.3, 'Non-Preferred Cont.', 'Calibri-Bold'), mt_seg(41.0, 150.0, 'nasal spray')])


def ak_line(y: float, *cells: str) -> list[tuple]:
    xs = (61.8, 75.2, 207.3, 348.2, 365.2, 438.9, 476.7, 498.9, 529.5)
    return [(x, y, x + 20, y + 5.3, text, 'Calibri', 3.96) for x, text in zip(xs, cells) if text]


class AlaskaPdl(unittest.TestCase):
    """Fixture modelled on pp.1, 2 and 37 of the 2026-11-01 Alaska Medicaid PDL."""

    def page(self) -> list[tuple]:
        return [*ak_line(75.8, 'A', 'ANDROGENIC AGENTS', 'ANDROGEL GEL PUMP (TRANSDERM)', 'SSB', 'TESTOSTERONE',
                         '20.25/1.25', 'ON', '11/1/2026', 'NO CHANGE'),
                *ak_line(81.4, 'A', 'ANDROGENIC AGENTS', 'ANDRODERM (TRANSDERM)', 'SSB', 'TESTOSTERONE',
                         '2 MG/24 HR', 'OFF', '11/1/2026', 'CHANGE'),
                *ak_line(86.9, 'A', 'ANGIOTENSIN MODULATORS', 'LISINOPRIL (ORAL)', 'GEN', 'LISINOPRIL',
                         '10 MG', 'ON', '6/1/2026', 'NO CHANGE'),
                *ak_line(92.4, 'A', 'ANGIOTENSIN MODULATORS', 'QBRELIS (ORAL)', 'BWG', 'LISINOPRIL',
                         '1 MG/ML', 'OFF', '11/1/2026', 'NO CHANGE'),
                (425.0, 97.9, 470.0, 103.2, '80MG / 0.8 - 40MG/ 0.4', 'Calibri', 3.96),
                *ak_line(97.9, 'A', 'CYTOKINE AND CAM ANTAGONISTS', 'HUMIRA PEDIATRIC CROHN START', 'SSB',
                         'ADALIMUMAB', '', 'ON', '11/1/2026', 'NO CHANGE'),
                *ak_line(103.4, 'A', 'ANTICOAGULANTS', 'ELIQUIS (ORAL)', 'SSB', 'APIXABAN', '5 MG', 'ON',
                         '11/1/2026', 'NO CHANGE'),
                (51.0, 763.0, 90.0, 770.0, 'Posted 09/29/2026 ', 'Calibri', 8), (304.0, 763.0, 310.0, 770.0, '1 ', 'Calibri', 8)]

    def test_one_row_per_status_cell(self) -> None:
        rows = {r['drug']: r for r in P.alaska_rows(P.alaska_page_rows(self.page(), 1))}
        self.assertEqual(list(rows), [
            'ANDROGEL GEL PUMP (TRANSDERM) 20.25/1.25', 'ANDRODERM (TRANSDERM) 2 MG/24 HR', 'LISINOPRIL (ORAL) 10 MG',
            'QBRELIS (ORAL) 1 MG/ML', 'HUMIRA PEDIATRIC CROHN START 80MG / 0.8 - 40MG/ 0.4', 'ELIQUIS (ORAL) 5 MG'])
        androgel = rows['ANDROGEL GEL PUMP (TRANSDERM) 20.25/1.25']
        self.assertEqual((androgel['status'], androgel['flags'], androgel['section'], androgel['genericReference']),
                         ('Preferred', [], 'ANDROGENIC AGENTS', 'TESTOSTERONE'))
        androderm = rows['ANDRODERM (TRANSDERM) 2 MG/24 HR']
        self.assertEqual((androderm['status'], androderm['flags']), ('Non-preferred', ['PA']))
        self.assertIn('status changed from the previous PDL', androderm['notes'])
        self.assertEqual(rows['QBRELIS (ORAL) 1 MG/ML']['status'], 'Non-preferred')
        self.assertIn('drug type: brand with generic', rows['QBRELIS (ORAL) 1 MG/ML']['notes'])
        self.assertEqual(rows['LISINOPRIL (ORAL) 10 MG']['status'], 'Preferred')

    def test_text_outside_a_row_fails(self) -> None:
        with self.assertRaises(ValueError):
            P.alaska_page_rows(self.page() + [(207.3, 200.0, 240.0, 205.3, 'STRAY TEXT', 'Calibri', 3.96)], 1)
        with self.assertRaises(ValueError):
            P.alaska_page_rows([(476.7, 75.8, 482.8, 81.1, 'ON', 'Calibri', 3.96)], 1)


BLACK, WI_BLUE, WI_PURPLE = (0.0, 0.0, 0.0), (0.74, 0.84, 0.93), (0.7, 0.63, 0.78)


def wi_row(y: float, name: str, status: str, mark: str = '') -> list[tuple]:
    cells = [(20, name), (130 if mark == 'DR' else 156, mark), (184, status)]
    return [span(x, y, text, 'ArialMT', 9) for x, text in cells if text]


class WisconsinPdl(unittest.TestCase):
    """Fixture modelled on the first panel of pp.2, 5, 8 and 14 of the 2026-11 Wisconsin quick reference."""

    def state(self) -> "P.WisconsinState":
        bar = lambda y: (18.0, y, 204.0, y + 9, BLACK)
        rule = lambda y: (18.0, y, 204.0, y + 0.5, BLACK)
        rects = [bar(20), rule(39), rule(49), rule(59), rule(69), bar(70), rule(89), rule(99),
                 (179.0, 40.5, 204.0, 48.5, WI_PURPLE), (179.0, 50.5, 204.0, 58.5, WI_BLUE),
                 (18.0, 80.5, 179.0, 88.5, (1.0, 0.75, 0.0))]
        spans = [span(20, 20.5, 'Growth Hormone', 'Arial-BoldMT', 8),
                 *wi_row(29.5, 'Genotropin*', 'P'), *wi_row(39.5, 'Norditropin', 'P'),
                 *wi_row(49.5, 'Humatrope tablets SCN', 'NP'),
                 span(20, 59.5, '*Products are only covered for members 12 years of age or younger', 'ArialMT', 8),
                 span(20, 70.5, 'Antiparkinson\u2019s Agents (cont)', 'Arial-BoldMT', 8),
                 *wi_row(79.5, 'amantadine', 'P', 'DR'), *wi_row(89.5, 'rasagiline', 'NP'),
                 span(303, 591, 'Page 2 of 14', 'ArialMT', 9)]
        state = P.WisconsinState()
        P.parse_wisconsin_page(spans, rects, state, 2)
        return state

    def test_status_colour_footnotes_and_classes(self) -> None:
        rows = {r['drug']: r for r in P.wisconsin_rows(self.state())}
        self.assertEqual(list(rows), ['Genotropin', 'Norditropin', 'Humatrope tablets', 'amantadine', 'rasagiline'])
        self.assertEqual((rows['Genotropin']['status'], rows['Genotropin']['flags']), ('Preferred', ['AGE']))
        self.assertEqual((rows['Norditropin']['status'], rows['Norditropin']['flags']), ('Preferred', ['PA']))
        self.assertIn('specific drug PA form', rows['Norditropin']['notes'])
        humatrope = rows['Humatrope tablets']
        self.assertEqual((humatrope['status'], humatrope['flags']), ('Non-preferred', ['PA']))
        self.assertIn('SCN (SeniorCare', humatrope['notes'])
        amantadine = rows['amantadine']
        self.assertEqual((amantadine['section'], amantadine['flags']), ("Antiparkinson's Agents", []))
        self.assertIn('DR (diagnosis restriction)', amantadine['notes'])
        self.assertIn('monthly change', amantadine['notes'])

    def test_a_starred_age_footnote_makes_the_preferred_row_a_conditional_pa(self) -> None:
        state = P.WisconsinState()
        state.footnotes['Antipsychotics'] = ['*PA required for children 8 years of age and younger. Use the form.']
        state.items = [{'name': 'aripiprazole*', 'status': status, 'marks': [], 'forms': [], 'changed': False,
                        'section': 'Antipsychotics', 'page': 5} for status in ('P', 'NP')]
        preferred, nonpreferred = P.wisconsin_rows(state)
        self.assertCountEqual(preferred['flags'], ['PA', 'AGE'])
        self.assertIn('PA required for children 8 years of age and younger', preferred['notes'].split('; '))
        self.assertNotIn('PA required for children 8 years of age and younger', nonpreferred['notes'].split('; '))

    def test_a_row_without_a_status_or_an_unknown_colour_fails(self) -> None:
        rects = [(18.0, 20, 204.0, 29, BLACK), (18.0, 39, 204.0, 39.5, BLACK)]
        title = span(20, 20.5, 'Gout Agents', 'Arial-BoldMT', 8)
        with self.assertRaises(ValueError):
            P.parse_wisconsin_page([title, *wi_row(29.5, 'allopurinol', '')], rects, P.WisconsinState(), 8)
        with self.assertRaises(ValueError):
            P.parse_wisconsin_page([title, *wi_row(29.5, 'allopurinol', 'NP')],
                                   rects + [(179.0, 30.5, 204.0, 38.5, (0.1, 0.2, 0.3))], P.WisconsinState(), 8)


class WestVirginiaPdl(unittest.TestCase):
    """Fixture modelled on pp.7, 21, 25, 30 and 44 of the 2026-10-01 West Virginia PDL."""

    def rows(self) -> list[dict]:
        bold = 'Arial-BoldMT'
        spans = [span(78, 100, 'CYTOKINE & CAM ANTAGONISTS', bold, 12), span(330, 100, '{CL/PA}', bold, 8),
                 span(78, 114, 'CLASS PA CRITERIA: Non-preferred agents require a 90-day trial.', size=10),
                 span(350, 130, 'ANTI-TNFs', bold, 9),
                 span(78, 142, 'HADLIMA (adalimumab-', size=10), span(303, 142, 'ABRILADA (adalimumab-afzb)', size=10),
                 span(78, 152, 'bwwd) HUMIRA ', size=10), span(303, 152, 'adalimumab-aacf', size=10),
                 span(78, 162, '(adalimumab) infliximab ', size=10),
                 span(78, 200, 'BETA BLOCKERS', bold, 12),
                 span(78, 214, 'CLASS PA CRITERIA: Non-preferred agents require trials.', size=10),
                 span(78, 232, 'atenolol', size=10), span(303, 232, 'TENORMIN (atenolol) TOPROL XL (metoprolol)', size=10),
                 span(528, 232, '*Hemangeol will be authorized for infantile hemangioma.', size=10),
                 span(78, 243, 'HEMANGEOL (propranolol)*', size=10),
                 span(78, 270, 'MISCELLANEOUS COVERED AGENTS', bold, 12), span(78, 285, 'Abecma', size=10)]
        state = P.WestVirginiaState()
        P.parse_westvirginia_page(spans, [(129.0, 140.0)], [(113.0, 124.0), (213.0, 224.0)],
                                  [125.0, 196.0, 228.0, 260.0], state, 30)
        self.assertTrue(state.done)
        return P.westvirginia_rows(state)

    def test_columns_wraps_and_run_ons(self) -> None:
        rows = self.rows()
        self.assertEqual([r['drug'] for r in rows if r['status'] == 'Preferred'], [
            'HADLIMA (adalimumab-bwwd)', 'HUMIRA (adalimumab)', 'infliximab', 'atenolol', 'HEMANGEOL (propranolol)'])
        self.assertEqual([r['drug'] for r in rows if r['status'] == 'Non-preferred'], [
            'ABRILADA (adalimumab-afzb)', 'adalimumab-aacf', 'TENORMIN (atenolol)', 'TOPROL XL (metoprolol)'])

    def test_class_marks_and_starred_footnotes_set_flags(self) -> None:
        rows = {r['drug']: r for r in self.rows()}
        humira = rows['HUMIRA (adalimumab)']
        self.assertEqual((humira['section'], humira['subsection'], humira['flags']),
                         ('CYTOKINE & CAM ANTAGONISTS', 'ANTI-TNFs', ['PA']))
        self.assertEqual(rows['atenolol']['flags'], [])
        self.assertEqual(rows['TOPROL XL (metoprolol)']['flags'], ['PA'])
        hemangeol = rows['HEMANGEOL (propranolol)']
        self.assertEqual(hemangeol['flags'], ['PA'])
        self.assertTrue(hemangeol['notes'].startswith('Preferred; PA condition: see footnote:'), hemangeol['notes'])

    def test_class_criteria_that_require_pa_by_age_reach_preferred_rows(self) -> None:
        state = P.WestVirginiaState()
        section = {'name': 'STIMULANTS', 'codes': [], 'criteria':
                   'A prior authorization is required for adults 18 years of age or older.'}
        state.items = [{'text': 'clonidine ER', 'col': col, 'key': (0, ''), 'page': 57, 'sub': None,
                        'section': section} for col in (0, 1)]
        preferred, nonpreferred = P.westvirginia_rows(state)
        self.assertCountEqual(preferred['flags'], ['PA', 'AGE'])
        self.assertIn('PA condition: A prior authorization is required for adults 18 years of age or older.',
                      preferred['notes'])
        self.assertNotIn('PA condition', nonpreferred['notes'])

    def test_only_full_width_lines_are_band_colour(self) -> None:
        grey = (0.85, 0.85, 0.85)
        cell = lambda x0, x1, y, h: {'rect': SimpleNamespace(x0=x0, x1=x1, y0=y, y1=y + h, height=h), 'fill': grey}
        bars = [cell(72, 297, 215, 10), cell(297, 522, 215, 10), cell(522, 730, 215, 10), cell(522, 730, 300, 10),
                cell(72, 730, 400, 120)]
        self.assertEqual(P._wv_bands(bars, [grey], 12.5), [(215, 225)])


class NebraskaPdl(unittest.TestCase):
    """Fixture modelled on pp.5, 16, 31 and 89 of the 2026-12 NE Medicaid PDL."""

    def rows(self) -> list[dict]:
        bold = 'Arial-BoldMT'
        spans = [
            span(36, 100, 'ZOLEPLON{CL}'),
            span(36, 118, 'zolpidem tablet (generic AMBIEN)'), span(216, 100, 'BELSOMRA{AL, QL}'),
            span(216, 118, 'temazepam 7.5 mg, 22.5 mg'), span(216, 136, 'EDLUAR (zolpidem'), span(216, 150, 'tartrate)'),
            span(384, 100, '• Trial of two preferred agents'), span(384, 114, 'is required'),
            span(36, 190, 'OTHERS{CL}', bold),
            span(36, 215, 'eszopiclone (generic LUNESTA)'), span(216, 215, 'LUNESTA{NR}'),
        ]
        state = P.NebraskaState()
        P.parse_nebraska_table(spans, (214, 382), [183, 207], 'SEDATIVE HYPNOTICS{QL}', state, 3)
        return P.nebraska_rows(state.items)

    def test_columns_legend_codes_subclass_and_wraps(self) -> None:
        rows = {r['drug']: r for r in self.rows()}
        self.assertEqual(list(rows), [
            'ZOLEPLON', 'zolpidem tablet', 'eszopiclone', 'BELSOMRA', 'temazepam 7.5 mg, 22.5 mg',
            'EDLUAR (zolpidem tartrate)', 'LUNESTA'])
        self.assertEqual((rows['ZOLEPLON']['status'], rows['ZOLEPLON']['flags']), ('Preferred', ['PA', 'QL']))
        self.assertEqual((rows['zolpidem tablet']['flags'], rows['zolpidem tablet']['genericReference']),
                         (['QL'], 'AMBIEN'))
        self.assertEqual((rows['BELSOMRA']['status'], rows['BELSOMRA']['flags']), ('Non-preferred', ['PA', 'QL', 'AL']))
        self.assertIn('criteria: Trial of two preferred agents is required', rows['BELSOMRA']['notes'])
        self.assertEqual(rows['eszopiclone']['flags'], ['PA', 'QL'])
        self.assertIn('subclass codes: CL', rows['eszopiclone']['notes'])
        self.assertEqual(rows['LUNESTA']['flags'], ['PA', 'QL'])
        self.assertIn('codes: NR', rows['LUNESTA']['notes'])
        self.assertEqual(rows['eszopiclone']['section'], 'SEDATIVE HYPNOTICS')
        self.assertNotIn('OTHERS', rows)

    def test_table_needs_a_class_heading_and_known_codes(self) -> None:
        with self.assertRaises(ValueError):
            P.parse_nebraska_table([], (214, 382), [], '', P.NebraskaState(), 3)
        with self.assertRaises(ValueError):
            P.parse_nebraska_table([span(36, 100, 'ZOLEPLON{XX}')], (214, 382), [], 'SEDATIVE HYPNOTICS',
                                   P.NebraskaState(), 3)


class MainePdl(unittest.TestCase):
    """Fixture modelled on pp.11, 19, 27 and 47 of the 2026-10 MaineCare PDL."""

    def rows(self, spans: list[tuple], indicators: list[tuple], subheads: list[tuple] = ()) -> list[dict]:
        state = P.MaineState()
        P.parse_maine_box(spans, list(subheads), indicators, state, 11)
        self.skipped = state.skipped
        return P.maine_rows(state.items)

    def box(self) -> tuple[list[tuple], list[tuple]]:
        pref = lambda y, text: (125, y, 200, y + 7, text, 'ArialNarrow', 4.8)
        nonpref = lambda y, text: (266, y, 350, y + 7, text, 'ArialNarrow', 4.8)
        note = lambda y, text: (362, y, 450, y + 7, text, 'ArialNarrow', 4.8)
        mark = lambda x, y, text='MC/DEL': (x, y, x + 16, y + 7, text, 'ArialNarrow', 4.8)
        step = lambda y, n: (253, y, 256, y + 7, n, 'ArialNarrow', 4.8)
        spans = [(18, 100, 90, 107, 'DIABETIC - DPP- 4', 'ArialNarrow', 4.8),
                 (18, 107, 90, 114, 'ENZYME INHIBITOR', 'ArialNarrow', 4.8),
                 pref(100, 'JANUVIA {1,2}'), pref(114, 'GLYBURIDE TABS {3}'), pref(128, 'BIVIGAM {4}'),
                 pref(142, 'DOXYCYCLINE MONOHYDRATE'), (129, 149, 180, 156, '100mg CAPS', 'ArialNarrow', 4.8),
                 pref(200, 'DIABETIC- LANCETS'),
                 nonpref(100, 'BRYNOVIN'), nonpref(114, 'OZEMPIC {3}'),
                 note(100, '1. Preferred if therapeutic doses of metformin are seen in the profile.'),
                 note(108, '2. Dosing limits apply.'),
                 note(116, '3. PA required for members ≥65. Greater risk,'), note(124, 'in older adults.'),
                 note(132, '4. Clinical PA required for appropriate diagnosis.'),
                 (457, 100, 700, 107, 'Preferred drugs must be tried first.', 'ArialNarrow', 4.8)]
        indicators = [mark(101, 100), mark(101, 114), mark(101, 128, 'MC'), mark(101, 145),
                      mark(220, 100), mark(220, 114), step(100, '8'), step(114, '6')]
        return spans, indicators

    def test_columns_steps_footnotes_and_wraps(self) -> None:
        rows = {r['drug']: r for r in self.rows(*self.box())}
        self.assertEqual(list(rows), ['JANUVIA', 'GLYBURIDE TABS', 'BIVIGAM', 'DOXYCYCLINE MONOHYDRATE 100mg CAPS',
                                      'BRYNOVIN', 'OZEMPIC'])
        self.assertEqual(self.skipped, ['p.11: DIABETIC- LANCETS'])
        januvia = rows['JANUVIA']
        self.assertEqual((januvia['status'], januvia['flags'], januvia['section']),
                         ('Preferred', ['ST', 'QL'], 'DIABETIC - DPP- 4 ENZYME INHIBITOR'))
        self.assertEqual(januvia['criteria'], 'Preferred drugs must be tried first.')
        glyburide = rows['GLYBURIDE TABS']
        self.assertEqual(glyburide['flags'], [])
        self.assertIn('PA only when: PA required for members ≥65. Greater risk - in older adults.', glyburide['notes'])
        self.assertEqual(rows['BIVIGAM']['flags'], ['PA'])
        self.assertEqual((rows['BRYNOVIN']['status'], rows['BRYNOVIN']['flags']), ('Non-preferred', ['PA', 'ST']))
        self.assertIn('step order 8', rows['BRYNOVIN']['notes'])
        self.assertIn('step order 6', rows['OZEMPIC']['notes'])
        self.assertIn('note 3: PA required', rows['OZEMPIC']['notes'])

    def test_criteria_column_pa_and_see_criteria_footnotes(self) -> None:
        box = {'name': 'ATYPICALS', 'notes': [], 'footnotes': {'1': 'PA required for members under the age of 5.',
                                                              '2': 'See criteria section.'},
               'criteria': ['Prior Authorization will be required for preferred medication to assure indication.']}
        item = {'col': 0, 'coverage': 'MC', 'step': '', 'sub': '', 'page': 26, 'section': box}
        row, = P.maine_rows([{**item, 'text': 'OLANZAPINE {1}'}])
        self.assertEqual(row['flags'], ['PA'])
        self.assertNotIn('PA only when', row['notes'])
        row, = P.maine_rows([{**item, 'text': 'AIMOVIG {2}', 'section': {**box, 'criteria': ['Aimovig: age 18.']}}])
        self.assertEqual((row['flags'], row['classCriteria']), ([], True))

    def test_white_text_without_a_dark_background_is_hidden(self) -> None:
        def span(x, y, text, color):
            return {'bbox': (x, y, x + 10, y + 7), 'text': text, 'color': color}
        blocks = [{'lines': [{'spans': [span(253, 100, '8', 0xFFFFFF), span(253, 114, '6', 0),
                                        span(150, 40, 'ANTIDIABETICS', 0xFFFFFF)]}]}]
        drawings = [{'rect': (100, 38, 400, 50), 'fill': (0.2, 0.8, 0.8)}, {'rect': (240, 98, 270, 108), 'fill': (1, 1, 1)}]
        self.assertEqual(P.maine_hidden(blocks, drawings), {(253, 100)})

    def test_coloured_bars_are_subheadings_and_text_needs_a_category(self) -> None:
        spans = [(18, 100, 90, 107, 'TOPICAL - CORTICOSTEROIDS', 'ArialNarrow', 4.8),
                 (140, 100, 200, 107, 'LOW POTENCY', 'ArialNarrow', 4.8),
                 (125, 114, 200, 121, 'DESONIDE', 'ArialNarrow', 4.8)]
        rows = self.rows(spans, [(101, 114, 117, 121, 'MC', 'ArialNarrow', 4.8)], [spans[1]])
        self.assertEqual([(r['drug'], r['subsection']) for r in rows], [('DESONIDE', 'LOW POTENCY')])
        with self.assertRaises(ValueError):
            self.rows(spans[2:], [])


def text_line(x: float, y: float, text: str, mark: bool = False) -> tuple:
    return (x, y, x + len(text) * 4, y + 10, text, mark)


class RuledPlanLists(unittest.TestCase):
    header = ['Drug Name', 'Drug\nTier', 'Requirements/\nLimits']

    def rows(self, cells: list, profile: object, section: str = '') -> tuple:
        rows: list = []
        heading = P.parse_ruled_list_table([self.header] + cells, profile, section, rows, 7)
        return rows, heading

    def test_status_sets_pa_and_the_alternative_named_in_use_is_not_the_product(self) -> None:
        rows, heading = self.rows([
            ['Anticoagulants', None, None],
            ['XARELTO TABS PO 10 MG (Use\nrivaroxaban)', 'NP', 'QL(1 EA daily)'],
            ['rivaroxaban TB24', 'P', ''],
            ['FOCALIN (Use dexmethylphenidate hcl (bulk))', 'NF', '']], P.MERIDIAN_PROFILE)
        self.assertEqual(heading, 'Anticoagulants')
        self.assertEqual([r['drug'] for r in rows], ['XARELTO tablet oral 10 MG', 'rivaroxaban tablet er', 'FOCALIN'])
        self.assertEqual(rows[0]['flags'], ['PA', 'QL'])
        self.assertIn('requires prior authorization', rows[0]['status'])
        self.assertEqual(rows[1]['flags'], [])
        self.assertEqual(rows[2]['formularyStatus'], 'nonformulary')
        self.assertEqual(P.drop_glosses('timolol ophthalmic (eye) drops'), 'timolol ophthalmic drops')
        self.assertIn('Use rivaroxaban', rows[0]['raw'])

    def test_blank_tier_is_a_split_row_or_a_heading_and_unknown_tiers_stop(self) -> None:
        rows, _ = self.rows([['estradiol tab 1 mg (base', 'P', ''], ['equivalent), 2 mg', '', '']], P.BCBS_IL_PROFILE)
        self.assertEqual([r['drug'] for r in rows], ['estradiol tab 1 mg, 2 mg'])
        with self.assertRaises(ValueError):
            self.rows([['lisinopril tablet 10 mg', '', '']], P.BCBSM_PROFILE)
        with self.assertRaises(ValueError):
            self.rows([['lisinopril', 'Tier X', '']], P.BCBSM_PROFILE)

    def test_brand_ingredient_answers_only_when_no_generic_row_has_that_form(self) -> None:
        rows, _ = self.rows([
            ['EXFORGE TABLET 5-160 MG (amlodipine-valsartan)', 'NF', ''],
            ['amlodipine-valsartan oral tablet 5-160 mg', 'PG', ''],
            ['EDARBYCLOR TABLET 40-25 MG (azilsartan-chlorthalidone)', 'NF', '']], P.AETNA_ACP_PROFILE)
        P.drop_ingredient_aliases(rows)
        self.assertNotIn('amlodipine', rows[0]['drug'])
        self.assertEqual(rows[0]['ingredient'], 'amlodipine-valsartan')
        self.assertIn('azilsartan', rows[2]['drug'])

    def test_unprinted_pa_on_a_non_preferred_row_stays_conditional(self) -> None:
        rows, _ = self.rows([['methylin', 'Non – Preferred', 'QL (30 ML per 1 day)']], P.ABHIL_PROFILE)
        self.assertNotIn('PA', rows[0]['flags'])
        self.assertIn('No PA code printed; PA is only implied by non-preferred status', rows[0]['notes'])
        self.assertTrue(rows[0]['requiresPolicyReview'])
        self.assertEqual(rows[0]['reviewReason'], 'No PA code printed; PA is only implied by non-preferred status')
        printed, _ = self.rows([['methylin', 'Non – Preferred', 'PA'], ['ritalin', 'Preferred', '']], P.ABHIL_PROFILE)
        self.assertEqual([r.get('requiresPolicyReview', False) for r in printed], [False, False])
        self.assertEqual(rows[0]['status'], 'Non-preferred')

    def test_a_high_strength_pa_note_is_a_conditional_pa(self) -> None:
        rows, _ = self.rows([
            ['tramadol hcl er oral tablet extended release 24 hour 200 mg, 300 mg', 'PG', 'ST; N8 (High Strength Requires Prior Auth)'],
            ['tramadol hcl oral tablet 50 mg', 'PG', 'ST; N8 (Subject to initial limit)']], P.AETNA_ACP_PROFILE)
        self.assertEqual([r['flags'] for r in rows], [['PA', 'ST'], ['ST']])
        self.assertIn('; PA (high strength only); ST; N8', rows[0]['notes'])
        self.assertNotIn('PA', rows[1]['notes'])

    def test_bcbst_reads_one_product_per_ruled_band(self) -> None:
        lines = [text_line(84, 70, 'AMPHETAMINES', True), text_line(99, 90, 'methylphenidate hcl  cp24 10mg;'),
                 text_line(99, 101, 'cpcr 20mg'), text_line(372, 96, '2'), text_line(410, 90, 'PA, QL (60 caps every 30'),
                 text_line(410, 101, 'days)')]
        rows, section = P.parse_bcbst_lines(lines, [85.0, 115.0], '', 12)
        self.assertEqual(rows[0]['drug'], 'methylphenidate hcl capsule er 10mg; capsule er 20mg')
        self.assertEqual((rows[0]['tier'], rows[0]['flags'], section), ('2', ['PA', 'QL'], 'AMPHETAMINES'))
        with self.assertRaises(ValueError):
            P.parse_bcbst_lines(lines + [text_line(99, 130, 'below the last rule')], [85.0, 115.0], '', 12)

    def test_kaiser_wa_reads_half_pages_and_tolerates_the_unnamed_row(self) -> None:
        lines = [text_line(311, 105, 'vitamin k1 injection'), text_line(461, 105, '1'), text_line(461, 141, '1'),
                 text_line(311, 160, 'yl folic acid'), text_line(515, 160, '++'),
                 text_line(311, 180, 'Gastrointestinal Agents', True), text_line(311, 214, 'cimetidine oral'),
                 text_line(461, 214, '1')]
        rows, section = P.parse_kaiser_wa_half(lines, [103, 122, 140, 158, 177, 210, 228], (309, 441, 486, 557), 56, '', 33)
        self.assertEqual([(r['drug'], r['tier']) for r in rows],
                         [('vitamin k1 injection', '1'), ('yl folic acid', None), ('cimetidine oral', '1')])
        self.assertEqual((rows[2]['section'], section), ('Gastrointestinal Agents', 'Gastrointestinal Agents'))

    def test_aetna_guide_keeps_exceptions_out_and_skips_partial_removals(self) -> None:
        listed, _ = P.parse_aetna_category_lines([
            text_line(23, 180, 'NSAIDS', True) + (False,), text_line(23, 200, 'naproxen (except naproxen') + (False,),
            text_line(33, 212, 'CR or naproxen suspension)') + (False,), text_line(23, 224, 'ibuprofen') + (False,)],
            '', 3)
        self.assertEqual([r['drug'] for r in listed], ['naproxen', 'ibuprofen'])
        self.assertIn('naproxen CR', listed[0]['exceptions'])
        self.assertEqual([r['formularyStatus'] for r in listed], ['formulary-with-exceptions', 'formulary'])
        header = [(29, 34, 90, 44, 'DRUG NAME(S)'), (167, 34, 260, 44, 'PREFERRED OPTION(S)')]
        removals = P.parse_aetna_removal_lines(header + [
            (29, 56, 150, 65, 'ACTOS, ACTOPLUS MET'), (167, 56, 250, 65, 'pioglitazone'),
            (29, 90, 150, 99, 'chlorzoxazone 250 mg'), (167, 90, 250, 99, 'cyclobenzaprine'),
            (29, 120, 150, 129, 'metformin ext-rel (generics'), (29, 131, 150, 140, 'for FORTAMET only)'),
            (167, 120, 250, 129, 'metformin'),
            (29, 160, 150, 169, 'isotretinoin capsule 25 mg, 35 mg'), (167, 160, 250, 169, 'isotretinoin')], 12)
        self.assertEqual([r['drug'] for r in removals], ['ACTOS', 'ACTOPLUS MET'])
        self.assertEqual({r['formularyStatus'] for r in removals}, {'nonformulary'})


class VermontPdl(unittest.TestCase):
    """Fixture modelled on pp.28, 31, 57 and 90 of the 2026-11-13 Vermont PDL."""

    @staticmethod
    def span(x: float, y: float, text: str, bold: bool = True, size: float = 12.0) -> tuple:
        return (x, y, x + len(text) * 5, y + 10, text, 'Arial-BoldMT' if bold else 'ArialMT', size)

    @staticmethod
    def table(top: float, *ys: float) -> list[tuple]:
        """Left border from the header down, and a rule across both columns at the top, the header foot and each row."""
        rects = [(72.0, top, 72.5, ys[-1])]
        for y in (top, *ys):
            rects += [(72.5, y, 346.4, y + 0.5), (346.9, y, 719.6, y + 0.5)]
        return rects

    def header(self, y: float, subtitle: str = '(No PA required unless otherwise noted)') -> list[tuple]:
        return [self.span(78, y, 'Preferred Agents'), self.span(352, y, 'Non-Preferred Agents'),
                self.span(78, y + 16, subtitle), self.span(352, y + 16, '(PA required)')]

    def rows(self, spans: list[tuple], rects: list[tuple], state: object = None, page: int = 1) -> dict:
        state = state or P.VermontState()
        P.parse_vermont_page(spans, rects, state, page)
        return {r['drug']: r for r in P.vermont_rows(state.items)}

    def test_columns_criteria_marks_and_limits(self) -> None:
        span = self.span
        spans = [span(285, 70, 'Anti-Diabetics', size=18), span(72, 90, 'GLP-1 Receptor Agonists:', size=16),
                 *self.header(132),
                 span(78, 170, 'Trulicity '), span(130, 170, '(dulaglutide)', False), span(78, 184, 'QTY Limit: 12 pens/84 days', False),
                 span(340, 170, ' Liraglutide'), span(420, 170, '(compare to Victoza)', False),
                 span(78, 204, 'Mounjaro (tirzepatide)'), span(78, 218, '(Preferred after clinical criteria are met)'),
                 span(78, 238, 'All products require PA'), span(352, 238, 'Enalapril oral solution (age \u2264 12 years old)'),
                 span(72, 270, 'PA Criteria', size=14), span(72, 290, 'Liraglutide: patient has had a trial.', False),
                 span(72, 310, 'All preferred agents are preferred after clinical criteria are met'),
                 *self.header(330, '(Preferred after clinical criteria are met)'), span(78, 370, 'Nurtec ODT (rimegepant)')]
        rows = self.rows(spans, self.table(130, 164, 200, 234, 254) + self.table(328, 362, 390))
        self.assertEqual(sorted(rows), ['Enalapril oral solution', 'Liraglutide (compare to Victoza)', 'Mounjaro (tirzepatide)',
                                        'Nurtec ODT (rimegepant)', 'Trulicity (dulaglutide)'])
        self.assertEqual(rows['Trulicity (dulaglutide)']['flags'], ['QL'])
        self.assertEqual(rows['Liraglutide (compare to Victoza)']['flags'], ['PA'])
        self.assertEqual(rows['Liraglutide (compare to Victoza)']['genericReference'], 'Victoza')
        self.assertEqual(rows['Mounjaro (tirzepatide)']['flags'], ['PA'])
        self.assertEqual(rows['Enalapril oral solution']['flags'], ['PA', 'AGE'])
        self.assertNotIn('PA outside', rows['Enalapril oral solution']['notes'])
        self.assertEqual(rows['Nurtec ODT (rimegepant)']['flags'], ['PA'])
        self.assertEqual(rows['Trulicity (dulaglutide)']['section'], 'Anti-Diabetics \u2013 GLP-1 Receptor Agonists:')

    def test_a_cell_cut_by_the_page_break_rejoins_and_an_age_note_stays_conditional(self) -> None:
        state = P.VermontState()
        self.rows([*self.header(132), self.span(352, 170, 'Ketorolac tablet')], self.table(130, 164, 184), state)
        rows = self.rows([self.span(72, 60, 'All preferred medications are considered preferred after clinical criteria are met'),
                          self.span(72, 74, 'and require prior authorization for those under 18 years of age'),
                          *self.header(132), self.span(352, 170, 'Qty limit: 29 tablets/14 days', False),
                          self.span(78, 190, 'Lurasidone (compare to Latuda)')],
                         self.table(130, 164, 184, 204), state, page=2)
        self.assertEqual(rows['Ketorolac tablet']['flags'], ['PA', 'QL'])
        self.assertIn('; PA required for those under 18 years of age', rows['Lurasidone (compare to Latuda)']['notes'])

    def test_age_caps_short_names_and_brand_rows_beside_their_generic(self) -> None:
        span = self.span
        rows = self.rows([*self.header(132), span(78, 170, 'Tretinoin 0.025% C (age \u2264 24 years)'),
                          span(352, 170, 'Klonopin (clonazepam)'), span(78, 190, 'Clonazepam tablet (compare to Klonopin)'),
                          span(352, 190, 'Xeljanz (tofacitinib)'), span(78, 210, 'Valsartan/amlodipine/HCTZ')],
                         self.table(130, 164, 184, 204, 224))
        tretinoin = rows['Tretinoin 0.025% C']
        self.assertEqual(tretinoin['flags'], ['AGE', 'PA'])
        self.assertIn('; PA outside the printed age (age \u2264 24 years)', tretinoin['notes'])
        self.assertIn('Valsartan/amlodipine/hydrochlorothiazide', rows)
        self.assertTrue(rows['Klonopin (clonazepam)']['ownIngredientRow'])
        self.assertNotIn('ownIngredientRow', rows['Xeljanz (tofacitinib)'])

    def test_a_nameless_cell_and_a_one_column_table_stop_the_run(self) -> None:
        orphan = [*self.header(132), self.span(78, 170, 'QTY Limit: 1 tablet/day', False)]
        with self.assertRaisesRegex(ValueError, 'without a product name'):
            self.rows(orphan, self.table(130, 164, 184))
        with self.assertRaisesRegex(ValueError, 'without a Non-Preferred column'):
            self.rows([self.span(78, 132, 'Preferred Agents')], self.table(130, 164, 184))
        with self.assertRaisesRegex(ValueError, 'outside a table row'):
            self.rows([*self.header(132), self.span(78, 182, 'Stray (under no rule)')], self.table(130, 164, 180) + [(72.0, 180, 72.5, 200)])


class ReaderSignatures(unittest.TestCase):
    """An edit stales the reader it belongs to; anything shared or unattributable stales all."""
    source = Path(P.__file__).read_text(encoding='utf-8')

    def changed(self, old: str, new: str, source: Optional[str] = None) -> set[str]:
        source = source or self.source
        self.assertEqual(source.count(old), 1, old)
        before, after = P.reader_signatures(source), P.reader_signatures(source.replace(old, new))
        return {name for name in before if before[name] != after.get(name)}

    def all_readers(self) -> set[str]:
        return set(P.reader_signatures(self.source))

    def test_every_dispatched_reader_is_found(self) -> None:
        dispatched = set(re.findall(r'return (extract_\w+), \{', self.source))
        dispatched |= {reader.__name__ for _text, reader in P.STATE_PDL_SIGNATURES}
        self.assertEqual(dispatched, self.all_readers() - {'none'})

    def test_editing_one_reader_stales_only_that_reader(self) -> None:
        for name in ['extract_maine_pdf', 'extract_generic_pdf', 'extract_highmark_html', 'extract_formulary_json']:
            with self.subTest(name):
                self.assertEqual(self.changed(f'def {name}(', f'def {name}(\n    # edited\n    '), {name})

    def test_a_helper_or_constant_of_one_reader_stays_with_it(self) -> None:
        self.assertEqual(self.changed('def maine_hidden(', 'def maine_hidden(  # edited\n    '), {'extract_maine_pdf'})
        self.assertEqual(self.changed('ME_EDGES = [16,', 'ME_EDGES = [17,'), {'extract_maine_pdf'})
        self.assertEqual(self.changed('def parse_tiered_page(', 'def parse_tiered_page(  # edited\n    '),
                         {'extract_generic_pdf'})

    def test_editing_a_shared_helper_or_its_constant_stales_all(self) -> None:
        self.assertEqual(self.changed('return re.sub(r"\\s+", " ", s.replace(', 'return re.sub(r"\\s{1,}", " ", s.replace('),
                         self.all_readers())
        self.assertEqual(self.changed('|HD|LD|MB)(?!', '|HD|LD)(?!'), self.all_readers())

    def test_what_cannot_be_attributed_fails_closed(self) -> None:
        module = ('TABLE = [1]\nOWN = 2\n\ndef extract_a_pdf():\n    return OWN\n\n'
                  'def extract_b_pdf():\n    return TABLE\n')
        every = {'none', 'extract_a_pdf', 'extract_b_pdf'}
        self.assertEqual(self.changed('OWN = 2', 'OWN = 3', module), {'extract_a_pdf'})
        # A loose statement, an unused definition, a reader called by another and dynamic lookups.
        self.assertEqual(self.changed('OWN = 2', 'OWN = 2\nTABLE.append(2)', module), every)
        self.assertEqual(self.changed('OWN = 2', 'OWN = 2\ndef unused(): pass', module), every)
        called = module.replace('return TABLE', 'return extract_a_pdf()')
        self.assertEqual(self.changed('return OWN', 'return -OWN', called), every)
        dynamic = module.replace('return TABLE', 'return globals()["OWN"]')
        self.assertEqual(self.changed('OWN = 2', 'OWN = 3', dynamic), every)

    def test_a_library_upgrade_stales_all(self) -> None:
        old, new = P.reader_signatures(self.source, 'pypdf=1'), P.reader_signatures(self.source, 'pypdf=2')
        self.assertFalse(set(old.values()) & set(new.values()))

    def test_driver_records_the_reader_and_reuses_rows_only_while_its_signature_holds(self) -> None:
        url = 'https://fm.formularynavigator.com/FBO/4/VA%20Anthem%20Common%20Core%20Formulary.json'
        payload = json.dumps({'Profile_Information': {'public_name': 'VA Anthem Cardinal Care Formulary'},
                              'Drug_Information': [{'ndc': '00000000001', 'ndc_label_name': 'Example', 'drug_tier': 'Preferred',
                                                    'prior_authorization': False, 'step_therapy': False,
                                                    'quantity_limit': False, 'otc': False}]}).encode()
        current = P.signatures()
        with TemporaryDirectory() as folder:
            root = Path(folder); source = root / 'source.bin'; source.write_bytes(payload)
            index: dict = {}
            with patch.object(P, 'fetch', return_value=(source, 'fixture', 'capture')):
                P.process(url, root, False, index)
                stamp = {'reader': 'extract_formulary_json', 'script_signature': current['extract_formulary_json']}
                self.assertEqual({k: index[url][k] for k in stamp}, stamp)
                with patch.object(P, 'extract_formulary_json', autospec=True, side_effect=AssertionError('cached')):
                    P.process(url, root, False, index)
                    with patch.object(P, '_SIGNATURES', {**current, 'extract_maine_pdf': 'edited'}):
                        P.process(url, root, False, index)
                    with patch.object(P, '_SIGNATURES', {**current, 'extract_formulary_json': 'edited'}):
                        with self.assertRaisesRegex(AssertionError, 'cached'):
                            P.process(url, root, False, index)
                    with patch.dict(P.FORMULARYNAV_JSON, {url: 'Another profile name'}):
                        self.assertFalse(P.is_routed_as_recorded(root, 'fixture', {url}))
                        with self.assertRaisesRegex(AssertionError, 'cached'):
                            P.process(url, root, False, index)


class DispatchPerLayout(unittest.TestCase):
    """route() is not in any reader's signature; each document is stale when its own answer changes."""
    source = Path(P.__file__).read_text(encoding='utf-8')
    registry = json.loads((Path(__file__).parents[1] / 'data/source-registry.json').read_text(encoding='utf-8'))

    def setUp(self) -> None:
        # One cached document per cited list, asked the way its reader is picked: no archive needed.
        folder = TemporaryDirectory(); self.addCleanup(folder.cleanup)
        self.rows = Path(folder.name)
        heads = {reader.__name__: text for text, reader in P.STATE_PDL_SIGNATURES}
        self.sha: dict[str, str] = {}
        for entry in self.registry:
            reader = entry.get('reader')
            if not entry['minRows'] or not reader:
                continue
            url = entry['url']
            kind = 'other' if reader == 'none' else 'html' if reader.endswith('_html') else 'pdf'
            head = heads.get(reader, 'A plain drug list')
            self.assertEqual(P.route_stamp(url, kind, head)['reader'], reader, url)
            self.record(url, kind, head)
        self.assertGreater(len(self.sha), 200)

    def record(self, url: str, kind: str, head: str) -> None:
        sha = self.sha[url] = P.sha256_bytes(url.encode())
        (self.rows / f'{sha}.json').write_text('{}')
        P.route_file(self.rows, sha).write_text(json.dumps(
            {'url': url, 'kind': kind, 'head': head, 'route': P.route_stamp(url, kind, head)}))

    def variant(self, *edits: tuple[str, str]) -> tuple[set[str], list[str]]:
        """Edit a copy of the source: (readers whose signature moved, documents rerouted)."""
        source = self.source
        for old, new in edits:
            self.assertEqual(source.count(old), 1, old)
            source = source.replace(old, new)
        module = ModuleType('source_rows_variant'); module.__file__ = P.__file__
        exec(compile(source, P.__file__, 'exec'), module.__dict__)
        before, after = P.reader_signatures(self.source), module.reader_signatures(source)
        return {name for name in before if before[name] != after.get(name)}, module.rerouted(self.rows)

    def test_an_unedited_copy_is_current(self) -> None:
        self.assertEqual(self.variant(), (set(), []))

    def test_a_new_layout_stales_no_existing_document(self) -> None:
        reader = ('DUMMY_EDGE = 40\n\n\ndef dummy_cells(page: Any) -> list:\n    return [norm_space(page)][:DUMMY_EDGE]\n\n\n'
                  'def extract_dummy_pdf(path: Path) -> tuple:\n    return dummy_cells(str(path)), {}\n\n\n')
        profile = 'DUMMY_PROFILE = RuledProfile("dummy-mupdf", tiers=_listed("Any"))\nRULED_LIST_PROFILES = {\n'
        edits = [
            ('STATE_PDL_SIGNATURES: list', reader + 'STATE_PDL_SIGNATURES: list'),
            ('    ("MaineCare PDL", extract_maine_pdf),\n',
             '    ("A Dummy State Preferred Drug List", extract_dummy_pdf),\n    ("MaineCare PDL", extract_maine_pdf),\n'),
            ('RULED_LIST_PROFILES = {\n', profile + '    "https://example.com/ruled.pdf": DUMMY_PROFILE,\n'),
            ('    if url == BCBST_URL:\n',
             '    if url == "https://example.com/dummy.pdf":\n        return extract_dummy_pdf, {}\n    if url == BCBST_URL:\n'),
        ]
        self.assertEqual(self.variant(*edits), (set(), []))

    def test_a_dispatch_edit_stales_the_documents_it_moves(self) -> None:
        url = P.KAISER_WA_URL
        moved = ('        return extract_kaiser_wa_pdf, {}\n', '        return extract_generic_pdf, {}\n')
        self.assertEqual(self.variant(moved), (set(), [self.sha[url]]))
        # A new first-page string that an existing document carries takes it from its URL reader.
        self.record(url, 'pdf', 'Washington Large Group Formulary')
        claimed = ('    ("MaineCare PDL", extract_maine_pdf),\n',
                   '    ("Washington Large Group", extract_maine_pdf),\n    ("MaineCare PDL", extract_maine_pdf),\n')
        self.assertEqual(self.variant(claimed), (set(), [self.sha[url]]))

    def test_a_changed_reader_argument_stales_only_its_documents(self) -> None:
        abhil = next(u for u, p in P.RULED_LIST_PROFILES.items() if p is P.ABHIL_PROFILE)
        self.assertEqual(self.variant(('"Non – Preferred": ("Non-preferred", "formulary")})',
                                       '"Non – Preferred": ("Not preferred", "formulary")})')), (set(), [self.sha[abhil]]))
        caresource = 'https://www.caresource.com/documents/ga-med-m-2964344-2026-pdl.pdf'
        self.assertEqual(self.variant(('"caresource": True}', '"caresource": False}')), (set(), [self.sha[caresource]]))

    def test_readers_and_shared_code_still_stale_their_documents(self) -> None:
        self.assertEqual(self.variant(('def extract_texas_pdf(', 'def extract_texas_pdf(  # edited\n    ')),
                         ({'extract_texas_pdf'}, []))
        every = set(P.reader_signatures(self.source))
        for name in ['norm_space', 'document_head', 'content_kind', 'canonical', 'pdf_reader']:
            with self.subTest(name):
                self.assertEqual(self.variant((f'def {name}(', f'def {name}(  # edited\n    '))[0], every)
        # A router that does more than look up is shared code again.
        impure = ('    if url in FORMULARYNAV_JSON:\n', '    FORMULARYNAV_JSON.clear()\n    if url in FORMULARYNAV_JSON:\n')
        self.assertEqual(self.variant(impure)[0], every)

    def test_rows_without_a_usable_route_record_are_stale(self) -> None:
        first, second, *_ = self.sha.values()
        P.route_file(self.rows, first).unlink()
        P.route_file(self.rows, second).write_text('{')
        self.assertEqual(P.rerouted(self.rows), sorted([first, second]))

    def test_profiles_are_told_apart_by_value(self) -> None:
        # A reader may test "profile is X", so two profiles must never be spelled the same.
        profiles = {id(p): p for p in P.RULED_LIST_PROFILES.values()}.values()
        self.assertEqual(len({P.canonical(p) for p in profiles}), len(profiles))


class NewMexicoPdl(unittest.TestCase):
    """Tables as PyMuPDF extracts the 2027-01-01 New Mexico Medicaid PDL (merged cells are None)."""

    @staticmethod
    def table(kind, *rows):
        head = ['', kind + ' product', '', '', 'Strengths and dosage forms covered', '', '', 'Notes', '']
        return [head, *[[drug, None, None, strengths, None, None, note, None, None] for drug, strengths, note in rows]]

    def test_preferred_and_non_preferred_pa(self) -> None:
        rows = P.newmexico_rows(self.table(
            'Preferred', ('tretinoin cream (topical)', '0.025% cream; 0.05% cream', 'PA if age\n\u2265 18'),
            ('adapalene cream (topical)', '0.1% cream', ''), ('hydrocodone / APAP (oral)', '7.5-300 mg tablet; 10 mg-\n300 mg tablet', '')),
            'Acne Agents, Topical', 6)
        rows += P.newmexico_rows(self.table('Non-preferred', ('Aklief (topical)', '0.005% cream', ''),
                                            ('tretinoin gel (topical)', '0.05% gel', 'PA if age \u2265 18')), 'Acne Agents, Topical', 6)
        by = {r['drug']: r for r in rows}
        self.assertEqual(by['tretinoin cream (topical)']['flags'], ['PA'])
        self.assertEqual(by['tretinoin cream (topical)']['notes'], 'Preferred; PA if age \u2265 18')
        self.assertEqual(by['adapalene cream (topical)']['flags'], [])
        self.assertEqual(by['adapalene cream (topical)']['status'], 'Preferred')
        self.assertEqual(by['hydrocodone / APAP (oral)']['strengths'], '7.5-300 mg tablet; 10 mg-300 mg tablet')
        self.assertEqual((by['Aklief (topical)']['status'], by['Aklief (topical)']['flags']), ('Non-preferred', ['PA']))
        # An age note on a non-preferred product must not turn its unconditional PA into a conditional one.
        self.assertIn('Note: PA if age', by['tretinoin gel (topical)']['notes'])
        self.assertEqual((by['Aklief (topical)']['page'], by['Aklief (topical)']['section']), (6, 'Acne Agents, Topical'))

    def test_blank_sliver_is_skipped_and_damaged_input_stops(self) -> None:
        table = self.table('Preferred', ('citalopram tablet (oral)', '10 mg tablet', ''))
        self.assertEqual(len(P.newmexico_rows(table + [[''] + [None] * 8], 'SSRI', 26)), 1)
        for bad, section in [(self.table('Preferred', ('citalopram (oral)', '', '')), 'SSRI'),
                             (self.table('Preferred', ('', '10 mg tablet', '')), 'SSRI'),
                             (self.table('Preferred', ('citalopram (oral)', '10 mg', 'Step through two')), 'SSRI'),
                             (self.table('Covered', ('citalopram (oral)', '10 mg', '')), 'SSRI'),
                             (table, '')]:
            with self.assertRaises(ValueError):
                P.newmexico_rows(bad, section, 26)


class ConnecticutPdl(unittest.TestCase):
    """Cells of one column as (text, bold, fill), in the 2026-11-11 Connecticut Medicaid PDL's shapes."""

    def column(self, *cells: tuple) -> 'P.ConnecticutState':
        state = P.ConnecticutState()
        P.parse_connecticut_cells(list(cells), state, 1)
        return state

    def test_every_listed_product_is_preferred_and_bold_marks_a_non_preferred_generic(self) -> None:
        state = self.column(
            ('COPD AGENTS', True, P.CT_GREY),
            ('SPIRIVA HANDIHALER (INHALATION) (not RESPIMAT)', True, None),
            ('STIOLTO RESPIMAT (INHALATION)*', False, None),
            ('EMTRICITABINE / RILPIVIRINE / TENOFOVIR TABLET (COMPLERA) (ORA', False, None))
        spiriva, stiolto, cut = state.rows
        self.assertEqual(spiriva['drug'], 'SPIRIVA HANDIHALER (INHALATION)')
        self.assertIn('not RESPIMAT', spiriva['notes'])
        self.assertTrue(spiriva['genericNonPreferred'])
        self.assertNotIn('genericNonPreferred', stiolto)
        self.assertEqual(stiolto['drug'], 'STIOLTO RESPIMAT (INHALATION)')
        self.assertEqual(cut['drug'], 'EMTRICITABINE / RILPIVIRINE / TENOFOVIR TABLET (COMPLERA)')
        self.assertEqual({r['status'] for r in state.rows}, {'Preferred'})
        self.assertEqual([r['flags'] for r in state.rows], [[], [], []])

    def test_headings_span_cells_and_notices_reach_only_their_rows(self) -> None:
        state = self.column(
            ('CYTOKINE & CAM ANTAGONISTS - IL-17 ANTAGONIST', True, P.CT_GREY),
            ('AGENTS', True, P.CT_GREY),
            ('All agents require Clinical PA', False, P.CT_BLUE),
            ('LIPOTROPICS, OTHER', True, P.CT_GREY),
            ('*** REPATHA REQUIRES MEDICALLY NECESSARY PRIOR AUTHORIZATION***', True, None),
            ('***PCSK9i MEDICALLY NECESSARY PA FORM***', True, None),
            ('PRALUENT PEN (SUBCUTANE.)', False, None),
            ('REPATHA SYRINGE (SUBCUTANE.)', False, None),
            ('ANALGESICS, NARCOTICS SHORT', True, P.CT_GREY),
            ('*** OPIOIDS MAY REQUIRE MEDICALLY NECESSARY PRIOR AUTHORIZATION***', True, None),
            ('TRAMADOL 50 MG TABLET (ORAL)', False, None))
        self.assertEqual(state.empty_classes,
                         ['CYTOKINE & CAM ANTAGONISTS - IL-17 ANTAGONIST AGENTS: All agents require Clinical PA'])
        praluent, repatha, tramadol = state.rows
        self.assertEqual((praluent['section'], praluent['flags'], praluent['notes']), ('LIPOTROPICS, OTHER', [], 'Preferred'))
        self.assertEqual(repatha['flags'], ['PA'])
        self.assertEqual(tramadol['flags'], [])
        self.assertIn('; PA may be required above', tramadol['notes'])

    def test_unknown_colour_and_a_product_above_any_heading_stop_the_run(self) -> None:
        for cell in (('LISINOPRIL TABLET (ORAL)', False, None), ('ACE', True, (0.1, 0.2, 0.3))):
            with self.assertRaisesRegex(ValueError, 'Connecticut PDL p.1'):
                self.column(cell)

    def test_a_span_belongs_to_the_cell_it_starts_in(self) -> None:
        cells = [[(0.0, 0.0, 100.0, 10.0), (100.0, 0.0, 200.0, 10.0)]]
        spans = [(2.0, 1.0, 130.0, 9.0, 'A LONG NAME (ORA', 'Arial', 7.0),
                 (102.0, 1.0, 150.0, 9.0, 'NEXT COLUMN', 'Arial-BoldMT', 7.0)]
        columns, placed = P.connecticut_columns(cells, spans, [(100.0, 0.0, 200.0, 10.0, P.CT_BLUE)])
        self.assertEqual(columns, [[('A LONG NAME (ORA', False, None)], [('NEXT COLUMN', True, P.CT_BLUE)]])
        self.assertEqual(placed, 2)


class NyrxPdl(unittest.TestCase):
    """Fixture modelled on pp.36, 59 and 60 of the 2026-10 NYRx PDL."""

    def test_columns_wraps_headings_and_marks(self) -> None:
        def sp(x0: float, y: float, text: str, bold: bool = False, size: float = 11.0, color: int = 0,
               x1: float = 0.0) -> tuple:
            return (x0, y, x1 or x0 + 5 * len(text), y + size, text,
                    'Arial-BoldMT' if bold else 'ArialMT', size, color)
        spans = [
            sp(250, 100, 'Corticosteroid/Beta2 Combinations', bold=True, size=12),
            sp(532, 99, 'CC', bold=True, size=8, color=P.NYRX_RED),
            sp(40, 122, 'Symbicort'), sp(86, 120, 'BLTG', size=7, color=P.NYRX_RED),
            sp(222, 122, 'Breo Ellipta'), sp(222, 140, 'budesonide/formoterol (generic'), sp(232, 154, 'Symbicort)'),
            sp(260, 200, 'Insulin Agents', bold=True, size=12),
            sp(40, 220, 'insulin lispro'), sp(105, 218, 'CC', size=7, color=P.NYRX_RED),
        ]
        state = P.NyrxState()
        P.parse_nyrx_spans(spans, (38, 220, 400), state, 4)
        rows = {r['drug']: r for r in P.nyrx_rows(state.items)}
        self.assertEqual(list(rows), ['Symbicort', 'Breo Ellipta', 'budesonide/formoterol (generic Symbicort)',
                                      'insulin lispro'])
        self.assertEqual((rows['Symbicort']['status'], rows['Symbicort']['flags'], rows['Symbicort']['classCriteria']),
                         ('Preferred', [], True))
        self.assertEqual(rows['Breo Ellipta']['flags'], ['PA'])
        self.assertEqual(rows['insulin lispro']['flags'], ['PA'])
        self.assertNotIn('classCriteria', rows['insulin lispro'])
        self.assertIn('Preferred; PA condition: clinical criteria', rows['insulin lispro']['notes'])

    def test_unknown_mark_and_orphan_wrap_stop_the_run(self) -> None:
        item = {'page': 1, 'drug': 'x', 'preferred': True, 'marks': ['ZZ'], 'section': 's', 'class_marks': []}
        with self.assertRaisesRegex(ValueError, 'Unknown NYRx mark'):
            P.nyrx_rows([item])
        with self.assertRaisesRegex(ValueError, 'continuation'):
            P.parse_nyrx_spans([(60, 100, 90, 111, 'wrapped', 'ArialMT', 11.0, 0)], (38, 220, 400), P.NyrxState(), 1)


class PriorityPartnersList(unittest.TestCase):
    """Fixture modelled on pp.34 and 40 of the 2026-10 Priority Partners formulary."""

    def test_headings_hidden_brand_generic_text_and_restrictions(self) -> None:
        def row(y: float) -> list:
            return [(70, y, 100, y + 15), (100, y, 385, y + 15), (385, y, 548, y + 15)]

        def sp(x: float, y: float, text: str, size: float = 11.0) -> tuple:
            return (x, y + 2, x + 40, y + 2 + size, text, size)
        cells = [[(70, 0, 548, 15), None, None], row(15), row(30), row(45)]
        spans = [
            sp(85, 0, 'ANALGESICS'),
            sp(106, 15, 'glipizide tab er 5 mg'), sp(234, 15, '(generic of GLUCOTROL XL)'),
            sp(104, 18, 'Generic drug', 1.0), sp(389, 15, 'SP, PA'),
            sp(106, 30, 'oxycodone tab 5 mg'), sp(389, 30, 'QL (180 tabs every 30 days); Opioid PA'),
            sp(106, 45, 'COMBIVENT AER 20-100'), sp(104, 48, 'Brand drug', 1.0),
        ]
        rows: list[dict] = []
        P.parse_ppmco_rows(cells, spans, '', rows, 3)
        self.assertEqual([r['drug'] for r in rows],
                         ['glipizide tab er 5 mg', 'oxycodone tab 5 mg', 'COMBIVENT AER 20-100'])
        self.assertEqual(rows[0]['notes'], 'SP; PA')
        self.assertEqual((rows[0]['generic'], rows[2]['generic']), (True, False))
        self.assertIn('GLUCOTROL XL', rows[0]['raw'])
        self.assertIn('PA above 90 MME', rows[1]['notes'])
        self.assertEqual((rows[2]['notes'], rows[2]['flags'], rows[2]['section']), ('', [], 'ANALGESICS'))
        with self.assertRaisesRegex(ValueError, 'without a drug'):
            P.parse_ppmco_rows([row(0)], [sp(389, 0, 'PA')], '', [], 3)


class UtahPdl(unittest.TestCase):
    """Fixture modelled on pp.3, 6, 14 and 44 of the 2026-12-01 Utah Medicaid PDL."""

    HEAD = ['Preferred Drugs', 'Status', 'Type', 'Last\nUpdate', 'Limits', 'Required Prior Authorization\nForm',
            'Brand\nRequired', 'Additional Note']

    @staticmethod
    def row(name: str, status: str = 'Preferred', kind: str = 'Generic', limits: str = '', form: str = '',
            brand: str = '', note: str = '') -> list[str]:
        return [name, status, kind, '01/01/20', limits, form, brand, note]

    def rows(self, *lines: list[str]) -> dict:
        state = P.UtahState()
        P.parse_utah_table(list(lines), state, 6)
        return {r['drug']: r for r in state.rows}

    def heading(self, text: str) -> list:
        return [text] + [None] * 7

    def test_status_forms_limits_and_brand_marks(self) -> None:
        rows = self.rows(
            self.heading('Analgesics'), self.heading('Long Acting Opioids'), self.heading('\u2022 Cancer Pain: a class note.'),
            self.HEAD,
            self.row('Butrans', kind='Brand', limits='90 MME & 4 patches /28 days', form='Opioid', brand='Butrans'),
            self.row('carvedilol', form='90 Day Supply Required'),
            self.row('Vivitrol', limits='Minimum Age: 18 Years Old', form='Not Required if within Limits Buprenorphine/Naloxone'),
            self.row('ziprasidone', form='Antipsychotics in Children'),
            self.row('buprenorphine patch', 'Non Preferred', form='Opioid', brand='Butrans'),
            self.row('Soliqua', 'Non Preferred', 'Brand', form='Medication Coverage Exception',
                     note='Trial & Failure of preferred insulin, AND a GLP-1'))
        self.assertEqual({n: r['flags'] for n, r in rows.items()},
                         {'Butrans': ['QL'], 'carvedilol': [], 'Vivitrol': ['AGE'], 'ziprasidone': ['PA'],
                          'buprenorphine patch': ['PA'], 'Soliqua': ['PA', 'ST']})
        self.assertTrue(rows['Butrans']['genericNonPreferred'])
        self.assertEqual(rows['buprenorphine patch']['genericReference'], 'Butrans')
        self.assertIn('; PA for children', rows['ziprasidone']['notes'])
        self.assertEqual(rows['carvedilol']['section'], 'Analgesics \u2013 Long Acting Opioids')

    def test_a_row_without_a_known_status_stops_the_run(self) -> None:
        for bad in [self.row('x', 'Restricted'), self.row('x', '', form='Opioid')]:
            with self.assertRaisesRegex(ValueError, 'Utah PDL p.6'):
                self.rows(self.heading('Analgesics'), self.HEAD, bad)
        with self.assertRaisesRegex(ValueError, 'before any class heading'):
            self.rows(self.HEAD, self.row('celecoxib'))


class NewHampshirePdl(unittest.TestCase):
    """Fixture modelled on pp.5, 18, 19 and 40 of the 2026-07-01 New Hampshire Medicaid PDL."""

    @staticmethod
    def cell(*items: str) -> str:
        return '\n'.join(f'\uf09f {item}' for item in items)

    def rows(self, table: list, section: str, note: str = '') -> dict:
        state = P.NewHampshireState()
        state.section, state.note = section, note
        P.parse_nh_table(table, state, 5)
        return {r['drug']: r for r in state.rows}

    def test_marks_references_slash_listings_and_the_trial_line(self) -> None:
        rows = self.rows([['PREFERRED', 'NON-PREFERRED'],
                          [self.cell('lamotrigine/ODT/XR (generic for\nLamictal/ODT/XR)', 'Journavx***'),
                           self.cell('Celebrex*', 'Lyrica (requires additional clinical PA)')],
                          ['', 'Trial and failure of 2 Preferred products required\nprior to Non-Preferred products.']],
                         'ANALGESICS')
        self.assertEqual(sorted(rows), ['Celebrex', 'Journavx', 'Lyrica', 'lamotrigine', 'lamotrigine ODT', 'lamotrigine XR'])
        self.assertEqual((rows['lamotrigine']['flags'], rows['Journavx']['flags']), ([], ['QL']))
        self.assertEqual(rows['lamotrigine XR']['genericReference'], 'Lamictal/ODT/XR')
        self.assertEqual(rows['Celebrex']['flags'], ['PA', 'ST'])
        self.assertEqual(P.nh_listings('amlodipine/benazepril'), ['amlodipine/benazepril'])

    def test_a_class_star_asks_preferred_products_for_pa_under_the_printed_age_rule(self) -> None:
        table = [['PREFERRED**', None, 'NON-PREFERRED**'], [self.cell('Adderall XR'), self.cell('Concerta'), self.cell('Qelbree')]]
        note = '**Criteria for approval: < 21 years of age exempt from prior approval for preferred drugs.'
        rows = self.rows(table, 'ANTIHYPERKINESIS***', note)
        self.assertEqual(rows['Concerta']['status'], 'Preferred')
        self.assertIn('; PA for age 21 and over', rows['Adderall XR']['notes'])
        self.assertEqual(rows['Adderall XR']['flags'], ['PA', 'QL'])

    def test_text_that_is_neither_a_product_nor_a_table_note_stops_the_run(self) -> None:
        for table in [[['PREFERRED', 'NON-PREFERRED'], ['albuterol', '']], [['DRUG', 'TIER'], ['', '']]]:
            with self.assertRaisesRegex(ValueError, 'New Hampshire PDL p.5'):
                self.rows(table, 'RESPIRATORY')


class DelawarePdl(unittest.TestCase):
    """Fixture modelled on pp.8, 12, 27 and 54 of the 2026-12-07 Delaware Medicaid PDL."""

    @staticmethod
    def span(x: float, y: float, text: str) -> tuple:
        return (x, y, x + len(text) * 4, y + 9, text, 'ArialMT', 9.0)

    def rows(self, spans: list, greys: list, yellows: list = []) -> dict:
        state = P.DelawareState()
        P.parse_delaware_page(spans, greys, yellows, state, 34)
        return {r['drug']: r for r in P.delaware_rows(state.items)}

    def test_columns_class_note_footnotes_wraps_and_highlight(self) -> None:
        span = self.span
        rows = self.rows([
            span(43, 62, 'HYPOGLYCEMICS, GLP-1 RAs'), span(700, 62, 'Review Schedule: 4th Quarter'),
            span(43, 72, '(Clinical criteria applies to class. All agents require a prior authorization.)'),
            span(43, 90, 'OZEMPIC injection (semaglutide)'), span(282, 90, 'OZEMPIC tablet (semaglutide)*'),
            span(557, 90, '* Medical reason why the injection cannot be used'),
            span(43, 122, 'NSAIDs'), span(43, 140, 'BRAND (celecoxib)'), span(43, 150, 'nabumetone'),
            span(282, 140, 'celecoxib'), span(282, 150, 'clindamycin gel (generic'), span(294, 160, 'ACANYA)'),
            span(282, 170, 'DOLOBID (diflunisal) *'), span(557, 140, 'Two (2) preferred products required before approval.'),
            span(557, 165, '* PA required, to include reason'),
        ], [(60, 82, False), (120, 132, False)], [(42, 139, 120, 150)])
        self.assertEqual(rows['OZEMPIC injection (semaglutide)']['flags'], ['PA'])
        self.assertIn('footnote *: Medical reason', rows['OZEMPIC tablet (semaglutide)']['notes'])
        self.assertEqual(rows['nabumetone']['flags'], [])
        self.assertTrue(rows['BRAND (celecoxib)']['genericNonPreferred'])
        self.assertTrue(rows['BRAND (celecoxib)']['ownIngredientRow'])
        self.assertEqual(rows['clindamycin gel']['genericReference'], 'ACANYA')
        self.assertEqual(rows['DOLOBID (diflunisal)']['flags'], ['PA', 'ST'])
        self.assertEqual(rows['DOLOBID (diflunisal)']['section'], 'NSAIDs')

    def test_an_unclosed_parenthesis_keeps_the_next_brand_and_stray_text_stops_the_run(self) -> None:
        rows = self.rows([self.span(43, 62, 'STIMULANTS'), self.span(282, 90, 'RELEXXII (methylphenidate 22:78%'),
                          self.span(282, 100, 'SIMTRIYO (centanafadine)')], [(60, 72, False)])
        self.assertEqual(len(rows), 2)
        with self.assertRaisesRegex(ValueError, 'before any class band'):
            self.rows([self.span(43, 90, 'abacavir')], [])
        with self.assertRaisesRegex(ValueError, 'no product above'):
            self.rows([self.span(43, 62, 'ACNE'), self.span(294, 90, 'BENZACLIN)')], [(60, 72, False)])


class NevadaPdl(unittest.TestCase):
    """Fixture modelled on pp.27, 44, 67 and 76 of the 2026-11-01 Nevada Medicaid PDL."""

    EDGES = [27.0, 288.0, 530.0]

    @staticmethod
    def span(x: float, y: float, text: str, size: float = 11.0, bold: bool = False) -> dict:
        return {'bbox': (x, y, x + len(text) * size * 0.45, y + size * 1.1), 'text': text, 'size': size, 'color': 0,
                'font': 'Arial-BoldMT' if bold else 'ArialMT'}

    def rules(self, *ys: float) -> list:
        return [(y, x0, x1) for y in ys for x0, x1 in ((27, 288), (288, 529), (530, 747))]

    def rows(self, spans: list, rules: list) -> dict:
        state = P.NevadaState()
        state.category = 'Psychotropic Agents'
        P.parse_nevada_table(spans, rules, self.EDGES, state, 67)
        return {r['drug']: r for r in P.nevada_rows(state.items)}

    def test_columns_marks_wraps_and_the_class_age_rule(self) -> None:
        span = self.span
        rows = self.rows([
            span(344, 102, 'Antidepressants', bold=True), span(372, 122, 'Other', bold=True),
            span(30, 142, 'duloxetine '), span(292, 142, 'Cymbalta '), span(338, 143, 'CC', 7),
            span(533, 142, 'PA required for members under 18 years '), span(533, 157, 'of age (all agents in this class). '),
            span(533, 172, 'MSM 1200 - Appendix A sections: '), span(533, 187, '\uf09f'), span(551, 187, 'QQ. Spravato (esketamine)'),
            span(30, 182, 'Spravato '), span(78, 183, 'PA ', 7),
            span(292, 182, 'amphetamine ER ODT (generic for Adzenys XR '), span(292, 197, 'ODT) '), span(322, 198, 'QL CC', 7),
        ], self.rules(100, 120, 140, 180, 215))
        self.assertEqual(rows['duloxetine']['section'], 'Psychotropic Agents – Antidepressants – Other')
        self.assertEqual((rows['duloxetine']['status'], rows['duloxetine']['flags']), ('Preferred', ['PA']))
        self.assertIn('; PA for members under 18;', rows['duloxetine']['notes'])
        self.assertEqual((rows['Cymbalta']['status'], rows['Cymbalta']['flags']), ('Non-preferred', ['PA']))
        self.assertIn('clinical criteria', rows['Cymbalta']['notes'])
        # A product's own PA mark is not narrowed by the class age rule.
        self.assertNotIn('PA for members under 18', rows['Spravato']['notes'])
        self.assertEqual(rows['amphetamine ER ODT']['genericReference'], 'Adzenys XR ODT')
        self.assertEqual(rows['amphetamine ER ODT']['flags'], ['PA', 'QL'])

    def test_a_star_reads_its_own_footnote_and_a_trial_rule_is_step_therapy(self) -> None:
        span = self.span
        rows = self.rows([
            span(335, 102, 'Miscellaneous', bold=True), span(31, 122, 'Symlin '), span(67, 123, 'PA', 7), span(76, 122, '*', bold=True),
            span(295, 122, 'Precose '), span(533, 122, '* No PA required if diagnosis of Type 1 or '), span(533, 137, 'Type 2 diabetes transmitted on claim. '),
            span(533, 152, 'Trial of only one agent is required before '), span(533, 167, 'moving to a non-preferred agent. '),
        ], self.rules(100, 120))
        self.assertIn('PA unless exempt: No PA required if diagnosis of Type 1 or Type 2 diabetes transmitted on claim', rows['Symlin']['notes'])
        self.assertEqual(rows['Symlin']['flags'], ['PA'])
        self.assertEqual(rows['Precose']['flags'], ['PA', 'ST'])

    def test_text_off_the_grid_stops_the_run(self) -> None:
        with self.assertRaisesRegex(ValueError, 'outside the table grid'):
            self.rows([self.span(30, 90, 'abacavir')], self.rules(100, 120))

    def test_appendix_lists_are_preferred(self) -> None:
        state = P.NevadaState()
        state.category = 'Appendix A'
        P.parse_nevada_appendix([
            self.span(348, 209, 'HIV Prevention ', bold=True),
            self.span(50, 229, 'Pursuant to NRS 422.4025, prescription drugs to prevent HIV are covered and preferred', bold=True),
            self.span(31, 284, 'Descovy '), self.span(76, 285, 'QL', 7),
        ], state, 76)
        (row,) = P.nevada_rows(state.items)
        self.assertEqual((row['drug'], row['status'], row['flags'], row['section']), ('Descovy', 'Preferred', ['QL'], 'Appendix A – HIV Prevention'))


if __name__ == '__main__':
    unittest.main()
