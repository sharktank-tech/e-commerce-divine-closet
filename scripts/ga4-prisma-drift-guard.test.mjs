import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { extractDriftEntries, verifyKnownDrift } from "./ga4-prisma-drift-guard.mjs";

const currentBaseline = JSON.parse(readFileSync(new URL("./ga4-prisma-legacy-drift.baseline.json", import.meta.url), "utf8"));
const baseline = { tables: 3, entries: currentBaseline.resolvedBusinessUniqueness.previousBaselineEntries };
const example = [
  "warn: Prisma configuration deprecated",
  "",
  ...baseline.entries,
  "",
].join("\n");

test("historical drift fixture contains 3 tables and 6 change entries", () => {
  assert.equal(baseline.tables, 3);
  assert.equal(baseline.entries.length, 6);
  assert.equal(extractDriftEntries(example).length, 6);
  assert.deepEqual(verifyKnownDrift(example, 2, baseline), { tables: 3, entries: 6, driftKnown: true });
});

test("Prisma v6 ANSI coloring does not alter the comparison", () => {
  const colored = example.replace("[*] Changed", "\x1b[33m[*] Changed");
  assert.deepEqual(verifyKnownDrift(colored, 2, baseline), { tables: 3, entries: 6, driftKnown: true });
});

test("new or reordered drift is blocked rather than silently allowed", () => {
  assert.throws(() => verifyKnownDrift(example + "\n[+] Added the `NewTable` table\n", 2, baseline), /unexpected_prisma_drift/);
  assert.throws(() => verifyKnownDrift(example.replace(baseline.entries[0] + "\n", ""), 2, baseline), /unexpected_prisma_drift/);
  assert.throws(() => verifyKnownDrift(example.replace(baseline.entries[3], "[*] Changed the `Another` table"), 2, baseline), /unexpected_prisma_drift/);
});

test("CLI errors fail closed; code 2 without parsed diff also fails", () => {
  assert.throws(() => verifyKnownDrift("Error: database unavailable", 1, baseline), /prisma_migrate_diff_failed/);
  assert.throws(() => verifyKnownDrift("Error: no migration history", 2, baseline), /prisma_reports_drift_without_parseable_changes/);
  assert.throws(() => verifyKnownDrift(example, NaN, baseline), /prisma_migrate_diff_failed/);
});

test("disappearance of known drift requires deliberate baseline review", () => {
  assert.throws(() => verifyKnownDrift("", 0, baseline), /legacy_drift_changed_or_resolved/);
});

test("a new empty baseline may pass only a genuinely clean Prisma diff", () => {
  const clean = currentBaseline;
  assert.equal(clean.tables, 0);
  assert.deepEqual(clean.entries, []);
  assert.deepEqual(verifyKnownDrift("No difference detected.", 0, clean), { tables: 0, entries: 0, driftKnown: false });
});
