import { test } from "node:test";
import assert from "node:assert/strict";
import { parseJUnit } from "./junit.js";

test("lit réussite, échec, ignoré et décode les entités", () => {
  const xml = `<testsuite>
    <testcase classname="A" name="ok" />
    <testcase classname="A" name="ko"><failure message="expected &quot;x&quot; &amp; y"/></testcase>
    <testcase name="sans classe"><skipped/></testcase>
  </testsuite>`;
  const r = parseJUnit(xml);
  assert.deepEqual(
    r.map((t) => [t.id, t.status]),
    [["A::ok", "passed"], ["A::ko", "failed"], ["sans classe", "skipped"]],
  );
  assert.equal(r[1].message, 'expected "x" & y');
});

test("prend le message dans le corps quand l'attribut manque", () => {
  const r = parseJUnit(`<testcase classname="A" name="b"><error type="E">Boom ligne 1\nligne 2</error></testcase>`);
  assert.equal(r[0].status, "failed");
  assert.equal(r[0].message, "Boom ligne 1");
});

test("Surefire : flakyFailure = réussi après relance", () => {
  const xml = `<testcase classname="S" name="t"><flakyFailure message="m"><stackTrace>x</stackTrace></flakyFailure></testcase>`;
  const r = parseJUnit(xml);
  assert.equal(r[0].status, "passed");
  assert.equal(r[0].retried, true);
});

test("Surefire : rerunFailure sans réussite finale = échec", () => {
  const xml = `<testcase classname="S" name="t"><failure message="final"/><rerunFailure message="m"/></testcase>`;
  const r = parseJUnit(xml);
  assert.equal(r[0].status, "failed");
});

test("fusionne les doublons (retries Cypress) : échec puis réussite = relancé", () => {
  const xml = `<testcase classname="C" name="t"><failure message="1"/></testcase><testcase classname="C" name="t"/>`;
  const r = parseJUnit(xml);
  assert.equal(r.length, 1);
  assert.equal(r[0].status, "passed");
  assert.equal(r[0].retried, true);
});
