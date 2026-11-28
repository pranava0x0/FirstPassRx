#!/usr/bin/env python3
"""Pinned public data -> aggregate snapshots -> offline prescribing-priority reports.

fetch is the only network command. extract requires the pinned raw bytes. build/check
use committed aggregates and formulary.json, so CI and fresh clones need no network.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import io
import json
import logging
import re
from collections import Counter, defaultdict
from datetime import date
from decimal import Decimal
from pathlib import Path
from typing import Iterable
from urllib.request import Request, urlopen
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / 'data-gathering/priorities-2024'
DATA = ROOT / 'scripts/data/priorities'
SOURCES = {
    **{f'{p}dat.zip': f'https://meps.ahrq.gov/data_files/pufs/{p}/{p}dat.zip'
       for p in ('h254a', 'h255', 'h254i')},
    **{f'{p}su.txt': f'https://meps.ahrq.gov/data_stats/download_data/pufs/{p}/{p}su.txt'
       for p in ('h254a', 'h255', 'h254i')},
    'MUP_DPR_RY26_P04_V10_DY24_Geo.csv': 'https://data.cms.gov/sites/default/files/2026-05/3e80b44e-5a87-4414-959a-b6a7c8c18720/MUP_DPR_RY26_P04_V10_DY24_Geo.csv',
    'orangebook.zip': 'https://www.fda.gov/media/76860/download',
}
SUPPLIES = re.compile(r'needle|syringe|blood.?glucose|blood sugar|lancet|test strip|insulin pump|sensor|alcohol prep|diabetic supplies|glucose monitor', re.I)
TREATMENT = ('HHCOND', 'IPCOND', 'OPCOND', 'OBCOND', 'ERCOND', 'RXCOND')
FIPS = dict(zip(
    '01 02 04 05 06 08 09 10 11 12 13 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36 37 38 39 40 41 42 44 45 46 47 48 49 50 51 53 54 55 56 60 66 69 72 78'.split(),
    'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY AS GU MP PR VI'.split()))


def encoded(value: object) -> str:
    return json.dumps(value, ensure_ascii=False, indent=2) + '\n'


def load(path: Path) -> dict:
    return json.loads(path.read_text())


def sha(raw: bytes) -> str:
    return hashlib.sha256(raw).hexdigest()


def fetch_sources(captured_at: str, accept_change: bool) -> None:
    date.fromisoformat(captured_at)
    CACHE.mkdir(parents=True, exist_ok=True)
    DATA.mkdir(parents=True, exist_ok=True)
    path = DATA / 'sources.json'
    prior = load(path) if path.exists() else {}
    entries = {}
    downloads = {}
    for name, url in SOURCES.items():
        # Always fetch to a candidate; never destroy the pinned cache on a reissue.
        raw = urlopen(Request(url, headers={'User-Agent': 'FirstPassRx public-data validation'}), timeout=90).read()
        digest = sha(raw)
        old = prior.get(name)
        if old and old['sha256'] != digest and not accept_change:
            (CACHE / (name + '.candidate')).write_bytes(raw)
            raise ValueError(f'{name} reissued; review .candidate, then fetch --accept-source-change')
        if name.endswith('.zip'):
            with ZipFile(io.BytesIO(raw)) as archive:
                if archive.testzip() is not None:
                    raise ValueError(f'{name}: corrupt archive')
        elif len(raw) < 1000 or raw.lstrip().startswith(b'<'):
            raise ValueError(f'{name}: empty/HTML response')
        downloads[name] = raw
        entries[name] = {'url': url, 'sha256': digest, 'bytes': len(raw),
                         'capturedAt': old['capturedAt'] if old and old['sha256'] == digest else captured_at}
        logging.info('%s: %s bytes', name, len(raw))
    for name, raw in downloads.items():
        (CACHE / name).write_bytes(raw)
    path.write_text(encoded(entries))


def pinned(name: str, manifest: dict) -> bytes:
    if manifest[name]['url'] != SOURCES[name]:
        raise ValueError(f'{name}: unexpected source URL')
    raw = (CACHE / name).read_bytes()
    if sha(raw) != manifest[name]['sha256'] or len(raw) != manifest[name]['bytes']:
        raise ValueError(f'{name}: does not match pinned source; run fetch and review drift')
    return raw


def layout(sas: str, required: Iterable[str]) -> tuple[dict[str, tuple[int, int]], int]:
    block = re.search(r'\bINPUT\s+@1\s+.*?;', sas, re.S)
    length = re.search(r'INFILE IN1 LRECL=(\d+)', sas)
    if not block or not length:
        raise ValueError('SAS INPUT layout or record length missing')
    fields = {n: (int(a)-1, int(a)+int(w)-1)
              for a, n, w in re.findall(r'@(\d+)\s+(\w+)\s+\$?(\d+)\.\d+', block[0])}
    missing = set(required) - fields.keys()
    if missing:
        raise ValueError(f'SAS layout missing {sorted(missing)}')
    return {n: fields[n] for n in required}, int(length[1])


def fixed_rows(raw: bytes, fields: dict[str, tuple[int, int]], length: int) -> Iterable[dict[str, str]]:
    with ZipFile(io.BytesIO(raw)) as archive:
        names = [n for n in archive.namelist() if n.lower().endswith('.dat') and '/' not in n]
        if len(names) != 1:
            raise ValueError('expected exactly one root DAT file')
        with archive.open(names[0]) as source:
            for number, raw_line in enumerate(source, 1):
                line = raw_line.rstrip(b'\r\n').decode('ascii')
                if len(line) != length:
                    raise ValueError(f'truncated record {number}: {len(line)} != {length}')
                yield {n: line[a:b].strip() for n, (a, b) in fields.items()}


def micro_weight(value: str) -> int:
    weight = Decimal(value)
    if not weight.is_finite() or weight < 0:
        raise ValueError(f'invalid survey weight {value}')
    return int(weight * 1_000_000)


def ranked(values: dict[str, int], key: str, limit: int) -> list[dict]:
    return [{'rank': i+1, key: name, 'estimate': round(weight / 1_000_000)}
            for i, (name, weight) in enumerate(sorted(values.items(), key=lambda x: (-x[1], x[0]))[:limit])]


def aggregate_meps(rx_rows: Iterable[dict], condition_rows: Iterable[dict], links: Iterable[dict], labels: dict) -> dict:
    totals: Counter = Counter()
    samples: Counter = Counter()
    exclusions: Counter = Counter()
    events = defaultdict(list)
    seen_rx = set()
    rx_count = 0
    for row in rx_rows:
        rx_count += 1
        if row['RXRECIDX'] in seen_rx:
            raise ValueError('duplicate prescription event')
        seen_rx.add(row['RXRECIDX'])
        weight = micro_weight(row['PERWT24F'])
        name = row['RXDRGNAM']
        if not name or name.startswith('-') or SUPPLIES.search(name):
            exclusions['unknownOrSupplyEvents'] += 1
            continue
        if not weight:
            exclusions['zeroWeightEvents'] += 1
            continue
        totals[name] += weight
        samples[name] += 1
        events[row['LINKIDX']].append((row['RXRECIDX'], row['DUPERSID'], name, weight))
    people = defaultdict(dict)
    conditions = {}
    for row in condition_rows:
        code = row['ICD10CDX']
        if not re.fullmatch(r'[A-Z][0-9]{2}', code):
            exclusions['unknownConditionRows'] += 1
            continue
        if row['CONDIDX'] in conditions:
            raise ValueError('duplicate condition ID')
        conditions[row['CONDIDX']] = (code, row['DUPERSID'])
        weight = micro_weight(row['PERWT24F'])
        if weight and any(row[f] == '1' for f in TREATMENT):
            prior = people[code].setdefault(row['DUPERSID'], weight)
            if prior != weight:
                raise ValueError('inconsistent weight for person/category')
    top = ranked({c: sum(p.values()) for c, p in people.items()}, 'code', 30)
    linked: dict[str, Counter] = {r['code']: Counter() for r in top}
    link_samples: dict[str, Counter] = {r['code']: Counter() for r in top}
    seen_links = set()
    rx_links = 0
    for row in links:
        if row['EVENTYPE'] != '8':
            continue
        rx_links += 1
        if row['CONDIDX'] not in conditions:
            exclusions['unclassifiedConditionLinks'] += 1
            continue
        code, person = conditions[row['CONDIDX']]
        if code not in linked:
            continue
        for event_id, rx_person, name, weight in events.get(row['EVNTIDX'], []):
            if rx_person != person or row['DUPERSID'] != person:
                raise ValueError('condition-event link crosses persons')
            # Multiple condition records in the same category must not multiply a refill.
            identity = (code, event_id)
            if identity in seen_links:
                continue
            seen_links.add(identity)
            linked[code][name] += weight
            link_samples[code][name] += 1
    for row in top:
        code = row['code']
        if code not in labels:
            raise ValueError(f'no source label for {code}')
        row.update(label=labels[code], samplePeople=len(people[code]),
                   prescriptions=[{**r, 'sampleEvents': link_samples[code][r['drug']]}
                                  for r in ranked(linked[code], 'drug', 10)])
    return {'prescriptions': [{**r, 'sampleEvents': samples[r['drug']]}
                              for r in ranked(totals, 'drug', 100)],
            'conditions': top, 'rawPrescriptionEvents': rx_count,
            'prescriptionConditionLinks': rx_links, 'exclusions': dict(exclusions)}


def norm(value: str) -> str:
    return re.sub(r'[^a-z0-9]+', ' ', value.lower()).strip()


def equivalent_products(products: list[dict]) -> dict[str, list[dict]]:
    """FDA A-code intersection, exact ingredient + strength + dosage form/route.

    This produces review candidates. RX listing is not proof of commercial availability,
    nor of interchangeability under a particular state's law or member's plan.
    """
    groups = defaultdict(list)
    for p in products:
        if p['Type'] == 'RX' and p['Appl_Type'] == 'A':
            groups[(p['Ingredient'], p['DF;Route'], p['Strength'])].append(p)
    matches = defaultdict(list)
    for p in products:
        if p['Type'] != 'RX' or p['Appl_Type'] != 'N':
            continue
        codes = {c for c in p['TE_Code'].split() if c.startswith('A')}
        key = (p['Ingredient'], p['DF;Route'], p['Strength'])
        for generic in groups.get(key, []):
            common = sorted(codes.intersection(generic['TE_Code'].split()))
            if common:
                matches[norm(p['Trade_Name'])].append({
                    'ingredient': key[0], 'formRoute': key[1], 'strength': key[2],
                    'brandApplication': p['Appl_No'], 'brandProduct': p['Product_No'],
                    'genericApplication': generic['Appl_No'], 'genericProduct': generic['Product_No'],
                    'genericName': generic['Trade_Name'], 'teCodes': common,
                })
    return matches


def aggregate_cms(text: str, products: list[dict]) -> dict:
    reader = csv.DictReader(io.StringIO(text.lstrip('\ufeff')))
    required = {'Prscrbr_Geo_Lvl', 'Prscrbr_Geo_Cd', 'Brnd_Name', 'Gnrc_Name', 'Tot_Clms'}
    if not required.issubset(reader.fieldnames or []):
        raise ValueError('CMS CSV missing required columns')
    by_state = defaultdict(Counter)
    national: Counter = Counter()
    brands: Counter = Counter()
    generic_by_brand = defaultdict(set)
    excluded = 0
    for row in reader:
        if None in row or any(row[k] is None for k in required):
            raise ValueError('malformed CMS CSV row')
        value = row['Tot_Clms']
        if not re.fullmatch(r'\d+', value):
            raise ValueError(f'invalid CMS claims {value!r}')
        claims = int(value)
        name = row['Gnrc_Name'].strip()
        if not name:
            raise ValueError('empty CMS generic')
        if SUPPLIES.search(name):
            excluded += 1
            continue
        if row['Prscrbr_Geo_Lvl'] == 'National':
            national[name] += claims
            brands[row['Brnd_Name']] += claims
            generic_by_brand[row['Brnd_Name']].add(name)
        elif row['Prscrbr_Geo_Lvl'] == 'State':
            st = FIPS.get(row['Prscrbr_Geo_Cd'])
            if st:
                by_state[st][name] += claims
    def rows(counter: Counter, limit: int) -> list[dict]:
        return [{'rank': i+1, 'drug': n, 'claims': v}
                for i, (n, v) in enumerate(sorted(counter.items(), key=lambda x: (-x[1], x[0]))[:limit])]
    equivalent = equivalent_products(products)
    candidates = []
    for brand, claims in sorted(brands.items(), key=lambda x: (-x[1], x[0])):
        # CMS Brnd_Name also contains generic labels. A same-name NDA (often an injection)
        # must not turn generic oral claims into a brand-switch opportunity.
        if norm(brand) in {norm(n) for n in generic_by_brand[brand]}:
            continue
        evidence = equivalent.get(norm(brand), [])
        if evidence:
            # Keep a reproducible example per form/strength, not all ANDA manufacturers.
            examples = {}
            for p in sorted(evidence, key=lambda p: (p['genericApplication'], p['genericProduct'])):
                examples.setdefault((p['ingredient'], p['formRoute'], p['strength']), p)
            candidates.append({'rank': len(candidates)+1, 'brand': brand, 'claims': claims,
                               'cmsGenerics': sorted(generic_by_brand[brand]),
                               'products': sorted(examples.values(), key=lambda p: (p['formRoute'], p['strength']))})
    return {'genericNames': sorted(set(national) | {n for counts in by_state.values() for n in counts}),
            'national': rows(national, 100), 'states': {s: rows(c, 50) for s, c in sorted(by_state.items())},
            'substitutionCandidates': candidates[:30], 'excludedSupplyRows': excluded,
            'eligibleSubstitutionBrands': len(candidates)}


def extract(check_only: bool) -> None:
    manifest = load(DATA / 'sources.json')
    raw = {n: pinned(n, manifest) for n in SOURCES}
    def rows(p: str, required: list[str]) -> Iterable[dict[str, str]]:
        fields, length = layout(raw[f'{p}su.txt'].decode(), required)
        return fixed_rows(raw[f'{p}dat.zip'], fields, length)
    sas = raw['h255su.txt'].decode()
    labels = dict(re.findall(r'"([A-Z][0-9]{2})"\s*=\s*"[A-Z][0-9]{2} ([^"]+)"', sas))
    meps = aggregate_meps(
        rows('h254a', ['RXRECIDX', 'LINKIDX', 'DUPERSID', 'RXDRGNAM', 'PERWT24F']),
        rows('h255', ['CONDIDX', 'DUPERSID', 'ICD10CDX', 'PERWT24F', *TREATMENT]),
        rows('h254i', ['CONDIDX', 'DUPERSID', 'EVNTIDX', 'EVENTYPE']), labels)
    with ZipFile(io.BytesIO(raw['orangebook.zip'])) as archive:
        products = list(csv.DictReader(io.StringIO(archive.read('products.txt').decode('utf-8-sig')), delimiter='~'))
    cms = aggregate_cms(raw['MUP_DPR_RY26_P04_V10_DY24_Geo.csv'].decode(), products)
    if meps['rawPrescriptionEvents'] < 100_000 or len(cms['states']) < 51 or not all(c['prescriptions'] for c in meps['conditions'][:10]):
        raise ValueError('unexpectedly incomplete source extraction')
    result = {'version': 1, 'dataYear': 2024, 'sourceHashes': {n: e['sha256'] for n, e in manifest.items()}, 'meps': meps, 'cms': cms}
    write_or_check(DATA / 'aggregates.json', encoded(result), check_only)


def write_or_check(path: Path, content: str, check_only: bool) -> None:
    if check_only:
        if not path.exists() or path.read_text() != content:
            raise ValueError(f'{path.relative_to(ROOT)} is stale; regenerate and review the diff')
    else:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content)


if __name__ == '__main__':
    logging.basicConfig(level=logging.INFO, format='%(message)s')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command', choices=['fetch', 'extract'])
    parser.add_argument('--captured-at')
    parser.add_argument('--accept-source-change', action='store_true')
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    if args.command == 'fetch':
        if not args.captured_at:
            parser.error('fetch requires --captured-at=YYYY-MM-DD (actual retrieval date)')
        fetch_sources(args.captured_at, args.accept_source_change)
    else:
        extract(args.check)
