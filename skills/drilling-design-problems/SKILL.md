---
name: drilling-design-problems
description: Use when responding to a bug report, code review finding, or design question — especially when tempted to add a flag, warning banner, TODO comment, "best-effort" fallback, or any symptom-level patch that doesn't address why the symptom exists.
---

# Drilling Design Problems

## Overview

Never solve a problem as stated. Drill past the symptom to find the abstract design pattern, then survey existing capabilities before proposing new infrastructure.

The discipline this skill enforces is the opposite of "fix the thing the reviewer pointed at." It is: question the framing, name the pattern, find what already exists, consider elimination, examine boundaries — THEN propose a fix.

## When to Use

Triggers (any one is enough):
- Bug report or code review finding presented
- About to add a `--force`, `--accept-X`, or `--skip-X` flag to document a limitation
- About to add a "best-effort" fallback that silently degrades behavior
- About to add a TODO comment for "future sync" or "manual upgrade"
- An implementer's comment explains why something isn't implemented (verify their framing)
- About to add a lock/mutex/cache for something that may not need it
- Reactive patch under deadline pressure

DON'T use for:
- Mechanical fixes (typo, version bump, format)
- Already-locked-in spec decisions
- Pure refactoring with no behavioral change

## The 7-step process

Run in order. Do not skip steps to "save time" — skipped steps are how tech debt accumulates.

### 1. Restate concrete + abstract

Two sentences:
- Concrete: "function X writes empty data on fallback path"
- Abstract: "silent fallback for an unsolved subproblem"

If you cannot state the abstract form, you do not yet understand the bug. Stop and re-read.

### 2. Drill "why" 3-5 levels

Each "why" exposes one of: implementation choice → rationale → constraint → assumption → first principle. Stop only when you hit a real principle, not someone's choice.

Example chain:
- Why empty vault? "couldn't recover legacy key"
- Why couldn't? "platform-specific keychain risk"
- Why risky? "implementer was uncertain about env access"
- Why uncertain? "didn't check what API existed"
- ROOT: lazy implementation choice, not technical constraint

If the chain bottoms out at "implementer didn't have time" or "the comment says so", you've hit a CHOICE not a CONSTRAINT. Reverse-engineer the actual constraint by testing the claim.

### 3. Name the abstract pattern

Apply concept vocabulary. Common patterns to consider:

| Pattern | Symptom |
|---------|---------|
| **Silent fallback** | Code degrades to no-op on error; user can't tell |
| **Contract drift** | Two declarations of same shape in different packages |
| **Atomicity boundary** | Mid-operation crash leaves inconsistent state |
| **Premature optimization** | Cache/lock/index without measured cost |
| **Coupling violation** | Consumer reaches into producer's internals (or copies them) |
| **State machine ambiguity** | "Mid-migration" / "post-rollback" states not modeled |
| **Inverse dependency** | Consumer struct shape dictates producer API |
| **Hidden invariant** | Property assumed by readers but not enforced anywhere |

Naming the pattern unlocks solutions. "Contract drift" → JSON Schema / type aliases. "Premature optimization" → measure cost first. "Silent fallback" → fail loud instead.

### 4. Survey existing capabilities

Before adding ANYTHING new, **actually open files**. Use Grep, Glob, Read, or an Explore subagent — not pseudocode, not memory, not "I already know this codebase."

Minimum required reads:
- Grep for the symbol, error string, or concept you're about to add
- Glob the affected module's directory to see what helpers exist
- Read go.mod (or package.json) to inventory mature deps already pulled in

**Gate: if you have not opened any new files by the end of Step 4, you have skipped it.**

Prior context does not substitute for current reads. A fresh read catches renamed exports, deleted helpers, and compounding bugs that memory and summaries miss.

Refusal to do this surfaces as: "implementer wrote a custom X instead of using the existing Y." Always check.

The most common antipattern this catches: an implementer's "may not work" comment is often "didn't try". The API they thought might fail often already exists, cross-platform, tested.

### 5. Question premises

Direct questions. Speak them out loud, write them down, answer each:

- "Do we need this at all?"
- "What if we removed it instead of fixing it?"
- "Is the implementer's stated constraint actually a constraint?"
- "Are we accepting their framing without verification?"
- "Is the user's bug report describing the bug, or the symptom?"

The goal: separate "the way things are" from "the way things must be." Most of the former is malleable.

### 6. Examine time dimension

Code lives in time. Most bugs hide in change-over-time:

- What when the producer adds a field?
- What when the schema bumps versions?
- What when the user upgrades from old binary to new?
- What when the operator runs this twice?
- What when the process crashes mid-operation?
- What when two concurrent operations interleave?

Each is a state transition. List them. Are all transitions accounted for, including the failure modes?

### 7. Prefer elimination > delegation > construction

Priority order for fixes:

1. **Remove** the problematic thing entirely (best). The cache that races. The struct that drifts. The flag that bypasses.
2. **Delegate** to an existing, well-tested component (great). Type alias to canonical struct. Reuse existing API. Adopt mature library.
3. **Build** new infrastructure (last resort). If new is justified, it should subsume related future bugs, not just close the immediate one.

