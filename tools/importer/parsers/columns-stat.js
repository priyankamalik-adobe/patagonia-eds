/* eslint-disable */
/* global WebImporter */

import VARIANTS_MAP from './variants-map.js';

// Catalog variant classes for this block (page -> catalog selector -> class), shared across templates.
const VARIANTS = VARIANTS_MAP['columns-stat'] || {};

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

function clean(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

const BLOCK_TAGS = ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'blockquote'];

// Copy content in document order: block elements as-is, loose text as <p>, descending through
// generic wrappers. `skip(el)` excludes subtrees (the blob media).
function copyFlow(container, document, cell, skip) {
  let loose = '';
  const flush = () => {
    if (clean(loose)) {
      const p = document.createElement('p');
      p.textContent = clean(loose);
      cell.push(p);
    }
    loose = '';
  };
  [...container.childNodes].forEach((node) => {
    if (node.nodeType === 3) { loose += node.textContent; return; }
    if (node.nodeType !== 1) return;
    const el = node;
    if (skip && skip(el)) return;
    const tag = el.tagName.toLowerCase();
    if (['script', 'style', 'svg', 'button', 'noscript'].includes(tag)) return;
    if (['strong', 'em', 'b', 'i', 'a', 'span', 'sup', 'sub', 'u'].includes(tag)) {
      loose += el.textContent;
      return;
    }
    flush();
    if (BLOCK_TAGS.includes(tag)) {
      if (!clean(el.textContent)) return;
      const copy = document.createElement(tag);
      copy.innerHTML = el.innerHTML;
      copy.querySelectorAll('img, svg, button').forEach((n) => n.remove());
      cell.push(copy);
    } else if (/(^|\s)h[1-6](\s|$)/.test(el.className) && !el.querySelector(BLOCK_TAGS.join(','))) {
      // div.h1 / div.h4 used as stat or caption headings
      const h = document.createElement('h3');
      h.textContent = clean(el.textContent);
      if (h.textContent) cell.push(h);
    } else {
      copyFlow(el, document, cell, skip);
    }
  });
  flush();
  return cell;
}

function blobImage(figure, document) {
  const holder = [...figure.querySelectorAll('[data-blob-image]')]
    .find((d) => d.getAttribute('data-blob-image') && d.getAttribute('data-blob-image') !== 'null');
  let src = holder ? holder.getAttribute('data-blob-image') : null;
  let alt = '';
  if (!src) {
    const img = figure.querySelector('img');
    if (img) {
      src = img.getAttribute('data-src') || img.getAttribute('src');
      alt = img.getAttribute('alt') || '';
    }
  }
  if (!src) return null;
  const img = document.createElement('img');
  img.src = src;
  img.alt = alt;
  return img;
}

// The canonical caption is the figure's direct <figcaption>; lit-blob repeats it several times.
function caption(figure) {
  return figure.querySelector(':scope > figcaption') || figure.querySelector('[slot="caption"] figcaption')
    || figure.querySelector('figcaption');
}

export default function parse(element, { document, params }) {
  const variant = resolveVariant(element, document, params);
  const name = variant ? `columns-stat (${variant})` : 'columns-stat';

  const isMedia = (el) => el.matches('.blob-scene, figure, lit-blob');
  const textRoot = element.querySelector('.hero-blob__content') || element;
  const text = copyFlow(textRoot, document, [], isMedia);

  const media = [];
  const figures = [...element.querySelectorAll('figure')].filter((f) => !f.parentElement.closest('figure'));
  figures.forEach((figure) => {
    const img = blobImage(figure, document);
    const cap = caption(figure);
    const capCells = cap ? copyFlow(cap, document, []) : [];
    if (img) {
      media.push(img, ...capCells);
    } else {
      // image-less (colour-filled) blob: its stat sits in the text column
      text.push(...capCells);
    }
  });
  if (!figures.length) {
    const img = element.querySelector('img');
    if (img) {
      const fresh = document.createElement('img');
      fresh.src = img.getAttribute('data-src') || img.getAttribute('src');
      fresh.alt = img.getAttribute('alt') || '';
      media.push(fresh);
    }
  }

  const cells = [[text.length ? text : [''], media.length ? media : ['']]];
  const block = WebImporter.Blocks.createBlock(document, { name, cells });
  element.replaceWith(block);
}
