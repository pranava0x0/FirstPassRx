#!/usr/bin/env python3
"""Where a Claude Code session's time and tokens went.

Usage: python3 scripts/session-usage.py <transcript-directory>

The directory holds one `<id>.jsonl` per session, with that session's agents in
`<id>/subagents/*.jsonl` (and `*.meta.json`). Only aggregate numbers are printed:
no message text, commands, agent descriptions, session ids or paths.
"""
from __future__ import annotations

import json
import math
import re
import statistics
import sys
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any, Optional

BASH_CATS = [
    ("wait/sleep/ci-watch", r"\bsleep \d|gh run watch|until |while .*sleep"),
    ("npm test / vitest", r"npm test|npx vitest|vitest run|test:changed|check:push"),
    ("sources replay/extract", r"sources:replay|source_rows\.py|sources:build|sources:check"),
    ("build", r"npm run build|vite build|tsc -b"),
    ("audit/digest scripts", r"audit-cells|review-digest|audit-medication|validate-|apply-|merge-gather|land-state|formulary-files|data:split"),
    ("pdf/python reads", r"python3|fitz|pdfplumber"),
    ("web fetch (curl)", r"\bcurl\b"),
    ("git/gh", r"\bgit \b|\bgh \b"),
]
COMMANDS = {
    "full npm test": r"npm test\b",
    "check:push": r"check:push",
    "test:changed": r"test:changed",
    "single vitest": r"npx vitest|vitest run",
    "sources:replay": r"sources:replay",
    "sleep": r"\bsleep \d|gh run watch",
}
PLUMBING = {"ToolSearch", "SendMessage"}
FILE_TOOLS = {"Read", "Grep", "Glob", "Edit", "Write"}
# Only these tool names are printed as they are; any other name may identify a connector or plugin.
NAMED_TOOLS = {"Agent", "Task", "AskUserQuestion", "Monitor", "Skill", "TaskOutput", "TaskStop",
               "TodoWrite", "WebFetch", "WebSearch", "Workflow"}


@dataclass
class Record:
    t: float
    type: str
    uses: list[tuple[str, str, str]] = field(default_factory=list)  # id, category, bash command
    results: list[str] = field(default_factory=list)
    text: str = ""
    mid: str = ""


@dataclass
class Turn:
    kind: str
    mids: list[str] = field(default_factory=list)
    tools: int = 0


@dataclass
class Scan:
    start: float = 0.0
    span: float = 0.0
    time: Counter = field(default_factory=Counter)
    models: dict[str, Counter] = field(default_factory=dict)
    calls: dict[str, tuple[str, Counter]] = field(default_factory=dict)  # message id -> model, tokens
    first_context: int = 0
    turns: list[Turn] = field(default_factory=list)
    commands: list[tuple[float, str]] = field(default_factory=list)  # duration, bash command
    compactions: int = 0
    api_errors: Counter = field(default_factory=Counter)
    bad_lines: int = 0


def num(value: Any) -> int:
    if isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value):
        return int(value)
    return 0


def obj(value: Any) -> dict:
    return value if isinstance(value, dict) else {}


def timestamp(value: Any) -> Optional[float]:
    if not isinstance(value, str):
        return None
    try:
        when = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return when.timestamp() if 2000 <= when.year < 3000 else None
    except (ValueError, OverflowError, OSError):
        return None


def model_name(value: Any) -> str:
    if isinstance(value, str) and re.fullmatch(r"claude-[a-z0-9.-]{1,40}(\[1m\])?", value):
        return value[len("claude-"):]
    return "other"


def bash_category(command: str) -> str:
    for name, pattern in BASH_CATS:
        if re.search(pattern, command):
            return "Bash: " + name
    return "Bash: other"


def tool_category(name: str, command: str) -> str:
    if name == "Bash":
        return bash_category(command)
    if name.startswith(("mcp__Claude_Browser", "mcp__claude-in-chrome")):
        return "Browser"
    if name.startswith("mcp__ccd") or name in PLUMBING:
        return "session plumbing"
    if name in FILE_TOOLS:
        return "file tools"
    if name in NAMED_TOOLS:
        return name
    return "MCP tools" if name.startswith("mcp__") else "other tool"


