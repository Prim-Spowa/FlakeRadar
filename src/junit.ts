import type { Status, TestResult } from "./types.js";

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-z]+);/g, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e] ?? m;
  });
}

function parseAttrs(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) out[m[1]] = decodeEntities(m[2] ?? m[3] ?? "");
  return out;
}

interface Attempt {
  status: Status;
  retried: boolean;
  message?: string;
}

function parseCase(attrsRaw: string, body: string): { id: string; attempt: Attempt } {
  const a = parseAttrs(attrsRaw);
  const name = a.name ?? "(sans nom)";
  const id = a.classname ? `${a.classname}::${name}` : name;

  // Relances internes (Maven Surefire : <flakyFailure>, <rerunFailure> ; certains reporters Cypress).
  const retried = /<(flakyFailure|flakyError|rerunFailure|rerunError)\b/.test(body);

  // On retire les blocs de relance pour ne pas les confondre avec l'échec final.
  const finalBody = body.replace(/<(flakyFailure|flakyError|rerunFailure|rerunError)\b[\s\S]*?<\/\1>/g, "");

  const fail = /<(failure|error)\b([^>]*?)(\/?)>/.exec(finalBody);
  if (fail) {
    const fa = parseAttrs(fail[2]);
    let message: string | undefined = fa.message;
    if (!message) {
      const inner = new RegExp(`<${fail[1]}\\b[^>]*>([\\s\\S]*?)</${fail[1]}>`).exec(finalBody);
      message = inner ? decodeEntities(inner[1].replace(/<!\[CDATA\[|\]\]>/g, "")).trim().split("\n")[0] : undefined;
    }
    return { id, attempt: { status: "failed", retried, message: message?.slice(0, 300) } };
  }
  if (/<skipped\b/.test(finalBody)) return { id, attempt: { status: "skipped", retried: false } };
  return { id, attempt: { status: "passed", retried } };
}

/**
 * Lit un rapport JUnit XML (Maven Surefire, mocha-junit-reporter pour Cypress,
 * karma-junit-reporter / jasmine-reporters pour Jasmine…).
 * Si un même test apparaît plusieurs fois dans l'exécution (retries), les tentatives sont fusionnées.
 */
export function parseJUnit(xml: string): TestResult[] {
  const byId = new Map<string, Attempt[]>();
  const re = /<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    const { id, attempt } = parseCase(m[1], m[2] ?? "");
    const list = byId.get(id) ?? [];
    list.push(attempt);
    byId.set(id, list);
  }

  const results: TestResult[] = [];
  for (const [id, attempts] of byId) {
    const executed = attempts.filter((x) => x.status !== "skipped");
    if (executed.length === 0) {
      results.push({ id, status: "skipped", retried: false });
      continue;
    }
    const failed = executed.filter((x) => x.status === "failed");
    const passed = executed.filter((x) => x.status === "passed");
    const retried = executed.some((x) => x.retried) || (failed.length > 0 && passed.length > 0);
    // Le dernier résultat compte : un test qui a fini par réussir après relance est « passed » mais « retried ».
    const last = executed[executed.length - 1];
    results.push({
      id,
      status: last.status,
      retried,
      message: failed.length ? failed[failed.length - 1].message : undefined,
    });
  }
  return results;
}
