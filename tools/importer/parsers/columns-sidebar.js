/* eslint-disable */
/* global WebImporter */

import { resolveBlockVariant, blockName } from './resolve-variant.js';

// Every catalog instance of columns-sidebar uses the plain block (no option class).

function clean(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

function copyFlow(container, document, cell, skip) {
  // copy block-level content in document order; descend through generic wrappers
  [...container.children].forEach((el) => {
    if (skip && skip.includes(el)) return;
    const tag = el.tagName.toLowerCase();
    if (['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'blockquote'].includes(tag)) {
      if (!clean(el.textContent) && !el.querySelector('img')) return;
      const copy = document.createElement(tag);
      copy.innerHTML = el.innerHTML;
      copy.querySelectorAll('svg, button, script, style').forEach((n) => n.remove());
      copy.querySelectorAll('span').forEach((s) => s.replaceWith(...s.childNodes));
      cell.push(copy);
    } else if (tag === 'hr') {
      cell.push(document.createElement('hr'));
    } else if (tag === 'img') {
      const img = document.createElement('img');
      img.src = el.getAttribute('data-src') || el.getAttribute('src');
      img.alt = el.getAttribute('alt') || '';
      if (img.getAttribute('src')) cell.push(img);
    } else if (tag === 'a') {
      const text = clean(el.textContent);
      if (!text) return;
      const p = document.createElement('p');
      const a = document.createElement('a');
      a.href = el.getAttribute('href');
      a.textContent = text;
      p.append(a);
      cell.push(p);
    } else if (tag === 'figure') {
      // series logos are inline SVGs (not importable); keep any real <img>
      if (el.querySelector('img')) copyFlow(el, document, cell);
    } else if (['svg', 'script', 'style', 'button'].includes(tag)) {
      // decorative
    } else if (el.children.length) {
      copyFlow(el, document, cell);
    } else if (clean(el.textContent)) {
      const p = document.createElement('p');
      p.textContent = clean(el.textContent);
      cell.push(p);
    }
  });
  return cell;
}

export default function parse(element, { document, params }) {
  const mainEl = element.querySelector('.page-film-content') || element.querySelector('[class*="col-"]') || element;
  const asideEl = element.querySelector('.page-film-sidebar, aside, .post__take-action');

  const main = [];
  const subhead = mainEl.querySelector('.page-film-subhead');
  if (subhead && clean(subhead.textContent)) {
    const p = document.createElement('p');
    p.textContent = clean(subhead.textContent);
    main.push(p);
  }
  const body = mainEl.querySelector('.post__wrapper');
  if (body) {
    copyFlow(body, document, main);
  } else if (mainEl !== element) {
    copyFlow(mainEl, document, main, [subhead]);
  }

  const aside = [];
  if (asideEl && asideEl !== mainEl && !mainEl.contains(asideEl)) {
    const hdr = asideEl.querySelector('.post__take-action__hdr, h1, h2, h3, h4, h5, h6');
    if (hdr && clean(hdr.textContent)) {
      const h = document.createElement('h3');
      h.textContent = clean(hdr.textContent);
      aside.push(h);
    }
    const asideBody = asideEl.querySelector('.post__take-action__body');
    if (asideBody) copyFlow(asideBody, document, aside);
    asideEl.querySelectorAll('a[href]').forEach((a) => {
      if (asideBody && asideBody.contains(a)) return;
      if (hdr && hdr.contains(a)) return;
      const text = clean(a.textContent);
      if (!text) return;
      const p = document.createElement('p');
      const strong = document.createElement('strong');
      const link = document.createElement('a');
      link.href = a.getAttribute('href');
      link.textContent = text;
      strong.append(link);
      p.append(strong);
      aside.push(p);
    });
  }

  const cells = [[main.length ? main : [''], aside.length ? aside : ['']]];
  const block = WebImporter.Blocks.createBlock(document, { name: blockName('columns-sidebar', resolveBlockVariant('columns-sidebar', element, document, params, null)), cells });
  element.replaceWith(block);
}
