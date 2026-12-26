"""Independent worksheet-coordinate audit; membership rows are not PA/preference evidence."""
from __future__ import annotations
import hashlib
import json
import re
import sys
import zipfile
from pathlib import Path
from typing import Any


def compare_xml(xml: bytes, rows: list[dict[str, Any]], excluded: list[dict[str, Any]]) -> dict[str, Any]:
    coordinates = re.findall(rb'<(?:\w+:)?row\b[^>]*\br="(\d+)"', xml)
    if len(coordinates) < 2 or len(set(coordinates)) != len(coordinates):
        raise ValueError('missing or duplicate original worksheet coordinates')
    expected = {int(x) for x in coordinates[1:]}
    emitted = [row['sourceRow'] for row in rows]
    exclusions = {row['row'] for row in excluded if row.get('reason', '').strip()}
    missing = sorted(expected - set(emitted) - exclusions)
    extra = sorted((set(emitted) | exclusions) - expected)
    duplicate = len(emitted) - len(set(emitted))
    overlap = sorted(set(emitted) & exclusions)
    complete = not (missing or extra or duplicate or overlap or len(exclusions) != len(excluded))
    return {'scope': 'Original worksheet coordinates against extracted inventory only; not clinical coverage or class eligibility',
            'expectedRows': len(expected), 'emittedRows': len(emitted), 'excludedRows': excluded,
            'expectedKeyDigest': hashlib.sha256(json.dumps(sorted(expected)).encode()).hexdigest(),
            'missing': missing, 'extra': extra, 'duplicateOutputKeys': duplicate,
            'emittedAndExcluded': overlap, 'completeForWorksheet': complete}


def main() -> int:
    source, cache = map(Path, sys.argv[1:])
    document = json.loads(cache.read_text())
    sha = hashlib.sha256(source.read_bytes()).hexdigest()
    if document['sha256'] != sha:
        raise ValueError('source and extraction editions differ')
    with zipfile.ZipFile(source) as archive:
        with archive.open('xl/worksheets/sheet1.xml') as member:
            xml = member.read(64 * 1024 * 1024 + 1)
        if len(xml) > 64 * 1024 * 1024:
            raise ValueError('oversized worksheet; no partial audit')
    report = {'sourceSha256': sha, **compare_xml(xml, document['rows'], document['stats']['excluded_rows'])}
    sys.stdout.write(json.dumps(report, indent=2) + '\n')
    return 0 if report['completeForWorksheet'] else 1


if __name__ == '__main__':
    raise SystemExit(main())