def prompt_kind(text: str) -> str:
    if "<task-notification>" in text:
        return "agent finished (task-notification)"
    if "side-sessions-event" in text or "finished a turn" in text:
        return "sub-session note"
    if "cross-session-message" in text:
        return "message from other session"
    if "ci-monitor-event" in text:
        return "CI event"
    if "continued from a previous conversation" in text:
        return "compaction resume"
    if "Stop hook" in text or "hook" in text[:200].lower():
        return "hook"
    return "user typed"


def prompt_text(content: Any) -> str:
    if isinstance(content, str):
        return content[:3000]
    blocks = content if isinstance(content, list) else []
    return "\n".join(str(b.get("text", "")) for b in blocks if obj(b).get("type") == "text")[:3000]


def scan(path: Path) -> Scan:
    """Read one transcript. Raises OSError if it cannot be read; bad lines are counted and skipped."""
    out = Scan()
    records: list[Record] = []
    usage: dict[str, tuple[str, dict]] = {}
    with path.open(encoding="utf-8", errors="replace") as handle:
        for index, line in enumerate(handle):
            if not line.strip():
                continue
            try:
                entry = json.loads(line)
            except (ValueError, RecursionError):
                entry = None
            if not isinstance(entry, dict):
                out.bad_lines += 1
                continue
            if entry.get("compactMetadata") or entry.get("isCompactSummary"):
                out.compactions += 1
            error = entry.get("apiErrorType") or entry.get("apiErrorStatus")
            if error or entry.get("apiError"):
                code = str(error)
                out.api_errors[code if re.fullmatch(r"[a-z_]{1,40}|\d{3}", code) else "other"] += 1
            kind = entry.get("type")
            if kind not in ("user", "assistant"):
                continue
            when = timestamp(entry.get("timestamp"))
            if when is None:
                out.bad_lines += 1
                continue
            message = obj(entry.get("message"))
            content = message.get("content")
            mid = str(message.get("id") or entry.get("uuid") or f"line-{index}")
            record = Record(t=when, type=kind, mid=mid)
            for block in content if isinstance(content, list) else []:
                block = obj(block)
                if block.get("type") == "tool_use":
                    name = str(block.get("name") or "?")
                    raw = obj(block.get("input")).get("command")
                    command = raw if name == "Bash" and isinstance(raw, str) else ""
                    record.uses.append((str(block.get("id")), tool_category(name, command), command))
                elif block.get("type") == "tool_result":
                    record.results.append(str(block.get("tool_use_id")))
            if kind == "user":
                record.text = prompt_text(content)
            elif obj(message.get("usage")):
                # One message is logged once per content block; keep its largest usage.
                previous = usage.get(mid)
                if not previous or num(message["usage"].get("output_tokens")) >= num(previous[1].get("output_tokens")):
                    usage[mid] = (model_name(message.get("model")), message["usage"])
            records.append(record)
    records.sort(key=lambda r: r.t)
    for mid, (model, raw_usage) in usage.items():
        created = obj(raw_usage.get("cache_creation"))
        tokens = Counter(
            calls=1,
            fresh=num(raw_usage.get("input_tokens")),
            out=num(raw_usage.get("output_tokens")),
            read=num(raw_usage.get("cache_read_input_tokens")),
            write5m=num(created.get("ephemeral_5m_input_tokens") if created
                        else raw_usage.get("cache_creation_input_tokens")),
            write1h=num(created.get("ephemeral_1h_input_tokens")),
        )
        out.calls[mid] = (model, tokens)
        out.models.setdefault(model, Counter()).update(tokens)
    walk(records, out)
    return out


