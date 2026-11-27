export class FormulaError extends Error { constructor(code) { super(code); this.code = code; } }

const TOKEN = /\s*(?:(\d+\.?\d*|\.\d+)|([A-Za-z]+\d+:[A-Za-z]+\d+)|([A-Za-z]+\d+)|([A-Za-z_][A-Za-z0-9_]*)|(<=|>=|<>|[-+*/^(),<>=]))/y;

export function tokenize(src) {
  const out = []; TOKEN.lastIndex = 0; let pos = 0;
  while (pos < src.length) {
    if (/^\s*$/.test(src.slice(pos))) break;
    TOKEN.lastIndex = pos; const m = TOKEN.exec(src); if (!m) throw new FormulaError('#ERR!');
    pos = TOKEN.lastIndex;
    if (m[1] !== undefined) out.push({ t: 'num', v: Number(m[1]) });
    else if (m[2]) out.push({ t: 'range', v: m[2].toUpperCase() });
    else if (m[3]) out.push({ t: 'ref', v: m[3].toUpperCase() });
    else if (m[4]) out.push({ t: 'name', v: m[4].toUpperCase() });
    else out.push({ t: 'op', v: m[5] });
  }
  return out;
}

const PREC = { '=': 1, '<>': 1, '<': 1, '>': 1, '<=': 1, '>=': 1, '+': 2, '-': 2, '*': 3, '/': 3, '^': 4 };

export function parse(src) {
  const toks = tokenize(src); let i = 0;
  const peek = () => toks[i], next = () => toks[i++];
  const isOp = (v) => peek() && peek().t === 'op' && peek().v === v;
  function expr(min) {
    let left = unary();
    for (;;) {
      const t = peek(); if (!t || t.t !== 'op' || !(t.v in PREC) || PREC[t.v] < min) return left;
      next(); const right = expr(t.v === '^' ? PREC[t.v] : PREC[t.v] + 1); left = { k: 'bin', op: t.v, a: left, b: right };
    }
  }
  function unary() { if (isOp('-')) { next(); return { k: 'neg', a: expr(4) }; } if (isOp('+')) { next(); return unary(); } return atom(); }
  function atom() {
    const t = next(); if (!t) throw new FormulaError('#ERR!');
    if (t.t === 'num') return { k: 'num', v: t.v };
    if (t.t === 'ref') return { k: 'ref', v: t.v };
    if (t.t === 'range') return { k: 'range', v: t.v };
    if (t.t === 'name') {
      if (!isOp('(')) throw new FormulaError('#NAME?'); next(); const args = [];
      if (!isOp(')')) { for (;;) { args.push(expr(1)); if (isOp(',')) { next(); continue; } break; } }
      if (!isOp(')')) throw new FormulaError('#ERR!'); next(); return { k: 'fn', name: t.v, args };
    }
    if (t.v === '(') { const e = expr(1); if (!isOp(')')) throw new FormulaError('#ERR!'); next(); return e; }
    throw new FormulaError('#ERR!');
  }
  const ast = expr(1); if (i < toks.length) throw new FormulaError('#ERR!'); return ast;
}

export const colToNum = (c) => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
export const numToCol = (n) => { let s = ''; while (n > 0) { s = String.fromCharCode(65 + ((n - 1) % 26)) + s; n = Math.floor((n - 1) / 26); } return s; };
export function splitRef(ref) { const m = /^([A-Z]+)(\d+)$/.exec(ref); return { col: colToNum(m[1]), row: Number(m[2]) }; }
export function expandRange(r) {
  const [a, b] = r.split(':').map(splitRef), out = [];
  for (let row = Math.min(a.row, b.row); row <= Math.max(a.row, b.row); row++) for (let col = Math.min(a.col, b.col); col <= Math.max(a.col, b.col); col++) out.push(numToCol(col) + row);
  return out;
}

export function refsOf(ast, acc = new Set()) {
  if (ast.k === 'ref') acc.add(ast.v); else if (ast.k === 'range') expandRange(ast.v).forEach((x) => acc.add(x));
  else if (ast.k === 'bin') { refsOf(ast.a, acc); refsOf(ast.b, acc); } else if (ast.k === 'neg') refsOf(ast.a, acc); else if (ast.k === 'fn') ast.args.forEach((a) => refsOf(a, acc));
  return acc;
}

const nums = (vals) => vals.flat().filter((v) => typeof v === 'number');
const FN = {
  SUM: (a) => nums(a).reduce((s, x) => s + x, 0),
  AVERAGE: (a) => { const n = nums(a); if (!n.length) throw new FormulaError('#DIV/0!'); return n.reduce((s, x) => s + x, 0) / n.length; },
  MIN: (a) => Math.min(...nums(a)), MAX: (a) => Math.max(...nums(a)), COUNT: (a) => nums(a).length,
  ABS: (a) => Math.abs(a[0]), ROUND: (a) => { const f = 10 ** (a[1] ?? 0); return Math.round(a[0] * f) / f; },
  IF: (a) => (a[0] ? a[1] : (a[2] ?? 0)),
};

// get(ref) returns a number or throws FormulaError. Empty cells are 0 in arithmetic and skipped by SUM-style functions.
export function evaluate(ast, get) {
  switch (ast.k) {
    case 'num': return ast.v;
    case 'ref': { const v = get(ast.v); return v === null ? 0 : v; }
    case 'range': return expandRange(ast.v).map(get).filter((v) => v !== null);
    case 'neg': return -evaluate(ast.a, get);
    case 'bin': {
      const a = evaluate(ast.a, get), b = evaluate(ast.b, get);
      switch (ast.op) {
        case '+': return a + b; case '-': return a - b; case '*': return a * b; case '^': return a ** b;
        case '/': if (b === 0) throw new FormulaError('#DIV/0!'); return a / b;
        case '=': return a === b ? 1 : 0; case '<>': return a !== b ? 1 : 0; case '<': return a < b ? 1 : 0; case '>': return a > b ? 1 : 0; case '<=': return a <= b ? 1 : 0; case '>=': return a >= b ? 1 : 0;
      }
      throw new FormulaError('#ERR!');
    }
    case 'fn': { const f = FN[ast.name]; if (!f) throw new FormulaError('#NAME?'); return f(ast.args.map((x) => evaluate(x, get))); }
  }
  throw new FormulaError('#ERR!');
}
