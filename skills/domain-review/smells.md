# Domain-level smells

Diff-level catalog lives in the sibling `deslop` skill (`${CLAUDE_PLUGIN_ROOT}/skills/deslop/patterns.md`, Tier A/B/C);
use its ids for diff findings. This file adds what is only visible from the
height of a module/domain. Each finding needs a **named abstraction** + the
call sites it absorbs.

| # | Smell | Detect (across ≥ 2 files) | Proposal shape |
|---|---|---|---|
| D1 | Scattered concept | Same predicate / derivation / state check re-implemented in several files (`status === "active" && !cancelledAt && endsAt > now`), often with small drift between copies | A type or method that owns it: `Subscription.isActive(now)`; list every copy it replaces; note drift as a latent bug |
| D2 | Missing system metaphor | Functions operate on raw records/dicts of one domain entity; no type is the "home" of its rules; callers pass the same 3–4 fields around | Introduce the entity (`class Order`, `type Vault`) and name 2–3 rules that move in first |
| D3 | Parallel hierarchies | Two sets of types/functions that change together (`XDto`/`XModel`/`XRow`, `validateX`/`checkX`) | Collapse to one + adapter at the boundary |
| D4 | Second way of doing X | A new util/helper/pattern duplicates one the codebase already has in another module | Delete the new one, point at the existing |
| D5 | Leaky boundary | Module A reaches into B's internals (private fields, internal helpers, DB rows) instead of B's interface; or B imports A back (cycle) | Name the interface method A should call; break the cycle by moving one function |
| D6 | God module / class | File or class accumulating unrelated responsibilities; new work keeps landing there "because it fits"; > ~400 lines or > 20% growth in this change | Name the 2–3 responsibilities and target files |
| D7 | Special-case undercut | `if (customer === X)`, `if (env === …)`, feature flags that change core flow deep inside the domain | Move to config/strategy at the boundary |
| D8 | Anaemic hot path | A frequently edited module with no tests while siblings have them | Name the 1–2 behaviours to lock first (not "add tests") |
| D9 | Dead layer | A layer/abstraction that nothing calls (or that only forwards) | Delete it, inline at the one call site |
| D10 | Drifted copies | D1 copies that already disagree (one checks `cancelledAt`, one does not) | Tier B: decide the correct rule, report which copies are wrong |
