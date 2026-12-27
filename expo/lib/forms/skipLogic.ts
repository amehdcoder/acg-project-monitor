// Decides whether a question is shown, from its XLSForm `relevant` rule and the answers so far.
// Mirrors src/lib/skipLogic.ts in the web app: a form must show the same questions on the phone.

export type Responses = Record<string, unknown>;
export type NameToIdMap = Record<string, string>;

export function buildNameToIdMap(questions: { id: string; name?: string | null }[]): NameToIdMap {
  const map: NameToIdMap = {};
  for (const q of questions) {
    if (q.name) map[q.name] = q.id;
    map[q.id] = q.id;
  }
  return map;
}

function valueTokens(val: unknown): string[] {
  if (val === undefined || val === null) return [];
  if (Array.isArray(val)) return val.map((v) => String(v).trim()).filter(Boolean);
  const s = String(val).trim();
  if (!s) return [];
  if (/[\s,]/.test(s)) return s.split(/[\s,]+/).map((t) => t.trim()).filter(Boolean);
  return [s];
}

function tokenSelected(val: unknown, expected: string): boolean {
  return valueTokens(val).includes(expected);
}

function stripWrappingParens(s: string): string {
  let str = s.trim();
  while (str.startsWith("(") && str.endsWith(")")) {
    let depth = 0;
    let wraps = true;
    for (let i = 0; i < str.length; i++) {
      if (str[i] === "(") depth++;
      else if (str[i] === ")") depth--;
      if (depth === 0 && i < str.length - 1) {
        wraps = false;
        break;
      }
    }
    if (!wraps) break;
    str = str.slice(1, -1).trim();
  }
  return str;
}

function evalSingleCondition(expr: string, responses: Responses, map: NameToIdMap): boolean {
  const trimmed = stripWrappingParens(expr.trim());
  if (!trimmed) return true;

  const notSelected = trimmed.match(/not\s*\(\s*selected\s*\(\s*\$\{(.+?)\}\s*,\s*['"](.+?)['"]\s*\)\s*\)/);
  if (notSelected) {
    const qId = map[notSelected[1] ?? ""];
    return qId ? !tokenSelected(responses[qId], notSelected[2] ?? "") : true;
  }

  const selected = trimmed.match(/selected\s*\(\s*\$\{(.+?)\}\s*,\s*['"](.+?)['"]\s*\)/);
  if (selected) {
    const qId = map[selected[1] ?? ""];
    return qId ? tokenSelected(responses[qId], selected[2] ?? "") : false;
  }

  const eq = trimmed.match(/\$\{(.+?)\}\s*(=|!=)\s*['"](.+?)['"]/);
  if (eq) {
    const qId = map[eq[1] ?? ""];
    const operator = eq[2];
    const expected = eq[3] ?? "";
    if (!qId) return operator === "!=";
    const tokens = valueTokens(responses[qId]);
    // The raw answer is compared first, so a choice whose value holds spaces or commas still matches.
    const raw = responses[qId];
    const whole = typeof raw === "string" && raw.trim() === expected;
    const matches = whole || (tokens.length > 1 ? tokens.includes(expected) : (tokens[0] ?? "") === expected);
    return operator === "=" ? matches : !matches;
  }

  const num = trimmed.match(/\$\{(.+?)\}\s*(>=?|<=?)\s*(-?\d+(?:\.\d+)?)/);
  if (num) {
    const qId = map[num[1] ?? ""];
    if (!qId) return false;
    const raw = responses[qId];
    if (raw === undefined || raw === null || raw === "") return false;
    const val = parseFloat(String(raw));
    const bound = parseFloat(num[3] ?? "");
    if (Number.isNaN(val)) return false;
    if (num[2] === ">") return val > bound;
    if (num[2] === ">=") return val >= bound;
    if (num[2] === "<") return val < bound;
    return val <= bound;
  }

  const truthy = trimmed.match(/^\$\{(.+?)\}$/);
  if (truthy) {
    const qId = map[truthy[1] ?? ""];
    if (!qId) return false;
    const val = responses[qId];
    return val === false ? false : valueTokens(val).length > 0;
  }

  // A rule this reader does not understand shows the question rather than hiding data.
  return true;
}

export function evaluateRelevant(relevant: string | null | undefined, responses: Responses, map: NameToIdMap): boolean {
  const expr = (relevant ?? "").trim();
  if (!expr) return true;
  return expr
    .split(/\s+or\s+/i)
    .some((orPart) => orPart.split(/\s+and\s+/i).every((andPart) => evalSingleCondition(andPart, responses, map)));
}
