/* eslint-disable */
/* global WebImporter */

// Every catalog instance of login-form uses the single option class "intro-beside".
import VARIANTS_MAP from './variants-map.js';

// Catalog variant for this page (shared map: page -> catalog selector -> class); null = default look.
// Same resolution as the other parsers: the element's catalog selector (params.targets), then a DOM match,
// then the page's single variant. Pages not in the catalog keep the established intro-beside look.
function pageVariant(element, document, params = {}) {
  let key = params.originalURL || '';
  try { const { origin, pathname } = new URL(key); key = `${origin}${pathname.replace(/\/$/, '')}`; } catch (e) { /* keep */ }
  const page = (VARIANTS_MAP['login-form'] || {})[key];
  if (!page) return 'intro-beside';
  const idx = element.getAttribute ? element.getAttribute('data-excat-block') : null;
  const target = idx !== null && params.targets && params.targets.blocks ? params.targets.blocks[Number(idx)] : null;
  if (target && Object.prototype.hasOwnProperty.call(page, target.selector)) return page[target.selector];
  const hit = Object.entries(page).find(([sel]) => {
    try { const m = document.querySelector(sel); return m && (m === element || m.contains(element) || element.contains(m)); } catch (e) { return false; }
  });
  if (hit) return hit[1];
  const values = [...new Set(Object.values(page))];
  return values.length === 1 ? values[0] : null;
}

// Pick the largest candidate from a srcset string.
function largestFromSrcset(srcset) {
  if (!srcset) return '';
  let best = '';
  let bestW = -1;
  srcset.split(/,\s+(?=\S)/).forEach((part) => {
    const [url, size] = part.trim().split(/\s+/);
    const w = parseInt(size, 10) || 0;
    if (url && w >= bestW) { best = url; bestW = w; }
  });
  return best;
}

function imageSrc(img) {
  if (!img) return '';
  const pic = img.closest('picture');
  const fromSources = pic ? [...pic.querySelectorAll('source')]
    .map((s) => largestFromSrcset(s.getAttribute('srcset') || s.getAttribute('data-srcset'))).find(Boolean) : '';
  const src = fromSources
    || largestFromSrcset(img.getAttribute('srcset') || img.getAttribute('data-srcset'))
    || img.getAttribute('data-src') || img.getAttribute('src') || '';
  return src.startsWith('data:') ? (img.getAttribute('data-src') || '') : src;
}

function makeImage(document, src, alt) {
  const img = document.createElement('img');
  img.src = src;
  img.alt = (alt || '').trim();
  return img;
}

function cleanText(node) {
  return (node ? node.textContent : '').replace(/\s+/g, ' ').trim();
}

function makeLink(document, a, wrapTag) {
  const link = document.createElement('a');
  link.href = a.getAttribute('href') || '#';
  link.textContent = cleanText(a) || a.getAttribute('aria-label') || link.href;
  if (!wrapTag) return link;
  const w = document.createElement(wrapTag);
  w.append(link);
  return w;
}

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'IFRAME', 'INPUT', 'SELECT', 'TEXTAREA', 'VIDEO', 'SOURCE', 'META', 'LINK']);
const INLINE_KEEP = new Set(['A', 'STRONG', 'B', 'EM', 'I', 'BR', 'SUP', 'SUB', 'U', 'CODE', 'IMG']);

// Clone inline content of `node` into `target`, keeping links/emphasis/images and unwrapping wrappers.
function appendInline(document, node, target) {
  node.childNodes.forEach((child) => {
    if (child.nodeType === 3) {
      target.append(document.createTextNode(child.textContent.replace(/\s+/g, ' ')));
      return;
    }
    if (child.nodeType !== 1 || SKIP_TAGS.has(child.tagName.toUpperCase())) return;
    const tag = child.tagName.toUpperCase();
    if (tag === 'IMG') {
      const src = imageSrc(child);
      if (src) target.append(makeImage(document, src, child.getAttribute('alt')));
      return;
    }
    if (tag === 'BR') { target.append(document.createElement('br')); return; }
    if (INLINE_KEEP.has(tag)) {
      const el = document.createElement(tag === 'B' ? 'strong' : (tag === 'I' ? 'em' : tag.toLowerCase()));
      if (tag === 'A') el.setAttribute('href', child.getAttribute('href') || '#');
      appendInline(document, child, el);
      if (el.textContent.trim() || el.querySelector('img')) target.append(el);
      return;
    }
    appendInline(document, child, target);
  });
  return target;
}

function trimBreaks(el) {
  while (el.firstChild && ((el.firstChild.nodeType === 3 && !el.firstChild.textContent.trim()) || el.firstChild.nodeName === 'BR')) el.firstChild.remove();
  while (el.lastChild && ((el.lastChild.nodeType === 3 && !el.lastChild.textContent.trim()) || el.lastChild.nodeName === 'BR')) el.lastChild.remove();
  if (el.firstChild && el.firstChild.nodeType === 3) el.firstChild.textContent = el.firstChild.textContent.replace(/^\s+/, '');
  if (el.lastChild && el.lastChild.nodeType === 3) el.lastChild.textContent = el.lastChild.textContent.replace(/\s+$/, '');
  return el;
}

