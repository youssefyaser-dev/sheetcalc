import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, tokenize, evaluate, expandRange, refsOf, numToCol, colToNum, FormulaError } from '../src/formula.js';
import { Sheet } from '../src/sheet.js';
import { BUDGET } from '../src/sample.js';

const calc = (s, get = () => null) => evaluate(parse(s), get);

test('arithmetic precedence and parentheses', () => {
  assert.equal(calc('1+2*3'), 7); assert.equal(calc('(1+2)*3'), 9); assert.equal(calc('10-4-3'), 3); assert.equal(calc('8/4/2'), 1);
});
test('power is right associative and binds tighter than unary minus', () => {
  assert.equal(calc('2^3^2'), 512); assert.equal(calc('-2^2'), -4); assert.equal(calc('2*-3'), -6);
});
test('comparisons give 1 or 0', () => {
  assert.deepEqual(['1<2', '2<=1', '3=3', '3<>3', '1+1>=2'].map((x) => calc(x)), [1, 0, 1, 0, 1]);
});
test('tokenizer reads refs, ranges and decimals', () => {
  assert.deepEqual(tokenize('A1+b2:C3*.5').map((t) => t.t), ['ref', 'op', 'range', 'op', 'num']);
});
test('column letters', () => {
  assert.equal(colToNum('AA'), 27); assert.equal(numToCol(27), 'AA'); assert.equal(numToCol(26), 'Z');
});
test('ranges expand row by row, either corner first', () => {
  assert.deepEqual(expandRange('A1:B2'), ['A1', 'B1', 'A2', 'B2']); assert.deepEqual(expandRange('B2:A1'), ['A1', 'B1', 'A2', 'B2']);
});
test('refsOf finds every reference', () => {
  assert.deepEqual([...refsOf(parse('A1+SUM(B1:B2)*IF(C1>0,D1,2)'))].sort(), ['A1', 'B1', 'B2', 'C1', 'D1']);
});
test('functions', () => {
  const get = (r) => ({ A1: 4, A2: 6, A3: null }[r] ?? null);
  assert.equal(calc('SUM(A1:A3)', get), 10); assert.equal(calc('AVERAGE(A1:A3)', get), 5); assert.equal(calc('MAX(A1:A3,1)', get), 6);
  assert.equal(calc('COUNT(A1:A3)', get), 2); assert.equal(calc('ROUND(2.567,2)'), 2.57); assert.equal(calc('IF(1>2,5,9)'), 9); assert.equal(calc('ABS(-3)'), 3);
});
test('errors from the parser and evaluator', () => {
  assert.throws(() => parse('1+'), FormulaError); assert.throws(() => parse('(1'), FormulaError); assert.throws(() => parse('1 $ 2'), FormulaError);
  assert.throws(() => calc('1/0'), (e) => e.code === '#DIV/0!'); assert.throws(() => calc('FOO(1)'), (e) => e.code === '#NAME?'); assert.throws(() => parse('BAR'), (e) => e.code === '#NAME?');
});

test('sheet: numbers, text and formulas', () => {
  const s = new Sheet(); s.set('A1', '5'); s.set('A2', 'hello'); s.set('A3', '=A1*2');
  assert.deepEqual(s.get('A1'), { value: 5, error: null }); assert.equal(s.get('A2').value, 'hello'); assert.equal(s.get('A3').value, 10); assert.equal(s.get('Z9').value, null);
});
test('sheet: changing a cell updates everything that depends on it', () => {
  const s = new Sheet(); s.set('A1', '1'); s.set('B1', '=A1+1'); s.set('C1', '=B1*10'); assert.equal(s.get('C1').value, 20);
  s.set('A1', '4'); assert.equal(s.get('C1').value, 50);
});
test('sheet: rewriting a formula drops the old dependencies', () => {
  const s = new Sheet(); s.set('A1', '1'); s.set('A2', '2'); s.set('B1', '=A1'); s.get('B1'); s.set('B1', '=A2'); s.set('A1', '99');
  assert.equal(s.get('B1').value, 2);
});
test('sheet: cycles are reported, not looped', () => {
  const s = new Sheet(); s.set('A1', '=B1'); s.set('B1', '=A1'); s.set('C1', '=A1+1'); s.set('D1', '=D1');
  assert.equal(s.get('A1').error, '#CYCLE!'); assert.equal(s.get('B1').error, '#CYCLE!'); assert.equal(s.get('C1').error, '#CYCLE!'); assert.equal(s.get('D1').error, '#CYCLE!');
  s.set('B1', '5'); assert.equal(s.get('A1').value, 5); assert.equal(s.get('C1').value, 6);
});
test('sheet: errors travel through formulas', () => {
  const s = new Sheet(); s.set('A1', '=1/0'); s.set('A2', '=A1+1'); s.set('A3', 'abc'); s.set('A4', '=A3+1'); s.set('A5', '=1+');
  assert.equal(s.get('A2').error, '#DIV/0!'); assert.equal(s.get('A4').error, '#VALUE!'); assert.equal(s.get('A5').error, '#ERR!');
});
test('sheet: clearing a cell makes it empty again', () => {
  const s = new Sheet(); s.set('A1', '3'); s.set('A2', '=A1+1'); s.set('A1', ''); assert.equal(s.get('A2').value, 1);
});
test('budget sample computes', () => {
  const s = new Sheet(); BUDGET.forEach(([r, v]) => s.set(r, v));
  assert.equal(s.get('B9').value, 6500 + 3150 + 820 + 350 + 2250); assert.equal(s.get('B10').value, 15000 - 13070);
  assert.equal(s.get('E9').value, s.get('B9').value + s.get('C9').value + s.get('D9').value);
  assert.ok(['B', 'C', 'D'].every((c) => s.get(c + '10').error === null));
  assert.ok(Math.abs([2, 3, 4, 5, 6].reduce((t, r) => t + s.get('F' + r).value, 0) - 100) < 0.5);
});
