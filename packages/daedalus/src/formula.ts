// Safe formula language: numbers, identifiers, arithmetic, comparisons, logic and a
// whitelist of functions. No strings, property access, assignment or other calls.

export const MAX_EXPR_LENGTH = 500;

export const FUNCTIONS: Readonly<Record<string, { arity: number | [number, number] }>> = {
  min: { arity: [2, 8] },
  max: { arity: [2, 8] },
  round: { arity: [1, 2] },
  floor: { arity: 1 },
  ceil: { arity: 1 },
  abs: { arity: 1 },
  pow: { arity: 2 },
  sqrt: { arity: 1 },
  log: { arity: 1 },
  exp: { arity: 1 },
  iif: { arity: 3 },
};

export type Node =
  | { t: 'num'; v: number }
  | { t: 'var'; name: string }
  | { t: 'un'; op: '-' | '!'; a: Node }
  | { t: 'bin'; op: string; a: Node; b: Node }
  | { t: 'call'; fn: string; args: Node[] };

export class FormulaError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

type Token = { k: 'num' | 'id' | 'op' | 'end'; s: string; v?: number };

const OPS = [
  '<=',
  '>=',
  '==',
  '!=',
  '&&',
  '||',
  '+',
  '-',
  '*',
  '/',
  '%',
  '<',
  '>',
  '!',
  '(',
  ')',
  ',',
];

function tokenize(src: string): Token[] {
  if (src.length > MAX_EXPR_LENGTH) {
    throw new FormulaError(
      'E_EXPR_TOO_LONG',
      `Formula is longer than ${MAX_EXPR_LENGTH} characters`,
    );
  }
  const out: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src.charAt(i);
    if (c === ' ' || c === '\t' || c === '\n') {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      const m = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i.exec(src.slice(i));
      if (!m) throw new FormulaError('E_FORBIDDEN_TOKEN', `Unexpected "${c}"`);
      out.push({ k: 'num', s: m[0], v: Number(m[0]) });
      i += m[0].length;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i));
      const word = m ? m[0] : c;
      out.push({ k: 'id', s: word });
      i += word.length;
      continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (!op)
      throw new FormulaError('E_FORBIDDEN_TOKEN', `Character "${c}" is not allowed in formulas`);
    out.push({ k: 'op', s: op });
    i += op.length;
  }
  out.push({ k: 'end', s: '' });
  return out;
}

const PRECEDENCE: Record<string, number> = {
  '||': 1,
  '&&': 2,
  '==': 3,
  '!=': 3,
  '<': 4,
  '<=': 4,
  '>': 4,
  '>=': 4,
  '+': 5,
  '-': 5,
  '*': 6,
  '/': 6,
  '%': 6,
};

const MAX_DEPTH = 40;

export function parseFormula(src: string): Node {
  const tokens = tokenize(src);
  let pos = 0;
  const peek = (): Token => tokens[pos] ?? { k: 'end', s: '' };
  const next = (): Token => {
    const t = peek();
    pos += 1;
    return t;
  };
  const expectOp = (s: string): void => {
    const t = next();
    if (t.k !== 'op' || t.s !== s) throw new FormulaError('E_SYNTAX', `Expected "${s}"`);
  };

  const parseUnary = (depth: number): Node => {
    if (depth > MAX_DEPTH) throw new FormulaError('E_SYNTAX', 'Formula is nested too deeply');
    const t = peek();
    if (t.k === 'op' && (t.s === '-' || t.s === '!')) {
      next();
      return { t: 'un', op: t.s, a: parseUnary(depth + 1) };
    }
    return parsePrimary(depth + 1);
  };

  const parsePrimary = (depth: number): Node => {
    const t = next();
    if (t.k === 'num') return { t: 'num', v: t.v ?? 0 };
    if (t.k === 'id') {
      if (peek().k === 'op' && peek().s === '(') {
        next();
        const args: Node[] = [];
        if (!(peek().k === 'op' && peek().s === ')')) {
          args.push(parseBinary(1, depth + 1));
          while (peek().k === 'op' && peek().s === ',') {
            next();
            args.push(parseBinary(1, depth + 1));
          }
        }
        expectOp(')');
        return { t: 'call', fn: t.s, args };
      }
      return { t: 'var', name: t.s };
    }
    if (t.k === 'op' && t.s === '(') {
      const inner = parseBinary(1, depth + 1);
      expectOp(')');
      return inner;
    }
    throw new FormulaError(
      'E_SYNTAX',
      t.k === 'end' ? 'Formula ended unexpectedly' : `Unexpected "${t.s}"`,
    );
  };

  const parseBinary = (minPrec: number, depth: number): Node => {
    if (depth > MAX_DEPTH) throw new FormulaError('E_SYNTAX', 'Formula is nested too deeply');
    let left = parseUnary(depth + 1);
    for (;;) {
      const t = peek();
      const prec = t.k === 'op' ? PRECEDENCE[t.s] : undefined;
      if (prec === undefined || prec < minPrec) return left;
      next();
      const right = parseBinary(prec + 1, depth + 1);
      left = { t: 'bin', op: t.s, a: left, b: right };
    }
  };

  const ast = parseBinary(1, 0);
  if (peek().k !== 'end') throw new FormulaError('E_SYNTAX', `Unexpected "${peek().s}"`);
  return ast;
}

