/* eslint-disable */
/* global WebImporter */

import VARIANTS_MAP from './variants-map.js';

// Catalog variant classes for this block (page -> catalog selector -> class), shared across templates.
const VARIANTS = VARIANTS_MAP['search-help'] || {};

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

function cleanText(node) {
  return (node ? node.textContent : '').replace(/\s+/g, ' ').trim();
}

function makeLink(document, href, text) {
  const a = document.createElement('a');
  a.href = href;
  a.textContent = text || href;
  return a;
}

// search-help: one row with a help-navigation link cell and a search placeholder cell.
// No form is authored; the block builds the search field. A link whose href contains
// "search" (if present on the source) is authored as the search target.
export default function parse(element, { document, params }) {
  const linkCell = [];
  const links = [...element.querySelectorAll('a[href]')].filter((a) => cleanText(a) || a.getAttribute('aria-label'));
  const searchForm = element.querySelector('form[action]');
  links.forEach((a) => {
    const p = document.createElement('p');
    p.append(makeLink(document, a.getAttribute('href'), cleanText(a) || a.getAttribute('aria-label')));
    linkCell.push(p);
  });
  if (searchForm && /search/i.test(searchForm.getAttribute('action')) && !links.some((a) => /search/i.test(a.getAttribute('href')))) {
    const p = document.createElement('p');
    p.append(makeLink(document, searchForm.getAttribute('action'), 'Search'));
    linkCell.push(p);
  }

  const input = element.querySelector('input[placeholder], input[title], input[aria-label]');
  const label = element.querySelector('.assistiveText, label');
  const placeholder = (input && (input.getAttribute('placeholder') || input.getAttribute('title') || input.getAttribute('aria-label')))
    || cleanText(label) || 'How can we help?';
  const textCell = document.createElement('p');
  textCell.textContent = placeholder.trim();

  const cells = [[linkCell, [textCell]]];

  const variant = resolveVariant(element, document, params);
  const name = variant ? `search-help (${variant})` : 'search-help';
  const block = WebImporter.Blocks.createBlock(document, { name, cells });
  element.replaceWith(block);
}
