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


# ---------------------------------------------------------------------------
# Demand signals beyond Medicare Part D (added 2026-12-22). Same contract as above:
# pinned sha256 per source, explicit fetch, offline extract, byte-for-byte --check.
# Raw responses are cached under data-gathering/priorities/ and never re-downloaded
# unless fetch --refresh is passed (then a changed source is held as .candidate).
# ---------------------------------------------------------------------------
SIGNAL_CACHE = ROOT / 'data-gathering/priorities'
SIGNAL_MANIFEST = DATA / 'signal-sources.json'
USER_AGENT = 'FirstPassRx public-data validation (prescribing priority lists; contact via repository)'
STATES = sorted(set(FIPS.values()) - {'AS', 'GU', 'MP', 'PR', 'VI'})
SDUD_DATASET = '158a1baa-5506-400a-8ec3-97756f0b0536'
SDUD_YEAR = '2025'
SDUD_ENDPOINT = f'https://data.medicaid.gov/api/1/datastore/query/{SDUD_DATASET}/0'
SDUD_PAGE = 8000  # the DKAN API maximum
CMS_API = 'https://data.cms.gov/data-api/v1/dataset/{}/data'
CMS_SPENDING = {
    'partD': ('7e0b4365-fd63-4a29-8f5e-e0ac9f66a81b', 2024),
    'medicaid': ('be64fce3-e835-4589-b46b-024198e524a6', 2024),
}
BRFSS = [  # (questionid, responseid) for adult age-adjusted prevalence, break_out Overall
    ('DIABETE4', 'RESP046'), ('_BMI5CAT', 'RESP039'), ('CHCCOPD3', 'RESP046'), ('_CASTHM1', 'RESP046'),
    ('ADDEPEV3', 'RESP046'), ('_RFHYPE6', 'RESP046'), ('_RFCHOL3', 'RESP046'), ('_DRDXAR2', 'RESP046'),
    ('CHCKDNY2', 'RESP046'),
]
BRFSS_URL = ('https://data.cdc.gov/resource/d2rk-yvas.json?$select=year,locationabbr,questionid,responseid,'
             'data_value,confidence_limit_low,confidence_limit_high,sample_size'
             "&$where=year>='2021' AND break_out='Overall' AND ("
             + ' OR '.join(f"(questionid='{q}' AND responseid='{r}')" for q, r in BRFSS)
             + ')&$order=questionid,year,locationabbr&$limit=50000')
SIGNAL_SOURCES = {
    'fda-ndctext.zip': 'https://www.accessdata.fda.gov/cder/ndctext.zip',
    'sdud-2025-by-product.json': SDUD_ENDPOINT,
    'cms-partd-spending-dy2024.json': CMS_API.format(CMS_SPENDING['partD'][0]) + '?filter[Mftr_Name]=Overall',
    'cms-medicaid-spending-dy2024.json': CMS_API.format(CMS_SPENDING['medicaid'][0]) + '?filter[Mftr_Name]=Overall',
    'wa-oic-pa-fysr-7kwx.csv': 'https://data.wa.gov/resource/fysr-7kwx.csv?$limit=50000',
    'cdc-brfss-age-adjusted.json': BRFSS_URL,
}
_last_request: dict[str, float] = {}


def polite_get(url: str, body: bytes | None = None) -> bytes:
    """One request at a time per host, at least 1.5 s apart."""
    import time
    from urllib.parse import urlsplit
    host = urlsplit(url).netloc
    wait = _last_request.get(host, 0) + 1.5 - time.monotonic()
    if wait > 0:
        time.sleep(wait)
    headers = {'User-Agent': USER_AGENT}
    if body is not None:
        headers['Content-Type'] = 'application/json'
    try:
        raw = urlopen(Request(url, data=body, headers=headers), timeout=180).read()
    finally:
        _last_request[host] = time.monotonic()
    logging.info('GET %s -> %s bytes', url[:120], len(raw))
    return raw


