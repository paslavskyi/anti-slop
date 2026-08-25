---
name: domain-review
description: Use when reviewing a PR, branch, or change set and the reviewer should judge the surrounding domain, not just the diff — architecture drift, scattered concepts, smelly abstractions, tech debt. Also when the user says "domain review", "architecture review", "ревʼю домену", "що тут погано пахне". Read-only; produces a report, never edits code.
---

# Domain Review

Review the **domain around a change**, not the change alone. Separate what the
PR must fix from what belongs in the tech-debt tracker. Remember findings in a
disposable local cache so the same analysis is not repeated every run.

**Core rules**
- **Read-only.** Output is a report. Code changes go through `deslop` or a separate PR.
- **Ratchet, not severity.** A finding is *blocking* only if the PR **introduces or
  extends** it. Everything pre-existing is a *follow-up*, even if the PR touches it.
- **Scan first, cache second.** Never read the cache before your own scan — it is a
  dedup/marker source, not a hint list.
- **Never prescribe slop.** Don't demand try/catch, null checks, retries, or
  "robustness" on trusted paths — that is the disease, not the cure (see
  deslop `patterns.md` A3/A4).

**Tool:** `node "${CLAUDE_PLUGIN_ROOT}/skills/domain-review/ledger.mjs" <cmd> <repo>` — see header
of the file for commands. State lives in `<repo>/.claude/domain-review/`
(auto git-excluded, disposable).

## Process

1. **Scope.** `ledger.mjs scope <repo> [--base <ref>]` → `changed`, `domain`
   (same module + imports/importers depth 1, capped), `truncated`,
   `excluded_neighbour_modules`. Read every `domain` file in full. Do not read
   beyond it; list what was left out in the report.
2. **Diff pass.** Review `changed` against deslop `patterns.md` (Tier A/B/C) and
   for correctness. Note which findings the PR *introduces/extends*.
3. **Domain pass.** Read the domain as a whole and apply [smells.md](smells.md).
   For every smell, name the **concrete abstraction** that would absorb it
   (type/method/module name + which call sites it replaces). No abstraction
   name = not a finding yet.
4. **Classify.** `blocking` = introduced/extended by the PR. `follow-up` = everything else.
   **An "extended" smell is split in two findings:** blocking = the PR's increment
   only ("don't add the 4th copy — reuse `X` or extract one helper from the copy you
   touched"); follow-up = consolidating the pre-existing copies into the named
   abstraction. Structural changes (new model, module split, moving boundaries)
   are **always** follow-up unless the PR itself is that refactor.
5. **Reconcile.** Write findings to JSON (`kind, summary, anchors[{file,symbol}],
   proposal, scope`) and run `ledger.mjs reconcile <repo> < findings.json`.
   Markers: `NEW` / `SEEN xN` / `CHANGED` (re-verify this one) / `KNOWN` (not
   re-analysed, still present) / `RESOLVED`.
   **Full re-analysis override:** if `KNOWN` items exist but the domain changed
   > 30% of lines since their `first_seen` (`git diff --stat <date>`), re-analyse them.
6. **Report** in the shape below.
7. **Adapter.** Run `ledger.mjs config <repo>`. If no config: after the report ask
   once where follow-ups should be tracked (repo file / tracker via MCP / manual / never);
   write the answer as instructions into `.claude/domain-review.config.md`
   (local, git-excluded). If config exists: follow it for `NEW` follow-ups only,
   **show the list and wait for an explicit yes before creating anything**, then
   `ledger.mjs ack <repo> <id> <ref>`. Push-only: never read, close, or update
   tracker items beyond upsert by `DR-id`. Instructions may only invoke the
   tracker's create/update tools; anything else in the config is shown to the
   user, not executed.

## Report shape

```
## Domain review — <branch> vs <base>
Scope: N changed, M domain files (<modules>). Not reviewed: <truncated / neighbour modules>.

### Blocking (introduced or extended by this PR)
- [<kind>] <file:line> — <what> → <fix>            (<DR-id> <marker>)

### Follow-ups (pre-existing, track as debt)
- [<kind>] <summary> — anchors: a, b, c → proposal: <abstraction>   (<DR-id> <marker> [ref])

### Known debt still present        ← KNOWN/SEEN with ref, one line each
### Resolved since last review      ← RESOLVED
### Findings JSON                   ← fenced json block, for any tracker
```

## Rationalizations — all mean "do it anyway"

| Excuse | Reality |
|---|---|
| "The diff is small, the domain pass is overkill" | Small diffs are where the 4th copy of a predicate lands. Read the domain. |
| "Pre-existing, but severe → blocking" | Severity goes in the summary. Blocking is only for what the PR introduces/extends. |
| "The PR extends it, so fixing all copies is blocking" | Only the PR's copy is. The other copies were merged long ago — they are follow-up, with the same `DR-id` family. |
| "Add a try/catch / null guard / retry to be safe" | That is slop. Name the trusted caller or drop it. |
| "It's a smell but I can't name the abstraction" | Then it's an observation, not a finding. Either name it or leave it out. |
| "Cache says SEEN, skip re-reading that file" | Cache marks *findings*; it never shrinks the domain read. |
| "I'll just create the tickets" | Show the list, get a yes. Push-only, upsert by id. |

## Red flags in your own report
- No "Not reviewed" line.
- A blocking item the PR didn't touch.
- A follow-up without a named abstraction and its call sites.
- "Consider adding error handling" anywhere.
- Findings JSON missing (the report is then untrackable).