const BLOCKISH = /^(H[1-6]|P|UL|OL|DL|BLOCKQUOTE|TABLE|IMG|PICTURE|FIGURE|DIV|SECTION|ARTICLE|HEADER|FOOTER|ASIDE|NAV|MAIN|LI|FORM|FIELDSET|LABEL|BUTTON|A|SPAN|FIGCAPTION|ADDRESS|DETAILS|SUMMARY|HR)$/;

// Walk `root` and return a flat list of clean block-level elements (headings, paragraphs, lists, images, links).
function collectContent(document, root, opts = {}) {
  const out = [];
  const skip = opts.skip || (() => false);
  let pending = null;
  const flush = () => {
    if (pending && (pending.textContent.trim() || pending.querySelector('img'))) out.push(trimBreaks(pending));
    pending = null;
  };
  const inlineTarget = () => { if (!pending) pending = document.createElement('p'); return pending; };
  const walk = (node) => {
    node.childNodes.forEach((child) => {
      if (child.nodeType === 3) {
        if (child.textContent.trim()) inlineTarget().append(document.createTextNode(child.textContent.replace(/\s+/g, ' ')));
        return;
      }
      if (child.nodeType !== 1) return;
      const tag = child.tagName.toUpperCase();
      if (SKIP_TAGS.has(tag) || skip(child)) return;
      if (child.getAttribute('aria-hidden') === 'true' && !child.querySelector('img')) return;
      if (/^H[1-6]$/.test(tag)) {
        flush();
        const h = trimBreaks(appendInline(document, child, document.createElement(tag.toLowerCase())));
        if (h.textContent.trim() || h.querySelector('img')) out.push(h);
        return;
      }
      if (tag === 'P' || tag === 'BLOCKQUOTE' || tag === 'FIGCAPTION' || tag === 'ADDRESS') {
        flush();
        const hasBlocks = [...child.children].some((c) => /^(P|DIV|UL|OL|H[1-6])$/.test(c.tagName.toUpperCase()));
        if (hasBlocks) { walk(child); flush(); return; }
        const p = trimBreaks(appendInline(document, child, document.createElement(tag === 'BLOCKQUOTE' ? 'blockquote' : 'p')));
        if (p.textContent.trim() || p.querySelector('img')) out.push(p);
        return;
      }
      if (tag === 'UL' || tag === 'OL') {
        flush();
        const list = document.createElement(tag.toLowerCase());
        child.querySelectorAll(':scope > li').forEach((li) => {
          const item = trimBreaks(appendInline(document, li, document.createElement('li')));
          if (item.textContent.trim() || item.querySelector('img')) list.append(item);
        });
        if (list.children.length) out.push(list);
        return;
      }
      if (tag === 'IMG') {
        const src = imageSrc(child);
        if (!src) return;
        flush();
        out.push(makeImage(document, src, child.getAttribute('alt')));
        return;
      }
      if (tag === 'A') {
        const hasBlocks = child.querySelector('h1,h2,h3,h4,h5,h6,p,div,img,ul,ol');
        if (hasBlocks) {
          // block-level link (e.g. a card): keep the content and re-attach the link on its text
          flush();
          const before = out.length;
          walk(child);
          flush();
          const href = child.getAttribute('href');
          if (href) {
            const target = out.slice(before).find((e) => /^H[1-6]$/.test(e.tagName) && !e.querySelector('a'))
              || out.slice(before).find((e) => e.tagName === 'P' && !e.querySelector('a') && e.textContent.trim());
            if (target) {
              const a = document.createElement('a');
              a.href = href;
              while (target.firstChild) a.append(target.firstChild);
              target.append(a);
            } else {
              const p = document.createElement('p');
              p.append(makeLink(document, child));
              out.push(p);
            }
          }
          return;
        }
        const el = document.createElement('a');
        el.href = child.getAttribute('href') || '#';
        appendInline(document, child, el);
        trimBreaks(el);
        if (!el.textContent.trim() && child.getAttribute('aria-label')) el.textContent = child.getAttribute('aria-label');
        if (el.textContent.trim() || el.querySelector('img')) {
          inlineTarget().append(el);
        }
        return;
      }
      if (INLINE_KEEP.has(tag)) {
        const holder = document.createElement('span');
        appendInline(document, { childNodes: [child] }, holder);
        if (holder.textContent.trim() || holder.querySelector('img')) inlineTarget().append(...holder.childNodes);
        return;
      }
      if (tag === 'SPAN' || tag === 'LABEL' || tag === 'SMALL' || tag === 'TIME' || tag === 'FONT' || tag.includes('-')) {
        const hasBlocks = child.querySelector('p,div,h1,h2,h3,h4,h5,h6,ul,ol');
        if (!hasBlocks) {
          const holder = appendInline(document, child, document.createElement('span'));
          if (holder.textContent.trim() || holder.querySelector('img')) {
            const t = inlineTarget();
            if (t.textContent.trim() && !/\s$/.test(t.textContent)) t.append(' ');
            t.append(...holder.childNodes);
          }
          return;
        }
      }
      if (tag === 'BUTTON' && !child.textContent.trim()) return;
      if (tag === 'HR') { flush(); return; }
      // generic container: its boundaries end the current paragraph
      flush();
      walk(child);
      flush();
    });
  };
  walk(root);
  flush();
  return out;
}