def sdud_query(state: str, offset: int, suppressed: bool) -> dict:
    conditions = [{'property': 'state', 'value': state, 'operator': '='},
                  {'property': 'year', 'value': SDUD_YEAR, 'operator': '='},
                  {'property': 'suppression_used', 'value': 'true' if suppressed else 'false', 'operator': '='}]
    if suppressed:  # only the row count is needed
        return {'conditions': conditions, 'limit': 1, 'count': True, 'results': False, 'schema': False}
    total = lambda field: {'alias': field, 'expression': {'operator': 'sum', 'operands': [field]}}
    return {'conditions': conditions,
            'properties': ['labeler_code', 'product_code',
                           {'alias': 'product_name', 'expression': {'operator': 'max', 'operands': ['product_name']}},
                           total('number_of_prescriptions'), total('total_amount_reimbursed')],
            'groupings': ['labeler_code', 'product_code'],
            'sorts': [{'property': 'labeler_code', 'order': 'asc'}, {'property': 'product_code', 'order': 'asc'}],
            'limit': SDUD_PAGE, 'offset': offset, 'count': True, 'results': True, 'schema': False}


def cached(path: Path, download) -> bytes:
    if path.exists():
        return path.read_bytes()
    raw = download()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(raw)
    return raw


def fetch_sdud(refresh: bool) -> bytes:
    """Server-side state + year filter and NDC-product grouping; never the national file.

    Canonical bytes: one JSON document of every state's grouped rows plus its count of
    suppressed rows. Suppressed rows carry no values and are never imputed.
    """
    out = {'endpoint': SDUD_ENDPOINT, 'year': SDUD_YEAR, 'states': {}}
    folder = SIGNAL_CACHE / f'sdud-{SDUD_YEAR}'
    for state in STATES:
        def post(offset: int, suppressed: bool) -> bytes:
            return polite_get(SDUD_ENDPOINT, json.dumps(sdud_query(state, offset, suppressed)).encode())
        name = folder / f'{state}-suppressed.json'
        if refresh and name.exists():
            name.unlink()
        suppressed = json.loads(cached(name, lambda: post(0, True)))
        rows, offset = [], 0
        while True:
            page = folder / f'{state}-{offset}.json'
            if refresh and page.exists():
                page.unlink()
            data = json.loads(cached(page, lambda: post(offset, False)))
            if 'results' not in data or not isinstance(data.get('count'), int):
                raise ValueError(f'SDUD {state}: unexpected response {str(data)[:200]}')
            rows += [[r['labeler_code'], r['product_code'], (r['product_name'] or '').strip(),
                      r['number_of_prescriptions'], r['total_amount_reimbursed']] for r in data['results']]
            offset += SDUD_PAGE
            if offset >= data['count']:
                break
        if len(rows) != data['count'] or not rows:
            raise ValueError(f'SDUD {state}: {len(rows)} rows != count {data["count"]}')
        out['states'][state] = {'suppressedRows': int(suppressed['count']), 'rows': rows}
    return (json.dumps(out, separators=(',', ':'), sort_keys=True) + '\n').encode()


def fetch_cms_spending(dataset: str) -> bytes:
    rows, offset = [], 0
    while True:
        url = CMS_API.format(dataset) + f'?filter[Mftr_Name]=Overall&size=5000&offset={offset}'
        page = json.loads(polite_get(url))
        rows += page
        if len(page) < 5000:
            return (json.dumps(rows, separators=(',', ':'), sort_keys=True) + '\n').encode()
        offset += 5000


