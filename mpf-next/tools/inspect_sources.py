"""Inspect downloaded MPFA files locally. No data is uploaded or activated.

Requires xlrd and lxml. Run with: python inspect_sources.py TABLE.html OCT.xls SEP.xls JUL.xls
The output contains aggregate diagnostics only; fund-class identity is not inferred.
"""
import collections
import json
import re
import sys
import unicodedata
from datetime import datetime

import xlrd
from lxml import html


def clean(value):
    return ' '.join(unicodedata.normalize('NFKC', str(value)).split())


def table_rows(path):
    root = html.parse(path)
    rows = root.xpath('//table[@id="scrolltable"]//tr[contains(concat(" ", normalize-space(@class), " "), " wr ")]')
    if not rows:
        raise ValueError('No official table rows found')
    result = []
    for row in rows:
        cells = row.xpath('./td')
        ids = row.xpath('.//input[@name="sortlist_checkbox"]/@value')
        if len(cells) < 18 or len(ids) != 1:
            raise ValueError('Unexpected official table row')
        text = lambda n: clean(cells[n].text_content())
        result.append({'id': ids[0], 'scheme': text(1), 'fund': text(3), 'risk': text(8),
                       'fer': text(9), 'annualized': [text(i) for i in range(10, 14)],
                       'cumulative': [text(i) for i in range(14, 18)]})
    if len({r['id'] for r in result}) != len(result):
        raise ValueError('Duplicate table identifiers')
    return result


def price_rows(path):
    book = xlrd.open_workbook(path)
    sheet = book.sheet_by_index(0)
    title = clean(sheet.cell_value(0, 0))
    date = re.search(r'as at (\d{2}\.\d{2}\.\d{4})', clean(sheet.cell_value(4, 3)), re.I)
    if not title.startswith('Monthly Unit Prices of MPF Constituent Funds') or not date:
        raise ValueError('Unexpected official price workbook')
    heading_date = datetime.strptime(date.group(1), '%d.%m.%Y').date().isoformat()
    result = []
    scheme_en = scheme_zh = trustee_en = trustee_zh = ''
    for i in range(7, sheet.nrows):
        row = sheet.row_values(i)
        if clean(row[0]).lower().startswith('note:'):
            break
        if not isinstance(row[3], (int, float)) or isinstance(row[3], bool):
            continue
        nextrow = sheet.row_values(i + 1) if i + 1 < sheet.nrows else [''] * 5
        if row[0]: trustee_en = clean(row[0]); trustee_zh = clean(nextrow[0])
        if row[1]: scheme_en = clean(row[1]); scheme_zh = clean(nextrow[1])
        if not scheme_zh or not clean(row[2]) or not clean(nextrow[2]):
            raise ValueError('Missing bilingual identity at row %s' % (i + 1))
        result.append({'scheme': scheme_zh, 'scheme_en': scheme_en, 'trustee': trustee_zh,
                       'trustee_en': trustee_en, 'fund': clean(nextrow[2]), 'fund_en': clean(row[2]),
                       'price': row[3], 'notes': clean(row[4]), 'heading_date': heading_date})
    if not result:
        raise ValueError('No numeric prices found')
    return result


def main(paths):
    table = table_rows(paths[0])
    tables = collections.Counter((r['scheme'], r['fund']) for r in table)
    output = {'table_rows': len(table), 'table_unique_ids': len({r['id'] for r in table}), 'prices': []}
    for path in paths[1:]:
        prices = price_rows(path)
        keys = collections.Counter((r['scheme'], r['fund']) for r in prices)
        exact = sum(1 for r in prices if keys[(r['scheme'], r['fund'])] == 1 and tables[(r['scheme'], r['fund'])] == 1)
        output['prices'].append({'file': path.rsplit('/', 1)[-1], 'rows': len(prices),
                                 'heading_date': prices[0]['heading_date'],
                                 'unique_exact_name_candidates': exact,
                                 'duplicate_name_keys': sum(v > 1 for v in keys.values()),
                                 'price_notes': dict(collections.Counter(r['notes'] for r in prices))})
    print(json.dumps(output, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    if len(sys.argv) < 3:
        sys.exit('Usage: inspect_sources.py TABLE.html PRICE.xls [PRICE.xls ...]')
    main(sys.argv[1:])