def walk(records: list[Record], out: Scan) -> None:
    """Split the time between records, group calls into turns and time each Bash command."""
    if not records:
        return
    out.start = records[0].t
    out.span = records[-1].t - records[0].t
    pending: dict[str, tuple[float, str, str]] = {}
    seen: set[str] = set()
    turn = Turn("?")
    for position, record in enumerate(records):
        if record.type == "user":
            for result in record.results:
                used = pending.pop(result, None)
                if used and used[2]:
                    out.commands.append((record.t - used[0], used[2]))
            if not record.results:
                turn = Turn(prompt_kind(record.text))
                out.turns.append(turn)
        else:
            for use_id, category, command in record.uses:
                pending[use_id] = (record.t, category, command)
                turn.tools += 1
            if record.mid in out.calls and record.mid not in seen:
                if not seen:
                    out.first_context = context(out.calls[record.mid][1])
                seen.add(record.mid)
                turn.mids.append(record.mid)
        if position + 1 == len(records):
            break
        following = records[position + 1]
        gap = following.t - record.t
        if gap <= 0:
            continue
        if following.type == "assistant":
            out.time["model thinking/writing"] += gap
        elif following.results and pending:
            waited = [pending[r][1] for r in following.results if r in pending]
            out.time[waited[0] if waited else next(iter(pending.values()))[1]] += gap
        else:
            out.time["idle until: " + prompt_kind(following.text)] += gap


def context(tokens: Counter) -> int:
    return tokens["fresh"] + tokens["read"] + tokens["write5m"] + tokens["write1h"]


def units(tokens: Counter) -> float:
    """Input-token equivalents, with the same weights for every model."""
    return (tokens["fresh"] + 1.25 * tokens["write5m"] + 2 * tokens["write1h"]
            + 0.1 * tokens["read"] + 5 * tokens["out"])


def hm(seconds: float) -> str:
    return f"{seconds / 3600:.1f}h" if seconds >= 3600 else f"{seconds / 60:.1f}m"


def millions(count: float) -> str:
    return f"{count / 1e6:.1f}M"


def token_line(tokens: Counter) -> str:
    return (f"calls {tokens['calls']}, avg context {context(tokens) / max(1, tokens['calls']) / 1000:.0f}K, "
            f"cache-read {millions(tokens['read'])}, cache-write {millions(tokens['write5m'] + tokens['write1h'])}, "
            f"fresh-in {millions(tokens['fresh'])}, out {millions(tokens['out'])}, units {millions(units(tokens))}")


def command_lines(who: str, commands: list[tuple[float, str]]) -> list[str]:
    lines = []
    for label, pattern in COMMANDS.items():
        durations = [d for d, command in commands if re.search(pattern, command)]
        if durations:
            lines.append(f"  {who:<8} {label:<15} runs {len(durations):>3}  total {hm(sum(durations))}  "
                         f"median {hm(statistics.median(durations))}  max {hm(max(durations))}")
    return lines


def agent_kind(meta_path: Path) -> str:
    """Classify an agent by its description, which is never printed."""
    try:
        meta = obj(json.loads(meta_path.read_text(encoding="utf-8", errors="replace")))
    except (OSError, ValueError, RecursionError):
        meta = {}
    description = str(meta.get("description", "")).lower()
    if re.search(r"review|check|verify|audit|fact", description):
        return "review/check"
    if re.search(r"gather|batch|haiku|extract|read |re-read|research|find|search|law|statute", description):
        return "gather/research"
    return "build/fix/other"


