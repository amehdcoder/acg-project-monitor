// The rules a KoboToolbox form writes for its questions (when one shows, what counts as a valid answer, which
// choices are offered), worked out the way KoboCollect does. Covers the XLSForm expressions forms use day to day;
// a rule using anything else raises UnknownRule, and the form then treats the question as shown and valid.

export type Value = string | number | boolean;

export class UnknownRule extends Error {}

export interface RuleContext {
  /** The answer to another question, as the text KoboToolbox would hold; "" when unanswered. */
  get: (name: string) => string;
  /** The answer being checked, for "." in a constraint. */
  self?: string | undefined;
  /** A word standing on its own: a column of the choice being filtered. */
  bare?: ((name: string) => string | undefined) | undefined;
  /** How many copies of a repeat there are. */
  count?: ((name: string) => number) | undefined;
  /** Which copy of the nearest repeat this is, from 1. */
  position?: number | undefined;
  now?: Date | undefined;
}

type Token = { t: "num"; v: number } | { t: "str"; v: string } | { t: "var"; v: string } | { t: "name"; v: string } | { t: "op"; v: string } | { t: "dot" };

type Ast =
  | { k: "lit"; v: Value }
  | { k: "var"; name: string }
  | { k: "bare"; name: string }
  | { k: "self" }
  | { k: "call"; name: string; args: Ast[] }
  | { k: "bin"; op: string; a: Ast; b: Ast }
  | { k: "neg"; a: Ast };

function tokens(source: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < source.length) {
    const ch = source[i] as string;
    if (/\s/.test(ch)) {
      i++;
    } else if (ch === "'" || ch === '"') {
      const end = source.indexOf(ch, i + 1);
      if (end < 0) throw new UnknownRule("unclosed text");
      out.push({ t: "str", v: source.slice(i + 1, end) });
      i = end + 1;
    } else if (ch === "$" && source[i + 1] === "{") {
      const end = source.indexOf("}", i);
      if (end < 0) throw new UnknownRule("unclosed name");
      out.push({ t: "var", v: source.slice(i + 2, end).trim() });
      i = end + 1;
    } else if (/\d/.test(ch) || (ch === "." && /\d/.test(source[i + 1] ?? ""))) {
      const found = /^\d*\.?\d+/.exec(source.slice(i));
      const text = found?.[0] ?? ch;
      out.push({ t: "num", v: Number(text) });
      i += text.length;
    } else if (ch === ".") {
      if (source[i + 1] === ".") throw new UnknownRule("a path to another question");
      out.push({ t: "dot" });
      i++;
    } else if (ch === "!" && source[i + 1] === "=") {
      out.push({ t: "op", v: "!=" });
      i += 2;
    } else if ((ch === "<" || ch === ">") && source[i + 1] === "=") {
      out.push({ t: "op", v: `${ch}=` });
      i += 2;
    } else if ("=<>+-*(),".includes(ch)) {
      out.push({ t: "op", v: ch });
      i++;
    } else if (/[A-Za-z_]/.test(ch)) {
      const found = /^[A-Za-z_][\w.:-]*/.exec(source.slice(i));
      let text = found?.[0] ?? ch;
      // "a -1" is never written "a-1" in a form, but a name can end where a minus begins.
      while (text.endsWith("-") || text.endsWith(".")) text = text.slice(0, -1);
      out.push({ t: "name", v: text });
      i += text.length;
    } else {
      throw new UnknownRule(`"${ch}"`);
    }
  }
  return out;
}

const WORD_OPS = new Set(["and", "or", "div", "mod"]);

