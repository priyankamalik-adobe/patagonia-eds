/* eslint-disable */
/* global WebImporter */

import VARIANTS_MAP from './variants-map.js';

// Catalog variant classes for this block (page -> catalog selector -> class), shared across templates.
const VARIANTS = VARIANTS_MAP['cards-category'] || {};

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
function topLevel(nodes) {
  return nodes.filter((n) => !nodes.some((o) => o !== n && o.contains(n)));
}

function categoryCard(document, card) {
  const imgCell = [];
  const img = firstImage(document, card.querySelector('.card__image') || card);
  if (img) imgCell.push(img);
  const body = [];
  // Cards row shape is unchanged (image cell | text cell with the title heading). Chip tiles (.card--chip)
  // keep their full-tile link as a sibling of .card__inner, outside the card, so look one level up for it.
  const blockLink = card.querySelector('a.card__block-link, a.card__link-full')
    || card.closest('.card-tile, .swiper-slide')?.querySelector(':scope > a.card__link-full, :scope > a.card__block-link')
    || (card.closest('[data-excat-href]') ? { textContent: '', getAttribute: () => card.closest('[data-excat-href]').getAttribute('data-excat-href') } : null);
  // Row stays Cards-shaped (image cell | title heading + sub-links). A <multi-link-tile>'s `title`
  // attribute is the tile title; its .card__caption-heading is the CTA label ("Explore"), so only a fallback.
  const tileTitle = ((card.closest('multi-link-tile')?.getAttribute('title')) || '').trim();
  const titleEl = tileTitle ? { textContent: tileTitle }
    : [...card.querySelectorAll('.copy__title, .card__title, h2, h3, h4, .card__caption-heading')].find((t) => txt(t));
  const addonLinks = [...card.querySelectorAll('.card__addon a[href]')].filter((a) => !a.closest('.d-none'));
  const btnLinks = [...card.querySelectorAll('.card__caption-btn a[href], .card__cta a[href]')];
  const eyebrow = card.querySelector('.copy__eyebrow');
  if (eyebrow && txt(eyebrow)) body.push(para(document, txt(eyebrow)));
  if (titleEl && txt(titleEl)) {
    const h = el(document, 'h3');
    const href = blockLink?.getAttribute('href') || (btnLinks[0] && btnLinks[0].getAttribute('href'));
    if (href && !addonLinks.length) h.append(link(document, href, txt(titleEl))); else h.textContent = txt(titleEl);
    body.push(h);
  }
  card.querySelectorAll('.copy__subtitle, .card__caption-description, .copy__body, .copy__body-editor p, .card__blurb p').forEach((d) => {
    if (d.querySelector('p')) return;
    if (txt(d)) body.push(richPara(document, d));
  });
  const subLinks = addonLinks.length ? addonLinks : btnLinks;
  if (subLinks.length === 1) {
    body.push(para(document, link(document, subLinks[0].getAttribute('href'), txt(subLinks[0]))));
  } else if (subLinks.length > 1) {
    const ul = el(document, 'ul');
    subLinks.forEach((a) => {
      const li = el(document, 'li');
      li.append(link(document, a.getAttribute('href'), txt(a)));
      ul.append(li);
    });
    body.push(ul);
  } else if (blockLink && txt(blockLink) && titleEl) {
    body.push(para(document, link(document, blockLink.getAttribute('href'), txt(blockLink))));
  }
  return [imgCell, body];
}

export default function parse(element, { document, params }) {
  const cells = [];
  let cards = topLevel([...element.querySelectorAll('.multi-link-tile.card, .card.card-tile, .card')]
    .filter((c) => !c.closest('.d-none')));
  if (!cards.length) cards = [...element.querySelectorAll('.routing-tile-flex-layout__item, .swiper-slide')];
  cards.forEach((card) => {
    const row = categoryCard(document, card);
    if (row[0].length || row[1].length) cells.push(row);
  });
  const variant = resolveVariant(element, document, params);
  const name = variant ? `cards-category (${variant})` : 'cards-category';
  const block = WebImporter.Blocks.createBlock(document, { name, cells });
  element.replaceWith(block);
}
