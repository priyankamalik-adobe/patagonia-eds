/* eslint-disable */
/* global WebImporter */

import VARIANTS_MAP from './variants-map.js';

// Catalog variant classes for this block (page -> catalog selector -> class), shared across templates.
const VARIANTS = VARIANTS_MAP['table-size-chart'] || {};

function pageKey(u) {
  try {
    const { origin, pathname } = new URL(u);
    return `${origin}${pathname.replace(/\/$/, '')}`;
  } catch (e) {
    return u || '';
  }
}

// Resolve the catalog variant class for this element: exact (page, selector) match first,
// then a DOM match of the page's selectors, then the page's single variant if it has only one.
function resolveVariant(element, document, params = {}) {
  const page = VARIANTS[pageKey(params.originalURL || '')];
  if (!page) return null;
  const idx = element.getAttribute ? element.getAttribute('data-excat-block') : null;
  const target = idx !== null && params.targets && params.targets.blocks
    ? params.targets.blocks[Number(idx)] : null;
  if (target && Object.prototype.hasOwnProperty.call(page, target.selector)) return page[target.selector];
  const hit = Object.entries(page).find(([sel]) => {
    try {
      const m = document.querySelector(sel);
      return m && (m === element || m.contains(element) || element.contains(m));
    } catch (e) {
      return false;
    }
  });
  if (hit) return hit[1];
  const values = [...new Set(Object.values(page))];
  return values.length === 1 ? values[0] : null;
}

function largestFromSrcset(srcset) {
  if (!srcset) return '';
  let best = '';
  let bestW = -1;
  srcset.split(/,\s+(?=\S)/).forEach((part) => {
    const [url, size] = part.trim().split(/\s+/);
    const w = parseInt(size, 10) || 0;
    if (url && w >= bestW) { best = url; bestW = w; }
  });
  return best;
}

function imageSrc(img) {
  const pic = img.closest('picture');
  const fromSources = pic ? [...pic.querySelectorAll('source')]
    .map((s) => largestFromSrcset(s.getAttribute('srcset') || s.getAttribute('data-srcset'))).find(Boolean) : '';
  const src = fromSources
    || img.getAttribute('data-src') || img.getAttribute('src')
    || largestFromSrcset(img.getAttribute('srcset') || img.getAttribute('data-srcset')) || '';
  return src.startsWith('data:') ? (img.getAttribute('data-src') || '') : src;
}

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'IFRAME', 'INPUT', 'SELECT', 'TEXTAREA', 'BUTTON', 'SOURCE', 'META', 'LINK']);
const INLINE_KEEP = { A: 'a', STRONG: 'strong', B: 'strong', EM: 'em', I: 'em', SUP: 'sup', SUB: 'sub', U: 'u', CODE: 'code' };
const BLOCK_TAGS = /^(P|DIV|LI|H[1-6]|UL|OL|SECTION|ARTICLE|BLOCKQUOTE)$/;

// Copy cell content as inline markup (text, strong/em, links, images); block boundaries become <br>.
function copyInline(document, node, target) {
  node.childNodes.forEach((child) => {
    if (child.nodeType === 3) {
      target.append(document.createTextNode(child.textContent.replace(/\s+/g, ' ')));
      return;
    }
    if (child.nodeType !== 1) return;
    const tag = child.tagName.toUpperCase();
    if (SKIP_TAGS.has(tag)) return;
    if (tag === 'IMG') {
      const src = imageSrc(child);
      if (src) {
        const img = document.createElement('img');
        img.src = src;
        img.alt = (child.getAttribute('alt') || '').trim();
        target.append(img);
      }
      return;
    }
    if (tag === 'BR') { target.append(document.createElement('br')); return; }
    if (INLINE_KEEP[tag]) {
      const el = document.createElement(INLINE_KEEP[tag]);
      if (tag === 'A') el.setAttribute('href', child.getAttribute('href') || '#');
      copyInline(document, child, el);
      if (el.textContent.trim() || el.querySelector('img')) target.append(el);
      return;
    }
    if (BLOCK_TAGS.test(tag) && target.textContent.trim()) target.append(document.createElement('br'));
    copyInline(document, child, target);
  });
  return target;
}

function trimNode(el) {
  const isBlank = (n) => n && ((n.nodeType === 3 && !n.textContent.trim()) || n.nodeName === 'BR');
  while (isBlank(el.firstChild)) el.firstChild.remove();
  while (isBlank(el.lastChild)) el.lastChild.remove();
  if (el.firstChild && el.firstChild.nodeType === 3) el.firstChild.textContent = el.firstChild.textContent.replace(/^\s+/, '');
  if (el.lastChild && el.lastChild.nodeType === 3) el.lastChild.textContent = el.lastChild.textContent.replace(/\s+$/, '');
  [...el.querySelectorAll('br')].forEach((br) => {
    let n = br.nextSibling;
    while (n && n.nodeType === 3 && !n.textContent.trim()) n = n.nextSibling;
    if (n && n.nodeName === 'BR') br.remove();
  });
  return el;
}

function cellContent(document, cell) {
  const holder = trimNode(copyInline(document, cell, document.createElement('div')));
  const nodes = [...holder.childNodes];
  if (!nodes.length) return '';
  if (nodes.length === 1 && nodes[0].nodeType === 3) return nodes[0].textContent;
  return nodes;
}

