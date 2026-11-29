import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { Report } from "./types.js";

const cli = resolve(import.meta.dirname, "cli.js");
const examples = resolve(import.meta.dirname, "..", "examples");

test("analyze sur les exemples : 2 instables, 1 échec constant", () => {
  const out = join(mkdtempSync(join(tmpdir(), "fr-")), "r.json");
  const r = spawnSync(process.execPath, [cli, "analyze", "run1", "run2", "run3"].map((a, i) => (i > 1 ? join(examples, a) : a)).concat(["--output", out]));
  assert.equal(r.status, 0, r.stderr.toString());
  const rep = JSON.parse(readFileSync(out, "utf8")) as Report;
  assert.equal(rep.runs, 3);
  assert.deepEqual(rep.flaky.map((f) => f.id).sort(), ["CheckoutSpec::valide le paiement", "SearchSpec::filtre par prix"]);
  assert.equal(rep.alwaysFailing[0].id, "LegacySpec::export PDF");
});

test("--fail-on-flaky renvoie 1", () => {
  const dir = mkdtempSync(join(tmpdir(), "fr-"));
  const r = spawnSync(process.execPath, [cli, "analyze", join(examples, "run1"), join(examples, "run2"), "--fail-on-flaky", "--output", join(dir, "r.json")]);
  assert.equal(r.status, 1);
});

test("run : relance la commande N fois et fournit FLAKERADAR_RUN", () => {
  const dir = mkdtempSync(join(tmpdir(), "fr-"));
  const reports = join(dir, "reports");
  mkdirSync(reports);
  // Fausse suite de tests : le test « bascule » échoue seulement à l'exécution 2.
  const script = join(dir, "fake.mjs");
  writeFileSync(
    script,
    `import {writeFileSync} from "node:fs";
const run = process.env.FLAKERADAR_RUN;
const bad = run === "2" ? '<failure message="boom"/>' : "";
writeFileSync(${JSON.stringify(join(reports, "TEST-x.xml"))}, '<testsuite><testcase classname="K" name="bascule">'+bad+'</testcase><testcase classname="K" name="solide"/></testsuite>');
process.exit(bad ? 1 : 0);`,
  );
  const out = join(dir, "r.json");
  const r = spawnSync(process.execPath, [cli, "run", "--cmd", `${process.execPath} ${script}`, "--reports", reports, "--runs", "3", "--output", out]);
  assert.equal(r.status, 0, r.stderr.toString());
  const rep = JSON.parse(readFileSync(out, "utf8")) as Report;
  assert.equal(rep.flaky.length, 1);
  assert.equal(rep.flaky[0].pattern, "PFP");
  assert.equal(rep.totals.stable, 1);
});

test("erreur d'usage : code 2", () => {
  const r = spawnSync(process.execPath, [cli, "run"]);
  assert.equal(r.status, 2);
});
