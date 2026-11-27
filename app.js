import { Sheet } from './src/sheet.js';
import { numToCol } from './src/formula.js';
import { BUDGET } from './src/sample.js';

const $ = (id) => document.getElementById(id);
const COLS = 6, ROWS = 14, sheet = new Sheet();
BUDGET.forEach(([r, v]) => sheet.set(r, v));
let sel = 'B9';

const fmt = (n) => (Number.isInteger(n) ? n.toLocaleString('en-US') : String(Math.round(n * 100) / 100));
function cell(ref) {
  const raw = sheet.cells.get(ref)?.raw ?? '', { value, error } = sheet.get(ref);
  const cls = error ? 'err' : typeof value === 'number' ? 'num' : 'txt', hd = /^[A-F]1$/.test(ref) || /^A\d+$/.test(ref) ? ' hd' : '';
  return `<td data-r="${ref}" class="${cls}${hd}${ref === sel ? ' sel' : ''}"><div>${error ? error : value === null ? '' : typeof value === 'number' ? fmt(value) : value.replace(/[<>&]/g, '')}</div></td>`;
}
function draw() {
  $('grid').innerHTML = '<tr><th class="rn"></th>' + Array.from({ length: COLS }, (_, c) => `<th>${numToCol(c + 1)}</th>`).join('') + '</tr>'
    + Array.from({ length: ROWS }, (_, r) => `<tr><th class="rn">${r + 1}</th>` + Array.from({ length: COLS }, (_, c) => cell(numToCol(c + 1) + (r + 1))).join('') + '</tr>').join('');
  $('ref').textContent = sel; $('bar').value = sheet.cells.get(sel)?.raw ?? ''; $('msg').textContent = sheet.get(sel).error || '';
}
function pick(ref) { sel = ref; draw(); $('bar').focus(); }
$('grid').addEventListener('click', (e) => { const td = e.target.closest('td'); if (td) pick(td.dataset.r); });
$('bar').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { sheet.set(sel, $('bar').value); const m = /^([A-Z]+)(\d+)$/.exec(sel); sel = m[1] + Math.min(ROWS, +m[2] + 1); draw(); $('bar').focus(); $('bar').select(); }
  if (e.key === 'Escape') { draw(); }
});
$('theme').onclick = () => { const d = document.documentElement; d.dataset.theme = d.dataset.theme === 'dark' ? '' : 'dark'; };
draw(); window.__ready = true;
