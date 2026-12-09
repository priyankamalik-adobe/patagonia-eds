/* eslint-disable */
/* global WebImporter */

import VARIANTS_MAP from './variants-map.js';

// Catalog variant classes for this block (page -> catalog selector -> class), shared across templates.
const VARIANTS = VARIANTS_MAP['cards-contact'] || {};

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

function cleanText(node) {
  return (node ? node.textContent : '').replace(/\s+/g, ' ').trim();
}

function imageSrc(img) {
  const src = img.getAttribute('src') || img.getAttribute('data-src') || '';
  return src.startsWith('data:') ? (img.getAttribute('data-src') || '') : src;
}

// Known social destinations, used only if the importer stripped an icon-only <a> before parsing.
const SOCIAL_FALLBACK = {
  facebook: 'https://www.facebook.com/PATAGONIA',
  instagram: 'https://instagram.com/patagonia',
  threads: 'https://www.threads.com/@patagonia',
};

// Clone inline content (text, links, emphasis, images, line breaks) of `node` into `target`.
function appendInline(document, node, target) {
  node.childNodes.forEach((child) => {
    if (child.nodeType === 3) {
      target.append(document.createTextNode(child.textContent.replace(/\s+/g, ' ')));
      return;
    }
    if (child.nodeType !== 1) return;
    const tag = child.tagName.toUpperCase();
    if (/^(SCRIPT|STYLE|SVG|INPUT|BUTTON|NOSCRIPT)$/.test(tag)) return;
    if (tag === 'BR') { target.append(document.createElement('br')); return; }
    if (tag === 'IMG') {
      const src = imageSrc(child);
      if (!src) return;
      const img = document.createElement('img');
      img.src = src;
      img.alt = (child.getAttribute('alt') || '').trim();
      const alt = img.alt.toLowerCase();
      if (!child.closest('a') && SOCIAL_FALLBACK[alt]) {
        const a = document.createElement('a');
        a.href = SOCIAL_FALLBACK[alt];
        a.append(img);
        target.append(a);
      } else {
        target.append(img);
      }
      return;
    }
    if (tag === 'A') {
      const a = document.createElement('a');
      a.href = child.getAttribute('href') || '#';
      appendInline(document, child, a);
      if (a.textContent.trim() || a.querySelector('img')) target.append(a);
      return;
    }
    if (tag === 'STRONG' || tag === 'B' || tag === 'EM' || tag === 'I') {
      const el = document.createElement(tag === 'B' || tag === 'STRONG' ? 'strong' : 'em');
      appendInline(document, child, el);
      if (el.textContent.trim()) target.append(el);
      return;
    }
    appendInline(document, child, target);
  });
  return target;
}

function trimNode(el) {
  const isBlank = (n) => n && ((n.nodeType === 3 && !n.textContent.trim()) || n.nodeName === 'BR');
  while (isBlank(el.firstChild)) el.firstChild.remove();
  while (isBlank(el.lastChild)) el.lastChild.remove();
  if (el.firstChild && el.firstChild.nodeType === 3) el.firstChild.textContent = el.firstChild.textContent.replace(/^\s+/, '');
  if (el.lastChild && el.lastChild.nodeType === 3) el.lastChild.textContent = el.lastChild.textContent.replace(/\s+$/, '');
  // collapse doubled spaces (e.g. left by an empty icon span) and trim link text
  el.normalize();
  const walker = el.ownerDocument.createTreeWalker(el, 4);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) n.textContent = n.textContent.replace(/\s{2,}/g, ' ');
  el.querySelectorAll('a').forEach((a) => {
    if (a.lastChild && a.lastChild.nodeType === 3) a.lastChild.textContent = a.lastChild.textContent.replace(/\s+$/, '');
    if (a.firstChild && a.firstChild.nodeType === 3) a.firstChild.textContent = a.firstChild.textContent.replace(/^\s+/, '');
  });
  // drop whitespace directly around <br>
  el.querySelectorAll('br').forEach((br) => {
    const next = br.nextSibling;
    if (next && next.nodeType === 3) next.textContent = next.textContent.replace(/^\s+/, '');
  });
  return el;
}

// Convert one Salesforce help card (.hc-card) into clean heading/paragraph elements.
function cardContent(document, card) {
  const out = [];
  [...card.children].forEach((child) => {
    const tag = child.tagName.toUpperCase();
    if (/^H[1-6]$/.test(tag)) {
      const h = trimNode(appendInline(document, child, document.createElement(tag.toLowerCase())));
      if (h.textContent.trim()) out.push(h);
      return;
    }
    if (/^(SCRIPT|STYLE|SVG|BUTTON)$/.test(tag)) return;
    const p = trimNode(appendInline(document, child, document.createElement('p')));
    if (p.textContent.trim() || p.querySelector('img')) out.push(p);
  });
  // text nodes directly inside the card (rare) are kept as a paragraph
  const loose = [...card.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
  if (loose.length) {
    const p = document.createElement('p');
    p.textContent = loose.map((n) => n.textContent.trim()).join(' ');
    out.push(p);
  }
  return out;
}

function findCards(element) {
  if (element.matches && element.matches('.hc-card')) return [element];
  const cards = [...element.querySelectorAll('.hc-card')].filter((c) => !c.parentElement.closest('.hc-card'));
  if (cards.length) return cards;
  // fallback: columns of the contact grid
  return [...element.querySelectorAll('.cHc_ContactUs > .slds-col, .slds-grid > .slds-col')]
    .filter((c) => c.textContent.trim());
}

// cards-contact: one row per contact card, single cell holding heading, hours, links and social icons.
export default function parse(element, { document, params }) {
  const cells = [];
  findCards(element).forEach((card) => {
    const content = cardContent(document, card);
    if (content.length) cells.push([content]);
  });

  const variant = resolveVariant(element, document, params);
  const name = variant ? `cards-contact (${variant})` : 'cards-contact';
  const block = WebImporter.Blocks.createBlock(document, { name, cells });
  element.replaceWith(block);
}