def session_report(session: Scan, agents: list[tuple[str, Scan]]) -> list[str]:
    lines = [f"span {hm(session.span)}, compaction markers {session.compactions}, "
             f"api errors {dict(session.api_errors)}, unreadable lines {session.bad_lines}"]
    total = sum(session.time.values()) or 1
    lines.append("Time by activity:")
    lines += [f"  {hm(v):>6} {100 * v / total:5.1f}%  {k}" for k, v in session.time.most_common(18)]
    lines.append("Tokens by model:")
    lines += [f"  {model}: {token_line(t)}"
              for model, t in sorted(session.models.items(), key=lambda kv: -units(kv[1]))]

    by_trigger: dict[str, list[Turn]] = defaultdict(list)
    for turn in session.turns:
        by_trigger[turn.kind].append(turn)
    lines.append("Turns by trigger:")
    for kind, turns in sorted(by_trigger.items(), key=lambda kv: -len(kv[1])):
        used = [session.calls[mid][1] for turn in turns for mid in turn.mids]
        line = (f"  {kind}: {len(turns)} turns, {len(used)} calls, "
                f"input {millions(sum(map(context, used)))}, out {sum(t['out'] for t in used) / 1000:.0f}K")
        if kind in ("sub-session note", "agent finished (task-notification)"):
            relays = [turn for turn in turns if not turn.tools]
            cost = sum(context(session.calls[mid][1]) for turn in relays for mid in turn.mids)
            line += f", {len(relays)} with no tool call ({millions(cost)} input)"
        lines.append(line)

    lines.append("Commands:")
    lines += command_lines("session", session.commands)
    lines += command_lines("agents", [c for _, agent in agents for c in agent.commands])
    sleeps: Counter = Counter()
    for duration, command in session.commands:
        if re.search(COMMANDS["sleep"], command):
            key = ("gh run watch" if "gh run watch" in command
                   else "before a review/CI poll" if re.search(r"gh (pr|api)", command) else "other")
            sleeps[key] += duration
    if sleeps:
        lines.append("  session sleeps: " + ", ".join(f"{k} {hm(v)}" for k, v in sleeps.most_common()))

    lines.append(f"Agents: {len(agents)}")
    groups: dict[tuple[str, str], list[Scan]] = defaultdict(list)
    for kind, agent in agents:
        main_model = max(agent.models, key=lambda m: agent.models[m]["calls"], default="other")
        groups[(main_model, kind)].append(agent)
    for (model, kind), members in sorted(groups.items()):
        tokens: Counter = Counter()
        spent: Counter = Counter()
        for agent in members:
            spent.update(agent.time)
            for model_tokens in agent.models.values():
                tokens.update(model_tokens)
        called = [a for a in members if a.calls]
        lines.append(f"  {model} {kind}: n={len(members)}, agent-time {hm(sum(a.span for a in members))}, "
                     f"{token_line(tokens)}")
        if called:
            lines.append(f"    median first-call context "
                         f"{statistics.median(a.first_context for a in called) / 1000:.0f}K, "
                         f"median calls {statistics.median(len(a.calls) for a in called):.0f}")
        lines.append("    time: " + ", ".join(f"{k} {hm(v)}" for k, v in spent.most_common(5)))
    return lines


def try_scan(path: Path) -> Optional[Scan]:
    try:
        return scan(path)
    except OSError:
        return None


def main(argv: list[str]) -> int:
    if len(argv) != 1:
        print("usage: session-usage.py <transcript-directory>", file=sys.stderr)
        return 2
    root = Path(argv[0])
    try:
        paths = sorted(root.glob("*.jsonl")) if root.is_dir() else []
    except OSError:
        paths = []
    if not paths:
        print("no transcripts: expected a directory holding *.jsonl files", file=sys.stderr)
        return 1
    skipped = 0
    sessions: list[tuple[Scan, list[tuple[str, Scan]]]] = []
    for path in paths:
        session = try_scan(path)
        if session is None:
            skipped += 1
            continue
        agents: list[tuple[str, Scan]] = []
        for agent_path in sorted((root / path.stem / "subagents").glob("*.jsonl")):
            agent = try_scan(agent_path)
            if agent is None:
                skipped += 1
                continue
            agents.append((agent_kind(agent_path.with_suffix(".meta.json")), agent))
        sessions.append((session, agents))
    for number, (session, agents) in enumerate(sorted(sessions, key=lambda s: s[0].start), 1):
        print(f"\n==== session {number}")
        print("\n".join(session_report(session, agents)))
    if skipped:
        print(f"\nskipped {skipped} unreadable transcript(s)", file=sys.stderr)
    return 0 if sessions else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