def fetch_signals(captured_at: str, accept_change: bool, refresh: bool) -> None:
    date.fromisoformat(captured_at)
    SIGNAL_CACHE.mkdir(parents=True, exist_ok=True)
    prior = load(SIGNAL_MANIFEST) if SIGNAL_MANIFEST.exists() else {}
    entries = {}
    for name, url in SIGNAL_SOURCES.items():
        path = SIGNAL_CACHE / name
        if path.exists() and not refresh:
            raw = path.read_bytes()
        elif name == 'sdud-2025-by-product.json':
            raw = fetch_sdud(refresh)
        elif name.startswith('cms-'):
            raw = fetch_cms_spending(CMS_SPENDING['partD' if 'partd' in name else 'medicaid'][0])
        else:
            from urllib.parse import quote
            raw = polite_get(quote(url, safe=':/?&=$,()[]*'))
        digest = sha(raw)
        old = prior.get(name)
        if old and old['sha256'] != digest and not accept_change:
            (SIGNAL_CACHE / (name + '.candidate')).write_bytes(raw)
            raise ValueError(f'{name} changed; review .candidate, then fetch --accept-source-change')
        if name.endswith('.zip'):
            with ZipFile(io.BytesIO(raw)) as archive:
                if archive.testzip() is not None:
                    raise ValueError(f'{name}: corrupt archive')
        elif len(raw) < 1000 or raw.lstrip().startswith(b'<'):
            raise ValueError(f'{name}: empty/HTML response')
        path.write_bytes(raw)
        entries[name] = {'url': url, 'sha256': digest, 'bytes': len(raw),
                         'capturedAt': old['capturedAt'] if old and old['sha256'] == digest else captured_at}
    SIGNAL_MANIFEST.write_text(encoded(entries))


# Mirrors root() in scripts/priorities-lib.mjs so both sides group one ingredient the same way.
# ethinyl and human are kept as two words only so names read well ("Ethinyl Estradiol",
# "Human Immunoglobulin"); the JS key of such a name is still one word and still consistent.
# The FDA excluded-NDC file was tried and dropped: it carries no substance or generic names.
TWO_WORD_ROOT = re.compile(r'^(insulin|potassium|sodium|calcium|magnesium|ferrous|conjugated|ethinyl|human) ')
STANDALONE_SALT = re.compile(r'^(?:hcl|hbr|hydrochloride|hydrobromide|potassium|sodium|calcium|magnesium|sulfate|maleate|fumarate|phosphate|citrate)$')


def ingredient_root(substance: str) -> str:
    s = norm(substance)
    if not s or not s[0].isalpha() or STANDALONE_SALT.match(s):
        return ''
    if TWO_WORD_ROOT.match(s) or re.match(r'^metoprolol (succinate|tartrate)\b', s):
        return ' '.join(s.split(' ')[:2])
    return s.split(' ')[0]


def ingredient_name(substances: Iterable[str]) -> str:
    """Display/grouping name: sorted unique ingredient roots, title case, '/' between components."""
    roots = sorted({r for r in map(ingredient_root, substances) if r})
    return '/'.join(r.title() for r in roots)


def ndc_directory(*archives: bytes) -> dict[tuple[str, str], str]:
    """(labeler, product) padded to 5-4 -> ingredient name. Earlier archives win."""
    out: dict[tuple[str, str], str] = {}
    for raw in archives:
        with ZipFile(io.BytesIO(raw)) as archive:
            names = [n for n in archive.namelist() if n == 'product.txt']
            if len(names) != 1:
                raise ValueError(f'expected one product file in NDC archive, found {names}')
            text = archive.read(names[0]).decode('latin-1')
        reader = csv.DictReader(io.StringIO(text), delimiter='\t')
        if not {'PRODUCTNDC', 'SUBSTANCENAME', 'NONPROPRIETARYNAME'}.issubset(reader.fieldnames or []):
            raise ValueError('NDC product file missing required columns')
        for row in reader:
            parts = row['PRODUCTNDC'].strip().split('-')
            if len(parts) != 2:
                continue
            key = (parts[0].zfill(5), parts[1].zfill(4))
            substances = (row['SUBSTANCENAME'] or row['NONPROPRIETARYNAME'] or '').split(';')
            name = ingredient_name(substances)
            if name and key not in out:
                out[key] = name
    return out


def cents(value: str | None) -> int:
    if value in (None, ''):
        return 0
    amount = Decimal(value)
    if not amount.is_finite() or amount < 0:
        raise ValueError(f'invalid amount {value!r}')
    return int((amount * 100).to_integral_value())


def count(value: str | None) -> int:
    if value in (None, ''):
        return 0
    number = Decimal(value)
    if not number.is_finite() or number < 0 or number != number.to_integral_value():
        raise ValueError(f'invalid count {value!r}')
    return int(number)


