/* eslint-disable */
/* global WebImporter */

import { resolveBlockVariant, blockName } from './resolve-variant.js';

// Every catalog instance of accordion-disclosure uses the single option class "dark-light".
const VARIANT = 'dark-light';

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

export default function parse(element, { document, params }) {
  const cells = [];
  // item = toggle (label) + content panel; fall back to native <details>/<summary>
  let groups = [...element.querySelectorAll('.accordion-group')];
  const pairs = [];
  if (groups.length) {
    groups.forEach((g) => {
      pairs.push([g.querySelector('.accordion-toggle, [aria-controls], [data-bs-toggle="collapse"]'), g.querySelector('.accordion-content, .collapse, [role="region"]')]);
    });
  } else if ((groups = [...element.querySelectorAll('details')]).length) {
    groups.forEach((d) => {
      const summary = d.querySelector('summary');
      const body = document.createElement('div');
      [...d.childNodes].filter((n) => n !== summary).forEach((n) => body.append(n.cloneNode(true)));
      pairs.push([summary, body]);
    });
  } else {
    element.querySelectorAll('[aria-controls]').forEach((t) => {
      const id = t.getAttribute('aria-controls');
      const panel = id ? element.querySelector(`[id="${id}"]`) : null;
      if (panel) pairs.push([t, panel]);
    });
  }

  // PDP fallback: the selector matched a single toggle button (e.g. "Shipping & Returns", a modal opener)
  // inside div.accordion-group--wrapper; its sibling .accordion-group items are the rest of the accordion.
  const pdpWrapper = !pairs.length && element.parentElement
    && element.parentElement.matches('.accordion-group--wrapper') ? element.parentElement : null;
  const pdpGroups = [];
  if (pdpWrapper) {
    [...pdpWrapper.children].forEach((child) => {
      if (child === element) {
        pairs.push([child.querySelector('.accordion-title') || child, null]);
      } else if (child.matches('.accordion-group')) {
        pdpGroups.push(child);
        // Panel copy: drop d-none items; feature headings (h3 + p inside an li) become "<strong>Label</strong> text".
        const src = child.querySelector('.accordion-content, .collapse, [role="region"]');
        const panel = src ? src.cloneNode(true) : null;
        if (panel) {
          panel.querySelectorAll('.d-none').forEach((n) => n.remove());
          panel.querySelectorAll('li .content-feature__heading').forEach((h) => {
            const strong = document.createElement('strong');
            strong.textContent = cleanText(h);
            h.replaceWith(strong, document.createTextNode(' '));
          });
        }
        pairs.push([child.querySelector('.accordion-toggle, [aria-controls], [data-bs-toggle="collapse"]'), panel]);
      }
    });
  }

  pairs.forEach(([toggle, panel]) => {
    if (!toggle) return;
    const label = document.createElement('p');
    label.textContent = cleanText(toggle);
    const body = panel ? collectContent(document, panel) : [];
    if (!label.textContent && !body.length) return;
    cells.push([label, body.length ? body : '']);
  });

  // section title shown above the accordion on the source (e.g. "Q&A") is kept as a heading before the block
  const title = pdpWrapper ? null : element.querySelector('.faq-title, .page-film-title, .accordion-title');
  if (title && cleanText(title) && !pairs.some(([t]) => t && title.contains(t))) {
    const h2 = document.createElement('h2');
    h2.textContent = cleanText(title);
    element.before(h2);
  }

  const block = WebImporter.Blocks.createBlock(document, { name: blockName('accordion-disclosure', resolveBlockVariant('accordion-disclosure', element, document, params, VARIANT)), cells });
  element.replaceWith(block);
  pdpGroups.forEach((g) => g.remove());
}
