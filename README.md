<p align="center">
  <img src="assets/logo.svg" alt="Logo FlakeRadar" width="96" height="96">
</p>

# 📡 FlakeRadar

**Détecteur de tests instables (flaky) pour Cypress, Jasmine et JUnit.**

Un test instable est un test qui réussit, puis échoue, sans que le code ait changé. Il fait perdre du temps à chaque pipeline, et il bloque encore plus vite la chaîne de livraison quand des agents de code (Claude Code…) enchaînent les pull requests. FlakeRadar relance ta suite plusieurs fois, compare les résultats test par test, et te dit lesquels ne sont pas fiables.

## Ce que fait l'outil

1. **Relance** ta commande de test N fois (3 par défaut).
2. **Lit les rapports JUnit XML** produits à chaque passage.
3. **Compare** : un test qui n'a pas le même résultat d'une exécution à l'autre est classé *instable*.
4. **Classe** les tests par niveau d'instabilité, du pire au moins grave.
5. **Produit** un rapport JSON compact (lisible par un agent de code), un résumé Markdown pour GitHub, et un affichage console.

Trois catégories sont distinguées, pour ne pas confondre bug et instabilité :

| Catégorie | Définition |
|---|---|
| **Stable** | Réussit à chaque exécution. |
| **Instable** | Résultat différent selon l'exécution, ou réussi seulement après une relance interne (retry Cypress, `rerunFailingTestsCount` de Surefire). |
| **Échec constant** | Échoue à chaque exécution : c'est un vrai bug, pas de l'instabilité. |

### Score d'instabilité

Entre 0 et 100 %. Un test qui alterne une fois sur deux vaut 100 %. Pour un test dont on a vu `p` réussites et `f` échecs sur `n` exécutions : `2 × min(p, f) / n`. Un test qui n'échoue jamais mais n'a réussi qu'après relance interne vaut au moins `0,5 × exécutions relancées / n`.

L'historique d'un test s'affiche en une ligne, une lettre par exécution : `P` réussi, `F` échoué, `R` réussi après relance interne, `S` ignoré, `-` absent. Exemple : `PFP`.

## Frameworks pris en charge

FlakeRadar lit le format **JUnit XML**, que tous les frameworks visés savent produire :

| Framework | Comment produire le XML |
|---|---|
| **JUnit 5 / Maven** | Fait par défaut : `target/surefire-reports/*.xml` |
| **Cypress** | `mocha-junit-reporter` (`--reporter mocha-junit-reporter`) |
| **Jasmine (Angular / Karma)** | `karma-junit-reporter`, ou `jasmine-reporters` (`JUnitXmlReporter`) en Jasmine seul |

## Installation

```bash
git clone https://github.com/Prim-Spowa/FlakeRadar.git
cd FlakeRadar
npm install
npm run build
```

Il faut Node.js 20 ou plus. Ensuite, la commande est `node dist/cli.js` (ou `npx flakeradar` après un `npm link`).

## Utilisation

### 1. Relancer la suite et analyser (`run`)

```bash
# Projet Spring Boot (JUnit 5), 5 exécutions
flakeradar run --cmd "mvn test" --reports target/surefire-reports --runs 5

# Projet Angular (Jasmine via Karma), rapports dans ./reports
flakeradar run --cmd "ng test --watch=false --browsers=ChromeHeadless" --reports reports --runs 3

# Cypress + JUnit dans un même rapport (--reports est répétable)
flakeradar run --cmd "npm run e2e && mvn -q test" --reports cypress/results --reports target/surefire-reports
```

Avant chaque exécution, FlakeRadar **supprime les anciens fichiers `.xml`** des dossiers `--reports`, pour ne jamais mélanger deux passages. N'indique donc que des dossiers de rapports de tests.

La commande de test peut échouer (code de sortie non nul) : c'est normal quand un test est instable, FlakeRadar continue. La variable d'environnement `FLAKERADAR_RUN` (1, 2, 3…) est fournie à la commande.

### 2. Analyser des rapports déjà collectés (`analyze`)

Tu as déjà un dossier de rapports par exécution (par exemple récupérés depuis plusieurs jobs CI) :

```bash
flakeradar analyze reports/run1 reports/run2 reports/run3
```

Un dossier d'exemple est fourni dans [`examples/`](examples) :

