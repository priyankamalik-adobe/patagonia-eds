/* eslint-disable */
/* global WebImporter */

import { resolveBlockVariant, blockName } from './resolve-variant.js';

// Every catalog instance of columns-brand-values uses the "alt" option.
const VARIANT = 'alt';

function clean(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

function imageFrom(el, document) {
  const src = el.getAttribute('data-src') || el.getAttribute('src')
    || ((el.getAttribute('data-srcset') || el.getAttribute('srcset') || '').split(',')[0] || '').trim().split(' ')[0];
  if (!src) return null;
  const img = document.createElement('img');
  img.src = src;
  img.alt = el.getAttribute('alt') || '';
  return img;
}

function linkFrom(a, document, text) {
  const link = document.createElement('a');
  link.href = a.getAttribute('href');
  link.textContent = text || clean(a.textContent) || clean(a.getAttribute('aria-label'));
  return link;
}

// Repeating items, in priority order, across every observed source shape:
// - bootstrap row of value columns (quality pages)
// - list of icon features (action works about page)
// - slider of cards (activism carousels)
function findItems(element) {
  const candidates = [
    ':scope .swiper-slide',
    ':scope .row > [class*="col-"]',
    ':scope > li, :scope li',
    ':scope .card',
  ];
  for (const sel of candidates) {
    const items = [...element.querySelectorAll(sel)].filter((el) => clean(el.textContent) || el.querySelector('img'));
    if (items.length) return items;
  }
  return [element];
}

function buildCell(item, document) {
  const cell = [];
  const img = item.querySelector('img');
  if (img) {
    const fresh = imageFrom(img, document);
    if (fresh) cell.push(fresh);
  }

  const titleEl = item.querySelector('.card__title, .h4, h1, h2, h3, h4, h5, h6');
  let titleLink = null;
  const overlay = item.querySelector('a.card__link-full');
  if (titleEl && clean(titleEl.textContent)) {
    const h = document.createElement('h3');
    if (overlay && overlay.getAttribute('href')) {
      titleLink = overlay.getAttribute('href');
      h.append(linkFrom(overlay, document, clean(titleEl.textContent)));
    } else {
      h.textContent = clean(titleEl.textContent);
    }
    cell.push(h);
  }

  // body paragraphs (not the title)
  item.querySelectorAll('p').forEach((p) => {
    if (p === titleEl || p.contains(titleEl) || !clean(p.textContent)) return;
    const para = document.createElement('p');
    para.innerHTML = p.innerHTML;
    para.querySelectorAll('img').forEach((i) => i.remove());
    cell.push(para);
  });

  // CTA links (skip empty overlay links; they are rebuilt on the title above)
  const seen = new Set();
  item.querySelectorAll('a[href]').forEach((a) => {
    if (a.classList.contains('card__link-full')) return;
    if (titleEl && titleEl.contains(a)) return;
    if ([...item.querySelectorAll('p')].some((p) => p !== titleEl && p.contains(a))) return;
    const text = clean(a.textContent);
    if (!text) return;
    const key = `${a.getAttribute('href')}|${text}`;
    if (seen.has(key)) return;
    seen.add(key);
    const p = document.createElement('p');
    const link = linkFrom(a, document, text);
    if (a.querySelector('strong, b')) {
      const strong = document.createElement('strong');
      strong.textContent = text;
      link.textContent = '';
      link.append(strong);
    }
    p.append(link);
    cell.push(p);
  });

  // fallback: no structured content found, keep any remaining text
  if (!cell.length || (cell.length === 1 && cell[0].tagName === 'IMG' && clean(item.textContent))) {
    const text = clean(item.textContent);
    if (text) {
      const p = document.createElement('p');
      p.textContent = text;
      cell.push(p);
    }
  }
  return cell;
}

export default function parse(element, { document, params }) {
  const items = findItems(element);
  const row = items.map((item) => buildCell(item, document)).filter((c) => c.length);
  const cells = [row.length ? row : [element.textContent.trim()]];
  const block = WebImporter.Blocks.createBlock(document, { name: blockName('columns-brand-values', resolveBlockVariant('columns-brand-values', element, document, params, VARIANT)), cells });
  element.replaceWith(block);
}
