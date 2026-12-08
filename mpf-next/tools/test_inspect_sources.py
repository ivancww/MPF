import importlib.util
import pathlib
import tempfile
import unittest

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
        self.assertEqual(row['fer'], '1.2')
        self.assertEqual(row['annualized'], ['2'] * 4)
        self.assertEqual(row['cumulative'], ['2'] * 4)

    def test_duplicate_identity_is_rejected(self):
        with self.assertRaisesRegex(ValueError, 'Duplicate'):
            module.table_rows(self.table(['123', '123']))

if __name__ == '__main__': unittest.main()
