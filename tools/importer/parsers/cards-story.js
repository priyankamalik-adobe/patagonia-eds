/* eslint-disable */
/* global WebImporter */

import VARIANTS_MAP from './variants-map.js';

// Catalog variant classes for this block (page -> catalog selector -> class), shared across templates.
const VARIANTS = VARIANTS_MAP['cards-story'] || {};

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

// ---- story card extraction ----
function topLevel(nodes) {
  return nodes.filter((n) => !nodes.some((o) => o !== n && o.contains(n)));
}

function strongLink(document, href, text) {
  const p = el(document, 'p');
  const s = el(document, 'strong');
  s.append(link(document, href, text));
  p.append(s);
  return p;
}

function storyRow(document, card) {
  const imgCell = [];
  const img = firstImage(document, card.querySelector('.card__image-wrapper, .card__image') || card);
  if (img) imgCell.push(img);
  const body = [];

  // eyebrow / tag
  card.querySelectorAll('.card__badge, .card__eyebrow').forEach((b) => {
    if (txt(b)) body.push(para(document, txt(b)));
  });
  // brand logo (svg <image>) on branded cards
  const logo = card.querySelector('.card__svg image');
  if (logo && logo.getAttribute('href')) {
    const li = document.createElement('img');
    li.src = logo.getAttribute('href');
    li.alt = '';
    body.push(para(document, li));
  }

  const buttons = [...card.querySelectorAll('a.btn[href]')].filter((a) => txt(a));
  const fullLink = [...card.querySelectorAll('a.card__link-full, .card__content a[href], a[href]')]
    .find((a) => a.getAttribute('href') && !buttons.includes(a));
  const href = (fullLink && fullLink.getAttribute('href')) || (buttons[0] && buttons[0].getAttribute('href')) || '';

  const title = [...card.querySelectorAll('.card__title, h2, h3, h4')].find((t) => txt(t));
  if (title) {
    const h = el(document, 'h3');
    if (href) h.append(link(document, href, txt(title))); else h.textContent = txt(title);
    body.push(h);
  }
  const content = card.querySelector('.card__content') || card;
  // author / meta inside the content area (article cards)
  content.querySelectorAll('.card__meta-tags').forEach((m) => { if (txt(m)) body.push(para(document, txt(m))); });
  card.querySelectorAll('.card__meta-secondary').forEach((m) => {
    const parts = [...m.children].map(txt).filter(Boolean);
    if (parts.length) body.push(para(document, parts.join(' · ')));
    else if (txt(m)) body.push(para(document, txt(m)));
  });
  card.querySelectorAll('.card__blurb').forEach((b) => {
    const ps = b.matches('p') ? [b] : [...b.querySelectorAll('p')];
    if (ps.length) ps.forEach((p) => { if (txt(p)) body.push(richPara(document, p)); });
    else if (txt(b)) body.push(richPara(document, b));
  });
  buttons.forEach((a) => body.push(strongLink(document, a.getAttribute('href'), txt(a))));
  // duration (film cards render meta tags outside the content area)
  [...card.querySelectorAll('.card__meta-tags')].filter((m) => !content.contains(m) || content === card)
    .forEach((m) => { if (content !== card && txt(m)) body.push(para(document, txt(m))); });
  if (!title && !buttons.length) {
    const a = [...card.querySelectorAll('a[href]')].find((x) => txt(x));
    if (a) body.push(para(document, link(document, a.getAttribute('href'), txt(a))));
  }
  return [imgCell, body];
}

export default function parse(element, { document, params }) {
  const cells = [];
  let cards = topLevel([...element.querySelectorAll('.card, .card__inner')]);
  if (!cards.length) cards = topLevel([...element.querySelectorAll('.swiper-slide, [class*="col-"]')]);
  cards.forEach((card) => {
    const row = storyRow(document, card);
    if (row[0].length || row[1].length) cells.push(row);
  });
  const variant = resolveVariant(element, document, params);
  const name = variant ? `cards-story (${variant})` : 'cards-story';
  const block = WebImporter.Blocks.createBlock(document, { name, cells });
  element.replaceWith(block);
}
