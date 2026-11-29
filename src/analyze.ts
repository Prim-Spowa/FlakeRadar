import type { FailingTest, FlakyTest, Report, TestResult } from "./types.js";

/**
 * Compare plusieurs exécutions de la même suite et classe les tests.
 *  - instable : résultat différent d'une exécution à l'autre, ou réussi seulement après relance interne ;
 *  - échec constant : échoue à chaque exécution (vrai bug, pas de l'instabilité) ;
 *  - stable : réussit à chaque fois.
 */
export function analyze(runs: TestResult[][], now: Date = new Date()): Report {
  const ids = new Set<string>();
  const maps = runs.map((run) => {
    const m = new Map<string, TestResult>();
    for (const t of run) {
      m.set(t.id, t);
      ids.add(t.id);
    }
    return m;
  });

  const flaky: FlakyTest[] = [];
  const alwaysFailing: FailingTest[] = [];
  let stable = 0;
  let skipped = 0;

  for (const id of ids) {
    let passes = 0;
    let failures = 0;
    let retriedRuns = 0;
    let runsSeen = 0;
    let pattern = "";
    let lastFailureMessage: string | undefined;

    for (const m of maps) {
      const r = m.get(id);
      if (!r) {
        pattern += "-";
        continue;
      }
      if (r.status === "skipped") {
        pattern += "S";
        continue;
      }
      runsSeen++;
      if (r.status === "passed") {
        passes++;
        pattern += r.retried ? "R" : "P";
      } else {
        failures++;
        pattern += "F";
      }
      if (r.retried) retriedRuns++;
      if (r.message) lastFailureMessage = r.message;
    }

    if (runsSeen === 0) {
      skipped++;
      continue;
    }

    if (failures === runsSeen) {
      alwaysFailing.push({ id, runsSeen, lastFailureMessage });
    } else if (failures > 0 || retriedRuns > 0) {
      const flip = (2 * Math.min(passes, failures)) / runsSeen;
      const retryScore = (0.5 * retriedRuns) / runsSeen;
      flaky.push({
        id,
        passes,
        failures,
        retriedRuns,
        runsSeen,
        instability: Math.round(Math.max(flip, retryScore) * 100) / 100,
        pattern,
        lastFailureMessage,
      });
    } else {
      stable++;
    }
  }

  flaky.sort((a, b) => b.instability - a.instability || b.failures - a.failures || a.id.localeCompare(b.id));
  alwaysFailing.sort((a, b) => a.id.localeCompare(b.id));

  return {
    version: 1,
    generatedAt: now.toISOString(),
    runs: runs.length,
    totals: { tests: ids.size, stable, flaky: flaky.length, alwaysFailing: alwaysFailing.length, skipped },
    flaky,
    alwaysFailing,
  };
}
