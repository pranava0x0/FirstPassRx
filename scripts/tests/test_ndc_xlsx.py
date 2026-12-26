import importlib.util
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
import zipfile

spec = importlib.util.spec_from_file_location('source_rows', Path(__file__).parents[1] / 'source_rows.py')
reader = importlib.util.module_from_spec(spec)
spec.loader.exec_module(reader)


class NdcWorkbook(unittest.TestCase):
    def fixture(self, path: Path, count: int = 18, valid: bool = True) -> None:
        headers = ['PS_MARKET_BASKET', 'BN_RT', 'LN', 'NDC', 'PDL_FINAL'] if valid else ['wrong']
        rows = [headers] + [['Class', f'Group {i}', f'Drug {i}', f'{i:011}', 'PDL'] for i in range(count)]
        xml = '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'
        for number, values in enumerate(rows, 1):
            xml += f'<row r="{number}">'
            for column, value in zip('ABCDE', values):
                xml += f'<c r="{column}{number}" t="inlineStr"><is><t>{value}</t></is></c>'
            xml += '</row>'
        xml += '</sheetData></worksheet>'
        with zipfile.ZipFile(path, 'w') as archive:
            archive.writestr('xl/worksheets/sheet1.xml', xml)

    def test_retains_all_eighteen_and_opaque_membership(self) -> None:
        with TemporaryDirectory() as directory:
            path = Path(directory) / 'source.xlsx'
            self.fixture(path)
            rows, stats = reader.extract_newmexico_xlsx(path)
            self.assertEqual(len(rows), 18)
            self.assertEqual(stats['input_rows'], 18)
            self.assertEqual(rows[-1]['sourceRow'], 19)
            self.assertEqual(rows[0]['ndcs'], ['00000000000'])
            self.assertTrue(all(row['requiresPolicyReview'] and not row['flags'] for row in rows))

    def test_changed_schema_fails(self) -> None:
        with TemporaryDirectory() as directory:
            path = Path(directory) / 'source.xlsx'
            self.fixture(path, valid=False)
            with self.assertRaisesRegex(ValueError, 'headers'):
                reader.extract_newmexico_xlsx(path)


    def test_utf16_doctype_rejected_without_entity_expansion(self) -> None:
        with TemporaryDirectory() as directory:
            path = Path(directory) / 'source.xlsx'
            with zipfile.ZipFile(path, 'w') as archive:
                archive.writestr('xl/worksheets/sheet1.xml', '<!DOCTYPE x [<!ENTITY y "test">]><x/>'.encode('utf-16'))
            with self.assertRaisesRegex(ValueError, 'unsafe'):
                reader.extract_newmexico_xlsx(path)

    def test_independent_coordinates_detect_capped_or_duplicate_output(self) -> None:
        audit_spec = importlib.util.spec_from_file_location('audit_ndc_completeness', Path(__file__).parents[1] / 'audit_ndc_completeness.py')
        audit = importlib.util.module_from_spec(audit_spec)
        audit_spec.loader.exec_module(audit)
        xml = ('<sheetData>' + ''.join(f'<row r="{i}"/>' for i in range(1, 20)) + '</sheetData>').encode()
        rows = [{'sourceRow': i} for i in range(2, 20)]
        self.assertTrue(audit.compare_xml(xml, rows, [])['completeForWorksheet'])
        self.assertEqual(len(audit.compare_xml(xml, rows[:15], [])['missing']), 3)
        self.assertFalse(audit.compare_xml(xml, rows + [rows[0]], [])['completeForWorksheet'])
