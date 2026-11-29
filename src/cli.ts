#!/usr/bin/env node
import { appendFileSync, realpathSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { analyze } from "./analyze.js";
import { cleanReports, readRun } from "./collect.js";
import { toMarkdown, toText } from "./format.js";
import type { TestResult } from "./types.js";

const HELP = `FlakeRadar : détecte les tests instables (Cypress, Jasmine, JUnit)

Usage :
  flakeradar run --cmd "<commande de test>" --reports <dossier> [--reports <dossier2>] [--runs 3]
  flakeradar analyze <dossier-run-1> <dossier-run-2> [<dossier-run-3> ...]

Options :
  --cmd <commande>     commande qui lance la suite de tests (obligatoire pour "run")
  --reports <chemin>   dossier ou fichier de rapports JUnit XML (répétable, obligatoire pour "run")
  --runs <n>           nombre d'exécutions (défaut 3, minimum 2)
  --output <fichier>   écrit le rapport JSON (défaut : flakeradar-report.json)
  --markdown <fichier> écrit aussi le rapport en Markdown
  --fail-on-flaky      code de sortie 1 si au moins un test instable est trouvé
  -h, --help           affiche cette aide

La variable FLAKERADAR_RUN (1, 2, 3…) est fournie à la commande de test.
Si GITHUB_STEP_SUMMARY est défini, le rapport Markdown y est ajouté automatiquement.`;

interface Opts {
  command?: string;
  cmd?: string;
  reports: string[];
  runs: number;
  output: string;
  markdown?: string;
  failOnFlaky: boolean;
  positional: string[];
}

function fail(msg: string): never {
  console.error(`Erreur : ${msg}\n\n${HELP}`);
  process.exit(2);
}

export function parseArgs(argv: string[]): Opts {
  const o: Opts = { reports: [], runs: 3, output: "flakeradar-report.json", failOnFlaky: false, positional: [] };
  const rest = [...argv];
  const need = (flag: string): string => {
    const v = rest.shift();
    if (v === undefined) fail(`${flag} attend une valeur`);
    return v;
  };
  while (rest.length) {
    const a = rest.shift() as string;
    if (a === "-h" || a === "--help") {
      console.log(HELP);
      process.exit(0);
    } else if (a === "--cmd") o.cmd = need(a);
    else if (a === "--reports") o.reports.push(need(a));
    else if (a === "--runs") {
      const n = Number(need(a));
      if (!Number.isInteger(n) || n < 2 || n > 50) fail("--runs doit être un entier entre 2 et 50");
      o.runs = n;
    } else if (a === "--output") o.output = need(a);
    else if (a === "--markdown") o.markdown = need(a);
    else if (a === "--fail-on-flaky") o.failOnFlaky = true;
    else if (a.startsWith("-")) fail(`option inconnue : ${a}`);
    else if (!o.command) o.command = a;
    else o.positional.push(a);
  }
  return o;
}

function main(): void {
  const o = parseArgs(process.argv.slice(2));
  let runs: TestResult[][] = [];

  if (o.command === "run") {
    if (!o.cmd) fail('"run" demande --cmd');
    if (!o.reports.length) fail('"run" demande au moins un --reports');
    for (let i = 1; i <= o.runs; i++) {
      cleanReports(o.reports);
      console.error(`▶ Exécution ${i}/${o.runs} : ${o.cmd}`);
      const res = spawnSync(o.cmd, { shell: true, stdio: ["ignore", "inherit", "inherit"], env: { ...process.env, FLAKERADAR_RUN: String(i) } });
      if (res.error) fail(`impossible de lancer la commande : ${res.error.message}`);
      const run = readRun(o.reports);
      if (run.length === 0) fail(`aucun rapport JUnit XML trouvé dans ${o.reports.join(", ")} après l'exécution ${i}`);
      runs.push(run);
    }
  } else if (o.command === "analyze") {
    if (o.positional.length < 1) fail('"analyze" demande au moins deux dossiers (un par exécution)');
    const dirs = o.positional;
    runs = dirs.map((d) => readRun([d]));
    const empty = dirs.filter((_, i) => runs[i].length === 0);
    if (empty.length) fail(`aucun rapport JUnit XML dans : ${empty.join(", ")}`);
    if (runs.length < 2) fail("il faut au moins deux exécutions pour comparer");
  } else {
    fail(o.command ? `commande inconnue : ${o.command}` : "commande manquante (run ou analyze)");
  }

  const report = analyze(runs);
  writeFileSync(o.output, JSON.stringify(report, null, 2) + "\n");
  const md = toMarkdown(report);
  if (o.markdown) writeFileSync(o.markdown, md);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + "\n");

  console.log(toText(report));
  console.log(`\nRapport JSON : ${o.output}`);
  if (o.failOnFlaky && report.flaky.length > 0) process.exit(1);
}

// Ne lance le CLI que s'il est exécuté directement (pas lors d'un import dans les tests).
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