function parse(source: string): Ast {
  const list = tokens(source);
  let at = 0;
  const peek = () => list[at];
  const isOp = (value: string) => {
    const token = peek();
    return !!token && ((token.t === "op" && token.v === value) || (token.t === "name" && WORD_OPS.has(value) && token.v === value));
  };
  const take = (value: string) => {
    if (!isOp(value)) return false;
    at++;
    return true;
  };
  const level = (next: () => Ast, ops: string[]) => (): Ast => {
    let left = next();
    for (;;) {
      const op = ops.find(isOp);
      if (!op) return left;
      at++;
      left = { k: "bin", op, a: left, b: next() };
    }
  };
  const primary = (): Ast => {
    const token = peek();
    if (!token) throw new UnknownRule("an unfinished rule");
    at++;
    if (token.t === "num") return { k: "lit", v: token.v };
    if (token.t === "str") return { k: "lit", v: token.v };
    if (token.t === "var") return { k: "var", name: token.v };
    if (token.t === "dot") return { k: "self" };
    if (token.t === "op" && token.v === "(") {
      const inner = or();
      if (!take(")")) throw new UnknownRule("an unclosed bracket");
      return inner;
    }
    if (token.t === "op" && token.v === "-") return { k: "neg", a: primary() };
    if (token.t === "name") {
      if (!take("(")) return { k: "bare", name: token.v };
      const args: Ast[] = [];
      if (!take(")")) {
        do args.push(or());
        while (take(","));
        if (!take(")")) throw new UnknownRule("an unclosed bracket");
      }
      return { k: "call", name: token.v.toLowerCase(), args };
    }
    throw new UnknownRule("a misplaced sign");
  };
  const times = level(primary, ["*", "div", "mod"]);
  const plus = level(times, ["+", "-"]);
  const compare = level(plus, ["<=", ">=", "<", ">"]);
  const equal = level(compare, ["=", "!="]);
  const and = level(equal, ["and"]);
  const or: () => Ast = level(and, ["or"]);
  const tree = or();
  if (at < list.length) throw new UnknownRule("more than one rule");
  return tree;
}

const DAY = 86_400_000;
const DATE = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}(?:\.\d+)?))?)?/;

/** A value as a number, the way XPath reads it; a date counts in days, so dates compare. */
export function toNumber(value: Value): number {
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  const trimmed = value.trim();
  if (!trimmed) return Number.NaN;
  const date = DATE.exec(trimmed);
  if (date) {
    const whole = Date.UTC(Number(date[1]), Number(date[2]) - 1, Number(date[3])) / DAY;
    return date[4] ? whole + (Number(date[4]) * 3600 + Number(date[5]) * 60 + Number(date[6] ?? 0)) / 86_400 : whole;
  }
  return Number(trimmed);
}

export function toText(value: Value): string {
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") return Number.isNaN(value) ? "" : String(value);
  return value;
}

export function truthy(value: Value): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0 && !Number.isNaN(value);
  return value.length > 0;
}

const two = (value: number) => String(value).padStart(2, "0");
export const dayOf = (date: Date): string => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;

const picked = (value: Value): string[] => toText(value).split(/\s+/).filter(Boolean);

