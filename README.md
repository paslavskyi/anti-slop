# anti-slop

Claude Code plugin that minimizes AI-generated code slop — the kind of code that
passes tests today and quietly becomes a liability: verbosity, god files,
fallback-on-fallback, "works-today" decisions, scattered concepts.

Based on the failure modes described in Mike Mason's
[*The Code You're Not Reading*](https://mikemason.ca/writing/ai-slop-code-april-2026/)
and the SlopCodeBench paper, with ideas borrowed from Sentry's `deslop` and
oh-my-claudecode's `ai-slop-cleaner`.

## Install

```
/plugin marketplace add paslavskyi/anti-slop
/plugin install anti-slop@anti-slop-marketplace
```

## What you get

### `deslop` — writer-side cleanup (+ automatic nudge)

Bounded, behavior-preserving cleanup of the current diff. Three tiers:

- **Tier A — delete silently:** narration comments, dead code, redundant defensive
  checks on trusted paths, type escapes (`any`, `@ts-ignore`), fallback branches,
  one-use helpers, style drift, session residue (TODO/debug prints).
- **Tier B — fix, report each (latent bugs):** enum-by-ordinal serialization,
  inconsistent return shapes, swallowed errors, honor-system gates, symptom patches.
- **Tier C — propose, never auto-apply:** god-file growth, missing system metaphor,
  a "second way" of doing something the codebase already does.

Discipline: deletion-first, grep-before-delete, no new abstractions during cleanup,
the diff must get smaller, verify with tests after each tier.

**Stop hook:** after a turn that modified ≥ 30 lines of code (or added a code file),
the plugin nudges Claude once per distinct diff state to run `deslop` before
finishing. No configuration needed; it stays silent on clean/unchanged trees and
never fires twice for the same state.

### `domain-review` — reviewer-side, domain-level

Reviews the **domain around a change**, not just the diff: reads the changed
module plus its imports/importers (capped), hunts domain smells (scattered
concept, missing system metaphor, parallel hierarchies, leaky boundaries…), and
names the concrete abstraction for each finding.

- **Ratchet rule:** *blocking* = only what the PR introduces or extends;
  everything pre-existing is a *follow-up* (tech debt), never a merge blocker.
- **Cached findings:** stable `DR-` ids in a disposable local cache
  (`<repo>/.claude/domain-review/`, auto git-excluded). Repeat runs mark findings
  `SEEN`/`KNOWN`/`RESOLVED` instead of re-analysing them.
- **Tracker adapter:** on first use it asks where to track follow-ups (repo file,
  issue tracker via MCP, manual). Push-only, upserts by `DR-id`, always asks
  before creating anything. Config is local per user (git-excluded) by design.

Read-only: it produces a report, never edits code.

### `drilling-design-problems` — responder-side root-cause discipline

When a bug report or review finding arrives, never solve it as stated: restate
concrete + abstract, drill "why" 3–5 levels to a real constraint, name the
pattern (silent fallback, contract drift, atomicity boundary…), survey what the
codebase already has, question premises, walk the time dimension, then fix by
**elimination > delegation > construction**. This is the antidote to the core
slop move — the symptom patch (`--force` flags, "best-effort" fallbacks, TODO
comments) that documents a bug instead of fixing it.

Pairs well with the superpowers plugin: use its systematic-debugging skill when
a finding turns into an actual runtime bug hunt.

## Requirements

- **Node.js ≥ 18** on PATH — used by the Stop hook and the `domain-review` ledger
  tool. Without Node the hook silently does nothing and `domain-review` falls back
  to manual scoping.
- Git repositories get the full experience (diff scoping, cache auto-exclude via
  `.git/info/exclude`); non-git folders still work with explicit file lists.

## Troubleshooting

- **Hook never fires** — check `node -v` works in a fresh shell; the hook is a
  silent no-op without Node. Also note it only fires when ≥ 30 code lines changed
  (or a new code file appeared) since the last commit, and only once per state.
- **Hook fires on a long-dirty tree** — expected once; it will not repeat until
  the diff changes.
- **`domain-review` re-reports something you already tracked** — tell Claude
  "ack DR-xxxxxxxx as <ticket>"; the ref is stored in the local cache and the
  finding collapses to one line in future reports.

## License

MIT
