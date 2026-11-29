import type { Report } from "./types.js";

const pct = (n: number) => `${Math.round(n * 100)} %`;

export function toText(r: Report): string {
  const t = r.totals;
  const lines: string[] = [];
  lines.push(`FlakeRadar : ${t.tests} tests sur ${r.runs} exécutions`);
  lines.push(`  stables : ${t.stable} · instables : ${t.flaky} · échecs constants : ${t.alwaysFailing} · ignorés : ${t.skipped}`);
  if (r.flaky.length) {
    lines.push("", "Tests instables (du plus au moins instable) :");
    for (const f of r.flaky) {
      lines.push(`  [${f.pattern}] ${pct(f.instability).padStart(5)}  ${f.id}`);
      if (f.lastFailureMessage) lines.push(`           ↳ ${f.lastFailureMessage}`);
    }
    lines.push("", "  Légende : P réussi · F échoué · R réussi après relance · S ignoré · - absent");
  }
  if (r.alwaysFailing.length) {
    lines.push("", "Échecs constants (un vrai bug, pas de l'instabilité) :");
    for (const f of r.alwaysFailing) {
      lines.push(`  ${f.id}`);
      if (f.lastFailureMessage) lines.push(`    ↳ ${f.lastFailureMessage}`);
    }
  }
  if (!r.flaky.length && !r.alwaysFailing.length) lines.push("", "Aucun test instable détecté.");
  return lines.join("\n");
}

const esc = (s: string) => s.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");

export function toMarkdown(r: Report): string {
  const t = r.totals;
  const out: string[] = [];
  out.push("## 📡 FlakeRadar");
  out.push("");
  out.push(
    `**${t.tests}** tests, **${r.runs}** exécutions · ✅ ${t.stable} stables · ⚠️ **${t.flaky}** instables · ❌ ${t.alwaysFailing} échecs constants · ⏭️ ${t.skipped} ignorés`,
  );
  if (r.flaky.length) {
    out.push("", "### Tests instables", "", "| Instabilité | Historique | Test | Dernière erreur |", "|---:|---|---|---|");
    for (const f of r.flaky) {
      out.push(`| ${pct(f.instability)} | \`${f.pattern}\` | ${esc(f.id)} | ${esc(f.lastFailureMessage ?? "")} |`);
    }
    out.push("", "_Historique : P réussi · F échoué · R réussi après relance · S ignoré · - absent_");
  }
  if (r.alwaysFailing.length) {
    out.push("", "### Échecs constants", "");
    for (const f of r.alwaysFailing) out.push(`- ${esc(f.id)}${f.lastFailureMessage ? ` — ${esc(f.lastFailureMessage)}` : ""}`);
  }
  if (!r.flaky.length && !r.alwaysFailing.length) out.push("", "Aucun test instable détecté 🎉");
  return out.join("\n") + "\n";
}