function isHidden(el) {
  const style = (el.getAttribute('style') || '').replace(/\s+/g, '');
  return el.hasAttribute('hidden')
    || /display:none|visibility:hidden/i.test(style)
    || /(^|\s)(d-none|hidden|sr-only|visually-hidden)(\s|$)/.test(el.getAttribute('class') || '');
}

function hiddenWithin(el, root) {
  let n = el;
  const stop = root.parentNode;
  while (n && n !== stop) {
    if (n.nodeType === 1 && isHidden(n)) return true;
    n = n.parentNode;
  }
  return false;
}

// Rows from a real <table> (ignoring nested tables).
function rowsFromTable(table) {
  return [...table.querySelectorAll('tr')]
    .filter((tr) => tr.closest('table') === table && !isHidden(tr))
    .map((tr) => ({
      cells: [...tr.children].filter((c) => /^(TD|TH)$/i.test(c.tagName)),
      inHead: !!tr.closest('thead'),
    }))
    .filter((r) => r.cells.length);
}

// Rows from an ARIA/div grid ([role=row] with cell roles).
function rowsFromGrid(grid) {
  const CELL = '[role="cell"],[role="gridcell"],[role="columnheader"],[role="rowheader"]';
  return [...grid.querySelectorAll('[role="row"]')]
    .filter((r) => !isHidden(r))
    .map((r) => ({
      cells: [...r.querySelectorAll(CELL)].filter((c) => c.closest('[role="row"]') === r),
      inHead: false,
    }))
    .filter((r) => r.cells.length);
}

function isHeaderCell(c) {
  return /^TH$/i.test(c.tagName) || c.getAttribute('role') === 'columnheader';
}

function hasContent(c) {
  return typeof c === 'string' ? !!c.trim() : c.length > 0;
}

// Block rows = table rows, block cells = table cells; colspans and short rows are padded.
function buildBlock(document, rows, variant, centered = false) {
  const kept = rows.map((r) => {
    const out = [];
    r.cells.forEach((c) => {
      out.push(cellContent(document, c));
      const span = parseInt(c.getAttribute('colspan'), 10) || 1;
      for (let i = 1; i < span; i += 1) out.push('');
    });
    return { src: r, out };
  }).filter((r) => r.out.some(hasContent));
  if (!kept.length) return null;

  const cells = kept.map((r) => r.out);
  const width = cells.reduce((n, r) => Math.max(n, r.length), 0);
  cells.forEach((r) => { while (r.length < width) r.push(''); });

  // header row: a <thead> row, or a first row made only of header cells
  const first = kept[0].src;
  const hasHeader = first.inHead || first.cells.every(isHeaderCell);
  const classes = [];
  if (!hasHeader) classes.push('alt');
  else if (variant && variant !== 'alt') classes.push(variant);
  // Source tables styled .text-center (e.g. men's/women's size guides) keep centred cells; default is left.
  if (centered) classes.push('centered');
  const name = classes.length ? `table-size-chart (${classes.join(', ')})` : 'table-size-chart';
  return WebImporter.Blocks.createBlock(document, { name, cells });
}

export default function parse(element, { document, params }) {
  const variant = resolveVariant(element, document, params);
  const out = [];

  let tables = element.tagName && element.tagName.toUpperCase() === 'TABLE'
    ? [element]
    : [...element.querySelectorAll('table')].filter((t) => {
      const outer = t.parentNode && t.parentNode.closest ? t.parentNode.closest('table') : null;
      return !outer || !element.contains(outer);
    });
  // unit toggles (in/cm): keep the visible tables; if every table is hidden, keep them all
  const visible = tables.filter((t) => !hiddenWithin(t, element));
  if (visible.length) tables = visible;

  tables.forEach((table) => {
    const caption = table.querySelector(':scope > caption');
    if (caption && !isHidden(caption) && caption.textContent.trim()) {
      const p = trimNode(copyInline(document, caption, document.createElement('p')));
      out.push(p);
    }
    const centered = Boolean(table.matches('.text-center') || table.closest('.text-center:not(.text-lg-start)')
      || table.querySelector('thead.text-center, tbody.text-center, tr.text-center, td.text-center, th.text-center'));
    const block = buildBlock(document, rowsFromTable(table), variant, centered);
    if (block) out.push(block);
  });

  if (!tables.length) {
    let grids = [...element.querySelectorAll('[role="table"],[role="grid"]')];
    if (element.matches && element.matches('[role="table"],[role="grid"]')) grids = [element];
    if (!grids.length && element.querySelector('[role="row"]')) grids = [element];
    grids.filter((g) => !hiddenWithin(g, element)).forEach((g) => {
      const block = buildBlock(document, rowsFromGrid(g), variant);
      if (block) out.push(block);
    });
  }

  if (!out.some((n) => n.tagName && n.tagName.toUpperCase() === 'TABLE')) {
    // no tabular data: keep the content as a single-cell headerless table rather than dropping it
    const content = cellContent(document, element);
    if (!hasContent(content)) { element.remove(); return; }
    const block = WebImporter.Blocks.createBlock(document, { name: 'table-size-chart (alt)', cells: [[content]] });
    element.replaceWith(block);
    return;
  }
  element.replaceWith(...out);
}