def top(values: dict[str, tuple], limit: int, index: int) -> list[str]:
    return [n for n, _ in sorted(values.items(), key=lambda x: (-x[1][index], x[0]))[:limit]]


def aggregate_sdud(document: dict, directory: dict[tuple[str, str], str], limit: int = 50) -> dict:
    """Per state: ingredient totals of unsuppressed product rows. Suppressed rows are only counted."""
    states = {}
    unmapped_names: Counter = Counter()
    for state, data in sorted(document['states'].items()):
        totals: dict[str, list[int]] = defaultdict(lambda: [0, 0])
        unmapped = supplies = 0
        for labeler, product, product_name, prescriptions, amount in data['rows']:
            rx, money = count(prescriptions), cents(amount)
            name = directory.get((labeler.zfill(5), product.zfill(4)))
            if SUPPLIES.search(product_name) or (name and SUPPLIES.search(name)):
                supplies += rx
                continue
            if not name:
                unmapped += rx
                unmapped_names[product_name or f'{labeler}-{product}'] += rx
                continue
            totals[name][0] += rx
            totals[name][1] += money
        values = {n: tuple(v) for n, v in totals.items() if v[0] or v[1]}
        row = lambda i, n: {'rank': i + 1, 'drug': n, 'prescriptions': values[n][0], 'amountReimbursed': round(values[n][1] / 100)}
        mapped = sum(v[0] for v in values.values())
        states[state] = {
            'byPrescriptions': [row(i, n) for i, n in enumerate(top(values, limit, 0))],
            'bySpend': [row(i, n) for i, n in enumerate(top(values, limit, 1))],
            'mappedPrescriptions': mapped, 'unmappedPrescriptions': unmapped, 'supplyPrescriptions': supplies,
            'productGroups': len(data['rows']), 'suppressedRows': data['suppressedRows'],
        }
    return {'year': int(document['year']), 'states': states,
            'topUnmappedProducts': [{'product': n, 'prescriptions': v}
                                    for n, v in sorted(unmapped_names.items(), key=lambda x: (-x[1], x[0]))[:20]]}


GROWTH_FLOOR = 50_000  # prior-year claims; percent growth on small bases is noise


def aggregate_spending(rows: list[dict], year: int, limit: int = 25) -> dict:
    """National spending by generic name (brand rows summed), plus claim growth year over year."""
    spend: Counter = Counter()
    claims: dict[int, Counter] = {year: Counter(), year - 1: Counter()}
    reported: dict[int, set] = {year: set(), year - 1: set()}
    for r in rows:
        if r.get('Mftr_Name') != 'Overall':
            raise ValueError('spending rows must be the Overall manufacturer rows')
        name = (r.get('Gnrc_Name') or '').strip()
        if not name:
            raise ValueError('empty generic name in spending data')
        if SUPPLIES.search(name):
            continue
        spend[name] += cents(r.get(f'Tot_Spndng_{year}'))
        for y in claims:
            if r.get(f'Tot_Clms_{y}') not in (None, ''):
                claims[y][name] += count(r[f'Tot_Clms_{y}'])
                reported[y].add(name)
    by_spend = sorted((n for n in spend if spend[n]), key=lambda n: (-spend[n], n))[:limit]
    growing = [n for n in reported[year] & reported[year - 1] if claims[year - 1][n] >= GROWTH_FLOOR]
    from fractions import Fraction
    by_growth = sorted(growing, key=lambda n: (-Fraction(claims[year][n], claims[year - 1][n]), n))[:limit]
    return {
        'year': year, 'growthFloorPriorYearClaims': GROWTH_FLOOR,
        'bySpend': [{'rank': i + 1, 'drug': n, 'spending': round(spend[n] / 100), f'claims{year}': claims[year][n]}
                    for i, n in enumerate(by_spend)],
        'byClaimGrowth': [{'rank': i + 1, 'drug': n, f'claims{year - 1}': claims[year - 1][n], f'claims{year}': claims[year][n],
                           'growthPercent': float(round(Decimal(claims[year][n] - claims[year - 1][n]) * 100 / claims[year - 1][n], 1))}
                          for i, n in enumerate(by_growth)],
    }