After deciding, generalize: "What pattern did this expose? Where else does it appear in the codebase? Should we document it as a design rule for the project?"

## Quick reference

| Phase | Output |
|-------|--------|
| Step 1 | Concrete + abstract restatement (2 sentences) |
| Step 2 | "Why" chain hitting a real principle, not a choice |
| Step 3 | Named pattern from the table above |
| Step 4 | Verbatim snippet from tool call (Grep/Read/Glob) — not from memory or prior context |
| Step 5 | Answers to premise-questioning questions |
| Step 6 | Time-transition list with status of each |
| Step 7 | Fix prioritized by elimination > delegation > construction |

## Rationalizations (close every loophole)

| Excuse | Reality |
|--------|---------|
| "Best-effort fallback is conservative" | Silent data loss is not conservative; it is bug-masking |
| "Add a --force flag to bypass" | Documents the bug; doesn't fix it. Operator will hit it eventually. |
| "TODO comment for future sync" | Compounds tech debt; future-self forgets. Solve now. |
| "Implementer said it's platform-specific" | "May not work" ≠ "doesn't work". Read the actual code. |
| "We need this cache for performance" | Measure first. Localhost endpoints rarely need caching. |
| "Tests are flaky, raise threshold" | Race condition exists; threshold hides it. Fix the race. |
| "Add file lock around the write" | Often a sign the file shouldn't exist at all. Question premise. |
| "Copy the struct, ensure JSON tags match" | Contract drift waiting to happen. Use type alias or schema. |
| "Banner/warning printed instead of fixing" | User-visible message that documents a bug = still a bug |
| "Ship symptom-fix tonight, root-cause later" | "Later" rarely happens. Drill now or live with debt forever. |
| "The deadline is tight; this is the pragmatic fix" | Pragmatic fixes that don't address root cause come back as P0s in 6 months |
| "I'm just one engineer, not gonna refactor the codebase" | You're not refactoring; you're naming a pattern that already exists |
| "I already have the relevant code in context" | Prior reads may miss compounding bugs. Step 4 requires fresh tool calls on files not yet opened this session. |

## Red flags — STOP and drill

If you see yourself OR a reviewer suggest any of these, stop and run the 7 steps:

- A "best-effort" comment justifying degraded behavior
- A `--accept-data-loss` / `--force` / `--skip-check` flag
- A TODO comment marking "future migration" or "manual sync"
- A lock/mutex added to protect a value that may not need to exist
- A copy of a struct/type from another package "for now"
- A banner/warning printed instead of refusing the operation
- "Schema may not have X column yet" → fail loud instead of silent skip
- "If decrypt fails, write empty file" → fail loud instead of silent loss
- "If file is corrupt, treat as fresh" → fail loud unless explicit reset
- Step 4 completed without opening any new files (referencing prior context instead)

All of these are: drill the abstract pattern first.

## Example: real before/after

**Bug:** "Migration writes an empty secrets vault when legacy decrypt fails; a banner warns the user to re-import."

### Baseline (symptom-fix)

- Add `--accept-secrets-loss` flag to gate `--cleanup-legacy`
- Improve banner: "[WARN] vault is empty; re-import via app secrets set"
- Document in README

Result: bug still ships. User who skips reading the warning loses data permanently.

### Drilled approach (using this skill)

**Step 1 (restate):**
- Concrete: "migrateVault writes `map[string]SecretEntry{}` when legacy decrypt fails."
- Abstract: "silent fallback for an unsolved subproblem."

**Step 2 (why-chain):**
- Why empty? → "couldn't recover legacy key"
- Why couldn't? → "platform-specific keychain risk"
- Why risky? → "implementer was uncertain about env access"
- Why uncertain? → "didn't check what API existed"
- ROOT: implementer's choice, not technical constraint.

**Step 3 (name):** Silent fallback for unsolved subproblem.

**Step 4 (survey):** the already-vendored secrets library exports `OpenLegacyVault(path, machineID)` that does this exact decrypt cross-platform. Tested. Already a dependency.

**Step 5 (premises):** "Do we need silent fallback?" → No. "Can decrypt actually fail?" → Yes, but failure should propagate, not silently degrade.

**Step 6 (time):** What when operator runs `--cleanup-legacy` after silent-empty migration? → permanent data loss. Inversed: what if migration aborts on decrypt fail? → operator investigates, retries, no loss.

**Step 7 (priority):** Delegate to the existing `OpenLegacyVault` API. Implement real decrypt path. Fail loud on real failures (no env, corrupted file). Remove the silent fallback entirely.

Result: ~50 LOC change. No data loss possible. No flag needed. Bug eliminated, not documented.

## Generalize before moving on

After the fix lands, ask:
- "What pattern did this expose?"
- "Where else in the codebase does this pattern appear?"
- "Should we document this as a design rule?"

In the example: pattern is "silent fallback for unsolved subproblem." The codebase likely has more instances. Add a code-review rule: "Any function that returns empty/zero/nil on error path must justify why silent degradation is the user's intent, or be rewritten to propagate."

That's how one bug fix becomes one fewer class of bugs forever.
