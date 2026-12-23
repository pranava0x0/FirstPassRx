#!/usr/bin/env bash
# seed.sh — copy the base docs into a project.
#
# The .cbp layout (the default): the core rules in the project's AGENTS.md between
# markers, the checkers in .cbp/tools/, and the companions fetched into .cbp/ lazily.
#   ~/Projects/coding-best-practices/seed.sh ~/Projects/new-project      # same as --cbp
#   .cbp/seed.sh --fetch DESIGN.md        # inside a project: fetch one companion when its trigger fires
#   .cbp/seed.sh --check                  # report drift of the core block and fetched companions
#   .cbp/seed.sh --update                 # rewrite the core block, refresh fetched companions
#
# Whole-set copies (older layouts):
#   ~/Projects/coding-best-practices/seed.sh --all ~/Projects/new-project
#   ~/Projects/coding-best-practices/seed.sh --into base-files ~/Projects/existing
#   ~/Projects/coding-best-practices/seed.sh --check ~/Projects/existing
#
# Modes:
#   --cbp          (default) write the core (this repo's AGENTS.md) into TARGET/AGENTS.md
#                  between <!-- cbp:base-start --> and <!-- cbp:base-end -->, keep every
#                  project line outside the markers, and create TARGET/.cbp/ with
#                  manifest.txt, a copy of this script, and the checkers the core tells the
#                  agent to run (.cbp/tools/slop_writing.py and the rest of CHECKERS). No
#                  companion is copied until --fetch asks for it. Codex reads only the root
#                  AGENTS.md, which is why the core lives there.
#   --fetch DOC    copy one manifest doc into TARGET/.cbp/
#   --update       --cbp over an existing .cbp/, then refresh every companion already fetched
#   --all          copy every manifest doc into the target root (the older layout)
#   --into DIR     copy every manifest doc into TARGET/DIR instead, and gitignore that DIR
#   --check        no writes; report same / diverged / missing per file, and exit 1 when
#                  any file is not the same. With a .cbp/ folder it checks the core block,
#                  the checkers and each fetched companion. Project rules sit outside the
#                  markers and outside .cbp/, so a diverged file there means upstream moved.
#                  It also runs .cbp/tools/instruction_budget.py: exit 1 when CLAUDE.md plus
#                  its @ imports is over 20 KB, because every request and subagent re-reads it.
#   --migrate      plan moving an old whole-file seed to this layout: which lines of the
#                  project's CLAUDE.md/AGENTS.md are project rules (local checkout only).
#                  Add --apply to write; originals are copied to .cbp/legacy/ first.
#   --force        overwrite existing files in the whole-set modes (default: skip)
#   --list         print the manifest and exit
#
# Where docs come from, first that works: the checkout this script sits in; $CBP_HOME
# (default ~/Projects/coding-best-practices); `gh api` on $CBP_REPO at $CBP_REF (the repo
# is private, so this is the path off this machine); unauthenticated raw GitHub.
#
# Exit codes: 0 = did something (or --check found no drift); 1 = nothing to do, drift,
# or a real failure; 2 = usage error. Doing nothing is not success.
set -euo pipefail

CBP_REPO="${CBP_REPO:-pranava0x0/coding-best-practices}"
CBP_REF="${CBP_REF:-main}"
CBP_HOME="${CBP_HOME:-$HOME/Projects/coding-best-practices}"
RAW_BASE="${CBP_REPO_RAW:-https://raw.githubusercontent.com/$CBP_REPO/$CBP_REF}"
START='<!-- cbp:base-start -->'
END='<!-- cbp:base-end -->'
CODEX_CAP=32768
# The files the core's Slop line runs, kept equal to VENDOR_FILES in tools/vendor_checkers.py
# (tools/test_seed.py asserts it).
CHECKERS="tools/slop_writing.py tools/slop_review.py tools/slop_design.py tools/instruction_budget.py tells/writing.jsonl"

MODE="cbp"
FORCE=0
INTO=""
TARGET=""
DOC=""
APPLY=0

