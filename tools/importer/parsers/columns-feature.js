/* eslint-disable */
/* global WebImporter */

import VARIANTS_MAP from './variants-map.js';

// Catalog variant classes for this block (page -> catalog selector -> class), shared across templates.
const VARIANTS = VARIANTS_MAP['columns-feature'] || {};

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

function imgSrc(el) {
  return el.getAttribute('data-src') || el.getAttribute('src')
    || ((el.getAttribute('data-srcset') || el.getAttribute('srcset') || '').split(',')[0] || '').trim().split(' ')[0];
}

function absolute(src, document) {
  if (!src || /^(https?:)?\/\//.test(src) || src.startsWith('data:')) return src;
  return `https://www.patagonia.com${src.startsWith('/') ? '' : '/'}${src}`;
}

// The media column: a plain <img> (business pages) or a blob scene (lit-blob images or the
// figure's data-blob-scene-background-image) on the recycled-materials pages.
function findImage(element, document) {
  const imgEl = element.querySelector('img');
  let src = imgEl ? imgSrc(imgEl) : null;
  let alt = imgEl ? imgEl.getAttribute('alt') || '' : '';
  if (!src) {
    const bg = element.querySelector('[data-blob-scene-background-image], lit-blob[image]');
    if (bg) src = bg.getAttribute('data-blob-scene-background-image') || bg.getAttribute('image');
    alt = '';
  }
  if (!src) return null;
  const img = document.createElement('img');
  img.src = absolute(src, document);
  img.alt = alt;
  return { img, anchor: imgEl || element.querySelector('[data-blob-scene-background-image], lit-blob[image]') };
}

function buildText(element, document) {
  const cell = [];
  const media = '.blob-scene, figure, lit-blob';
  element.querySelectorAll('h1, h2, h3, h4, h5, h6, p, a[href], ul, ol').forEach((el) => {
    if (el.closest(media)) return;
    if (el.tagName === 'A') {
      // standalone CTA (not inside a paragraph/heading/list we already copy)
      if (el.parentElement.closest('p, h1, h2, h3, h4, h5, h6, li')) return;
      const text = clean(el.textContent);
      if (!text) return;
      const p = document.createElement('p');
      const a = document.createElement('a');
      a.href = el.getAttribute('href');
      a.textContent = text;
      if (/btn/.test(el.className)) {
        const strong = document.createElement('strong');
        strong.append(a);
        p.append(strong);
      } else {
        p.append(a);
      }
      cell.push(p);
      return;
    }
    if (el.parentElement.closest('p, li, h1, h2, h3, h4, h5, h6')) return;
    if (!clean(el.textContent)) return;
    const copy = document.createElement(el.tagName.toLowerCase());
    copy.innerHTML = el.innerHTML;
    copy.querySelectorAll('img, svg, button').forEach((n) => n.remove());
    cell.push(copy);
  });
  return cell;
}

export default function parse(element, { document, params }) {
  const variant = resolveVariant(element, document, params);
  const name = variant ? `columns-feature (${variant})` : 'columns-feature';

  const media = findImage(element, document);
  const text = buildText(element, document);
  if (!text.length && clean(element.textContent)) {
    const p = document.createElement('p');
    p.textContent = clean(element.textContent);
    text.push(p);
  }

  // keep the source order of the two columns
  let imageFirst = true;
  if (media && media.anchor) {
    const firstText = element.querySelector('h1, h2, h3, h4, h5, h6, p');
    if (firstText) {
      // eslint-disable-next-line no-bitwise
      imageFirst = !!(media.anchor.compareDocumentPosition(firstText) & 4);
    }
  }
  const imageCell = media ? [media.img] : [''];
  const cells = [imageFirst ? [imageCell, text] : [text, imageCell]];

  const block = WebImporter.Blocks.createBlock(document, { name, cells });
  element.replaceWith(block);
}
