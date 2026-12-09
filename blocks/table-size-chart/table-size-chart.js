import { createOptimizedPicture } from '../../scripts/aem.js';

/**
 * table-size-chart
 * Rows become table rows; the first row is the header row.
 * alt: no header row (plain grid, e.g. image beside a letter/text).
 */
export default function decorate(block) {
  const hasHeader = !block.classList.contains('alt');
  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const tbody = document.createElement('tbody');

  const rows = [...block.children].filter((row) => row.children.length);
  const maxCols = rows.reduce((n, row) => Math.max(n, row.children.length), 0);

  rows.forEach((row, i) => {
    const tr = document.createElement('tr');
    const isHead = hasHeader && i === 0;
    const cells = [...row.children];
    cells.forEach((cell, c) => {
      const el = document.createElement(isHead ? 'th' : 'td');
      if (isHead) el.scope = 'col';
      if (c === cells.length - 1 && cells.length < maxCols) el.colSpan = maxCols - cells.length + 1;
      el.append(...cell.childNodes);
      tr.append(el);
    });
    (isHead ? thead : tbody).append(tr);
  });

  if (thead.children.length) table.append(thead);
  table.append(tbody);

  table.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '750' }]));
  });

  const wrapper = document.createElement('div');
  wrapper.className = 'table-size-chart-scroll';
  wrapper.append(table);
  block.replaceChildren(wrapper);
}