while [ $# -gt 0 ]; do
  case "$1" in
    --into)   INTO="${2:?--into needs a directory name}"; shift 2 ;;
    --all)    MODE="copy"; shift ;;
    --check)  MODE="check"; shift ;;
    --force)  FORCE=1; shift ;;
    --list)   MODE="list"; shift ;;
    --cbp)    MODE="cbp"; shift ;;
    --update) MODE="update"; shift ;;
    --fetch)  MODE="fetch"; DOC="${2:?--fetch needs a doc name, e.g. DESIGN.md}"; shift 2 ;;
    --migrate) MODE="migrate"; shift ;;
    --apply)  APPLY=1; shift ;;
    -h|--help) grep '^#' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    -*) echo "seed.sh: unknown flag $1" >&2; exit 2 ;;
    *)  TARGET="$1"; shift ;;
  esac
done

[ -n "$INTO" ] && [ "$MODE" = cbp ] && MODE="copy"   # --into is a whole-set copy

SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd || true)"
# Run from inside a project's .cbp/, the target is the project and the source is remote.
IN_CBP=0
if [ -n "$SRC_DIR" ] && [ "$(basename "$SRC_DIR")" = ".cbp" ] && [ -f "$SRC_DIR/manifest.txt" ]; then
  IN_CBP=1
  TARGET="${TARGET:-$(dirname "$SRC_DIR")}"
fi

SOURCE=""   # local:DIR, gh, or raw
if [ "$IN_CBP" = 0 ] && [ -n "$SRC_DIR" ] && [ -f "$SRC_DIR/seed-manifest.txt" ]; then
  SOURCE="local:$SRC_DIR"
elif [ -f "$CBP_HOME/seed-manifest.txt" ]; then
  SOURCE="local:$CBP_HOME"
elif command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
  SOURCE="gh"
else
  SOURCE="raw"
fi

budget() {  # $1 = project; the startup-load size gate. Returns 1 when over budget.
  local tool=""
  if [ -f "$TARGET/.cbp/tools/instruction_budget.py" ]; then tool="$TARGET/.cbp/tools/instruction_budget.py"
  elif [ "${SOURCE%%:*}" = local ]; then tool="${SOURCE#local:}/tools/instruction_budget.py"; fi
  [ -n "$tool" ] && [ -f "$tool" ] || { echo "skip      instruction budget (no instruction_budget.py available)"; return 0; }
  python3 "$tool" "$1"
}

if [ "$MODE" = "migrate" ]; then
  [ "${SOURCE%%:*}" = local ] || { echo "seed.sh: --migrate needs a local checkout of $CBP_REPO (at $CBP_HOME)" >&2; exit 2; }
  [ -n "$TARGET" ] && [ -d "$TARGET" ] || { echo "seed.sh: --migrate needs a project directory" >&2; exit 2; }
  if [ "$APPLY" = 1 ]; then
    python3 "${SOURCE#local:}/tools/instruction_budget.py" --migrate "$TARGET" --apply
  else
    python3 "${SOURCE#local:}/tools/instruction_budget.py" --migrate "$TARGET"
  fi
  exit $?
fi

get() {  # $1 = path in the base repo, $2 = destination file. Fails loud.
  # Writes a sibling .part file and renames it on success, so a failed or partial
  # download leaves the last good copy of $2 in place.
  local part="$2.part.$$"
  case "$SOURCE" in
    local:*) cp "${SOURCE#local:}/$1" "$part" ;;
    gh)  gh api "repos/$CBP_REPO/contents/$1?ref=$CBP_REF" -H "Accept: application/vnd.github.raw" > "$part" ;;
    raw) curl -fsSL "$RAW_BASE/$1" -o "$part" ;;
  esac || { echo "seed.sh: could not read $1 from $SOURCE" >&2; rm -f "$part"; return 1; }
  mv "$part" "$2"
}

source_desc() {
  case "$SOURCE" in
    local:*) echo "${SOURCE#local:}" ;;
    gh) echo "gh:$CBP_REPO@$CBP_REF" ;;
    raw) echo "$RAW_BASE" ;;
  esac
}

TMPD="$(mktemp -d)"
trap 'rm -rf "$TMPD"' EXIT
get seed-manifest.txt "$TMPD/manifest" || exit 1
MANIFEST="$(grep -v '^#' "$TMPD/manifest" | sed '/^[[:space:]]*$/d')"

