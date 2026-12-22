import { describe, expect, it } from 'vitest'
import { csvCell, medMapCsv, medMapCsvName } from './medMapCsv'
import type { MedMap } from './medicationMap'

describe('csvCell', () => {
  it.each([
    ['plain', 'plain'],
    ['', ''],
    ['a,b', '"a,b"'],
    ['say "x"', '"say ""x"""'],
    ['two\nlines', '"two\nlines"'],
    ['=HYPERLINK("u")', `"'=HYPERLINK(""u"")"`],
    ['+1', "'+1"],
    ['- step therapy first', "'- step therapy first"],
    ['@cmd', "'@cmd"],
    ['\ttab', "'\ttab"],
    ['\rreturn', `"'\rreturn"`],
    ['mid = sign', 'mid = sign'],
  ])('%j', (input, out) => expect(csvCell(input)).toBe(out))
})

const map = {
  label: 'Drug (a-b) 5 mg',
  states: [
    {
      stateCode: 'OH',
      plans: [
        {
          type: 'medicare',
          payer: { name: 'Plan, Inc', productName: 'Part D' },
          cells: [
            { capturedAt: '2026-01-02', status: 'pa', labels: ['x', 'y'], tier: null, restriction: '- PA first', verification: 'partial', lastReviewed: null, sources: [{ url: 'https://a' }, { url: 'https://b' }] },
          ],
        },
      ],
    },
  ],
} as unknown as MedMap

describe('medMapCsv', () => {
  it('writes a header and one row per plan cell, neutralised and CRLF-ended', () => {
    expect(medMapCsv(map, '1.2')).toBe(
      '\uFEFFdata_version,captured,medication,state,plan,payer_type,product_name,status,listed_as,tier,restriction,verification,reviewed,source_urls\r\n' +
        `1.2,2026-01-02,Drug (a-b) 5 mg,OH,"Plan, Inc",Medicare,Part D,PA or step,x; y,,'- PA first,partial,,https://a https://b\r\n`,
    )
  })
  it('starts with a byte-order mark, then the header row', () => {
    const text = medMapCsv(map, '1.2')
    expect(text.startsWith('\uFEFFdata_version,captured,')).toBe(true)
  })
  it('names the file by product and data version', () => {
    expect(medMapCsvName(map, '1.2')).toBe('firstpassrx-drug-a-b-5-mg-1.2.csv')
  })
})
