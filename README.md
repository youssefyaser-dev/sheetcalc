# SheetCalc

A spreadsheet engine with a small grid on top. The engine is two files, the page is one.

![Budget sheet](docs/screenshots/budget.png)

## Formulas (`src/formula.js`)
- Numbers, cell references (`B2`), ranges (`B2:D6`), parentheses and unary minus.
- Operators `+ - * / ^` with the usual precedence (`^` is right associative) and the comparisons `= <> < > <= >=`, which give 1 or 0.
- `SUM AVERAGE MIN MAX COUNT ABS ROUND IF`.
- Empty cells count as 0 in arithmetic and are skipped inside ranges.
- Errors are values: `#DIV/0!`, `#NAME?`, `#VALUE!` (text used as a number), `#ERR!` (bad syntax), `#CYCLE!`.

The parser is a small precedence climber that builds a tree. `refsOf(tree)` lists the cells a formula reads.

## Sheet (`src/sheet.js`)
```js
const s = new Sheet();
s.set('A1', '4'); s.set('A2', '=A1*10');
s.get('A2'); // { value: 40, error: null }
s.set('A1', '5');
s.get('A2'); // { value: 50, error: null }
```
Results are cached. Changing a cell clears the cache for it and for everything that depends on it, directly or through other cells. Rewriting a formula first removes its old dependencies. A cell that depends on itself, or on a loop, gets `#CYCLE!`, and so does everything downstream of it. Break the loop and they all recover.

## Run
```
npm test
npm start   # http://localhost:8796
```