if [ "$MODE" = "list" ]; then
  printf '%s\n' "$MANIFEST"
  exit 0
fi

TARGET="${TARGET:-.}"
[ -d "$TARGET" ] || { echo "seed.sh: target '$TARGET' is not a directory" >&2; exit 2; }
CBP="$TARGET/.cbp"

# The core as it sits in a project: links to a companion point into .cbp/.
core_block() {  # writes the marked block to stdout
  get AGENTS.md "$TMPD/core" || return 1
  local expr=""
  for d in $MANIFEST; do
    case "$d" in AGENTS.md|CLAUDE.md) continue ;; esac   # those two are the project's own
    expr="$expr -e s#](${d})#](.cbp/${d})#g"
  done
  expr="$expr -e s#\`tools/slop_#\`.cbp/tools/slop_#g"
  printf '%s\n' "$START"
  # shellcheck disable=SC2086
  sed $expr "$TMPD/core"
  printf '%s\n' "$END"
}

project_lines() {  # $1 = AGENTS.md; prints every line outside the markers
  awk -v s="$START" -v e="$END" '$0==s{skip=1;next} $0==e{skip=0;next} !skip' "$1"
}

has_block() { grep -qxF "$START" "$1" 2>/dev/null && grep -qxF "$END" "$1"; }

