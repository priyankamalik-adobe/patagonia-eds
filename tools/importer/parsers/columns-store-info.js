/* eslint-disable */
/* global WebImporter */

import VARIANTS_MAP from './variants-map.js';

// Catalog variant classes for this block (page -> catalog selector -> class), shared across templates.
const VARIANTS = VARIANTS_MAP['columns-store-info'] || {};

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

const BLOCK_TAGS = ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'blockquote', 'table'];
const INLINE_TAGS = ['strong', 'em', 'b', 'i', 'a', 'span', 'sup', 'sub', 'u', 'br', 'small'];

function para(document, html) {
  const p = document.createElement('p');
  p.innerHTML = html;
  // trim leading/trailing <br>
  while (p.firstChild && (p.firstChild.nodeName === 'BR' || (p.firstChild.nodeType === 3 && !p.firstChild.textContent.trim()))) p.firstChild.remove();
  while (p.lastChild && (p.lastChild.nodeName === 'BR' || (p.lastChild.nodeType === 3 && !p.lastChild.textContent.trim()))) p.lastChild.remove();
  return p;
}

function linkPara(document, href, text) {
  const p = document.createElement('p');
  const a = document.createElement('a');
  a.href = href;
  a.textContent = text;
  p.append(a);
  return p;
}

// Copy content in document order; loose inline runs (text, <br>, links) become one <p>.
function copyFlow(container, document, cell, skip) {
  let run = [];
  const flush = () => {
    const html = run.map((n) => (n.nodeType === 3 ? n.textContent.replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c])) : n.outerHTML)).join('');
    if (clean(run.map((n) => n.textContent).join(''))) cell.push(para(document, html.trim()));
    run = [];
  };
  [...container.childNodes].forEach((node) => {
    if (node.nodeType === 3) { run.push(node); return; }
    if (node.nodeType !== 1) return;
    const el = node;
    if (skip && skip(el)) return;
    const tag = el.tagName.toLowerCase();
    if (['script', 'style', 'svg', 'button', 'noscript', 'meta', 'nav'].includes(tag)) return;
    if (INLINE_TAGS.includes(tag)) {
      if (tag === 'br' && !run.length) return;
      run.push(el);
      return;
    }
    flush();
    if (BLOCK_TAGS.includes(tag)) {
      if (!clean(el.textContent)) return;
      const copy = document.createElement(tag);
      copy.innerHTML = el.innerHTML;
      copy.querySelectorAll('svg, button, script').forEach((n) => n.remove());
      cell.push(tag === 'p' ? para(document, copy.innerHTML) : copy);
    } else if (tag === 'iframe') {
      const src = el.getAttribute('src') || el.getAttribute('data-src');
      if (src) cell.push(linkPara(document, src, src));
    } else if (tag === 'img') {
      const img = document.createElement('img');
      img.src = el.getAttribute('data-src') || el.getAttribute('src');
      img.alt = el.getAttribute('alt') || '';
      if (img.getAttribute('src')) cell.push(img);
    } else if (tag === 'hr') {
      cell.push(document.createElement('hr'));
    } else {
      copyFlow(el, document, cell, skip);
    }
  });
  flush();
  return cell;
}

export default function parse(element, { document, params }) {
  const variant = resolveVariant(element, document, params);
  const name = variant ? `columns-store-info (${variant})` : 'columns-store-info';

  const cols = [...element.querySelectorAll('.store-info-col')];
  const contactEl = element.querySelector('.store-info-details') || cols[0];
  const detailsEl = element.querySelector('.store-info-description') || cols[1];

  const contact = [];
  if (contactEl) {
    const phone = contactEl.querySelector('.store-info-phone a, a[href^="tel:"]');
    if (phone) contact.push(linkPara(document, phone.getAttribute('href'), clean(phone.textContent)));
    const address = contactEl.querySelector('.store-info-address');
    if (address) copyFlow(address, document, contact);
    contactEl.querySelectorAll('a[href]').forEach((a) => {
      if (a === phone || (address && address.contains(a))) return;
      const text = clean(a.textContent);
      if (text) contact.push(linkPara(document, a.getAttribute('href'), text));
    });
    if (!phone && !address) copyFlow(contactEl, document, contact);
  }

  const details = [];
  if (detailsEl) copyFlow(detailsEl, document, details);
  // store pages with events: heading, calendar embed, social handle and follow link
  element.querySelectorAll('.store-locator-iframe-wrap').forEach((wrap) => copyFlow(wrap, document, details));

  if (!contact.length && !details.length) {
    copyFlow(element, document, details, (el) => el.matches('nav, .navigation-subnav-content'));
  }

  const cells = [[contact.length ? contact : [''], details.length ? details : ['']]];
  const block = WebImporter.Blocks.createBlock(document, { name, cells });
  element.replaceWith(block);
}
