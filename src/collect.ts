import { existsSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseJUnit } from "./junit.js";
import type { TestResult } from "./types.js";

/** Liste récursivement les fichiers .xml d'un dossier (ou renvoie le fichier lui-même). */
export function listXml(path: string): string[] {
  if (!existsSync(path)) return [];
  const st = statSync(path);
  if (st.isFile()) return path.endsWith(".xml") ? [path] : [];
  const out: string[] = [];
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    out.push(...listXml(join(path, entry.name)));
  }
  return out.sort();
}

/** Lit tous les rapports JUnit XML d'une ou plusieurs sources et fusionne les résultats d'une exécution. */
export function readRun(sources: string[]): TestResult[] {
  const merged = new Map<string, TestResult>();
  for (const src of sources) {
    for (const file of listXml(src)) {
      for (const t of parseJUnit(readFileSync(file, "utf8"))) {
        const prev = merged.get(t.id);
        // Si le même test apparaît dans deux fichiers, l'échec l'emporte.
        if (!prev || (t.status === "failed" && prev.status !== "failed")) merged.set(t.id, t);
      }
    }
  }
  return [...merged.values()];
}

/** Supprime les anciens rapports XML avant une exécution, pour ne jamais mélanger deux passages. */
export function cleanReports(sources: string[]): void {
  for (const src of sources) for (const file of listXml(src)) rmSync(file, { force: true });
}