# Exactly one start marker before exactly one end marker, or no markers at all. Anything
# else (reversed, repeated, unmatched) would make project_lines drop project rules.
check_markers() {  # $1 = AGENTS.md; exits 2 on a malformed block, before anything is written
  [ -f "$1" ] || return 0
  local bad
  bad=$(awk -v s="$START" -v e="$END" '
    $0==s{ns++; if (!ps) ps=NR} $0==e{ne++; if (!pe) pe=NR}
    END{ if (ns+ne==0) exit; if (ns!=1 || ne!=1) print ns" start and "ne" end markers"; else if (ps>pe) print "the end marker comes before the start marker" }' "$1")
  if [ -n "$bad" ]; then
    echo "seed.sh: $1 has $bad; fix it to one ordered $START ... $END pair (or none) and rerun" >&2
    exit 2
  fi
}

STAGE="$TMPD/stage"

# Download everything before touching the project, so a failed fetch changes nothing.
stage_cbp() {
  check_markers "$TARGET/AGENTS.md"
  core_block > "$TMPD/block" || exit 1
  mkdir -p "$STAGE"
  get seed.sh "$STAGE/seed.sh" || exit 1
  for f in $CHECKERS; do
    mkdir -p "$STAGE/$(dirname "$f")"; get "$f" "$STAGE/$f" || exit 1
  done
}

write_cbp() {  # after stage_cbp: only renames and local writes from here
  local agents="$TARGET/AGENTS.md"
  if [ -f "$agents" ] && has_block "$agents"; then
    { cat "$TMPD/block"; echo; project_lines "$agents" | awk 'NF||seen{seen=1;print}'; } > "$TMPD/agents"
  elif [ -f "$agents" ]; then
    { cat "$TMPD/block"; echo; cat "$agents"; } > "$TMPD/agents"
  else
    { cat "$TMPD/block"; echo; echo "# Project rules"; echo; echo "Rules for this project only go below. They win over the block above on conflict."; } > "$TMPD/agents"
  fi
  mv "$TMPD/agents" "$agents"
  echo "wrote     AGENTS.md core block <- $(source_desc)"
  mkdir -p "$CBP"
  { echo "# Docs from $CBP_REPO. Fetch one with: .cbp/seed.sh --fetch NAME.md"
    echo "# source: $(source_desc)"
    printf '%s\n' "$MANIFEST"; } > "$CBP/manifest.txt"
  mv "$STAGE/seed.sh" "$CBP/seed.sh"; chmod +x "$CBP/seed.sh"
  echo "wrote     .cbp/manifest.txt, .cbp/seed.sh"
  for f in $CHECKERS; do
    mkdir -p "$CBP/$(dirname "$f")"; mv "$STAGE/$f" "$CBP/$f"
  done
  echo "wrote     .cbp/{$(echo $CHECKERS | tr ' ' ',')}"
  local claude="$TARGET/CLAUDE.md"
  if [ ! -f "$claude" ]; then
    echo "@AGENTS.md" > "$claude"; echo "wrote     CLAUDE.md (@AGENTS.md)"
  elif ! grep -qxF "@AGENTS.md" "$claude"; then
    echo "note: add the line '@AGENTS.md' to CLAUDE.md; Claude Code follows @ imports, not links."
  fi
  local size; size=$(wc -c < "$agents" | tr -d ' ')
  [ "$size" -le "$CODEX_CAP" ] || echo "warn: AGENTS.md is $size B, past Codex's default project_doc_max_bytes ($CODEX_CAP). Move project rules to a project companion, or raise it in the Codex config." >&2
}

in_manifest() { printf '%s\n' "$MANIFEST" | grep -qxF "$1"; }

# Companions in .cbp/ that upstream no longer ships. Iterating only the manifest would
# leave one in place, still loaded, with --check passing.
dropped_companions() {
  local f d
  for f in "$CBP"/*.md; do
    [ -f "$f" ] || continue
    d=$(basename "$f")
    case "$d" in AGENTS.md|CLAUDE.md) continue ;; esac   # reported as strays instead
    in_manifest "$d" || echo "$d"
  done
}

# A companion as it sits in .cbp/: its links to the core point up to the project root,
# where the core lives. Links between companions stay as they are, since they share .cbp/.
get_companion() {  # $1 = doc, $2 = destination
  get "$1" "$TMPD/raw" || return 1
  sed -e 's#](AGENTS\.md#](../AGENTS.md#g' -e 's#](CLAUDE\.md#](../CLAUDE.md#g' "$TMPD/raw" > "$2.part.$$"
  mv "$2.part.$$" "$2"
}

case "$MODE" in
  cbp)
    stage_cbp; write_cbp; exit 0 ;;
  fetch)
    case "$DOC" in AGENTS.md|CLAUDE.md)
      echo "seed.sh: $DOC is the core, kept in the project root; --update refreshes it" >&2; exit 2 ;;
    esac
    in_manifest "$DOC" || { echo "seed.sh: $DOC is not in the manifest:" >&2; printf '  %s\n' $MANIFEST >&2; exit 2; }
    [ -d "$CBP" ] || { echo "seed.sh: $CBP does not exist; run seed.sh --cbp first" >&2; exit 2; }
    get_companion "$DOC" "$CBP/$DOC" || exit 1
    echo "fetched   .cbp/$DOC <- $(source_desc)"; exit 0 ;;
  update)
    [ -d "$CBP" ] || { echo "seed.sh: $CBP does not exist; run seed.sh --cbp first" >&2; exit 2; }
    # Stage the fetched companions with the rest, so a failed download leaves the whole
    # project at its old revision instead of half updated.
    stage_cbp
    mkdir -p "$STAGE/companions"
    for d in $MANIFEST; do
      [ -f "$CBP/$d" ] || continue
      case "$d" in AGENTS.md|CLAUDE.md) continue ;; esac
      get_companion "$d" "$STAGE/companions/$d" || exit 1
    done
    write_cbp
    n=0
    for f in "$STAGE/companions"/*.md; do
      [ -f "$f" ] || continue
      d=$(basename "$f"); mv "$f" "$CBP/$d"; echo "refreshed .cbp/$d"; n=$((n+1))
    done
    for d in $(dropped_companions); do
      rm "$CBP/$d"; echo "removed   .cbp/$d (no longer in the upstream manifest)"
    done
    echo "updated the core block and $n fetched companions"; exit 0 ;;
esac

if [ "$MODE" = "check" ] && [ -d "$CBP" ]; then
  agents="$TARGET/AGENTS.md"; drift=0
  if [ ! -f "$agents" ]; then echo "missing   AGENTS.md"; drift=1
  elif check_markers "$agents"; ! has_block "$agents"; then echo "legacy    AGENTS.md (no cbp markers; seed.sh --cbp adds them)"; drift=1
  else
    core_block > "$TMPD/want" || exit 1
    awk -v s="$START" -v e="$END" '$0==s{on=1} on{print} $0==e{on=0}' "$agents" > "$TMPD/have"
    if cmp -s "$TMPD/want" "$TMPD/have"; then v=same; else v=diverged; drift=1; fi
    echo "$v$(printf '%*s' $((10-${#v})) '')AGENTS.md core block, $(project_lines "$agents" | grep -c . || true) project lines kept"
  fi
  for f in $CHECKERS; do
    if [ ! -f "$CBP/$f" ]; then echo "missing   .cbp/$f"; drift=1; continue; fi
    get "$f" "$TMPD/c" || exit 1
    if cmp -s "$TMPD/c" "$CBP/$f"; then echo "same      .cbp/$f"; else echo "diverged  .cbp/$f"; drift=1; fi
  done
  fetched=0; unfetched=0
  for d in $MANIFEST; do
    case "$d" in AGENTS.md|CLAUDE.md)   # the core lives in the root; a copy here is a stray
      [ -f "$CBP/$d" ] && { echo "stray     .cbp/$d (the core lives in the project root; delete it)"; drift=1; }
      continue ;;
    esac
    if [ -f "$CBP/$d" ]; then
      get_companion "$d" "$TMPD/c" || exit 1
      if cmp -s "$TMPD/c" "$CBP/$d"; then echo "same      .cbp/$d"; else echo "diverged  .cbp/$d"; drift=1; fi
      fetched=$((fetched+1))
    else unfetched=$((unfetched+1)); fi
  done
  for d in $(dropped_companions); do
    echo "dropped   .cbp/$d (no longer in the upstream manifest; --update removes it)"; drift=1
  done
  echo "checked against $(source_desc): $fetched companions fetched, $unfetched not fetched yet"
  [ "$drift" = 0 ] || echo "drift: run .cbp/seed.sh --update to take upstream" >&2
  over=0; budget "$TARGET" || over=1
  [ "$over" = 0 ] || echo "budget: the files loaded at startup are over budget; move rarely-needed sections to a file read on demand" >&2
  [ "$drift" = 0 ] && [ "$over" = 0 ] && exit 0 || exit 1
fi

DEST="$TARGET"
[ -n "$INTO" ] && DEST="$TARGET/$INTO"

copied=0; skipped=0; same=0; diverged=0; missing=0
# Check mode writes nothing, so only copy mode creates the destination.
[ "$MODE" = check ] || mkdir -p "$DEST"

for doc in $MANIFEST; do
  dst="$DEST/$doc"
  case "$MODE" in
    check)
      if [ ! -f "$dst" ]; then
        echo "missing   $doc"; missing=$((missing+1))
      else
        get "$doc" "$TMPD/c" || exit 1
        if cmp -s "$TMPD/c" "$dst"; then
          echo "same      $doc"; same=$((same+1))
        else
          echo "diverged  $doc  ($(wc -l < "$TMPD/c" | tr -d ' ') base lines vs $(wc -l < "$dst" | tr -d ' ') local)"
          diverged=$((diverged+1))
        fi
      fi
      ;;
    copy)
      if [ -f "$dst" ] && [ "$FORCE" != 1 ]; then
        echo "skip      $doc (exists; --force to overwrite)"; skipped=$((skipped+1))
      else
        get "$doc" "$dst" || exit 1
        echo "copied    $doc  <- $(source_desc)"; copied=$((copied+1))
      fi
      ;;
  esac
done

if [ "$MODE" = "check" ]; then
  echo "checked $((same+diverged+missing)) docs: $same same, $diverged diverged, $missing missing"
  if [ $((diverged+missing)) -eq 0 ]; then exit 0; else exit 1; fi
fi

if [ -n "$INTO" ]; then
  gi="$TARGET/.gitignore"
  if ! grep -qxF "$INTO/" "$gi" 2>/dev/null; then
    printf '%s/\n' "$INTO" >> "$gi"
    echo "gitignored $INTO/ in $gi"
  fi
  echo "note: add the line '@$INTO/AGENTS.md' to the project's CLAUDE.md; Claude Code follows @ imports, not links."
fi

echo "seeded $copied docs into $DEST ($skipped skipped)"
if [ "$copied" -eq 0 ]; then
  echo "seed.sh: nothing was copied — that is a no-op, not a success" >&2
  exit 1
fi
