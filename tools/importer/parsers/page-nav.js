/* eslint-disable */
/* global WebImporter */

import VARIANTS_MAP from './variants-map.js';

// Catalog variant classes for this block (page -> catalog selector -> class), shared across templates.
const VARIANTS = VARIANTS_MAP['page-nav'] || {};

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

// ---- page-nav extraction ----
// Link label without screen-reader-only / alternate-viewport copy (.sr-only, .visually-hidden, and the
// breadcrumb's .breadcrumb-item__mobile "See ..." label when a desktop label is present).
function linkText(a) {
  const hiddenSel = '.sr-only, .visually-hidden';
  const mobileSel = a.querySelector('.breadcrumb-item__desktop') ? ', .breadcrumb-item__mobile' : '';
  if (!a.querySelector(hiddenSel + mobileSel)) return txt(a);
  const copy = a.cloneNode(true);
  copy.querySelectorAll(hiddenSel + mobileSel).forEach((n) => n.remove());
  return txt(copy) || txt(a);
}

function linkList(document, anchors) {
  const ul = el(document, 'ul');
  anchors.forEach((a) => {
    const li = el(document, 'li');
    // the current page's tab is a plain <span …--active> on the source: keep it as unlinked text
    if (a.tagName === 'A') li.append(link(document, a.getAttribute('href'), linkText(a)));
    else li.textContent = txt(a);
    ul.append(li);
  });
  return ul;
}

export default function parse(element, { document, params }) {
  const content = [];
  const dropdowns = [...element.querySelectorAll('.custom-filter-sort__dropdown, .dropdown')]
    .filter((d, i, all) => !all.some((o) => o !== d && o.contains(d)));
  if (dropdowns.length) {
    // filter / sort dropdowns: current label + the option links
    dropdowns.forEach((d) => {
      const label = d.querySelector('button, .dropdown-toggle');
      if (label && txt(label)) content.push(para(document, txt(label)));
      const anchors = [...d.querySelectorAll('a[href]')].filter((a) => txt(a));
      if (anchors.length) content.push(linkList(document, anchors));
    });
    // any links outside the dropdowns
    const rest = [...element.querySelectorAll('a[href]')].filter((a) => txt(a) && !dropdowns.some((d) => d.contains(a)));
    if (rest.length) content.push(linkList(document, rest));
  } else {
    const anchors = [...element.querySelectorAll('a[href], span[class*="link--active"]')].filter((a) => txt(a));
    if (anchors.length) content.push(linkList(document, anchors));
  }
  const cells = [[content]];
  const variant = resolveVariant(element, document, params);
  const name = variant ? `page-nav (${variant})` : 'page-nav';
  const block = WebImporter.Blocks.createBlock(document, { name, cells });
  // PDP: the desktop breadcrumb's mobile twin (div.page-pdp-2-col__breadcrumb-mobile) duplicates the same links.
  const mobileTwin = element.matches('.page-pdp-2-col__breadcrumb-desktop') && element.parentElement
    ? element.parentElement.querySelector(':scope > .page-pdp-2-col__breadcrumb-mobile') : null;
  element.replaceWith(block);
  if (mobileTwin) mobileTwin.remove();
}
