---
name: deslop
description: Use after writing or modifying code and before declaring a task done or committing — also when the user says deslop / anti-slop / "прибери слоп" / "clean up AI code", or when a diff grew a file, added fallbacks, comments, `any`, try/catch, or duplicated logic. Bounded, behavior-preserving cleanup of AI-generated code slop in the current diff.
---

# Deslop

Remove AI-generated slop from **the current diff** without changing behavior.
Slop is code that passes tests today and quietly becomes a liability:
verbosity, structural erosion, "works-today" decisions, unprincipled fallbacks.

**Core discipline: deletion-first, caller-checked, verified.** The diff must
get smaller or stay equal in lines. Never add an abstraction while deslopping.

## When to Use
- After any coding task that touched > ~30 lines, before saying "done"/committing.
- User asks: deslop, anti-slop, slop, "прибери слоп", "почисти код від AI".
- Stop-hook nudge reports modified code files.

**Not for:** new features, redesigns, generic refactoring with no simplification intent.

## Process (do all steps, in order)

1. **Scope.** `git diff main...HEAD` (or `git diff` / given paths). Never the whole repo.
2. **Lock behavior.** Run existing tests for touched areas. If a touched
   function has no tests and the change is non-trivial, add one focused
   regression test first. Skip only for throwaway scripts the user named as such.
3. **Scan** every changed hunk against [patterns.md](patterns.md). Three tiers:
   - **Tier A — delete/simplify silently** (noise comments, dead code, redundant
     checks on trusted paths, type escapes, fallback branches, style drift,
     duplicated state checks → reuse the existing helper/enum).
   - **Tier B — fix, it's a latent bug** ("works-today" encodings like enum→int
     in JSON/wire, inconsistent return shapes, swallowed errors, honor-system
     gates). Mention each in the report.
   - **Tier C — propose, don't do** (file/class grew > 20% or > ~400 lines,
     missing system metaphor = same concept checked inline in ≥ 2 places, new
     "second way" of doing something the codebase already does). Write the
     proposal with the concrete model/extraction; user decides.
4. **Before deleting or keeping an exported symbol or a check: grep the callers.**
   "Might be used elsewhere" is not a reason to keep — it's a reason to look.
5. **Apply** one tier at a time: A → B. Re-run tests/lint/typecheck after each.
6. **Report** (≤ 10 lines): lines before→after, Tier A count, each Tier B fix,
   each Tier C proposal, verification evidence (command + result).

## Rationalizations — all mean "do it anyway"

| Excuse | Reality |
|---|---|
| "Comment noise is harmless, not worth a diff" | It is the diff. Noise is what slop is made of; strip it now — the reader pays every time later. |
| "TODO isn't this task's call" | A dated TODO from this session is yours. Resolve it or delete it; a ticket replaces it, not a comment. |
| "Can't know if it's used elsewhere" | `grep`. 10 seconds. Then delete or keep on evidence. |
| "Grep is clean but external usage is unverified" | Repo grep clean = delete. The only external consumers are a published package's public API (check `exports`/`__all__`/`pub`); everything else is not your problem. |
| "I'll extract a helper for the duplication" | Not during deslop. Deletion-first: reuse what exists; propose extraction under Tier C. |
| "Fallback is safer" | A fallback that never fires hides bugs and doubles the paths to read. Trusted path → no check. |
| "The enum-as-int works" | Works today. Every consumer now depends on ordinal order. Tier B. |
| "Tests pass, done" | Passing ≠ clean. SlopCodeBench: agent code passes and still erodes in 80% of trajectories. |
| "I fixed the structure" (touched 3 lines of a 2000-line file) | Surface fix. If the file is still a god file, say so in Tier C — don't declare victory. |

## Red flags in your own output — STOP and re-scan
- Diff got **longer** after deslop.
- You wrote a new `Utils`/`Helper`/`Manager` or a wrapper that only forwards.
- Same concept (`state === 1`, `if (!x) return`) checked inline in 2+ places.
- A return type union with > 2 shapes, or `false`/`null`/`undefined` meaning different things.
- `any`, `as unknown as`, `@ts-ignore`, `# type: ignore`, `interface{}` in the diff.
- Comment that repeats the next line, a change-log comment, "robust/enhanced/comprehensive".

**REQUIRED when a Tier C structural fix is accepted:** use the sibling
drilling-design-problems skill (root cause, not symptom patch) before
restructuring. If the fix turns into a runtime bug hunt and you also have a
debugging skill (e.g. superpowers:systematic-debugging), use that for the hunt.