export function collectVars(node: Node, into: Set<string> = new Set()): Set<string> {
  switch (node.t) {
    case 'var':
      into.add(node.name);
      break;
    case 'un':
      collectVars(node.a, into);
      break;
    case 'bin':
      collectVars(node.a, into);
      collectVars(node.b, into);
      break;
    case 'call':
      node.args.forEach((a) => collectVars(a, into));
      break;
    default:
      break;
  }
  return into;
}

export function checkCalls(node: Node): FormulaError | null {
  switch (node.t) {
    case 'un':
      return checkCalls(node.a);
    case 'bin':
      return checkCalls(node.a) ?? checkCalls(node.b);
    case 'call': {
      const def = Object.hasOwn(FUNCTIONS, node.fn) ? FUNCTIONS[node.fn] : undefined;
      if (!def) return new FormulaError('E_UNKNOWN_FUNCTION', `Unknown function "${node.fn}"`);
      const [lo, hi] = Array.isArray(def.arity) ? def.arity : [def.arity, def.arity];
      if (node.args.length < lo || node.args.length > hi) {
        return new FormulaError(
          'E_ARITY',
          `${node.fn} takes ${lo === hi ? lo : `${lo} to ${hi}`} argument(s)`,
        );
      }
      for (const a of node.args) {
        const e = checkCalls(a);
        if (e) return e;
      }
      return null;
    }
    default:
      return null;
  }
}

const bool = (b: boolean): number => (b ? 1 : 0);

export function evaluate(node: Node, vars: Readonly<Record<string, number>>): number {
  switch (node.t) {
    case 'num':
      return node.v;
    case 'var':
      return Object.hasOwn(vars, node.name) ? (vars[node.name] ?? Number.NaN) : Number.NaN;
    case 'un': {
      const a = evaluate(node.a, vars);
      return node.op === '-' ? -a : bool(a === 0);
    }
    case 'bin': {
      const a = evaluate(node.a, vars);
      const b = evaluate(node.b, vars);
      switch (node.op) {
        case '+':
          return a + b;
        case '-':
          return a - b;
        case '*':
          return a * b;
        case '/':
          return b === 0 ? Number.NaN : a / b;
        case '%':
          return b === 0 ? Number.NaN : a % b;
        case '<':
          return bool(a < b);
        case '<=':
          return bool(a <= b);
        case '>':
          return bool(a > b);
        case '>=':
          return bool(a >= b);
        case '==':
          return bool(a === b);
        case '!=':
          return bool(a !== b);
        case '&&':
          return bool(a !== 0 && b !== 0);
        case '||':
          return bool(a !== 0 || b !== 0);
        default:
          return Number.NaN;
      }
    }
    case 'call': {
      if (node.fn === 'iif') {
        const [c, x, y] = node.args;
        if (!c || !x || !y) return Number.NaN;
        return evaluate(c, vars) !== 0 ? evaluate(x, vars) : evaluate(y, vars);
      }
      const a = node.args.map((n) => evaluate(n, vars));
      const x = a[0] ?? Number.NaN;
      switch (node.fn) {
        case 'min':
          return Math.min(...a);
        case 'max':
          return Math.max(...a);
        case 'round': {
          const d = a[1] ?? 0;
          const f = 10 ** Math.max(0, Math.min(10, Math.trunc(d)));
          return Math.round(x * f) / f;
        }
        case 'floor':
          return Math.floor(x);
        case 'ceil':
          return Math.ceil(x);
        case 'abs':
          return Math.abs(x);
        case 'pow':
          return x ** (a[1] ?? Number.NaN);
        case 'sqrt':
          return x < 0 ? Number.NaN : Math.sqrt(x);
        case 'log':
          return x <= 0 ? Number.NaN : Math.log(x);
        case 'exp':
          return Math.exp(x);
        default:
          return Number.NaN;
      }
    }
  }
}