function call(name: string, args: Ast[], context: RuleContext): Value {
  const arg = (index: number): Value => {
    const node = args[index];
    if (!node) throw new UnknownRule(`${name} with too few parts`);
    return run(node, context);
  };
  const text = (index: number) => toText(arg(index));
  const number = (index: number) => toNumber(arg(index));
  switch (name) {
    case "selected":
      return picked(arg(0)).includes(text(1));
    case "count-selected":
      return picked(arg(0)).length;
    case "selected-at":
      return picked(arg(0))[number(1)] ?? "";
    case "not":
      return !truthy(arg(0));
    case "true":
      return true;
    case "false":
      return false;
    case "boolean":
      return truthy(arg(0));
    case "if":
      return truthy(arg(0)) ? arg(1) : arg(2);
    case "concat":
      return args.map((_, index) => text(index)).join("");
    case "string":
      return text(0);
    case "string-length":
      return text(0).length;
    case "number":
      return number(0);
    case "int":
      return Math.trunc(number(0));
    case "round": {
      const places = args.length > 1 ? number(1) : 0;
      const scale = 10 ** places;
      return Math.round(number(0) * scale) / scale;
    }
    case "abs":
      return Math.abs(number(0));
    case "pow":
      return number(0) ** number(1);
    case "min":
      return Math.min(...args.map((_, index) => number(index)));
    case "max":
      return Math.max(...args.map((_, index) => number(index)));
    case "coalesce":
      return text(0) || text(1);
    case "contains":
      return text(0).includes(text(1));
    case "starts-with":
      return text(0).startsWith(text(1));
    case "ends-with":
      return text(0).endsWith(text(1));
    case "substr":
      return args.length > 2 ? text(0).slice(number(1), number(2)) : text(0).slice(number(1));
    case "normalize-space":
      return text(0).trim().replace(/\s+/g, " ");
    case "regex": {
      let pattern: RegExp;
      try {
        pattern = new RegExp(text(1));
      } catch {
        throw new UnknownRule("a pattern this app cannot read");
      }
      return pattern.test(text(0));
    }
    case "today":
      return dayOf(context.now ?? new Date());
    case "now":
      return (context.now ?? new Date()).toISOString();
    case "date":
    case "date-time":
    case "format-date":
    case "format-date-time":
    case "once":
      return arg(0);
    case "position":
      if (context.position === undefined) throw new UnknownRule("position outside a repeat");
      return context.position;
    case "count": {
      const node = args[0];
      if (!node || node.k !== "var" || !context.count) throw new UnknownRule("count");
      return context.count(node.name);
    }
    default:
      throw new UnknownRule(`${name}()`);
  }
}

function run(node: Ast, context: RuleContext): Value {
  switch (node.k) {
    case "lit":
      return node.v;
    case "var":
      return context.get(node.name);
    case "bare":
      return context.bare?.(node.name) ?? "";
    case "self":
      return context.self ?? "";
    case "neg":
      return -toNumber(run(node.a, context));
    case "call":
      return call(node.name, node.args, context);
    case "bin": {
      if (node.op === "and") return truthy(run(node.a, context)) && truthy(run(node.b, context));
      if (node.op === "or") return truthy(run(node.a, context)) || truthy(run(node.b, context));
      const a = run(node.a, context);
      const b = run(node.b, context);
      if (node.op === "=" || node.op === "!=") {
        const same =
          typeof a === "boolean" || typeof b === "boolean" ? truthy(a) === truthy(b) : typeof a === "number" || typeof b === "number" ? toNumber(a) === toNumber(b) : a === b;
        return node.op === "=" ? same : !same;
      }
      const x = toNumber(a);
      const y = toNumber(b);
      switch (node.op) {
        case "<":
          return x < y;
        case "<=":
          return x <= y;
        case ">":
          return x > y;
        case ">=":
          return x >= y;
        case "+":
          return x + y;
        case "-":
          return x - y;
        case "*":
          return x * y;
        case "div":
          return x / y;
        default:
          return x % y;
      }
    }
  }
}

const compiled = new Map<string, Ast | UnknownRule>();

function compile(rule: string): Ast {
  let held = compiled.get(rule);
  if (!held) {
    try {
      held = parse(rule);
    } catch (error) {
      held = error instanceof UnknownRule ? error : new UnknownRule("a rule this app cannot read");
    }
    compiled.set(rule, held);
  }
  if (held instanceof UnknownRule) throw held;
  return held;
}

/** Works a rule out. Throws UnknownRule for one this app does not know. */
export function evaluate(rule: string, context: RuleContext): Value {
  return run(compile(rule), context);
}

/** Whether this app can work a rule out at all, checked once when a form is opened. */
export function knowsRule(rule: string): boolean {
  try {
    evaluate(rule, { get: () => "", self: "", bare: () => "", count: () => 0, position: 1 });
    return true;
  } catch (error) {
    return !(error instanceof UnknownRule);
  }
}

/** The names a rule reads, so a changed answer can find the questions that depend on it. */
export function namesIn(rule: string): string[] {
  return [...rule.matchAll(/\$\{([^}]+)\}/g)].map((found) => (found[1] ?? "").trim());
}
