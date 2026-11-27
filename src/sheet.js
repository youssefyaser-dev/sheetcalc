import { parse, evaluate, refsOf, FormulaError } from './formula.js';

export class Sheet {
  constructor() { this.cells = new Map(); this.cache = new Map(); this.users = new Map(); }

  set(ref, raw) {
    ref = ref.toUpperCase(); raw = String(raw ?? '').trim();
    for (const d of this.deps(ref)) this.users.get(d)?.delete(ref);
    if (raw === '') { this.cells.delete(ref); } else {
      const cell = { raw };
      if (raw[0] === '=') { try { cell.ast = parse(raw.slice(1)); cell.deps = [...refsOf(cell.ast)]; } catch (e) { if (!(e instanceof FormulaError)) throw e; cell.parseError = e.code; cell.deps = []; } }
      else if (raw !== '' && !Number.isNaN(Number(raw))) cell.num = Number(raw);
      this.cells.set(ref, cell);
      for (const d of cell.deps || []) { if (!this.users.has(d)) this.users.set(d, new Set()); this.users.get(d).add(ref); }
    }
    this.#invalidate(ref);
  }
  deps(ref) { return this.cells.get(ref)?.deps || []; }
  #invalidate(ref, seen = new Set()) { if (seen.has(ref)) return; seen.add(ref); this.cache.delete(ref); for (const u of this.users.get(ref) || []) this.#invalidate(u, seen); }

  // { value, error } where value is a number, a string or null for an empty cell.
  get(ref) { return this.#resolve(ref.toUpperCase(), []); }
  #resolve(ref, stack) {
    if (stack.includes(ref)) return { value: null, error: '#CYCLE!' };
    if (this.cache.has(ref)) return this.cache.get(ref);
    const r = this.#compute(ref, [...stack, ref]); this.cache.set(ref, r); return r;
  }
  #compute(ref, stack) {
    const c = this.cells.get(ref); if (!c) return { value: null, error: null };
    if (c.parseError) return { value: null, error: c.parseError };
    if (c.num !== undefined) return { value: c.num, error: null };
    if (!c.ast) return { value: c.raw, error: null };
    try {
      const v = evaluate(c.ast, (r) => {
        const x = this.#resolve(r, stack); if (x.error) throw new FormulaError(x.error);
        if (typeof x.value === 'string') throw new FormulaError('#VALUE!'); return x.value;
      });
      if (Array.isArray(v)) throw new FormulaError('#VALUE!');
      return { value: v, error: null };
    } catch (e) { if (e instanceof FormulaError) return { value: null, error: e.code }; throw e; }
  }
}
