/* eslint-disable */
/* global WebImporter */

import VARIANTS_MAP from './variants-map.js';

// Catalog variant classes for this block (page -> catalog selector -> class), shared across templates.
const VARIANTS = VARIANTS_MAP['columns-media'] || {};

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
  return src.startsWith('data:') ? (img.getAttribute('data-src') || '') : src;
}

function cleanAlt(alt) {
  const a = (alt || '').trim();
  return a === 'null' || a === 'undefined' ? '' : a;
}

function cleanText(node) {
  return (node ? node.textContent : '').replace(/\s+/g, ' ').trim();
}

function para(document, child) {
  const p = document.createElement('p');
  p.append(child);
  return p;
}

// Hover-only imagery (revealed on desktop hover) is not part of the authored tile.
function isHoverImage(img) {
  return !!img.closest('.hover-image, .card-img-overlay') || /\bd-none\b/.test(img.className || '');
}

// One column = one media tile: image (or mp4 link + poster) and its CTA.
function buildTile(document, col) {
  const cell = [];

  const video = col.querySelector('video');
  const source = video ? video.querySelector('source') : null;
  const videoSrc = video
    ? ((source && (source.getAttribute('src') || source.getAttribute('data-src')))
      || video.getAttribute('src') || video.getAttribute('data-src') || '')
    : '';
  if (videoSrc) {
    const poster = video.getAttribute('poster') || video.getAttribute('data-poster');
    if (poster) {
      const img = document.createElement('img');
      img.src = poster;
      img.alt = '';
      cell.push(para(document, img));
    }
    const a = document.createElement('a');
    a.href = videoSrc;
    a.textContent = videoSrc;
    cell.push(para(document, a));
  } else {
    const img = [...col.querySelectorAll('img')].find((i) => !isHoverImage(i))
      || col.querySelector('img');
    const src = imageSrc(img);
    if (src) {
      const out = document.createElement('img');
      out.src = src;
      out.alt = cleanAlt(img.getAttribute('alt'));
      cell.push(out);
    }
  }

  // CTA: visible button text; linked only when the source has a real href (modal triggers have none)
  const btn = col.querySelector('a.btn') || col.querySelector('.card-img-overlay a:not(.stretched-link)');
  const stretched = col.querySelector('a.stretched-link[href]');
  const label = cleanText(btn) || (btn && btn.getAttribute('title')) || '';
  const href = (btn && btn.getAttribute('href')) || (stretched && stretched.getAttribute('href')) || '';
  if (label) {
    if (href && href !== '#') {
      const a = document.createElement('a');
      a.href = href;
      a.textContent = label;
      cell.push(para(document, a));
    } else {
      const p = document.createElement('p');
      p.textContent = label;
      cell.push(p);
    }
  }

  // any other visible copy in the tile
  col.querySelectorAll('h1, h2, h3, h4, h5, h6, p').forEach((t) => {
    const text = cleanText(t);
    if (!text || (btn && btn.contains(t))) return;
    const el = document.createElement(/^H/.test(t.tagName) ? t.tagName.toLowerCase() : 'p');
    el.textContent = text;
    cell.push(el);
  });

  return cell;
}

export default function parse(element, { document, params }) {
  const row = (element.matches && element.matches('.row')) ? element
    : (element.querySelector('.row') || element);
  let cols = [...row.children].filter((c) => /(^|\s)col(-|\s|$)/.test(c.className || ''));
  if (!cols.length) cols = [...row.querySelectorAll('.card')];
  if (!cols.length) cols = [row];

  // Columns convention: one row, one cell per column
  const cells = [cols.map((col) => buildTile(document, col))];

  const variant = resolveVariant(element, document, params);
  const name = variant ? `columns-media (${variant})` : 'columns-media';
  const block = WebImporter.Blocks.createBlock(document, { name, cells });
  element.replaceWith(block);
}
