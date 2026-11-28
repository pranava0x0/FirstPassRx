import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch
from types import SimpleNamespace

SPEC = importlib.util.spec_from_file_location('source_rows', Path(__file__).parents[1] / 'source_rows.py')
P = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(P)


def word(x: float, y: float, text: str) -> tuple:
    return (x, y, x + len(text) * 5, y + 10, text, 0, 0, 0)


class CareFirstRows(unittest.TestCase):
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

    def test_generic_tiered_parser_still_skips_compact_and_spaced_index_leaders(self) -> None:
        for dots in ['.......', '. . . . .']:
            rows, _ = P.parse_tiered_page(f'Drug Name                       Tier   Requirements\ndoxycycline {dots}          3\n', None)
            self.assertEqual(rows, [])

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


if __name__ == '__main__':
    unittest.main()
