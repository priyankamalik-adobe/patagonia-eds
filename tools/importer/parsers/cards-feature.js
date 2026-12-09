/* eslint-disable */
/* global WebImporter */

import VARIANTS_MAP from './variants-map.js';

// Catalog variant classes for this block (page -> catalog selector -> class), shared across templates.
const VARIANTS = VARIANTS_MAP['cards-feature'] || {};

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


// ---- generic Patagonia card extraction ----
function topLevel(nodes) {
  return nodes.filter((n) => !nodes.some((o) => o !== n && o.contains(n)));
}

function visible(node) {
  return !node.closest('.d-none, [hidden], template, noscript');
}

function firstText(scope, selectors) {
  for (const sel of selectors) {
    const hit = [...scope.querySelectorAll(sel)].find((n) => visible(n) && txt(n));
    if (hit) return hit;
  }
  return null;
}

const TITLE_SEL = ['.copy__title', '.marketing-tile__header', '.card__title', '.card-title', '.card-body .h8',
  '.progress-tile__content h1, .progress-tile__content h2, .progress-tile__content h3, .progress-tile__content h4, .progress-tile__content h5',
  'h1, h2, h3, h4, h5, h6', '.card__caption-heading', '.card-body'];
const TEXT_SEL = '.copy__subtitle, .copy__body, .copy__body-editor, .card__blurb, .card-text, .card-footer, .marketing-tile__caption-text, .card__description, .card__caption-description';
const CTA_SEL = '.card__addon a[href], .marketing-tile__cta a[href], .card__cta a[href], .card__caption-btn a[href], a.btn[href]';
const IMG_SEL = '.card__image, .card__image-wrapper, .marketing-tile__image, .progress-tile__bg, .card__magic-play-btn-img-wrap, .product-tile__image, picture, img';

function cardRow(document, card, opts = {}) {
  const headingTag = opts.headingTag || 'h3';
  const imgCell = [];
  const imgScope = card.querySelector(IMG_SEL);
  const img = firstImage(document, imgScope && imgScope.tagName !== 'IMG' && imgScope.tagName !== 'PICTURE' ? imgScope : card);
  if (img) imgCell.push(img);
  const body = [];

  const eyebrow = firstText(card, ['.copy__eyebrow', '.card__eyebrow', '.card__kicker']);
  if (eyebrow) body.push(para(document, txt(eyebrow)));
  card.querySelectorAll('.card__meta-tags').forEach((m) => {
    if (visible(m) && txt(m)) body.push(para(document, txt(m)));
  });

  // CTA links (deduped by href + text)
  const seen = new Set();
  const ctas = [...card.querySelectorAll(CTA_SEL)].filter((a) => {
    if (!visible(a) || !txt(a)) return false;
    const key = `${a.getAttribute('href')}|${txt(a)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const linkEl = [...card.querySelectorAll('a.card__block-link, a.card__link-full, a.stretched-link, a.marketing-tile__link, a[data-youtube-url]')]
    .find((a) => visible(a) && (a.getAttribute('data-youtube-url') || a.getAttribute('href')));
  const href = linkEl ? (linkEl.getAttribute('data-youtube-url') || linkEl.getAttribute('href')) : '';

  const title = firstText(card, TITLE_SEL);
  if (title) {
    const h = el(document, headingTag);
    if (href && (!ctas.length || linkEl.getAttribute('data-youtube-url'))) h.append(link(document, href, txt(title)));
    else h.textContent = txt(title);
    body.push(h);
  }
  [...card.querySelectorAll(TEXT_SEL)].filter(visible).forEach((t) => {
    if (title && (t === title || t.contains(title) || title.contains(t))) return;
    if (t.querySelector(TEXT_SEL)) return;
    const ps = t.querySelectorAll('p');
    if (ps.length) ps.forEach((p) => { if (txt(p)) body.push(richPara(document, p)); });
    else if (txt(t)) body.push(richPara(document, t));
  });
  ctas.forEach((a) => body.push(para(document, link(document, a.getAttribute('href'), txt(a)))));
  if (!title && !ctas.length && href) body.push(para(document, link(document, href, txt(linkEl) || href)));
  return [imgCell, body];
}
export default function parse(element, { document, params }) {
  const cells = [];
  let cards = topLevel([...element.querySelectorAll('.multi-link-tile.card, .marketing-tile, .progress-tile, .card')]
    .filter(visible));
  if (!cards.length) cards = [...element.querySelectorAll('.swiper-slide, .routing-tile-flex-layout__item')];
  cards.forEach((card) => {
    const row = cardRow(document, card);
    if (row[0].length || row[1].length) cells.push(row);
  });
  // Fallback (nothing found above): icon tiles (div.icon-tile, e.g. Worn Wear PDP value props) -
  // icon from the inline <svg><image href>, title p.icon-tile__title, text .icon-tile__body.
  if (!cells.length) {
    [...element.querySelectorAll('.icon-tile')].filter(visible).forEach((tile) => {
      const imgCell = [];
      const svgImage = tile.querySelector('.icon-tile__svg image, svg image');
      const iconSrc = svgImage ? (svgImage.getAttribute('href') || svgImage.getAttribute('xlink:href') || '') : '';
      if (iconSrc && !PLACEHOLDER_IMG.test(iconSrc)) {
        const icon = document.createElement('img');
        icon.src = iconSrc;
        icon.alt = '';
        imgCell.push(icon);
      } else {
        const img = firstImage(document, tile);
        if (img) imgCell.push(img);
      }
      const body = [];
      const title = tile.querySelector('.icon-tile__title');
      if (txt(title)) body.push(el(document, 'h3', txt(title)));
      const textEl = tile.querySelector('.icon-tile__body');
      if (textEl) {
        const ps = [...textEl.querySelectorAll('p')].filter((p) => txt(p));
        if (ps.length) ps.forEach((p) => body.push(richPara(document, p)));
        else if (txt(textEl)) body.push(richPara(document, textEl));
      }
      if (imgCell.length || body.length) cells.push([imgCell, body]);
    });
  }
  const variant = resolveVariant(element, document, params);
  const name = variant ? `cards-feature (${variant})` : 'cards-feature';
  const block = WebImporter.Blocks.createBlock(document, { name, cells });
  element.replaceWith(block);
}
