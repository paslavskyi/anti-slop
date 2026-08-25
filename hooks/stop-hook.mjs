// Stop hook: nudge Claude to run the `deslop` skill once per batch of code changes.
// Nudges at most once per distinct diff state, so a persistently dirty tree
// does not re-trigger on every stop.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CODE_EXT = /\.(ts|tsx|js|jsx|mjs|cjs|py|go|rs|java|kt|cs|rb|php|swift|c|cc|cpp|h|hpp|vue|svelte)$/i;
const MIN_CHANGED_LINES = 30;

let input = {};
try { input = JSON.parse(readFileSync(0, "utf8") || "{}"); } catch {}
if (input.stop_hook_active) process.exit(0);

const cwd = input.cwd || process.cwd();
const git = (...args) =>
  execFileSync("git", args, { cwd, stdio: ["ignore", "pipe", "ignore"] }).toString();

let files, numstat;
try {
  git("rev-parse", "--is-inside-work-tree");
  files = git("status", "--porcelain", "--untracked-files=all")
    .split("\n").map((l) => l.slice(3).trim()).filter((f) => f && CODE_EXT.test(f));
  if (!files.length) process.exit(0);
  numstat = git("diff", "--numstat", "HEAD", "--", ...files);
} catch { process.exit(0); }

const changed = numstat.split("\n").reduce((n, l) => {
  const [a, d] = l.split("\t");
  return n + (Number(a) || 0) + (Number(d) || 0);
}, 0);
const untracked = files.filter((f) => !numstat.includes(f)).length;
if (changed === 0 && untracked === 0) process.exit(0);
if (untracked === 0 && changed < MIN_CHANGED_LINES) process.exit(0);

const sha = (s) => createHash("sha1").update(s).digest("hex");
const stateDir = join(tmpdir(), "claude-deslop-hook");
const stateFile = join(stateDir, sha(cwd));
const key = sha(numstat + files.join("\n"));
try { if (readFileSync(stateFile, "utf8") === key) process.exit(0); } catch {}
mkdirSync(stateDir, { recursive: true });
writeFileSync(stateFile, key);

const list = files.slice(0, 8).join(", ") + (files.length > 8 ? ", …" : "");
console.log(JSON.stringify({
  decision: "block",
  reason:
    `deslop: ${files.length} modified code file(s), ~${changed} changed lines (${list}). ` +
    "Run the `deslop` skill on this diff before finishing. " +
    "If you already ran it this turn or the user asked to skip it, say so in one line and stop.",
}));
