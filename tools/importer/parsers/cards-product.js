/* eslint-disable */
/* global WebImporter */

import VARIANTS_MAP from './variants-map.js';

// Catalog variant classes for this block (page -> catalog selector -> class), shared across templates.
const VARIANTS = VARIANTS_MAP['cards-product'] || {};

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

// ---- product tile extraction ----
function topLevel(nodes) {
  return nodes.filter((n) => !nodes.some((o) => o !== n && o.contains(n)));
}

function hidden(node, root) {
  for (let n = node; n && n !== root; n = n.parentElement) {
    if (n.classList && n.classList.contains('d-none')) return true;
  }
  return false;
}

function productRow(document, slot) {
  const imgCell = [];
  const badges = [...slot.querySelectorAll('.badge')].filter((b) => !hidden(b, slot) && txt(b));
  badges.forEach((b) => imgCell.push(para(document, txt(b))));
  const imgScope = slot.querySelector('.product-tile__image.active, .product-tile__image, .product-tile__image-container') || slot;
  const img = firstImage(document, imgScope);
  if (img) imgCell.push(img);

  const body = [];
  const nameEl = slot.querySelector('.product-tile__name');
  const nameLink = slot.querySelector('.pdp-link a[href], a.link[href]') || slot.querySelector('a[href]');
  if (nameEl || nameLink) {
    const label = txt(nameEl || nameLink);
    body.push(para(document, nameLink ? link(document, nameLink.getAttribute('href'), label) : label));
  }
  const price = slot.querySelector('.product-tile__price, .price');
  if (price) {
    // keep sale + list price as separate words, e.g. "$89 $129"
    const values = [...price.querySelectorAll('.value, .strike-through, .list, .sales')]
      .filter((v) => !v.querySelector('.value') && txt(v)).map(txt);
    const priceText = values.length ? [...new Set(values)].join(' ') : txt(price);
    if (priceText) body.push(para(document, priceText));
  }
  return [imgCell, body];
}

function rowIsBlank(row) {
  return row.every((cell) => cell.every((n) => !txt(n) && !(n.tagName === 'IMG' || (n.querySelector && n.querySelector('img')))));
}

// Rendered <product-tile data-pid> for a skeleton slot's pid: from the live document, else from the
// tiles product-buy-box stashed in params.loadedProductTiles before replacing the buy-config.
function loadedTileFor(slot, element, document, params = {}) {
  const ajax = slot.querySelector('[data-ajax*="pid="]') || (slot.matches('[data-ajax*="pid="]') ? slot : null);
  const m = ajax ? (ajax.getAttribute('data-ajax') || '').match(/[?&]pid=([^&]+)/) : null;
  if (!m) return null;
  const pid = decodeURIComponent(m[1]);
  const inDoc = [...document.querySelectorAll('product-tile[data-pid], .product-tile[data-pid]')]
    .find((t) => t.getAttribute('data-pid') === pid && !t.classList.contains('skeleton') && !element.contains(t)
      && t.querySelector('.product-tile__name'));
  if (inDoc) return inDoc;
  const stash = params && params.loadedProductTiles;
  return (stash && stash[pid]) || null;
}

function linkOnlyRow(document, slot) {
  const a = slot.querySelector('a[href]');
  const body = [];
  if (a && txt(a)) body.push(para(document, link(document, a.getAttribute('href'), txt(a))));
  else if (txt(slot)) body.push(para(document, txt(slot)));
  return [[], body];
}

