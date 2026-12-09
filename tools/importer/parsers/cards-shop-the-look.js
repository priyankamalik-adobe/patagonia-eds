/* eslint-disable */
/* global WebImporter */

import VARIANTS_MAP from './variants-map.js';

// Catalog variant classes for this block (page -> catalog selector -> class), shared across templates.
const VARIANTS = VARIANTS_MAP['cards-shop-the-look'] || {};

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

// ---- shared helpers ----
const PLACEHOLDER_IMG = /(^data:|1x1\.(png|gif)|blank\.(gif|png)|spacer\.gif)/i;

function bestFromSrcset(srcset) {
  if (!srcset) return '';
  const cands = srcset.split(/,\s+(?=\S)/).map((s) => {
    const [url, size] = s.trim().split(/\s+/);
    return { url, w: parseInt(size, 10) || 0 };
  }).filter((c) => c.url && !PLACEHOLDER_IMG.test(c.url));
  if (!cands.length) return '';
  cands.sort((a, b) => b.w - a.w);
  return cands[0].url;
}

function imgSrc(img) {
  if (!img) return '';
  const pic = img.closest('picture');
  const candidates = [
    img.getAttribute('data-src'),
    bestFromSrcset(img.getAttribute('data-srcset')),
    bestFromSrcset(img.getAttribute('srcset')),
    pic ? [...pic.querySelectorAll('source')].map((s) => bestFromSrcset(s.getAttribute('srcset') || s.getAttribute('data-srcset'))).find(Boolean) : '',
    img.getAttribute('src'),
  ];
  return (candidates.find((c) => c && !PLACEHOLDER_IMG.test(c)) || '').trim();
}

function makeImg(document, img, altOverride) {
  const src = imgSrc(img);
  if (!src) return null;
  const out = document.createElement('img');
  out.src = src;
  const alt = altOverride !== undefined ? altOverride : (img.getAttribute('alt') || '');
  out.alt = /^(null|undefined)$/i.test(alt.trim()) ? '' : alt.trim();
  return out;
}

// first meaningful image in a scope (skips blur-up duplicates and placeholders)
function firstImage(document, scope) {
  if (!scope) return null;
  const imgs = [...scope.querySelectorAll('img')].filter((i) => !i.classList.contains('ls-blur-up-img'));
  for (const img of imgs) {
    const out = makeImg(document, img);
    if (out) return out;
  }
  // background-image fallback
  const bg = [scope, ...scope.querySelectorAll('[style*="background"], [data-bg], [data-background-image]')].map((el) => {
    const s = el.getAttribute('data-bg') || el.getAttribute('data-background-image') || '';
    if (s) return s;
    const m = (el.getAttribute('style') || '').match(/url\(["']?([^"')]+)["']?\)/);
    return m ? m[1] : '';
  }).find(Boolean);
  if (bg) {
    const out = document.createElement('img');
    out.src = bg;
    out.alt = '';
    return out;
  }
  return null;
}

function txt(el) {
  return el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
}

function el(document, tag, text) {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  return e;
}

function link(document, href, text) {
  const a = document.createElement('a');
  a.href = href;
  a.textContent = text;
  return a;
}

function para(document, child) {
  const p = document.createElement('p');
  if (typeof child === 'string') p.textContent = child; else if (child) p.append(child);
  return p;
}

// paragraph that keeps the source's inline markup (links, emphasis, line breaks)
function richPara(document, src, tag = 'p') {
  const p = document.createElement(tag);
  [...src.childNodes].filter((n) => n.nodeType !== 8).forEach((n) => p.append(n.cloneNode(true)));
  p.querySelectorAll('script, style, svg, button').forEach((x) => x.remove());
  return p;
}

// ---- shop-the-look extraction ----
function topLevel(nodes) {
  return nodes.filter((n) => !nodes.some((o) => o !== n && o.contains(n)));
}

function inHidden(node, root) {
  for (let n = node; n && n !== root; n = n.parentElement) {
    if (n.classList && n.classList.contains('d-none')) return true;
  }
  return false;
}

function productRow(document, slot) {
  const tile = slot.querySelector('.product-tile-simple:not(.d-none)') || slot;
  const imgCell = [];
  const img = firstImage(document, tile.querySelector('.product-tile-simple__image') || tile);
  if (img) imgCell.push(img);
  const body = [];
  const nameEl = tile.querySelector('.product-tile-simple__name, .product-tile__name');
  const cta = [...tile.querySelectorAll('a[href]')].find((a) => !inHidden(a, slot));
  if (nameEl && txt(nameEl)) body.push(para(document, txt(nameEl)));
  const price = tile.querySelector('.product-tile-simple__pricing, .product-tile__price');
  if (price && txt(price)) {
    const values = [...price.querySelectorAll('.value')].map(txt).filter(Boolean);
    body.push(para(document, values.length ? [...new Set(values)].join(' ') : txt(price)));
  }
  const meta = tile.querySelector('.product-tile-simple__meta');
  if (meta && txt(meta)) body.push(para(document, txt(meta)));
  if (cta) body.push(para(document, link(document, cta.getAttribute('href'), txt(cta) || 'View')));
  return [imgCell, body];
}

export default function parse(element, { document, params }) {
  const cells = [];
  let slots = topLevel([...element.querySelectorAll('.minimal-product-carousel__slide, .swiper-slide')]);
  if (!slots.length) slots = topLevel([...element.querySelectorAll('product-tile-simple, .product-tile-simple')]);
  // optional lifestyle image (+ View All links) outside the product slots
  const lookImgs = [...element.querySelectorAll('img')].filter((i) => !slots.some((s) => s.contains(i)));
  if (lookImgs.length) {
    const lookCell = [];
    const img = makeImg(document, lookImgs[0]);
    if (img) lookCell.push(img);
    [...element.querySelectorAll('a[href]')].filter((a) => !slots.some((s) => s.contains(a)) && txt(a))
      .forEach((a) => lookCell.push(para(document, link(document, a.getAttribute('href'), txt(a)))));
    if (lookCell.length) cells.push([lookCell]);
  }
  slots.forEach((slot) => {
    const row = productRow(document, slot);
    if (row[0].length || row[1].length) cells.push(row);
  });
  const variant = resolveVariant(element, document, params);
  const name = variant ? `cards-shop-the-look (${variant})` : 'cards-shop-the-look';
  const block = WebImporter.Blocks.createBlock(document, { name, cells });
  element.replaceWith(block);
}
