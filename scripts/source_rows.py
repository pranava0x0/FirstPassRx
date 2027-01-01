#!/usr/bin/env python3
"""Extract table rows from a formulary source document (PDF or MassHealth Drug List HTML).

    python3 scripts/source_rows.py <url-or-path> [<url-or-path> ...] [--out-dir data-gathering/rows] [--refresh]

Writes <out-dir>/<sha256>.json (rows) and <out-dir>/index.json ({url: {sha256, fetched_at, rows, layout}}).
Raw bytes are cached under <out-dir>/raw/<sha256>.<ext>; a re-run reuses them (no download) and reuses the
rows file too unless the code that produced it changed (see reader_signatures) or --refresh is given.
--signatures prints the current signature of every reader.
Layouts are documented in docs/runbooks/data-audit.md ("Adding a document layout").
"""
from __future__ import annotations

import argparse
import ast
import hashlib
import html
import json
import logging
import re
import site
import subprocess
import sys
import time
from html.parser import HTMLParser
from importlib import metadata
from pathlib import Path
from typing import Any, Callable, Optional
from urllib.parse import parse_qs, urlsplit

sys.path.insert(0, site.getusersitepackages())

LOG = logging.getLogger("source_rows")
USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/124.0 Safari/537.36"
)
REPO_ROOT = Path(__file__).resolve().parent.parent
SCRIPT_SOURCE = Path(__file__).read_text(encoding="utf-8")  # as loaded: an edit mid-run cannot restamp rows
DEFAULT_OUT = "data-gathering/rows"
FLAG_RE = re.compile(r"(?<![A-Za-z])(PA|ST|QL|SP|AL|AGE|OTC|HCD|MC|NF|DL|LA|HD|LD|MB)(?![A-Za-z])")
FORMULARYNAV_JSON = {
    "https://fm.formularynavigator.com/FBO/111/Aetna_Better_Health_of_Virginia.json": "Aetna_Better_Health_of_Virginia",
    "https://fm.formularynavigator.com/FBO/4/VA%20Anthem%20Common%20Core%20Formulary.json": "VA Anthem Cardinal Care Formulary",
}
# Exports known to file one NDC twice with different coverage. Both readings are kept and marked
# for review; every other export is still refused.
FORMULARYNAV_CONTRADICTORY = {"https://fm.formularynavigator.com/FBO/111/Aetna_Better_Health_of_Virginia.json"}
MAX_CONTRADICTORY_NDCS = 10


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def norm_space(s: str) -> str:
    return re.sub(r"\s+", " ", s.replace("\xa0", " ")).strip()


def extract_flags(text: str) -> list[str]:
    seen: list[str] = []
    for m in FLAG_RE.finditer(text):
        if m.group(1) not in seen:
            seen.append(m.group(1))
    return seen


# ---------------------------------------------------------------- fetch

_MANIFEST: Optional[dict[str, str]] = None


def archived_bytes(url: str) -> Optional[bytes]:
    """Bytes of the edition the records were built from (sources/manifest.json), if archived.

    The audit checks records against what they cite, so the archived copy wins over a live fetch;
    pass --live to compare against the current edition instead (a reissue shows up as a new sha256).
    """
    global _MANIFEST
    if _MANIFEST is None:
        _MANIFEST = {}
        mf = REPO_ROOT / "sources/manifest.json"
        if not mf.exists():
            LOG.warning("no %s: every source will be fetched live", mf)
        else:
            # A URL can have several entries (one per archived edition); the newest one is the
            # edition the current records cite.
            newest: dict[str, tuple[str, str]] = {}
            for e in json.loads(mf.read_text()).get("entries", {}).values():
                if not (e.get("ok") and e.get("saved_path")):
                    continue
                stamp = e.get("last_verified") or e.get("first_archived") or ""
                if e["url"] not in newest or stamp > newest[e["url"]][0]:
                    newest[e["url"]] = (stamp, e["saved_path"])
            _MANIFEST = {u: sp for u, (_t, sp) in newest.items()}
    sp = _MANIFEST.get(url)
    if sp and (REPO_ROOT / sp).exists():
        return (REPO_ROOT / sp).read_bytes()
    return None


def fetch(url: str, out_dir: Path, refresh: bool, index: dict[str, Any], live: bool = False) -> tuple[Path, str, str]:
    """Return (raw_path, sha256, fetched_at). Archived source bytes first, then the network."""
    raw_dir = out_dir / "raw"
    raw_dir.mkdir(parents=True, exist_ok=True)
    entry = index.get(url)
    archived = None if live else archived_bytes(url)
    if archived is None and entry and not refresh and not live:
        for cand in raw_dir.glob(entry["sha256"] + ".*"):
            LOG.info("cache hit bytes %s", url)
            return cand, entry["sha256"], entry["fetched_at"]
    if archived is not None:
        data = archived
        LOG.info("archive hit %s", url)
    elif re.match(r"^https?://", url):
        tmp = raw_dir / ".download.tmp"
        cmd = ["curl", "-4", "-sSL", "--max-time", "240", "-A", USER_AGENT, "-w", "%{http_code}", "-o", str(tmp), url]
        res = subprocess.run(cmd, capture_output=True, text=True)
        status = res.stdout.strip()
        if res.returncode != 0 or status != "200":
            raise RuntimeError(f"fetch failed ({status or res.returncode}): {url} {res.stderr.strip()}")
        data = tmp.read_bytes()
        tmp.unlink()
    else:
        data = Path(url).read_bytes()
    sha = sha256_bytes(data)
    ext = "pdf" if data[:5] == b"%PDF-" else ("html" if b"<html" in data[:4096].lower() or b"<!doctype" in data[:200].lower() else "bin")
    path = raw_dir / f"{sha}.{ext}"
    if not path.exists():
        path.write_bytes(data)
    # A reparse of the same bytes is not a new source capture, including --refresh / --live.
    fetched_at = entry.get("fetched_at") if entry and entry.get("sha256") == sha else None
    return path, sha, fetched_at or time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


# ---------------------------------------------------------------- PDF

class PageScan:
    """Text spans (y, x, text) plus horizontal separators (rules and rectangle edges), page coords."""

    def __init__(self) -> None:
        self.spans: list[tuple[float, float, str]] = []
        self.seps: list[float] = []
        # (y, x, text) per text-showing run with the PDF's own column gaps kept as runs of spaces.
        # Needed because the plain text visitor glues "drug  tier  notes" on one baseline into one
        # string, losing the column boundaries.
        self.groups: list[tuple[float, float, str]] = []


def scan_page(page: Any) -> PageScan:
    ps = PageScan()
    state: dict[str, Any] = {"m": None}

    def on_text(t: str, cm: Any, tm: Any, fd: Any, fs: Any) -> None:
        if not t.strip():
            return
        x = tm[4] * cm[0] + tm[5] * cm[2] + cm[4]
        y = tm[4] * cm[1] + tm[5] * cm[3] + cm[5]
        ps.spans.append((y, x, t))

    def xf(cm: Any, x: float, y: float) -> tuple[float, float]:
        return cm[0] * x + cm[2] * y + cm[4], cm[1] * x + cm[3] * y + cm[5]

    def on_op(op: bytes, args: Any, cm: Any, tm: Any) -> None:
        try:
            if op == b"m" and len(args) >= 2:
                state["m"] = xf(cm, float(args[0]), float(args[1]))
            elif op == b"l" and len(args) >= 2 and state["m"]:
                x2, y2 = xf(cm, float(args[0]), float(args[1]))
                x1, y1 = state["m"]
                if abs(y1 - y2) < 0.5 and abs(x2 - x1) > 40:
                    ps.seps.append((y1 + y2) / 2)
                state["m"] = (x2, y2)
            elif op == b"re" and len(args) >= 4:
                x, y, w, h = (float(a) for a in args[:4])
                (xa, ya), (xb, yb) = xf(cm, x, y), xf(cm, x + w, y + h)
                if abs(xb - xa) > 40 and 6 < abs(yb - ya) < 400:
                    ps.seps.extend([ya, yb])
        except (TypeError, ValueError):
            LOG.debug("bad operand for %r", op)

    page.extract_text(visitor_text=on_text, visitor_operand_before=on_op)
    ps.seps = dedupe_sorted(ps.seps)
    ps.groups = layout_groups(page, ps)
    return ps


def layout_groups(page: Any, ps: PageScan) -> list[tuple[float, float, str]]:
    """Per-run (y, abs_x, text) from pypdf's layout-mode internals (pinned: pypdf 6.x; see docs)."""
    from pypdf.generic import ContentStream  # type: ignore
    from pypdf._text_extraction import _layout_mode as lm  # type: ignore

    fonts = page._layout_mode_fonts()
    ops = iter(ContentStream(page["/Contents"].get_object(), page.pdf, "bytes").operations)
    bts = lm.text_show_operations(ops, fonts)
    if not bts:
        return []
    # text_show_operations left-aligns x (subtracts the page's min x); restore it from the min visitor x.
    shift = min(x for _y, x, _t in ps.spans) - min(b["tx"] for b in bts) if ps.spans else 0.0
    return [(b["ty"], b["tx"] + shift, b["text"]) for b in bts if b["text"].strip()]


def dedupe_sorted(vals: list[float], tol: float = 1.0) -> list[float]:
    out: list[float] = []
    for v in sorted(vals, reverse=True):
        if not out or abs(out[-1] - v) > tol:
            out.append(v)
    return out


def detect_layout(ps: PageScan) -> Optional[tuple[str, float]]:
    """Return (layout, header_y) from header words, or None for non-table pages."""
    for y, _x, t in ps.spans:
        s = norm_space(t)
        if re.match(r"^DRUG NAME TIER LIMITATIONS", s, re.I) and s.isupper():
            return "optum", y
        if s.startswith("Drug Reference Status Notes"):
            return "mgb", y
    names = {norm_space(t): (y, x) for y, x, t in ps.spans}
    if "Drug Tier" in names and "Requirements/Limits" in names:
        return "bcbs", names["Drug Tier"][0]
    return None


def groups_by_row(ps: PageScan, header_y: float) -> list[list[tuple[float, float, str]]]:
    """Group layout runs into table rows using separator intervals below the header.

    Side cells are vertically centred against multi-line drug cells, so y-nearest guessing is
    unreliable; only rules / rectangle edges are trusted as row boundaries.
    """
    below = [s for s in ps.seps if s < header_y - 2]
    rows = []
    for hi, lo in zip(below, below[1:]):
        if hi - lo < 4:
            continue
        inside = [g for g in ps.groups if lo - 0.5 <= g[0] < hi + 0.5 and g[0] < header_y - 2]
        if inside:
            rows.append(inside)
    return rows


TIER_CELL_RE = re.compile(r"^(?:[1-6]|\$0|MD)$")
MGB_STATUS_INLINE_RE = re.compile(r"(?<!\S)(?:Tier [1-9]|\$0|MC|NF)(?!\S)")
MGB_STATUS_CELL_RE = re.compile(r"^(?:Tier [1-9]|MC|NF|Non-Formulary|Excluded|\$0)$")


def parse_row_groups(groups: list[tuple[float, float, str]], status_re: re.Pattern, right_min: float,
                     status_zone: Optional[tuple[float, float]], keep_ref: bool,
                     status_inline: Optional[re.Pattern] = None) -> dict[str, Any]:
    """Split one row's runs into drug / reference / status(tier) / notes.

    A run's cells are separated by 3+ spaces (the PDF's own column gaps). Runs starting left of
    `right_min` carry a drug piece first; the first cell matching `status_re` (in a left run, or a
    run inside `status_zone`) is the tier/status; everything after it is notes.
    """
    drug: list[str] = []
    ref: list[str] = []
    notes: list[str] = []
    status: Optional[str] = None
    for ty, tx, text in sorted(groups, key=lambda g: (-round(g[0]), g[1])):
        cells = [c.strip() for c in re.split(r"\s{3,}", text.strip()) if c.strip()]
        if not cells:
            continue
        left = tx < right_min
        start = 0
        if left:
            drug.append(cells[0])
            start = 1
        # MGB: the reference (brand) cell can sit in a run of its own, before the status cell
        pre_ref = 0
        if keep_ref and status is None and not left and status_inline is not None:
            for ci, c in enumerate(cells):
                if status_re.match(c) or status_inline.search(c):
                    pre_ref = ci
                    break
        for ci, c in enumerate(cells[start:], start=start):
            if ci < pre_ref:
                ref.append(c)
                continue
            zone_ok = left or status_zone is None or status_zone[0] <= tx < status_zone[1]
            m_in = status_inline.search(c) if (status_inline and status is None) else None
            if status is None and zone_ok and (left or ci == 0) and status_re.match(c):
                status = c
            elif m_in:
                # status glued to a long reference cell (gap < 3 spaces): "Wellbutrin SR Tier 1"
                before, after = c[:m_in.start()].strip(), c[m_in.end():].strip()
                if before:
                    ref.append(before)
                status = m_in.group(0)
                if after:
                    notes.append(after)
            elif status is None and left and keep_ref:
                ref.append(c)
            else:
                notes.append(c)
    return {"drug": norm_space(" ".join(drug)), "reference": norm_space(" ".join(ref)) or None,
            "status": status, "notes": norm_space(" ".join(notes))}


def parse_row(groups: list[tuple[float, float, str]], layout: str) -> dict[str, Any]:
    if layout == "optum":
        r = parse_row_groups(groups, TIER_CELL_RE, 100, (305, 384), keep_ref=False)
    else:
        r = parse_row_groups(groups, MGB_STATUS_CELL_RE, 100, (362, 460), keep_ref=True,
                             status_inline=MGB_STATUS_INLINE_RE)
    tier = r["status"]
    if tier and tier.startswith("Tier "):
        tier = tier[5:]
    out = {"drug": r["drug"], "tier": tier, "notes": r["notes"], "flags": extract_flags(r["notes"])}
    if r["reference"]:
        out["reference"] = r["reference"]
    return out


BCBS_LABEL_RE = re.compile(r"^(G\s*e\s*n\s*e\s*r\s*i\s*c|B\s*r\s*a\s*n\s*d)\s*d\s*r\s*u\s*g", re.I)


def parse_bcbs_page(ps: PageScan, header_y: float) -> list[dict[str, Any]]:
    hdr = {norm_space(t): x for y, x, t in ps.spans if abs(y - header_y) < 3}
    tier_lo = hdr.get("Drug Tier", 341) - 15
    req_lo = hdr.get("Requirements/Limits", 410) - 8
    body = sorted([s for s in ps.spans if 70 < s[0] < header_y - 3], key=lambda s: -s[0])
    rows: list[dict[str, Any]] = []
    cur: Optional[dict[str, Any]] = None
    section = ""
    for y, x, t in body:
        txt = norm_space(t)
        if BCBS_LABEL_RE.match(txt):
            cur = {"label": "generic" if re.match(r"^g", txt, re.I) else "brand", "y": y,
                   "drug": [], "tier": [], "req": [], "section": section}
            rows.append(cur)
            continue
        if x < 95:  # category heading (drug rows start at x=100); ends the current row
            section = txt
            cur = None
            continue
        if cur is None:
            continue
        if x >= req_lo:
            cur["req"].append(txt)
        elif x >= tier_lo:
            cur["tier"].append(txt)
        else:
            cur["drug"].append(txt)
    out = []
    for r in rows:
        notes = norm_space(" ".join(r["req"]))
        out.append({
            "drug": norm_space(" ".join(r["drug"])),
            "tier": norm_space(" ".join(r["tier"])) or None,
            "notes": notes,
            "flags": extract_flags(notes),
            "section": r["section"],
            "label": r["label"],
        })
    return out


# ---------------------------------------------------------------- generic layouts (any state)
#
# The layouts above are tuned to specific documents. The two below read pypdf's layout-mode text
# (character columns preserved) and cover the two shapes almost every other source takes:
#   pdlcols  Medicaid PDL with status columns: "PREFERRED | (PREFERRED WITH PA) | NON-PREFERRED".
#            The column a drug sits in is its status; non-preferred / with-PA columns carry PA
#            (on a binary Medicaid PDL being non-preferred is the PA trigger, see docs/lessons/sources-and-readers.md).
#   tiered   Commercial / Part D list: "Drug Name | Tier | Requirements" (often two side-by-side
#            halves). A wrapped drug name is closed by the line that carries its tier.
# Rows carry generic=True; audit-cells.mjs never lets a generic row alone produce FLAG_MISMATCH on
# a restriction it can't see (it degrades to AMBIGUOUS), but presence/absence and column status count.

SEG_RE = re.compile(r"\S+(?: \S+)*")  # runs separated by 2+ spaces
PDL_HDR_RE = re.compile(r"(NON[- ]?PREFERRED(?: AGENTS| DRUGS)?|PREFERRED WITH (?:PA|CLINICAL CRITERIA)|PREFERRED(?: AGENTS| DRUGS)?|PDL DRUG CATEGORY|DRUG CLASS|THERAPEUTIC CLASS|CATEGORY|CLASS)", re.I)
CONT_WORDS = {"drops", "suspension", "solution", "tablet", "tablets", "capsule", "capsules", "oil", "cream",
              "ointment", "gel", "vial", "injection", "inhaler", "spray", "patch", "kit", "powder", "packet",
              "er", "dr", "xr", "sr", "chewable", "oral", "otic", "syrup", "elixir", "pen", "lotion", "foam"}
TIER_TOKEN_RE = re.compile(r"^(?:Tier\s*([1-6])|([1-6])|(\$0)|(E|NF|NP|SP|PV|MB)|(Preferred|Non-?Preferred|Not Preferred))$", re.I)
TIER0_TOKEN_RE = re.compile(TIER_TOKEN_RE.pattern.replace("([1-6])|([1-6])", "([0-6])|([0-6])", 1), re.I)
INDEX_LEADER_RE = re.compile(r"(?:\. ?){4,}")  # dot leader of a back-of-book index
TIER_HDR_RE = re.compile(r"\b(Drug(?: Name)?|Medication(?: Name)?|Drug Tier|Tier|Requirements?(?:\s*(?:&|/|and)\s*Limits)?|Notes|Coverage Requirements and Limits|Limits)\b", re.I)


def _segments(line: str) -> list[tuple[int, str]]:
    return [(m.start(), m.group(0)) for m in SEG_RE.finditer(line.replace("\t", " "))]


def _pdl_header(line: str) -> Optional[list[tuple[int, str]]]:
    up = line.upper()
    if "PREFERRED" not in up or not re.search(r"NON[- ]?PREFERRED", up):
        return None
    segs = _segments(line)
    # a real column-header row is only header labels (prose that mentions "non-preferred" is not)
    if not segs or len(segs) > 6 or not all(PDL_HDR_RE.fullmatch(t.strip(" :*")) or t.upper() in {"PDL", "DRUGS", "AGENTS"} for _s, t in segs):
        return None
    cols = []
    for m in PDL_HDR_RE.finditer(line):
        lab = m.group(1).upper()
        kind = "nonpref" if lab.startswith("NON") else ("prefpa" if "WITH" in lab else ("pref" if lab.startswith("PREFERRED") else "class"))
        cols.append((m.start(), kind))
    return cols if sum(k != "class" for _s, k in cols) >= 2 else None


def _col_of(start: int, cols: list[tuple[int, str]]) -> str:
    """Column whose span holds `start`. Header labels are often centred over their column (TX, NC),
    so a column begins halfway between its label and the previous label, not at its label."""
    best = cols[0][1]
    for i in range(1, len(cols)):
        if start >= (cols[i - 1][0] + cols[i][0]) / 2:
            best = cols[i][1]
    return best


def _index_page(text: str) -> bool:
    """A back-of-book index: mostly dot leaders. Its columns are not a status, so it holds no rows."""
    lines = [line for line in text.splitlines() if line.strip()]
    leaders = sum(1 for line in lines if INDEX_LEADER_RE.search(line))
    return leaders >= 10 and leaders >= 0.4 * len(lines)


LIMITS_ONLY_RE = re.compile(r"(?:PA|ST|QL|SP|AL|GE|DX2RX)(?:;|$)")  # a wrapped limits line, not a class


def _wrapped_tail(row: str, line: str) -> bool:
    """Does `line` finish the listing `row` left open: a parenthesis, its "(generic for x)", or its
    "- Tier 1;" and limits?"""
    row, line = norm_space(row), norm_space(line)
    if row.count("(") > row.count(")") and line.count(")") > line.count("("):
        return True
    if re.match(r"\((?:generic|brand) for\b", line):
        return True
    return bool(re.search(r"(?:;|\bTier|\) -)$", row) and re.match(r"(?:PA|ST|QL|SP|AL|GE|DX2RX|Tier|[1-3];)(?:\b|(?<=;))", line))


def parse_pdlcols_page(text: str, cols: Optional[list[tuple[int, str]]]) -> tuple[list[dict[str, Any]], Optional[list[tuple[int, str]]]]:
    rows: list[dict[str, Any]] = []
    last: dict[str, dict[str, Any]] = {}
    section = ""
    for line in text.splitlines():
        hdr = _pdl_header(line)
        if hdr:
            cols, last = hdr, {}
            continue
        if not cols:
            continue
        for start, seg in _segments(line):
            kind = _col_of(start, cols)
            if kind == "class":
                section = seg if seg.isupper() or not section else f"{section} {seg}"
                continue
            if kind == "pref" and not any(k == "class" for _s, k in cols) and seg.isupper() and len(seg.split()) >= 2 and not re.search(r"\d", seg) \
                    and not LIMITS_ONLY_RE.match(seg):
                section, last = seg, {}  # an all-caps class heading in a PDL with no class column
                continue
            if re.match(r"(?:Non-)?Preferred Agents\b", seg):
                continue  # a column heading repeated inside a criteria table, not a product
            first = seg.split()[0].lower().strip(",.;()")
            prev = last.get(kind)
            # A wrapped "name (brand for x) - Tier 2; PA" listing: the line finishes the row above,
            # and its limits belong to that row.
            tail = prev is not None and _wrapped_tail(prev["drug"], seg)
            if prev is not None and (tail or first in CONT_WORDS or re.match(r"^[\d(.%/]", seg)):
                prev["drug"] = norm_space(prev["drug"] + " " + seg)
                prev["raw"] = norm_space(prev["raw"].split(" | ")[0] + " " + seg) + " | " + prev["notes"]
                if tail:
                    prev["flags"] += [f for f in extract_flags(seg) if f not in prev["flags"]]
                continue
            status = {"pref": "Preferred", "prefpa": "Preferred with PA", "nonpref": "Non-preferred"}[kind]
            flags = extract_flags(seg)
            if kind != "pref" and "PA" not in flags:
                flags = ["PA"] + flags
            row = {"drug": seg, "tier": None, "notes": status, "flags": flags, "section": section,
                   "status": status, "generic": True, "raw": f"{seg} | {status}"}
            rows.append(row)
            last[kind] = row
    return rows, cols


def _tier_header(line: str) -> Optional[list[int]]:
    """Return the char starts of each 'Drug' column (1 or 2 halves) when the line is a tiered header."""
    if not re.search(r"\bTier\b", line, re.I):
        return None
    drug = [m.start() for m in re.finditer(r"\b(?:(?:Drug Name|Drug|Medication Name|Medication)\b(?!\s*Tier)|Product Description\b)", line, re.I)]
    if not drug:
        return None
    if not TIER_HDR_RE.search(line):
        return None
    return drug[:2]


LOWER_ROW_RE = re.compile(r"\s*[a-z][a-z-]+\s.*\S\s{2,}[1-6]\b")


def _title_heading(txt: str) -> bool:
    """'Histamine2 (H2) Receptor Antagonists': every word capitalised, some lower case, no strength."""
    words = re.findall(r"[A-Za-z][A-Za-z0-9'-]*", txt)
    return bool(words) and all(w[0].isupper() for w in words) and any(c.islower() for c in txt) \
        and not re.search(r"\d\s*(?:mg|mcg|ml|g|%|units?)\b", txt, re.I)


# a dose in an untiered all-caps line marks wrapped product text, not a class heading
CAPS_DOSE_RE = re.compile(r"\d(?:[\d.,]*)\s*(?:MG|MCG|ML|GM|G|MEQ|MMOL|UNITS?|%)(?![A-Z])")
CAPS_CONT_RE = re.compile(r"^(?:\d|\(|(?:MG|MCG|ML|GM|UNITS?)\b)")


def parse_tiered_page(text: str, halves: Optional[list[int]]) -> tuple[list[dict[str, Any]], Optional[list[int]]]:
    rows: list[dict[str, Any]] = []
    lines = text.splitlines()
    for line in lines:
        h = _tier_header(line)
        if h:
            halves = h
            break
    if not halves:
        return rows, halves
    # Excellus's "Product Description | Tier" lists print class headings as untiered all-caps lines;
    # other tiered sources wrap all-caps brand names the same way, so only this header gets the rule.
    caps_sections = any(_tier_header(l) and re.search(r"\bProduct Description\b", l, re.I) for l in lines)
    # the same lists put "covered in full" contraceptives on tier 0
    tier_re = TIER0_TOKEN_RE if caps_sections else TIER_TOKEN_RE
    # FormularyNavigator lists print generics in lower case and brands in capitals, so a Title Case
    # line with no tier ("Proton Pump Inhibitors") is a class heading, not the start of a drug name.
    lower_generics = not caps_sections and any(LOWER_ROW_RE.match(l) for l in lines)
    bounds = [(halves[i] - 2 if i else 0, halves[i + 1] - 2 if i + 1 < len(halves) else 10**6) for i in range(len(halves))]
    for lo, hi in bounds:
        acc: list[str] = []
        section = ""
        last: Optional[dict[str, Any]] = None
        for line in lines:
            if _tier_header(line):
                acc = []
                continue
            part = line.replace("\t", " ")[lo:hi]
            segs = _segments(part)
            if not segs:
                continue
            tier_i = next((i for i, (_s, t) in enumerate(segs) if i > 0 and tier_re.match(t)), None)
            if tier_i is None:
                txt = " ".join(t for _s, t in segs)
                if txt.startswith("*") or (txt.isupper() and txt.endswith("*")):
                    section, acc = txt.strip("* "), []
                elif caps_sections and txt.isupper() and CAPS_DOSE_RE.search(txt):
                    # an all-caps product name wrapped around its tier line ("XPOVIO ORAL TABLET 100
                    # MG/WEEK ..."): a line opening on a number or unit finishes the row above it
                    if not acc and last is not None and CAPS_CONT_RE.match(txt):
                        last["drug"] = norm_space(f"{last['drug']} {txt}")
                        last["raw"] = norm_space(f"{last['drug']} | tier {last['tier']} | {last['notes']}")
                    else:
                        acc.append(txt)
                elif (caps_sections and txt.isupper()) or (lower_generics and _title_heading(txt)):
                    # a wrapped heading continues the heading above it
                    section = f"{section} {txt}" if acc == ["\0"] else txt
                    acc = ["\0"]
                else:
                    acc.append(txt)
                continue
            drug = norm_space(" ".join([a for a in acc if a != "\0"] + [t for _s, t in segs[:tier_i]]))
            acc = []
            m = tier_re.match(segs[tier_i][1])
            tier = m.group(1) or m.group(2) or (m.group(3) and "$0") or (m.group(4) or m.group(5) or "").title()
            notes = norm_space(" ".join(t for _s, t in segs[tier_i + 1:]))
            # glued two-column runs and index pages ("OLUMIANT . . . . 42", "doxycycline tab 100 mg ....... 3")
            # are not rows: the number after the dot leader is a page, not a tier
            # Excellus prints every strength of a wrapped product in its name (XPOVIO runs past 170 characters)
            if not drug or len(drug) > (240 if caps_sections else 110) or INDEX_LEADER_RE.search(drug) \
                    or INDEX_LEADER_RE.search(notes):
                last = None
                continue
            flags = extract_flags(notes)
            # a commercial "non-preferred" tier is a cost tier, not a PA (docs/lessons/gathering.md, BCBS IL note): no flag added
            last = {"drug": drug, "tier": tier, "notes": notes, "flags": flags, "section": section,
                    "generic": True, "raw": norm_space(f"{drug} | tier {tier} | {notes}")}
            rows.append(last)
    return rows, halves


def parse_carefirst_words(words: list[tuple], boundaries: list[float], numeric_tiers: bool = False,
                          column_edges: Optional[tuple[float, float]] = None,
                          preferred_tiers: bool = False) -> list[dict[str, Any]]:
    """CareFirst's three-column ruled table; coordinates use a top-left origin.

    Only an explicit header starts a table. Rules close whole rows, preserving wrapped
    cells regardless of vertical alignment. Indexes and footer legends have no tier cell.
    """
    header = next((w for w in words if w[4] == "Requirements/Limits"), None)
    if header is None:
        return []
    hy = header[1]
    same_line = sorted([w for w in words if abs(w[1] - hy) < 2], key=lambda w: w[0])
    if " ".join(w[4] for w in same_line) != "Drug Name Drug Tier Requirements/Limits":
        return []
    tier_x = same_line[2][0]
    notes_x = header[0]
    if column_edges is not None:
        tier_x, notes_x = column_edges
    edges = sorted(set(round(y, 1) for y in boundaries if y >= header[3] - 1))
    rows: list[dict[str, Any]] = []
    section = ""
    for lo, hi in zip(edges, edges[1:]):
        cells: list[list[tuple]] = [[], [], []]
        for w in words:
            center = (w[1] + w[3]) / 2
            if lo < center < hi:
                cells[0 if w[0] < tier_x else 1 if w[0] < notes_x else 2].append(w)
        text = [norm_space(" ".join(w[4] for w in sorted(cell, key=lambda w: (round(w[1], 1), w[0])))) for cell in cells]
        drug, tier_text, notes = text
        pattern = r"(Preferred(?:-PA)?)" if preferred_tiers else r"([1-6])" if numeric_tiers else r"Tier\s+([0-6])|M"
        match = re.fullmatch(pattern, tier_text)
        if not match:
            if drug and not tier_text and not notes and drug.isupper():
                section = drug
            continue
        if not drug or INDEX_LEADER_RE.search(drug):
            continue
        tier = match.group(1) or "M"
        flags = extract_flags(notes)
        if preferred_tiers and tier == "Preferred-PA" and "PA" not in flags:
            flags.insert(0, "PA")
        rows.append({"drug": drug, "tier": tier, "notes": notes, "flags": flags,
                     "section": section, "generic": drug[:1].islower() if preferred_tiers else True,
                     "raw": norm_space(f"{drug} | tier {tier} | {notes}")})
    return rows


def extract_carefirst_page(page: Any) -> list[dict[str, Any]]:
    boundaries: list[float] = []
    for drawing in page.get_drawings():
        for item in drawing["items"]:
            if item[0] == "l" and abs(item[1].y - item[2].y) < 1 and abs(item[1].x - item[2].x) > 400:
                boundaries.append(item[1].y)
    return parse_carefirst_words(page.get_text("words"), boundaries)


def extract_countycare_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Literal statuses in the two pinned CountyCare editions, bounded by physical tier cells."""
    import fitz  # type: ignore
    rows: list[dict[str, Any]] = []
    layout = "countycare-mupdf"
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            words = page.get_text("words")
            header = next((w for w in words if w[4] == "Requirements/Limits" and w[1] < 100), None)
            if header is None:
                stats["skipped_pages"].append(pn)
                continue
            line = sorted([w for w in words if abs(w[1] - header[1]) < 2], key=lambda w: w[0])
            if " ".join(w[4] for w in line) != "Drug Name Drug Tier Requirements/Limits":
                raise ValueError(f"Unrecognized CountyCare header on page {pn}")
            tier_x, notes_x = line[2][0], header[0]
            bands = {(round(item[1].y0, 1), round(item[1].y1, 1))
                     for drawing in page.get_drawings() for item in drawing["items"]
                     if item[0] == "re" and abs(item[1].x0 - tier_x) < 1 and abs(item[1].x1 - notes_x) < 1
                     and item[1].y0 > header[3] and item[1].height > 5}
            found: list[dict[str, Any]] = []
            for lo, hi in sorted(bands):
                cell = parse_carefirst_words(words, [lo, hi], column_edges=(tier_x, notes_x), preferred_tiers=True)
                if len(cell) != 1:
                    raise ValueError(f"Unrecognized CountyCare tier cell on page {pn}, y={lo}")
                cell[0]["page"] = pn
                found.extend(cell)
            if not found:
                raise ValueError(f"Missing CountyCare tier cells on page {pn}")
            rows.extend(found)
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return rows, stats


def parse_uhc_lines(lines: list[tuple]) -> list[dict[str, Any]]:
    """UHC commercial two-half table; retain the explicit E and numeric tier cells."""
    headers = sorted([l for l in lines if l[4].strip() == "Drug Name" and l[1] < 80], key=lambda l: l[0])
    rows: list[dict[str, Any]] = []
    for i, header in enumerate(headers):
        start = header[0] - 1
        end = headers[i + 1][0] - 12 if i + 1 < len(headers) else 580
        tier_header = next((l for l in lines if start + 100 < l[0] < end and abs(l[1] - header[1]) < 2 and l[4].strip() == "Drug"), None)
        notes_header = next((l for l in lines if start + 100 < l[0] < end and abs(l[1] - header[1]) < 2 and l[4].strip() == "Requirements"), None)
        if tier_header is None or notes_header is None:
            continue
        tier_x, notes_x = tier_header[0] - 1, notes_header[0] - 1
        body = [l for l in lines if start < l[0] < end and header[1] + 22 < l[1] < 728]
        anchors = sorted([l for l in body if tier_x < l[0] < notes_x and re.fullmatch(r"[1-4E]", l[4].strip())], key=lambda l: l[1])
        sections = [l for l in body if l[0] < tier_x and l[5]]
        for n, anchor in enumerate(anchors):
            lo = anchor[1] - 2
            hi = anchors[n + 1][1] - 2 if n + 1 < len(anchors) else 728
            stop = min((l[1] for l in sections if lo < l[1] < hi), default=hi)
            row_lines = sorted([l for l in body if lo <= l[1] < stop and not l[5]], key=lambda l: (round(l[1], 1), l[0]))
            drug = norm_space(" ".join(l[4] for l in row_lines if l[0] < tier_x))
            notes = norm_space(" ".join(l[4] for l in row_lines if l[0] >= notes_x))
            previous = [l for l in sections if l[1] < lo]
            section = previous[-1][4].strip() if previous else ""
            tier = anchor[4].strip()
            if drug and not INDEX_LEADER_RE.search(drug):
                rows.append({"drug": drug, "tier": tier, "notes": notes, "flags": extract_flags(notes),
                             "section": section, "generic": True, "raw": norm_space(f"{drug} | tier {tier} | {notes}")})
    return rows


def parse_uhc_pdp_lines(lines: list[tuple], bands: list[tuple[float, float]]) -> list[dict[str, Any]]:
    """The pinned Maryland PDP's explicit four-column formulary, excluding appendices."""
    header = next((l for l in lines if l[4].strip() == "Drug name" and l[1] < 100), None)
    brand = next((l for l in lines if l[4].strip() == "Brand" and 350 < l[0] < 410 and l[1] < 100), None)
    tier_header = next((l for l in lines if l[4].strip() == "tier" and 400 < l[0] < 450 and l[1] < 100), None)
    coverage = next((l for l in lines if l[4].strip() == "Coverage rules" and l[0] > 450 and l[1] < 100), None)
    if not all([header, brand, tier_header, coverage]):
        return []
    start, generic_x, tier_x, notes_x = header[0] - 1, brand[0] - 2, tier_header[0] - 2, coverage[0] - 2
    body = [l for l in lines if start <= l[0] < 570 and header[1] + 25 < l[1] < 762]
    anchors = sorted([l for l in body if tier_x < l[0] < notes_x and re.fullmatch(r"[1-5]", l[4].strip())], key=lambda l: l[1])
    rows: list[dict[str, Any]] = []
    for n, anchor in enumerate(anchors):
        lo = anchor[1] - 2
        hi = anchors[n + 1][1] - 2 if n + 1 < len(anchors) else 762
        stop = min((top for top, _bottom in bands if lo < top < hi), default=hi)
        content = sorted([l for l in body if lo <= l[1] < stop], key=lambda l: (round(l[1], 1), l[0]))
        drug = norm_space(" ".join(l[4] for l in content if l[0] < generic_x))
        generic = norm_space(" ".join(l[4] for l in content if generic_x <= l[0] < tier_x))
        notes = norm_space(" ".join(l[4] for l in content if l[0] >= notes_x))
        if not drug or generic not in {"G", "B"} or INDEX_LEADER_RE.search(drug):
            continue
        previous = [(top, bottom) for top, bottom in bands if bottom <= lo]
        section = ""
        if previous:
            top, bottom = max(previous)
            section = norm_space(" ".join(l[4] for l in body if l[0] < generic_x and top <= l[1] < bottom))
        tier = anchor[4].strip()
        rows.append({"drug": drug, "tier": tier, "notes": notes, "flags": extract_flags(notes),
                     "section": section, "generic": generic == "G", "raw": norm_space(f"{drug} | tier {tier} | {notes}")})
    return rows


def extract_uhc_pdf(path: Path, part_d: bool = False) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # installed independent PDF reader
    rows: list[dict[str, Any]] = []
    layout = "uhc-md-pdp-mupdf" if part_d else "uhc-commercial-mupdf"
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            lines = [(*line["bbox"], "".join(s["text"] for s in line["spans"]),
                      any("Bold" in s["font"] for s in line["spans"]))
                     for block in page.get_text("dict")["blocks"] for line in block.get("lines", [])]
            if part_d:
                bands = [(d["rect"].y0, d["rect"].y1) for d in page.get_drawings()
                         if d.get("fill") is not None and d["rect"].width > 500 and d["rect"].height > 2]
                found = parse_uhc_pdp_lines(lines, bands)
            else:
                found = parse_uhc_lines(lines)
            if not found:
                stats["skipped_pages"].append(pn)
                continue
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
            for row in found:
                row["page"] = pn
            rows.extend(found)
    return rows, stats


def parse_kaiser_words(words: list[tuple], boundaries: list[float],
                       columns: list[float], california: bool = False) -> list[dict[str, Any]]:
    """Kaiser MAS ruled table: mixed cost tiers and MSD remain a single tier cell."""
    label = "Requirements/Limits" if california else "Restrictions/Limits"
    header = next((w for w in words if w[4] == label and (not california or w[1] < 100)), None)
    if header is None or len(columns) != 2:
        return []
    if california:
        titles = [ruled_cell_text([w for w in words if left <= w[0] < right and header[1]-16 < w[1] < header[1]+1])
                  for left, right in [(0, columns[0]), (columns[0], columns[1]), (columns[1], 600)]]
        if titles != ["Prescription Drug Name", "Drug Tier", "Coverage Requirements/Limits"]:
            return []
    else:
        line = sorted([w for w in words if abs(w[1] - header[1]) < 2], key=lambda w: w[0])
        if " ".join(w[4] for w in line) != "Name of drug Drug Tier Restrictions/Limits":
            return []
    edges = sorted(set(round(y, 1) for y in boundaries if y > header[1] + 3))
    rows: list[dict[str, Any]] = []
    section = ""
    for lo, hi in zip(edges, edges[1:]):
        cells: list[list[tuple]] = [[], [], []]
        for w in words:
            if lo < (w[1] + w[3]) / 2 < hi:
                cells[0 if w[0] < columns[0] else 1 if w[0] < columns[1] else 2].append(w)
        drug, tier, notes = [norm_space(" ".join(w[4] for w in sorted(cell, key=lambda w: (round(w[1], 1), w[0])))) for cell in cells]
        if not re.fullmatch(r"(?:[1-4]|MSD)(?:,\s*(?:[1-4]|MSD))*", tier):
            if california and tier:
                raise ValueError(f"Unexpected California Kaiser tier: {tier}")
            if drug and not tier and not notes:
                section = drug
            continue
        if drug and not INDEX_LEADER_RE.search(drug):
            rows.append({"drug": drug, "tier": tier, "notes": notes, "flags": extract_flags(notes),
                         "section": section, "generic": True, "raw": norm_space(f"{drug} | tier {tier} | {notes}")})
    return rows


def extract_kaiser_pdf(path: Path, california: bool = False) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # existing independent PDF reader
    rows: list[dict[str, Any]] = []
    layout = "kaiser-ca-mupdf" if california else "kaiser-mas-mupdf"
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            words = page.get_text("words")
            label = "Requirements/Limits" if california else "Restrictions/Limits"
            header = next((w for w in words if w[4] == label and (not california or w[1] < 100)), None)
            drawings = page.get_drawings()
            # Shaded class headings replace thin rules; both edges separate adjacent drugs.
            boundaries = [y for d in drawings if d["rect"].width > 440
                          for y in (d["rect"].y0, d["rect"].y1)]
            if california:
                boundaries = [(d["rect"].y0 + d["rect"].y1)/2 for d in drawings
                              if d["rect"].width > 290 and d["rect"].height < 1]
            columns = []
            if header:
                verticals = sorted(d["rect"].x0 for d in drawings if d["rect"].width < 1
                    and d["rect"].y0 < header[1] + 5 < d["rect"].y1 and 280 < d["rect"].x0 < 500)
                for x in verticals:
                    if not columns or x - columns[-1] > 2:
                        columns.append(x)
            found = parse_kaiser_words(words, boundaries, columns, california)
            if california and header and not found:
                raise ValueError(f"Unrecognized California Kaiser grid on page {pn}")
            if not found:
                stats["skipped_pages"].append(pn)
                continue
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
            for row in found:
                row["page"] = pn
            rows.extend(found)
    return rows, stats


def parse_dc_pdl_lines(lines: list[tuple], boundaries: list[float],
                       dividers: list[tuple[float, float, float]]) -> list[dict[str, Any]]:
    """Explicit two-column DC PDL tables; bullets start items, not arbitrary line breaks."""
    rows: list[dict[str, Any]] = []
    for header in [line for line in lines if norm_space(line[4]) == "Preferred"]:
        right = next((line for line in lines if abs(line[1] - header[1]) < 2
                      and norm_space(line[4]) == "Requires Prior Authorization"), None)
        if right is None:
            continue
        bottom = min((y for y in boundaries if y > max(header[3], right[3]) + 2), default=None)
        if bottom is None:
            continue
        columns = [x for x, top, end in dividers if header[2] < x < right[0]
                   and top <= (header[1] + header[3]) / 2 <= end]
        if not columns:
            continue
        split = columns[0]
        above = [line for line in lines if line[3] < header[1] and line[4].strip()]
        section = norm_space(max(above, key=lambda line: line[1])[4]) if above else ""
        for col in [0, 1]:
            previous: Optional[dict[str, Any]] = None
            for line in sorted(lines, key=lambda line: (round(line[1], 1), line[0])):
                if not (header[3] < (line[1] + line[3]) / 2 < bottom) or (line[0] >= split) != bool(col):
                    continue
                text = norm_space(line[4])
                if not text:
                    continue
                bullet = re.match(r"^[•]\s*(.*)", text)
                if bullet:
                    text = bullet.group(1)
                    previous = {"drug": text, "tier": None, "notes": "Preferred" if col == 0 else "PA required",
                                "flags": [] if col == 0 else ["PA"], "section": section, "generic": True}
                    rows.append(previous)
                elif previous is not None:
                    previous["drug"] = norm_space(previous["drug"] + " " + text)
    for row in rows:
        row["raw"] = norm_space(f"{row['drug']} | {row['notes']}")
    return [row for row in rows if row["drug"] and row["drug"].lower() != "none"]


def parse_amerihealth_words(words: list[tuple], boundaries: list[float],
                           columns: list[float]) -> list[dict[str, Any]]:
    header = next((w for w in words if w[4] == "Drug" and 100 < w[1] < 130), None)
    if header is None or len(columns) != 2:
        return []
    same_line = sorted([w for w in words if abs(w[1] - header[1]) < 2], key=lambda w: w[0])
    if " ".join(w[4] for w in same_line) != "Drug Tier Notes":
        return []
    edges = sorted(set(round(y, 1) for y in boundaries if y >= header[3] - 1))
    rows: list[dict[str, Any]] = []
    section = ""
    for lo, hi in zip(edges, edges[1:]):
        cells: list[list[tuple]] = [[], [], []]
        for w in words:
            if lo < (w[1] + w[3]) / 2 < hi:
                cells[0 if w[0] < columns[0] else 1 if w[0] < columns[1] else 2].append(w)
        drug, tier, notes = [norm_space(" ".join(w[4] for w in sorted(cell, key=lambda w: (round(w[1], 1), w[0])))) for cell in cells]
        if tier not in {"F", "NF", "CO"}:
            if drug and not tier and not notes:
                section = drug
            continue
        if not drug or INDEX_LEADER_RE.search(drug):
            continue
        flags = extract_flags(notes)
        if tier == "NF":
            flags = sorted(set([*flags, "PA"]))
            notes = norm_space(notes + "; NF: prior authorization required per legend")
        rows.append({"drug": drug, "tier": tier, "notes": notes, "flags": flags, "section": section,
                     "generic": True, "raw": norm_space(f"{drug} | {tier} | {notes}")})
    return rows


def extract_dc_pdf(path: Path, medicaid: bool) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # installed independent PDF reader
    rows: list[dict[str, Any]] = []
    layout = "dc-pdl-mupdf" if medicaid else "amerihealth-dc-mupdf"
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            drawings = page.get_drawings()
            boundaries = [(d["rect"].y0 + d["rect"].y1) / 2 for d in drawings
                          if d["rect"].width > (240 if medicaid else 120) and d["rect"].height < 1]
            if medicaid:
                lines = [(*line["bbox"], "".join(s["text"] for s in line["spans"]))
                         for block in page.get_text("dict")["blocks"] if "lines" in block for line in block["lines"]]
                dividers = [((d["rect"].x0 + d["rect"].x1) / 2, d["rect"].y0, d["rect"].y1)
                            for d in drawings if d["rect"].width < 1 and d["rect"].height > 10]
                found = parse_dc_pdl_lines(lines, boundaries, dividers)
            else:
                columns = sorted(set(round(d["rect"].x0, 1) for d in drawings if d["rect"].width < 1
                    and d["rect"].y0 < 115 < d["rect"].y1 and 100 < d["rect"].x0 < 500))
                found = parse_amerihealth_words(page.get_text("words"), boundaries, columns)
            if not found:
                stats["skipped_pages"].append(pn)
                continue
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
            for row in found:
                row["page"] = pn
            rows.extend(found)
    return rows, stats


def parse_sourcerx_words(words: list[tuple], verticals: list[tuple[float, float, float]]) -> list[dict[str, Any]]:
    """Source+Rx rotated headings, six narrow data columns, two independently ruled halves."""
    headers = sorted([w for w in words if w[4] == "Name" and w[1] < 200], key=lambda w: w[0])
    if len(headers) != 2:
        return []
    rows: list[dict[str, Any]] = []
    for index, header in enumerate(headers):
        left = header[0] - 30
        right = headers[index + 1][0] - 45 if index == 0 else max(w[2] for w in words) + 1
        hy = (header[1] + header[3]) / 2
        columns = sorted(set(round(x, 1) for x, top, bottom in verticals if header[2] < x < right and top < hy < bottom))
        # The rotated labels must explicitly identify the columns, not merely six rules.
        labels = {w[4] for w in words if header[2] < w[0] < right and w[1] < header[1]}
        if len(columns) != 6 or not {"Tier", "Authorization", "Therapy", "Dispensing", "Limits", "Preventive", "Distribution"} <= labels:
            continue
        edges = sorted(set(round(y, 1) for x, top, bottom in verticals if abs(x - columns[0]) < 1
                           for y in (top, bottom) if y >= header[3] - 1))
        section = ""
        for lo, hi in zip(edges, edges[1:]):
            cells: list[list[tuple]] = [[] for _ in range(7)]
            for w in words:
                if left <= w[0] < right and lo < (w[1] + w[3]) / 2 < hi:
                    column = sum(w[0] >= edge for edge in columns)
                    cells[column].append(w)
            texts = [norm_space(" ".join(w[4] for w in sorted(cell, key=lambda w: (round(w[1], 1), w[0])))) for cell in cells]
            drug, tier, *limits = texts
            if not re.fullmatch(r"[1-6]", tier):
                if drug and not any(texts[1:]):
                    section = drug
                continue
            if not drug or INDEX_LEADER_RE.search(drug):
                continue
            notes = []
            flags = []
            for label, text in zip(["PA", "ST", "QL", "ACA preventive", "Limited distribution"], limits):
                if not text:
                    continue
                notes.append(label if text == "•" else f"{label}: {text}")
                if label in {"PA", "ST", "QL"}:
                    flags.append(label)
            note = "; ".join(notes)
            rows.append({"drug": drug, "tier": tier, "notes": note, "flags": flags, "section": section,
                         "generic": True, "raw": norm_space(f"{drug} | tier {tier} | {note}")})
    return rows


def extract_sourcerx_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore
    rows: list[dict[str, Any]] = []
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {"sourcerx-mupdf": 0}}
        for pn, page in enumerate(document, start=1):
            verticals = [(item[1].x, min(item[1].y, item[2].y), max(item[1].y, item[2].y))
                         for drawing in page.get_drawings() for item in drawing["items"]
                         if item[0] == "l" and abs(item[1].x - item[2].x) < 1]
            found = parse_sourcerx_words(page.get_text("words"), verticals)
            if not found:
                stats["skipped_pages"].append(pn)
                continue
            stats["table_pages"] += 1
            stats["layouts"]["sourcerx-mupdf"] += 1
            for row in found:
                row["page"] = pn
            rows.extend(found)
    return rows, stats


def parse_alabama_pdl_spans(spans: list[tuple], boundaries: list[float],
                            section_bands: Optional[list[tuple[float, float]]] = None) -> list[dict[str, Any]]:
    """AL's explicit three-column NO PA / PA table; thin rectangle rules close cells."""
    if not any("Preferred Generic" in s[4] for s in spans) or not any("Non-Preferred Brand" in s[4] for s in spans):
        return []
    edges = sorted(set(round(y, 1) for y in boundaries if 57 <= y <= 700))
    rows: list[dict[str, Any]] = []
    section = ""
    for lo, hi in zip(edges, edges[1:]):
        inside = [s for s in spans if lo < (s[1] + s[3]) / 2 < hi and s[4].strip()]
        heading_band = any(top <= (lo + hi) / 2 <= bottom for top, bottom in (section_bands or []))
        if inside and (heading_band or all("Bold" in s[5] for s in inside)):
            section = norm_space(" ".join(s[4] for s in sorted(inside, key=lambda s: (s[1], s[0]))))
            continue
        for col, (left, right) in enumerate([(27, 194), (194, 399), (399, 585)]):
            cell = sorted([s for s in inside if left <= s[0] < right], key=lambda s: (round(s[1], 1), s[0]))
            drug = norm_space(" ".join(s[4] for s in cell))
            if not drug or drug.lower() == "none":
                continue
            status = ["Preferred brand; no PA", "Preferred generic; no PA", "Non-preferred brand or PA generic; PA required"][col]
            clinical = re.search(r"(?<![a-z])cc(?![a-z])", drug) is not None
            notes = status + ("; cc: clinical criteria apply, consult class policy" if clinical else "")
            rows.append({"drug": drug, "tier": None, "status": status, "notes": notes,
                         "flags": ["PA"] if col == 2 else [], "section": section, "generic": True,
                         "raw": norm_space(f"{drug} | {notes}")})
    return rows


def extract_alabama_pdf(path: Path, medicaid: bool) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # already installed; do not silently report an empty document
    rows: list[dict[str, Any]] = []
    layout = "alabama-pdl-mupdf" if medicaid else "blueadvantage-mupdf"
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            boundaries: list[float] = []
            verticals: list[tuple] = []
            section_bands: list[tuple[float, float]] = []
            for drawing in page.get_drawings():
                if medicaid:
                    rect = drawing["rect"]
                    fill = drawing.get("fill")
                    if 150 < rect.x0 < 210 and rect.width > 200 and rect.height > 5 and fill and all(0.8 < c < 0.9 for c in fill):
                        section_bands.append((rect.y0, rect.y1))
                    if rect.width > 150 and rect.height < 1:
                        boundaries.append((rect.y0 + rect.y1) / 2)
                else:
                    for item in drawing["items"]:
                        if item[0] == "l" and abs(item[1].y - item[2].y) < 1 and abs(item[1].x - item[2].x) > 300:
                            boundaries.append(item[1].y)
                        elif item[0] == "l" and abs(item[1].x - item[2].x) < 1:
                            verticals.append((item[1].x, min(item[1].y, item[2].y), max(item[1].y, item[2].y)))
            if medicaid:
                spans = [(*span["bbox"], span["text"], span["font"]) for block in page.get_text("dict")["blocks"]
                         if "lines" in block for line in block["lines"] for span in line["spans"]]
                found = parse_alabama_pdl_spans(spans, boundaries, section_bands)
            else:
                words = page.get_text("words")
                header = next((w for w in words if w[4] == "Requirements/Limits"), None)
                columns = [] if header is None else sorted(set(round(x, 1) for x, top, bottom in verticals
                    if 100 < x < header[0] and top <= (header[1] + header[3]) / 2 <= bottom))
                # Centered header labels are not cell boundaries: PA notes can start to
                # the left of "Requirements/Limits". Trust the table's vertical rules.
                found = parse_carefirst_words(words, boundaries, numeric_tiers=True,
                    column_edges=(columns[0], columns[1]) if len(columns) == 2 else None)
            if not found:
                stats["skipped_pages"].append(pn)
                continue
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
            for row in found:
                row["page"] = pn
            rows.extend(found)
    return rows, stats


def parse_mhdl_alphabetic_blocks(blocks: list[tuple], height: float,
                                previous: Optional[dict[str, Any]] = None) -> list[dict[str, Any]]:
    rows = [previous] if previous is not None else []
    for block in sorted(blocks, key=lambda b: (b[0] >= 300, b[1])):
        if block[1] < 25 or block[3] > height - 30:
            continue
        raw = norm_space(block[4])
        if not raw or re.fullmatch(r"[A-Z]", raw) or raw == "Alphabetic List":
            continue
        # Continuations hang 10 pt in from the 36/311 pt column starts, even when the
        # PDF writer emits each line as a separate block. They can cross columns/pages.
        margin = 311 if block[0] >= 300 else 36
        if block[0] > margin + 5:
            if not rows:
                raise ValueError("Orphaned MassHealth alphabetic continuation")
            rows[-1]["raw"] += " " + raw
        else:
            rows.append({"raw": raw})
    for row in rows:
        raw = row["raw"]
        head, sep, tail = raw.partition(";")
        parts = re.split(r"\s+-\s+(?=PA\b)", head, maxsplit=1)
        drug = parts[0]
        notes = norm_space("; ".join([*parts[1:], tail] if sep else parts[1:]))
        flags = extract_flags(notes)
        if "#" in notes:
            flags = sorted(set([*flags, "PA"]))
            notes += "; # denotes brand PA unless the particular form lacks an FDA A-rated generic equivalent"
        row.update(drug=drug, tier=None, notes=notes, flags=flags, section="MassHealth Alphabetic List")
    return rows[1:] if previous is not None else rows


def extract_mhdl_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # existing optional reader; missing dependency fails explicitly
    rows = []
    with fitz.open(str(path)) as document:
        stats = {"pages": len(document), "table_pages": 0, "skipped_pages": [],
                 "layouts": {"mhdl-alphabetic": 0}, "scope": "Alphabetic List only; clinical criteria excluded"}
        active = False
        for pn, page in enumerate(document, start=1):
            text = page.get_text()
            lines = [norm_space(line) for line in text.splitlines()]
            if active and "Therapeutic Class and Clinical Criteria Tables" in lines:
                break
            if "Alphabetic List" in lines:
                active = True
            if not active:
                stats["skipped_pages"].append(pn)
                continue
            # A PDF block can combine an indented continuation and the next alphabet letter;
            # each physical line keeps its own x-coordinate and prevents phantom drug rows.
            lines = [(*line["bbox"], "".join(span["text"] for span in line["spans"]))
                     for block in page.get_text("dict")["blocks"] for line in block.get("lines", [])]
            parsed = parse_mhdl_alphabetic_blocks(lines, page.rect.height, rows[-1] if rows else None)
            for row in parsed:
                row["page"] = pn
            rows.extend(parsed)
            stats["table_pages"] += 1
        if not active or not rows:
            raise ValueError("MassHealth PDF lacks a readable Alphabetic List")
        stats["layouts"]["mhdl-alphabetic"] = stats["table_pages"]
    return rows, stats


def ruled_cell_text(words: list[tuple]) -> str:
    """Keep smaller inline indicators beside their text despite font-height offsets."""
    lines: list[list[tuple]] = []
    for word in sorted(words, key=lambda w: w[1]):
        if not lines or word[1] - lines[-1][0][1] > 3:
            lines.append([])
        lines[-1].append(word)
    return norm_space(" ".join(w[4] for line in lines for w in sorted(line, key=lambda w: w[0])))


def parse_humana_words(words: list[tuple], boundaries: list[float]) -> list[dict[str, Any]]:
    """Premier Rx: full-width rules close wrapped names and utilization cells."""
    headings = {w[4]: w for w in words if w[1] < 85}
    if not all(h in headings for h in ["DRUG", "NAME", "TIER", "UTILIZATION", "MANAGEMENT", "REQUIREMENTS"]):
        return []
    edges = sorted(set(round(y, 1) for y in boundaries if 84 <= y < 665))
    rows: list[dict[str, Any]] = []
    section = ""
    for lo, hi in zip(edges, edges[1:]):
        cells: list[list[tuple]] = [[], [], []]
        for w in words:
            if lo < (w[1] + w[3]) / 2 < hi:
                cells[0 if w[0] < 394 else 1 if w[0] < 444 else 2].append(w)
        drug, tier, notes = [ruled_cell_text(c) for c in cells]
        if not re.fullmatch(r"[1-5]", tier):
            if drug and not tier and not notes:
                section = drug
            continue
        if not drug or INDEX_LEADER_RE.search(drug):
            continue
        raw = norm_space(f"{drug} | tier {tier} | {notes}")
        drug = re.sub(r"\s+(?:AV|BvsD|CI|DL|LA|MO|PDS)(?:,(?:AV|BvsD|CI|DL|LA|MO|PDS))*$", "", drug)
        rows.append({"drug": drug, "tier": tier, "notes": notes, "flags": extract_flags(notes),
                     "section": section, "generic": not drug.split()[0].isupper(), "raw": raw})
    return rows


def parse_anthem_words(words: list[tuple], rectangles: list[tuple], caresource: bool = False,
                       california: bool = False) -> list[dict[str, Any]]:
    """Select lists shade each tier cell, defining the entire physical drug row."""
    rows: list[dict[str, Any]] = []
    for header in [w for w in words if w[4] == "Tier" and w[1] < 110]:
        left, right = (30, 585) if california else (30, 300) if header[0] < 300 else (310, 585)
        line = sorted([w for w in words if left <= w[0] < right and abs(w[1] - header[1]) < 2], key=lambda w: w[0])
        expected = "Prescription Drug Name Drug Tier" if california else "Drug Name Tier Restrictions /" if caresource else "Drug Name Tier Notes"
        if " ".join(w[4] for w in line) != expected:
            continue
        if california and ruled_cell_text([w for w in words if w[0] > 428 and w[1] < header[3] + 10]) != "Coverage Requirements and Limits":
            continue
        if caresource and not any(w[4] == "Limits" and header[1] < w[1] < header[3] + 20 and left <= w[0] < right for w in words):
            continue
        rects = sorted(set(tuple(round(v, 1) for v in r) for r in rectangles
                           if r[0] < header[0] < r[2] and 30 < r[2] - r[0] < 90 and r[1] > header[3] and r[3] < 760), key=lambda r: r[1])
        section = ""
        for x0, lo, x1, hi in rects:
            cells: list[list[tuple]] = [[], [], []]
            for w in words:
                if left <= w[0] < right and lo < (w[1] + w[3]) / 2 < hi:
                    cells[0 if w[0] < x0 else 1 if w[0] < x1 else 2].append(w)
            drug, tier_text, notes = [ruled_cell_text(c) for c in cells]
            pattern = r"Tier\s+([1-4])((?:[; ]+(?:OC|\$0))*)" if california else r"([1-4]|OTC)" if caresource else r"Tier\s+([1-4])"
            tier = re.fullmatch(pattern, tier_text)
            if california and tier_text and not tier:
                raise ValueError(f"Unexpected California Anthem tier: {tier_text}")
            if california and tier and tier[2]:
                notes = norm_space(f"{tier[2].strip('; ')}; {notes}").strip('; ')
            if not tier:
                if drug and not notes and not tier_text:
                    section = drug.strip("*")
                continue
            if drug and not INDEX_LEADER_RE.search(drug):
                rows.append({"drug": drug, "tier": tier[1], "notes": notes, "flags": extract_flags(notes),
                             "section": section, "generic": not drug.split()[0].isupper(),
                             "raw": norm_space(f"{drug} | tier {tier[1]} | {notes}")})
    return rows


def extract_ruled_plan_pdf(path: Path, humana: bool, caresource: bool = False,
                           california: bool = False) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # existing independent PDF reader
    layout = "humana-premier-mupdf" if humana else "caresource-ga-mupdf" if caresource else "anthem-ca-mupdf" if california else "anthem-select-mupdf"
    rows: list[dict[str, Any]] = []
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            drawings = page.get_drawings()
            if humana:
                boundaries = [v for d in drawings if d["rect"].width > 500 for v in (d["rect"].y0, d["rect"].y1)]
                found = parse_humana_words(page.get_text("words"), boundaries)
            else:
                found = parse_anthem_words(page.get_text("words"), [tuple(d["rect"]) for d in drawings if d.get("fill") is not None], caresource, california)
                if california and not found and any(w[4] == "Prescription" and w[1] < 110 for w in page.get_text("words")):
                    raise ValueError(f"Unrecognized California Anthem grid on page {pn}")
            if not found:
                stats["skipped_pages"].append(pn)
                continue
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
            for row in found:
                row["page"] = pn
            rows.extend(found)
    return rows, stats


def parse_north_carolina_words(words: list[tuple], rectangles: list[tuple]) -> list[dict[str, Any]]:
    """NC Prime's rotated eight-column headers identify each independent indicator."""
    heads = sorted([w for w in words if w[4] == 'Tier' and w[1] < 146], key=lambda w: w[0])
    if len(heads) != 2:
        return []
    verticals = [r for r in rectangles if r[2]-r[0] < 1 and r[3]-r[1] > 3]
    output = []
    for h in heads:
        bars = [r for r in verticals if r[1] < h[1] and r[3] > h[3]]
        xs = sorted(set(round(r[0], 1) for r in bars))
        before, after = [x for x in xs if x < h[0]], [x for x in xs if x > h[2]]
        if not before or not after:
            return []
        left = max(before)
        top = max(r[3] for r in bars if abs(r[0]-left) < 1)
        starts = [r[0] for r in rectangles if r[3]-r[1] < 1 and r[2]-r[0] > 50 and abs(r[2]-left) < 1 and abs(r[1]-top) < 1]
        if not starts:
            return []
        name_left = min(starts)
        name_header = [w for w in words if name_left <= w[0] < left and 48 < w[1] and w[3] <= top+0.5]
        if ruled_cell_text(name_header) != "Drug Name":
            return []
        edges = [left] + [x for x in xs if left < x < left+100]
        if len(edges) != 7:
            return []
        # Seven narrow 16-point columns, including the unruled outer LD edge.
        # Full rotated-header validation below limits this geometry to the NC edition.
        edges += [left+112.1]
        expected = [{'Drug','Tier'}, {'Specialty'}, {'Prior','Review'}, {'Restricted','Access'}, {'Quantity','Limits'}, {'ACA'}, {'Limited','Distribution'}]
        for a,b,wanted in zip(edges, edges[1:], expected):
            observed = {w[4] for w in words if a <= (w[0]+w[2])/2 < b and 48 < w[1] and w[3] <= top+0.5}
            if observed != wanted:
                return []
        intervals = sorted(set((round(r[1],1),round(r[3],1)) for r in verticals if abs(r[0]-left)<1 and r[1]>=top-0.5))
        section = ''
        for lo,hi in intervals:
            cells = [[] for _ in range(8)]
            for w in words:
                x = (w[0]+w[2])/2
                if not (lo < (w[1]+w[3])/2 < hi and name_left <= x < edges[-1]):
                    continue
                column = sum(x >= edge for edge in edges[:-1])
                cells[column].append(w)
            text = [ruled_cell_text(cell) for cell in cells]
            drug,tier = text[:2]
            if not re.fullmatch('[1-4A]',tier):
                if drug and not any(text[1:]):
                    section = drug
                continue
            if not drug:
                raise ValueError('North Carolina tier without drug')
            if any(value not in ['', '•'] for value in text[2:]):
                raise ValueError(f'unexpected indicator {text}')
            notes = [label for value,label in zip(text[2:], ['Specialty (SP)','Prior Review (PA)','Restricted Access/Step Therapy (ST)','Quantity Limits (QL)','ACA','Limited Distribution (LD)']) if value]
            flags = [flag for value,flag in zip(text[2:], ['SP','PA','ST','QL',None,'LD']) if value and flag]
            output.append({'drug':drug,'tier':tier,'notes':'; '.join(notes),'flags':flags,'section':section,'generic':not drug.split()[0].isupper(),'raw':norm_space(' | '.join(text))})
    return output


def parse_prime_words(words: list[tuple], rectangles: list[tuple]) -> list[dict[str, Any]]:
    """Prime guides use per-row vertical column rules, including unshaded rows."""
    headers = [w for w in words if w[1] < 100]
    tier_header = next((w for w in headers if w[4] == "Tier"), None)
    if tier_header is None:
        return []
    line = sorted([w for w in headers if abs(w[1] - tier_header[1]) < 2], key=lambda w: w[0])
    if " ".join(w[4] for w in line) not in ["Drug Name Drug Tier Requirements/Limits",
            "Drug Name Drug Tier Specialty Requirements/Limits", "Drug Name Tier Coverage Requirements and Limits"]:
        return []
    verticals = [r for r in rectangles if r[2] - r[0] < 1 and r[3] - r[1] > 3]
    xs = sorted(set(round(r[0], 1) for r in verticals))
    before, after = [x for x in xs if x < tier_header[0]], [x for x in xs if x > tier_header[2]]
    if not before or not after:
        return []
    left, right = max(before), min(after)
    intervals = sorted(set((round(r[1], 1), round(r[3], 1)) for r in verticals
                           if abs(r[0] - left) < 1 and r[1] >= tier_header[3] - 1))
    rows: list[dict[str, Any]] = []
    section = ""
    for lo, hi in intervals:
        cells: list[list[tuple]] = [[], [], []]
        for w in words:
            if lo < (w[1] + w[3]) / 2 < hi:
                cells[0 if w[0] < left else 1 if w[0] < right else 2].append(w)
        drug, tier, notes = [ruled_cell_text(c) for c in cells]
        if not re.fullmatch(r"[1-6]|[pP]|[nN][pP]", tier):
            if drug and not tier and not notes:
                section = drug
            continue
        if drug and not INDEX_LEADER_RE.search(drug):
            rows.append({"drug": drug, "tier": tier, "notes": notes, "flags": extract_flags(notes),
                         "section": section, "generic": not drug.split()[0].isupper(),
                         "raw": norm_space(f"{drug} | tier {tier} | {notes}")})
    return rows


def extract_prime_pdf(path: Path, north_carolina: bool = False) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # existing independent PDF reader
    rows: list[dict[str, Any]] = []
    layout = "nc-prime-mupdf" if north_carolina else "prime-mupdf"
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            words = page.get_text("words")
            parser = parse_north_carolina_words if north_carolina else parse_prime_words
            found = parser(words, [tuple(d["rect"]) for d in page.get_drawings()])
            nc_grid = any(len([w for w in words if w[4] == header and w[1] < 146]) == 2
                          for header in ["Tier", "Specialty", "Distribution"])
            if north_carolina and not found and nc_grid:
                raise ValueError(f"Unrecognized North Carolina formulary grid on page {pn}")
            prime_grid = all(any(w[4] == header and w[0] > 400 and w[1] < 100 for w in words)
                             for header in ["Coverage", "Requirements", "Limits"])
            if not north_carolina and not found and prime_grid:
                raise ValueError(f"Unrecognized Prime formulary grid on page {pn}")
            if not found:
                stats["skipped_pages"].append(pn)
                continue
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
            for row in found:
                row["page"] = pn
            rows.extend(found)
    return rows, stats


def parse_florida_words(words: list[tuple]) -> list[dict[str, Any]]:
    """AHCA age cells delimit products; explicit PA text stays separate from cost tiers."""
    header = next((w for w in words if w[4] == "HIC3" and w[0] < 30), None)
    if header is None:
        return []
    headers = [w for w in words if abs(w[1] - header[1]) < 1]
    if ruled_cell_text(headers) != "HIC3 HIC3 Desc Label Name Generic Name Medicaid Min Age Medicaid Max Age PA Required":
        return []
    anchors = sorted([w for w in words if 630 <= w[0] < 700 and w[1] >= header[3] and re.fullmatch(r"\d+", w[4])], key=lambda w: w[1])
    rows: list[dict[str, Any]] = []
    for i, anchor in enumerate(anchors):
        lo = anchor[1] - 1
        hi = anchors[i + 1][1] - 1 if i + 1 < len(anchors) else anchor[3] + 2
        cells: list[list[tuple]] = [[], [], [], [], [], []]
        for w in words:
            if lo <= w[1] < hi and w[0] >= 57:
                cells[0 if w[0] < 270 else 1 if w[0] < 402 else 2 if w[0] < 550 else 3 if w[0] < 630 else 4 if w[0] < 700 else 5].append(w)
        section, drug, generic_name, minimum, maximum, pa = [ruled_cell_text(c) for c in cells]
        if not drug or (minimum and not re.fullmatch(r"\d+", minimum)) or not re.fullmatch(r"\d+", maximum):
            continue
        pa_note = "No PA required" if pa == "No" else "PA required" if pa == "Yes" else f"PA column: {pa}"
        notes = f"{pa_note}; Medicaid minimum age {minimum or 'not printed'}; maximum age {maximum}"
        rows.append({"drug": drug, "generic_name": generic_name, "tier": None, "notes": notes,
                     "flags": [] if pa == "No" else extract_flags(pa_note), "section": section,
                     "raw": f"{drug} | {generic_name} | {notes}"})
    return rows


def extract_florida_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # existing independent PDF reader
    rows: list[dict[str, Any]] = []
    layout = "florida-ahca-mupdf"
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            found = parse_florida_words(page.get_text("words"))
            if not found:
                stats["skipped_pages"].append(pn)
                continue
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
            for row in found:
                row["page"] = pn
            rows.extend(found)
    return rows, stats


def parse_texas_words(words: list[tuple], rectangles: list[tuple], sections: list[float],
                      subheadings: Optional[list[tuple[float, float]]] = None,
                      continuation: Optional[list[tuple[float, float, float]]] = None) -> list[dict[str, Any]]:
    """Texas drug-cell rules exclude preceding PA prose and green section headers."""
    rows: list[dict[str, Any]] = []
    headers = [w for w in words if w[4] == "PREFERRED"]
    if continuation:
        headers = [(143, -20, 203, -10, "__continuation__"), *headers]
    for header in headers:
        line = sorted([w for w in words if abs(w[1] - header[1]) < 1], key=lambda w: w[0])
        inherited = header[4] == "__continuation__"
        if not inherited and " ".join(w[4] for w in line) != "PREFERRED AGENTS NON-PREFERRED AGENTS":
            continue
        dividers = [r[0] for r in rectangles if r[2] - r[0] < 1 and 290 < r[0] < 340 and
                    r[1] <= (header[1] + header[3]) / 2 <= r[3]]
        dividers += [r[2] for r in rectangles if 72 <= r[0] < 73 and 290 < r[2] < 340 and
                     r[3] - r[1] > 3 and r[1] <= (header[1] + header[3]) / 2 <= r[3]]
        if inherited:
            divider = min(continuation or [], key=lambda r: r[1])[0]
        elif dividers:
            divider = dividers[0]
        else:
            continue
        stops = [w[1] for w in words if w[1] > header[3] and
                 (w[4] in ["APPENDICES", "PREFERRED", "PA CRITERIA"] or
                  (w[4] == "CRITERIA" and any(p[4] == "PA" and abs(p[1] - w[1]) < 1 for p in words)))]
        # The table can run to the page footer; a fixed cut above it dropped the last ruled row.
        footer = min([w[1] for w in words if w[4] == "txvendordrug.com" and w[1] > 600] + [700])
        end = min([s for s in sections if s > header[3]] + stops + [footer])
        for left, right, status, edge in [(73, divider, "Preferred", 72), (divider, 552, "Non-preferred", 551.4)]:
            intervals = sorted(set((round(r[1], 1), round(r[3], 1)) for r in rectangles
                                   if r[2] - r[0] < 1 and abs(r[0] - edge) < 1 and
                                   r[3] - r[1] > 3 and r[1] >= header[3] - 1 and r[3] < end))
            for lo, hi in intervals:
                if inherited and not (min(t for _, t, _ in continuation or []) - 1 <= lo and
                                      hi <= max(b for _, _, b in continuation or []) + 1):
                    continue
                if any(top < (lo + hi) / 2 < bottom for top, bottom in subheadings or []):
                    continue
                cell = [w for w in words if left <= w[0] < right and lo < (w[1] + w[3]) / 2 < hi]
                drug = ruled_cell_text(cell)
                if not drug or re.match(r"See (?:separate|the)\b", drug, re.I):
                    continue
                rows.append({"drug": drug, "tier": None, "status": status, "notes": status,
                             "flags": ["PA"] if status == "Non-preferred" else [],
                             "raw": f"{drug} | {status}"})
    return rows


def extract_texas_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # existing independent PDF reader
    rows: list[dict[str, Any]] = []
    layout = "texas-pdl-mupdf"
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        carry = False
        for pn, page in enumerate(document, start=1):
            drawings = page.get_drawings()
            sections = [d["rect"].y0 for d in drawings if d.get("fill") is not None and
                        d["rect"].width > 200 and d["rect"].height > 5 and
                        len(d["fill"]) == 3 and d["fill"][0] < .1 and d["fill"][1] > .8]
            subheadings = [(d["rect"].y0, d["rect"].y1) for d in drawings if d.get("fill") is not None and
                           d["rect"].width > 200 and d["rect"].height > 5 and
                           len(d["fill"]) == 3 and .85 < d["fill"][0] < .9 and d["fill"][2] > .95]
            words = page.get_text("words")
            continuation = [(d["rect"].x0, d["rect"].y0, d["rect"].y1) for d in drawings if carry and
                            d.get("fill") is not None and len(d["fill"]) == 3 and
                            all(.84 < v < .86 for v in d["fill"]) and
                            290 < d["rect"].x0 < 340 and d["rect"].x1 > 550 and d["rect"].height > 3]
            found = parse_texas_words(words, [tuple(d["rect"]) for d in drawings], sections, subheadings, continuation)
            carry = (carry or any(w[4] == "PREFERRED" for w in words)) and not any(w[4] == "APPENDICES" for w in words)
            if not found:
                stats["skipped_pages"].append(pn)
                continue
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
            for row in found:
                row["page"] = pn
            rows.extend(found)
    return rows, stats


def parse_ohio_words(words: list[tuple], rectangles: list[tuple]) -> list[dict[str, Any]]:
    """Ohio UPDL: paired status columns end before authorization/criteria prose."""
    rows: list[dict[str, Any]] = []
    headers = [w for w in words if w[4] == "Preferred" and " ".join(
        v[4] for v in sorted([v for v in words if abs(v[1] - w[1]) < 1], key=lambda v: v[0])
    ) == "Preferred Agents Non-Preferred Agents"]
    for header in headers:
        legend = ruled_cell_text([w for w in words if header[1] < w[1] < header[3] + 20])
        if "no PA required unless noted" not in legend or "(PA required)" not in legend:
            continue
        middle = [r[0] for r in rectangles if r[2] - r[0] < 1 and 300 < r[0] < 500 and
                  r[1] < (header[1] + header[3]) / 2 < r[3]]
        if not middle:
            continue
        divider = middle[0]
        # A table ends at the next table's heading as well as at criteria prose; without that
        # stop, each earlier heading on a page re-read every later table and its heading row.
        end = min([w[1] for w in words if w[1] > header[3] and
                   (w[4] == "Length" or w[4] in ["Criteria:", "Criteria"])] +
                  [h[1] for h in headers if h[1] > header[3]] + [580])
        intervals = sorted(set((round(r[1], 1), round(r[3], 1)) for r in rectangles
                               if r[2] - r[0] < 1 and abs(r[0] - 36) < 1 and
                               r[3] - r[1] > 3 and r[1] > header[3] and r[3] < end))
        for lo, hi in intervals:
            for left, right, status in [(37, divider, "Preferred"), (divider, 760, "Non-preferred")]:
                drug = ruled_cell_text([w for w in words if left <= w[0] < right and lo < (w[1] + w[3]) / 2 < hi])
                if not drug:
                    continue
                flags = extract_flags(drug)
                if status == "Non-preferred" and "PA" not in flags:
                    flags.append("PA")
                notes = status + ("; PA" if "PA" in flags else "")
                rows.append({"drug": drug, "tier": None, "status": status, "notes": notes,
                             "flags": flags, "raw": f"{drug} | {notes}"})
    return rows


def extract_ohio_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # existing independent PDF reader
    rows: list[dict[str, Any]] = []
    layout = "ohio-updl-mupdf"
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            found = parse_ohio_words(page.get_text("words"), [tuple(d["rect"]) for d in page.get_drawings()])
            if not found:
                stats["skipped_pages"].append(pn)
                continue
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
            for row in found:
                row["page"] = pn
            rows.extend(found)
    return rows, stats


def parse_georgia_words(words: list[tuple], boundaries: list[float]) -> list[dict[str, Any]]:
    """Georgia's P/NP copayment cells and PA/QLL columns have independent meanings."""
    header = next((candidate for candidate in words if candidate[4] == "Preferred" and
                   ruled_cell_text([w for w in words if abs(w[1] - candidate[1]) < 1]) == "Preferred Non-Preferred PA QLL"), None)
    if header is None:
        return []
    edges = sorted(set(round(y, 1) for y in boundaries if y >= header[3] - 1))
    rows: list[dict[str, Any]] = []
    section = ""
    for lo, hi in zip(edges, edges[1:]):
        if hi - lo < 3:
            continue
        cells: list[list[tuple]] = [[], [], [], [], []]
        for w in words:
            if 55 <= w[0] < 552 and lo < (w[1] + w[3]) / 2 < hi:
                cells[0 if w[0] < 246 else 1 if w[0] < 307 else 2 if w[0] < 383 else 3 if w[0] < 487 else 4].append(w)
        drug, preferred, nonpreferred, pa, ql = [ruled_cell_text(c) for c in cells]
        if (preferred, nonpreferred) not in [("P", ""), ("", "NP")]:
            if drug and not preferred and not nonpreferred and not pa and not ql:
                section = drug
            continue
        if not drug:
            continue
        status = "P" if preferred else "NP"
        notes = "; ".join(x for x in [status, pa, ql] if x)
        flags = (["PA"] if re.match(r"PA\b", pa) else []) + (["QL"] if ql == "QLL" else [])
        rows.append({"drug": drug, "tier": None, "status": status, "notes": notes,
                     "flags": flags, "section": section, "raw": f"{drug} | {notes}"})
    return rows


def extract_georgia_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # existing independent PDF reader
    rows: list[dict[str, Any]] = []
    layout = "georgia-pdl-mupdf"
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            boundaries = [v for d in page.get_drawings() if d["rect"].width > 490 and d["rect"].height < 2
                          for v in (d["rect"].y0, d["rect"].y1)]
            found = parse_georgia_words(page.get_text("words"), boundaries)
            if not found:
                stats["skipped_pages"].append(pn)
                continue
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
            for row in found:
                row["page"] = pn
            rows.extend(found)
    return rows, stats


def parse_molina_illinois_words(words: list[tuple], status_cells: list[tuple],
                                section: str) -> tuple[list[dict[str, Any]], str]:
    """Molina Illinois: shaded status cells close product and restriction rows independently."""
    def text(items: list[tuple]) -> str:
        return norm_space(" ".join(w[4] for w in sorted(items, key=lambda w: (round(w[1], 1), w[0]))))
    headers = [text([w for w in words if 25 < w[1] < 60 and lo <= w[0] < hi])
               for lo, hi in [(30, 356), (356, 428), (428, 580)]]
    if headers != ["Drug Name", "Formulary Status", "Requirements/Limits"]:
        raise ValueError("Unrecognized Molina Illinois headers")
    rows: list[dict[str, Any]] = []
    for x0, top, x1, bottom in sorted(set(status_cells), key=lambda c: c[1]):
        body = [w for w in words if 30 < w[0] < 580 and top < (w[1]+w[3])/2 < bottom]
        drug = text([w for w in body if w[0] < x0])
        status = text([w for w in body if x0 <= w[0] < x1]).replace("Non- Preferred", "Non-Preferred")
        notes = text([w for w in body if w[0] >= x1])
        if not status and drug.startswith("*") and not notes:
            section = drug
            continue
        if not drug or status not in {"Preferred", "Non-Preferred"}:
            raise ValueError(f"Unrecognized Molina Illinois product/status: {drug} | {status}")
        flags = extract_flags(notes)
        # The reviewed legend explicitly requires PA/medical necessity for nonpreferred.
        # This does not make the product nonformulary, and Preferred alone supplies no PA.
        if status == "Non-Preferred" and "PA" not in flags:
            flags.append("PA")
        standard = re.sub(r"(?:PA|ST|SP|OTC)\b|QL\s*\([^)]*\)|Max\s+\d+-day supply per\s+\d+\s+Fill|[;\s]+", "", notes)
        review = bool(standard) or bool(re.search(r"OPIOID|OPIATE|BENZODIAZEPINE|MUSCLE.?RELAXANT|ANTI-OBESITY|ANOREXIANT", section, re.I))
        rows.append({"drug": drug, "tier": None, "status": status, "notes": notes,
                     "flags": flags, "section": section, "formularyStatus": "formulary",
                     "requiresPolicyReview": review, "raw": f"{drug} | {status} | {notes}"})
    return rows, section


def extract_molina_illinois_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # installed physical PDF reader
    rows: list[dict[str, Any]] = []
    layout = "molina-illinois-mupdf"
    with fitz.open(str(path)) as document:
        cover = norm_space(document[0].get_text())
        legend = norm_space(document[5].get_text())
        if "Molina Healthcare of Illinois Medicaid" not in cover or "Non-Preferred product, requires Prior Authorization and documentation of medical necessity" not in legend:
            raise ValueError("Unrecognized Molina Illinois cover or nonpreferred legend")
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        section = ""
        for pn, page in enumerate(document, 1):
            words = page.get_text("words")
            cells = set()
            for drawing in page.get_drawings():
                for item in drawing["items"]:
                    if item[0] == "re":
                        rect = item[1]
                        if 355 < rect.x0 < 358 and 427 < rect.x1 < 430 and rect.y0 > 60:
                            cells.add(tuple(rect))
            if not any(w[4] == "Formulary" and w[1] < 60 for w in words):
                if cells and any(356 < w[0] < 428 and w[4] in {"Preferred", "Non-Preferred"} for w in words):
                    raise ValueError(f"Missing Molina Illinois table header on page {pn}")
                stats["skipped_pages"].append(pn)
                continue
            try:
                found, section = parse_molina_illinois_words(words, list(cells), section)
            except ValueError as exc:
                raise ValueError(f"Molina Illinois page {pn}: {exc}") from exc
            anchors = sum(356 < w[0] < 428 and w[4] in {"Preferred", "Non-Preferred"} for w in words)
            if not found or len(found) != anchors:
                raise ValueError(f"Incomplete Molina Illinois status anchors on page {pn}")
            for row in found:
                row["page"] = pn
            rows.extend(found)
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return rows, stats


def parse_illinois_words(words: list[tuple], boundaries: list[float], class_boundaries: list[float],
                         section: str, header_required: bool = True) -> tuple[list[dict[str, Any]], str]:
    """HFS product bands with independent form/status cells and page-spanning class labels."""
    def text(items: list[tuple]) -> str:
        return norm_space(" ".join(w[4] for w in sorted(items, key=lambda w: (round(w[1], 1), w[0]))))
    header = text([w for w in words if 25 < w[1] < 40])
    if header_required and header != "Drug Class Drug Name Dosage Form Preferred Preferred With PA Non-Preferred":
        raise ValueError("Unrecognized Illinois HFS headers")
    edges = sorted(set(round(y, 2) for y in boundaries))
    if len(edges) < 2:
        raise ValueError("Missing Illinois HFS product rules")
    class_edges = sorted(set([edges[0], edges[-1], *(round(y, 2) for y in class_boundaries)]))
    sections = []
    for lo, hi in zip(class_edges, class_edges[1:]):
        label = text([w for w in words if w[0] < 182 and lo < (w[1]+w[3])/2 < hi])
        section = label or section
        if not section:
            raise ValueError("Missing Illinois HFS drug class")
        sections.append((lo, hi, section))
    rows: list[dict[str, Any]] = []
    for lo, hi in zip(edges, edges[1:]):
        body = [w for w in words if w[0] > 182 and lo < (w[1]+w[3])/2 < hi]
        if not body:
            continue
        drug = text([w for w in body if w[0] < 459])
        form = text([w for w in body if 459 <= w[0] < 525])
        status_cells = [w for w in body if w[0] >= 525]
        status_words = [w for w in status_cells if w[4] in {"PREFERRED", "PREFERRED_WITH_PA", "NON_PREFERRED"}]
        qualifiers = text([w for w in status_cells if w not in status_words])
        if not drug or not re.fullmatch(r"[A-Z0-9]+", form) or len(status_words) != 1:
            raise ValueError(f"Incomplete Illinois HFS product/form/status: {drug} | {form} | {[w[4] for w in status_words]}")
        status = status_words[0][4]
        expected_column = {"PREFERRED": (525, 590), "PREFERRED_WITH_PA": (590, 695), "NON_PREFERRED": (695, 780)}
        if status not in expected_column or not expected_column[status][0] <= status_words[0][0] < expected_column[status][1]:
            raise ValueError("Unrecognized Illinois HFS status or column")
        drug_class = next(label for start, end, label in sections if start <= lo < end)
        # Preserve opaque publisher form codes. Neither an age/diagnosis exception nor
        # NON_PREFERRED establishes an unconditional PA requirement for a clinical claim.
        notes = f"Dosage form: {form}; {status} {qualifiers}. Review dosage-form codes and conditional cover policies on page 1."
        rows.append({"drug": drug, "dosageForm": form, "tier": None, "status": status,
                     "notes": notes, "flags": ["PA"] if status == "PREFERRED_WITH_PA" else [],
                     "section": drug_class, "requiresPolicyReview": True, "policyPage": 1,
                     "raw": f"{drug} | {form} | {status} {qualifiers}"})
    return rows, section


def extract_illinois_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # installed physical PDF reader
    rows: list[dict[str, Any]] = []
    layout = "illinois-hfs-mupdf"
    with fitz.open(str(path)) as document:
        cover = document[0].get_text()
        if "Illinois Medicaid Preferred Drug List" not in cover or "Anticonvulsants:" not in cover:
            raise ValueError("Unrecognized Illinois HFS cover policies")
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [1],
                                "layouts": {layout: 0}, "policyNotes": norm_space(cover)}
        section = ""
        for pn, page in enumerate(document, 1):
            if pn == 1:
                continue
            rules, class_rules = ([14.88] if pn > 2 else []), []
            for drawing in page.get_drawings():
                for item in drawing["items"]:
                    if item[0] != "re":
                        continue
                    rect = item[1]
                    if rect.width > 590 and rect.height < 1.1 and (40 if pn == 2 else 10) < rect.y0 < 590:
                        center = (rect.y0+rect.y1)/2
                        rules.append(center)
                        if rect.width > 700:
                            class_rules.append(center)
            try:
                found, section = parse_illinois_words(page.get_text("words"), rules, class_rules, section, header_required=pn == 2)
            except ValueError as exc:
                raise ValueError(f"Illinois HFS page {pn}: {exc}") from exc
            expected_statuses = sorted(w[4] for w in page.get_text("words") if w[0] >= 525 and
                                       w[4] in {"PREFERRED", "PREFERRED_WITH_PA", "NON_PREFERRED"})
            if not found or sorted(r["status"] for r in found) != expected_statuses:
                raise ValueError(f"Incomplete Illinois HFS status anchors on page {pn}")
            for row in found:
                row["page"] = pn
            rows.extend(found)
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return rows, stats


def parse_ibx_words(words: list[tuple], tier_cells: list[tuple]) -> list[dict[str, Any]]:
    """IBX Select's two half-page grids; physical tier rectangles close product cells."""
    expected = sorted(["DRUG", "NAME", "+", "DRUG", "TIER", "REQUIREMENTS/", "LIMITS"])
    for left, right in [(30, 307), (308, 580)]:
        if not any(left < c[0] < right for c in tier_cells):
            continue
        header = sorted(w[4] for w in words if left < w[0] < right and 30 < w[1] < 60)
        copies = header.count("NAME")
        # Some pages overprint the same complete left header twice; body cells occur once.
        if copies not in {1, 2} or any(header.count(w) != expected.count(w) * copies for w in set(expected)) or set(header) != set(expected):
            raise ValueError("Unrecognized IBX Select headers")
    rows: list[dict[str, Any]] = []
    for x0, top, x1, bottom in sorted(tier_cells, key=lambda c: (c[0] > 300, c[1])):
        left, right = (30, 307) if x0 < 300 else (308, 580)
        cells: list[list[tuple]] = [[], [], []]
        for w in words:
            if left < w[0] < right and top < (w[1] + w[3]) / 2 < bottom:
                cells[0 if w[0] < x0 else 1 if w[0] < x1 else 2].append(w)
        drug, tier, notes = [norm_space(" ".join(w[4] for w in sorted(c, key=lambda w: (round(w[1], 1), w[0])))) for c in cells]
        tiers = [t.strip() for t in tier.split(",")]
        if not drug or any(t not in {"G", "NPD", "SP", "LCG", "PB", "ACA"} for t in tiers):
            raise ValueError(f"Unrecognized IBX tier/product: {tier}")
        flags = extract_flags(notes)
        for code in ["LDD", "5DS", "R", "Q/T", "MME"]:
            if re.search(rf"(?<![A-Za-z0-9]){re.escape(code)}(?![A-Za-z0-9])", notes):
                flags.append(code)
        if "SP" in tiers and "SP" not in flags:
            flags.append("SP")
        known_notes = all(t.strip() in {"PA", "QL", "AL", "LDD", "5DS", "R", "Q/T", "MME"}
                          for t in notes.split(",") if t.strip())
        rows.append({"drug": drug, "tier": tier, "notes": notes, "flags": flags, "section": "",
                     "generic": drug[0].islower(), "formularyStatus": "formulary",
                     "requiresPolicyReview": not known_notes or "R" in flags or "+" in drug,
                     "raw": f"{drug} | {tier} | {notes}"})
    return rows


def extract_ibx_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # installed physical PDF reader
    rows: list[dict[str, Any]] = []
    layout = "ibx-select-mupdf"
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        if "Select Drug Program" not in document[0].get_text():
            raise ValueError("Unrecognized IBX Select cover")
        for pn, page in enumerate(document, 1):
            tier_cells = set()
            for drawing in page.get_drawings():
                for item in drawing["items"]:
                    if item[0] != "re":
                        continue
                    rect = item[1]
                    if 60 < rect.width < 75 and (125 < rect.x0 < 140 or 400 < rect.x0 < 415) and rect.y0 > 63 and rect.y1 < 690:
                        tier_cells.add(tuple(rect))
            if not tier_cells:
                if "DRUG NAME +" in norm_space(page.get_text()):
                    raise ValueError(f"Missing IBX tier cells on page {pn}")
                stats["skipped_pages"].append(pn)
                continue
            try:
                found = parse_ibx_words(page.get_text("words"), list(tier_cells))
            except ValueError as exc:
                raise ValueError(f"IBX page {pn}: {exc}") from exc
            for row in found:
                row["page"] = pn
            rows.extend(found)
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return rows, stats


def parse_wellcare_words(words: list[tuple], boundaries: list[float]) -> list[dict[str, Any]]:
    """Wellcare PDP's numeric tiers and caret supply limits, closed by physical row rules."""
    header = sorted([w for w in words if w[1] < 60], key=lambda w: (w[0] >= 330, w[0] >= 382, w[1], w[0]))
    if norm_space(" ".join(w[4] for w in header)) != "Drug Name Drug Tier Requirements / Limits":
        raise ValueError("Unrecognized Wellcare PDP header")
    edges = sorted(set(round(y, 1) for y in boundaries))
    if len(edges) < 2:
        raise ValueError("Missing Wellcare row rules")
    rows: list[dict[str, Any]] = []
    section = ""
    for lo, hi in zip(edges, edges[1:]):
        cells: list[list[tuple]] = [[], [], []]
        for w in words:
            if w[1] >= 75 and lo < (w[1] + w[3]) / 2 < hi:
                cells[0 if w[0] < 330 else 1 if w[0] < 382 else 2].append(w)
        drug, tier, notes = [norm_space(" ".join(w[4] for w in sorted(c, key=lambda w: (round(w[1], 1), w[0])))) for c in cells]
        if not tier:
            if drug and drug.isupper() and not notes:
                section = drug
            elif drug or notes:
                raise ValueError("Wellcare product row has no tier")
            continue
        match = re.fullmatch(r"([1-6])(\^)?", tier)
        if not match or not drug:
            raise ValueError(f"Unrecognized Wellcare tier/product: {tier}")
        flags = extract_flags(notes)
        if "B/D" in notes and "PA" not in flags:
            flags.append("PA")
        if re.search(r"\bNM\b", notes):
            flags.append("NM")
        restriction = r"(?:PA(?:-NS)?|ST|QL(?:\s*\([^)]*\))?|LA|NM|B/D)"
        standard_notes = not notes or re.fullmatch(rf"{restriction}(?:\s*;\s*{restriction})*", notes) is not None
        annotated = notes + ("; ^: may be available for up to a 30-day supply only" if match.group(2) else "")
        rows.append({"drug": drug, "tier": match.group(1), "notes": annotated.strip("; "), "flags": flags,
                     "section": section, "generic": drug[0].islower(),
                     "requiresPolicyReview": not standard_notes or "B/D" in notes or "PA-NS" in notes,
                     "raw": f"{drug} | {tier} | {notes}"})
    return rows


def wellcare_boundaries(drawings: list[dict[str, Any]]) -> list[float]:
    """The row rules of one page: the table's own full-width lines, and the closing rule under the
    last row, which is stroked on its own as a zero-height drawing."""
    lines = [(it[1].y, d["rect"].height > 20) for d in drawings for it in d["items"]
             if it[0] == "l" and abs(it[1].y - it[2].y) < .2 and abs(it[1].x - it[2].x) > 500]
    table = [y for y, framed in lines if framed]
    closing = sorted(y for y, framed in lines if not framed and table and y > max(table))
    return [76.0] + table + closing[:1]


def extract_wellcare_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # installed physical PDF reader
    rows: list[dict[str, Any]] = []
    layout = "wellcare-pdp-mupdf"
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        if "Wellcare Value Script (PDP)" not in document[0].get_text():
            raise ValueError("Unrecognized Wellcare PDP cover")
        for pn, page in enumerate(document, 1):
            text = norm_space(page.get_text())
            if not text.startswith("Drug Name") and "what the symbols and abbreviations" not in text:
                stats["skipped_pages"].append(pn)
                continue
            boundaries = wellcare_boundaries(page.get_drawings())
            found = parse_wellcare_words(page.get_text("words"), boundaries)
            if not found:
                raise ValueError(f"Empty Wellcare table page {pn}")
            for row in found:
                row["page"] = pn
            rows.extend(found)
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return rows, stats


def parse_tenncare_cell(spans: list[dict[str, Any]], left: float, right: float, top: float,
                        bottom: float, preferred: bool, section: str,
                        header_notes: str = "") -> list[dict[str, Any]]:
    """TennCare ruled product cell: small PA/QL annotations retain their full conditions."""
    inside = [s for s in spans if left < s["bbox"][0] < right and top < (s["bbox"][1] + s["bbox"][3]) / 2 < bottom
              and s["text"].strip()]
    # The publisher sets Flagyl/Creon dosage-form words in superscript size (pp.9/63).
    names = [s for s in inside if s["size"] >= 8.5 or s["text"].strip().lower() == "caps"]
    annotations = [s for s in inside if s not in names]
    name_lines: dict[float, list[dict[str, Any]]] = {}
    for s in names:
        name_lines.setdefault(round(s["bbox"][1] / 2) * 2, []).append(s)
    name_text: list[str] = []
    for _, line in sorted(name_lines.items()):
        line.sort(key=lambda s: s["bbox"][0])
        text = ""
        previous_right = left
        for s in line:
            text += (" " if text and s["bbox"][0] - previous_right > 1 else "") + s["text"]
            previous_right = s["bbox"][2]
        name_text.append(text)
    drug = norm_space(" ".join(name_text))
    notes = norm_space(" ".join(s["text"] for s in sorted(annotations, key=lambda s: (round(s["origin"][1] / 2) * 2, s["bbox"][0]))))
    notes = re.sub(r"\bQ\s+L\b", "QL", notes)
    notes = notes.lstrip(", ")
    if not drug:
        if notes:
            raise ValueError("Orphaned TennCare annotation")
        return []
    if drug == "N/A":
        if notes:
            raise ValueError("TennCare N/A cell contains policy facts")
        return []
    # Jadenu Sprinkle's publisher annotation is literally PAW; do not decode an unknown suffix.
    opaque = notes == "PAW" or re.search(r"\bQ\b", notes) is not None
    if notes and not opaque and not re.match(r"^(?:PA\b|QL\b|ID\b|B\b|\(Gender Dysphoria)", notes):
        raise ValueError(f"Unrecognized TennCare annotation: {notes}")
    flags = extract_flags(notes)
    if not preferred and "PA" not in flags:
        flags.append("PA")
    special = bool(opaque or header_notes or re.search(r"\b(?:ID|B|Providers?)\b|Gender Dysphoria|BESMART", section + " " + notes, re.I))
    status = "Preferred" if preferred else "Non-Preferred"
    context = status if preferred else "Non-Preferred; PA required under PDL legend"
    return [{"drug": drug, "tier": None, "status": status, "notes": "; ".join(v for v in [notes, context, header_notes] if v),
             "flags": flags, "section": section, "generic": drug[0].islower(), "requiresPolicyReview": special,
             "raw": " | ".join([drug, notes, context, header_notes, section])}]


def extract_tenncare_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # installed physical PDF reader
    rows: list[dict[str, Any]] = []
    layout = "tenncare-pdl-mupdf"
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [1], "layouts": {layout: 0}}
        if "TennCare" not in document[0].get_text() or "Preferred Drug List" not in document[0].get_text():
            raise ValueError("Unrecognized TennCare PDL cover")
        section, header_notes = "", ["", ""]
        previous_products: dict[int, dict[str, Any]] = {}
        for pn, page in enumerate(document):
            if not pn:
                continue
            spans = [s for b in page.get_text("dict")["blocks"] for line in b.get("lines", []) for s in line["spans"]]
            bands: dict[tuple[float, float], list[float]] = {}
            for drawing in page.get_drawings():
                rect = drawing["rect"]
                if rect.height > 5 and .3 < rect.width < .7 and 35 < rect.x0 < 577 and rect.y1 < 740:
                    bands.setdefault((round(rect.y0, 1), round(rect.y1, 1)), []).append(rect.x0)
            found: list[dict[str, Any]] = []
            previous_bottom = 0.0
            for (top, bottom), edges in sorted(bands.items()):
                if len(edges) != 3 or any(abs(a - b) > .5 for a, b in zip(sorted(edges), [36, 305.8, 575.5])):
                    raise ValueError("Unrecognized TennCare table columns")
                cells = [[s for s in spans if left < s["bbox"][0] < right and top < (s["bbox"][1] + s["bbox"][3]) / 2 < bottom
                          and s["text"].strip()] for left, right in [(36, 306), (306, 576)]]
                labels = [norm_space(" ".join(s["text"] for s in c if s["size"] >= 8.5)) for c in cells]
                if labels == ["Preferred Drugs", "Non-Preferred Drugs"]:
                    section = norm_space(page.get_text(clip=fitz.Rect(35, previous_bottom, 577, top))) or section
                    header_notes = [norm_space(" ".join(s["text"] for s in c if s["size"] < 8.5)) for c in cells]
                elif not section:
                    raise ValueError(f"TennCare page {pn + 1} cells precede recognized headers: {labels}")
                else:
                    for col, (left, right) in enumerate([(36, 306), (306, 576)]):
                        products = parse_tenncare_cell(spans, left, right, top, bottom, col == 0, section, header_notes[col])
                        for row in products:
                            if row["drug"].startswith("(Covered Strips Include:"):
                                parent = previous_products.get(col)
                                if not parent or parent.get("page") != pn or parent["section"] != section or row["flags"]:
                                    raise ValueError("Orphaned TennCare supplies continuation")
                                parent["drug"] += " " + row["drug"]
                                parent["raw"] += " | continuation: " + row["raw"]
                                parent["continuationPages"] = [pn + 1]
                                parent["requiresPolicyReview"] = True
                            else:
                                row["page"] = pn + 1
                                found.append(row)
                                previous_products[col] = row
                previous_bottom = bottom
            if not found:
                raise ValueError(f"Empty TennCare table page {pn + 1}")
            for row in found:
                row["page"] = pn + 1
            rows.extend(found)
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return rows, stats


def parse_maryland_cell(spans: list[dict[str, Any]], left: float, right: float, top: float,
                        bottom: float, section: str, preferred: bool) -> list[dict[str, Any]]:
    """MD hanging-indent product paragraphs; superscripts are policy markers, not names."""
    inside = [s for s in spans if left < s["bbox"][0] < right and top < s["bbox"][1] < bottom
              and s["text"].strip() and s["font"] != "GlyphLessFont"]
    lines: dict[float, list[dict[str, Any]]] = {}
    for s in inside:
        if s["size"] >= 9:
            lines.setdefault(round(s["origin"][1], 1), []).append(s)
    annotations: dict[float, list[str]] = {y: [] for y in lines}
    for s in inside:
        if s["size"] >= 9:
            continue
        codes = [v.strip() for v in s["text"].split(",") if v.strip()]
        if any(c not in {"cc", "hc", "ql"} for c in codes) or not lines:
            raise ValueError(f"Unrecognized Maryland superscript: {s['text']}")
        y = min(lines, key=lambda v: abs(v - s["origin"][1]))
        if abs(y - s["origin"][1]) > 8:
            raise ValueError("Orphaned Maryland superscript")
        annotations[y].extend(codes)
    paragraphs: list[dict[str, Any]] = []
    for y, line in sorted(lines.items()):
        line.sort(key=lambda s: s["bbox"][0])
        text = norm_space(" ".join(s["text"] for s in line))
        # The fluoxetine paragraph starts 1.5 pt in; true wrapped continuations hang 4.5 pt.
        if abs(line[0]["bbox"][0] - (left + 2)) < 2:
            paragraphs.append({"text": text, "codes": annotations[y]})
        elif paragraphs:
            paragraphs[-1]["text"] += " " + text
            paragraphs[-1]["codes"].extend(annotations[y])
        else:
            raise ValueError("Orphaned Maryland product continuation")
    rows: list[dict[str, Any]] = []
    for paragraph in paragraphs:
        raw, codes = paragraph["text"], paragraph["codes"]
        step = re.search(r"\(\s*Step\s+Therapy\s*\)", raw) is not None
        drug = norm_space(re.sub(r"\(\s*Step\s+Therapy\s*\)", "", raw))
        if not drug:
            raise ValueError("Empty Maryland product")
        flags = ([] if preferred else ["PA"]) + (["ST"] if step else []) + (["QL"] if "ql" in codes else [])
        notes = ("Preferred" if preferred else "Non-Preferred / Requires Prior Authorization")
        notes += ("; Step Therapy" if step else "") + ("; " + ",".join(dict.fromkeys(codes)) if codes else "")
        rows.append({"drug": drug, "tier": None, "status": "Preferred" if preferred else "Non-Preferred",
                     "notes": notes, "flags": flags, "section": section, "generic": drug[0].islower(),
                     "requiresPolicyReview": bool({"cc", "hc"}.intersection(codes)), "raw": f"{raw} | {notes}"})
    return rows


def extract_maryland_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # installed physical PDF reader
    rows: list[dict[str, Any]] = []
    layout = "maryland-pdl-mupdf"
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [1], "layouts": {layout: 0}}
        if "Medicaid Pharmacy Program" not in document[0].get_text():
            raise ValueError("Unrecognized Maryland PDL cover")
        for pn, page in enumerate(document):
            if not pn:
                continue
            if "Non-Preferred / Requires Prior Authorization" not in page.get_text():
                raise ValueError(f"Unrecognized Maryland header on page {pn + 1}")
            spans = [s for b in page.get_text("dict")["blocks"] for line in b.get("lines", []) for s in line["spans"]]
            bands: dict[tuple[float, float], list[float]] = {}
            for drawing in page.get_drawings():
                rect = drawing["rect"]
                if rect.height > 5 and .5 < rect.width < 1.5 and 100 < rect.x0 < 450 and rect.y1 < 677:
                    bands.setdefault((round(rect.y0, 1), round(rect.y1, 1)), []).append(rect.x0)
            found: list[dict[str, Any]] = []
            for (top, bottom), edges in sorted(bands.items()):
                if len(edges) != 2:
                    raise ValueError("Unrecognized Maryland product columns")
                left, middle = sorted(edges)
                section = norm_space(page.get_text(clip=fitz.Rect(35, top, left, bottom)))
                found.extend(parse_maryland_cell(spans, left, middle, top, bottom, section, preferred=True))
                found.extend(parse_maryland_cell(spans, middle, 576.5, top, bottom, section, preferred=False))
            if not found:
                raise ValueError(f"Empty Maryland table page {pn + 1}")
            for row in found:
                row["page"] = pn + 1
            rows.extend(found)
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return rows, stats


def parse_virginia_words(words: list[tuple], boundaries: list[float]) -> list[dict[str, Any]]:
    """VA English PDL: full physical rows, with a reference brand that is not a listing."""
    header = sorted([w for w in words if 30 <= w[1] < 35], key=lambda w: w[0])
    if " ".join(w[4] for w in header) != "Drug Name Reference Notes":
        raise ValueError("Unrecognized Virginia English PDL header")
    edges = sorted(set(round(y, 1) for y in boundaries if y > 48))
    body = [w for w in words if 48 < w[1] and w[3] < 765 and 32 <= w[0] < 580]
    if len(edges) < 2 or any(not edges[0] < (w[1] + w[3]) / 2 < edges[-1] for w in body):
        raise ValueError("Unclosed Virginia English PDL rows")
    rows: list[dict[str, Any]] = []
    section = ""
    for lo, hi in zip(edges, edges[1:]):
        cells: list[list[tuple]] = [[], [], []]
        for w in body:
            if lo < (w[1] + w[3]) / 2 < hi:
                cells[0 if w[0] < 275 else 1 if w[0] < 419 else 2].append(w)
        drug, reference, notes = [norm_space(" ".join(w[4] for w in sorted(c, key=lambda w: (round(w[1], 1), w[0])))) for c in cells]
        if drug.startswith("*"):
            if reference or notes:
                raise ValueError("Virginia heading contains product facts")
            section = drug
            continue
        if not drug:
            if reference or notes:
                raise ValueError("Orphaned Virginia reference or notes")
            continue
        flags = [s.strip() for s in notes.split(";") if s.strip()]
        if any(f not in {"AL", "DO", "GR", "OTC", "PA", "QL", "SP", "ST"} for f in flags):
            raise ValueError(f"Unrecognized Virginia notes: {notes}")
        row = {"drug": drug, "tier": None, "notes": notes, "flags": flags,
               "section": section, "generic": drug[0].islower(), "raw": f"{drug} | {reference} | {notes}"}
        if reference:
            row["genericReference"] = reference
        rows.append(row)
    return rows


def extract_virginia_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # installed physical PDF reader
    rows: list[dict[str, Any]] = []
    layout = "virginia-english-pdl-mupdf"
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [1], "layouts": {layout: 0}}
        if "VA Cardinal Care Formulary" not in document[0].get_text():
            raise ValueError("Unrecognized Virginia English PDL cover")
        for pn in range(1, len(document)):
            page = document[pn]
            boundaries = [it[1].y for d in page.get_drawings() for it in d["items"]
                          if it[0] == "l" and abs(it[1].y - it[2].y) < .2 and abs(it[1].x - it[2].x) > 500]
            found = parse_virginia_words(page.get_text("words"), boundaries)
            if not found:
                raise ValueError(f"Empty Virginia table page {pn + 1}")
            for row in found:
                row["page"] = pn + 1
            rows.extend(found)
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return rows, stats


# Virginia Medicaid PDL with SA criteria: Preferred | Non-Preferred | SA Criteria, one product per line,
# names wrapped inside a column, headings in filled bars. The column, not the font, gives the status
# (the menopause page prints preferred products in italics).
VAPDL_BARS = {(0.33, 0.55, 0.83): "category", (0.55, 0.7, 0.89): "class", (0.58, 0.7, 0.84): "class",
              (0.72, 0.8, 0.89): "class", (0.21, 0.37, 0.57): "sub", (0.0, 0.12, 0.38): "sub",
              (0.76, 0.84, 0.61): "schedule", (0.09, 0.21, 0.37): "sub"}
VAPDL_BLUE = (0.0, 1.0, 1.0)  # highlight: "brand is preferred over generic" (p.1)
VAPDL_PLAIN = {(1.0, 1.0, 1.0), (1.0, 1.0, 0.0), (0.84, 0.89, 0.74), VAPDL_BLUE}
VAPDL_CRITERIA_X = 369.0
# First words that only ever continue the product above (checked over the April and October 2026 editions).
VAPDL_CONT_WORDS = {
    "acetate", "acetonide", "and", "cap/susp/tab", "cartridge/vial/pen", "cleanser", "cr", "cream", "generic",
    "inj", "kwikpen", "mcg", "mg", "oint", "ophthalmic", "otc", "pack", "packet", "patch(ql)", "peroxide",
    "powder", "protamine", "rectal", "rx/otc", "sl", "soln", "solution", "spray", "sprinkle", "sulfate",
    "sulfates(authorized", "supp", "supp(age)", "susp", "syringe", "tab", "tabs", "thasone", "transdermal",
    "units/ml", "vial/mdv", "w/codeine", "xr",
}
# "cr/oint/soln", "tab/susp", "U/ml": a run of dosage forms
VAPDL_FORMS_RE = re.compile(r"^(?:cr|tab|oint|susp|pen|u)/")
VAPDL_OPEN_END_RE = re.compile(r"(?:[\-/&]|\b(?:and|or|for|of|with))$", re.I)
VAPDL_NOT_PRODUCTS = {"Generic only class", "All Brands require a SA"}
# A sentence putting every agent of a class behind a clinical SA; conditions are judged separately.
VAPDL_ALL_RE = re.compile(r"\bAll\b(?!\s+non)[^.]{0,120}?\brequire[sd]?\b[^.]*", re.I)
VAPDL_CONDITION_RE = re.compile(r"\bif\b|\bfor children\b|\bover\b|\bunder\b|\bwhen\b|\byears of age\b|\bbrand\b", re.I)
# "Routine PDL edits plus ..." is followed by criteria that may bind preferred agents too.
VAPDL_PLUS_RE = re.compile(r"Routine PDL edits? plus(?!\W+(?:\w+\W+){0,3}?Non[- ]Preferred)", re.I)
VAPDL_PREFERRED_RE = re.compile(r"(?<!non-)(?<!non )\bpreferred (?:\w+ )?(?:agents?|drugs?|products?)\b"
                                r"[^.]{0,80}\b(?:require|must)\b[^.]*", re.I)


def _vapdl_clean(text: str) -> str:
    text = re.sub(r"[\u00ae\u2122\u2666\ue000-\uf8ff]", " ", text)
    text = re.sub(r"(?:(?<=[a-z])|(?<=ER)|(?<=XR)|(?<=DT)|(?<![A-Za-z]))TM(?![A-Za-z])", " ", text)
    return re.sub(r"(?<=\() | (?=[),/])", "", norm_space(text))


class VaPdlState:
    def __init__(self) -> None:
        self.scope: Optional[dict[str, Any]] = None
        self.scopes: list[dict[str, Any]] = []
        self.category = ""
        self.cls: Optional[dict[str, Any]] = None
        self.items: list[dict[str, Any]] = []
        self.open: list[Optional[dict[str, Any]]] = [None, None]  # last product per column

    def head(self, level: str, text: str) -> None:
        self.open = [None, None]
        if level == "category":
            self.category, self.cls, self.scope = text, None, None
            return
        scope = self.scope
        if scope is not None and scope["level"] == level and not scope["items"]:
            # a heading printed over two lines or two bars, before any product
            scope["name"] = f"{scope['name']} {text}" if level == "class" else f"{scope['name']} > {text}"
            return
        scope = {"level": level, "name": text, "category": self.category,
                 "cls": self.cls if level == "sub" else None, "criteria": [], "items": 0}
        if level == "class":
            self.cls = scope
        self.scope = scope
        self.scopes.append(scope)


def parse_virginia_pdl_page(words: list[tuple], fills: list[tuple], state: VaPdlState, page: int) -> None:
    """One page: `words` are PyMuPDF words, `fills` are ((x0, y0, x1, y1), rgb) for every filled shape."""
    header = [w for w in words if 110 < w[1] < 125 and w[4] == "Non-Preferred"]
    footer = [w[1] for w in words if w[1] > 500 and w[4] == "|"]
    if len(header) != 1 or not footer:
        raise ValueError(f"Unrecognised Virginia PDL header or footer on page {page}")
    split = header[0][0] - 4.0
    top, bottom = header[0][3], min(footer)
    bars: list[tuple[tuple[float, ...], str]] = []
    highlights: list[tuple[float, ...]] = []
    for rect, colour in fills:
        if rect[1] < top or rect[3] > bottom + 2:
            continue
        rgb = tuple(round(c, 2) for c in colour)
        if rgb == VAPDL_BLUE:
            highlights.append(rect)
        elif rgb in VAPDL_BARS:
            if rect[2] - rect[0] > 100:
                bars.append((rect, VAPDL_BARS[rgb]))
        elif rgb not in VAPDL_PLAIN and rect[2] - rect[0] > 100 and rect[3] - rect[1] > 6:
            raise ValueError(f"Unknown fill colour {rgb} on Virginia PDL page {page}")

    cells: dict[tuple[str, int], list[tuple]] = {}
    for w in words:
        if not (w[1] > top and w[3] <= bottom + 1):
            continue
        middle = (w[1] + w[3]) / 2
        bar = next((b for b in bars if b[0][1] - 1 <= middle <= b[0][3] + 1
                    and b[0][0] - 30 <= w[0] < b[0][2]), None)
        if bar:
            key = (f"head:{bar[1]}", 0)
        elif w[0] >= VAPDL_CRITERIA_X - 1:
            key = ("criteria", 0)
        else:
            key = ("product", 0 if w[0] < split else 1)
        cells.setdefault(key, []).append(w)

    events: list[tuple[float, int, str, int, list[tuple]]] = []
    for (kind, column), found in cells.items():
        lines: list[list[tuple]] = []
        for w in sorted(found, key=lambda w: (w[1] + w[3]) / 2):
            if lines and (w[1] + w[3]) / 2 - (lines[-1][0][1] + lines[-1][0][3]) / 2 < 5:
                lines[-1].append(w)
            else:
                lines.append([w])
        for line in lines:
            line.sort(key=lambda w: w[0])
            y = (line[0][1] + line[0][3]) / 2
            # a bar sorts ahead of the criteria printed beside it
            events.append((y - 5 if kind.startswith("head:") else y, column, kind, column, line))

    last_y = [-100.0, -100.0]
    for y, _order, kind, column, line in sorted(events, key=lambda e: (e[0], e[1])):
        text = norm_space(" ".join(w[4] for w in line))
        if kind.startswith("head:"):
            level = kind[5:]
            if level == "category" or line[0][0] < 80 and level != "schedule":
                state.head("category", _vapdl_clean(text))
            elif level != "schedule":  # "Preferred (Sch III-VI)" repeats the column header
                state.head(level, text)
            continue
        if state.scope is None:
            raise ValueError(f"Virginia PDL text above any class heading on page {page}: {text}")
        if kind == "criteria":
            state.scope["criteria"].append(text)
            continue
        if column == 0 and max(w[2] for w in line) > split + 8:
            raise ValueError(f"Unrecognised heading or prose on Virginia PDL page {page}: {text}")
        blue = any(r[0] - 1 <= (w[0] + w[2]) / 2 <= r[2] + 1 and r[1] - 1 <= (w[1] + w[3]) / 2 <= r[3] + 1
                   for w in line for r in highlights)
        item = state.open[column]
        first = line[0][4].lower().lstrip("*")
        # a gap over one line pitch is a new paragraph; a page break always leaves room to continue
        near = item is not None and (item["page"] != page or y - last_y[column] < 14)
        if near and (item["text"].count("(") > item["text"].count(")")
                     or VAPDL_OPEN_END_RE.search(item["text"])
                     or (item["text"].endswith(",") and not (len(line) == 1 and re.search("[\u00ae\u2122]$", text)))
                     or text.startswith(("(", ")", "&")) or first[:1].isdigit()
                     or first in VAPDL_CONT_WORDS or VAPDL_FORMS_RE.match(first)):
            item["text"] = f"{item['text']}{'' if item['text'].endswith(('-', '/')) else ' '}{text}"
            item["blue"] = item["blue"] or blue
        else:
            item = {"text": text, "preferred": column == 0, "page": page, "scope": state.scope, "blue": blue}
            state.items.append(item)
            state.open[column] = item
            state.scope["items"] += 1
        last_y[column] = y


def _vapdl_covers(sentence: str, heading: str) -> bool:
    """"All Antisense Oligonucleotides require ..." under Duchenne Muscular Dystrophy is not the class."""
    subject = re.split(r"\brequire", sentence, maxsplit=1)[0].split("(")[0].replace("-", " ").lower()
    heading = heading.replace("-", " ").lower()
    general = {"all", "agents", "drugs"}
    return all(word.rstrip("s") in heading for word in subject.split() if word not in general)


def virginia_pdl_rows(state: VaPdlState) -> list[dict[str, Any]]:
    """Rows, once every page has been read: criteria can follow the products they govern."""
    carried: list[tuple[Optional[dict[str, Any]], str]] = []
    facts: dict[int, tuple[str, list[str], bool]] = {}
    for scope in state.scopes:
        text = norm_space(" ".join(scope["criteria"]))
        parent = scope["cls"]
        unconditional, notes = "", []
        for match in VAPDL_ALL_RE.finditer(text):
            sentence = match.group(0)
            if not re.search(r"\bSA\b|service authorization", sentence, re.I):
                continue
            if VAPDL_CONDITION_RE.search(sentence):
                notes.append(f"Clinical SA only when: {sentence}")
            elif not _vapdl_covers(sentence, f"{parent['name'] if parent else ''} {scope['name']}"):
                notes.append(f"Clinical SA for a subgroup: {sentence}")
            else:
                unconditional = sentence
                # "All CGRPs ..." names a drug family that the class's later sub-blocks also hold
                if parent is not None and re.match(r"All [A-Z0-9]{3,}s?\b", sentence, re.I) \
                        and re.match(r"(?i:all) [A-Z]{3,}", sentence):
                    carried.append((parent, sentence))
        for match in VAPDL_PREFERRED_RE.finditer(text):
            if "do not require" not in match.group(0):
                notes.append(match.group(0))
        if not unconditional:
            unconditional = next((s for p, s in carried if p is not None and p is parent), "")
        marked = any(mark in (scope["name"] + (parent["name"] if parent else "")) for mark in "*\u2666") \
            or bool(VAPDL_PLUS_RE.search(text))
        facts[id(scope)] = (unconditional, list(dict.fromkeys(notes)), marked)

    lines = [_vapdl_clean(i["text"].replace("*", " ")) for i in state.items]
    # ingredients some line lists under their own name
    listed = " | ".join(re.sub(r"\([^)]*\)", " ", line) for line in lines if line[:1].islower())
    rows: list[dict[str, Any]] = []
    for item in state.items:
        scope = item["scope"]
        parent = scope["cls"]
        unconditional, notes, marked = facts[id(scope)]
        names = [scope["category"], parent["name"] if parent else "", scope["name"]]
        heading = " ".join(names[1:])
        section = _vapdl_clean(" > ".join(n.replace("*", " ") for n in names if n))
        for part in re.split(r"\s+&\s+(?=\*)", item["text"]):
            drug = _vapdl_clean(part.replace("*", " ")).rstrip(", ")
            if not drug or drug in VAPDL_NOT_PRODUCTS:
                continue
            preferred = item["preferred"]
            flags = [code for code in ("QL", "ST", "AGE")
                     if re.search(rf"\([^)]*\b{code}\b[^)]*\)", f"{heading} {drug}")]
            row_notes = list(notes) if preferred else []
            if "CLOSED CLASS" in heading:
                row_notes.append("closed class")
            if preferred and unconditional:
                flags.insert(0, "PA")
                row_notes.insert(0, f"every agent needs a clinical SA: {unconditional}")
            extra: dict[str, Any] = {"page": item["page"], "generic": drug[0].islower()}
            if preferred and (marked or "*" in part or notes):
                extra["classCriteria"] = True
                row_notes.append("clinical criteria are printed for this class or product")
            if preferred and item["blue"]:
                extra["genericNonPreferred"] = True
                row_notes.append("highlighted: brand preferred over generic")
            # "Vyvanse (lisdexamfetamine)": the ingredient is no alias when it has a line of its own
            inner = re.search(r"\(([a-z]{5,}(?:[ /-][a-z]+)*)\)", drug)
            if inner and drug[0].isupper() and re.search(rf"\b{re.escape(inner.group(1))}\b", listed):
                extra["ownIngredientRow"] = True
            status = "Preferred" if preferred else "Non-preferred"
            rows.append(pdl_row(drug, preferred, section, row_notes, flags,
                                f"{status} | {section} | {norm_space(part)}", **extra))
    return rows


def extract_virginia_pdl_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore
    layout = "virginia-pdl-criteria-mupdf"
    state = VaPdlState()
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [1], "layouts": {layout: 0}}
        for number in range(1, len(document)):  # p.1 is the general rules and legend
            page = document[number]
            fills = [(tuple(d["rect"]), d["fill"]) for d in page.get_drawings() if d.get("fill") is not None]
            parse_virginia_pdl_page(page.get_text("words"), fills, state, number + 1)
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return virginia_pdl_rows(state), stats


# ---------------------------------------------------------------- state Medicaid PDLs (column layouts)
#
# The 2026-12-22 state PDLs print each class as side-by-side status columns (preferred | non-preferred,
# sometimes a criteria column) with no ruled cells. They share one primitive: spans grouped into
# physical line segments (one per column on a line), then a per-document rule for which column a
# segment belongs to, what starts an item and what continues one.

def page_spans(page: Any) -> list[tuple]:
    """(x0, y0, x1, y1, text, font, size) for every non-blank PyMuPDF span on the page."""
    return [(s["bbox"][0], s["bbox"][1], s["bbox"][2], s["bbox"][3], s["text"], s["font"], s["size"])
            for b in page.get_text("dict")["blocks"] for line in b.get("lines", []) for s in line["spans"]
            if s["text"].strip()]


def line_segments(spans: list[tuple], gap: float = 12.0, cuts: tuple[float, ...] = ()) -> list[dict[str, Any]]:
    """Group spans into physical lines, split where the horizontal gap marks another column or a
    span starts past a known column edge (`cuts`).

    Returns [{x0, x1, y, text, fonts, size}] sorted by (y, x0). Spans that touch are joined without
    a space ("EPI" + "N" + "EPHRINE"), others with one.
    """
    rows: list[list[tuple]] = []
    for s in sorted(spans, key=lambda s: ((s[1] + s[3]) / 2, s[0])):
        mid = (s[1] + s[3]) / 2
        if rows and abs(mid - (rows[-1][0][1] + rows[-1][0][3]) / 2) < 2.5:
            rows[-1].append(s)
        else:
            rows.append([s])
    out: list[dict[str, Any]] = []
    for row in rows:
        row.sort(key=lambda s: s[0])
        seg: list[tuple] = []
        for s in row:
            if seg and (s[0] - seg[-1][2] > gap or any(seg[0][0] < c <= s[0] + 1 for c in cuts)):
                out.append(_segment(seg))
                seg = []
            seg.append(s)
        out.append(_segment(seg))
    return sorted((o for o in out if o["text"]), key=lambda o: (round(o["y"], 1), o["x0"]))


def _segment(spans: list[tuple]) -> dict[str, Any]:
    text = ""
    for i, s in enumerate(spans):
        if i and s[0] - spans[i - 1][2] > 1.5 and not text.endswith(" "):
            text += " "
        text += s[4]
    lead = next(s for s in spans if s[4].strip())
    # `open`: the line ends in a space, as a wrapped sentence's lines do in these PDFs.
    return {"x0": lead[0], "x1": spans[-1][2], "y": min(s[1] for s in spans), "text": norm_space(text),
            "fonts": {s[5] for s in spans if s[4].strip()}, "size": max(s[6] for s in spans),
            "open": spans[-1][4].endswith(" ")}


def _bold(seg: dict[str, Any]) -> bool:
    return all("Bold" in f for f in seg["fonts"])


def pdl_row(drug: str, preferred: bool, section: str, notes: list[str], flags: list[str], raw: str,
            **extra: Any) -> dict[str, Any]:
    status = "Preferred" if preferred else "Non-preferred"
    # The notes never start a segment with "PA": rowFacts reads such a segment as a conditional PA.
    flags = list(dict.fromkeys(([] if preferred else ["PA"]) + flags))
    note = "; ".join([status if preferred else "Non-preferred (requires prior authorization)", *notes])
    return {"drug": drug, "tier": None, "status": status, "notes": note, "flags": flags,
            "section": section, "raw": raw, **extra}


# Line starts that only ever continue the product above (checked over the 2026-08-04 edition).
MN_CONT_RE = re.compile(r"(?:\(|\d|W/|PUMP\b|PEN\b|[a-z])")
MN_ROUTE_ABBREV = [(r"\(TRANSDERM\.?\)", "(TRANSDERMAL)"), (r"\(SUBCUTANE\.?\)", "(SUBCUTANEOUS)"),
                   (r"\(INTRAMUSC\.?\)", "(INTRAMUSCULAR)"), (r"\(INTRAVEN\.?\)", "(INTRAVENOUS)"),
                   (r"\bNEB\b", "NEBULIZER"), (r"\bSOLN\b", "SOLUTION"), (r"\bCONC\b", "CONCENTRATE"),
                   (r"/CLAV\b", "/CLAVULANATE"), (r"\bMED\. ", "MEDICATED "), (r"\(AG\)", "(AUTHORIZED GENERIC)")]


def parse_minnesota_segments(segments: list[dict[str, Any]], section: str) -> tuple[list[dict[str, Any]], str]:
    """MN Uniform PDL: a bold class heading, then Preferred | Nonpreferred lists side by side.

    Each line is one product. A line continues the product above it in that column when it starts
    with "(", a digit, "W/", "PUMP", "PEN" or a lower-case word, or when the line above ended in
    "," "-" "/" "&" or a conjunction. "See ..." notes and "*" footnotes (with their indented lines) are not
    products. The non-preferred column starts at its header (x ~311); preferred text stops by x 301.
    """
    rows: list[dict[str, Any]] = []
    last: dict[int, dict[str, Any]] = {}
    prev: dict[int, dict[str, Any]] = {}
    seen: set[tuple[str, int, str]] = set()
    for seg in segments:
        text = seg["text"]
        # A heading can carry one regular-weight letter ("EPI" + "N" + "EPHRINE"), so test the line start.
        if seg["x0"] < 40 and any("Bold" in f for f in seg["fonts"]):
            if not text.lower().startswith("section"):
                section = norm_space(re.sub(r"\s+section\b.*$", "", text, flags=re.I))
                last, prev = {}, {}
            continue
        if _bold(seg):
            if text in {"Preferred", "Nonpreferred"}:
                if (text == "Preferred") != (seg["x0"] < 305):
                    raise ValueError(f"Minnesota column header out of place: {text} at x={seg['x0']:.0f}")
                last, prev = {}, {}
            continue
        if not section:
            raise ValueError(f"Minnesota product before any class heading: {text}")
        col = 0 if seg["x0"] < 305 else 1
        above, prev[col] = prev.get(col), seg
        if text.upper() == "NONE" or text.startswith("*") or (col == 0 and seg["x0"] > 50):
            continue
        if text.startswith("See "):
            last.pop(col, None)
            continue
        wrapped = bool(MN_CONT_RE.match(text)) or (above is not None and seg["y"] - above["y"] < 16 and
                                                   bool(re.search(r"(?:[,\-/&(]|\b(?:and|or|for|of))$", above["text"], re.I)))
        if wrapped:
            if col not in last:
                if text.startswith("("):
                    raise ValueError(f"Orphaned Minnesota continuation: {text}")
                continue  # the line above was a note, not a product
            row = last[col]
            joiner = "" if row["drug"].endswith("-") else " "
            row["drug"] = norm_space(row["drug"] + joiner + text)
            for pattern, full in MN_ROUTE_ABBREV:
                row["drug"] = re.sub(pattern, full, row["drug"])
            row["raw"] = f"{row['raw'].rsplit(' | ', 1)[0]}{joiner}{text} | {row['status']}"
            continue
        # A product overprinted onto its neighbour ("EXFORGE HCT (ORAL)LOTREL (ORAL)") is two names.
        for part in re.split(r"(?<=\))(?=[A-Z])", text):
            drug = part.strip()
            for pattern, full in MN_ROUTE_ABBREV:
                drug = re.sub(pattern, full, drug)
            if (section, col, drug) in seen:
                continue
            seen.add((section, col, drug))
            row = pdl_row(drug, col == 0, section, [], [], f"{part.strip()} | {'Preferred' if col == 0 else 'Non-preferred'}")
            rows.append(row)
            last[col] = row
    return rows, section


def extract_minnesota_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # installed physical PDF reader
    rows: list[dict[str, Any]] = []
    layout = "minnesota-pdl-mupdf"
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        section = ""
        for pn, page in enumerate(document, start=1):
            segments = line_segments(page_spans(page))
            if not any(_bold(s) and s["text"] == "Preferred" for s in segments):
                stats["skipped_pages"].append(pn)
                continue
            found, section = parse_minnesota_segments(segments, section)
            for row in found:
                row["page"] = pn
            rows.extend(found)
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return rows, stats


IN_NOTE_RE = re.compile(r"^(?:(?:Asthma|COPD)\s+)?(?:ST|QL|AGE|PA)(?![A-Za-z])", re.I)
IN_FLAG_RE = re.compile(r"(?<![A-Za-z])(ST|QL|AGE|PA)(?![A-Za-z])", re.I)


def _in_join(head: str, tail: str) -> str:
    """Join a wrapped line; a line that breaks after a hyphen ("Anti-" / "Anxiety") joins without a space."""
    return norm_space(f"{head}{tail}" if head.rstrip().endswith("-") else f"{head} {tail}")


def _in_cluster_xs(xs: list[float]) -> list[float]:
    out: list[float] = []
    for x in sorted(xs):
        if not out or x - out[-1] > 4:
            out.append(x)
    return out


class IndianaState:
    """Carries the class, per-column criteria headings and the open item across pages."""

    def __init__(self) -> None:
        self.section = ""
        self.class_heading = ""
        self.sub_headings: dict[tuple[str, str], str] = {}  # (column, subclass) -> its criteria heading
        self.box: dict[str, str] = {"name": ""}          # shared by a class's items: names wrap below the first item
        self.previous: tuple[str, dict[tuple[str, str], str]] = ("", {})  # the class before, for "– continued"
        self.headings: dict[str, tuple[str, str]] = {}   # column -> (subsection, criteria heading)
        self.items: dict[str, dict[str, Any]] = {}       # column -> last item
        self.out: list[dict[str, Any]] = []              # every item, in reading order


def parse_indiana_segments(segments: list[dict[str, Any]], bounds: tuple[float, float, float], rules: list[float],
                           state: IndianaState, page: int) -> None:
    """IN SUPDL page: DRUG CLASS | PREFERRED | NON-PREFERRED | PA CRITERIA.

    `bounds` are the x where the PREFERRED, NON-PREFERRED and PA CRITERIA columns start (from the
    header's cell rules; the labels are centred, so they are not used) and `rules` the y of the
    horizontal rules between class rows. A column holds "•" product lists, sometimes two side by
    side. A list's bullets fix its x: a line level with the bullet is a heading ("PA criteria must be
    met for the following:", or a bold-italic subclass), a line at the text indent continues the
    product name, and an "o" line is a note (ST/QL/AGE/PA ...) or, in "adalimumab products"-style
    groups, a product. Bold lines in the class column of one row are the class name.
    """
    pref_start, nonpref_start, pa_start = bounds
    label = [s for s in segments if _bold(s) and s["size"] > 10 and s["text"] == "PA CRITERIA"]
    if not label:
        raise ValueError(f"Unrecognized Indiana table header on page {page}")
    top = label[0]["y"] + 20
    footer = min([s["y"] for s in segments if s["text"].startswith("Effective for FFS and Managed Care")] + [10_000])
    body = [s for s in segments if top < s["y"] < footer and not any(f.startswith("Cambria") for f in s["fonts"])]
    # Read each row's class name (it can wrap below the row's first products) before its products.
    body.sort(key=lambda s: (sum(1 for r in rules if r < s["y"] + 2), s["x0"] >= pref_start, s["y"], s["x0"]))
    bullets = [s for s in body if s["text"] == "•"]
    markers = [s for s in body if s["text"] == "o" and any("Courier" in f for f in s["fonts"])]
    clusters = _in_cluster_xs([b["x0"] for b in bullets])
    # "PA criteria must be met for the following*:" limits PA to what the PA CRITERIA column's
    # "*PA is required for ..." note says (duplicate SSRI/SNRI/NRI therapy, pp.23-24, 28).
    footnotes: list[tuple[float, str]] = []
    pa_lines = [s for s in body if s["x0"] >= pa_start]
    for i, s in enumerate(pa_lines):
        if s["text"].startswith("*"):
            text, last = s["text"], s
            for nxt in pa_lines[i + 1:]:
                if not last.get("open") or abs(nxt["x0"] - s["x0"]) > 2 or nxt["y"] - last["y"] > 14:
                    break
                text, last = f"{text} {nxt['text']}", nxt
            footnotes.append((s["y"], text.lstrip("* ")))
    current: dict[float, dict[str, Any]] = {}   # bullet column -> open item on this page
    heads: dict[float, list[str]] = {}          # bullet column -> [subsection, criteria heading]
    last_head_y: dict[float, tuple[float, bool]] = {}
    class_band: Optional[int] = None
    note_band: Optional[int] = None  # a "*Note: ..." in the class column runs to the row's end

    def column_of(x: float) -> str:
        return "pref" if x < nonpref_start else "nonpref"

    for s in body:
        text = s["text"]
        if s["text"] in {"•", "o"} and (s in bullets or s in markers):
            continue
        x = s["x0"]
        if x < pref_start:
            band = sum(1 for r in rules if r < s["y"] + 2)
            if text.startswith("*"):
                note_band = band
            if _bold(s) and not any("Italic" in f for f in s["fonts"]) and band != note_band:
                if band == class_band:
                    state.section = _in_join(state.section, text)
                else:
                    state.previous = (state.box["name"], state.sub_headings)
                    state.section, state.headings, state.items, state.sub_headings = text, {}, {}, {}
                    state.box = {"name": text}
                    current, heads, last_head_y, class_band = {}, {}, {}, band
                # "<class> – continued" on a later page is the same class: same name, same subclass headings.
                base = re.sub(r"\s*[\-–]\s*continued$", "", state.section, flags=re.I)
                if base != state.section and base == state.previous[0]:
                    state.sub_headings = state.previous[1]
                    state.box["name"] = base
                else:
                    state.box["name"] = state.section
            continue
        if x >= pa_start:
            continue
        if not state.section:
            raise ValueError(f"Indiana product before any drug class on page {page}: {text}")
        col = column_of(x)
        cands = [c for c in clusters if c <= x + 6 and column_of(c) == col]
        if not cands:
            if text in {"N/A", "None", "NONE"} or any("Italic" in f for f in s["fonts"]):
                continue
            raise ValueError(f"Indiana text outside any product list on page {page}: {text}")
        level = [b["x0"] for b in bullets if abs(b["y"] - s["y"]) < 3 and 0 < x - b["x0"] < 25]
        c = max(cands, key=lambda k: (bool(level) and abs(k - max(level)) < 4, k))
        if c not in heads:
            heads[c] = list(state.headings.get(col, ("", "")))
        bullet = any(abs(b["y"] - s["y"]) < 3 and abs(b["x0"] - c) < 4 for b in bullets)
        marker = next((m for m in markers if abs(m["y"] - s["y"]) < 4.5 and c + 5 < m["x0"] < x), None)
        if bullet and IN_NOTE_RE.match(text) and state.items.get(col):
            # A few notes hang off a deeper bullet instead of an "o" (G-CSF: "• ST – trial and ...").
            item = state.items[col]
            item["notes"].append(text)
            item["_last"] = "note"
            current[c] = item
        elif bullet:
            item = {"names": [text], "subs": [], "notes": [], "col": col, "section": state.box,
                    "subsection": heads[c][0], "heading": heads[c][1], "page": page, "_last": "name"}
            current[c] = item
            state.items[col] = item
            state.out.append(item)
        elif marker is not None:
            item = current.get(c) or state.items.get(col)
            if item is None:
                raise ValueError(f"Orphaned Indiana sub-line on page {page}: {text}")
            item["_last"] = "note" if IN_NOTE_RE.match(text) else "sub"
            item["notes" if item["_last"] == "note" else "subs"].append(text)
        elif x < c + 10:
            if text in {"N/A", "None", "NONE"}:
                continue
            italic = any("Italic" in f for f in s["fonts"])
            wrapped = c in last_head_y and s["y"] - last_head_y[c][0] < 14 and last_head_y[c][1] == italic
            if italic:
                # "SSRI-continued" on the next page keeps the SSRI list's criteria heading.
                sub = _in_join(heads[c][0], text) if wrapped else text
                base = re.sub(r"[\s\-–]*continued$", "", sub, flags=re.I)
                heads[c] = [sub, state.sub_headings.get((col, base), "") if base != sub else ""]
            else:
                heads[c][1] = _in_join(heads[c][1], text) if wrapped else text
                if "*" in heads[c][1] and footnotes:
                    note = min(footnotes, key=lambda f: abs(f[0] - s["y"]))[1]
                    heads[c][1] = heads[c][1].split(" | ")[0] + f" | {note}"
            last_head_y[c] = (s["y"], italic)
            if not italic:
                state.sub_headings[(col, heads[c][0])] = heads[c][1]
            state.headings[col] = (heads[c][0], heads[c][1])
            current.pop(c, None)
        else:
            item = current.get(c) or state.items.get(col)
            if item is None:
                raise ValueError(f"Orphaned Indiana continuation on page {page}: {text}")
            if item["_last"] == "note":
                item["notes"][-1] = _in_join(item["notes"][-1], text)
            elif item["_last"] == "sub":
                item["subs"][-1] = _in_join(item["subs"][-1], text)
            else:
                item["names"][-1] = _in_join(item["names"][-1], text)


def indiana_rules(page: Any) -> tuple[tuple[float, float, float], list[float]]:
    """Column starts from the header row's cell rules, and the y of every full-width row rule."""
    rows: dict[int, list[tuple[float, float]]] = {}
    for drawing in page.get_drawings():
        rect = drawing["rect"]
        if rect.height < 2.5 and rect.width > 30:
            rows.setdefault(round(rect.y0), []).append((rect.x0, rect.x1))
    full = sorted((y, sorted(set((round(a), round(b)) for a, b in cells))) for y, cells in rows.items()
                  if len(cells) >= 4 and min(a for a, _ in cells) < 75)
    if not full or len(full[0][1]) != 4:
        raise ValueError("Unrecognized Indiana header rules")
    cells = full[0][1]
    rules: list[float] = []
    for y, _ in full:  # a row border is drawn as two or three rules a few points apart
        if not rules or y - rules[-1] > 5:
            rules.append(y)
    return (cells[1][0] - 1, cells[2][0] - 1, cells[3][0] - 1), rules


def indiana_rows(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for item in items:
        preferred = item["col"] == "pref"
        heading = item["heading"]
        heading, _, footnote = heading.partition(" | ")
        notes = [f"criteria heading: {heading}"] if heading else []
        flags: list[str] = []
        if "*" in heading:
            if not footnote:
                raise ValueError(f"Indiana footnoted heading without its footnote: {heading}")
            notes.append(f"PA only when: {footnote}")
        # PSQC (Point of Sale Quick Check) is an automated prior authorization (SUPDL p.2).
        elif heading and re.search(r"\b(?:PA|PSQC)\b|criteria", heading):
            flags.append("PA")
        elif heading and IN_NOTE_RE.match(heading):
            flags.append(IN_FLAG_RE.search(heading).group(1).upper())
        notes += item["notes"]
        for note in item["notes"]:
            m = IN_FLAG_RE.search(note.split("–")[0].split(" - ")[0])
            if m:
                flags.append(m.group(1).upper())
        name = norm_space(" ".join(item["names"]))
        products = item["subs"] or [name]
        for product in products:
            parts = [d.strip() for d in product.split(";") if d.strip()]
            # "Emsam; Marplan; phenelzine" lists products; "Harvoni 45-200 mg tablet; 33.75 mg-150 mg
            # packet" lists one product's strengths.
            if any(not re.match(r"[A-Za-z]{3}", d) for d in parts):
                parts = [product]
            for drug in parts:
                if drug in {"N/A", "None"}:
                    continue
                raw = " | ".join([drug, "Preferred" if preferred else "Non-preferred", *notes])
                if item["subs"]:
                    raw = f"{name}: {raw}"
                row = pdl_row(drug, preferred, item["section"]["name"], notes, flags, raw, page=item["page"])
                if item["subsection"]:
                    row["subsection"] = item["subsection"]
                rows.append(row)
    return rows


def extract_indiana_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # installed physical PDF reader
    layout = "indiana-supdl-mupdf"
    state = IndianaState()
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            if "NON-PREFERRED" not in page.get_text():
                stats["skipped_pages"].append(pn)
                continue
            bounds, rules = indiana_rules(page)
            spans = page_spans(page)
            # Side-by-side sub-lists sit closer than a column gap; their bullets mark where to cut.
            sublists = tuple(x - 1 for x in _in_cluster_xs([s[0] for s in spans if s[4].strip() == "•"]))
            segments = line_segments(spans, gap=10, cuts=bounds + sublists)
            parse_indiana_segments(segments, bounds, rules, state, pn)
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return indiana_rows(state.out), stats


SC_BULLET = ""  # Wingdings bullet
# A line in a product list continues the product above when it starts like the rest of a name...
SC_CONT_START_RE = re.compile(r"[a-z(\d]")
# ...or when the line above stopped mid-phrase.
SC_OPEN_END_RE = re.compile(r"(?:[,/\-–(]|\b(?:for|of|and|or|with|generic|all|except|by))$", re.I)
# Where a product line's own note starts: "... – Clinical Criteria Applies", "... covered ≤ 12 years of
# age ...", "... *all except 625 mg ...", "... (generic for Diabeta). Note: ...".
SC_QUALIFIER_RE = re.compile(r"\s+–\s+(?!\d)|\)\s*-\s+(?=all\b)|\s+(?=covered\s)|\s+(?=\*)|(?<=\))\.\s+(?=Note:)")


def _sc_bold(seg: dict[str, Any]) -> bool:
    fonts = [f for f in seg["fonts"] if "Wingdings" not in f]
    return bool(fonts) and all("Bold" in f for f in fonts)


def _sc_open(text: str) -> bool:
    return text.count("(") > text.count(")") or bool(SC_OPEN_END_RE.search(text.rstrip()))


class SouthCarolinaState:
    def __init__(self) -> None:
        self.headings: list[str] = []          # bold lines since the last table header
        self.section = ""
        self.class_notes: list[str] = []
        self.split: Optional[float] = None    # x between the PREFERRED and NON-PREFERRED lists
        self.ndc = False                       # a supplies table: product | National Drug Codes Covered
        self.items: list[dict[str, Any]] = []  # products of the open class
        self.last: dict[str, dict[str, Any]] = {}  # column -> last product or note line
        self.out: list[dict[str, Any]] = []


def _sc_flush(state: SouthCarolinaState) -> None:
    """Emit the open class's rows: a column note naming a product goes on that product, others on all."""
    if not state.items:
        return
    loose: list[str] = []
    products = [i for i in state.items if i["kind"] == "product"]
    for item in state.items:
        if item["kind"] != "note":
            continue
        lead = item["text"].split(" – ")[0].split(" - ")[0].strip().lower()
        owners = [p for p in products if p["text"].lower().startswith(lead)] if lead else []
        if owners:
            for owner in owners:
                owner["notes"].append(item["text"])
        elif item["text"] not in loose:
            loose.append(item["text"])
    criteria_all = any(re.search(r"clinical criteria appl(?:y|ies) to all", n, re.I) for n in state.class_notes)
    for item in products:
        parts = SC_QUALIFIER_RE.split(item["text"], maxsplit=1)
        drug = parts[0].rstrip(")") + ")" if parts[0].count("(") > parts[0].count(")") else parts[0]
        drug = re.sub(r"\s*\(see below\)", "", drug)
        tail = parts[1].strip() if len(parts) > 1 else ""
        notes = ([tail] if tail else []) + item["notes"] + [f"class note: {n}" for n in state.class_notes + loose]
        # "Clinical Criteria Applies" is South Carolina's clinical prior authorization.
        flags = ["PA"] if criteria_all or re.search(r"clinical criteria", tail, re.I) else []
        raw = " | ".join([state.section, item["text"], "Preferred" if item["col"] == "pref" else "Non-preferred",
                          *item["notes"]])
        state.out.append(pdl_row(drug.strip(), item["col"] == "pref", state.section, notes, flags, raw,
                                 page=item["page"]))
    state.items = []


def parse_southcarolina_spans(spans: list[tuple], state: SouthCarolinaState, page: int) -> None:
    """SC Medicaid PDL (Prime Therapeutics): a bold upper-case class heading, optional bold class
    notes ("Clinical Criteria applies to all medications in this class", "Removed: ..."), then
    PREFERRED | NON-PREFERRED lists side by side. Each product starts with a Wingdings bullet; a line
    without one continues the product above when it starts in lower case, "(" or a digit, or when
    the line above stopped mid-phrase (open parenthesis, "generic for", a trailing comma). Any
    other unbulleted line is a note ("Journavx – 18 years of age and older: ...").
    """
    labels = {s[4].strip(): s for s in spans if s[4].strip() in ("PREFERRED", "NON-PREFERRED") and "Bold" in s[5]}
    if "PREFERRED" in labels and "NON-PREFERRED" in labels:
        state.split = (labels["PREFERRED"][2] + labels["NON-PREFERRED"][0]) / 2
    footer = min([s[1] for s in spans if s[4].startswith("©")] + [10_000])
    split = state.split if state.split is not None else 10_000
    body = [s for s in spans if 100 < s[1] < footer]
    # A small superscript "1" marks biosimilar-step products ("Non-Preferred products marked with the
    # number one ..."); it sits off the line's midline, so take it out and tag the product beside it.
    supers = [s for s in body if s[4].strip().isdigit() and s[6] < 8]
    body = [s for s in body if s not in supers]
    segments = line_segments(body, gap=1000, cuts=(split,))
    lines: dict[float, list[dict[str, Any]]] = {}
    for g in segments:
        lines.setdefault(round(g["y"], 1), []).append(g)
    for y in sorted(lines):
        line = sorted(lines[y], key=lambda g: g["x0"])
        text = " ".join(g["text"] for g in line)
        ndc_header = len(line) == 2 and line[1]["text"] == "National Drug Codes Covered" and all(_bold(g) for g in line)
        if ndc_header or ([g["text"] for g in line] == ["PREFERRED", "NON-PREFERRED"] and all(_bold(g) for g in line)):
            # A new table: the class is the last upper-case heading; the mixed-case ones are its notes.
            # The diabetic-supply pages list covered products against their NDCs instead (pp.61-62).
            if ndc_header:
                _sc_flush(state)
                if state.headings:
                    state.class_heading = [h for h in state.headings if h == h.upper()][-1]
                    state.class_notes = [h for h in state.headings if h != h.upper()]
                    state.headings = []
                state.section = f"{state.class_heading} – {line[0]['text']}"
            state.ndc = ndc_header
            if not ndc_header and state.headings:
                _sc_flush(state)
                caps = [h for h in state.headings if h == h.upper()]
                if not caps:
                    raise ValueError(f"South Carolina table without a class heading on page {page}")
                state.section = state.class_heading = caps[-1]
                state.class_notes = [h for h in state.headings if h != h.upper()]
                state.headings = []
            state.last = {}
            continue
        first = line[0]
        heading = SC_BULLET not in text and first["x0"] < 60 and _bold(first)
        if heading or (state.headings and SC_BULLET not in text):
            # Between a class heading and its table: a heading, or a class note (possibly wrapped).
            caps = heading and text == text.upper()
            prev = state.headings[-1] if state.headings else ""
            if prev and prev != prev.upper() and not caps and (text[:1].islower() or not heading):
                state.headings[-1] = norm_space(f"{prev} {text}")
            else:
                state.headings.append(text)
            continue
        for g in line:
            col = "pref" if g["x0"] < split else "nonpref"
            if not state.section or state.split is None:
                raise ValueError(f"South Carolina product before any table on page {page}: {g['text']}")
            pieces = g["text"].split(SC_BULLET)
            head, rest = pieces[0].strip(), [p.strip() for p in pieces[1:]]
            if state.ndc and col == "nonpref":
                owner = state.last.get("pref")
                if owner is None or abs(owner["y"] - g["y"]) > 3 or len(rest) != 1:
                    raise ValueError(f"South Carolina NDC without its product on page {page}: {g['text']}")
                owner["notes"].append(f"NDC {rest[0]}")
                continue
            if head:
                last = state.last.get(col)
                # After a product, an unbulleted line continues it ("Pen/injection", "OTC", "Criteria
                # Applies") unless it reads as a note: it has " – " or ":", or it is bold under a line with no bold.
                note_like = " – " in head or ":" in head or (_sc_bold(g) and not last.get("bold")) if last else True
                if last is not None and last["kind"] == "product" and (
                        SC_CONT_START_RE.match(head) or _sc_open(last["text"]) or not note_like):
                    last["text"] = norm_space(f"{last['text']} {head}")
                    last["bold"] = last["bold"] or any("Bold" in f for f in g["fonts"])
                elif last is not None and last["kind"] == "note" and g["y"] - last["y"] < 16:
                    last["text"] = norm_space(f"{last['text']} {head}")
                    last["y"] = g["y"]
                else:
                    item = {"kind": "note", "text": head, "col": col, "page": page, "y": g["y"]}
                    state.items.append(item)
                    state.last[col] = item
            for piece in rest:
                if not piece or piece.upper() == "NONE":
                    continue
                item = {"kind": "product", "text": piece, "col": col, "notes": [], "page": page,
                        "bold": any("Bold" in f for f in g["fonts"]),
                        "y": g["y"]}
                state.items.append(item)
                state.last[col] = item
            marks = [m[4].strip() for m in supers if abs(m[1] - g["y"]) < 6 and g["x0"] <= m[0] <= g["x1"] + 2]
            owner = state.last.get(col)
            if marks and owner is not None and owner["kind"] == "product":
                owner["notes"] += [f"marked {m} (see class note)" for m in marks]


def extract_southcarolina_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # installed physical PDF reader
    layout = "southcarolina-pdl-mupdf"
    state = SouthCarolinaState()
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            spans = page_spans(page)
            if state.split is None and not any(s[4].strip() == "NON-PREFERRED" for s in spans):
                stats["skipped_pages"].append(pn)
                continue
            parse_southcarolina_spans(spans, state, pn)
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
        _sc_flush(state)
    return state.out, stats


def page_word_spans(page: Any) -> list[tuple]:
    """PyMuPDF words as (x0, y0, x1, y1, text, font, size), each with the font of the span it sits in.

    For PDFs whose spans run across columns ("... Syringe Kit)  Factor IX ..." is one span in the
    Louisiana PDL), words are the unit that respects the column edges.
    """
    spans = page_spans(page)
    out: list[tuple] = []
    for x0, y0, x1, y1, text, *_ in page.get_text("words"):
        mx, my = (x0 + x1) / 2, (y0 + y1) / 2
        home = next((s for s in spans if s[0] - 0.5 <= mx <= s[2] + 0.5 and s[1] - 0.5 <= my <= s[3] + 0.5), None)
        out.append((x0, y0, x1, y1, text, home[5] if home else "", home[6] if home else 0.0))
    return out


LA_SUBHEAD_RE = re.compile(r"^[A-Z][A-Z &/-]+$")


class LouisianaState:
    def __init__(self) -> None:
        self.box: dict[str, str] = {"name": ""}  # shared by a class's rows: the name can wrap below them
        self.class_y: Optional[float] = None
        self.parts: list[str] = []
        self.subsections: dict[str, str] = {}
        self.last: dict[str, dict[str, Any]] = {}
        self.items: list[dict[str, Any]] = []


def parse_louisiana_segments(segments: list[dict[str, Any]], state: LouisianaState, page: int,
                             cuts: tuple[float, float] = (182.0, 429.0)) -> None:
    """LA PDL/NPDL: Descriptive Therapeutic Class | Drugs on PDL | Drugs on NPDL which Require PA.

    One product per line; a line that starts with "(" or lower case, or follows a line with an open
    parenthesis, continues the product above. Bold lines in the class column are the class name
    (it wraps, and "<class> Continued (...)" carries it over a page break); the "*Criteria"-style
    links under it are skipped. Bold upper-case lines in a drug column ("ORAL AGENTS") head the
    products below them.
    """
    ordered: list[dict[str, Any]] = []
    for g in sorted(segments, key=lambda g: g["y"]):
        # A class name can sit 0.2pt below its first products; read a physical row left to right.
        if ordered and g["y"] - ordered[-1][0]["y"] < 2:
            ordered[-1].append(g)
        else:
            ordered.append([g])
    for g in [g for row in ordered for g in sorted(row, key=lambda g: g["x0"])]:
        text, x = g["text"], g["x0"]
        if x < cuts[0]:
            if not _bold(g):
                continue  # "*Request Form", "*Criteria", "*POS Edits" links
            name = re.sub(r"[\s\-–]*\b(?:Continued|Cont\.)(?:\s.*)?$", "", text, flags=re.I)
            if state.class_y is not None and g["y"] - state.class_y < 22:
                # A wrapped name, or "ALLERGY" over "Antihistamines – First Generation".
                if name:
                    prev = state.parts[-1]
                    state.parts.append(name)
                    joiner = " – " if prev == prev.upper() and name != name.upper() else " "
                    state.box["name"] = norm_space(f"{state.box['name']}{joiner}{name}")
            else:
                state.parts = [name]
                state.box = {"name": name}
                state.subsections, state.last = {}, {}
            state.class_y = g["y"]
            continue
        col = "pdl" if x < cuts[1] else "npdl"
        if not state.box["name"]:
            raise ValueError(f"Louisiana product before any class on page {page}: {text}")
        if text.upper() == "NONE" or re.fullmatch(r"\(Preferred agents listed on page \d+\)", text):
            continue  # the tail of "<class> Continued (Preferred agents listed on page N)"
        if _bold(g) and LA_SUBHEAD_RE.match(text):
            state.subsections[col] = text
            state.last.pop(col, None)
            continue
        last = state.last.get(col)
        if last is not None and (text[:1] in "(" or text[:1].islower() or last["text"].count("(") > last["text"].count(")")):
            last["text"] = norm_space(f"{last['text']} {text}")
            continue
        item = {"text": text, "col": col, "section": state.box, "subsection": state.subsections.get(col, ""),
                "page": page}
        state.items.append(item)
        state.last[col] = item


def louisiana_rows(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    rows = []
    for item in items:
        text = item["text"]
        aside = r"\((See [^)]*)\)"
        notes = re.findall(aside, text)
        drug = norm_space(re.sub(r"\s*" + aside, "", text).replace("®", "").replace("™", ""))
        preferred = item["col"] == "pdl"
        raw = " | ".join([text, "Drugs on PDL" if preferred else "Drugs on NPDL which Require Prior Authorization (PA)"])
        extra = {"subsection": item["subsection"]} if item["subsection"] else {}
        rows.append(pdl_row(drug, preferred, item["section"]["name"], notes, [], raw, page=item["page"], **extra))
    return rows


def extract_louisiana_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # installed physical PDF reader
    layout = "louisiana-pdl-mupdf"
    state = LouisianaState()
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            words = page_word_spans(page)
            header = [w for w in words if w[4] == "NPDL" and w[1] < 70]
            if not header:
                stats["skipped_pages"].append(pn)  # cover page; pp.70-72 list agents with POS edits, not PDL status
                continue
            top = header[0][3] + 4
            footer = min([w[1] for w in words if w[4] == "Additional" and w[1] > 500] + [10_000])
            body = [w for w in words if top < w[1] < footer - 1]
            state.class_y = None
            parse_louisiana_segments(line_segments(body, gap=1000, cuts=(182.0, 429.0)), state, pn)
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return louisiana_rows(state.items), stats


AR_LIST_RE = re.compile(r"^(NON-PREFERRED|PREFERRED)\b\s*(.*)$")


class ArkansasState:
    def __init__(self) -> None:
        self.pending: list[tuple[float, str]] = []  # bold upper-case lines since the last list
        self.section = ""
        self.class_notes: list[str] = []
        self.status: Optional[str] = None          # "pref" / "nonpref" while a list is open
        self.list_label = ""
        self.last: Optional[dict[str, Any]] = None
        self.items: list[dict[str, Any]] = []
        self.done = False


def parse_arkansas_segments(segments: list[dict[str, Any]], state: ArkansasState, page: int) -> None:
    """AR Medicaid PDL (Prime Therapeutics): one column. A bold upper-case class heading (it can
    wrap) sits directly above an "Updated: <date>" line; bold "PREFERRED ..." / "NON-PREFERRED ..."
    lines open a list ("PREFERRED AGENTS", "NON-PREFERRED AGENTS WITH CRITERIA", "PREFERRED MAT
    INJECTABLES – NO PA REQUIRED (PHARMACY)"); each product starts with a Wingdings bullet and
    wraps at a deeper indent. "*" after a product marks clinical criteria. The revision history
    at the end is not read.
    """
    for g in segments:
        text, bullet = g["text"], SC_BULLET in g["text"]
        if state.done:
            return
        if not bullet and _bold(g) and text == "REVISION HISTORY":
            state.done = True
            return
        if text.startswith("Updated:") or text.startswith("Effective"):
            # The class is the run of bold upper-case lines just above; earlier ones are categories.
            run: list[str] = []
            last_y = g["y"]
            for y, line in reversed(state.pending):
                if last_y - y > 32 or (run and last_y - y > 20):
                    break
                run.insert(0, line)
                last_y = y
            if not run:
                raise ValueError(f"Arkansas 'Updated' line without a class heading on page {page}")
            state.section = norm_space(" ".join(run))
            state.pending, state.class_notes, state.status, state.last = [], [], None, None
            continue
        list_head = AR_LIST_RE.match(text) if not bullet and _bold(g) and text == text.upper() else None
        if list_head and g["x0"] < 60:
            # Bold lines between two lists of one class are its notes ("MAY BILL THROUGH PHARMACY ...").
            state.class_notes = state.class_notes + [line for _, line in state.pending]
            state.pending = []
            state.status = "pref" if list_head.group(1) == "PREFERRED" else "nonpref"
            state.list_label, state.last = text, None
            continue
        if not bullet and _bold(g) and text == text.upper() and g["x0"] < 60:
            if state.last is not None and state.last["text"].endswith(("IS", "–", "-")):
                state.last["text"] = norm_space(f"{state.last['text']} {text}")  # "... UNTIL NO MORE PRODUCT IS" / "AVAILABLE ON THE MARKET"
                continue
            state.pending.append((g["y"], text))
            state.status, state.last = None, None
            continue
        if bullet:
            if not state.section or state.status is None:
                raise ValueError(f"Arkansas product outside a PREFERRED/NON-PREFERRED list on page {page}: {text}")
            for piece in [p.strip() for p in text.split(SC_BULLET)[1:]]:
                if piece and piece.upper() != "NONE":
                    state.last = {"text": piece, "col": state.status, "section": state.section,
                                  "label": state.list_label, "notes": state.class_notes, "page": page}
                    state.items.append(state.last)
            continue
        if state.last is not None and g["x0"] > 60:
            state.last["text"] = norm_space(f"{state.last['text']} {text}")
        elif state.section and state.status is None and not _bold(g):
            state.class_notes.append(text)  # "*See Preferred Drug List for ..."


def arkansas_rows(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    rows = []
    for item in items:
        text = item["text"]
        head, tail = text, ""
        for m in re.finditer(r" – ", text):  # "SUBOXONE film (...) – BRAND ONLY", not "(interferon beta – 1b kit)"
            if text[:m.start()].count("(") == text[:m.start()].count(")"):
                head, tail = text[:m.start()], text[m.end():]
                break
        # "*" marks clinical criteria; it can sit mid-name ("temazepam 7.5 mg* and 22.5 mg capsule")
        # or before a remark ("BUTRANS (buprenorphine)* BRAND ONLY").
        criteria = "*" in head
        drug = norm_space(head.replace("*", ""))
        remark = re.match(r"^(.*\))\s*\*\s*([A-Z][A-Za-z ]+)$", head)
        if remark and not remark.group(2).startswith("and "):
            drug, tail = remark.group(1), "; ".join(t for t in (remark.group(2), tail) if t)
        notes = ([tail] if tail else []) + ([f"list: {item['label']}"] if item["label"] else [])
        if criteria:
            notes.append("* may be subject to clinical criteria")
        notes += [f"class note: {n}" for n in item["notes"]]
        flags = ["PA"] if criteria or "WITH CRITERIA" in item["label"] else []
        raw = " | ".join([item["section"], item["label"], text])
        rows.append(pdl_row(drug, item["col"] == "pref", item["section"], notes, flags, raw, page=item["page"]))
    return rows


def extract_arkansas_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # installed physical PDF reader
    layout = "arkansas-pdl-mupdf"
    state = ArkansasState()
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            spans = page_spans(page)
            footer = min([s[1] for s in spans if s[4].startswith("Orange Text = Important")] + [10_000])
            segments = line_segments([s for s in spans if s[1] < footer - 1], gap=1000)
            if state.done or (not state.section and not any(t["text"].startswith("Updated:") for t in segments)):
                stats["skipped_pages"].append(pn)
                continue
            parse_arkansas_segments(segments, state, pn)
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return arkansas_rows(state.items), stats


ID_FLAGS = {"CC", "QTY", "AGE", "DS", "PC", "PAD", "NR"}
ID_FLAG_RE = re.compile(r"\{([A-Z, ]+)\}")
ID_WRAP_START_RE = re.compile(r"(?:fumarate|disoproxil|alafenamide|solution|suspension|injection|pack)\b")
# An ask may name its products first ("topiramate: ICD-10 diagnosis of ...").
ID_DIAGNOSIS_ONLY_RE = re.compile(r"(?:[^:.]{1,60}: )?ICD-10 diagnosis of [^.]*\bsubmitted with pharmacy claim")


def page_spans_marked(page: Any) -> list[tuple]:
    """page_spans, with superscript text wrapped in braces ("fentanyl transdermal {CC}")."""
    out = []
    for b in page.get_text("dict")["blocks"]:
        for line in b.get("lines", []):
            for sp in line["spans"]:
                if not sp["text"].strip():
                    continue
                text = sp["text"]
                if sp["flags"] & 1:
                    text = "{" + text.strip() + "} "
                out.append((sp["bbox"][0], sp["bbox"][1], sp["bbox"][2], sp["bbox"][3], text, sp["font"], sp["size"]))
    return out


def _id_split_flags(text: str) -> tuple[str, list[str]]:
    flags: list[str] = []
    for m in ID_FLAG_RE.finditer(text):
        for token in re.split(r"[,\s]+", m.group(1)):
            if token in ID_FLAGS and token not in flags:
                flags.append(token)
            elif token and token not in ID_FLAGS:
                raise ValueError(f"Unknown Idaho flag {token!r} in {text!r}")
    return norm_space(ID_FLAG_RE.sub(" ", text)).rstrip(" ,"), flags


class IdahoState:
    def __init__(self) -> None:
        self.box: dict[str, Any] = {"name": "", "flags": [], "criteria": []}
        self.heading_y: Optional[float] = None
        self.sub: Optional[dict[str, Any]] = None  # shaded subclass row: {name, flags, y, criteria}
        self.last: dict[str, dict[str, Any]] = {}
        self.items: list[dict[str, Any]] = []


def parse_idaho_segments(segments: list[dict[str, Any]], is_heading: Callable[[dict[str, Any]], bool],
                         cols: tuple[float, float, float], state: IdahoState, page: int,
                         is_subheading: Callable[[dict[str, Any]], bool] = lambda g: False) -> None:
    """ID Medicaid PDL: a class heading (outside the table's cells, with superscript criteria codes
    such as CC, QTY, AGE), a header row, then Preferred Agents | Non-Preferred Agents | Additional
    Criteria. A product line starts at its column's left edge and wraps 3.6pt further in. The
    criteria column is kept whole on every row of the class. A shaded full-width row inside the
    table ("Cholinesterase Inhibitors") heads the products below it.
    """
    pref_x, nonpref_x, crit_x = cols
    for g in segments:
        text = g["text"]
        if text.startswith("Preferred Agents") and "Non-Preferred" in " ".join(
                t["text"] for t in segments if abs(t["y"] - g["y"]) < 2):
            state.last = {}
            continue
        if is_subheading(g):
            name, flags = _id_split_flags(text)
            sub = state.sub
            if sub is not None and g["y"] - sub["y"] < 14:
                sub["name"] = norm_space(f"{sub['name']} {name}")
                sub["flags"] += [f for f in flags if f not in sub["flags"]]
                sub["y"] = g["y"]
            else:
                state.sub = {"name": name, "flags": flags, "y": g["y"], "criteria": []}
            state.last = {}
            continue
        if g["x0"] < nonpref_x - 1 and is_heading(g):
            # A code that wraps onto its own line under the heading is not superscript ("QTY", p.3).
            name, flags = _id_split_flags(re.sub(r"^((?:CC|QTY|AGE|DS|PC|PAD|NR)(?:,\s*(?:CC|QTY|AGE|DS|PC|PAD|NR))*)$",
                                                 r"{\1}", text))
            if state.heading_y is not None and g["y"] - state.heading_y < 14:
                state.box["name"] = norm_space(f"{state.box['name']} {name}") if name else state.box["name"]
                state.box["flags"] += [f for f in flags if f not in state.box["flags"]]
            else:
                state.box = {"name": name, "flags": flags, "criteria": []}
                state.last, state.sub = {}, None
            state.heading_y = g["y"]
            continue
        if text.startswith("Non-Preferred Agents"):
            # "Non-Preferred Agents CC" (pp.3-4): that class code is about this column only.
            state.box.setdefault("nonpref_only", set()).update(_id_split_flags(text)[1])
            continue
        if text.startswith("Additional Criteria"):
            continue
        if not state.box["name"]:
            raise ValueError(f"Idaho product before any class on page {page}: {text}")
        if g["x0"] >= crit_x - 1:
            body = text.lstrip("■").strip()
            # A criteria cell is level with the subclass it governs, so the subclass keeps its own copy.
            for crit in [state.box["criteria"]] + ([state.sub["criteria"]] if state.sub else []):
                if text.startswith("■") or not crit:
                    crit.append(body)
                else:
                    crit[-1] = norm_space(f"{crit[-1]} {body}")
            continue
        col, start = ("pref", pref_x) if g["x0"] < nonpref_x - 1 else ("nonpref", nonpref_x)
        last = state.last.get(col)
        # Wraps sit 3.4-3.8pt in; a few products start up to 2.5pt in, so read the word as well.
        wrapped = g["x0"] > start + 3 or (g["x0"] > start + 2 and re.match(r"[a-z(\d]", text))
        # Some wraps (HIV combinations, p.23) start at the column edge; read the text instead.
        if last is not None and not wrapped:
            prev = ID_FLAG_RE.sub("", last["text"]).rstrip()
            # A brand name followed by "(" starts a new product even after an unclosed parenthesis
            # ("INVOKAMET XR (canagliflozin/metformin" has none in the source, p.25).
            new_brand = re.match(r"[A-Z][A-Z0-9 .-]+ \(", text)
            wrapped = bool((prev.count("(") > prev.count(")") and not new_brand)
                           or re.search(r"[-/,]$|\b(?:and|or)$", prev)
                           or text.startswith("(") or ID_WRAP_START_RE.match(text))
        if wrapped and last is not None:
            last["text"] = norm_space(f"{last['text']} {text}")
            continue
        if wrapped:
            raise ValueError(f"Orphaned Idaho continuation on page {page}: {text}")
        item = {"text": text, "col": col, "section": state.box, "page": page, "sub": state.sub}
        state.items.append(item)
        state.last[col] = item


def _id_criteria_spare_preferred(criteria: list[str]) -> bool:
    """True when the class's criteria ask nothing of a preferred product beyond a diagnosis code on the
    claim (p.1: "Some preferred agents require an ICD-10 diagnosis code") and say so: every block is for
    non-preferred agents, a diagnosis code, a form link, or an age, quantity or medical-benefit limit.
    """
    spared = False
    for block in criteria:
        head, *asks = [part.strip() for part in block.split("\uf076")]
        if head.startswith("Criteria for Non-Preferred Agent") or (
                head.startswith(("Clinical Criteria", "Criteria for Preferred Agent"))
                and asks and all(ID_DIAGNOSIS_ONLY_RE.fullmatch(ask) for ask in asks)):
            spared = True
        elif not head.startswith(("Link to", "Age Limit", "Quantity Limit", "PAD Criteria")):
            return False
    return spared


def _id_own_pc_is_diagnosis_only(criteria: list[str]) -> bool:
    """A preferred product's own PC marker asks for no prior authorization when the criteria level with
    it print what a preferred agent needs and that is only a diagnosis code.
    """
    return _id_criteria_spare_preferred(criteria) and any(
        block.startswith("Criteria for Preferred Agent") for block in criteria)


def idaho_rows(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    rows = []
    mapping = {"QTY": "QL", "AGE": "AGE"}
    for item in items:
        box, sub = item["section"], item["sub"] or {"name": "", "flags": []}
        drug, flags = _id_split_flags(item["text"])
        flags += [f for f in sub["flags"] if f not in flags]
        # CC (class/clinical criteria), DS (drug-specific) and PC (criteria for a preferred agent)
        # are prior-authorization criteria; QTY and AGE are quantity and age limits (PDL p.1 legend).
        class_codes = [f for f in box["flags"] if f not in flags]
        dropped: list[str] = []
        if item["col"] == "pref":
            spared = {"CC", "DS", "PC"} if _id_criteria_spare_preferred(box["criteria"]) else box.get("nonpref_only", set())
            dropped = [f for f in class_codes if f in spared]
            class_codes = [f for f in class_codes if f not in spared]
        codes = flags + class_codes
        own = item["sub"]["criteria"] if item["sub"] else box["criteria"]
        code_only = item["col"] == "pref" and "PC" in codes and _id_own_pc_is_diagnosis_only(own)
        if code_only:
            codes = [f for f in codes if f != "PC"]
            dropped.append("PC")
        out = []
        for code in codes:
            flag = "PA" if code in {"CC", "DS", "PC"} else mapping.get(code)
            if flag and flag not in out:
                out.append(flag)
        notes = []
        if flags:
            notes.append(f"codes: {', '.join(flags)}")
        if box["flags"]:
            notes.append(f"class codes: {', '.join(box['flags'])}")
        if box["criteria"]:
            notes.append("criteria: " + " | ".join(box["criteria"]))
        raw = " | ".join([t for t in (box["name"], sub["name"]) if t] + [
            item["text"], "Preferred Agents" if item["col"] == "pref" else "Non-Preferred Agents"])
        extra = {"subsection": sub["name"]} if sub["name"] else {}
        if dropped and "PA" not in out:
            extra["classCriteria"] = True  # the audit reads a PA claim here as unsettled, not as wrong
            if code_only:
                extra["diagnosisCodeOnly"] = True  # a claim that states the diagnosis agrees with the list
        rows.append(pdl_row(drug, item["col"] == "pref", box["name"], notes, out, raw, page=item["page"], **extra))
    return rows


def extract_idaho_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # installed physical PDF reader
    layout = "idaho-pdl-mupdf"
    state = IdahoState()
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        cols: Optional[tuple[float, float, float]] = None
        for pn, page in enumerate(document, start=1):
            drawings = [d for d in page.get_drawings() if d.get("fill")]
            header = sorted({round(d["rect"].x0, 1) for d in drawings
                             if abs(d["fill"][2] - 0.6) < 0.01 and abs(d["fill"][0] - 0.129) < 0.01})
            if len(header) == 3:
                cols = (header[0], header[1], header[2])
            if cols is None:
                stats["skipped_pages"].append(pn)  # p.1: general information
                continue
            # Product cells in the preferred column are filled; a class heading sits outside them.
            cells = [d["rect"] for d in drawings if d["rect"].x0 < cols[1] - 1 and d["rect"].height > 5 and d["rect"].width > 5]
            spans = page_spans_marked(page)
            footer = min([s[1] for s in spans if re.search(r"Page \d+ of \d+", s[4])] + [740])
            body = [s for s in spans if 100 < s[1] < footer - 1]
            segments = line_segments(body, gap=10, cuts=(cols[1] - 1, cols[2] - 1))

            # A subclass row is shaded light blue across the preferred and non-preferred cells alike.
            blue = [d["rect"] for d in drawings if 0.8 < d["fill"][0] < 0.9 and d["fill"][2] > 0.9 and d["rect"].height > 5]
            shaded = [r for r in blue if r.x0 < cols[0] + 2
                      and any(abs(o.x0 - cols[1]) < 2 and abs(o.y0 - r.y0) < 1 for o in blue)]

            def is_heading(g: dict[str, Any]) -> bool:
                mid = g["y"] + 5
                return not any(r.y0 - 1 <= mid <= r.y1 + 1 for r in cells)

            def is_subheading(g: dict[str, Any]) -> bool:
                mid = g["y"] + 5
                return g["x0"] < cols[2] - 1 and any(r.y0 - 1 <= mid <= r.y1 + 1 for r in shaded)

            state.heading_y = None
            parse_idaho_segments(segments, is_heading, cols, state, pn, is_subheading)
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return idaho_rows(state.items), stats


# Montana PDL markers (repeated in each class's Limitations column): % clinical criteria, # quantity
# limit (#1 one dose a day), @ alternative dosage forms require PA, * generic available without PA.
MT_MARK_RE = re.compile(r"(?<![\d.])([%#@*]+)(1?)(?=\s|$|[)/])")
MT_CLASS_PA_RE = re.compile(r"clinical criteria appl(?:y|ies) to (?:this |the )?class", re.I)
MT_CLASS_QL_RE = re.compile(r"quantity limits? appl(?:y|ies) to (?:this |the )?class", re.I)
# "Requires clinical PA if > 26 years old." / "PA for class required for members eight and under"
MT_AGE_NOTE_RE = re.compile(r"(?=.*\b(?:requires?\b.*\bPA|PA\b.*\brequired)\b).*\b(?:years? old|years of age|and under|and younger|and older)\b", re.I)
MT_AGE_NAME_RE = re.compile(r"\([<>]=?\s*\d+\s*y\.?o\.?\)", re.I)


def _mt_split_marks(text: str) -> tuple[str, list[str], list[str]]:
    flags: list[str] = []
    notes: list[str] = []
    for m in MT_MARK_RE.finditer(text):
        for ch in m.group(1):
            flag, note = {"%": ("PA", "% clinical criteria"), "#": ("QL", "# quantity limit"),
                          "@": ("PA", "@ alternative dosage form requires PA"),
                          "*": (None, "* generic available without PA")}[ch]
            if flag and flag not in flags:
                flags.append(flag)
            if note not in notes:
                notes.append(note)
        if m.group(2):
            notes.append("dose limit 1/day")
    return norm_space(MT_MARK_RE.sub(" ", text)), flags, notes


class MontanaState:
    def __init__(self) -> None:
        self.box: dict[str, Any] = {"name": "", "notes": [], "category": ""}
        self.cols: Optional[list[float]] = None
        self.sub = ""
        self.last: dict[int, dict[str, Any]] = {}
        self.limit_y: Optional[float] = None
        self.headed = False  # a class heading was read since the last header row
        self.items: list[dict[str, Any]] = []


def parse_montana_segments(segments: list[dict[str, Any]], state: MontanaState, page: int) -> None:
    """MT Medicaid PDL: a bold class heading at the margin, then a header row Preferred Agents |
    Non-Preferred | Non-Preferred Cont. | Limitations. Preferred products are roman, non-preferred
    italic; a wrapped name is indented 3.6pt. A bold upper-case line in the preferred column
    ("ORAL", "TRANSDERMAL") heads the products beside and below it. The Limitations column is
    kept as class notes. A table that runs onto the next page repeats only its header row.
    """
    for g in segments:
        text, bold = g["text"], any("Bold" in f for f in g["fonts"])
        if text.startswith("Preferred Agents"):
            # "Limitations" can sit 3pt above the rest of its header row (p.3).
            row = sorted(t["x0"] for t in segments if abs(t["y"] - g["y"]) < 4)
            if len(row) < 3:
                raise ValueError(f"Montana header row without its columns on page {page}: {row}")
            state.cols, state.sub, state.last, state.limit_y = row, "", {}, None
            state.headed = False
            continue
        if bold and g["x0"] < 36.8:
            if text.upper() != text:
                state.box["notes"].append(text)
            elif state.headed:  # two headings in a row: the first names a category ("ANALGESICS")
                state.box = {"name": text, "notes": [], "category": state.box["name"]}
            else:
                state.box = {"name": text, "notes": [], "category": ""}
                state.cols, state.headed = None, True
            continue
        if text in ("Non-Preferred", "Non-Preferred Cont.", "Limitations"):
            continue
        if state.cols is None:
            raise ValueError(f"Montana line outside a table on page {page}: {text}")
        if not state.box["name"]:
            raise ValueError(f"Montana product before any class on page {page}: {text}")
        col = max(i for i, x in enumerate(state.cols) if g["x0"] >= x - 2)
        if col == 3:
            notes = state.box["notes"]
            if text != "N/A" and not MT_MARK_RE.match(text):
                if notes and state.limit_y is not None and g["y"] - state.limit_y < 13:
                    notes[-1] = norm_space(f"{notes[-1]} {text}")
                else:
                    notes.append(text)
            state.limit_y = g["y"]
            continue
        if col == 0 and bold and text.upper() == text and not MT_MARK_RE.search(text):
            state.sub, state.last = text, {}
            continue
        if text == "N/A":  # an empty list
            continue
        last = state.last.get(col)
        # Most wraps are indented; some start at the column edge but close the parenthesis the
        # line above left open ("saxagliptin-metformin ER (gen" / "Kombiglyze)").
        opened = last is not None and last["text"].count("(") > last["text"].count(")")
        if g["x0"] > state.cols[col] + 2 or text.startswith("(") or text in ("OTC", "Rx") or (
                opened and text.count(")") > text.count("(")):
            if last is None:
                raise ValueError(f"Orphaned Montana continuation on page {page}: {text}")
            last["text"] = norm_space(f"{last['text']} {text}")
            continue
        item = {"text": text, "col": col, "section": state.box, "sub": state.sub, "page": page}
        state.items.append(item)
        state.last[col] = item



def montana_rows(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    rows = []
    for item in items:
        box = item["section"]
        drug, flags, notes = _mt_split_marks(item["text"])
        class_notes = [n for n in box["notes"]]
        for note in class_notes:
            if MT_CLASS_PA_RE.search(note) and "PA" not in flags:
                flags.append("PA")
            if MT_CLASS_QL_RE.search(note) and "QL" not in flags:
                flags.append("QL")
        notes += [f"class note: {n}" for n in class_notes]
        preferred = item["col"] == 0
        # Only where age is the sole reason for PA: a segment starting "PA" reads as a conditional PA.
        if preferred and "PA" not in flags:
            ages = [n for n in class_notes if MT_AGE_NOTE_RE.search(n)]
            if MT_AGE_NAME_RE.search(drug):
                ages.append("preferred only for the age in its name")
            if ages:
                flags.append("PA")
                notes += [f"PA age condition: {n}" for n in ages]
        raw = " | ".join([t for t in (box["name"], item["sub"]) if t] + [
            item["text"], ["Preferred Agents", "Non-Preferred", "Non-Preferred Cont."][item["col"]]])
        extra = {"subsection": item["sub"]} if item["sub"] else {}
        rows.append(pdl_row(drug, preferred, box["name"], notes, flags, raw, page=item["page"], **extra))
    return rows


def extract_montana_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # installed physical PDF reader
    layout = "montana-pdl-mupdf"
    state = MontanaState()
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            spans = page_spans(page)
            # The page header ends with the "Note: Brand Named Drugs..." line; the footer starts at
            # "For Prior Authorization please call or fax".
            top = max([s[3] for s in spans if s[4].startswith("Note: Brand Named")] + [0])
            bottom = min([s[1] for s in spans if s[4].startswith("For Prior Authorization")] + [page.rect.height])
            if not top:
                stats["skipped_pages"].append(pn)
                continue
            # A class heading can start 1pt above the page header's last line (p.2 "NSAIDS").
            body = [s for s in spans if s[3] > top + 2 and s[1] < bottom - 1]
            header = [s for s in body if s[4].startswith(("Non-Preferred", "Limitations"))]
            cuts = tuple(sorted({round(s[0] - 2, 1) for s in header}))
            parse_montana_segments(line_segments(body, gap=10, cuts=cuts), state, pn)
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return montana_rows(state.items), stats


# AK PDL columns by left edge (2026-11-01 edition): group, market basket, brand name + route, drug type,
# generic name, strength, PDL status (ON preferred / OFF non-preferred), effective date, status change.
# Generic names start at x 365; strengths are centred on x ~448, so a long one starts near x 425.
AK_COLUMNS = [("group", 55), ("basket", 70), ("bn", 205), ("type", 345), ("gnn", 362), ("str", 400),
              ("status", 470), ("date", 495), ("change", 527)]
AK_DRUG_TYPES = {"SSB": "single-source brand", "GEN": "generic", "BWG": "brand with generic"}


def alaska_page_rows(spans: list[tuple], page: int) -> list[dict[str, Any]]:
    """AK Medicaid PDL: one ruled line per product and strength, anchored on its ON/OFF status cell.
    A cell is the text whose vertical middle is within 2pt of the status cell's (rows are 5.5pt apart)."""
    anchors = [s for s in spans if 470 <= s[0] < 495 and s[4].strip() in ("ON", "OFF")]
    used: set[int] = set()
    out = []
    for a in anchors:
        mid = (a[1] + a[3]) / 2
        cells: dict[str, list[str]] = {}
        for i, sp in enumerate(spans):
            if abs((sp[1] + sp[3]) / 2 - mid) < 2 and sp[0] >= 55:
                name = [n for n, x in AK_COLUMNS if sp[0] >= x][-1]
                cells.setdefault(name, []).append(sp[4].strip())
                used.add(i)
        row = {k: norm_space(" ".join(v)) for k, v in cells.items()}
        if not row.get("bn") or not row.get("basket") or row.get("type") not in AK_DRUG_TYPES:
            raise ValueError(f"Incomplete Alaska row on page {page}: {row}")
        row["page"] = page
        out.append(row)
    stray = [spans[i][4] for i in range(len(spans)) if i not in used and spans[i][1] > 70
             and not re.match(r"Posted |Effective Date |\d+\s*$", spans[i][4])]
    if stray:
        raise ValueError(f"Alaska text outside a row on page {page}: {stray[:5]}")
    return out


def alaska_rows(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    rows = []
    for item in items:
        preferred = item["status"] == "ON"
        drug = norm_space(f"{item['bn']} {item.get('str', '')}")
        notes = [f"drug type: {AK_DRUG_TYPES[item['type']]}"]
        if item.get("date"):
            notes.append(f"status effective {item['date']}")
        if item.get("change") == "CHANGE":
            notes.append("status changed from the previous PDL")
        raw = " | ".join(item.get(k, "") for k, _ in AK_COLUMNS)
        rows.append(pdl_row(drug, preferred, item["basket"], notes, [], raw, page=item["page"],
                            genericReference=item.get("gnn", "")))
    return rows


def extract_alaska_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # installed physical PDF reader
    layout = "alaska-pdl-mupdf"
    items: list[dict[str, Any]] = []
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            spans = page_spans(page)
            header = [s for s in spans if s[4].strip() == "PDL GROUP"]
            if not header:
                stats["skipped_pages"].append(pn)
                continue
            body = [s for s in spans if s[1] > header[0][3] + 4]
            items += alaska_page_rows(body, pn)
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return alaska_rows(items), stats


# WI ForwardHealth PDL quick reference (2026-11 edition): four ruled panels per page, each name |
# DR / SCN | P or NP. The status cell's fill says which PA form applies (key on p.1); a filled "P"
# cell is a preferred product that still goes through prior authorization.
WI_PANELS = (18.0, 207.0, 396.0, 585.0)  # left edge of each panel; each is 186pt wide
WI_FORMS = [((0.74, 0.84, 0.93), "PA/PDL Exemption Form (STAT-PA or paper)"),
            ((0.34, 0.82, 0.89), "PA/DGA Form Section VI (paper only)"),
            ((1.0, 0.22, 0.53), "Brand Before Generic (BBG) drug"),
            ((0.70, 0.63, 0.78), "specific drug PA form (STAT-PA or paper)"),
            ((0.76, 0.84, 0.61), "specific drug PA form (paper only)"),
            ((0.85, 0.59, 0.58), "PA/DGA Form Section VII (paper only)")]
WI_CHANGE = (1.0, 0.75, 0.0)  # orange: monthly change to the PDL
WI_AGE_RE = re.compile(r"\byears? of age\b", re.I)


def _near(a: tuple[float, ...], b: tuple[float, ...]) -> bool:
    return all(abs(x - y) < 0.02 for x, y in zip(a, b))


class WisconsinState:
    def __init__(self) -> None:
        self.section = ""
        self.done = False  # the "Brand Name Drugs with Generic Copay" table ends the list
        self.items: list[dict[str, Any]] = []
        self.footnotes: dict[str, list[str]] = {}


def _wi_text(spans: list[tuple]) -> str:
    lines: list[list[tuple]] = []
    for sp in sorted(spans, key=lambda s: ((s[1] + s[3]) / 2, s[0])):
        if lines and abs((sp[1] + sp[3]) / 2 - (lines[-1][0][1] + lines[-1][0][3]) / 2) < 3:
            lines[-1].append(sp)
        else:
            lines.append([sp])
    text = ""
    for line in lines:
        part = norm_space("".join(s[4] for s in sorted(line, key=lambda s: s[0])))
        text = text + part if text.endswith(("/", "-")) else f"{text} {part}".strip()
    return text


def parse_wisconsin_page(spans: list[tuple], rects: list[tuple], state: WisconsinState, page: int) -> None:
    """`rects` are filled rectangles (x0, y0, x1, y1, fill). Rows are the gaps between the thin black
    rules that cross a panel's status column, so the page number and legend below a table are never
    read. Class headings are white text on a black bar; "*" and "NOTE" rows are class footnotes."""
    black = [r for r in rects if _near(r[4], (0.0, 0.0, 0.0))]
    bars = [r for r in black if r[3] - r[1] > 5 and r[2] - r[0] > 100]
    for left in WI_PANELS:
        status_x = left + 161
        rules: list[float] = []
        # A heading bar is not always ruled off from the row under it, so its outer edges count too.
        stack = [r for r in bars if r[0] - 1 <= left + 90 <= r[2] + 1]
        edges = [r[1] for r in stack if not any(abs(o[3] - r[1]) < 2 for o in stack)]
        edges += [r[3] for r in stack if not any(abs(o[1] - r[3]) < 2 for o in stack)]
        for y in sorted(edges + [r[1] for r in black
                                 if r[3] - r[1] < 1.2 and r[0] - 1 <= left + 173 <= r[2] + 1]):
            if not rules or y - rules[-1] > 2:
                rules.append(y)
        inside = [s for s in spans if left - 1 <= s[0] < left + 186]
        for top, bottom in zip(rules, rules[1:]):
            if state.done:
                return
            cell = [s for s in inside if top < (s[1] + s[3]) / 2 < bottom]
            if not cell:
                continue
            mid = (top + bottom) / 2
            if any(r[0] - 1 <= left + 90 <= r[2] + 1 and r[1] - 1 <= mid <= r[3] + 1 for r in bars):
                # Continuation bars are typeset with a curly apostrophe; one class, one spelling.
                heading = norm_space(re.sub(r"\(cont\)", "", _wi_text(cell))).replace("\u2019", "'")
                if heading.startswith("Brand Name Drugs with Generic Copay"):
                    state.done = True
                    return
                # A heading that wraps spans two ruled rows of the same bar.
                state.section = heading if heading else state.section
                continue
            status = norm_space("".join(s[4] for s in cell if s[0] >= status_x))
            marks = [s for s in cell if s[0] >= left + 100 and s[0] < status_x and s[4].strip() in ("DR", "SCN")]
            name = _wi_text([s for s in cell if s[0] < status_x and s not in marks])
            if not state.section:
                raise ValueError(f"Wisconsin row before any class on page {page}: {name} {status}")
            if re.match(r"\*|NOTE\b|Note:", name):
                state.footnotes.setdefault(state.section, []).append(name)
                continue
            marked = [s[4].strip() for s in marks]
            if name.endswith(" SCN"):  # a long name's span can run into the SCN column
                name = name[:-4]
                marked.append("SCN")
            if status not in ("P", "NP") or not name:
                raise ValueError(f"Wisconsin row without a P or NP status on page {page}: {name!r} {status!r}")
            fills = [r[4] for r in rects
                     if status_x - 1 <= (r[0] + r[2]) / 2 <= left + 187 and top < (r[1] + r[3]) / 2 < bottom
                     and r[3] - r[1] > 4 and r[2] - r[0] > 8 and not _near(r[4], (0.0, 0.0, 0.0))
                     and not _near(r[4], (1.0, 1.0, 1.0))]
            forms = []
            for fill in fills:
                form = [label for colour, label in WI_FORMS if _near(fill, colour)]
                if not form and not _near(fill, WI_CHANGE):
                    raise ValueError(f"Unknown Wisconsin status colour {fill} on page {page}: {name}")
                forms += [f for f in form if f not in forms]
            changed = any(_near(r[4], WI_CHANGE) and left <= r[0] < left + 186 and top < (r[1] + r[3]) / 2 < bottom
                          for r in rects)
            state.items.append({"name": name, "status": status, "marks": marked,
                                "forms": forms, "changed": changed, "section": state.section, "page": page})


def wisconsin_rows(state: WisconsinState) -> list[dict[str, Any]]:
    rows = []
    for item in state.items:
        preferred = item["status"] == "P"
        section, name = item["section"], item["name"]
        drug = norm_space(name.replace("*", ""))
        flags: list[str] = []
        notes: list[str] = []
        if item["forms"]:
            # Filled "P" cells are the classes the list sends through a PA form (growth hormone,
            # PCSK9, weight management).
            if preferred:
                flags.append("PA")
            notes.append("status cell colour: " + " and ".join(item["forms"]))
        if "DR" in item["marks"]:
            notes.append("DR (diagnosis restriction)")
        if "SCN" in item["marks"]:
            notes.append("SCN (SeniorCare does not cover OTC or unrebated drugs)")
        for footnote in state.footnotes.get(section, []):
            all_drugs = re.search(r"prior authorization is required for all drugs in this class", footnote, re.I)
            starred = "*" in name and "*" in footnote
            if not (all_drugs or starred):
                continue
            if all_drugs and "PA" not in flags:
                flags.append("PA")
            if starred and WI_AGE_RE.search(footnote) and "AGE" not in flags:
                flags.append("AGE")
            aged = re.search(r"\bPA required (for [^.;]*years of age[^.;]*)", footnote) if starred else None
            if aged and preferred and "PA" not in flags:
                # A segment that starts "PA ..." is read as a conditional PA by audit-row-facts.
                flags.append("PA")
                notes.insert(0, "PA required " + aged.group(1).replace(",", ""))
            # One notes segment per footnote: a comma could start a segment that reads as a PA condition.
            notes.append("class footnote: " + re.sub(r"[;,]", "", footnote))
        if item["changed"]:
            notes.append("highlighted as a monthly change")
        raw = " | ".join([section, name, *item["marks"], item["status"]])
        rows.append(pdl_row(drug, preferred, section, notes, flags, raw, page=item["page"]))
    return rows


def extract_wisconsin_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # installed physical PDF reader
    layout = "wisconsin-pdl-mupdf"
    state = WisconsinState()
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            rects = [(d["rect"].x0, d["rect"].y0, d["rect"].x1, d["rect"].y1, tuple(d["fill"]))
                     for d in page.get_drawings() if d.get("fill")]
            before = len(state.items)
            if not state.done:
                parse_wisconsin_page(page_spans(page), rects, state, pn)
            if len(state.items) == before:
                stats["skipped_pages"].append(pn)  # p.1: the key
                continue
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return wisconsin_rows(state), stats


# WV PDL (2026-10-01 edition): Preferred Agents | Non-Preferred Agents | PA Criteria under 12pt class
# headings, a green class-criteria band and grey subclass bars. Products are not indented when they
# wrap, so a line continues the one above only on a textual signal.
WV_CONT_WORDS = {"mg", "mg,", "and", "patches", "tablets", "TABLETS", "capsules", "solution", "diacetate",
                 "fumarate", "PAC", "800", "chloride/sodium", "chloride/magnesium", "sulfate/potassium"}
# Lines where the source runs two products together with no bracket to split on.
WV_RUNONS = {
    "oxycodone capsules, solution, tablets oxycodone/APAP":
        ["oxycodone capsules, solution, tablets", "oxycodone/APAP"],
    "oxycodone concentrate oxycodone/ibuprofen": ["oxycodone concentrate", "oxycodone/ibuprofen"],
    "oxycodone/ASA tramadol tablets**": ["oxycodone/ASA", "tramadol tablets**"],
    "desoximetasone cream, gel, ointment, spray diflorasone diacetate":
        ["desoximetasone cream, gel, ointment, spray", "diflorasone diacetate"],
}
# "BRAND (generic) NEXTBRAND", "BRAND (generic) nextgeneric" and "... fumarate NEXTBRAND (".
WV_SPLIT_BRAND_RE = re.compile(r"(?<=\))(\**)\s+(?=(?!TABLETS\b|CAPSULES\b)[A-Z]{4,}\b)")
WV_SPLIT_GENERIC_RE = re.compile(r"(?<=\))\s+(?=(?!tablets\b|capsules\b|suspension\b|solution\b)[a-z]{6,}\b)")
WV_SPLIT_SALT_RE = re.compile(r"(?<=fumarate)\s+(?=[A-Z]{5,} \()")
WV_AGE_PA_RE = re.compile(r"(?:\bPA\b|authorization)[^.]*?\byears? of age\b|\byears? of age\b[^.]*?\bPA\b", re.I)
# A sentence that says PA is required, not one that only mentions both a PA and an age.
WV_AGE_REQUIRED_RE = re.compile(r"(?:\brequires? prior authorization|\b(?:prior authorization|PA) (?:is )?required)\b"
                                r"[^.]*\byears? of age\b", re.I)
WV_COLUMNS = (289.0, 505.0)  # left of the first is preferred, left of the second non-preferred
WV_FLAG_CODES = {"CL", "CL/PA", "AP"}


class WestVirginiaState:
    def __init__(self) -> None:
        self.section = ""
        self.sections: list[dict[str, Any]] = []
        self.sub: Optional[dict[str, Any]] = None
        self.items: list[dict[str, Any]] = []
        self.footnotes: list[dict[str, Any]] = []  # {section, sub, stars, text}
        self.block_text: dict[tuple[int, str], str] = {}  # unstarred criteria per (class, subclass)
        self.last: dict[int, dict[str, Any]] = {}
        self.footnote: Optional[dict[str, Any]] = None
        self.heading_y: Optional[float] = None
        self.done = False


def _wv_codes(text: str) -> tuple[str, list[str]]:
    """Superscripts arrive in braces; return the text without them and their codes."""
    codes = re.findall(r"\{([^}]*)\}", text)
    for code in codes:
        if code.split(" ")[0] not in WV_FLAG_CODES:
            raise ValueError(f"Unknown West Virginia superscript {code!r} in {text!r}")
    return norm_space(re.sub(r"\s*\{[^}]*\}", "", text)), codes


def _wv_lines(spans: list[tuple]) -> list[dict[str, Any]]:
    lines: list[list[tuple]] = []
    for sp in sorted(spans, key=lambda s: ((s[1] + s[3]) / 2, s[0])):
        mid = (sp[1] + sp[3]) / 2
        if lines and abs(mid - lines[-1][0][1] - (lines[-1][0][3] - lines[-1][0][1]) / 2) < 3.5:
            lines[-1].append(sp)
        else:
            lines.append([sp])
    out = []
    for line in lines:
        line.sort(key=lambda s: s[0])
        # page_spans_marked appends a space after a superscript's closing brace.
        text = norm_space("".join(s[4] for s in line)).replace("} *", "}*")
        if text:
            out.append({"y": min(s[1] for s in line), "text": text, "x0": line[0][0]})
    return out


def parse_westvirginia_page(spans: list[tuple], greys: list[tuple], greens: list[tuple], rules: list[float],
                            state: WestVirginiaState, page: int) -> None:
    """`spans` are page_spans_marked tuples between the column header and the footer; `greys` and
    `greens` are (top, bottom) of the subclass bars and class-criteria bands; `rules` are the y of the
    horizontal table rules. A wrap never crosses a rule."""
    def mid(s: tuple) -> float:
        return (s[1] + s[3]) / 2

    heading = [s for s in spans if s[6] >= 11.5]
    heading_mids = [mid(s) for s in heading]
    heading = [s for s in spans if any(abs(mid(s) - y) < 7 for y in heading_mids)]
    rest = [s for s in spans if s not in heading]
    events: list[tuple[float, str, Any]] = [(line["y"], "class", line["text"]) for line in _wv_lines(heading)]
    subs = [s for s in rest if any(a - 0.5 <= mid(s) <= b + 0.5 for a, b in greys) and "Bold" in s[5]]
    events += [(line["y"], "sub", line["text"]) for line in _wv_lines(subs)]
    crit = [s for s in rest if any(a - 0.5 <= mid(s) <= b + 0.5 for a, b in greens)]
    events += [(line["y"], "band", line["text"]) for line in _wv_lines(crit)]
    body = [s for s in rest if s not in subs and s not in crit]
    for col, (lo, hi) in enumerate([(0.0, WV_COLUMNS[0]), WV_COLUMNS, (WV_COLUMNS[1], 10000.0)]):
        events += [(line["y"], f"col{col}", line["text"]) for line in _wv_lines([s for s in body if lo <= s[0] < hi])]
    cuts = sorted(rules + [y for band in greys + greens for y in band])
    state.heading_y = None
    for y, kind, text in sorted(events, key=lambda e: (round(e[0]), e[1])):
        if state.done:
            return
        if kind == "class":
            name, codes = _wv_codes(text)
            if name == "MISCELLANEOUS COVERED AGENTS":
                state.done = True
                return
            if state.heading_y is not None and y - state.heading_y < 16:
                current = state.sections[-1]
                current["name"] = norm_space(f"{current['name']} {name}")
                current["codes"] += codes
            else:
                state.sections.append({"name": name, "codes": codes, "criteria": ""})
                state.sub, state.last, state.footnote = None, {}, None
            state.heading_y = y
            continue
        if not state.sections:
            raise ValueError(f"West Virginia text before any class on page {page}: {text}")
        section = state.sections[-1]
        if kind == "sub":
            name, codes = _wv_codes(text)
            state.sub = {"name": name, "codes": codes}
            state.last, state.footnote = {}, None
            continue
        if kind == "band":
            section["criteria"] = norm_space(f"{section['criteria']} {text.replace('CLASS PA CRITERIA:', '')}")
            continue
        key = (len(state.sections) - 1, state.sub["name"] if state.sub else "")
        if kind == "col2":
            stars = re.match(r"\*+", text)
            open_note = state.footnote
            if stars:
                state.footnote = {"key": key, "stars": len(stars.group(0)), "text": text.lstrip("* "), "y": y,
                                  "page": page}
                state.footnotes.append(state.footnote)
            elif (open_note is not None and open_note["page"] == page and y - open_note["y"] < 15
                  or open_note is not None and open_note["page"] == page - 1 and y < 110):
                open_note["text"] = norm_space(f"{open_note['text']} {text}")
                open_note["y"], open_note["page"] = y, page
            else:
                state.footnote = None
                state.block_text[key] = norm_space(f"{state.block_text.get(key, '')} {text}")
            continue
        col = int(kind[3:])
        last = state.last.get(col)
        if last is not None and last["page"] == page and not any(last["y"] + 2 < c < y + 4 for c in cuts):
            prev = last["text"]
            if (prev.count("(") > prev.count(")") or re.search(r"[,/\-]$|\b(?:and|or|generic)$", prev)
                    or text.startswith(("(", ")")) or text.split()[0] in WV_CONT_WORDS):
                last["text"] = prev + text if prev.endswith(("-", "/")) else f"{prev} {text}"
                last["y"] = y
                continue
        item = {"text": text, "col": col, "key": key, "y": y, "page": page,
                "sub": state.sub, "section": section}
        state.items.append(item)
        state.last[col] = item


def _wv_products(text: str) -> list[str]:
    if text in WV_RUNONS:
        return list(WV_RUNONS[text])
    marked = WV_SPLIT_BRAND_RE.sub(lambda m: m.group(1) + "\n", text)
    marked = WV_SPLIT_GENERIC_RE.sub("\n", marked)
    return [norm_space(t) for t in WV_SPLIT_SALT_RE.sub("\n", marked).split("\n") if t.strip()]


def westvirginia_rows(state: WestVirginiaState) -> list[dict[str, Any]]:
    rows = []
    for item in state.items:
        section, sub = item["section"], item["sub"] or {"name": "", "codes": []}
        preferred = item["col"] == 0
        for product in _wv_products(item["text"]):
            if product.startswith("Please use individual components") or re.match(r"1\. preferred PPI", product):
                continue  # H. pylori instructions; the numbered lines after them name the components
            component = re.match(r"[2-9]\.\s+", product)
            text, codes = _wv_codes(product[component.end():] if component else product)
            stars = text.count("*")
            drug = norm_space(text.replace("*", ""))
            flags: list[str] = []
            notes: list[str] = []
            conditions: list[str] = []  # restrictions on a preferred product that are not unconditional
            aged: list[str] = []  # class or subclass criteria that require PA at some ages
            if component:
                notes.append("H. pylori regimen: use the individual components")
            for code in codes:
                if code.startswith("CL"):
                    flags.append("PA")
                    notes.append(f"{code} (clinical PA)")
                else:
                    conditions.append(f"automatic PA criteria (AP){code[2:]}")
                    notes.append(f"{code} (automatic PA criteria)")
            for owner, scope in ((section, "class"), (sub, "subclass")):
                if any(c.startswith("CL") for c in owner["codes"]):
                    flags.append("PA")
                    notes.append(f"{scope} {owner['name']} is marked CL (clinical PA for all agents)")
                elif owner["codes"]:
                    notes.append(f"{scope} {owner['name']} is marked AP (automatic PA criteria)")
            if re.search(r"(?:^|: |\. )\*?Full PA criteria may be found", section["criteria"]):
                flags.append("PA")
                notes.append("class criteria: Full PA criteria may be found on the PA Criteria page")
            # Criteria that name an age, printed for the class or for this subclass block.
            for sentence in re.split(r"(?<=\.)\s+", f"{section['criteria']} {state.block_text.get(item['key'], '')}"):
                if re.search(r"\bAll (?:[\w-]+ )*?(?:agents|products) (?:will )?require prior authorization", sentence):
                    if "tramadol and codeine" in sentence and not re.search(r"tramadol|codeine", drug, re.I):
                        continue
                    if not re.search(r"years of age", sentence):
                        flags.append("PA")
                        notes.append("class criteria: " + re.sub(r"[;,]", "", sentence))
                        continue
                if WV_AGE_PA_RE.search(sentence):
                    flags.append("AGE")
                    notes.append("age-limited criteria: " + re.sub(r"[;,]", "", sentence))
                    if WV_AGE_REQUIRED_RE.search(sentence):
                        aged.append(sentence.removeprefix("NOTE: "))
            if stars:
                found = [f for f in state.footnotes if f["stars"] == stars and f["key"] == item["key"]]
                if not found:
                    found = [f for f in state.footnotes if f["stars"] == stars and f["key"][0] == item["key"][0]]
                    found = found if len(found) == 1 else []
                for footnote in found:
                    body = re.sub(r"(?i)prior authorization required", "prior authorization is required",
                                  re.sub(r"[;,]", "", footnote["text"]))
                    notes.append("footnote: " + body)
                    if re.search(r"quantity limits? (?:may )?apply", body, re.I):
                        flags.append("QL")
                    if re.search(r"years of age", body) and re.search(r"\bPA\b|authori[sz]|approv", body, re.I):
                        flags.append("AGE")
                    if re.match(r"(?:Full )?PA criteria|Full PA", body):
                        flags.append("PA")
                    elif re.search(r"\bPA\b|authori[sz]|approv|appeal", body):
                        conditions.append(f"see footnote: {body}")
            flags = list(dict.fromkeys(flags))
            conditions = aged + conditions  # the age is read from the first PA segment
            if preferred and conditions and "PA" not in flags:
                # A segment that starts "PA ..." is read as a conditional PA by audit-row-facts.
                flags.append("PA")
                notes = [f"PA condition: {re.sub(r'[;,]', '', c)}" for c in conditions] + notes
            raw = " | ".join([t for t in (section["name"], sub["name"]) if t] + [
                product, "Preferred Agents" if preferred else "Non-Preferred Agents"])
            extra = {"subsection": sub["name"]} if sub["name"] else {}
            rows.append(pdl_row(drug, preferred, section["name"], list(dict.fromkeys(notes)), flags, raw,
                                page=item["page"], **extra))
    return rows


def _wv_bands(filled: list[dict[str, Any]], colours: list[tuple[float, ...]],
              max_height: float = 10000.0) -> list[tuple[float, float]]:
    """(top, bottom) of the full-width rects of one band colour. A bar is painted as one rect or as
    one per cell, so widths are summed by line; a single shaded cell is not a bar."""
    lines: dict[int, dict[tuple[int, int], tuple[float, float]]] = {}
    for d in filled:
        rect = d["rect"]
        if 7.5 < rect.height < max_height and any(_near(d["fill"], colour) for colour in colours):
            lines.setdefault(round(rect.y0), {})[(round(rect.x0), round(rect.x1))] = (rect.y0, rect.y1)
    return [(min(y[0] for y in cells.values()), max(y[1] for y in cells.values()))
            for cells in lines.values() if sum(x1 - x0 for x0, x1 in cells) > 600]


def extract_westvirginia_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # installed physical PDF reader
    layout = "westvirginia-pdl-mupdf"
    state = WestVirginiaState()
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            spans = page_spans_marked(page)
            header = [s for s in spans if s[4].strip() == "PREFERRED AGENTS"]
            if not header or state.done:
                stats["skipped_pages"].append(pn)
                continue
            # The column header sits higher on some pages, so the cut follows it.
            top = header[0][3] + 1
            # The footer is where this page prints it; a ruled row can end just above.
            footer = min([s[1] for s in spans if s[4].startswith("Bureau for Medical") and s[1] > top]
                         + [page.rect.height])
            body = [s for s in spans if top < s[1] < footer - 2]
            filled = [d for d in page.get_drawings() if d.get("fill")]
            greys = _wv_bands(filled, [(0.85, 0.85, 0.85), (0.82, 0.82, 0.82)], 12.5)
            # Some pages paint the criteria colour under the whole table: a band has no column rule.
            dividers = [(d["rect"].y0 + d["rect"].y1) / 2 for d in filled
                        if d["rect"].width < 1.5 and d["rect"].height > 5 and 290 < d["rect"].x0 < 300]
            greens = [(a, b) for a, b in _wv_bands(filled, [(0.92, 0.94, 0.87)])
                      if not any(a + 1 < y < b - 1 for y in dividers)]
            rules = [d["rect"].y0 for d in filled if d["rect"].height < 1.5 and d["rect"].width > 100]
            before = len(state.items)
            parse_westvirginia_page(body, greys, greens, rules, state, pn)
            if len(state.items) == before:
                stats["skipped_pages"].append(pn)
                continue
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return westvirginia_rows(state), stats


# NE PDL legend (every page): CL prior authorization / class criteria apply, QL quantity or duration
# limit, AL age limit, NR not reviewed (new drug criteria apply).
NE_CODE_RE = re.compile(r"(?<![A-Za-z0-9])(?:CL|QL|AL|NR)(?![A-Za-z0-9])")
NE_RUN_RE = re.compile(r"(?<![A-Za-z0-9])(?:CL|QL|AL|NR)(?:\s*[,.]?\s*(?:CL|QL|AL|NR))*(?![A-Za-z0-9])")
NE_BRACE_RE = re.compile(r"\{([^}]*)\}")
NE_FORM_LINE_RE = re.compile(r"^(?:(?:VIALS?|KWIKPEN|PENS?|CAPS?|CAPSULES?|TABS?|TABLETS?|SUSP|SOLN|SYR|CREAM|GEL|LOTION|"
                             r"OINT|FOAM|PATCH|POWDER|PACKETS?|SPRAY|AUTOINJ|AUTO-INJ|CARTRIDGES?|SUB-Q|OTC|DROPS|KIT|PEN-KIT|PELLETS|ENEMA)[,&/ ]*)+$")
NE_GENERIC_RE = re.compile(r"\s*\(\s*generic\s+([^()]*(?:\([^()]*\))?[^()]*)\)", re.I)


def _ne_split_codes(text: str) -> tuple[str, list[str]]:
    """Take the superscript (braced) and inline legend codes out of a line."""
    codes: list[str] = []
    for part in [*NE_BRACE_RE.findall(text), *NE_RUN_RE.findall(NE_BRACE_RE.sub(" ", text))]:
        letters = re.sub(r"[^A-Z]", "", part)
        if len(letters) % 2 or any(letters[i:i + 2] not in ("CL", "QL", "AL", "NR") for i in range(0, len(letters), 2)):
            if re.fullmatch(r"\W*(?:®|™|TM)\W*", part):
                continue
            raise ValueError(f"Unknown Nebraska superscript {part!r} in {text!r}")
        codes += [c for c in (letters[i:i + 2] for i in range(0, len(letters), 2)) if c not in codes]
    bare = NE_RUN_RE.sub(" ", NE_BRACE_RE.sub(" ", text))
    return norm_space(re.sub(r"\s+([,)])", r"\1", bare)).strip(" ,\\"), codes


def ne_lines(spans: list[tuple]) -> list[dict[str, Any]]:
    """Physical lines of one column. A superscript sits about 3pt above its line, so lines are
    grouped on a 5pt tolerance (the line pitch is over 10pt). A span's left edge includes its
    leading spaces (Arial: 0.278em each), which would hide or fake the wrap indent."""
    spans = [(s[0] + (len(s[4]) - len(s[4].lstrip(" "))) * 0.278 * s[6], *s[1:]) for s in spans]
    rows: list[list[tuple]] = []
    for s in sorted(spans, key=lambda s: ((s[1] + s[3]) / 2, s[0])):
        mid = (s[1] + s[3]) / 2
        if rows and mid - sum((t[1] + t[3]) / 2 for t in rows[-1]) / len(rows[-1]) < 5:
            rows[-1].append(s)
        else:
            rows.append([s])
    return [_segment(sorted(row, key=lambda s: s[0])) for row in rows]


class NebraskaState:
    def __init__(self) -> None:
        self.classes: dict[str, dict[str, Any]] = {}
        self.items: list[dict[str, Any]] = []


def parse_nebraska_table(spans: list[tuple], edges: tuple[float, float], rules: list[float], heading: str,
                         state: NebraskaState, page: int) -> None:
    """One NE Medicaid PDL table: Preferred Agents | Non-Preferred Agents | PA/Class Criteria.
    `edges` are the left edges of the last two columns, `rules` the horizontal lines inside the
    preferred column: a bold line between two of them heads a subclass. A product wraps with a
    hanging indent, but some wraps start at the same edge (an open parenthesis, a trailing comma or
    slash, or a line that is only dosage forms).
    """
    name, codes = _ne_split_codes(heading)
    name = re.sub(r"\s*(?:\(\s*Continued\s*\)|,\s*continued)", "", name, flags=re.I).strip()
    if not name:
        raise ValueError(f"Nebraska table without a class heading on page {page}")
    box = state.classes.setdefault(name, {"name": name, "codes": [], "criteria": []})
    box["codes"] += [c for c in codes if c not in box["codes"]]
    nonpref_x, crit_x = edges

    criteria: list[str] = []
    bullet = True
    for g in ne_lines([s for s in spans if s[0] >= crit_x - 2]):
        text = norm_space(NE_BRACE_RE.sub(r"\1", g["text"]))
        if re.match(r"^[•▪■o](?:\s|$)", text):
            bullet, text = True, text[1:].strip()
        if not text:
            continue
        if bullet or not criteria:
            criteria.append(text)
        else:
            criteria[-1] = f"{criteria[-1]} {text}"
        bullet = False
    block = " | ".join(criteria)
    if block and block not in box["criteria"]:
        box["criteria"].append(block)

    body = [s for s in spans if s[0] < crit_x - 2]
    subs: list[dict[str, Any]] = []
    for top, bottom in zip(rules, rules[1:]):
        inside = [s for s in body if top - 1 < (s[1] + s[3]) / 2 < bottom + 1]
        words = [s for s in inside if not NE_BRACE_RE.fullmatch(s[4].strip())]
        if bottom - top < 34 and words and all("Bold" in s[5] for s in words):
            text, sub_codes = _ne_split_codes(" ".join(g["text"] for g in ne_lines(inside)))
            subs.append({"name": text, "codes": sub_codes, "y": bottom})
            body = [s for s in body if s not in inside]

    for col, group in (("pref", [s for s in body if s[0] < nonpref_x - 2]),
                       ("nonpref", [s for s in body if s[0] >= nonpref_x - 2])):
        last: Optional[dict[str, Any]] = None
        lines = ne_lines(group)
        if lines and lines[0]["text"].startswith("All reviewed agents"):
            # Oral contraceptives (p.31) print a paragraph where the list would be.
            note = " ".join(g["text"] for g in lines)
            if note not in box["criteria"]:
                box["criteria"].append(note)
            continue
        for g in lines:
            text = g["text"]
            sub = next((s for s in reversed(subs) if s["y"] - 1 <= g["y"] + 5), None)
            if last is not None and last["sub"] is not sub:
                last = None
            bare = _ne_split_codes(text)[0]
            if bare and not re.search(r"[A-Za-z0-9]", bare):
                continue  # a stray "`" on p.57
            wrapped = False
            # Products can be set apart by a blank line (vitamins, p.84); a wrap never is.
            if last is not None and (g["y"] - last["y"] < 17 or g["x0"] > last["x0"] + 6.5):
                prev = NE_BRACE_RE.sub("", last["text"]).rstrip()
                opened = prev.count("(") > prev.count(")")
                new_brand = re.match(r"[A-Z][A-Z0-9.-]+(?: [A-Z0-9.-]+)* \(", bare)
                wrapped = bool(g["x0"] > last["x0"] + 6.5 or not bare or bare.startswith(("(", ")"))
                               or (opened and not new_brand) or re.search(r"[-/,&]$|\b(?:and|or|generic)$", prev)
                               or NE_FORM_LINE_RE.match(bare) or re.match(r"\d[\d.,]*\s*(?:%|mg\b|mcg\b)", bare))
            if wrapped:
                last["text"] = norm_space(f"{last['text']} {text}")
                last["y"] = g["y"]
                continue
            if not bare:
                raise ValueError(f"Orphaned Nebraska code on page {page}: {text}")
            last = {"text": text, "x0": g["x0"], "y": g["y"], "col": col, "section": box, "sub": sub, "page": page}
            state.items.append(last)


def nebraska_rows(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    rows = []
    for item in items:
        box, sub = item["section"], item["sub"] or {"name": "", "codes": []}
        text, codes = _ne_split_codes(item["text"])
        references = [norm_space(m) for m in NE_GENERIC_RE.findall(text)]
        drug = norm_space(NE_GENERIC_RE.sub(" ", text))
        every = codes + [c for c in sub["codes"] + box["codes"] if c not in codes]
        flags = [f for c, f in (("CL", "PA"), ("QL", "QL"), ("AL", "AL")) if c in every]
        notes = []
        if codes:
            notes.append(f"codes: {', '.join(codes)}")
        if sub["codes"]:
            notes.append(f"subclass codes: {', '.join(sub['codes'])}")
        if box["codes"]:
            notes.append(f"class codes: {', '.join(box['codes'])}")
        if box["criteria"]:
            notes.append("criteria: " + " | ".join(box["criteria"]))
        column = "Preferred Agents" if item["col"] == "pref" else "Non-Preferred Agents"
        raw = " | ".join([t for t in (box["name"], sub["name"]) if t] + [NE_BRACE_RE.sub(r" \1", item["text"]), column])
        extra: dict[str, Any] = {"subsection": sub["name"]} if sub["name"] else {}
        if references:
            extra["genericReference"] = "; ".join(references)
        rows.append(pdl_row(drug, item["col"] == "pref", box["name"], notes, flags, norm_space(raw),
                            page=item["page"], **extra))
    return rows


def extract_nebraska_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # installed physical PDF reader
    layout = "nebraska-pdl-mupdf"
    state = NebraskaState()
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            # Some legend codes are only set small (6pt in a 9pt line), not flagged as superscript.
            spans = [(*s[:4], "{" + s[4].strip() + "} ", *s[5:]) if s[6] < 7 and NE_RUN_RE.fullmatch(s[4].strip()) else s
                     for s in page_spans_marked(page)]
            headers = sorted((s for s in spans if s[4].strip().startswith("Non-Preferred Agents")), key=lambda s: s[1])
            if not headers:
                stats["skipped_pages"].append(pn)  # p.1: general information
                continue
            drawings = [d for d in page.get_drawings() if d.get("fill")]
            navy = [d["rect"] for d in drawings  # the header cells' dark blue (two shades)
                    if d["fill"][0] < 0.2 and 0.3 < d["fill"][2] < 0.55 and d["rect"].width > 50 and d["rect"].height > 10]
            footer = min(s[1] for s in spans if s[4].startswith("Unless otherwise specified"))
            tables = []
            for head in headers:
                mid = (head[1] + head[3]) / 2
                cells = [r for r in navy if r.y0 - 1 <= mid <= r.y1 + 1]
                if not cells:
                    continue  # the words in running text, not a header cell
                lefts = sorted(dedupe_sorted([r.x0 for r in cells], 3))
                if len(lefts) != 3:
                    raise ValueError(f"Nebraska header without three columns on page {pn}: {lefts}")
                top, bottom = min(r.y0 for r in cells), max(r.y1 for r in cells)
                # The class heading is the bold line at the margin just above the header row.
                title = [s for s in spans if "Bold" in s[5] and s[6] >= 11.5 and s[0] < 60 and 0 < top - s[1] < 32]
                if not title:
                    raise ValueError(f"Nebraska table without a class heading on page {pn}")
                y = title[0][1]
                line = [s for s in spans if s[1] < top - 2 and abs((s[1] + s[3]) / 2 - (y + title[0][3]) / 2) < 8]
                text = " ".join(s[4].strip() for s in sorted(line, key=lambda s: s[0]))
                tables.append({"heading": text, "lefts": lefts, "top": min(s[1] for s in line), "bottom": bottom})
            for i, table in enumerate(tables):
                end = tables[i + 1]["top"] - 1 if i + 1 < len(tables) else footer - 1
                body = [s for s in spans if table["bottom"] - 1 < (s[1] + s[3]) / 2 < end]
                left, nonpref, crit = table["lefts"]
                rules = sorted(dedupe_sorted([d["rect"].y0 for d in drawings
                                       if d["rect"].height < 1.5 and d["rect"].width > 80 and abs(d["rect"].x0 - left) < 4
                                       and table["bottom"] - 4 < d["rect"].y0 < end], 3))
                # Lower sub-tables can be drawn narrower than the header row (HIV, p.56).
                nonpref = min([d["rect"].x0 for d in drawings
                               if d["rect"].height < 1.5 and d["rect"].width > 80 and abs(d["rect"].x0 - nonpref) < 15
                               and table["bottom"] - 4 < d["rect"].y0 < end] + [nonpref])
                parse_nebraska_table(body, (nonpref, crit), rules, table["heading"], state, pn)
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return nebraska_rows(state.items), stats


# ME PDL column rules (identical on pp.2-53): category | coverage | preferred | coverage | step order |
# non-preferred (PA required) | footnotes | criteria.
ME_EDGES = [16, 99, 123, 218, 242, 264, 360, 455, 775]
ME_FOOTNOTE_RE = re.compile(r"^(\d{1,2})\.(?!\d)\s*(.*)$")
ME_PA_NOTE_RE = re.compile(r"\b(?:clinical (?:PA|prior auth)|PA (?:is |will be )?(?:required|needed)|"
                           r"prior auth\w* (?:is |will be )?required|"
                           r"(?:requires?|required|need) (?:a )?(?:clinical )?(?:PA\b|prior auth)|with PA\b)", re.I)
# "No PA for this group" says everyone else needs one.
ME_PA_EXCEPT_RE = re.compile(r"\bPA (?:is not|will not be) required\b|\bnot require (?:a )?PA\b|"
                             r"\b(?:available|preferred|approved) without (?:a )?(?:PA|prior auth\w*)\b[^.]*\b(?:if|only)\b", re.I)
ME_PA_CONDITION_RE = re.compile(r"\b(?:if|when|over|under|above|greater|exceed\w*|after|unless|age[ds]?|years?|yrs?|older|"
                                r"younger|users?|combinations?|or PA)\b|[<>≥≤]", re.I)
ME_QL_NOTE_RE = re.compile(r"\b(?:quantity limits?|QL|dos(?:e|ing) limits?|limit(?:ed)? (?:of|to)\b.*\b(?:per|day|daily|month)|"
                           r"per (?:\d+ )?(?:days?|month))\b", re.I)
# A footnote that puts a trial or another drug ahead of a preferred product.
ME_STEP_NOTE_RE = re.compile(r"\bpreferred (?:only )?if\b|\bmust (?:first )?(?:fail|try|have (?:tried|failed))\b|"
                             r"\bstep through\b|\bafter (?:a )?single step\b|\bpreferred with (?:a )?trial\b", re.I)


# The Criteria column requires PA for a box's preferred drugs (antipsychotics, p.26).
ME_CLASS_PA_RE = re.compile(r"[^.|]*\bPrior Authorization will be required for (?:the )?preferred medications? to\b[^.|]*", re.I)
ME_SEE_CRITERIA_RE = re.compile(r"\bsee (?:the )?criteria section\b", re.I)


def maine_footnote_step(text: str) -> bool:
    return any(ME_STEP_NOTE_RE.search(sentence) and not re.search(r"before (?:the )?non[- ]*preferred", sentence, re.I)
               for sentence in re.split(r"(?<=\.)\s+(?=[A-Z])", text))


def maine_footnote_pa(text: str) -> str:
    """"always", "conditional" or "" for what one numbered footnote says about prior authorization."""
    found = ""
    for sentence in re.split(r"(?<=\.)\s+(?=[A-Z])", text):
        if ME_PA_EXCEPT_RE.search(sentence):
            found = "conditional"
        elif ME_PA_NOTE_RE.search(sentence):
            if not ME_PA_CONDITION_RE.search(sentence):
                return "always"
            found = "conditional"
    return found


def maine_prose(text: str) -> str:
    """Keep prose in one notes segment, so a clause after a comma is not read as a PA status."""
    return re.sub(r"\s*[;,]\s*", " - ", text)


class MaineState:
    def __init__(self) -> None:
        self.section = ""
        self.box: Optional[dict[str, Any]] = None
        self.classes: dict[tuple[str, str], dict[str, Any]] = {}
        self.items: list[dict[str, Any]] = []
        self.skipped: list[str] = []


def parse_maine_box(spans: list[tuple], subheads: list[tuple], indicators: list[tuple], state: MaineState,
                    page: int) -> None:
    """One ME PDL class box (between two full-width rules). A product carries a coverage indicator
    (MC or MC/DEL) beside it; a wrapped name has none, or is indented under the same one. Numbered
    footnotes in the column after the lists apply to the products that carry that superscript.
    `subheads` are the coloured bars inside the lists ("GENE", "HIGH POTENCY").
    """
    edges = ME_EDGES

    def column(lo: int, hi: int) -> list[dict[str, Any]]:
        return ne_lines([s for s in spans if edges[lo] - 1 <= s[0] < edges[hi] - 1])

    def plain(lines: list[dict[str, Any]]) -> str:
        return norm_space(" ".join(NE_BRACE_RE.sub(r"\1", g["text"]) for g in lines))

    category = plain(column(0, 1))
    if category:
        state.box = state.classes.setdefault((state.section, category),
                                             {"name": category, "notes": [], "footnotes": {}, "criteria": []})
    box = state.box
    criteria = plain(column(7, 8))
    notes = column(6, 7)
    if box is None:
        if criteria or notes or any(edges[2] - 1 <= s[0] < edges[6] for s in spans):
            raise ValueError(f"Maine text before any category on page {page}")
        return
    if criteria and criteria not in box["criteria"]:
        box["criteria"].append(criteria)
    number = ""
    for g in notes:
        text = norm_space(NE_BRACE_RE.sub(r"\1", g["text"]))
        match = ME_FOOTNOTE_RE.match(text)
        if match:
            number = match.group(1)
            box["footnotes"][number] = match.group(2)
        elif re.match(r"(?:Use )?(?:Anti-\w+ )?PA [Ff]orm\b|Use PA\b", text):
            continue
        elif number:
            box["footnotes"][number] = norm_space(f"{box['footnotes'][number]} {text}")
        elif not box["notes"] or g["y"] - box.get("note_y", -99) > 9:
            box["notes"].append(text)
        else:
            box["notes"][-1] = norm_space(f"{box['notes'][-1]} {text}")
        box["note_y"] = g["y"]
    box.pop("note_y", None)

    for col, lo, preferred in ((0, 2, True), (1, 5, False)):
        marks = [s for s in indicators if edges[lo - 1 if preferred else 3] - 1 <= s[0] < edges[lo if preferred else 4] - 1]
        steps = [s for s in indicators if edges[4] - 1 <= s[0] < edges[5] - 1]
        last: Optional[dict[str, Any]] = None
        sub, sub_y = "", -1.0
        for g in column(lo, lo + 1):
            mid = g["y"] + 3
            head = next((s for s in subheads if edges[lo] - 1 <= s[0] < edges[lo + 1] and abs((s[1] + s[3]) / 2 - mid) < 4), None)
            if head is not None:
                sub, last = norm_space(head[4]), None
                continue
            indented = g["x0"] > edges[lo] + 4
            mark = next((s for s in marks if abs((s[1] + s[3]) / 2 - mid) < 6), None)
            near = last is not None and g["y"] - last["y"] < 14
            if near and (indented or mark is None or mark is last["mark"] or re.search(r"[-/]$", last["text"])):
                last["text"] = norm_space(f"{last['text']} {g['text']}")
                last["y"] = g["y"]
                continue
            if mark is None:
                # A supply list without indicators (p.10) and the bipolar step-order chart (p.35).
                state.skipped.append(f"p.{page}: {g['text']}")
                continue
            step = "" if preferred else " ".join(
                s[4].strip() for s in steps if abs((s[1] + s[3]) / 2 - (mark[1] + mark[3]) / 2) < 3)
            last = {"text": g["text"], "y": g["y"], "col": col, "mark": mark, "coverage": mark[4].strip(),
                    "step": step, "section": box, "group": state.section, "sub": sub, "page": page}
            state.items.append(last)


def maine_rows(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    rows = []
    for item in items:
        box, preferred = item["section"], item["col"] == 0
        marks = [n for m in NE_BRACE_RE.findall(item["text"]) for n in re.findall(r"\d+", m)]
        drug = norm_space(NE_BRACE_RE.sub(" ", item["text"]))
        flags: list[str] = []
        notes = [f"coverage: {item['coverage']}"]
        class_pa = ME_CLASS_PA_RE.search(" | ".join(box["criteria"])) if preferred else None
        see_criteria = False
        if class_pa:
            flags.append("PA")
            notes.append(f"criteria column: {maine_prose(class_pa.group(0).strip())}")
        if item["step"]:
            flags.append("ST")
            notes.append(f"step order {item['step']}")
        for number in marks:
            text = box["footnotes"].get(number)
            if text is None:
                continue
            if ME_QL_NOTE_RE.search(text) and "QL" not in flags:
                flags.append("QL")
            if preferred and ME_SEE_CRITERIA_RE.search(text):
                see_criteria = True
            if preferred and "ST" not in flags and maine_footnote_step(text):
                flags.append("ST")
            pa = maine_footnote_pa(text)
            if pa == "always" and "PA" not in flags:
                flags.append("PA")
            elif pa == "conditional" and preferred and not class_pa:  # otherwise PA is needed whatever this says
                notes.append(f"PA only when: {maine_prose(text)}")
                continue
            notes.append(f"note {number}: {maine_prose(text)}")
        notes += [f"class note: {maine_prose(n)}" for n in box["notes"]]
        column = "Preferred Drugs" if preferred else "Non-Preferred Drugs"
        raw = " | ".join([t for t in (box["name"], item["sub"]) if t]
                         + [norm_space(NE_BRACE_RE.sub(r" \1", item["text"])), column])
        extra: dict[str, Any] = {"subsection": item["sub"]} if item["sub"] else {}
        if box["criteria"]:
            extra["criteria"] = " | ".join(box["criteria"])
        if see_criteria:
            extra["classCriteria"] = True  # the footnote sends the reader to that column
        rows.append(pdl_row(drug, preferred, box["name"], notes, flags, raw, page=item["page"], **extra))
    return rows


def maine_hidden(blocks: list[dict], drawings: list[dict]) -> set[tuple[int, int]]:
    """Positions of text a reader cannot see: white spans with no dark fill behind them. The PDL
    leaves old step-order numbers in the Step Order column this way; white heading text on the teal
    bars is visible and kept.
    """
    dark = [d["rect"] for d in drawings if d.get("fill") and min(d["fill"]) < 0.95]
    hidden = set()
    for block in blocks:
        for line in block.get("lines", []):
            for s in line["spans"]:
                x0, y0, x1, y1 = s["bbox"]
                x, y = (x0 + x1) / 2, (y0 + y1) / 2
                if s["color"] == 0xFFFFFF and not any(r[0] <= x <= r[2] and r[1] <= y <= r[3] for r in dark):
                    hidden.add((round(x0), round(y0)))
    return hidden


def extract_maine_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # installed physical PDF reader
    layout = "maine-pdl-mupdf"
    state = MaineState()
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            spans = page_spans_marked(page)
            if not any(s[4].strip() == "Coverage" for s in spans):
                stats["skipped_pages"].append(pn)  # legend, dose consolidation list, pain policy
                continue
            drawings = page.get_drawings()
            vertical = [d["rect"] for d in drawings if d["rect"].width < 1.5 and d["rect"].height > 100]
            edges = sorted(dedupe_sorted([r.x0 for r in vertical], 3))
            if len(edges) != len(ME_EDGES) or any(abs(a - b) > 3 for a, b in zip(edges, ME_EDGES)):
                raise ValueError(f"Maine column rules moved on page {pn}: {edges}")
            flat = [d["rect"] for d in drawings if d["rect"].height < 1.5 and d["rect"].width > 2]
            extents: dict[int, list[float]] = {}
            for r in flat:
                e = extents.setdefault(round(r.y0), [r.x0, r.x1])
                e[0], e[1] = min(e[0], r.x0), max(e[1], r.x1)
            bottom = max(r.y1 for r in vertical)
            rules = sorted(y for y, (a, b) in extents.items() if a < 20 and b > 770)
            teal = [d["rect"] for d in drawings if d.get("fill") and d["fill"][0] < 0.3 and d["fill"][1] > 0.75
                    and d["fill"][2] > 0.75 and d["rect"].width > 100]
            # Re-read the colour: subheadings inside the lists are the only blue text there.
            blocks = page.get_text("dict")["blocks"]
            blue = {(round(s["bbox"][0]), round(s["bbox"][1])) for b in blocks
                    for line in b.get("lines", []) for s in line["spans"] if s["color"] in (255, 3563666)}
            hidden = maine_hidden(blocks, drawings)
            head = next(s for s in spans if s[4].strip() == "Coverage")
            tops = [y for y in rules if y > head[3]]  # rules under the repeated column header
            body = [s for s in spans if tops[0] - 1 < (s[1] + s[3]) / 2 < bottom
                    and (round(s[0]), round(s[1])) not in hidden]
            bars = sorted((r for r in teal if r.y0 > tops[0] - 2), key=lambda r: r.y0)
            cuts = sorted({*tops, round(bottom)})
            for top, end in zip(cuts, cuts[1:]):
                inside = [s for s in body if top < (s[1] + s[3]) / 2 < end]
                if any(r.y0 - 2 <= (top + end) / 2 <= r.y1 + 2 for r in bars):
                    title = norm_space(" ".join(s[4] for s in inside))
                    if title:
                        state.section, state.box = title, None
                    continue
                subheads = [s for s in inside if (round(s[0]), round(s[1])) in blue]
                indicators = [s for s in inside if (ME_EDGES[1] - 1 <= s[0] < ME_EDGES[2] - 1
                                                    or ME_EDGES[3] - 1 <= s[0] < ME_EDGES[5] - 1)]
                if any(s[4].startswith("New drugs are initially") for s in inside):
                    continue  # the closing statement under the last table
                parse_maine_box([s for s in inside if s not in indicators], subheads, indicators, state, pn)
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    stats["skipped_lines"] = state.skipped
    return maine_rows(state.items), stats


def extract_ahcccs_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Arizona AHCCCS Drug List: a ruled table, one product per row. Section headings are rows with no
    reference brand. A blank status or PA cell means the list prints none for that product."""
    import fitz  # type: ignore
    layout = "ahcccs-ruled-mupdf"
    rows: list[dict[str, Any]] = []
    section = ""
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            tables = page.find_tables().tables
            if not tables:
                stats["skipped_pages"].append(pn)
                continue
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
            for table in tables:
                for line in table.extract():
                    cells = [norm_space(c or "") for c in line]
                    if len(cells) != 8 or cells[0].startswith("Drug Class"):
                        continue
                    name, brand, brand_note, pref, pa, step, ql, days = cells
                    if not name:
                        continue
                    if not brand:
                        section = name
                        continue
                    # A PA with a condition ("for Ages < 6 years") is left in the notes without the flag.
                    flags = (["PA"] if re.fullmatch(r"PA REQUIRED", pa, re.I) else []) + (["ST"] if step else []) + (["QL"] if ql else [])
                    notes = "; ".join(t for t in (pref, brand_note, pa, step) if t)
                    rows.append({"drug": f"{name} ({brand})", "tier": None, "status": "Preferred" if pref else "Listed",
                                 "notes": notes, "flags": flags, "section": section,
                                 "raw": " | ".join(cells), "page": pn})
    return rows, stats


# ---------------------------------------------------------------- New Mexico Medicaid PDL
# Ruled tables per class: "Preferred product" or "Non-preferred product" | strengths and forms |
# Notes (2027-01-01 edition). The 13pt heading above a table is the class; it carries across pages.

NM_STRENGTHS_HEADER = "Strengths and dosage forms covered"


def newmexico_rows(table: list[list[Optional[str]]], section: str, page: int) -> list[dict[str, Any]]:
    """Rows of one product table (PyMuPDF `extract()`, header first). A preferred product needs PA only
    when its Notes cell says so; a non-preferred one always does."""
    header = [join_cell(c) for c in table[0] if c]
    if header[1:] != [NM_STRENGTHS_HEADER, "Notes"] or header[0] not in ("Preferred product", "Non-preferred product"):
        raise ValueError(f"New Mexico PDL p.{page}: unexpected table header {header}")
    preferred = header[0] == "Preferred product"
    if not section:
        raise ValueError(f"New Mexico PDL p.{page}: product table with no class heading above it")
    rows: list[dict[str, Any]] = []
    for line in table[1:]:
        # Merged grid columns come back as None; a sliver under the last rule is entirely blank.
        cells = [join_cell(c) for c in line if c is not None]
        if not any(cells):
            continue
        if len(cells) != 3 or not cells[0] or not cells[1]:
            raise ValueError(f"New Mexico PDL p.{page}: incomplete product row {cells}")
        drug, strengths, note = cells
        flags: list[str] = []
        notes: list[str] = []
        if note:
            conditional = re.match(r"PA\b", note)
            if not (conditional or re.search(r"\bCC\b|clinical criteria", note, re.I)):
                raise ValueError(f"New Mexico PDL p.{page}: unread note {note!r} on {drug}")
            flags.append("PA")
            # A segment starting "PA" reads as a conditional PA, which a non-preferred product's is not.
            notes.append(note if preferred else f"Note: {note}")
        rows.append(pdl_row(drug, preferred, section, notes, flags,
                            " | ".join(t for t in cells if t), strengths=strengths, page=page))
    return rows


def extract_newmexico_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore
    layout = "newmexico-pdl-mupdf"
    rows: list[dict[str, Any]] = []
    section = ""
    skipped: list[str] = []
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            spans = page_spans(page)
            headers = sum(s[4].strip() == NM_STRENGTHS_HEADER for s in spans)
            if not headers:  # cover, abbreviation key, table of contents
                if rows and any(s[4].strip().endswith("product") for s in spans):
                    raise ValueError(f"New Mexico PDL p.{pn}: product table without the expected header")
                stats["skipped_pages"].append(pn)
                continue
            tables = [(t.bbox, t.extract()) for t in page.find_tables().tables]
            tables = [(box, data) for box, data in tables
                      if any(join_cell(c or "") == NM_STRENGTHS_HEADER for c in data[0])]
            if len(tables) != headers:
                raise ValueError(f"New Mexico PDL p.{pn}: {headers} table headers, {len(tables)} tables read")
            headings = sorted((s[1], norm_space(s[4])) for s in spans
                              if s[6] >= 12.5 and not any(box[1] <= s[1] < box[3] for box, _ in tables))
            for box, data in sorted(tables, key=lambda t: t[0][1]):
                while headings and headings[0][0] < box[1]:
                    section = headings.pop(0)[1]
                rows.extend(newmexico_rows(data, section, pn))
            if headings:
                raise ValueError(f"New Mexico PDL p.{pn}: class heading below the last table: {headings}")
            skipped.extend(s[4] for s in spans if s[4].startswith("No non-preferred"))
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    stats["skipped_lines"] = skipped
    return rows, stats


# ---------------------------------------------------------------- Connecticut Medicaid PDL
# Four independent ruled columns per page, read down each column. Every product printed is preferred;
# non-preferred products are not printed at all. A grey cell is a class heading, orange and centred
# green cells are class notes, green or blue product cells mark step-therapy and clinical PA classes
# (whose preferred products are exempt). A bold product is a preferred brand with a non-preferred
# generic. Page 1's first column is the legend, not a product list.

CT_GREY, CT_ORANGE, CT_GREEN, CT_BLUE = (0.75, 0.75, 0.75), (1.0, 0.8, 0.6), (0.84, 0.91, 0.79), (0.82, 0.89, 0.95)
CT_QUALIFIER_RE = re.compile(r"\s*\(\s*(?:DX CODE REQ|not\b|\d{4,5}-\d{3,4}-\d)[^()]*\)", re.I)


class ConnecticutState:
    def __init__(self) -> None:
        self.section = ""
        self.class_notes: list[str] = []
        self.heading_open = False
        self.rows: list[dict[str, Any]] = []
        self.empty_classes: list[str] = []


def parse_connecticut_cells(cells: list[tuple], state: ConnecticutState, page: int) -> None:
    """One column, top to bottom: (text, bold, fill) for every non-blank cell."""
    for text, bold, fill in cells:
        if fill is not None and fill not in (CT_GREY, CT_ORANGE, CT_GREEN, CT_BLUE):
            raise ValueError(f"Connecticut PDL p.{page}: unknown cell colour {fill} on {text!r}")
        if fill == CT_GREY:
            if state.heading_open:
                state.section = f"{state.section} {text}"
            else:
                state.section, state.class_notes, state.heading_open = text, [], True
            continue
        if fill == CT_ORANGE or text == "(STEP THERAPY CATEGORY)":
            state.class_notes.append(text.strip("()") if text.endswith(")") and text.startswith("(") else text)
            continue
        if not state.section:
            raise ValueError(f"Connecticut PDL p.{page}: {text!r} has no class heading above it")
        if text.startswith("***"):  # a notice, or a sub-label and form links, which are not kept
            if "OPIOIDS MAY REQUIRE" in text or "REPATHA REQUIRES" in text:
                state.class_notes.append(text.strip("* "))
            continue
        if text.startswith("All agents require"):
            state.empty_classes.append(f"{state.section}: {text}")
            state.heading_open = False
            continue
        state.heading_open = False
        drug = text.rstrip("* ")
        qualifiers = [q.strip()[1:-1].strip() for q in CT_QUALIFIER_RE.findall(drug)]
        drug = norm_space(CT_QUALIFIER_RE.sub("", drug))
        cut = drug.rfind("(")  # a long name is cut off at the cell's edge, mid-bracket
        truncated = cut > drug.rfind(")")
        if truncated:
            drug = drug[:cut].rstrip()
        notes = ["Preferred"]
        if truncated:
            notes.append("name cut off in the source")
        if bold:
            notes.append("Preferred brand whose generic is non-preferred (bold)")
        notes.extend(qualifiers)
        flags: list[str] = []
        for note in state.class_notes:
            if "OPIOIDS MAY REQUIRE" in note:
                # Starts with "PA" so the auditor reads it as a conditional PA, which it is.
                notes.append("PA may be required above a cumulative morphine milligram equivalent threshold")
            elif note.startswith("REPATHA REQUIRES"):
                if drug.startswith("REPATHA"):
                    flags.append("PA")
                    notes.append(note)
            else:
                notes.append(note)
        state.rows.append({"drug": drug, "tier": None, "status": "Preferred", "notes": "; ".join(notes),
                           "flags": flags, "section": state.section, "raw": text, "page": page,
                           **({"genericNonPreferred": True} if bold else {})})


def connecticut_spans(page: Any) -> list[tuple]:
    """page_spans() from the text-drawing runs: `get_text` merges a clipped name with the cell to its
    right into one span."""
    out = []
    for run in page.get_texttrace():
        text = "".join(chr(char[0]) for char in run["chars"])
        if text.strip():
            x0, y0, x1, y1 = run["bbox"]
            out.append((x0, y0, x1, y1, text, run["font"], run["size"]))
    return out


def connecticut_columns(table_cells: list[list[Optional[tuple]]], spans: list[tuple],
                        fills: list[tuple]) -> tuple[list[list[tuple]], int]:
    """(columns of (text, bold, fill), spans placed). A span belongs to the cell it starts in: long
    names run past the right rule into the next column."""
    columns: dict[int, list[tuple]] = {}
    placed = 0
    for row in table_cells:
        for index, box in enumerate(row):
            if box is None:
                continue
            x0, y0, x1, y1 = box
            inside = sorted((s for s in spans if x0 - 1 <= s[0] < x1 - 1 and y0 <= (s[1] + s[3]) / 2 < y1),
                            key=lambda s: (round(s[1]), s[0]))
            placed += len(inside)
            if not inside:
                continue
            colour = None
            for fx0, fy0, fx1, fy1, rgb in fills:
                if fx0 <= (x0 + x1) / 2 <= fx1 and fy0 <= (y0 + y1) / 2 <= fy1:
                    colour = None if rgb in ((1.0, 1.0, 1.0), (0.0, 0.0, 0.0)) else rgb
            columns.setdefault(index, []).append((_segment(inside)["text"], "Bold" in inside[0][5], colour))
    return [columns[i] for i in sorted(columns)], placed


def extract_connecticut_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore
    layout = "connecticut-pdl-mupdf"
    state = ConnecticutState()
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            tables = page.find_tables().tables
            if len(tables) != 1 or tables[0].col_count != 4:
                raise ValueError(f"Connecticut PDL p.{pn}: expected one four-column table")
            table = tables[0]
            spans = connecticut_spans(page)
            fills = [(*d["rect"], tuple(round(c, 2) for c in d["fill"])) for d in page.get_drawings()
                     if d.get("fill") and d["rect"].height > 4]
            columns, placed = connecticut_columns([row.cells for row in table.rows], spans, fills)
            # Only the date and page number print outside the table.
            below = sum(s[1] >= table.bbox[3] for s in spans)
            if placed + below != len(spans):
                raise ValueError(f"Connecticut PDL p.{pn}: {len(spans) - placed - below} text spans outside every cell")
            if pn == 1:
                if not columns or not columns[0][0][0].startswith("CONNECTICUT MEDICAID"):
                    raise ValueError("Connecticut PDL p.1: the legend column is not where it was")
                columns = columns[1:]
            for cells in columns:
                parse_connecticut_cells(cells, state, pn)
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    stats["classes_without_products"] = state.empty_classes
    return state.rows, stats


# ---------------------------------------------------------------- ruled three-column plan lists
# Drug name | tier or status | restrictions, one ruled row per product (PyMuPDF find_tables).

def join_cell(text: str) -> str:
    """Join a wrapped cell. A line broken after "-" or "/" continues the same word."""
    out = ""
    for line in (norm_space(part) for part in text.split("\n")):
        if line:
            out += line if not out or re.search(r"\S[-/]$", out) else " " + line
    return out


# Dosage-form shorthand the name matcher would otherwise read as part of the drug name, or lose the
# extended/delayed release with (tokens holding digits are dropped by the matcher).
FORM_ABBREVIATIONS = {
    "tabs": "tablet", "caps": "capsule", "soln": "solution", "susp": "suspension",
    "susr": "suspension", "susy": "injection suspension", "solr": "solution", "tb12": "tablet er",
    "tb24": "tablet er", "t24a": "tablet er", "tbcr": "tablet er", "tbec": "tablet dr", "tbed": "tablet er odt",
    "cp12": "capsule er", "cp24": "capsule er", "cpcr": "capsule er", "cpdr": "capsule dr", "cpep": "capsule dr",
    "suer": "suspension er", "tbdp": "tablet odt", "subl": "sublingual tablet", "chew": "chewable tablet",
    "soaj": "injection auto-injector", "sosy": "injection syringe", "sopn": "injection pen",
    "soct": "injection cartridge", "sotj": "injection", "ajkt": "injection auto-injector kit",
    "pskt": "injection syringe kit", "ptch": "patch", "pt24": "patch", "ptwk": "patch", "pttw": "patch",
    "crea": "cream", "lotn": "lotion", "oint": "ointment", "aero": "aerosol inhalation",
    "aers": "aerosol inhalation", "aerb": "aerosol inhalation", "aepb": "inhaler", "nebu": "inhalation solution",
    "liqd": "liquid", "supp": "suppository",
}
ROUTE_ABBREVIATIONS = {"PO": "oral", "IJ": "injection", "IM": "injection", "IV": "injection", "SC": "injection",
                       "EX": "external", "TD": "transdermal", "OP": "ophthalmic", "SL": "sublingual",
                       "VA": "vaginal", "IN": "inhalation", "NA": "nasal"}


def expand_forms(name: str, style: str) -> str:
    """Spell out a list's dosage-form shorthand. The source spelling stays in the row's `raw`."""
    if style == "medispan":  # Meridian: form and route codes are upper case
        def swap(match: re.Match) -> str:
            token = match.group(0)
            if not token.isupper():
                return token
            return ROUTE_ABBREVIATIONS.get(token, FORM_ABBREVIATIONS.get(token.lower(), token))
        return re.sub(r"(?<![\w-])[A-Z][A-Z0-9]{1,3}(?![\w-])", swap, name)
    if style == "lower":  # BCBST
        return re.sub(r"(?<![\w-])[a-z][a-z0-9]{2,3}(?![\w-])",
                      lambda m: FORM_ABBREVIATIONS.get(m.group(0), m.group(0)), name)
    if style == "bcbs":  # BCBS Community IL
        name = re.sub(r"\bpow(?:d)? ba\b|\bpowd\b", "powder", name)
        name = re.sub(r"\bpref syr\b|\bprefilled syr\b|\bsyr\b", "syringe", name)
        for short, full in (("inhal", "inhalation"), ("aero", "aerosol"), ("aer", "aerosol"), ("nebu", "inhalation"),
                            ("sl", "sublingual"), ("vag", "vaginal"), ("td", "transdermal")):
            name = re.sub(rf"(?<![\w-]){short}(?![\w-])", full, name)
    return name


# Parentheticals that describe a route, source or pack. The matcher reads a row's parenthetical as
# another name, so "(eye)" would make every eye drop answer for any record saying "(eye)".
GLOSS_RE = re.compile(r"\s*\((?:eye|ear|nasal|otic|ophth|topical|rectal|dental|vaginal|mouth-throat|human|porcine|"
                      r"recombinant|isophane|pf|rx|otc|antineoplastic|\d+|generic [a-z]+)\)", re.I)


def drop_glosses(name: str) -> str:
    return norm_space(GLOSS_RE.sub(" ", name))


class RuledProfile:
    def __init__(self, layout: str, tiers: dict[str, tuple[str, str]], name_header: str = "Drug Name",
                 tier_header: str = "Drug Tier", forms: str = "", pa_tiers: tuple[str, ...] = (),
                 blank: str = "continuation", unprinted_pa_tiers: tuple[str, ...] = ()) -> None:
        self.layout, self.tiers, self.forms, self.pa_tiers, self.blank = layout, tiers, forms, pa_tiers, blank
        self.unprinted_pa_tiers = unprinted_pa_tiers
        self.name_header, self.tier_header = name_header, tier_header


def _listed(*values: str) -> dict[str, tuple[str, str]]:
    return {value: (value, "formulary") for value in values}


MERIDIAN_PROFILE = RuledProfile(
    "meridian-mupdf", forms="medispan", pa_tiers=("NP",),
    tiers={"P": ("Preferred", "formulary"),
           "NP": ("Non-preferred (requires prior authorization)", "formulary"),
           "NF": ("Non-formulary", "nonformulary")})
# The column prints PA itself; the 2025 edition leaves some NP products (anticonvulsants) without it.
BCBS_IL_PROFILE = RuledProfile(
    "bcbs-il-medicaid-mupdf", forms="bcbs", tier_header="Preferred Status",
    tiers={"P": ("Preferred", "formulary"), "NP": ("Non-preferred", "formulary"),
           "SC": ("Supplemental coverage", "formulary")})
ABHIL_PROFILE = RuledProfile(
    "aetna-better-health-il-mupdf", name_header="Prescription Drug Name", blank="star-heading",
    # The key does not say a non-preferred drug needs PA, and many such rows print no PA code.
    unprinted_pa_tiers=("Non – Preferred",),
    tiers={"Preferred": ("Preferred", "formulary"), "Non – Preferred": ("Non-preferred", "formulary")})
BCBSM_PROFILE = RuledProfile(
    "bcbsm-mupdf", blank="heading",
    tiers={**_listed("Generic", "Preferred brand", "Nonpreferred brand", "Preventive", "Covered $0",
                     "Preferred brand specialty", "Nonpreferred specialty", "Generic specialty"),
           "Not covered": ("Not covered", "nonformulary")})
AETNA_ACP_PROFILE = RuledProfile(
    "aetna-acp-mupdf", name_header="Prescription Drug Name", blank="heading",
    tiers={**_listed("PG", "PB", "NP", "CE", "PSP", "NPSP"), "NF": ("Non-formulary", "nonformulary")})
SENTARA_PROFILE = RuledProfile(
    "sentara-mupdf", tiers={t: (f"Tier {t}", "formulary") for t in "12349"})
# The Virginia Medicaid edition prints Generic or Brand where the commercial one prints a tier number.
SENTARA_MEDICAID_PROFILE = RuledProfile("sentara-medicaid-mupdf", tiers=_listed("Generic", "Brand"))

_PRIME = "https://www.myprime.com/content/dam/prime/memberportal/WebDocs/2026/Formularies/"
_SENTARA = "https://shc-p-001.sitecorecontenthub.cloud/api/public/content/"
RULED_LIST_PROFILES = {
    "https://www.ilmeridian.com/content/dam/centene/meridian/il/pdf/IL_Meridian_Preferred_Drug_List_20260701.pdf": MERIDIAN_PROFILE,
    "https://www.bcbsil.com/medicaid/pdf/bcchp-drug-list-il.pdf": BCBS_IL_PROFILE,
    "https://www.bcbsil.com/il/documents/medicaid/bcchp/bcchp-drug-list-il.pdf": BCBS_IL_PROFILE,
    "https://www.aetnabetterhealth.com/content/dam/aetna/medicaid/pdfs/formulary/ABHIL_Formulary.pdf": ABHIL_PROFILE,
    "https://www.bcbsm.com/amslibs/content/dam/public/marketplace/2026-individual/documents/custom-select-drug-list/five-tier.pdf": BCBSM_PROFILE,
    "https://www.aetna.com/content/dam/aetna/pdfs/aetnacom/individuals-families-health-insurance/document-library/pharmacy/2026_Advanced_Control_Plan_Aetna_01012026.pdf": AETNA_ACP_PROFILE,
    _SENTARA + "form-doc-drug-list-standard-formulary?v=bc1e43fc": SENTARA_PROFILE,
    _SENTARA + "997ff47b1f3f4230b5cfa61fb88fbb06?v=4a5919a2": SENTARA_PROFILE,
    _SENTARA + "c578301cc93142fab86c08ba7f99e697?v=aa8c0486": SENTARA_MEDICAID_PROFILE,
}


# Aetna's note N8 restricts only the higher strengths a row lists; the row prints no PA code.
HIGH_STRENGTH_PA_RE = re.compile(r"High Strength Requires Prior Auth", re.I)


def parse_ruled_list_table(table: list[list[Optional[str]]], profile: RuledProfile, section: str,
                           rows: list[dict[str, Any]], page: int) -> str:
    """Append one table's products to `rows`; return the class heading in force afterwards.

    A blank tier cell is a class heading (merged cell, or the profile's own heading form) or the rest
    of a row split across a column or page. Anything else that cannot be classified stops the run.
    """
    for cells in table[1:]:
        if len(cells) < 3 or any((extra or "").strip() for extra in cells[3:]):
            raise ValueError(f"Unexpected columns on page {page}: {cells}")
        name, tier, notes = (join_cell(c or "") for c in cells[:3])
        if not tier:
            if not name and not notes:
                continue
            if notes:
                raise ValueError(f"Restrictions without a tier on page {page}: {name} | {notes}")
            if cells[1] is None or (profile.blank == "star-heading" and name.startswith("*")):
                section = name
            elif profile.blank == "heading":
                if name[:1].islower() or re.search(r"\d\s*(?:mg|mcg|ml)\b", name, re.I):
                    raise ValueError(f"Product without a tier on page {page}: {name}")
                section = name
            else:
                if not rows:
                    raise ValueError(f"Continuation before any product on page {page}: {name}")
                last = rows[-1]
                _set_name(last, profile, last["sourceName"] + " " + name)
            continue
        if tier not in profile.tiers or not name:
            raise ValueError(f"Unrecognized row on page {page}: {name!r} | {tier!r} | {notes!r}")
        status, formulary = profile.tiers[tier]
        flags = extract_flags(notes)
        if tier in profile.pa_tiers and "PA" not in flags:
            flags.insert(0, "PA")
        # An inferred PA supports neither a PA claim nor a "no PA" claim: the row goes to policy review.
        unprinted = tier in profile.unprinted_pa_tiers and "PA" not in flags
        implied = "No PA code printed; PA is only implied by non-preferred status" if unprinted else ""
        if HIGH_STRENGTH_PA_RE.search(notes):  # conditional: neither "PA for all of it" nor "no PA"
            implied = "PA (high strength only)"
            if "PA" not in flags:
                flags.insert(0, "PA")
        row = {"tier": tier, "status": status, "formularyStatus": formulary,
               "notes": "; ".join(t for t in (status, implied, notes) if t), "restrictions": notes,
               "flags": flags, "section": section, "page": page}
        if unprinted:
            row.update(requiresPolicyReview=True, reviewReason=implied)
        _set_name(row, profile, name)
        rows.append(row)
    return section


def _set_name(row: dict[str, Any], profile: RuledProfile, source_name: str) -> None:
    """The matcher's name: forms spelled out, and no text that names a different product."""
    name = source_name.replace("–", " - ")
    name = re.sub(r"\bamphet\b", "amphetamine", re.sub(r"\bdextroamphet\b", "dextroamphetamine", name))
    name = re.sub(r"\(base (?:equivalent|equiv|eq)\.?\)", " ", name, flags=re.I)
    if profile is MERIDIAN_PROFILE:  # "(Use X)" points at the alternative, it does not name this product
        name = re.sub(r"\(Use (?:[^()]|\([^()]*\))*\)", " ", name)
    if profile is BCBS_IL_PROFILE and name[:1].islower():  # "(Requip xl)" is the reference brand
        references = re.findall(r"\(([^()]*)\)", name)
        if references:
            row["genericReference"] = "; ".join(references)
            name = re.sub(r"\([^()]*\)", " ", name)
    if profile is AETNA_ACP_PROFILE:
        name = re.sub(r"\bBREATH[ -]ACTIVATED\b", " ", name, flags=re.I)
    row["sourceName"] = source_name
    row["drug"] = re.sub(r"\s+,", ",", drop_glosses(expand_forms(norm_space(name), profile.forms)))
    row["generic"] = source_name[:1].islower()
    row["raw"] = norm_space(f"{source_name} | tier {row['tier']} | {row['restrictions']}")


def _form_classes(name: str) -> set[str]:
    classes = {"tablet": r"tablet", "capsule": r"capsule", "liquid": r"solution|suspension|liquid",
               "inject": r"inject|syringe|intramuscular|subcutaneous|intravenous|cartridge",
               "topical": r"cream|ointment|\bgel\b|lotion|foam", "patch": r"patch", "inhal": r"inhal|aerosol"}
    return {cls for cls, pattern in classes.items() if re.search(pattern, name, re.I)}


def drop_ingredient_aliases(rows: list[dict[str, Any]]) -> None:
    """A brand row's "(ingredient)" must not answer for a generic the list prints in its own row.

    The ingredient stays when the brand is the only listing of it in that dosage form.
    """
    generics = [(row["drug"].lower(), _form_classes(row["drug"])) for row in rows if row["generic"]]
    for row in rows:
        match = None if row["generic"] else re.search(r"\s*\(([^()]*)\)$", row["drug"])
        if match is None:
            continue
        ingredient, forms = match.group(1).lower(), _form_classes(row["drug"])
        if any(name.startswith(ingredient + " ") and (not forms or not have or forms & have) for name, have in generics):
            row["ingredient"] = match.group(1)
            row["drug"] = row["drug"][: match.start()]


def extract_ruled_list_pdf(path: Path, profile: RuledProfile) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore
    rows: list[dict[str, Any]] = []
    section = ""
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [],
                                 "layouts": {profile.layout: 0}}
        for pn, page in enumerate(document, start=1):
            found = []
            for table in page.find_tables().tables:
                cells = table.extract()
                header = [join_cell(c or "") for c in cells[0][:2]]
                if header == [profile.name_header, profile.tier_header]:
                    found.append((table, cells))
            if not found:
                stats["skipped_pages"].append(pn)
                continue
            found.sort(key=lambda item: (round(item[0].bbox[0]), item[0].bbox[1]))
            # A named status in the tier column but outside every table would be a lost row.
            texts = [((line["bbox"][0] + line["bbox"][2]) / 2, (line["bbox"][1] + line["bbox"][3]) / 2,
                      norm_space("".join(s["text"] for s in line["spans"])))
                     for block in page.get_text("dict")["blocks"] for line in block.get("lines", [])]
            for table, _cells in found:
                left, _top, right, head_bottom = table.rows[0].cells[1]
                name_left = table.rows[0].cells[0][0]
                for x, y, text in texts:
                    if text in profile.tiers and left < x < right and y > head_bottom and not any(
                            t.bbox[0] < x < t.bbox[2] and t.bbox[1] < y < t.bbox[3] for t, _c in found
                    ) and any(name_left < nx < left and abs(ny - y) < 4 for nx, ny, _t in texts):
                        raise ValueError(f"Tier cell outside the table on page {pn}, y={y:.0f}")
            before = len(rows)
            for _table, cells in found:
                section = parse_ruled_list_table(cells, profile, section, rows, pn)
            if len(rows) == before:
                raise ValueError(f"Table without products on page {pn}")
            stats["table_pages"] += 1
            stats["layouts"][profile.layout] += 1
    if profile is AETNA_ACP_PROFILE:
        drop_ingredient_aliases(rows)
    return rows, stats


# ---------------------------------------------------------------- Priority Partners (Maryland HealthChoice)
# Ruled rows of indent | Drug Name | Requirements/Limits; class headings are merged rows. Brand or
# generic is printed only as 1 pt text, which the page does not show.

PPMCO_URL = "https://www.ppmco.org/wp-content/uploads/2023/03/ppmco_formulary.pdf"
PPMCO_HEADER = ["Drug Name", "Requirements/Limits"]


def parse_ppmco_rows(cells: list[list[Optional[tuple]]], spans: list[tuple], section: str,
                     rows: list[dict[str, Any]], page: int) -> str:
    """Append one page's products to `rows`; return the class heading in force afterwards.

    `cells` is each table row's cell boxes after the header, `spans` are (x0, y0, x1, y1, text, size).
    """
    def inside(box: tuple) -> list[tuple]:
        return sorted((s for s in spans if box[0] - 1 <= (s[0] + s[2]) / 2 < box[2] + 1
                       and box[1] <= (s[1] + s[3]) / 2 < box[3]), key=lambda s: (round(s[1] / 4), s[0]))

    def text(found: list[tuple]) -> str:
        return norm_space(" ".join(s[4] for s in found if s[5] > 3))

    for row in cells:
        if row[1] is None:
            section = text(inside(row[0])) or section
            continue
        printed, notes = inside(row[1]), text(inside(row[2]))
        name = text(printed)
        if not name:
            if notes:
                raise ValueError(f"Priority Partners p.{page}: restrictions without a drug: {notes}")
            continue
        # The list separates codes with commas; rows.notes uses ";" so "PA, QL (...)" is not read as
        # a PA with a condition. "Opioid PA" is, by the legend, PA only above a daily dose.
        notes = re.sub(r",(?![^()]*\))", ";", notes).replace("Opioid PA", "PA above 90 MME per day, all opioids")
        kind = [s[4].strip() for s in printed if s[5] <= 3]
        rows.append({"drug": drop_glosses(norm_space(re.sub(r"\(generic of [^)]*\)", " ", name))), "tier": "",
                     "status": "Formulary", "formularyStatus": "formulary", "notes": notes,
                     "flags": extract_flags(notes), "section": section, "page": page,
                     "generic": kind[:1] == ["Generic drug"], "raw": norm_space(f"{name} | {notes}")})
    return section


def extract_ppmco_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore
    layout = "ppmco-mupdf"
    rows: list[dict[str, Any]] = []
    section = ""
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [],
                                 "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            found = [t for t in page.find_tables().tables
                     if t.col_count == 3 and [norm_space(c or "") for c in t.extract()[0][1:]] == PPMCO_HEADER]
            if not found:
                if rows and "Requirements/Limits" in page.get_text():
                    raise ValueError(f"Priority Partners p.{pn}: a drug table that did not read")
                stats["skipped_pages"].append(pn)
                continue
            spans = [(*s["bbox"], s["text"], s["size"]) for b in page.get_text("dict")["blocks"]
                     for line in b.get("lines", []) for s in line["spans"] if s["text"].strip()]
            for table in found:
                body = [row.cells for row in table.rows[1:]]
                top, bottom = table.rows[0].bbox[3], table.bbox[3]
                left, right = table.bbox[0], table.bbox[2]
                boxes = [c for row in body for c in row if c]
                lost = [s[4] for s in spans if s[5] > 3 and top < (s[1] + s[3]) / 2 < bottom and left < s[0] < right
                        and not any(b[1] <= (s[1] + s[3]) / 2 < b[3] for b in boxes)]
                if lost:
                    raise ValueError(f"Priority Partners p.{pn}: text outside every row: {lost[:3]}")
                section = parse_ppmco_rows(body, spans, section, rows, pn)
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return rows, stats


# ---------------------------------------------------------------- BCBST Essential Formulary

def parse_bcbst_lines(lines: list[tuple], rules: list[float], section: str, page: int) -> tuple[list[dict[str, Any]], str]:
    """One product between each pair of drawn row rules: name | tier | requirements.

    `lines` are (x0, y0, x1, y1, text, bold). Bold lines are column titles and class headings.
    """
    rows: list[dict[str, Any]] = []
    edges = sorted(set(round(y, 1) for y in rules))
    body = sorted([l for l in lines if 60 < l[1] < 725 and l[4] not in ("Drug Name", "Drug Tier", "Requirements/Limits")],
                  key=lambda l: (round(l[1], 1), l[0]))
    used = 0
    for lo, hi in zip(edges, edges[1:]):
        inside = [l for l in body if lo < (l[1] + l[3]) / 2 < hi]
        used += sum(not l[5] for l in inside)
        cells = [norm_space(" ".join(l[4] for l in inside if not l[5] and low <= l[0] < high))
                 for low, high in ((0, 360), (360, 405), (405, 612))]
        name, tier, notes = cells
        if not any(cells):
            continue
        if not name or not re.fullmatch(r"[1-5]", tier):
            raise ValueError(f"Unreadable BCBST row on page {page}, y={lo}: {cells}")
        headings = [l for l in body if l[5] and l[1] < lo + 2]
        current = norm_space(headings[-1][4]) if headings else section
        rows.append({"drug": drop_glosses(expand_forms(name, "lower")), "tier": tier, "status": f"Tier {tier}",
                     "formularyStatus": "formulary", "notes": notes, "flags": extract_flags(notes),
                     "section": current, "page": page, "raw": norm_space(f"{name} | tier {tier} | {notes}")})
    if used != sum(not l[5] for l in body):
        raise ValueError(f"BCBST text outside the ruled rows on page {page}")
    headings = [l for l in body if l[5]]
    return rows, norm_space(headings[-1][4]) if headings else section


def extract_bcbst_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore
    layout = "bcbst-mupdf"
    rows: list[dict[str, Any]] = []
    section = ""
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            rules = [(d["rect"].y0 + d["rect"].y1) / 2 for d in page.get_drawings()
                     if d["rect"].height < 1.5 and d["rect"].width > 250 and 90 < d["rect"].x0 < 100]
            if not rules:
                stats["skipped_pages"].append(pn)
                continue
            lines = [(*line["bbox"], "".join(s["text"] for s in line["spans"]).strip(),
                      any("Bold" in s["font"] or s["flags"] & 16 for s in line["spans"]))
                     for block in page.get_text("dict")["blocks"] for line in block.get("lines", [])]
            found, section = parse_bcbst_lines([l for l in lines if l[4]], rules, section, pn)
            if not found:
                stats["skipped_pages"].append(pn)
                continue
            rows.extend(found)
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return rows, stats


# ---------------------------------------------------------------- Kaiser Washington

def parse_kaiser_wa_half(lines: list[tuple], boundaries: list[float], columns: tuple[float, float, float, float],
                         top: float, section: str, page: int) -> tuple[list[dict[str, Any]], str]:
    """One half of the two-half page: Drug Name | Drug Tier | Notes between ruled rows.

    `lines` are (x0, y0, x1, y1, text, white); white text is a class heading on a shaded band.
    ACA preventive products ("++") can print no tier.
    """
    left, tier_x, notes_x, right = columns
    body = sorted([l for l in lines if left - 2 <= l[0] < right and top < l[1] < 722], key=lambda l: (round(l[1], 1), l[0]))
    rows: list[dict[str, Any]] = []
    used = 0
    edges = sorted(set(round(y, 1) for y in boundaries if y > top - 6))
    heading: list[str] = []
    for lo, hi in zip(edges, edges[1:]):
        inside = [l for l in body if lo < (l[1] + l[3]) / 2 < hi]
        used += len(inside)
        white = [l[4] for l in inside if l[5]]
        if white:
            heading.extend(white)
        cells = [norm_space(" ".join(l[4] for l in inside if not l[5] and low <= l[0] < high))
                 for low, high in ((0, tier_x - 2), (tier_x - 2, notes_x - 2), (notes_x - 2, right))]
        name, tier, notes = cells
        if not any(cells) or (not name and not notes and tier):  # a ruled row the list left unnamed
            continue
        if not name or not re.fullmatch(r"[1-6]?", tier) or not (tier or notes):
            raise ValueError(f"Unreadable Kaiser WA row on page {page}, y={lo}: {cells}")
        if heading:
            section, heading = norm_space(" ".join(heading)), []
        rows.append({"drug": drop_glosses(name), "tier": tier or None, "status": f"Tier {tier}" if tier else "Listed",
                     "formularyStatus": "formulary", "notes": notes, "flags": extract_flags(notes),
                     "section": section, "page": page, "raw": norm_space(f"{name} | tier {tier} | {notes}")})
    if used != len(body):
        raise ValueError(f"Kaiser WA text outside the ruled rows on page {page}")
    return rows, norm_space(" ".join(heading)) if heading else section


def extract_kaiser_wa_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore
    layout = "kaiser-wa-mupdf"
    rows: list[dict[str, Any]] = []
    section = ""
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            lines = [(*line["bbox"], "".join(s["text"] for s in line["spans"]).strip(),
                      all(s["color"] == 0xFFFFFF for s in line["spans"] if s["text"].strip()))
                     for block in page.get_text("dict")["blocks"] for line in block.get("lines", [])]
            lines = [l for l in lines if l[4]]
            headers = sorted([l for l in lines if l[4] == "Notes" and l[1] < 60], key=lambda l: l[0])
            if not headers:
                stats["skipped_pages"].append(pn)
                continue
            drawings = [d["rect"] for d in page.get_drawings()]
            verticals = sorted(r.x0 for r in drawings if r.width < 1.2 and r.height > 8)
            found: list[dict[str, Any]] = []
            for header in headers:
                notes_x = max(x for x in verticals if x < header[0])
                tier_x = max(x for x in verticals if x < notes_x - 20)
                left = max(x for x in verticals if x < tier_x - 80)
                boundaries = []
                for r in drawings:
                    if r.width > 100 and abs(r.x0 - left) < 4:
                        boundaries.extend([r.y0, r.y1] if r.height >= 3 else [(r.y0 + r.y1) / 2])
                half, section = parse_kaiser_wa_half(lines, boundaries, (left, tier_x, notes_x, left + 248),
                                                     header[3] + 3, section, pn)
                found.extend(half)
            if not found:
                raise ValueError(f"Kaiser WA header without rows on page {pn}")
            rows.extend(found)
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return rows, stats


# ---------------------------------------------------------------- Aetna Standard Plan Drug Guide
# A list of preferred products by class, then "formulary removals". No tier, PA or ST is printed.

def _aetna_names(text: str) -> tuple[str, str]:
    """(product name, exceptions). "(except ...)" lists strengths or NDCs that are NOT the listed item."""
    pattern = r"\(except(?:[^()]|\([^()]*\))*\)?|\[[^\]]*\]"
    exceptions = " ".join(m.group(0) for m in re.finditer(pattern, text))
    return norm_space(re.sub(pattern, " ", text)).strip(" ,"), exceptions


def split_outside_brackets(text: str) -> list[str]:
    """Split a comma list, keeping commas inside (possibly nested) parentheses or brackets."""
    parts, depth, start = [], 0, 0
    for i, char in enumerate(text):
        if char in "([":
            depth += 1
        elif char in ")]":
            depth = max(0, depth - 1)
        elif char == "," and depth == 0:
            parts.append(text[start:i])
            start = i + 1
    parts.append(text[start:])
    return [part.strip() for part in parts if part.strip()]


def parse_aetna_category_lines(lines: list[tuple], section: str, page: int) -> tuple[list[dict[str, Any]], str]:
    """Four columns of entries under bold class headings; a wrapped entry is indented.

    `lines` are (x0, y0, x1, y1, text, bold, white). White text is a category banner or the key.
    """
    key = any(l[4] == "Key" and l[6] for l in lines)
    body = [l for l in lines if (140 if key else 30) < l[1] < 745 and not l[6] and l[4] != "•"]
    columns: dict[int, list[tuple]] = {}
    for line in body:
        columns.setdefault(int((line[0] - 10) // 143.7), []).append(line)
    entries: list[list[Any]] = []
    heading: list[str] = []
    for _number, column in sorted(columns.items()):
        plain = [l[0] for l in column if not l[5]]
        base = min(plain) if plain else 0.0
        for line in sorted(column, key=lambda l: l[1]):
            if line[5]:
                heading.append(line[4])
                continue
            if heading:
                section, heading = norm_space(" ".join(heading)), []
            if line[0] > base + 5 and entries:
                entries[-1][0] += "\n" + line[4]
            else:
                entries.append([line[4], section])
    rows = []
    for text, under in entries:
        source = join_cell(text)
        name, exceptions = _aetna_names(source)
        # "(except ...)" leaves some strengths or packs off, so the row cannot refute a non-formulary claim.
        rows.append({"drug": name, "tier": None, "status": "Listed",
                     "formularyStatus": "formulary-with-exceptions" if exceptions else "formulary",
                     "notes": "Listed as a preferred option", "exceptions": exceptions, "flags": [],
                     "section": under, "page": page, "raw": f"{source} | listed | {under}"})
    return rows, norm_space(" ".join(heading)) if heading else section


def column_lines(words: list[tuple], cuts: list[float]) -> list[tuple]:
    """(x0, y0, x1, y1, text) from PyMuPDF words, cut where an option column starts.

    A long product name and its first option can share one text line.
    """
    groups: dict[tuple, list[tuple]] = {}
    for word in words:
        groups.setdefault((word[5], word[6], sum(word[0] >= cut for cut in cuts)), []).append(word)
    return [(min(w[0] for w in g), min(w[1] for w in g), max(w[2] for w in g), max(w[3] for w in g),
             " ".join(w[4] for w in g)) for g in groups.values()]


def parse_aetna_removal_lines(lines: list[tuple], page: int) -> list[dict[str, Any]]:
    """Two DRUG NAME(S) | PREFERRED OPTION(S) pairs; a wider line gap starts the next removal."""
    names = sorted([l for l in lines if l[4] == "DRUG NAME(S)"], key=lambda l: l[0])
    options = sorted([l for l in lines if l[4] == "PREFERRED OPTION(S)"], key=lambda l: l[0])
    if len(names) != len(options):
        raise ValueError(f"Unpaired removal headers on page {page}")
    rows: list[dict[str, Any]] = []
    for i, (name_head, option_head) in enumerate(zip(names, options)):
        start, split = name_head[0] - 3, option_head[0] - 3
        end = names[i + 1][0] - 3 if i + 1 < len(names) else 612
        body = sorted([l for l in lines if start <= l[0] < end and name_head[3] + 3 < l[1] < 745], key=lambda l: (l[1], l[0]))
        items: list[list[tuple]] = []
        for line in (l for l in body if l[0] < split):
            if items and line[1] - items[-1][-1][1] <= 15:
                items[-1].append(line)
            else:
                items.append([line])
        for n, item in enumerate(items):
            low = item[0][1] - 3
            high = items[n + 1][0][1] - 3 if n + 1 < len(items) else 745
            preferred = join_cell("\n".join(l[4] for l in body if l[0] >= split and low <= l[1] < high))
            if not preferred:
                raise ValueError(f"Removal without options on page {page}: {item[0][4]}")
            source = join_cell("\n".join(l[4] for l in item))
            products: list[str] = []
            for piece in split_outside_brackets(source):
                if products and piece[:1].isdigit():  # "capsule 25 mg, 35 mg" is one product
                    products[-1] += f", {piece}"
                else:
                    products.append(piece)
            for product in products:
                # "(... only)", "(NDC ...)" and a trailing strength remove some packages or strengths,
                # not the product.
                if re.search(r"\(NDCs?\b|\bonly\)|\d\s*(?:mg|mcg|gm)(?:/\d+\s*mL)?$|\d%$", product, re.I):
                    continue
                name, exceptions = _aetna_names(product)
                if not name:
                    continue
                rows.append({"drug": name, "tier": None, "status": "Formulary removal",
                             "formularyStatus": "nonformulary",
                             "notes": "Formulary removal: covered only when preferred options are not clinically appropriate",
                             "preferredOptions": preferred, "exceptions": exceptions, "flags": [],
                             "section": "Formulary removals", "page": page,
                             "raw": norm_space(f"{product} | formulary removal | printed as {source} | use {preferred}")})
    return rows


def extract_aetna_guide_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore
    layout = "aetna-standard-mupdf"
    rows: list[dict[str, Any]] = []
    section = ""
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            lines = []
            for block in page.get_text("dict")["blocks"]:
                for line in block.get("lines", []):
                    spans = [s for s in line["spans"] if s["text"].strip()]
                    if spans:
                        lines.append((*line["bbox"], norm_space("".join(s["text"] for s in line["spans"])),
                                      bool(spans[0]["flags"] & 16), all(s["color"] == 0xFFFFFF for s in spans),
                                      spans[0]["color"]))
            if any(l[4] == "DRUG NAME(S)" for l in lines):
                cuts = sorted(l[0] - 3 for l in lines if l[4] == "PREFERRED OPTION(S)")
                found = parse_aetna_removal_lines(column_lines(page.get_text("words"), cuts), pn)
            elif sum(l[5] and l[7] == 0x333333 for l in lines) >= 3:  # class headings
                found, section = parse_aetna_category_lines([l[:7] for l in lines], section, pn)
            else:  # cover, introduction, the A-Z quick reference (a repeat) and closing notes
                found = []
            if not found:
                stats["skipped_pages"].append(pn)
                continue
            rows.extend(found)
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return rows, stats


KAISER_WA_URL = "https://healthy.kaiserpermanente.org/content/dam/kporg/final/documents/formularies/wa/largegroup-tier-1-2-formulary-wa-en.pdf"
NYRX_RED = 16711680  # the PDL prints its program marks as red superscripts
NYRX_WHITE = 16777215
NYRX_SECTION_RE = re.compile(r"^[IVX]+\.\s")
NYRX_MARK_NOTES = {
    "CC": "clinical criteria apply (Coverage Parameters column)", "ST": "step therapy",
    "F/Q/D": "frequency, quantity or duration limit", "DO": "dose optimization program",
    "BLTG": "brand less than generic program", "MR": "cost optimization program",
    "CDRP": "Clinical Drug Review Program", "1": "newly preferred", "2": "newly non-preferred",
}


class NyrxState:
    def __init__(self) -> None:
        self.section = ""
        self.heading = ""
        self.subheading = ""
        self.marks: list[str] = []
        self.open: list[Optional[dict[str, Any]]] = [None, None]  # last product per column
        self.items: list[dict[str, Any]] = []


def nyrx_join(head: str, tail: str) -> str:
    return head + tail if head.endswith(("-", "/")) else f"{head} {tail}"


def parse_nyrx_spans(spans: list[tuple], cols: tuple[float, float, float], state: NyrxState, page: int) -> None:
    """Read one page's table body. spans: (x0, y0, x1, y1, text, font, size, color); cols: the left
    edges of the preferred, non-preferred and coverage-parameter columns."""
    left, mid, right = cols
    text_spans = [s for s in spans if s[4].strip() and s[7] != NYRX_WHITE]
    # A class bar runs across the whole table, so its marks can sit over the coverage-parameter column.
    bars = [(s[1] + s[3]) / 2 for s in text_spans if "Bold" in s[5] and s[6] >= 10.5 and s[0] < right - 3]
    body = [s for s in text_spans
            if s[0] < right - 3 or (s[6] < 9 and any(abs(y - (s[1] + s[3]) / 2) < 8 for y in bars))]
    lines: list[dict[str, Any]] = []
    for s in sorted((s for s in body if s[6] >= 9), key=lambda s: ((s[1] + s[3]) / 2, s[0])):
        centre = (s[1] + s[3]) / 2
        bold = "Bold" in s[5] and s[6] >= 10.5
        column = 0 if s[0] < mid - 3 else 1
        line = next((l for l in reversed(lines) if abs(l["centre"] - centre) < 4 and l["bold"] == bold
                     and (bold or l["column"] == column)), None)
        if line is None:
            line = {"centre": centre, "bold": bold, "column": column, "spans": [], "marks": []}
            lines.append(line)
        line["spans"].append(s)
    # A mark sits just above its line's centre. One further off wraps onto a line of its own.
    for s in sorted((s for s in body if s[6] < 9), key=lambda s: (s[1], s[0])):
        centre = (s[1] + s[3]) / 2
        heading = next((l for l in lines if l["bold"] and abs(l["centre"] - centre) < 8), None)
        column = 0 if s[0] < mid - 3 else 1
        near = [l for l in lines if not l["bold"] and l["column"] == column and abs(l["centre"] - centre) < 6.5]
        line = heading or (min(near, key=lambda l: abs(l["centre"] - centre)) if near else None)
        mark = s[4].strip() if s[7] == NYRX_RED else ""
        if line is None:
            if not mark:
                continue
            line = {"centre": centre, "bold": False, "column": column, "spans": [], "marks": [], "x0": s[0]}
            lines.append(line)
        line["marks"].extend(m for m in re.split(r"[,\s]+", mark) if m)
    for line in sorted(lines, key=lambda l: (l["centre"], l["column"])):
        parts = sorted(line["spans"], key=lambda s: s[0])
        text = ""
        for i, s in enumerate(parts):
            if i and s[0] - parts[i - 1][2] > 1.5 and not text.endswith(" "):
                text += " "
            text += s[4]
        text = norm_space(re.sub(r"[®™]", " ", text))
        text = norm_space(re.sub(r"\s+([,)])", r"\1", text).replace("( ", "("))
        if line["bold"]:
            state.open = [None, None]
            if NYRX_SECTION_RE.match(text):
                state.section = text
            elif text.startswith("**") or text.endswith("**"):
                continue  # a note set under a class heading
            elif (parts[0][0] + parts[-1][2]) / 2 < mid + 60:  # a narrow bar over the two drug columns
                state.subheading = text
                state.marks = list(dict.fromkeys(state.marks + line["marks"]))
            else:
                state.heading, state.subheading, state.marks = text, "", line["marks"]
            continue
        column = line["column"]
        x0 = parts[0][0] if parts else line["x0"]
        previous = state.open[column]
        if not parts or x0 > (left if column == 0 else mid) + 6:  # indented: the product above wraps
            if previous is None:
                raise ValueError(f"NYRx continuation without a product on page {page}: {text!r}")
            if text:
                previous["drug"] = nyrx_join(previous["drug"], text)
            previous["marks"].extend(line["marks"])
            continue
        if not state.heading:
            raise ValueError(f"NYRx product before any class heading on page {page}: {text!r}")
        item = {"page": page, "drug": text, "preferred": column == 0, "marks": list(line["marks"]),
                "section": " – ".join(p for p in (state.heading, state.subheading) if p),
                "class_marks": list(state.marks)}
        state.items.append(item)
        state.open[column] = item


def nyrx_rows(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    rows = []
    for item in items:
        marks = list(dict.fromkeys(item["marks"]))
        unknown = [m for m in marks + item["class_marks"] if m not in NYRX_MARK_NOTES]
        if unknown:
            raise ValueError(f"Unknown NYRx mark {unknown} at {item['drug']!r}")
        preferred = item["preferred"]
        flags = [flag for mark, flag in (("ST", "ST"), ("F/Q/D", "QL")) if mark in marks]
        notes = [NYRX_MARK_NOTES[m] for m in marks]
        # A preferred product needs PA only where the list marks it, or its whole class is in the CDRP.
        conditions = [NYRX_MARK_NOTES[m] for m in ("CC", "MR", "CDRP")
                      if preferred and (m in marks or (m == "CDRP" and m in item["class_marks"]))]
        if conditions:
            flags.append("PA")
            notes.insert(0, f"PA condition: {', '.join(conditions)}")
        if item["class_marks"]:
            notes.append(f"class heading marks: {', '.join(item['class_marks'])}")
        raw = " | ".join(filter(None, [item["drug"], "Preferred" if preferred else "Non-preferred",
                                       " ".join(marks)]))
        # A CC or ST on the class heading has criteria in the right-hand column that the row does not carry.
        extra = {"classCriteria": True} if {"CC", "ST"} & set(item["class_marks"]) else {}
        rows.append(pdl_row(item["drug"], preferred, item["section"], notes, flags, raw, page=item["page"], **extra))
    return rows


def extract_nyrx_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """NYRx Preferred Drug List: Preferred | Non-Preferred | Coverage Parameters, ruled by class."""
    import fitz  # type: ignore  # installed physical PDF reader
    layout = "nyrx-pdl-mupdf"
    state = NyrxState()
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            spans = [(*s["bbox"], s["text"], s["font"], s["size"], s["color"])
                     for b in page.get_text("dict")["blocks"] for line in b.get("lines", []) for s in line["spans"]
                     if s["text"].strip()]
            heads = sorted((s for s in spans if s[4].strip() == "Preferred Drugs" and s[7] == NYRX_WHITE),
                           key=lambda s: s[1])
            if not heads:
                continue
            tables = [t for t in page.find_tables().tables if (t.extract()[0][0] or "") == "Preferred Drugs"]
            if len(tables) != len(heads):
                raise ValueError(f"NYRx page {pn}: {len(heads)} header rows but {len(tables)} tables")
            footer = min((s[1] for s in spans if s[4].startswith("1 = Preferred as of")), default=page.rect.height)
            before = len(state.items)
            for i, table in enumerate(sorted(tables, key=lambda t: t.bbox[1])):
                cells = table.rows[0].cells
                end = heads[i + 1][1] - 2 if i + 1 < len(heads) else footer - 2
                top = cells[0][3]
                parse_nyrx_spans([s for s in spans if top - 1 < (s[1] + s[3]) / 2 < end],
                                 (cells[0][0], cells[1][0], cells[2][0]), state, pn)
            if len(state.items) > before:
                stats["table_pages"] += 1
    rows = nyrx_rows(state.items)
    stats["layouts"][layout] = len(rows)
    return rows, stats


# VT PDL dosage abbreviations (key on p.2), printed after a strength or as a closing list on skin products.
VT_FORMS = {"CL": "cleanser", "CR": "cream rinse", "Sus": "suspension", "Sh": "shampoo", "Sp": "spray", "Po": "powder",
            "C": "cream", "E": "emulsion", "F": "foam", "G": "gel", "L": "lotion", "O": "ointment", "P": "pads",
            "S": "solution", "W": "wash", "B": "bar"}
VT_ABBR = "(?:" + "|".join(VT_FORMS) + ")"
VT_FORM_RE = re.compile(rf"(?<=[\s,%]){VT_ABBR}(?=[,;\s(]|$)")
# Where a cell stops naming the product and starts stating its limits.
VT_NOTE_RE = re.compile(r"\s*(?:\(Preferred [Aa]fter|\bQTY\b|\bQty [Ll]imit|\bFDA max|\(To prevent\b|\(Maximum\b)")
VT_AGE_PAREN_RE = re.compile(r"\s*\((?:age\b|Limited to \d+ years)[^)]*\)|\s+for ages [<>≤≥]\s*\d+|,? ages? \d+[^,()]*$", re.I)
VT_AGE_RE = re.compile(r"\bages?\s*[<>≤≥]|\bfor ages?\b|\bages \d|\byears (?:old|of age|and older)", re.I)
# A cell of running text where a product would be.
VT_PROSE_RE = re.compile(r"(?:Please refer|Due to)\b")
VT_AGE_PHRASE_RE = re.compile(r"(?:\bfor ages?\b|\bages?\b|\bLimited to\b)\s*[<>≤≥]?\s*\d+(?:[^),;:]*?(?:years?|yrs)\b(?: old| and older)?)?", re.I)
VT_SHORT = {"HCTZ": "hydrochlorothiazide", "APAP": "acetaminophen"}
VT_DOSE_PA_RE = re.compile(r"\bPA\s*required\s+for\s+[^).]+", re.I)


class VermontState:
    def __init__(self) -> None:
        self.banner = self.klass = self.sub = self.lead = ""
        self.heading_y: Optional[float] = None
        self.items: list[dict[str, Any]] = []


def _vt_heading(state: VermontState, line: dict[str, Any]) -> None:
    """A heading (banner 18pt, class 16pt, subclass 14pt), the "PA Criteria" label, or the bold note
    over a table ("All preferred agents are preferred after clinical criteria are met")."""
    text, size = line["text"], line["size"]
    bold = _bold(line)
    wrapped = state.heading_y is not None and 0 < line["y"] - state.heading_y < 22
    level = "banner" if size >= 17 else "klass" if size >= 15.5 else "sub" if size >= 13.5 else ""
    if level and bold:
        state.lead = ""
        if text.startswith("PA Criteria"):
            state.heading_y = None
            return
        setattr(state, level, norm_space(f"{getattr(state, level)} {text}") if wrapped else text)
        if level == "banner":
            state.klass = state.sub = ""
        elif level == "klass":
            state.sub = ""
        state.heading_y = line["y"]
        return
    state.heading_y = None
    if bold and (state.lead or re.search(r"preferred after clinical criteria", text, re.I)):
        state.lead = norm_space(f"{state.lead} {text}")


def parse_vermont_page(spans: list[tuple], rects: list[tuple], state: VermontState, page: int) -> None:
    """VT Medicaid PDL: ruled two-column tables, Preferred Agents | Non-Preferred Agents, each followed
    by "PA Criteria" paragraphs. A cell is what lies between two horizontal rules of its own column;
    `rects` are the page's filled rectangles (header fills and 0.5pt borders). A product name is bold,
    so a cell that opens in roman is the rest of a cell the page break cut in two."""
    headers = sorted((s for s in spans if s[4].strip() == "Preferred Agents"), key=lambda s: s[1])
    outside = list(spans)
    tables = []
    for pref in headers:
        other = [s for s in spans if s[4].strip() == "Non-Preferred Agents" and abs(s[1] - pref[1]) < 3]
        if len(other) != 1:
            raise ValueError(f"Vermont table without a Non-Preferred column on page {page}")
        split = other[0][0] - 4
        bottom = pref[3]
        for r in sorted((r for r in rects if r[2] - r[0] < 1.5 and r[0] < pref[0] - 3), key=lambda r: r[1]):
            if r[1] <= bottom + 1.5:
                bottom = max(bottom, r[3])
        rules = [r for r in rects if r[3] - r[1] < 1.5 and r[2] - r[0] > 20 and pref[1] < r[1] <= bottom + 1]
        columns = []
        for mid in (split - 30, split + 30):
            columns.append(sorted(dedupe_sorted([r[1] for r in rules if r[0] <= mid <= r[2]])))
        if any(len(cuts) < 2 for cuts in columns):
            raise ValueError(f"Vermont table without row rules on page {page}")
        tables.append((pref[1] - 8, bottom + 1, split, columns))

    events: list[tuple[float, int, Any]] = [(t[0], 1, t) for t in tables]
    for top, bottom, _split, _columns in tables:
        outside = [s for s in outside if not top <= (s[1] + s[3]) / 2 <= bottom]
    events += [(line["y"], 0, line) for line in line_segments(outside, gap=1000)]
    for _y, kind, event in sorted(events, key=lambda e: (e[0], e[1])):
        if kind == 0:
            _vt_heading(state, event)
            continue
        top, bottom, split, columns = event
        inside = [s for s in spans if top <= (s[1] + s[3]) / 2 <= bottom]
        used: set[int] = set()
        header_pa = False
        cells = []
        for column, cuts in enumerate(columns):
            # By its middle: a span can open with a space that reaches back over the column line.
            mine = [(i, s) for i, s in enumerate(inside) if ((s[0] + s[2]) / 2 >= split) == bool(column)]
            # The first rule below the column title closes the header; rows follow it.
            head = [(i, s) for i, s in mine if (s[1] + s[3]) / 2 < cuts[0]]
            used |= {i for i, _ in head}
            header_pa |= not column and any("after clinical criteria" in s[4].lower() for _, s in head)
            for low, high in zip(cuts, cuts[1:]):
                cell = [(i, s) for i, s in mine if low < (s[1] + s[3]) / 2 < high]
                used |= {i for i, _ in cell}
                text = norm_space(" ".join(line["text"] for line in line_segments([s for _, s in cell], gap=1000)))
                if text:
                    top_mid = min((s[1] + s[3]) / 2 for _, s in cell)
                    lead = min((s for _, s in cell if (s[1] + s[3]) / 2 - top_mid < 3), key=lambda s: s[0])
                    cells.append((low, column, text, "Bold" in lead[5]))
        stray = [s[4] for i, s in enumerate(inside) if i not in used]
        if stray:
            raise ValueError(f"Vermont text outside a table row on page {page}: {stray[:5]}")
        section = " – ".join(p for p in (state.banner, state.klass, state.sub) if p)
        seen: set[int] = set()
        for _low, column, text, bold in sorted(cells):
            first, preferred = column not in seen, column == 0
            seen.add(column)
            if VT_PROSE_RE.match(text):
                continue
            if not bold or VT_NOTE_RE.match(text):
                previous = next((i for i in reversed(state.items) if i["preferred"] == preferred), None)
                if not first or previous is None or previous["page"] != page - 1:
                    raise ValueError(f"Vermont cell without a product name on page {page}: {text!r}")
                previous["text"] = f"{previous['text']} {text}"
                continue
            state.items.append({"text": text, "preferred": preferred, "section": section, "lead": state.lead,
                                "header_pa": header_pa, "page": page})
        state.heading_y = None


def vermont_rows(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    rows = []
    for item in items:
        text, preferred = item["text"], item["preferred"]
        # Neither a product: a class with nothing preferred, and the catch-all for unlisted brands.
        if re.match(r"all (?:products? require|other)\b", text, re.I) or "not listed as preferred" in text:
            continue
        cut = VT_NOTE_RE.search(text)
        drug = norm_space(VT_AGE_PAREN_RE.sub("", text[:cut.start()] if cut else text)).rstrip(" ,:")
        drug = norm_space(drug.replace("(some exceptions apply)", ""))
        if not drug:
            raise ValueError(f"Vermont cell without a product name on page {item['page']}: {text!r}")
        if item["section"].startswith(("Dermatological", "Acne")):
            # "0.1%C" and "cream,G,L" run the abbreviation into what precedes it.
            drug = norm_space(VT_FORM_RE.sub(lambda m: " " + VT_FORMS[m.group()], drug)).replace(" ,", ",")
        drug = re.sub(r"\b(?:HCTZ|APAP)\b", lambda m: VT_SHORT[m.group()], drug)
        flags: list[str] = []
        notes: list[str] = []
        if re.search(r"\bQTY\b|\bQty limit\b", text, re.I):
            flags.append("QL")
            notes.append("quantity limit")
        if VT_AGE_RE.search(text):
            flags.append("AGE")
            notes.append("age limit printed in the cell")
        if preferred:
            lead = item["lead"]
            age = re.search(r"prior authorization\s+for\s+(those\s+under \d+ years of age)", lead, re.I)
            if "preferred after clinical criteria" in text.lower():
                flags.append("PA")
                notes.append("preferred after clinical criteria are met")
            elif age:
                flags.append("PA")
                notes.insert(0, f"PA required for {age.group(1)}")
            elif item["header_pa"] or lead:
                flags.append("PA")
                notes.append("preferred after clinical criteria are met")
            elif VT_DOSE_PA_RE.search(text):
                flags.append("PA")
                notes.insert(0, norm_space(VT_DOSE_PA_RE.search(text).group()))
            elif VT_AGE_RE.search(text) and (limit := VT_AGE_PHRASE_RE.search(text)):
                # Preferred for that age only; at any other age it is not listed as preferred (p.1).
                flags.append("PA")
                notes.insert(0, f"PA outside the printed age ({limit.group()})")
        raw = " | ".join([item["section"], text, "Preferred Agents" if preferred else "Non-Preferred Agents"])
        reference = re.search(r"\(compare to ([^()]+)\)", text)
        extra = {"genericReference": reference.group(1)} if reference else {}
        rows.append(pdl_row(drug, preferred, item["section"], notes, flags, raw, page=item["page"], **extra))
    # "Klonopin (clonazepam)": the ingredient is no alias for the brand row when the generic has its own.
    generics = "\n".join(re.split(r"\s*(?:\(|\d)", r["drug"])[0] for r in rows).lower()
    references = {r["genericReference"].lower() for r in rows if "genericReference" in r}
    for row in rows:
        branded = re.match(r"([^()\d]+?)\s*\((?!compare\b)([a-z][^()]{4,})\)", row["drug"])
        if branded and (branded.group(1).lower() in references
                        or re.search(rf"(?<![\w/-]){re.escape(branded.group(2).lower())}(?![\w/-])", generics)):
            row["ownIngredientRow"] = True
    return rows


def extract_vermont_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # installed physical PDF reader
    layout = "vermont-pdl-mupdf"
    state = VermontState()
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            spans = page_spans(page)
            rects = [tuple(d["rect"]) for d in page.get_drawings() if d.get("fill")]
            before = len(state.items)
            parse_vermont_page(spans, rects, state, pn)
            if len(state.items) > before:
                stats["table_pages"] += 1
                stats["layouts"][layout] += 1
            else:
                stats["skipped_pages"].append(pn)  # front matter, contents and criteria-only pages
    return vermont_rows(state.items), stats


# ---------------------------------------------------------------- Utah Medicaid PDL
# Ruled tables, one product per row: name | Status | Type | Last Update | Limits | a form or 3-month
# column | Brand Required | Additional Note. Single-cell rows are class headings and class notes.
# Diabetic supplies use the same first five columns. Only the pages headed "Utah Medicaid Preferred
# Drug List" are the PDL; the lists after it (OTC, brand over generic, limits) are not.

UT_PDL_HEADING = "Utah Medicaid Preferred Drug List - Effective"
UT_STATUSES = {"Preferred": True, "Non Preferred": False}
# The status as the text layer holds it, sometimes run together with the type and date beside it.
UT_STATUS_SPAN_RE = re.compile(r"(?:Non )?Preferred(?: (?:[Bb]rand|[Gg]eneric)\b.*)?")
# What the fifth column holds on a preferred row that is no prior authorization.
UT_SUPPLY_RE = re.compile(r"(?:\d+ mg: )?\d+ Day Supply Required")
UT_NDC_RE = re.compile(r"\d{5}-\d{4}")
UT_AGE_RE = re.compile(r"\bmin(?:imum|\.)? age\b", re.I)


class UtahState:
    def __init__(self) -> None:
        self.headings: list[str] = []
        self.closed = True  # the last row was not a heading, so the next heading starts a new run
        self.form_col: Optional[int] = None
        self.rows: list[dict[str, Any]] = []


def _ut_note(text: str) -> str:
    """Printed text inside notes: a comma or semicolon would start a segment the audit reads alone."""
    return re.sub(r"\s*[;,]", " -", text)


def parse_utah_table(table: list[list[Optional[str]]], state: UtahState, page: int) -> None:
    for line in table:
        cells = [norm_space((c or "").replace("\xad", "")) for c in line]
        if not any(cells):
            continue
        if len(cells) > 1 and cells[1] == "Status":
            # Meters and strips print NDCs where other tables print the form.
            state.form_col = None if len(cells) < 6 or cells[5] == "Covered NDCs" else 5
            if "Prior Authorization" in cells[4]:  # one table has no Limits column
                state.form_col = 4
            state.closed = True
            continue
        if len(cells) < 5 or not cells[1]:
            if any(cells[1:]):
                raise ValueError(f"Utah PDL p.{page}: row without a status: {cells}")
            if not cells[0].startswith("•"):
                state.headings = [cells[0]] if state.closed else [*state.headings, cells[0]]
                state.closed = False
            continue
        name, status, kind = cells[0], cells[1], cells[2].title()
        if status not in UT_STATUSES or kind not in {"Brand", "Generic"} or not name:
            raise ValueError(f"Utah PDL p.{page}: unread product row {cells}")
        if not state.headings:
            raise ValueError(f"Utah PDL p.{page}: product before any class heading: {name}")
        state.closed = True
        preferred, limits_col = UT_STATUSES[status], None if state.form_col == 4 else 4
        limits = cells[limits_col] if limits_col is not None else ""
        form = cells[state.form_col] if state.form_col is not None else ""
        brand, extra_note = (cells[6], cells[7]) if len(cells) == 8 else ("", "")
        if UT_NDC_RE.match(brand):
            brand = ""
        if UT_NDC_RE.match(extra_note):
            extra_note = ""
        flags: list[str] = []
        notes: list[str] = []
        if form and not UT_NDC_RE.match(form):
            if UT_SUPPLY_RE.match(form) or form.startswith("Not Required if within Limits"):
                notes.append(_ut_note(form))
            elif preferred and form == "Antipsychotics in Children":
                flags.append("PA")
                notes.append("PA for children (Antipsychotics in Children form)")
            elif preferred and form == "Opioid":
                # The column names the form to file: p.5's class notes ask for it past a limit only.
                notes.append("Opioid form for fills past the class limits")
            else:
                if preferred:
                    flags.append("PA")
                notes.append(f"prior authorization form: {_ut_note(form)}")
        if limits:
            notes.append(f"limits: {_ut_note(limits)}")
            if UT_AGE_RE.search(limits):
                flags.append("AGE")
            if re.search(r"\d", re.sub(r"\bmin(?:imum|\.)? age:? \d+( years old)?", "", limits, flags=re.I)):
                flags.append("QL")
        if extra_note:
            notes.append(f"additional note: {_ut_note(extra_note)}")
            if re.search(r"trial (?:and|&) failure", extra_note, re.I):
                flags.append("ST")
        extra: dict[str, Any] = {"generic": kind == "Generic"}
        if brand:
            notes.append(f"brand required: {_ut_note(brand)}")
            if preferred and kind == "Brand":
                extra["genericNonPreferred"] = True
            elif kind == "Generic":
                extra["genericReference"] = brand
        section = " – ".join(state.headings)
        raw = " | ".join([section, *(c for c in cells if c)])
        state.rows.append(pdl_row(name, preferred, section, notes, flags, raw, page=page, **extra))


def extract_utah_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore  # installed physical PDF reader
    layout = "utah-pdl-mupdf"
    state = UtahState()
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            if UT_PDL_HEADING not in norm_space(page.get_text()):
                stats["skipped_pages"].append(pn)
                continue
            before = len(state.rows)
            for table in page.find_tables().tables:
                parse_utah_table(table.extract(), state, pn)
            printed = sum(bool(UT_STATUS_SPAN_RE.fullmatch(norm_space(s[4]))) for s in page_spans(page))
            if len(state.rows) - before != printed:
                raise ValueError(f"Utah PDL p.{pn}: {printed} status cells, {len(state.rows) - before} rows read")
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return state.rows, stats


# ---------------------------------------------------------------- New Hampshire Medicaid PDL
# A white-on-dark banner per class (and a smaller one per subclass), then a ruled two-column table,
# PREFERRED | NON-PREFERRED, of bulleted products. p.5 legend: "*" a generic is available without PA,
# "**" the class needs prior approval even for a preferred product, "***" quantity limits. A table
# runs on to the next page under a repeated header row.

NH_BULLET = "\uf09f"  # Wingdings bullet
NH_GENERIC_RE = re.compile(r"\s*\(generic (?:for|of) ([^()]+)\)", re.I)
NH_CLINICAL_RE = re.compile(r"\s*\(requires additional clinical PA\)", re.I)
NH_ADULTS_RE = re.compile(r"\s*\(non-preferred for adults only\)", re.I)
NH_FORM = r"(?:ODT|XR|ER|XL|SR|IM|MT|tabs?|caps?|susp|sol|solution|chew|syrup)\b\.?"
# "carbamazepine susp/tab/XR" and "olanzapine/ODT/IM" are several listings; "a/b" of two drugs is one.
NH_SLASH_RE = re.compile(rf"^(.+?)([ /])({NH_FORM}(?:/{NH_FORM})*)$", re.I)
NH_TABLE_NOTE_RE = re.compile(r"(Trial and failure|Qty\.? limits apply)", re.I)
NH_AGE_EXEMPT_RE = re.compile(r"< ?(\d+) years of age exempt from prior approval for preferred drugs", re.I)


class NewHampshireState:
    def __init__(self) -> None:
        self.section = self.sub = self.note = ""
        self.pending: list[dict[str, Any]] = []  # the open table's products, until its note rows are read
        self.rows: list[dict[str, Any]] = []


def nh_listings(name: str) -> list[str]:
    match = NH_SLASH_RE.match(name)
    if not match:
        return [name]
    head, sep, forms = match.groups()
    parts = [f.rstrip(".") for f in forms.split("/")]
    if sep == " " and len(parts) < 2:
        return [name]
    return ([head] if sep == "/" else []) + [f"{head} {form}" for form in parts]


def _nh_marks(text: str) -> set[int]:
    return {len(m) for m in re.findall(r"\*+", text)}


def parse_nh_table(table: list[list[Optional[str]]], state: NewHampshireState, page: int) -> None:
    header = [norm_space(c or "") for c in table[0] if c]
    # A long preferred list takes two grid columns under one title.
    split = next((i for i, c in enumerate(table[0]) if (c or "").startswith("NON-")), 0)
    if len(header) != 2 or not split or not header[0].startswith("PREFERRED") or not header[1].startswith("NON-PREFERRED"):
        raise ValueError(f"New Hampshire PDL p.{page}: unexpected table header {header}")
    if not state.section:
        raise ValueError(f"New Hampshire PDL p.{page}: table with no class banner above it")
    columns = [_nh_marks(f"{state.section} {title}") for title in header]
    trial = ""
    products: list[tuple[int, str]] = []
    for line in table[1:]:
        for i, cell in enumerate(line):
            column = int(i >= split)
            head, *items = (cell or "").split(NH_BULLET)
            head = join_cell(head)
            if head and not NH_TABLE_NOTE_RE.match(head):
                raise ValueError(f"New Hampshire PDL p.{page}: unbulleted text in a table: {head!r}")
            if head.startswith("Trial"):
                trial = head
            products += [(column, join_cell(item)) for item in items if join_cell(item)]
    exempt = NH_AGE_EXEMPT_RE.search(state.note)
    section = " – ".join(p for p in (state.section.replace("*", ""), state.sub) if p)
    for column, printed in products:
        preferred = column == 0
        marks = _nh_marks(printed)
        reference = NH_GENERIC_RE.search(printed)
        name = NH_GENERIC_RE.sub("", NH_CLINICAL_RE.sub("", NH_ADULTS_RE.sub("", printed)))
        name = norm_space(name.replace("*", ""))
        flags: list[str] = []
        notes: list[str] = []
        if preferred and 2 in columns[column]:
            flags.append("PA")
            notes.append(f"PA for age {exempt.group(1)} and over" if exempt else "class needs prior approval (**)")
        if 2 in marks or NH_CLINICAL_RE.search(printed):
            flags.append("PA")
            notes.append("additional clinical prior approval")
        if NH_ADULTS_RE.search(printed):
            notes.append("PA for adults only")
        if 3 in marks or 3 in columns[column]:
            flags.append("QL")
            notes.append("quantity limits apply")
        if 1 in marks:
            notes.append("a generic is available without PA")
        if state.note:
            notes.append(f"class note: {_ut_note(state.note.lstrip('* '))}")
        if not preferred and trial:
            flags.append("ST")
            notes.append(_ut_note(trial))
        extra = {"genericReference": reference.group(1)} if reference else {}
        raw = " | ".join([section, printed, "PREFERRED" if preferred else "NON-PREFERRED"])
        for listing in nh_listings(name):
            state.rows.append(pdl_row(listing, preferred, section, notes, flags, raw, page=page, **extra))


def extract_newhampshire_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore
    layout = "newhampshire-pdl-mupdf"
    state = NewHampshireState()
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            tables = [(t.bbox, t.extract()) for t in page.find_tables().tables]
            bullets = page.get_text().count(NH_BULLET)
            if not tables:
                if bullets:
                    raise ValueError(f"New Hampshire PDL p.{pn}: bulleted products outside any table")
                stats["skipped_pages"].append(pn)  # cover, contents
                continue
            events: list[tuple[float, str, Any]] = [(box[1], "table", data) for box, data in tables]
            for block in page.get_text("dict")["blocks"]:
                for line in block.get("lines", []):
                    spans = [s for s in line["spans"] if s["text"].strip()]
                    y = line["bbox"][1]
                    if not spans or any(box[1] - 1 <= y < box[3] for box, _ in tables):
                        continue
                    text = norm_space("".join(s["text"] for s in line["spans"]))
                    if spans[0]["color"] == 0xFFFFFF:
                        events.append((y, "banner" if spans[0]["size"] >= 11.5 else "sub", text))
                    elif re.match(r"(?:Note:|\*+Criteria)", text):
                        events.append((y, "note", text))
            printed, previous = 0, None
            for y, what, value in sorted(events, key=lambda e: e[0]):
                if what == "banner":
                    wrapped = previous is not None and y - previous < 20
                    state.section = f"{state.section} {value}" if wrapped else value
                    state.sub = state.note = ""
                    previous = y
                    continue
                if what == "sub":
                    state.sub = value
                elif what == "note":
                    state.note = value
                else:
                    printed += sum((c or "").count(NH_BULLET) for line in value for c in line)
                    parse_nh_table(value, state, pn)
                previous = None
            if printed != bullets:
                raise ValueError(f"New Hampshire PDL p.{pn}: {bullets} bullets on the page, {printed} read")
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return state.rows, stats


# ---------------------------------------------------------------- Delaware Medicaid PDL
# PREFERRED AGENTS | NON-PREFERRED AGENTS | CRITERION. A grey band names the class and says whether
# clinical criteria apply to it; the criterion column explains the "*" and "^" marks on that class's
# products. Every non-preferred agent needs PA. A brand highlighted yellow is preferred over its
# generic (p.1). The page number printed on a page is the PDF page minus 7.

DE_COLUMNS = (277.0, 516.0)  # left edges of the non-preferred and criterion columns
DE_GREY = ((0.75, 0.75, 0.75), (0.91, 0.9, 0.9), (0.95, 0.95, 0.95))
DE_MARK_RE = re.compile(r"\*+|\^+")
DE_GENERIC_RE = re.compile(r"\s*\((?:gen|generic) (?:for |of )?([A-Z][^()]*)\)")
DE_PROSE_RE = re.compile(r"(?:Please refer|All other |DSP/MEDICAL|covered )")
DE_AGE_PA_RE = re.compile(r"(?:PA|prior authorization)\b[^.]*?\bfor (members [≥>][^.]*|[≥>] ?\d+ years[^.]*)", re.I)


class DelawareState:
    def __init__(self) -> None:
        self.box: dict[str, Any] = {"name": "", "note": "", "paragraphs": []}
        self.category = ""
        self.items: list[dict[str, Any]] = []


def _de_band(state: DelawareState, text: str, dark: bool) -> None:
    if not text:
        return
    note = re.search(r"\(Clinical criteria.*\)?$", text)
    name = norm_space(text[:note.start()] if note else text)
    if dark:
        state.category = name
        name = ""
    # A band holding only the note belongs to the class already open.
    if name or dark:
        state.box = {"name": name, "note": "", "paragraphs": []}
    if note:
        state.box["note"] = norm_space(f"{state.box['note']} {note.group()}")


def parse_delaware_page(spans: list[tuple], greys: list[tuple], yellows: list[tuple],
                        state: DelawareState, page: int) -> None:
    """`spans` are the page body's (x0, y0, x1, y1, text, font, size); `greys` are (y0, y1, dark)."""
    bands: list[list[Any]] = []
    for low, high, dark in sorted(greys):
        if bands and low <= bands[-1][1] + 1 and dark == bands[-1][2]:
            bands[-1][1] = max(bands[-1][1], high)
        else:
            bands.append([low, high, dark])

    def band_of(s: tuple) -> Optional[int]:
        mid = (s[1] + s[3]) / 2
        return next((i for i, (low, high, _d) in enumerate(bands) if low - 0.5 <= mid <= high + 0.5), None)

    loose = [s for s in spans if band_of(s) is None]
    events: list[tuple[float, int, Any]] = []
    for i, (low, _high, dark) in enumerate(bands):
        inside = [s for s in spans if band_of(s) == i]
        # "Review Schedule: 4th Quarter" sits at the right, level with the middle of a two-line heading.
        schedule = [s for s in inside if s[4].strip().startswith("Review")]
        inside = [s for s in inside if not any(s[0] >= r[0] and abs(s[1] - r[1]) < 6 for r in schedule)]
        text = " ".join(line["text"] for line in line_segments(inside, gap=1000))
        events.append((low, 0, (text, dark)))
    edges = (0.0, *DE_COLUMNS, 10_000.0)
    for column in range(3):
        mine = [s for s in loose if edges[column] - 1 <= s[0] < edges[column + 1] - 1]
        events += [(line["y"], 1 + column, line) for line in line_segments(mine, gap=1000)]

    open_product: dict[int, Optional[dict[str, Any]]] = {1: None, 2: None}
    lefts = {1: 43.0, 2: 282.0}
    for y, kind, value in sorted(events, key=lambda e: (e[0], e[1])):
        if kind == 0:
            _de_band(state, *value)
            open_product = {1: None, 2: None}
            continue
        text = value["text"]
        if not state.box["name"] and not state.category:
            raise ValueError(f"Delaware PDL p.{page}: text before any class band: {text!r}")
        if kind == 3:
            paragraphs = state.box["paragraphs"]
            if text.startswith("•") or re.match(r"[*^]+", text) or not paragraphs:
                paragraphs.append(text.lstrip("• "))
            else:
                paragraphs[-1] = norm_space(f"{paragraphs[-1]} {text}")
            continue
        last = open_product[kind]
        # An unclosed parenthesis does not swallow the next brand (p.54 prints one without its ")").
        unclosed = (last is not None and last["text"].count("(") > last["text"].count(")")
                    and not re.match(r"[A-Z]{4,} \(", text))
        wrapped = last is not None and y - last["y"] < 14 and (
            value["x0"] > lefts[kind] + 5 or text.startswith("(") or unclosed or last["text"].endswith(("/", "-", ",")))
        if wrapped:
            last["text"] = norm_space(f"{last['text']} {text}")
            last["y"] = y
            continue
        if DE_PROSE_RE.match(text):
            open_product[kind] = {"text": "Please refer", "y": y}  # a note and its wrapped lines
            continue
        if value["x0"] > lefts[kind] + 5:
            raise ValueError(f"Delaware PDL p.{page}: indented line with no product above it: {text!r}")
        mid = y + 5
        item = {"text": text, "y": y, "preferred": kind == 1, "section": state.box, "page": page,
                "category": state.category,
                "highlighted": kind == 1 and any(r[0] < DE_COLUMNS[0] and r[1] - 1 <= mid <= r[3] + 1 for r in yellows)}
        state.items.append(item)
        open_product[kind] = item


def _de_footnotes(paragraphs: list[str]) -> dict[str, str]:
    notes: dict[str, str] = {}
    for text in paragraphs:
        match = re.match(r"([*^]+):?\s*(.*)$", text)
        if match:
            notes[match.group(1)] = norm_space(f"{notes.get(match.group(1), '')} {match.group(2)}")
    return notes


def delaware_rows(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    rows = []
    footnotes: dict[int, dict[str, str]] = {}
    for item in items:
        box, preferred = item["section"], item["preferred"]
        if id(box) not in footnotes:
            footnotes[id(box)] = _de_footnotes(box["paragraphs"])
        # "(Clinical PA)* NAME": two products can share a line.
        for text in re.split(r"(?<=\*)(?=[A-Z]{4,} \()", item["text"]):
            marks = DE_MARK_RE.findall(text)
            reference = DE_GENERIC_RE.search(text)
            drug = norm_space(DE_GENERIC_RE.sub("", DE_MARK_RE.sub("", text))).replace(" ,", ",").strip(" ,")
            if not drug:
                raise ValueError(f"Delaware PDL p.{item['page']}: a mark with no product: {text!r}")
            flags: list[str] = []
            notes: list[str] = []
            extra: dict[str, Any] = {}
            note = box["note"]
            if note:
                notes.append(_ut_note(note.strip("()")))
            if preferred and re.search(r"All (?:preferred )?agents require (?:a )?prior authorization", note, re.I):
                flags.append("PA")
            elif preferred and (age := re.search(r"for members (\d+) years and older", note, re.I)):
                flags.append("PA")
                notes.insert(0, f"PA for age {age.group(1)} and over")
            elif preferred and note:
                extra["classCriteria"] = True
            for mark in dict.fromkeys(marks):
                foot = footnotes[id(box)].get(mark, "")
                if not foot:
                    notes.append(f"mark {mark} with no footnote read")
                    continue
                notes.append(f"footnote {mark}: {_ut_note(foot)}")
                age_pa = DE_AGE_PA_RE.search(foot)
                if preferred and age_pa:
                    flags.append("PA")
                    notes.insert(0, f"PA for {_ut_note(age_pa.group(1))}")
                elif preferred and re.search(r"PA (?:is )?required|requires? (?:a )?prior authorization|clinical (?:criteria|PA)|"
                                             r"will be approved|documentation", foot, re.I):
                    flags.append("PA")
                if re.search(r"quantity limit", foot, re.I):
                    flags.append("QL")
                if re.search(r"\bstep through\b|\btrial of\b", foot, re.I):
                    flags.append("ST")
            if re.search(r"preferred products? (?:is )?required before", " ".join(box["paragraphs"]), re.I) and not preferred:
                flags.append("ST")
                notes.append("preferred products required first (class criterion)")
            if item["highlighted"]:
                notes.append("brand preferred over generic (highlighted)")
                extra["genericNonPreferred"] = True
            if reference:
                extra["genericReference"] = reference.group(1)
            section = " – ".join(p for p in (item["category"], box["name"]) if p)
            raw = " | ".join([section, text, "PREFERRED AGENTS" if preferred else "NON-PREFERRED AGENTS"])
            rows.append(pdl_row(drug, preferred, section, notes, list(dict.fromkeys(flags)), raw,
                                page=item["page"], **extra))
    # "BUTRANS (buprenorphine)": the ingredient is no alias for the brand when the generic has its own row.
    generics = "\n".join(r["drug"] for r in rows if not re.match(r"[A-Z]{3}", r["drug"])).lower()
    for row in rows:
        branded = re.match(r"[A-Z][^()a-z]*\(([a-z][^()]{3,})\)", row["drug"])
        if branded and re.search(rf"(?<![\w/-]){re.escape(branded.group(1).lower())}(?![\w/-])", generics):
            row["ownIngredientRow"] = True
    return rows


def extract_delaware_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore
    layout = "delaware-pdl-mupdf"
    state = DelawareState()
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            spans = page_spans(page)
            header = [s for s in spans if s[4].strip() == "PREFERRED AGENTS" and s[1] < 90]
            if not header:
                stats["skipped_pages"].append(pn)  # front matter and contents
                continue
            footer = min([s[1] for s in spans if s[4].strip().startswith("Live Date")] + [page.rect.height])
            # The first table page starts lower; a continued cell starts 18pt under the title.
            body = [s for s in spans if header[0][1] + 16 < s[1] < footer - 1]
            fills = [(d["rect"], tuple(round(v, 2) for v in d["fill"])) for d in page.get_drawings() if d.get("fill")]
            greys = [(r.y0, r.y1, fill == DE_GREY[0]) for r, fill in fills if fill in DE_GREY and r.height > 3]
            yellows = [tuple(r) for r, fill in fills if fill == (1.0, 1.0, 0.0)]
            parse_delaware_page(body, greys, yellows, state, pn)
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return delaware_rows(state.items), stats


# ---------------------------------------------------------------- Nevada Medicaid PDL
# A 16pt category line, then a ruled table under white column titles: Preferred | Non-Preferred |
# Prior Authorization Criteria. A bold line across the table names the class; its criteria cell holds for
# every product down to the next class, over page breaks. p.1: PA, QL and CC print in 7pt after the name,
# CC only on non-preferred products. "*" points at a footnote in the criteria cell.

NV_TEAL = (0.0, 0.5, 0.61)
NV_TITLES = ("Preferred Products", "Non-Preferred Products", "Prior Authorization Criteria")
NV_GENERIC_RE = re.compile(r"\s*\(generic (?:for|of) ([^()]+)\)", re.I)
NV_LINK_RE = re.compile(r"MSM 1200|Prior Authorization Form|Electronic Prior Authorization|^Quantity Limits$|^[•\uf09f]?\s*[A-Z]{1,5}\. ")
NV_RULE_RE = re.compile(r"PA (?:is )?required|Trial of|For antidiabetic|Diagnosis of|Opioids are|Anticonvulsants used|A two-week|Treatment-naïve")
NV_ALL_RE = re.compile(r"all agents in this class|Anticonvulsants used for behavioral health", re.I)


class NevadaState:
    def __init__(self) -> None:
        self.category = ""
        self.box: dict[str, Any] = {"name": "", "criteria": [], "used": True}
        self.items: list[dict[str, Any]] = []


def _nv_heading(state: NevadaState, text: str) -> None:
    # A class line directly under another one ("Antidepressants", then "Other") is its subclass.
    name = text if state.box["used"] or not state.box["name"] else f"{state.box['name']} – {text}"
    state.box = {"name": name, "criteria": [], "used": False}


def parse_nevada_table(spans: list[dict[str, Any]], rules: list[tuple[float, float, float]], edges: list[float],
                       state: NevadaState, page: int) -> None:
    """Read one table. `rules` are (y, x0, x1) of its horizontal lines, `edges` the left edge of each column."""
    cells: dict[tuple[float, int], list[dict[str, Any]]] = {}
    for span in spans:
        left, top, right, bottom = span["bbox"]
        # A name typed with leading spaces starts left of its column.
        left += (len(span["text"]) - len(span["text"].lstrip())) * span["size"] * 0.28
        mid = (top + bottom) / 2
        column = sum(left + 2 >= edge for edge in edges) - 1
        heading = column < 2 and "Bold" in span["font"] and not re.fullmatch(r"[\s*]+", span["text"])
        # The nearest line above, in the span's own column, opens its cell. A class line crosses columns.
        above = [y for y, x0, x1 in rules if y < mid and (x0 < right and x1 > left if heading else x0 <= max(left, edges[column]) + 1 and left < x1 - 3)]
        if column < 0 or not above:
            raise ValueError(f"Nevada PDL p.{page}: text outside the table grid: {span['text']!r}")
        cells.setdefault((max(above), -1 if heading else column), []).append(span)
    for (_, column), held in sorted(cells.items(), key=lambda c: c[0]):
        held.sort(key=lambda s: (round((s["bbox"][1] + s["bbox"][3]) / 2 / 3), s["bbox"][0]))
        if column == -1:
            _nv_heading(state, norm_space(" ".join(s["text"] for s in held)))
        elif column == 2:
            lines: dict[int, str] = {}
            for s in held:
                key = next((k for k in lines if abs(k - s["bbox"][3]) < 4), round(s["bbox"][3]))
                lines[key] = lines.get(key, "") + s["text"]
            state.box["criteria"] += [norm_space(v) for v in lines.values()]
        else:
            name = norm_space("".join(s["text"] + ("" if s["text"].endswith((" ", "-", "/")) else "\u2006")
                                      for s in held if s["size"] > 9 and "Bold" not in s["font"]).replace("\u2006", " "))
            marks = " ".join(s["text"] for s in held if s["size"] <= 9 or "Bold" in s["font"])
            state.box["used"] = True
            state.items.append({"text": name, "codes": re.findall(r"PA|QL|CC", marks), "stars": "".join(re.findall(r"\*+", marks + name)),
                                "preferred": column == 0, "category": state.category, "box": state.box, "page": page})


def _nv_criteria(lines: list[str]) -> tuple[str, dict[str, str]]:
    """The class's own rule text, and its starred footnotes, without the links and manual sections."""
    general: list[str] = []
    notes: dict[str, str] = {}
    into: Optional[str] = ""
    for line in lines:
        star = re.match(r"(\*+)\s*(.*)$", line)
        if star:
            into = star.group(1)
            notes[into] = star.group(2)
        elif NV_LINK_RE.search(line):
            into = None  # a section title may wrap; drop its tail too
        elif NV_RULE_RE.match(line):
            into = ""
            general.append(line)
        elif into is None:
            continue
        elif into:
            notes[into] = f"{notes[into]} {line}"
        else:
            general.append(line)
    return norm_space(" ".join(general)), {k: norm_space(v) for k, v in notes.items()}


def nevada_rows(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    rows = []
    for item in items:
        general, footnotes = _nv_criteria(item["box"]["criteria"])
        flags = list(dict.fromkeys(c for c in item["codes"] if c != "CC"))
        notes: list[str] = []
        foot = footnotes.get(item["stars"], "")
        for text in filter(None, (general if NV_ALL_RE.search(general) else "", foot)):
            if "PA" in item["codes"] and re.search(r"under 18 years", text):
                continue  # its own PA mark already covers every age
            if item["preferred"] and re.search(r"under 18 years", text):
                flags.append("PA")
                behavioral = "behavioral health" in text
                notes.append("PA for members under 18" + (" with a behavioral health indication" if behavioral else ""))
            elif item["preferred"] and "PA" in flags and re.match(r"(?:No PA required|PA not required)", text):
                notes.append(f"PA unless exempt: {_ut_note(text)}")
        if item["preferred"] and re.match(r"Approval only|Prior Auth Required|Requires documentation", foot):
            flags.append("PA")
        if "CC" in item["codes"]:
            notes.append("clinical criteria beyond the standard exception (CC)")
        if item["stars"]:
            notes.append(f"footnote {item['stars']}: {_ut_note(foot)}" if foot else f"mark {item['stars']} with no footnote read")
        if general:
            notes.append(f"class note: {_ut_note(general)}")
        if not item["preferred"] and re.search(r"trial of (?:only )?one", general, re.I):
            flags.append("ST")
        reference = NV_GENERIC_RE.search(item["text"])
        drug = norm_space(NV_GENERIC_RE.sub("", item["text"]).replace("*", ""))
        if not drug:
            raise ValueError(f"Nevada PDL p.{item['page']}: a mark with no product: {item!r}")
        section = " – ".join(p for p in (item["category"], item["box"]["name"]) if p)
        raw = " | ".join([section, " ".join([item["text"], *item["codes"], item["stars"]]).strip(),
                          NV_TITLES[0 if item["preferred"] else 1]])
        rows.append(pdl_row(drug, item["preferred"], section, notes, list(dict.fromkeys(flags)), raw, page=item["page"],
                            **({"genericReference": reference.group(1)} if reference else {})))
    return rows


def parse_nevada_appendix(spans: list[dict[str, Any]], state: NevadaState, page: int) -> None:
    """Appendix A: unruled lists of drugs that state law covers as preferred, each under a bold class line."""
    lines: list[list[dict[str, Any]]] = []
    for span in sorted(spans, key=lambda s: (s["bbox"][1] + s["bbox"][3], s["bbox"][0])):
        near = lines and abs(sum(span["bbox"][1::2]) - sum(lines[-1][0]["bbox"][1::2])) < 6
        if near:
            lines[-1].append(span)
        else:
            lines.append([span])
    for line in lines:
        line.sort(key=lambda s: s["bbox"][0])
        if all("Bold" in s["font"] for s in line):
            text = norm_space("".join(s["text"] for s in line))
            if len(text) < 45:
                state.box = {"name": text, "criteria": [], "used": False}
            continue
        held = [s for s in line if s["color"] == 0]
        state.items.append({"text": norm_space("".join(s["text"] for s in held if s["size"] > 9)), "stars": "",
                            "codes": [c for s in held if s["size"] <= 9 for c in re.findall(r"PA|QL|CC", s["text"])],
                            "preferred": True, "category": state.category, "box": state.box, "page": page})


def extract_nevada_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    import fitz  # type: ignore
    layout = "nevada-pdl-mupdf"
    state = NevadaState()
    with fitz.open(str(path)) as document:
        stats: dict[str, Any] = {"pages": len(document), "table_pages": 0, "skipped_pages": [], "layouts": {layout: 0}}
        for pn, page in enumerate(document, start=1):
            spans = [s for b in page.get_text("dict")["blocks"] for line in b.get("lines", []) for s in line["spans"]
                     if s["text"].strip() and s["bbox"][1] < 552]
            titles = sorted((s for s in spans if s["color"] == 0xFFFFFF), key=lambda s: (round(s["bbox"][1]), s["bbox"][0]))
            if not titles and any(s["size"] > 14 and s["text"].strip() == "Appendix A" for s in spans):
                state.category = "Appendix A"
                parse_nevada_appendix([s for s in spans if s["size"] < 14], state, pn)
                stats["table_pages"] += 1
                stats["layouts"][layout] += 1
                continue
            if not titles:
                stats["skipped_pages"].append(pn)  # cover, key, contents
                continue
            drawings = page.get_drawings()
            fills = [d["rect"] for d in drawings if d.get("fill") and tuple(round(v, 2) for v in d["fill"]) == NV_TEAL and d["rect"].width > 150]
            rules = [(d["rect"].y0, d["rect"].x0, d["rect"].x1) for d in drawings if d["rect"].height < 0.6 and d["rect"].width > 150]
            headers: list[tuple[float, float, list[float]]] = []
            for i in range(0, len(titles), 3):
                three = titles[i:i + 3]
                if tuple(norm_space(t["text"]) for t in three) != NV_TITLES:
                    raise ValueError(f"Nevada PDL p.{pn}: unexpected column titles {[t['text'] for t in three]}")
                boxes = [max((r for r in fills if r.x0 <= t["bbox"][0] and r.x1 >= t["bbox"][2] - 3 and r.y0 <= t["bbox"][1] + 2 <= r.y1),
                             key=lambda r: r.width) for t in three]
                headers.append((boxes[0].y0, boxes[0].y1, [b.x0 for b in boxes]))
            events = [(s["bbox"][1], s) for s in spans if s["size"] > 14]
            for i, (top, bottom, edges) in enumerate(headers):
                end = min([h[0] for h in headers[i + 1:]] + [y for y, _ in events if y > bottom] + [552.0])
                for y, s in events:
                    if (headers[i - 1][1] if i else 0) < y < top:
                        name = norm_space(s["text"])
                        # A category that runs on to the next page is printed again; its class stays open.
                        if name != state.category:
                            state.category = name
                            state.box = {"name": "", "criteria": [], "used": True}
                body = [s for s in spans if bottom <= s["bbox"][1] + 2 and s["bbox"][1] < end and s["size"] < 14 and s["color"] != 0xFFFFFF]
                parse_nevada_table(body, [r for r in rules if bottom - 2 <= r[0] < end], edges, state, pn)
            stats["table_pages"] += 1
            stats["layouts"][layout] += 1
    return nevada_rows(state.items), stats


BCBST_URL = "https://www.bcbst.com/docs/providers/2026-essential-formulary.pdf"
AETNA_STANDARD_URL = "https://www.aetna.com/content/dam/aetna/pdfs/aetnacom/individuals-families-health-insurance/document-library/pharmacy/2026_Drug_guide_Aetna_Standard_Plan.pdf"


STATE_PDL_SIGNATURES: list[tuple[str, Callable[[Path], tuple[list[dict[str, Any]], dict[str, Any]]]]] = [
    ("NYRx, the Medicaid Drug Program", extract_nyrx_pdf),
    ("Vermont Preferred Drug List and Drugs Requiring Prior Authorization", extract_vermont_pdf),
    ("Utah Medicaid Fee-for-Service Preferred Drug List (PDL)", extract_utah_pdf),
    ("New Hampshire Department of Health and Human Services Fee-for-Service Medicaid Preferred Drug List", extract_newhampshire_pdf),
    ("Delaware Medicaid Preferred Drug List (PDL)", extract_delaware_pdf),
    ("Nevada Medicaid and Nevada Check Up Preferred Drug List (PDL)", extract_nevada_pdf),
    ("Minnesota Fee-for-Service and Managed Care Medicaid", extract_minnesota_pdf),
    ("Indiana Medicaid Statewide Uniform Preferred Drug List", extract_indiana_pdf),
    ("South Carolina Department of Health and Human Services", extract_southcarolina_pdf),
    ("Louisiana Medicaid Preferred Drug List (PDL)/Non-Preferred Drug List (NPDL)", extract_louisiana_pdf),
    ("Arkansas Medicaid Pharmacy Program", extract_arkansas_pdf),
    ("Idaho Medicaid Preferred Drug List", extract_idaho_pdf),
    ("Montana Healthcare Programs Preferred Drug List", extract_montana_pdf),
    ("Alaska Medicaid Preferred Drug List (PDL)", extract_alaska_pdf),
    ("Wisconsin Medicaid, BadgerCare Plus Standard, and SeniorCare Preferred Drug List", extract_wisconsin_pdf),
    ("The West Virginia Bureau for Medical Services", extract_westvirginia_pdf),
    ("Nebraska Medicaid Preferred Drug List", extract_nebraska_pdf),
    ("MaineCare PDL", extract_maine_pdf),
    ("ACUTE - LONG TERM CARE DRUG LIST", extract_ahcccs_pdf),
    ("New Mexico Health Care Authority Preferred Drug List (PDL), effective", extract_newmexico_pdf),
    ("The Connecticut Medicaid Preferred Drug List (PDL) is a", extract_connecticut_pdf),
    ("Virginia’s Medicaid Pharmacy Benefits Management System", extract_virginia_pdl_pdf),
]


def document_head(path: Path) -> str:
    """The document's own first two pages, which pick a state PDL reader whatever the URL or edition."""
    try:
        import fitz  # type: ignore
    except ImportError:
        return ""
    try:
        with fitz.open(str(path)) as document:
            return norm_space(" ".join(document[i].get_text() for i in range(min(2, len(document)))))
    except Exception as exc:  # not a PDF PyMuPDF can open: the generic reader reports it
        LOG.debug("state PDL detection skipped for %s: %s", path, exc)
        return ""


def content_kind(data: bytes) -> str:
    if data[:5] == b"%PDF-":
        return "pdf"
    if b"<html" in data[:4096].lower() or b"<!doctype" in data[:200].lower():
        return "html"
    return "other"


def extract_newmexico_xlsx(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """NDC membership workbook; PDL_FINAL is retained, never translated to PA or preference."""
    import zipfile
    import xml.etree.ElementTree as ET
    ns = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
    maximum = 64 * 1024 * 1024  # reject oversized XML, never return a truncated row set
    with zipfile.ZipFile(path) as archive:
        def xml(name: str) -> Any:
            with archive.open(name) as member:
                data = member.read(maximum + 1)
            if len(data) > maximum or b"<!DOCTYPE" in data.upper() or b"\x00" in data:
                raise ValueError("unsafe or oversized workbook XML")
            return ET.fromstring(data)
        shared = []
        if "xl/sharedStrings.xml" in archive.namelist():
            shared = ["".join(t.text or "" for t in item.iter(ns + "t")) for item in xml("xl/sharedStrings.xml").findall(ns + "si")]
        physical = xml("xl/worksheets/sheet1.xml").findall(ns + "sheetData/" + ns + "row")
        def values(row: Any) -> dict[str, str]:
            result = {}
            for cell in row.findall(ns + "c"):
                column = re.match(r"[A-Z]+", cell.get("r", ""))
                if not column:
                    raise ValueError("workbook cell lacks coordinate")
                value = cell.find(ns + "v")
                text = value.text or "" if value is not None else ""
                if cell.get("t") == "s":
                    text = shared[int(text)]
                elif cell.get("t") == "inlineStr":
                    text = "".join(t.text or "" for t in cell.iter(ns + "t"))
                result[column.group()] = text
            return result
        if not physical:
            raise ValueError("empty workbook")
        header = values(physical[0])
        required = {"PS_MARKET_BASKET", "BN_RT", "LN", "NDC", "PDL_FINAL"}
        if not required.issubset(header.values()) or len(set(header.values())) != len(header):
            raise ValueError("unexpected NDC workbook headers")
        rows = []
        excluded = []
        for source in physical[1:]:
            cells = values(source)
            record = {name: cells.get(column, "") for column, name in header.items()}
            number = int(source.get("r", "0"))
            if not any(record.values()):
                excluded.append({"row": number, "reason": "blank worksheet row"})
                continue
            drug = record["LN"] or record["BN_RT"]
            if not drug or not record["NDC"]:
                raise ValueError(f"NDC workbook row {number} lacks drug or NDC")
            rows.append({"drug": drug, "section": record["PS_MARKET_BASKET"],
                         "status": record["PDL_FINAL"], "tier": None, "flags": [],
                         "notes": "PDL_FINAL=" + record["PDL_FINAL"] + "; membership column does not establish PA or preference",
                         "requiresPolicyReview": True, "ndcs": [record["NDC"]],
                         "sourceSheet": "sheet1", "sourceRow": number,
                         "raw": " | ".join(name + "=" + record[name] for name in header.values())})
        if len(rows) + len(excluded) != len(physical) - 1:
            raise ValueError("workbook row accounting mismatch")
        return rows, {"layouts": {"newmexico-ndc-xlsx": 1}, "input_rows": len(physical) - 1,
                      "emitted_rows": len(rows), "excluded_rows": excluded}


def route(url: str, kind: str, head: str) -> tuple[Optional[Callable[..., Any]], dict[str, Any]]:
    """Which reader reads this document, and with what arguments. Add a new list here.

    This function and the tables only it reads are left out of the reader signatures: each cached
    document records the answer it got, and goes stale when the answer changes. So it must stay a
    pure lookup on its three arguments; anything else in its body makes it shared code again.
    """
    if urlsplit(url).hostname == "www.hca.nm.gov" and urlsplit(url).path.lower().endswith(".xlsx"):
        return extract_newmexico_xlsx, {}
    if url in FORMULARYNAV_JSON:
        conflicting = {"flag_conflicts": True} if url in FORMULARYNAV_CONTRADICTORY else {}
        return extract_formulary_json, {"expected_name": FORMULARYNAV_JSON[url], **conflicting}
    if kind == "html":
        location = urlsplit(url)
        query = parse_qs(location.query)
        if location.hostname == 'client.formularynavigator.com' and location.path == '/Search.aspx' and query.get('siteCode') == ['8103967260'] and query.get('targetScreen') == ['3']:
            return extract_highmark_html, {}
        return extract_mhdl_html, {}
    if kind != "pdf":
        return None, {}
    state_reader = next((reader for sig, reader in STATE_PDL_SIGNATURES if sig in head), None)
    if state_reader is not None:
        return state_reader, {}
    if url in RULED_LIST_PROFILES:
        return extract_ruled_list_pdf, {"profile": RULED_LIST_PROFILES[url]}
    if url == PPMCO_URL:
        return extract_ppmco_pdf, {}
    if url == BCBST_URL:
        return extract_bcbst_pdf, {}
    if url == KAISER_WA_URL:
        return extract_kaiser_wa_pdf, {}
    if url == AETNA_STANDARD_URL:
        return extract_aetna_guide_pdf, {}
    if url == "https://fm.formularynavigator.com/FBO/247/Medicaid_PDL_Formulary_IL.pdf":
        return extract_molina_illinois_pdf, {}
    if url in {
        "https://www.illinois.gov/content/dam/soi/en/web/hfs/medicalproviders/pharmacy/documents/pdl07012026.pdf",
        "https://hfs.illinois.gov/content/dam/soi/en/web/hfs/medicalproviders/pharmacy/documents/pdl10202026.pdf",
    }:
        return extract_illinois_pdf, {}
    if url == "https://www.ibx.com/documents/35221/56635/select-drug-guide.pdf":
        return extract_ibx_pdf, {}
    if url == "https://fm.formularynavigator.com/FBO/67/2_6T_Enhanced_PDP_Comp_Form_26195.pdf":
        return extract_wellcare_pdf, {}
    if url == "https://contenthub-aem.optumrx.com/content/dam/contenthub/onboarding/assets/Tenncare/Tenncare-PDL.pdf":
        return extract_tenncare_pdf, {}
    if url == "https://health.maryland.gov/mmcp/pap/docs/PDL-updated-8-6-2026.pdf":
        return extract_maryland_pdf, {}
    if url == "https://fm.formularynavigator.com/FBO/4/Virginia_PDL_English.pdf":
        return extract_virginia_pdf, {}
    if url in {
        "https://countycare.com/wp-content/uploads/FormularyDocument_Q1_2026_Final_2.26.2026.pdf",
        "https://countycare.com/wp-content/uploads/FormularyDocument_Q3_2026_Final_8.27.26.pdf",
    }:
        return extract_countycare_pdf, {}
    if url == "https://www.myprime.com/content/dam/prime/memberportal/WebDocs/2026/Formularies/HIM/2026_NC_4T_HealthInsuranceMarketplace.pdf":
        return extract_prime_pdf, {"north_carolina": True}
    if url == "https://dch.georgia.gov/document/document/gme-web-pdl-10-1-26/download":
        return extract_georgia_pdf, {}
    if url == "https://dam.assets.ohio.gov/image/upload/medicaid.ohio.gov/PHM/unified-pdl/20260701_UPDL_New_Version_APPROVED-FINAL.pdf":
        return extract_ohio_pdf, {}
    if url == "https://www.caresource.com/documents/ga-med-m-2964344-2026-pdl.pdf":
        return extract_ruled_plan_pdf, {"humana": False, "caresource": True}
    if url == "https://www.txvendordrug.com/sites/default/files/docs/2026-0724-preferred-drug-list.pdf":
        return extract_texas_pdf, {}
    if url == "https://ahca.myflorida.com/file/medicaid/PDL_Effective_10.01.2026.pdf":
        return extract_florida_pdf, {}
    if url in {
        "https://www.myprime.com/content/dam/prime/memberportal/WebDocs/2026/Formularies/HIM/2026_FL_6T_ValueScript.pdf",
        "https://www.myprime.com/content/dam/prime/memberportal/WebDocs/2026/Formularies/HIM/2026_IL_6T_HIM.pdf",
        "https://www.bcbstx.com/tx/documents/rx-drugs/drug-lists/performance-tx-2026.pdf",
    }:
        return extract_prime_pdf, {}
    if url == "https://assets.humana.com/is/content/humana/20260005PDG2640226Cpdf":
        return extract_ruled_plan_pdf, {"humana": True}
    if url == "https://fm.formularynavigator.com/FBO/143/2026_Select_4_Tier_CA_IND.pdf":
        return extract_ruled_plan_pdf, {"humana": False, "california": True}
    if re.fullmatch(r"https://fm\.formularynavigator\.com/FBO/143/2026_Select_[34]_Tier_[A-Z]{2}_(?:ABS_)?IND\.pdf", url):
        return extract_ruled_plan_pdf, {"humana": False}
    if re.match(r"https://mhdl\.pharmacy\.services\.conduent\.com/MHDL/pubdownloadpdfcurrent\.do\?", url):
        return extract_mhdl_pdf, {}
    if "dc.fhsc.com/" in url and "DCRx_PDL_listing.pdf" in url:
        return extract_dc_pdf, {"medicaid": True}
    if "amerihealthcaritasdc.com/" in url and "drug-formulary.pdf" in url:
        return extract_dc_pdf, {"medicaid": False}
    if "myprime.com/" in url and "2026_AL_4T_Standardized_Source+Rx_1.0.pdf" in url:
        return extract_sourcerx_pdf, {}
    if "medicaid.alabama.gov/" in url and "PDL_Reference_Tool" in url:
        return extract_alabama_pdf, {"medicaid": True}
    if "bcbsalmedicare.com/" in url and "h0104_chf26_c" in url:
        return extract_alabama_pdf, {"medicaid": False}
    if "healthy.kaiserpermanente.org/" in url and "/mas/marketplace-formulary-mas-en.pdf" in url:
        return extract_kaiser_pdf, {}
    if url == "https://healthy.kaiserpermanente.org/content/dam/kporg/final/documents/formularies/ca/commercial-hmo-formulary-ncal-en.pdf":
        return extract_kaiser_pdf, {"california": True}
    if "www.uhcprovider.com/" in url and "/commercial-pdl-jan-2026.pdf" in url:
        return extract_uhc_pdf, {}
    if url == "https://www.uhc.com/medicare/alphadog/PDEX26PD0348627_001":
        return extract_uhc_pdf, {"part_d": True}
    return extract_generic_pdf, {}


def pdf_reader(path: Path, source_url: str = "") -> tuple[Callable[..., Any], dict[str, Any]]:
    """The reader for this PDF and its extra arguments."""
    return route(source_url, "pdf", document_head(path))


def extract_pdf(path: Path, source_url: str = "") -> tuple[list[dict[str, Any]], dict[str, Any]]:
    reader, kwargs = pdf_reader(path, source_url)
    return reader(path, **kwargs)


def extract_generic_pdf(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """pypdf table layouts, with a PyMuPDF fallback: every PDF no other reader claims."""
    from pypdf import PdfReader  # type: ignore

    reader = PdfReader(str(path))
    rows: list[dict[str, Any]] = []
    layouts: dict[str, int] = {}
    section = ""
    stats = {"pages": len(reader.pages), "table_pages": 0, "skipped_pages": []}
    pdl_cols: Optional[list[tuple[int, str]]] = None
    tier_halves: Optional[list[int]] = None
    mupdf: Any = None
    fallback_unavailable = False
    def fallback_page(number: int) -> list[dict[str, Any]]:
        nonlocal mupdf, fallback_unavailable
        if fallback_unavailable:
            return []
        try:
            if mupdf is None:
                import fitz  # type: ignore  # optional, already installed locally
                mupdf = fitz.open(str(path))
            page = mupdf[number - 1]
            recovered = extract_carefirst_page(page)
            if not recovered:
                text = page.get_text()
                if "Requirements/Limits" not in text and INDEX_LEADER_RE.search(text):
                    stats.setdefault("index_pages", []).append(number)
            return recovered
        except ImportError:
            fallback_unavailable = True
            stats["fallback_unavailable"] = "PyMuPDF not installed"
            LOG.warning("PyMuPDF unavailable; unsupported PDF pages remain skipped")
            return []

    for pn, page in enumerate(reader.pages, start=1):
        try:
            ps = scan_page(page)
            det = detect_layout(ps)
            page_rows: list[dict[str, Any]] = []
            text: Optional[str] = None
            if det:
                layout, hy = det
                if layout == "bcbs":
                    for r in parse_bcbs_page(ps, hy):
                        r["raw"] = norm_space(f"{r['drug']} | tier {r['tier']} | {r['notes']}")
                        page_rows.append(r)
                else:
                    for grp in groups_by_row(ps, hy):
                        r = parse_row(grp, layout)
                        r["raw"] = norm_space(" || ".join(t for _y, _x, t in sorted(grp, key=lambda g: (-round(g[0]), g[1]))))
                        if r["tier"] is None and not r["notes"]:
                            section = r["drug"]
                            continue
                        r["section"] = section
                        page_rows.append(r)
            else:
                text = page.extract_text(extraction_mode="layout")
                if _index_page(text):
                    pdl_cols = tier_halves = None
                    stats["skipped_pages"].append(pn)
                    continue
                page_rows, pdl_cols = parse_pdlcols_page(text, pdl_cols)
                layout = "pdlcols"
                if not page_rows:
                    pdl_cols = None
                    page_rows, tier_halves = parse_tiered_page(text, tier_halves)
                    layout = "tiered"
            # CareFirst's plain text looks populated but its visitor coordinates collapse;
            # pypdf's layout mode can also divide by zero. Zero parsed rows is the trigger.
            if not page_rows:
                # Blank pages do not end a table; populated unsupported pages do.
                if text is None or text.strip():
                    tier_halves = None
                page_rows = fallback_page(pn)
                layout = "carefirst-mupdf"
            if not page_rows:
                stats["skipped_pages"].append(pn)
                continue
            layouts[layout] = layouts.get(layout, 0) + 1
            stats["table_pages"] += 1
            for r in page_rows:
                r["page"] = pn
            rows.extend(page_rows)
        except Exception as exc:  # per-page isolation, with independent-reader recovery
            try:
                recovered = fallback_page(pn)
            except Exception as fallback_exc:
                recovered = []
                LOG.error("page %d fallback failed: %s", pn, fallback_exc)
            if recovered:
                for r in recovered:
                    r["page"] = pn
                rows.extend(recovered)
                layouts["carefirst-mupdf"] = layouts.get("carefirst-mupdf", 0) + 1
                stats["table_pages"] += 1
            else:
                if pn in stats.get("index_pages", []):
                    stats["skipped_pages"].append(pn)
                else:
                    LOG.error("page %d failed: %s", pn, exc)
                    stats.setdefault("failed_pages", []).append(pn)
    if mupdf is not None:
        mupdf.close()
    stats["layouts"] = layouts
    return rows, stats


# ---------------------------------------------------------------- MassHealth HTML

VOID_TAGS = {"br", "hr", "img", "input", "meta", "link", "area", "base", "col", "embed", "source", "wbr"}


class MhdlParser(HTMLParser):
    """Rows from MHDL pubtheradetail.do (a1..aN header ids) and pubdruglist.do (headers="Drug"/"Class").

    convert_charrefs=True decodes entities. A bare "<" followed by a space or digit is passed to
    handle_data by html.parser, so "PA - < 6 years" keeps its text (a prior regex parser dropped it).
    """

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.rows: list[dict[str, Any]] = []
        self.th_names: dict[str, str] = {}
        self.cells: dict[str, str] = {}
        self.cell_key: Optional[str] = None
        self.cell_buf: list[str] = []
        self.cell_idx = 0
        self.th_id: Optional[str] = None
        self.th_buf: list[str] = []
        self.heading_buf: Optional[list[str]] = None
        self.heading_for: Optional[str] = None
        self.klass = ""
        self.page_title = ""
        self.page_text: list[str] = []
        self.skip_depth = 0
        self.stack: list[tuple[str, bool]] = []
        self.hidden = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, Optional[str]]]) -> None:
        a = dict(attrs)
        if tag not in VOID_TAGS:
            hid = bool(re.search(r"display\s*:\s*none", a.get("style") or "", re.I))
            self.stack.append((tag, hid))
            self.hidden += hid
        if tag == "script" or tag == "style":
            self.skip_depth += 1
        elif tag == "tr":
            self.cells = {}
            self.cell_idx = 0
        elif tag == "th":
            self.th_id = a.get("id")
            self.th_buf = []
        elif tag == "td":
            self.cell_idx += 1
            self.cell_key = a.get("headers") or f"c{self.cell_idx}"
            if self.cell_key == "Class":
                self.cell_key = f"Class{self.cell_idx}"
            self.cell_buf = []
        elif tag == "h2" and a.get("id") == "maincontent":
            self.heading_buf = []
        elif tag == "br" and self.cell_key is not None:
            self.cell_buf.append(" ")

    def handle_endtag(self, tag: str) -> None:
        for i in range(len(self.stack) - 1, -1, -1):  # tolerate unclosed <p>/<li>: pop to the match
            if self.stack[i][0] == tag:
                self.hidden -= sum(h for _t, h in self.stack[i:])
                del self.stack[i:]
                break
        if tag in ("script", "style"):
            self.skip_depth = max(0, self.skip_depth - 1)
        elif tag == "h2" and self.heading_buf is not None:
            self.page_title = norm_space("".join(self.heading_buf))
            self.heading_buf = None
        elif tag == "th":
            text = norm_space("".join(self.th_buf))
            if self.th_id:
                self.th_names[self.th_id] = text
                if self.th_id == "h1":
                    self.klass = text
            self.th_id = None
        elif tag == "td" and self.cell_key is not None:
            self.cells[self.cell_key] = norm_space("".join(self.cell_buf))
            self.cell_key = None
        elif tag == "tr":
            self._emit()

    def handle_data(self, data: str) -> None:
        if self.skip_depth or self.hidden:  # display:none spans carry markers like "test" / "drugId:138"
            return
        if self.heading_buf is not None:
            self.heading_buf.append(data)
        if self.th_id is not None:
            self.th_buf.append(data)
        if self.cell_key is not None:
            self.cell_buf.append(data)
        self.page_text.append(data)

    def handle_comment(self, data: str) -> None:  # comments (incl. commented-out markup) carry no cell text
        return

    def _emit(self) -> None:
        c = self.cells
        if not c:
            return
        if "Drug" in c:  # pubdruglist.do: Drug | PA status | Class | notes
            vals = [v for k, v in c.items() if k.startswith("Class")]
            self.rows.append({
                "drug": re.sub(r"drugId:\d+", "", c["Drug"]).strip(),
                "brand": None,
                "pa": vals[0] if vals else "",
                "class": vals[1] if len(vals) > 1 else "",
                "notes": vals[2] if len(vals) > 2 else "",
            })
        else:
            named = {self.th_names.get(k, k).lower(): v for k, v in c.items() if k.startswith("a")}
            generic = next((v for k, v in named.items() if "generic" in k), None)
            if generic is None:
                return
            self.rows.append({
                "drug": generic,
                "brand": next((v for k, v in named.items() if "brand" in k), "") or None,
                "pa": next((v for k, v in named.items() if k.startswith("pa")), ""),
                "class": self.klass,
                "notes": next((v for k, v in named.items() if k.startswith("drug") and "note" in k), ""),
            })
        self.cells = {}


def extract_mhdl_html(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    text = path.read_bytes().decode("utf-8", errors="replace")
    p = MhdlParser()
    p.feed(text)
    p.close()
    m = re.match(r"^(Table \d+): (.+)$", p.page_title)
    table = p.page_title if m else "A-Z drug list"
    rows = []
    for r in p.rows:
        pa = r["pa"]
        row = {
            "table": table,
            "drug": r["drug"],
            "brand": r["brand"],
            "class": r["class"],
            "pa": pa,
            "notes": r["notes"],
            "flags": ["PA"] if re.search(r"\bPA\b", pa) else [],
        }
        row["raw"] = norm_space(f"{r['drug']} | {r['brand'] or ''} | PA: {pa} | {r['notes']}")
        rows.append(row)
    return rows, {"layouts": {"mhdl": 1}, "table": table}


class HighmarkParser(HTMLParser):
    """Only the five physical result cells; legends and mobile class copies are not drugs."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.active = False
        self.tables = 0
        self.cells: list[dict[str, Any]] = []
        self.cell: Optional[dict[str, Any]] = None
        self.headers: list[str] = []
        self.rows: list[list[dict[str, Any]]] = []
        self.page_text: list[str] = []
        self.skip = 0
        self.span_depth = 0
        self.name_depth: Optional[int] = None
        self.name_buf: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, Optional[str]]]) -> None:
        a = dict(attrs)
        if tag in ('script', 'style'):
            self.skip += 1
        if self.skip:
            return
        if tag == 'table':
            if self.active:
                raise ValueError('Nested Highmark result table')
            self.active = a.get('id') == 'tblResults'
            self.tables += int(self.active)
        if not self.active:
            return
        if tag == 'tr':
            self.cells = []
        elif tag in ('th', 'td'):
            self.cell = {'kind': tag, 'text': [], 'images': [], 'names': []}
        elif tag == 'span':
            self.span_depth += 1
            if self.cell is not None and a.get('class') in ('brandName', 'genericName'):
                self.name_depth = self.span_depth
                self.name_buf = []
        elif tag == 'img' and self.cell is not None:
            self.cell['images'].append(a)
        elif tag == 'br' and self.cell is not None:
            self.cell['text'].append(' ')

    def handle_endtag(self, tag: str) -> None:
        if tag in ('script', 'style'):
            self.skip = max(0, self.skip - 1)
            return
        if not self.active or self.skip:
            return
        if tag == 'span':
            if self.name_depth == self.span_depth and self.cell is not None:
                name = norm_space(''.join(self.name_buf))
                if name:
                    self.cell['names'].append(name)
                self.name_depth = None
            self.span_depth -= 1
        elif tag in ('th', 'td') and self.cell is not None:
            self.cell['text'] = norm_space(' '.join(self.cell['text']))
            self.cells.append(self.cell)
            self.cell = None
        elif tag == 'tr' and self.cells:
            if all(c['kind'] == 'th' for c in self.cells):
                self.headers = [c['text'] for c in self.cells]
            elif all(c['kind'] == 'td' for c in self.cells):
                self.rows.append(self.cells)
            else:
                raise ValueError('Mixed Highmark header/product row')
        elif tag == 'table':
            self.active = False

    def handle_data(self, data: str) -> None:
        if self.skip:
            return
        self.page_text.append(data)
        if self.active and self.cell is not None:
            self.cell['text'].append(data)
            if self.name_depth is not None:
                self.name_buf.append(data)


def extract_highmark_html(text: str) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    parser = HighmarkParser()
    parser.feed(text)
    parser.close()
    expected = ['Brand Name Generic Name', 'Therapeutic Class Sub-Class', 'Dose/Strength', 'Status', 'Notes & Restrictions']
    counts = re.findall(r'\b(\d+) drug\(s\) found\b', norm_space(' '.join(parser.page_text)))
    if parser.tables != 1 or parser.headers != expected or len(counts) != 1:
        raise ValueError('Unrecognized Highmark result table or count')
    if not parser.rows or len(parser.rows) != int(counts[0]):
        raise ValueError('Highmark displayed total differs from extracted product rows')
    # Literal icon titles from this plan's archived tier/restriction legends.
    icons = {
        'icon_set1_T1.gif': ('Tier 1/ Formulary Generic Drug', ''),
        'icon_set1_T2.gif': ('Tier 2 / Formulary Brand Drug', ''),
        'icon_set1_T3.gif': ('Tier 3 /Non-Formulary Drug', ''),
        'icon_set1_PA.gif': ('Prior Authorization', 'PA'),
        'icon_set1_QL.gif': ('Quantity Limit', 'QL'),
        'icon_days_supply_limit.gif': ('Day Supply Limit', 'DL'),
        'icon_set1_SPT.gif': ('Specialty Tier', 'SP'),
        'icon_set1_SPP.gif': ('Specialty Pharmacy', 'SP'),
        'icon_restriction_note_1.gif': ('Member Note', ''),
        'icon_binoculars.gif': ('Market Watch', ''),
        'icon_Upcoming_Change.gif': ('Upcoming Changes', ''),
        'icon_Copay_Armor_Icon.gif': ('Copay Armor', ''),
        'ZZ_HPMP_generic_cost.gif': ('Low-Cost Generic Rx', ''),
        'icon_asterisk.gif': ('Special Tier', ''),
    }
    rows: list[dict[str, Any]] = []
    for cells in parser.rows:
        if len(cells) != 5 or not cells[0]['names'] or not cells[0]['text'].startswith(cells[0]['names'][0]):
            raise ValueError('Unreadable Highmark product cells')
        if len(cells[3]['images']) != 1 or cells[3]['text']:
            raise ValueError('Unreadable Highmark status cell')
        titles: list[str] = []
        flags: list[str] = []
        for img in cells[3]['images'] + cells[4]['images']:
            filename = (img.get('src') or '').rsplit('/', 1)[-1]
            if filename not in icons:
                raise ValueError(f'Unknown Highmark status/restriction icon: {filename}')
            title, flag = icons[filename]
            if img.get('title') != title and not (filename == 'icon_restriction_note_1.gif' and not img.get('title')):
                raise ValueError(f'Changed Highmark icon meaning: {filename}')
            titles.append(title)
            if flag and flag not in flags:
                flags.append(flag)
        status = titles[0]
        match = re.fullmatch(r'Tier ([123])\s*/\s*(?:Non-)?Formulary (?:Generic |Brand )?Drug', status)
        tier = match[1] if match else ''
        review = not tier or bool(cells[4]['text']) or any(t in titles for t in ['Member Note', 'Market Watch', 'Upcoming Changes', 'Special Tier'])
        drug = cells[0]['names'][0]
        notes = '; '.join([cells[4]['text'], *titles[1:]]).strip('; ')
        rows.append({'drug': drug, 'genericReference': '; '.join(cells[0]['names'][1:]),
                     'tier': tier, 'status': status, 'formularyStatus': 'nonformulary' if tier == '3' else 'formulary' if tier else 'unknown',
                     'notes': notes, 'flags': flags, 'requiresPolicyReview': review,
                     'section': cells[1]['text'], 'doseStrength': cells[2]['text'],
                     'raw': f'{drug} | {cells[2]["text"]} | {status} | {notes}'})
    return rows, {'layouts': {'highmark-results-html': 1}, 'declared_rows': int(counts[0])}


# ---------------------------------------------------------------- signatures

# A reader is a top-level function named extract_<list>_pdf, _html or _json. What only one reader
# reaches is that reader's. route() and the data only it reads are nobody's: a document records
# which reader and arguments route() gave it, and is stale once route() answers differently.
# Everything else (anything two readers reach, functions, imports, loose statements) is shared and
# stales every cached rows file. All of it is derived from the code.
READER_NAME_RE = re.compile(r"extract_\w+_(?:pdf|html|json|xlsx)")
DYNAMIC_NAMES = {"globals", "locals", "vars", "eval", "exec"}  # lookups no static read can follow
ROUTE_FUNCTION = "route"
ROUTE_CALLS = {"urlsplit", "parse_qs", "next", "get", "match", "fullmatch", "search", "startswith", "endswith", "lower"}
_SIGNATURES: Optional[dict[str, str]] = None


def is_pure_lookup(node: ast.AST) -> bool:
    """Whether a function only reads: nothing it could do besides return an answer."""
    for child in ast.walk(node):
        if isinstance(child, (ast.Global, ast.Nonlocal, ast.Delete, ast.AugAssign, ast.Import, ast.ImportFrom)):
            return False
        if isinstance(child, (ast.Attribute, ast.Subscript)) and isinstance(child.ctx, (ast.Store, ast.Del)):
            return False
        if isinstance(child, ast.Expr) and not isinstance(child.value, ast.Constant):
            return False
        if isinstance(child, ast.Call):
            called = child.func.attr if isinstance(child.func, ast.Attribute) else getattr(child.func, "id", None)
            if called not in ROUTE_CALLS:
                return False
    return True


def reader_signatures(source: str, libraries: str = "") -> dict[str, str]:
    """{reader name: hash of its own code plus all shared code}; "none" is shared code alone."""
    lines = source.split("\n")
    texts: list[str] = []
    refs: list[set[str]] = []
    defined: dict[str, set[int]] = {}
    readers: dict[str, int] = {}
    data_units: set[int] = set()
    routers: set[int] = set()
    for i, node in enumerate(ast.parse(source).body):
        first = min([node.lineno, *(d.lineno for d in getattr(node, "decorator_list", []))])
        texts.append("\n".join(lines[first - 1:node.end_lineno]))
        refs.append({n.id for n in ast.walk(node) if isinstance(n, ast.Name)})
        names: set[str] = set()
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            names = {node.name}
            if READER_NAME_RE.fullmatch(node.name):
                readers[node.name] = i
            elif node.name == ROUTE_FUNCTION and is_pure_lookup(node):
                routers.add(i)
        elif isinstance(node, (ast.Assign, ast.AnnAssign)):
            targets = node.targets if isinstance(node, ast.Assign) else [node.target]
            names = {n.id for t in targets for n in ast.walk(t) if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Store)}
            if names:
                data_units.add(i)
        elif isinstance(node, (ast.Import, ast.ImportFrom)):
            names = {(a.asname or a.name).split(".")[0] for a in node.names}
        for name in names:
            defined.setdefault(name, set()).add(i)

    def closure(roots: set[int], stop: set[int]) -> set[int]:
        seen, todo = set(roots), list(roots)
        while todo:
            for name in refs[todo.pop()]:
                for j in defined.get(name, set()) - seen - stop:
                    seen.add(j)
                    todo.append(j)
        return seen

    reach = {name: closure({i}, set()) for name, i in readers.items()}
    reached = [j for units in reach.values() for j in units]
    every = set(range(len(texts)))
    stop = set(readers.values()) | routers
    routed = routers | (closure(routers, stop) & data_units)
    shared = closure(every - set(reached) - routed, stop) | {j for j in every if reached.count(j) > 1}
    if any(r & DYNAMIC_NAMES for r in refs):
        shared = every

    def digest(units: set[int]) -> str:
        return sha256_bytes("\n".join([libraries, *(texts[j] for j in sorted(units))]).encode("utf-8"))[:12]

    return {"none": digest(shared), **{name: digest(shared | units) for name, units in reach.items()}}


def canonical(value: Any) -> str:
    """A spelling of a reader argument that is the same in every process and changes with the value."""
    if value is None or isinstance(value, (bool, int, float, str, bytes)):
        return repr(value)
    if isinstance(value, dict):
        return "{" + ",".join(f"{canonical(k)}:{canonical(v)}" for k, v in value.items()) + "}"
    if isinstance(value, (list, tuple)):
        return "[" + ",".join(canonical(v) for v in value) + "]"
    if isinstance(value, (set, frozenset)):
        return "(" + ",".join(sorted(canonical(v) for v in value)) + ")"
    if isinstance(value, re.Pattern):
        return f"re({value.pattern!r},{value.flags})"
    if type(value).__module__ == __name__ and hasattr(value, "__dict__"):
        return type(value).__name__ + canonical(value.__dict__)
    raise TypeError(f"route() passes a reader argument with no stable spelling: {type(value).__name__}")


def route_stamp(url: str, kind: str, head: str) -> dict[str, str]:
    reader, kwargs = route(url, kind, head)
    return {"reader": reader.__name__ if reader else "none", "args": sha256_bytes(canonical(kwargs).encode("utf-8"))[:12]}


def route_file(out_dir: Path, sha: str) -> Path:
    """Beside <sha>.json: what route() was asked and answered when those rows were written."""
    return out_dir / f"{sha}.route.json"


def is_routed_as_recorded(out_dir: Path, sha: str, urls: set[str]) -> bool:
    try:
        record = json.loads(route_file(out_dir, sha).read_text())
        return all(route_stamp(url, record["kind"], record["head"]) == record["route"]
                   for url in urls | {record["url"]})
    except (OSError, ValueError, KeyError, TypeError) as exc:  # unrecorded or unreadable: stale
        LOG.debug("no usable route record for %s: %s", sha, exc)
        return False


def rerouted(out_dir: Path) -> list[str]:
    """Cached documents (by sha256) that route() would no longer read the way their rows were read."""
    index_path = out_dir / "index.json"
    index = json.loads(index_path.read_text()) if index_path.exists() else {}
    urls: dict[str, set[str]] = {}
    for url, entry in index.items():
        urls.setdefault(entry.get("sha256"), set()).add(url)
    cached = (p.stem for p in out_dir.glob("*.json") if re.fullmatch(r"[0-9a-f]{64}", p.stem))
    return sorted(sha for sha in cached if not is_routed_as_recorded(out_dir, sha, urls.get(sha, set())))


def library_versions() -> str:
    """The PDF libraries decide the rows too, so an upgrade stales every cache."""
    found = []
    for name in ("pypdf", "PyMuPDF"):
        try:
            found.append(f"{name}={metadata.version(name)}")
        except metadata.PackageNotFoundError:
            found.append(f"{name}=missing")
    return ";".join(found)


def signatures() -> dict[str, str]:
    global _SIGNATURES
    if _SIGNATURES is None:
        _SIGNATURES = reader_signatures(SCRIPT_SOURCE, library_versions())
    return _SIGNATURES


# ---------------------------------------------------------------- driver

def extract_formulary_json(data: bytes, expected_name: str,
                           flag_conflicts: bool = False) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Group identical NDC products without merging strengths, tiers or utilization gates."""
    document = json.loads(data)
    profile = document.get("Profile_Information") if isinstance(document, dict) else None
    if not isinstance(profile, dict) or profile.get("public_name") != expected_name:
        raise ValueError("Unexpected Formulary Navigator profile")
    records = document.get("Drug_Information")
    if not isinstance(records, list) or not records:
        raise ValueError("Missing or empty Drug_Information")
    gates = {"prior_authorization": "PA", "step_therapy": "ST", "quantity_limit": "QL", "otc": "OTC"}
    groups: dict[tuple, dict[str, Any]] = {}
    ndc_facts: dict[str, tuple] = {}
    tiers: dict[str, int] = {}
    conflicts: set[str] = set()
    for record in records:
        if not isinstance(record, dict):
            raise ValueError("Invalid formulary drug record")
        ndc, label, tier = (record.get(k) for k in ["ndc", "ndc_label_name", "drug_tier"])
        if not isinstance(ndc, str) or not re.fullmatch(r"[0-9]{11}", ndc):
            raise ValueError("Expected an eleven-digit NDC string")
        if not isinstance(label, str) or not label.strip():
            raise ValueError(f"Missing product name for NDC {ndc}")
        if tier not in ["Preferred", "Non-Preferred", "State PDL Non-Preferred"]:
            raise ValueError(f"Unexpected tier for NDC {ndc}: {tier}")
        if any(type(record.get(k)) is not bool for k in gates):
            raise ValueError(f"Missing or non-boolean utilization flag for NDC {ndc}")
        facts = (tier, *(record[k] for k in gates))
        if ndc in ndc_facts and ndc_facts[ndc] != facts:
            if not flag_conflicts or len(conflicts | {ndc}) > MAX_CONTRADICTORY_NDCS:
                raise ValueError(f"Formulary has conflicting coverage for NDC {ndc}")
            conflicts.add(ndc)
        ndc_facts[ndc] = facts
        tiers[tier] = tiers.get(tier, 0) + 1
        key = (label, *facts)
        if key not in groups:
            flags = [flag for k, flag in gates.items() if record[k]]
            notes = "; ".join([tier, *flags])
            groups[key] = {"drug": label, "tier": tier, "status": tier, "notes": notes,
                           "flags": flags, "section": expected_name, "raw": f"{label} | {notes}", "ndcs": set()}
        groups[key]["ndcs"].add(ndc)
    rows = list(groups.values())
    for row in rows:
        if conflicts & row["ndcs"]:
            row["requiresPolicyReview"] = True
            row["reviewReason"] = "the export files this NDC twice with different coverage"
        row["ndcs"] = sorted(row["ndcs"])
    stats = {"layouts": {"formularynavigator-json": 1}, "profile": profile,
             "input_records": len(records), "unique_ndcs": len(ndc_facts), "input_tiers": tiers}
    if conflicts:
        stats["conflicting_ndcs"] = sorted(conflicts)
    return rows, stats


def process(url: str, out_dir: Path, refresh: bool, index: dict[str, Any], live: bool = False) -> None:
    path, sha, fetched_at = fetch(url, out_dir, refresh, index, live)
    rows_file = out_dir / f"{sha}.json"
    if rows_file.exists() and not refresh:
        prev = json.loads(rows_file.read_text())
        reader_name = prev.get("reader")
        if (reader_name in signatures() and prev.get("script_signature") == signatures()[reader_name]
                and is_routed_as_recorded(out_dir, sha, {url})):
            LOG.info("cache hit rows %s (%d rows)", url, len(prev["rows"]))
            index[url] = {"sha256": sha, "fetched_at": fetched_at, "rows": len(prev["rows"]), "layout": prev["layout"],
                          "reader": reader_name, "script_signature": prev["script_signature"]}
            return
    data = path.read_bytes()
    kind = content_kind(data)
    head = document_head(path) if kind == "pdf" else ""
    reader, kwargs = route(url, kind, head)
    if reader is None:
        rows, stats = [], {"layouts": {}, "note": "unsupported content type"}
    elif reader is extract_formulary_json:
        rows, stats = reader(data, **kwargs)
    elif reader is extract_highmark_html:
        rows, stats = reader(data.decode('utf-8'))
    else:
        rows, stats = reader(path, **kwargs)
    layout = ",".join(sorted(stats.get("layouts", {}))) or "none"
    reader_name = reader.__name__ if reader else "none"
    stamp = {"reader": reader_name, "script_signature": signatures()[reader_name]}
    out = {"url": url, "sha256": sha, "fetched_at": fetched_at, **stamp, "layout": layout, "stats": stats, "rows": rows}
    record = {"url": url, "kind": kind, "head": head, "route": route_stamp(url, kind, head)}
    route_file(out_dir, sha).unlink(missing_ok=True)  # a half-written pair must read as stale
    rows_file.write_text(json.dumps(out, indent=0, ensure_ascii=False))
    route_file(out_dir, sha).write_text(json.dumps(record, ensure_ascii=False))
    index[url] = {"sha256": sha, "fetched_at": fetched_at, "rows": len(rows), "layout": layout, **stamp}
    LOG.info("extracted %s: %d rows, layout=%s", url, len(rows), layout)


def main(argv: Optional[list[str]] = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("sources", nargs="*")
    ap.add_argument("--signatures", action="store_true",
                    help="print each reader's current signature, and the rerouted documents in --out-dir, as JSON")
    ap.add_argument("--out-dir", default=DEFAULT_OUT)
    ap.add_argument("--refresh", action="store_true", help="re-extract (and re-read bytes)")
    ap.add_argument("--live", action="store_true", help="fetch the current edition instead of the archived copy")
    ap.add_argument("-v", "--verbose", action="store_true")
    args = ap.parse_args(argv)
    if args.signatures:
        print(json.dumps({**signatures(), "rerouted": rerouted(Path(args.out_dir))}, sort_keys=True))
        return 0
    if not args.sources:
        ap.error("at least one source is required")
    logging.basicConfig(level=logging.DEBUG if args.verbose else logging.INFO, format="%(levelname)s %(message)s")
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    idx_path = out_dir / "index.json"
    index: dict[str, Any] = json.loads(idx_path.read_text()) if idx_path.exists() else {}
    failed = 0
    for src in args.sources:
        try:
            process(src, out_dir, args.refresh, index, args.live)
        except Exception as exc:
            failed += 1
            LOG.error("FAILED %s: %s", src, exc)
        idx_path.write_text(json.dumps(index, indent=1, sort_keys=True))
    print(f"✓ {len(args.sources) - failed} done · ✗ {failed} failed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
