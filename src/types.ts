/** Résultat d'un test dans une exécution de la suite. */
export type Status = "passed" | "failed" | "skipped";

export interface TestResult {
  /** Identifiant stable : `classname::name` (ou `name` seul). */
  id: string;
  status: Status;
  /** Vrai si le test a échoué puis réussi pendant la même exécution (relance interne : Surefire, Cypress retries…). */
  retried: boolean;
  message?: string;
}

export interface FlakyTest {
  id: string;
  /** Nombre d'exécutions où le test a réussi / échoué. */
  passes: number;
  failures: number;
  /** Exécutions où le test a été relancé en interne avant de réussir. */
  retriedRuns: number;
  runsSeen: number;
  /** De 0 (stable) à 1 (alterne une fois sur deux). */
  instability: number;
  /** Une lettre par exécution : P réussi, F échoué, S ignoré, - absent. */
  pattern: string;
  lastFailureMessage?: string;
}

export interface FailingTest {
  id: string;
  runsSeen: number;
  lastFailureMessage?: string;
}

export interface Report {
  version: 1;
  generatedAt: string;
  runs: number;
  totals: {
    tests: number;
    stable: number;
    flaky: number;
    alwaysFailing: number;
    skipped: number;
  };
  flaky: FlakyTest[];
  alwaysFailing: FailingTest[];
}