function fieldLabel(input, scope) {
  const id = input.getAttribute('id');
  const label = input.closest('label') || (id ? scope.querySelector(`label[for="${id}"]`) : null);
  if (!label) return input.getAttribute('aria-label') || input.getAttribute('placeholder') || input.getAttribute('name') || '';
  const span = [...label.querySelectorAll(':scope > span')].map(cleanText).find(Boolean);
  return span || cleanText(label);
}

function absolute(url, base) {
  try { return new URL(url, base).href; } catch (e) { return url; }
}

export default function parse(element, { document, params }) {
  const base = (params && params.originalURL) || 'https://www.patagonia.com/';
  const cells = [];
  const form = element.matches('form') ? element : element.querySelector('form');

  // ---- row 1 (intro-beside): everything outside the form
  // the intro column is the sibling column of the one holding the form
  let introRoot = null;
  if (form) {
    let col = form;
    while (col.parentElement && col.parentElement !== element.parentElement) {
      const sibling = [...col.parentElement.children].find((c) => c !== col && !c.contains(form) && cleanText(c));
      if (sibling) { introRoot = sibling; break; }
      col = col.parentElement;
    }
  }
  const intro = [];
  if (introRoot) {
    intro.push(...collectContent(document, introRoot, {
      // conditional panels hidden until a category is picked; their FAQ link is kept below
      skip: (n) => n.matches('section.hidden, .hidden, select, .pristine-error, .invalid-feedback'),
    }));
    introRoot.querySelectorAll('select').forEach((select) => {
      const list = document.createElement('ul');
      [...select.options].filter((o) => !o.disabled && cleanText(o)).forEach((o) => {
        const li = document.createElement('li');
        li.textContent = cleanText(o);
        list.append(li);
      });
      if (list.children.length) intro.push(list);
    });
    // eligibility confirmation + FAQ link from the panel revealed after choosing a category
    introRoot.querySelectorAll('.hidden .form-check-label, .hidden .pro-landing__faq').forEach((n) => {
      intro.push(...collectContent(document, { childNodes: [n] }));
    });
  }
  cells.push([intro.length ? intro : '']);

  if (!form) {
    const rest = collectContent(document, element);
    if (rest.length) cells.push([rest]);
  } else {
    // ---- header: title + subhead inside the form
    const header = collectContent(document, form, {
      skip: (n) => n.matches('.custom-input, .input-wrapper, .form-check, fieldset, label, .password__help, .recaptcha-container, button, input, select, textarea, .pristine-error, .invalid-feedback'),
    });
    if (header.length) cells.push([header]);

    // ---- fields
    form.querySelectorAll('input, select, textarea').forEach((input) => {
      const tag = input.tagName.toLowerCase();
      const type = tag === 'input' ? (input.getAttribute('type') || 'text').toLowerCase() : tag;
      if (['hidden', 'submit', 'button', 'image', 'reset'].includes(type)) return;
      if (input.closest('.recaptcha-container, .grecaptcha-badge') || /recaptcha/i.test(input.getAttribute('name') || '')) return;
      let label = fieldLabel(input, form);
      if (!label) return;
      if (input.hasAttribute('required') || (input.closest('.required'))) label = `${label.replace(/\*\s*$/, '').trim()} *`;
      let typeCell = type;
      if (type === 'select') {
        const choices = [...input.options].filter((o) => !o.disabled).map(cleanText).filter(Boolean);
        typeCell = `select: ${choices.join(', ')}`;
      }
      cells.push([label, typeCell]);
    });

    const action = form.getAttribute('action');
    if (action) cells.push(['action', absolute(action, base)]);

    // ---- links after the fields (e.g. Password Help?), de-duplicated by text
    const seen = new Set();
    const links = [];
    form.querySelectorAll('a[href]').forEach((a) => {
      const text = cleanText(a);
      if (!text || seen.has(text)) return;
      seen.add(text);
      const p = document.createElement('p');
      const link = document.createElement('a');
      link.href = absolute(a.getAttribute('href'), base);
      link.textContent = text;
      p.append(link);
      links.push(p);
    });
    if (links.length) cells.push([links]);

    // ---- buttons: first submit is primary, others secondary
    const buttons = [...form.querySelectorAll('button[type="submit"], input[type="submit"], button:not([type])')]
      .map((b) => cleanText(b) || b.getAttribute('value') || '').filter(Boolean);
    buttons.forEach((text) => cells.push(['submit', text]));
  }

  // keep the table rectangular: one-cell rows span both columns
  const width = Math.max(...cells.map((r) => r.length));
  const rows = cells.map((r) => (r.length < width ? [...r, ...Array(width - r.length).fill('')] : r));

  const variant = pageVariant(element, document, params);
  const block = WebImporter.Blocks.createBlock(document, { name: variant ? `login-form (${variant})` : 'login-form', cells: rows });
  element.replaceWith(block);
}
