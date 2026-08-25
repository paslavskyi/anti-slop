---
# Written to <repo>/.claude/domain-review.config.md (local, git-excluded) after the
# first-run question. Copy this shape; `instructions` is free text the reviewer follows.
target: github-issues | jira-mcp | repo-file | manual | never
mode: only-new          # only-new (default) | manual (show block, create nothing) | off
sync: follow-ups        # never blocking items
---

## Instructions

<!-- Examples — keep only what applies -->

**repo-file:** Append each NEW follow-up to `docs/tech-debt.md` under "## Open",
one bullet: `- [ ] DR-xxxxxxxx — <summary> (anchors: …) → <proposal>`. Follow the
file's existing style. Do not commit; leave it staged for the author.

**github-issues (via gh or GitHub MCP):** Repo `owner/name`. Search open issues for
`DR-xxxxxxxx` in body first; if none, create: title `[debt] <summary>`, label
`tech-debt`, body = finding summary + anchors + proposal + the `DR-id` on its own
line. Never close or edit existing issues.

**jira-mcp:** Project `ABC`, issue type `Technical Debt`, label `domain-review`.
Upsert by `DR-id` in description. Never transition issues.

**manual:** Print the Findings JSON block and stop.