PA_REQUESTS = 'Codes with the highest total number of prior authorization requests'
DENIAL_FLOOR = 250  # requests across carriers before a denial rate is ranked


def pa_key(name: str, brands: str) -> str:
    """Brand names decide between, e.g., diabetes and weight-management semaglutide."""
    return re.sub(r'\s+', ' ', f'{name.strip()} | {brands.strip()}'.lower())


def aggregate_wa_pa(text: str, drug_map: dict[str, str | None], limit: int = 25) -> dict:
    """WA OIC fully insured carriers: prescription-drug rows from the most-requested category.

    Each carrier reports only its own top codes, so totals are floors. drug_map is the reviewed
    source-name -> generic table; an unreviewed name fails the extract instead of being dropped.
    """
    rows = [r for r in csv.DictReader(io.StringIO(text.lstrip('﻿')))
            if r['service_category'] == 'Prescription Drugs' and r['request'].startswith(PA_REQUESTS)]
    if not rows:
        raise ValueError('no prescription-drug rows in WA PA data')
    year = max(int(r['year']) for r in rows)
    requests: Counter = Counter()
    approved: dict[str, Decimal] = defaultdict(Decimal)
    carriers: dict[str, set] = defaultdict(set)
    sources: dict[str, set] = defaultdict(set)
    missing = set()
    for r in rows:
        if int(r['year']) != year:
            continue
        key = pa_key(r['drug_name'], r['drug_brand_names'])
        if key not in drug_map:
            missing.add(key)
            continue
        generic = drug_map[key]
        if generic is None:  # reviewed as a device or an unidentifiable entry
            continue
        n = count(r['number_of_requests_per_code'])
        rate = Decimal(r['approval_rate'])
        if not 0 <= rate <= 1:
            raise ValueError(f'invalid approval rate {rate}')
        requests[generic] += n
        approved[generic] += n * rate
        carriers[generic].add(r['carrier'])
        sources[generic].add(r['drug_name'].strip())
    if missing:
        raise ValueError(f'WA PA drug names need review in wa-pa-drug-map.json: {sorted(missing)}')
    def entry(i: int, n: str) -> dict:
        approvals = int(approved[n].to_integral_value())
        return {'rank': i + 1, 'drug': n, 'requests': requests[n], 'approvedEstimate': approvals,
                'denialRatePercent': float(round(Decimal(requests[n] - approvals) * 100 / requests[n], 1)),
                'carriers': len(carriers[n]), 'sourceNames': sorted(sources[n])}
    by_requests = sorted(requests, key=lambda n: (-requests[n], n))[:limit]
    eligible = [n for n in requests if requests[n] >= DENIAL_FLOOR]
    by_denial = sorted(eligible, key=lambda n: (approved[n] / requests[n], -requests[n], n))[:limit]
    return {'year': year, 'scope': 'Washington State fully insured commercial carriers only (WA OIC); not national',
            'denialRateFloorRequests': DENIAL_FLOOR,
            'byRequests': [entry(i, n) for i, n in enumerate(by_requests)],
            'byDenialRate': [entry(i, n) for i, n in enumerate(by_denial)]}


def median(values: list[Decimal]) -> Decimal:
    ordered = sorted(values)
    mid = len(ordered) // 2
    return ordered[mid] if len(ordered) % 2 else (ordered[mid - 1] + ordered[mid]) / 2


