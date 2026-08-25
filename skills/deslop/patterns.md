# Slop catalog — detection → action

Sources: SlopCodeBench (verbosity + structural erosion), M. Mason "The Code
You're Not Reading" (2026-04), Sentry `deslop`, oh-my-claudecode `ai-slop-cleaner`.

## Tier A — delete / simplify silently

| # | Pattern | Detect | Action |
|---|---|---|---|
| A1 | Narration comments | Comment restates next line; section banners; "Helper function to…"; change-log comments ("Added for…", "Enhanced…", "robust", "comprehensive") | Delete. Keep only WHY-comments a senior human would write. |
| A2 | Docstring restates signature | JSDoc/docstring with `@param x the x` and nothing else | Delete. |
| A3 | Redundant defensive checks | null/empty checks, try/catch, input validation on a path whose caller already validated or is internal/trusted; `if (!x) throw` on typed non-optional params | Trace caller; if trusted → delete. |
| A4 | Fallback-on-fallback | `else { /* fallback */ }`, branches "for unknown state", retry/format paths that partially duplicate each other, a branch that does nothing | Collapse to one path; unknown state → throw/assert, not silent `false`. |
| A5 | Type escapes | `any`, `as any`, `as unknown as T`, `@ts-ignore`, `# type: ignore`, `interface{}`, `Object`, `dynamic` | Type it properly or use the existing type; never keep the escape. |
| A6 | Dead code | Unused imports/vars/params/functions, unreachable branches, commented-out code, flags nothing reads | Delete (after grep). |
| A7 | Needless abstraction | One-use helper, class with one static method, wrapper that only forwards, config object for a single constant, `*Utils`/`*Manager`/`*Handler` with no state | Inline and delete. |
| A8 | Duplicated state checks | Same predicate literal in ≥ 2 places (`state === 1`, `status === "paid"`) | Use the existing enum/helper/method. If none exists → Tier C (missing metaphor). |
| A9 | Copy-paste skeletons | Two functions with identical validate/fetch/try/catch scaffolding | Remove the scaffolding that A3/A4 make unnecessary first; if duplication remains → Tier C proposal, not a new helper now. |
| A10 | Style drift | Inline imports (Python), naming/error/logging style unlike the rest of the file, emoji, prose in code | Match the file. |
| A11 | Session residue | `TODO (date)`, `FIXME`, `HACK`, "temporary", `// for now`, debug `console.log`/`print` | Resolve or delete; a ticket replaces it. |

## Tier B — fix, report each (latent bug)

| # | Pattern | Detect | Action |
|---|---|---|---|
| B1 | "Works-today" encoding | Enum serialized by ordinal, magic numbers, assumptions of current cardinality (`=== 0 \|\| === 1`), positional tuples crossing a boundary | Encode by name / explicit constants; make the assumption a type. |
| B2 | Inconsistent result shapes | One function returns `null`, `false`, `undefined`, `{ok}` for different failures | One result type (discriminated union / exception), used consistently. |
| B3 | Swallowed errors | `catch { log; return undefined }` on a path the caller can't recover | Rethrow or propagate a typed error. |
| B4 | Honor-system gates | Security/behavior gated on env var, identifier name, or comment ("internal only") with no enforcement | Enforce at the boundary / remove the gate; flag to user. |
| B5 | Symptom patch | Fix adds a flag/guard/special-case at the symptom site instead of the cause | Trace and fix the root cause (use a root-cause-analysis skill if available). |

## Tier C — propose, user decides (structural erosion)

| # | Pattern | Detect | Proposal shape |
|---|---|---|---|
| C1 | God file / class growth | Diff grows a file by > 20% or past ~400 lines; new responsibility added to an existing class "because it fit" | Name the responsibilities; propose the split with file names. |
| C2 | Missing system metaphor | Same domain concept (an order, a vault, a session) handled by scattered inline checks across functions/files; no type models it | Propose the model (`class Order { isPaid() … }`) and which checks it absorbs. |
| C3 | Second way of doing X | New util/pattern duplicates one the codebase already has (grep!) | Propose deleting the new one and using the existing. |
| C4 | Special-case undercut | `if (user === X)`, `if (env === …)` that changes how the core flow works | Propose moving it to config/strategy at the boundary. |
