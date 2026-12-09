/* eslint-disable */
/* global WebImporter */

import VARIANTS_MAP from './variants-map.js';

// Catalog variant classes for this block (page -> catalog selector -> class), shared across templates.
// Fallback (from migration-work/catalog-template.json) used only while variants-map.js has no entry.
const CATALOG_VARIANTS = {
  'https://www.patagonia.com/progress-report': {
    'body > main > div > div.page.page-article-content > section > div.experience-region.experience-main > div:nth-child(11)': 'red',
    'body > main > div > div.page.page-article-content > section > div.experience-region.experience-main > div:nth-child(14)': 'cyan',
  },
};
const VARIANTS = VARIANTS_MAP['columns-quote'] || CATALOG_VARIANTS;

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
  if (!img) return '';
  const src = largestFromSrcset(img.getAttribute('data-srcset') || img.getAttribute('srcset'))
    || img.getAttribute('data-src') || img.getAttribute('src') || '';
  if (src && !src.startsWith('data:')) return src;
  const dis = img.closest('library-dis-image');
  return (dis && dis.getAttribute('base')) || img.getAttribute('data-src') || '';
}

function cleanAlt(alt) {
  const a = (alt || '').trim();
  return a === 'null' || a === 'undefined' ? '' : a;
}

function cleanText(node) {
  return (node ? node.textContent : '').replace(/\s+/g, ' ').trim();
}

export default function parse(element, { document, params }) {
  // top-level marketing tiles (image tile + quote tile), in document order
  let tiles = [...element.querySelectorAll('.marketing-tile')]
    .filter((t) => !t.parentElement.closest('.marketing-tile'));
  if (!tiles.length) tiles = [element];

  const imageCell = [];
  const textCell = [];
  const credits = [];

  tiles.forEach((tile) => {
    const img = tile.querySelector('.marketing-tile__image img, .marketing-tile__image-wrap img') || tile.querySelector('img');
    const src = imageSrc(img);
    if (src) {
      const out = document.createElement('img');
      out.src = src;
      out.alt = cleanAlt(img.getAttribute('alt'));
      imageCell.push(out);
    }
    tile.querySelectorAll('.marketing-tile__caption-text').forEach((c) => {
      const t = cleanText(c);
      if (t) credits.push(t);
    });

    // quote + attribution
    const quote = tile.querySelector('.marketing-tile__header');
    if (quote && cleanText(quote)) {
      const p = document.createElement('p');
      p.textContent = cleanText(quote);
      textCell.push(p);
    }
    tile.querySelectorAll('.marketing-tile__subhead, .marketing-tile__copy, .marketing-tile__body').forEach((s) => {
      const t = cleanText(s);
      if (!t) return;
      const p = document.createElement('p');
      p.textContent = t;
      textCell.push(p);
    });

    // CTAs (none in the cached samples; kept if a tile carries one)
    tile.querySelectorAll('a[href]').forEach((a) => {
      const label = cleanText(a) || a.getAttribute('aria-label') || '';
      if (!label) return;
      const p = document.createElement('p');
      const link = document.createElement('a');
      link.href = a.getAttribute('href');
      link.textContent = label;
      p.append(link);
      textCell.push(p);
    });
  });

  // Photo credit: appended to the attribution paragraph so the image cell stays media-only
  // and the block's "last paragraph = attribution" rule still holds.
  if (credits.length) {
    const em = document.createElement('em');
    em.textContent = `Photo: ${credits.join(', ')}`;
    let last = textCell[textCell.length - 1];
    if (!last || textCell.length < 2) {
      last = document.createElement('p');
      textCell.push(last);
    } else {
      last.append(document.createElement('br'));
    }
    last.append(em);
  }

  // Columns convention: one row, one cell per column (image | quote + attribution)
  const cells = [[imageCell, textCell]];

  const variant = resolveVariant(element, document, params);
  const name = variant ? `columns-quote (${variant})` : 'columns-quote';
  const block = WebImporter.Blocks.createBlock(document, { name, cells });
  element.replaceWith(block);
}