```
$ flakeradar analyze examples/run1 examples/run2 examples/run3

FlakeRadar : 5 tests sur 3 exécutions
  stables : 1 · instables : 2 · échecs constants : 1 · ignorés : 1

Tests instables (du plus au moins instable) :
  [PFP]  67 %  CheckoutSpec::valide le paiement
           ↳ Timeout: élément #pay introuvable
  [PPF]  67 %  SearchSpec::filtre par prix
           ↳ expected "12" to equal "13"

Échecs constants (un vrai bug, pas de l'instabilité) :
  LegacySpec::export PDF
    ↳ Expected 3 to be 4
```

### Options

| Option | Rôle |
|---|---|
| `--cmd <commande>` | Commande qui lance la suite de tests (`run`). |
| `--reports <chemin>` | Dossier ou fichier de rapports JUnit XML (`run`, répétable). |
| `--runs <n>` | Nombre d'exécutions, de 2 à 50 (défaut 3). |
| `--output <fichier>` | Rapport JSON (défaut `flakeradar-report.json`). |
| `--markdown <fichier>` | Écrit aussi le rapport en Markdown. |
| `--fail-on-flaky` | Code de sortie `1` si au moins un test instable est trouvé. |

Codes de sortie : `0` tout va bien, `1` instables trouvés avec `--fail-on-flaky`, `2` erreur d'utilisation ou rapports introuvables.

## Le rapport JSON

Conçu pour être court, donc facile à donner à un agent de code :

```json
{
  "version": 1,
  "generatedAt": "2026-11-29T12:00:00.000Z",
  "runs": 3,
  "totals": { "tests": 5, "stable": 1, "flaky": 2, "alwaysFailing": 1, "skipped": 1 },
  "flaky": [
    {
      "id": "CheckoutSpec::valide le paiement",
      "passes": 2, "failures": 1, "retriedRuns": 0, "runsSeen": 3,
      "instability": 0.67,
      "pattern": "PFP",
      "lastFailureMessage": "Timeout: élément #pay introuvable"
    }
  ],
  "alwaysFailing": [
    { "id": "LegacySpec::export PDF", "runsSeen": 3, "lastFailureMessage": "Expected 3 to be 4" }
  ]
}
```

Idée d'usage avec Claude Code : « Lis `flakeradar-report.json` et propose un correctif ciblé pour chaque test de la liste `flaky`, en commençant par le plus instable. »

## GitHub Action

Le dépôt est une action composite. Exemple de workflow :

```yaml
name: Tests instables
on:
  schedule:
    - cron: "0 3 * * 1"   # chaque lundi à 3 h
  workflow_dispatch:

jobs:
  flakeradar:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with: { distribution: temurin, java-version: 21 }
      - uses: Prim-Spowa/FlakeRadar@main
        with:
          command: mvn -q test
          reports: target/surefire-reports
          runs: "5"
          fail-on-flaky: "true"
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: flakeradar-report
          path: flakeradar-report.*
```

Le résumé Markdown s'affiche automatiquement dans l'onglet *Summary* du job (via `GITHUB_STEP_SUMMARY`).

| Entrée | Rôle |
|---|---|
| `command` | Commande de test (obligatoire). |
| `reports` | Dossiers de rapports JUnit XML, séparés par des virgules (obligatoire). |
| `runs` | Nombre d'exécutions (défaut `3`). |
| `fail-on-flaky` | `"true"` pour faire échouer le job (défaut `"false"`). |
| `working-directory` | Dossier de lancement (défaut `.`). |

## Architecture

```
src/
├── junit.ts     lecture d'un rapport JUnit XML (réussi / échoué / ignoré / relancé)
├── collect.ts   lecture et nettoyage des dossiers de rapports
├── analyze.ts   comparaison des exécutions et score d'instabilité
├── format.ts    rendu console et Markdown
├── cli.ts       commandes `run` et `analyze`
└── *.test.ts    tests (node:test)
```

Aucune dépendance d'exécution : TypeScript et `@types/node` ne servent qu'à la compilation.

## Développement

```bash
npm install
npm test        # compile puis lance les tests
```

## Limites connues

- FlakeRadar détecte l'instabilité **observée** sur N exécutions : un test qui échoue 1 fois sur 50 peut passer inaperçu avec 3 exécutions. Augmente `--runs` pour les suites critiques.
- Deux tests qui portent le même nom de classe et le même nom sont considérés comme un seul test.
- Seul le format JUnit XML est lu. Si ton framework ne le produit pas, ajoute-lui un reporter JUnit.

## Licence

MIT, voir [LICENSE](LICENSE).