// Routing tile (<multi-link-tile> rendered card) as a Cards row:
// cell 1 = image; cell 2 = title (heading, linked to the tile URL) + sub-links as calls to action.
function routingTileRow(document, slot) {
  const tile = slot.closest('multi-link-tile') || slot.querySelector('multi-link-tile') || slot;
  const imgEl = [...slot.querySelectorAll('img')].find((i) => !i.classList.contains('ls-blur-up-img'));
  let src = imgEl ? (imgEl.getAttribute('src') || imgEl.getAttribute('data-src') || '') : '';
  if (!src || src.startsWith('data:')) src = (tile.getAttribute && tile.getAttribute('image-src')) || '';
  const media = [];
  if (src) {
    const img = document.createElement('img');
    img.src = src;
    img.alt = (imgEl && imgEl.getAttribute('alt')) || (tile.getAttribute && tile.getAttribute('image-alt')) || '';
    media.push(img);
  }
  const body = [];
  // The component's `title` attribute is the tile title; .card__caption-heading holds the "Shop" CTA label.
  const titleEl = slot.querySelector('.copy__title');
  const title = ((tile.getAttribute && tile.getAttribute('title')) || '').trim() || (titleEl && txt(titleEl)) || '';
  const primary = tile.getAttribute && tile.getAttribute('primary-url');
  if (title) {
    const h = document.createElement('h3');
    if (primary) h.append(link(document, primary, title)); else h.textContent = title;
    body.push(h);
  }
  const seen = new Set();
  // Sub-links may exist only in the component's hidden ctaRegion slot; keep them (deduped).
  [...slot.querySelectorAll('.card__addon a[href]')].forEach((a) => {
    const key = `${a.getAttribute('href')}|${txt(a)}`;
    if (!txt(a) || seen.has(key)) return;
    seen.add(key);
    body.push(para(document, link(document, a.getAttribute('href'), txt(a))));
  });
  return [media, body];
}

export default function parse(element, { document, params }) {
  const cells = [];
  let slots = topLevel([...element.querySelectorAll('.product-list__tile, .slider-product-tile, .swiper-slide')]);
  if (!slots.length) {
    slots = topLevel([...element.querySelectorAll('product-tile, .product-tile')]);
  }
  // Repeating units differ per instance: product tiles (slider/list), routing tiles
  // (.routing-tile-flex-layout__item > multi-link-tile), or a single link-only slot.
  if (!slots.length) slots = topLevel([...element.querySelectorAll('.routing-tile-flex-layout__item, multi-link-tile')]);
  slots.forEach((slot) => {
    let row;
    if (slot.querySelector('.product-tile__name, product-tile, .product-tile')) row = productRow(document, slot);
    else if (slot.closest('multi-link-tile') || slot.querySelector('multi-link-tile, .multi-link-tile')) row = routingTileRow(document, slot);
    else row = linkOnlyRow(document, slot);
    // Fallback: an unloaded skeleton tile (lazyload-ajax ...Tile-Show?pid=X) yields a row with no content;
    // use the same product's rendered tile elsewhere on the page (PDP recommendation drawer), when present.
    if (rowIsBlank(row)) {
      const loaded = loadedTileFor(slot, element, document, params);
      if (loaded) row = productRow(document, loaded);
    }
    if (row[0].length || row[1].length) cells.push(row);
  });
  // No product or routing tiles: column-shaped instances (div.col-12.col-md-6.region two-column text section,
  // div.col-11.col-lg-4.col-md-6 cards, any other [class*="col-"] column). Cards (no images) shape - one
  // single-cell row per column with its headings, paragraphs and links, so no copy is dropped.
  if (!cells.length) {
    const cols = topLevel([...element.querySelectorAll('.region[class*="col-"], [class*="col-md-6"], [class*="col-"], .col')])
      .filter((c) => txt(c));
    (cols.length ? cols : [element]).forEach((col) => {
      const body = [];
      col.querySelectorAll('h1, h2, h3, h4, h5, h6, p, li, a.btn, a.cta-link-underline').forEach((n) => {
        if (n.tagName === 'A' && n.closest('p, li, h1, h2, h3, h4, h5, h6')) return;
        if (n.tagName === 'A') { if (txt(n)) body.push(para(document, link(document, n.getAttribute('href'), txt(n)))); return; }
        if (!txt(n)) return;
        if (/^H[1-6]$/.test(n.tagName)) { const h = document.createElement('h3'); h.textContent = txt(n); body.push(h); return; }
        const only = n.querySelector('a[href]');
        body.push(only && txt(only) === txt(n) ? para(document, link(document, only.getAttribute('href'), txt(n))) : para(document, txt(n)));
      });
      if (body.length) cells.push([body]);
    });
  }
  const variant = resolveVariant(element, document, params);
  const name = variant ? `cards-product (${variant})` : 'cards-product';
  const block = WebImporter.Blocks.createBlock(document, { name, cells });
  element.replaceWith(block);
}