def aggregate_brfss(rows: list[dict], conditions: dict[str, dict]) -> dict:
    """Newest two survey years per condition; national median over the 50 states + DC."""
    values: dict[str, dict[int, dict[str, Decimal]]] = defaultdict(lambda: defaultdict(dict))
    for r in rows:
        if r['locationabbr'] not in STATES or r.get('data_value') in (None, ''):
            continue
        q = r['questionid']
        if q not in conditions or conditions[q]['responseid'] != r['responseid']:
            raise ValueError(f'BRFSS question {q}/{r["responseid"]} has no reviewed condition mapping')
        values[q][int(r['year'])][r['locationabbr']] = Decimal(r['data_value'])
    if set(values) != set(conditions):
        raise ValueError(f'BRFSS conditions without data: {sorted(set(conditions) - set(values))}')
    summary, states = {}, defaultdict(list)
    for q, meta in sorted(conditions.items(), key=lambda x: x[1]['condition']):
        years = sorted(values[q])[-2:]
        if len(years) != 2:
            raise ValueError(f'{q}: fewer than two survey years')
        previous, latest = years
        medians = {y: median(list(values[q][y].values())) for y in years}
        summary[meta['condition']] = {'questionId': q, 'latestYear': latest, 'previousYear': previous,
                                      'nationalMedian': float(round(medians[latest], 1)),
                                      'previousNationalMedian': float(round(medians[previous], 1)),
                                      'statesReported': len(values[q][latest]), 'topics': meta['topics']}
        for st in STATES:
            now, before = values[q][latest].get(st), values[q][previous].get(st)
            states[st].append({
                'condition': meta['condition'], 'latestYear': latest,
                'prevalence': None if now is None else float(round(now, 1)),
                'vsNationalMedian': None if now is None else float(round(now - medians[latest], 1)) + 0.0,  # no -0.0
                'previousYear': previous, 'previousPrevalence': None if before is None else float(round(before, 1)),
                'change': None if now is None or before is None else float(round(now - before, 1)) + 0.0,
                'topics': meta['topics']})
    for st in states:  # highest above the national median first; missing values last
        states[st].sort(key=lambda c: (c['vsNationalMedian'] is None, -(c['vsNationalMedian'] or 0), c['condition']))
    return {'conditions': summary, 'states': dict(sorted(states.items()))}


def extract_signals(check_only: bool) -> None:
    manifest = load(SIGNAL_MANIFEST)
    raw = {}
    for name, url in SIGNAL_SOURCES.items():
        if manifest[name]['url'] != url:
            raise ValueError(f'{name}: unexpected source URL')
        data = (SIGNAL_CACHE / name).read_bytes()
        if sha(data) != manifest[name]['sha256'] or len(data) != manifest[name]['bytes']:
            raise ValueError(f'{name}: does not match pinned source; run fetch --refresh and review drift')
        raw[name] = data
    directory = ndc_directory(raw['fda-ndctext.zip'])
    medicaid = aggregate_sdud(json.loads(raw['sdud-2025-by-product.json']), directory)
    spending = {key: aggregate_spending(json.loads(raw[f'cms-{key.lower()}-spending-dy2024.json']), year)
                for key, (_, year) in CMS_SPENDING.items()}
    pa = aggregate_wa_pa(raw['wa-oic-pa-fysr-7kwx.csv'].decode('utf-8'), load(DATA / 'wa-pa-drug-map.json')['map'])
    conditions = aggregate_brfss(json.loads(raw['cdc-brfss-age-adjusted.json']), load(DATA / 'condition-topics.json')['conditions'])
    if len(medicaid['states']) != len(STATES) or len(conditions['states']) != len(STATES) or len(pa['byRequests']) < 10:
        raise ValueError('unexpectedly incomplete signal extraction')
    result = {'version': 1, 'sourceHashes': {n: e['sha256'] for n, e in sorted(manifest.items())},
              'medicaid': medicaid, 'spending': spending, 'paBurden': pa, 'conditions': conditions}
    write_or_check(DATA / 'signals.json', encoded(result), check_only)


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
    parser.add_argument('--only', choices=['all', 'core', 'signals'], default='all',
                        help='core = MEPS/Part D/Orange Book; signals = Medicaid, spending, PA burden, BRFSS')
    parser.add_argument('--refresh', action='store_true', help='signals: re-download cached files to detect drift')
    args = parser.parse_args()
    if args.command == 'fetch':
        if not args.captured_at:
            parser.error('fetch requires --captured-at=YYYY-MM-DD (actual retrieval date)')
        if args.only in ('all', 'core'):
            fetch_sources(args.captured_at, args.accept_source_change)
        if args.only in ('all', 'signals'):
            fetch_signals(args.captured_at, args.accept_source_change, args.refresh)
    else:
        if args.only in ('all', 'core'):
            extract(args.check)
        if args.only in ('all', 'signals'):
            extract_signals(args.check)
