"""scripts/session-usage.py over a synthetic transcript directory."""
from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from typing import Any

SCRIPT = Path(__file__).resolve().parents[1] / "session-usage.py"


def entry(kind: str, second: int, content: Any, **message: Any) -> str:
    return json.dumps({"type": kind, "timestamp": f"2026-01-01T00:{second // 60:02d}:{second % 60:02d}.000Z",
                       "message": {"content": content, **message}})


def transcript() -> list[str]:
    usage = {"input_tokens": 1000, "output_tokens": 200, "cache_read_input_tokens": 99000}
    bash = {"type": "tool_use", "id": "t1", "name": "Bash", "input": {"command": "npm test # SECRETCOMMAND"}}
    return [
        entry("user", 0, "SECRETPROMPT please"),
        entry("assistant", 10, [bash], id="m1", model="claude-test-1", usage=usage),
        entry("user", 100, [{"type": "tool_result", "tool_use_id": "t1", "content": "SECRETRESULT"}]),
        entry("assistant", 110, [{"type": "text", "text": "SECRETREPLY"}], id="m2", model="claude-test-1",
              usage=usage),
    ]


def run(*args: str) -> subprocess.CompletedProcess:
    return subprocess.run([sys.executable, str(SCRIPT), *args], capture_output=True, text=True, timeout=30)


class SessionUsageTest(unittest.TestCase):
    def setUp(self) -> None:
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)

    def test_aggregates_without_text_ids_or_paths(self) -> None:
        (self.root / "secretsession.jsonl").write_text("\n".join(transcript()))
        agents = self.root / "secretsession" / "subagents"
        agents.mkdir(parents=True)
        (agents / "agent-secretagent.jsonl").write_text("\n".join(transcript()))
        (agents / "agent-secretagent.meta.json").write_text(json.dumps({"description": "Review SECRETDESC"}))

        result = run(str(self.root))

        self.assertEqual(result.returncode, 0, result.stderr)
        for expected in ("span 1.8m", "1.5m  81.8%  Bash: npm test / vitest",
                         "test-1: calls 2, avg context 100K", "user typed: 1 turns, 2 calls",
                         "session  full npm test   runs   1  total 1.5m", "agents   full npm test",
                         "test-1 review/check: n=1", "median first-call context 100K, median calls 2"):
            self.assertIn(expected, result.stdout)
        output = (result.stdout + result.stderr).lower()
        self.assertNotIn("secret", output)
        self.assertNotIn(str(self.root).lower(), output)

    def test_bad_input_is_skipped_not_fatal(self) -> None:
        bad = ["not json", "[1, 2]", "7",
               json.dumps({"type": "assistant", "timestamp": "yesterday"}),
               entry("assistant", 120, "text", id="m3", usage={"output_tokens": "many"}),
               entry("assistant", 121, [None, {"type": "tool_use", "id": {}, "input": "x"}], usage=[1])]
        (self.root / "a.jsonl").write_text("\n".join(transcript() + bad))
        (self.root / "empty.jsonl").write_text("")
        (self.root / "folder.jsonl").mkdir()  # opening it raises OSError
        agents = self.root / "a" / "subagents"
        agents.mkdir(parents=True)
        (agents / "agent-x.jsonl").write_bytes(b"\xff\xfe\x00")
        (agents / "agent-x.meta.json").write_text("[")

        result = run(str(self.root))

        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("unreadable lines 4", result.stdout)
        self.assertIn("skipped 1 unreadable transcript", result.stderr)

    def test_missing_directory(self) -> None:
        result = run(str(self.root / "nowhere"))
        self.assertEqual(result.returncode, 1)
        self.assertNotIn("Traceback", result.stderr)
        self.assertNotIn(str(self.root), result.stderr)


if __name__ == "__main__":
    unittest.main()
