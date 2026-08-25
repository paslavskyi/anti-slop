#!/usr/bin/env node
// domain-review support tool. All state is a disposable local cache under
// .claude/domain-review/ (git-excluded). Losing it costs one "NEW" re-report.
//
//   node ledger.mjs scope     <repo> [--base <ref>] [--max-files 30]   → JSON {changed, domain, excluded, truncated}
//   node ledger.mjs reconcile <repo> < findings.json                    → JSON [{...finding, id, marker, ref?}]
//   node ledger.mjs ack       <repo> <id> <ref>                         → stores tracker ref for id
//   node ledger.mjs config    <repo> [--show]                           → prints adapter config path / content
//
// findings.json: [{kind, summary, anchors:[{file, symbol}], proposal, scope:"blocking"|"follow-up"}]

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const CODE_EXT = /\.(ts|tsx|js|jsx|mjs|cjs|py|go|rs|java|kt|cs|rb|php|swift|vue|svelte)$/i;
const IMPORT_RE = /(?:from|import|require)\s*\(?\s*["']([^"']+)["']/g;
const CACHE_DIR = ".claude/domain-review";
const CONFIG_FILE = ".claude/domain-review.config.md";

const [cmd, repoArg, ...rest] = process.argv.slice(2);
if (!cmd || !repoArg) usage();
const repo = resolve(repoArg);
const opt = (name, def) => { const i = rest.indexOf(name); return i >= 0 ? rest[i + 1] : def; };
const sha = (s) => createHash("sha1").update(s).digest("hex");
const git = (...a) => execFileSync("git", a, { cwd: repo, stdio: ["ignore", "pipe", "ignore"] }).toString();
const isGit = () => { try { git("rev-parse", "--is-inside-work-tree"); return true; } catch { return false; } };

function ensureExcluded() {
  if (!isGit()) return;
  const ex = join(git("rev-parse", "--git-common-dir").trim(), "info", "exclude");
  const abs = resolve(repo, ex);
  const lines = [CACHE_DIR + "/", CONFIG_FILE];
  const cur = existsSync(abs) ? readFileSync(abs, "utf8") : "";
  const missing = lines.filter((l) => !cur.split(/\r?\n/).includes(l));
  if (missing.length) { mkdirSync(dirname(abs), { recursive: true }); appendFileSync(abs, (cur.endsWith("\n") || !cur ? "" : "\n") + missing.join("\n") + "\n"); }
}

function resolveImport(fromFile, spec) {
  if (!spec.startsWith(".")) return null;
  const base = resolve(dirname(resolve(repo, fromFile)), spec);
  for (const c of [base, ...[".ts", ".tsx", ".js", ".mjs", ".py", ".go", ".rs"].map((e) => base + e), join(base, "index.ts"), join(base, "index.js")]) {
    if (existsSync(c) && statSync(c).isFile()) return relative(repo, c).replace(/\\/g, "/");
  }
  return null;
}

function importsOf(file) {
  let src; try { src = readFileSync(resolve(repo, file), "utf8"); } catch { return []; }
  return [...src.matchAll(IMPORT_RE)].map((m) => resolveImport(file, m[1])).filter(Boolean);
}

function scope() {
  const base = opt("--base", "");
  const maxFiles = Number(opt("--max-files", 30));
  let changed;
  if (isGit()) {
    const ref = base || (() => { for (const b of ["main", "master"]) { try { git("rev-parse", "--verify", b); return b; } catch {} } return "HEAD"; })();
    const range = ref === "HEAD" ? ["HEAD"] : [`${ref}...HEAD`];
    changed = [...new Set([...git("diff", "--name-only", ...range).split("\n"), ...git("status", "--porcelain").split("\n").map((l) => l.slice(3))])]
      .map((s) => s.trim()).filter((f) => f && CODE_EXT.test(f) && existsSync(resolve(repo, f)));
  } else {
    changed = rest.filter((f) => CODE_EXT.test(f));
  }
  const all = isGit() ? git("ls-files").split("\n").filter((f) => CODE_EXT.test(f)) : [];
  const importGraph = new Map(all.map((f) => [f, importsOf(f)]));
  const domain = new Set(changed);
  for (const f of changed) for (const g of all) if (dirname(g) === dirname(f)) domain.add(g);   // same module
  for (const f of [...domain]) {
    for (const g of importGraph.get(f) || []) domain.add(g);                                     // module imports (depth 1)
    for (const [g, imps] of importGraph) if (imps.includes(f)) domain.add(g);                    // module importers (depth 1)
  }
  const ordered = [...domain].sort((a, b) => (changed.includes(b) - changed.includes(a)) || a.localeCompare(b));
  const kept = ordered.slice(0, maxFiles);
  const neighbours = new Set();
  for (const f of kept) for (const g of importGraph.get(f) || []) if (!domain.has(g)) neighbours.add(dirname(g));
  return { changed, domain: kept, truncated: ordered.slice(maxFiles), excluded_neighbour_modules: [...neighbours].sort() };
}

function fingerprint(anchor) {
  let src; try { src = readFileSync(resolve(repo, anchor.file), "utf8"); } catch { return null; }
  if (anchor.symbol) {
    const i = src.indexOf(anchor.symbol);
    if (i < 0) return null;
    src = src.slice(i, i + 1500);
  }
  return sha(src.replace(/\s+/g, " ").trim()).slice(0, 12);
}

function findingId(f) {
  const anchors = [...f.anchors].map((a) => `${a.file}#${a.symbol || ""}`).sort().join("|");
  return "DR-" + sha(`${f.kind}|${anchors}`).slice(0, 8);
}

function loadLedger() {
  const p = join(repo, CACHE_DIR, "findings.jsonl");
  if (!existsSync(p)) return new Map();
  return new Map(readFileSync(p, "utf8").split("\n").filter(Boolean).map((l) => { const o = JSON.parse(l); return [o.id, o]; }));
}
function saveLedger(m) {
  mkdirSync(join(repo, CACHE_DIR), { recursive: true });
  writeFileSync(join(repo, CACHE_DIR, "findings.jsonl"), [...m.values()].map((o) => JSON.stringify(o)).join("\n") + "\n");
}

function reconcile() {
  ensureExcluded();
  const today = new Date().toISOString().slice(0, 10);
  const incoming = JSON.parse(readFileSync(0, "utf8"));
  const ledger = loadLedger();
  const seenNow = new Set();
  const out = [];
  for (const f of incoming) {
    const id = findingId(f);
    seenNow.add(id);
    const fp = f.anchors.map(fingerprint).join(",");
    const prev = ledger.get(id);
    let marker = "NEW";
    if (prev) marker = prev.fingerprint === fp ? `SEEN x${prev.seen_count + 1} since ${prev.first_seen}` : "CHANGED";
    const rec = { id, kind: f.kind, summary: f.summary, anchors: f.anchors, fingerprint: fp,
      first_seen: prev?.first_seen || today, last_seen: today, seen_count: (prev?.seen_count || 0) + 1, ref: prev?.ref };
    ledger.set(id, rec);
    out.push({ ...f, id, marker, ref: prev?.ref || null });
  }
  // Previously known findings not reported now: resolved if anchors vanished, else still present (cheap check).
  for (const [id, prev] of ledger) {
    if (seenNow.has(id)) continue;
    const alive = prev.anchors.every((a) => fingerprint(a) !== null);
    if (!alive) { out.push({ id, kind: prev.kind, summary: prev.summary, anchors: prev.anchors, marker: "RESOLVED", ref: prev.ref || null }); ledger.delete(id); }
    else out.push({ id, kind: prev.kind, summary: prev.summary, anchors: prev.anchors, marker: `KNOWN (not re-analysed) since ${prev.first_seen}`, ref: prev.ref || null, scope: "follow-up" });
  }
  saveLedger(ledger);
  return out;
}

function ack() {
  const [id, ...refParts] = rest;
  const ledger = loadLedger();
  const rec = ledger.get(id);
  if (!rec) { console.error(`unknown id ${id}`); process.exit(1); }
  rec.ref = refParts.join(" ");
  saveLedger(ledger);
  return { id, ref: rec.ref };
}

function config() {
  ensureExcluded();
  const p = join(repo, CONFIG_FILE);
  return { path: p, exists: existsSync(p), content: existsSync(p) ? readFileSync(p, "utf8") : null };
}

function usage() { console.error(readFileSync(new URL(import.meta.url), "utf8").split("\n").slice(1, 12).join("\n")); process.exit(2); }

const result = { scope, reconcile, ack, config }[cmd]?.() ?? usage();
console.log(JSON.stringify(result, null, 2));
