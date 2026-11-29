import { test } from "node:test";
import assert from "node:assert/strict";
import { analyze } from "./analyze.js";
import type { Status, TestResult } from "./types.js";

const t = (id: string, status: Status, retried = false, message?: string): TestResult => ({ id, status, retried, message });

test("classe stable, instable, échec constant et ignoré", () => {
  const runs = [
    [t("a", "passed"), t("b", "passed"), t("c", "failed", false, "x"), t("d", "skipped")],
    [t("a", "passed"), t("b", "failed", false, "timeout"), t("c", "failed"), t("d", "skipped")],
    [t("a", "passed"), t("b", "passed"), t("c", "failed"), t("d", "skipped")],
  ];
  const r = analyze(runs, new Date("2026-01-01T00:00:00Z"));
  assert.deepEqual(r.totals, { tests: 4, stable: 1, flaky: 1, alwaysFailing: 1, skipped: 1 });
  assert.equal(r.flaky[0].id, "b");
  assert.equal(r.flaky[0].pattern, "PFP");
  assert.equal(r.flaky[0].instability, 0.67);
  assert.equal(r.flaky[0].lastFailureMessage, "timeout");
  assert.equal(r.alwaysFailing[0].id, "c");
});

test("un test relancé en interne puis réussi est instable", () => {
  const r = analyze([[t("x", "passed", true)], [t("x", "passed")]]);
  assert.equal(r.flaky.length, 1);
  assert.equal(r.flaky[0].pattern, "RP");
  assert.equal(r.flaky[0].instability, 0.25);
});

test("trie du plus au moins instable", () => {
  const runs = [
    [t("lent", "failed"), t("rare", "passed")],
    [t("lent", "passed"), t("rare", "passed")],
    [t("lent", "failed"), t("rare", "passed")],
    [t("lent", "passed"), t("rare", "failed")],
  ];
  const r = analyze(runs);
  assert.deepEqual(r.flaky.map((f) => f.id), ["lent", "rare"]);
});

test("un test absent d'une exécution est marqué « - »", () => {
  const r = analyze([[t("a", "passed")], [], [t("a", "failed")]]);
  assert.equal(r.flaky[0].pattern, "P-F");
  assert.equal(r.flaky[0].runsSeen, 2);
});
