import importlib.util
import pathlib
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('inspect_sources', pathlib.Path(__file__).with_name('inspect_sources.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

class SourceInspectionTests(unittest.TestCase):
    def table(self, ids):
        rows = []
        for identifier in ids:
            cells = ['<input name="sortlist_checkbox" value="%s">' % identifier,
                     '計劃', '', '基金 A 類', '受託人', '股票', '01-01-2020', '10', '4', '1.2'] + ['2'] * 8
            rows.append('<tr class="wr">' + ''.join('<td>%s</td>' % c for c in cells) + '</tr>')
        file = tempfile.NamedTemporaryFile(mode='w', suffix='.html', encoding='utf8', delete=False)
        self.addCleanup(pathlib.Path(file.name).unlink)
        with file: file.write('<meta charset="utf-8"><table id="scrolltable">' + ''.join(rows) + '</table>')
        return file.name

    def test_preserves_class_and_returns(self):
        row = module.table_rows(self.table(['123']))[0]
        self.assertEqual(row['fund'], '基金 A 類')
        self.assertEqual(row['risk'], '4')
        self.assertEqual(row['fer'], 1.2)
        self.assertEqual(row['annualized'], [2.0] * 4)
        self.assertEqual(row['cumulative'], [2.0] * 4)

    def test_missing_numbers_do_not_become_zero(self):
        self.assertIsNone(module.official_number('n.a.'))
        self.assertEqual(module.official_number('-1.5'), -1.5)
        with self.assertRaises(ValueError): module.official_number('unexpected')

    def test_reconciliation_rejects_ambiguous_names(self):
        table = [{'scheme': 'S', 'fund': 'A'}, {'scheme': 'S', 'fund': 'B'}, {'scheme': 'S', 'fund': 'B'}]
        prices = [{'scheme': 'S', 'fund': 'A'}, {'scheme': 'S', 'fund': 'B'}]
        self.assertEqual(len(module.reconcile_candidates(table, prices)), 1)
        self.assertEqual(module.reconcile_candidates(table, prices + [prices[0]]), [])

    def test_workbook_header_and_bilingual_price_rows(self):
        rows = [[''] * 5 for _ in range(10)]
        rows[0][0] = 'Monthly Unit Prices of MPF Constituent Funds (October 2026)'
        rows[4][3] = 'as at 30.10.2026'
        rows[7] = ['Trustee', 'Scheme', 'Fund class A', 1.2, '3a']
        rows[8] = ['受託人', '計劃', '基金 A 類', '', '4d']
        class Sheet:
            nrows = len(rows)
            def cell_value(self, r, c): return rows[r][c]
            def row_values(self, r): return rows[r]
        class Book:
            def sheet_by_index(self, index): return Sheet()
        with patch.object(module.xlrd, 'open_workbook', return_value=Book()):
            records = module.price_rows('fixture.xls')
        self.assertEqual(records[0]['fund'], '基金 A 類')
        self.assertEqual(records[0]['heading_date'], '2026-10-30')
        self.assertEqual(records[0]['price'], 1.2)

    def test_monthly_reconciliation_rejects_mismatched_or_duplicate_identities(self):
        row = {'trustee':'T', 'trustee_en':'Trustee', 'scheme':'S', 'scheme_en':'Scheme',
               'fund':'F A類', 'fund_en':'Fund Class A', 'price': 10}
        self.assertEqual(len(module.reconcile_price_months([row], [row], [row])), 1)
        self.assertEqual(module.reconcile_price_months([row], [row, row], [row]), [])
        self.assertEqual(module.reconcile_price_months([row], [dict(row, fund_en='Fund Class B')]), [])
        self.assertEqual(module.reconcile_price_months([row], [dict(row, trustee='')]), [])
        with self.assertRaises(ValueError): module.reconcile_price_months([row])

    def test_duplicate_identity_is_rejected(self):
        with self.assertRaisesRegex(ValueError, 'Duplicate'):
            module.table_rows(self.table(['123', '123']))

if __name__ == '__main__': unittest.main()
