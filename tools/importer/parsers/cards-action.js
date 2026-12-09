/* eslint-disable */
/* global WebImporter */

import VARIANTS_MAP from './variants-map.js';

// Catalog variant classes for this block (page -> catalog selector -> class), shared across templates.
const VARIANTS = VARIANTS_MAP['cards-action'] || {};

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

// ---- card extraction ----
function productTileCard(document, tile) {
  const imgCell = [];
  const img = firstImage(document, tile.querySelector('.product-tile__image, .product-tile__image-container') || tile);
  if (img) imgCell.push(img);
  const body = [];
  const nameLink = tile.querySelector('.pdp-link a, a.link');
  const name = tile.querySelector('.product-tile__name') || nameLink;
  const href = (nameLink || tile.querySelector('a[href]'))?.getAttribute('href');
  if (name) {
    const h = el(document, 'h3');
    if (href) h.append(link(document, href, txt(name))); else h.textContent = txt(name);
    body.push(h);
  }
  const price = tile.querySelector('.product-tile__price, .price');
  if (price && txt(price)) body.push(para(document, txt(price)));
  return [imgCell, body];
}

function contentCard(document, card) {
  const imgCell = [];
  const img = firstImage(document, card.querySelector('.card__image-wrapper') || card);
  if (img) imgCell.push(img);
  const body = [];
  const fullLink = card.querySelector('a.card__link-full, a[href]');
  // Help Center CTA cards (.cHc_CTA): heading + one hc-btn button; the heading itself isn't a link.
  const helpCta = card.matches('.cHc_CTA');
  const cta = card.querySelector('a.btn, a.hc-btn, .card__cta a');
  const href = (fullLink || cta)?.getAttribute('href');
  const content = card.querySelector('.card__content') || card;
  // meta tags (author / duration) are rendered before the title
  card.querySelectorAll('.card__meta-tags, .card__eyebrow, .card__kicker').forEach((m) => {
    if (txt(m)) body.push(para(document, txt(m)));
  });
  // Cards row: image cell | text cell (title heading, blurb, CTA). A <multi-link-tile>'s title lives in its
  // `title` attribute (rendered into .copy__title), so use it when the card has no title element.
  const tileTitle = ((card.closest('multi-link-tile')?.getAttribute('title')) || '').trim();
  const title = content.querySelector('.card__title, .copy__title, h1, h2, h3, h4')
    || (tileTitle ? { textContent: tileTitle } : null);
  if (title && txt(title)) {
    const h = el(document, 'h3');
    if (href && !helpCta) h.append(link(document, href, txt(title))); else h.textContent = txt(title);
    body.push(h);
  }
  content.querySelectorAll('.card__blurb p, .card__blurb, .card__text p, .card__description').forEach((b) => {
    if (b.matches('.card__blurb') && b.querySelector('p')) return;
    if (txt(b)) body.push(richPara(document, b));
  });
  if (cta && txt(cta)) body.push(para(document, link(document, cta.getAttribute('href') || href, txt(cta))));
  else if (href && !title) body.push(para(document, link(document, href, href)));
  return [imgCell, body];
}

export default function parse(element, { document, params }) {
  const cells = [];
  const tiles = [...element.querySelectorAll('product-tile, .product-tile')]
    .filter((t, i, all) => !all.some((o) => o !== t && o.contains(t)));
  const cards = [...element.querySelectorAll('.card, .cHc_CTA')]
    .filter((t, i, all) => !all.some((o) => o !== t && o.contains(t)) && !tiles.some((p) => p.contains(t) || t.contains(p)));
  const items = [...tiles, ...cards].sort((a, b) => (a.compareDocumentPosition(b) & 4 ? -1 : 1));
  items.forEach((item) => {
    const row = (tiles.includes(item) ? productTileCard : contentCard)(document, item);
    if (row[0].length || row[1].length) cells.push(row);
  });
  if (!cells.length) {
    // fallback: swiper slides / grid columns
    element.querySelectorAll('.swiper-slide, [class*="col-"]').forEach((slide) => {
      if (!txt(slide) && !slide.querySelector('img')) return;
      cells.push(contentCard(document, slide));
    });
  }
  const variant = resolveVariant(element, document, params);
  const name = variant ? `cards-action (${variant})` : 'cards-action';
  const block = WebImporter.Blocks.createBlock(document, { name, cells });
  element.replaceWith(block);
}
