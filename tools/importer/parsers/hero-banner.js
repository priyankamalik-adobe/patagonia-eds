/* eslint-disable */
/* global WebImporter */

import VARIANTS_MAP from './variants-map.js';

// Catalog variant classes for this block (page -> catalog selector -> class), shared across templates.
const VARIANTS = VARIANTS_MAP['hero-banner'] || {};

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
  const root = element.querySelector('.hero-main') || element;

  // ---- media cell: background video (mp4 link + poster) or background image
  const mediaCell = [];
  const video = root.querySelector('video');
  const videoSource = video ? video.querySelector('source') : null;
  const videoSrc = video
    ? ((videoSource && (videoSource.getAttribute('src') || videoSource.getAttribute('data-src')))
      || video.getAttribute('src') || video.getAttribute('data-src') || '')
    : '';
  const bgImg = root.querySelector('.hero-main__bg img, figure.hero-main__bg img, [class*="hero-main__bg"] img');
  const svgHeadline = root.querySelector('img.hero-main__svg');
  if (videoSrc) {
    const poster = video.getAttribute('poster') || video.getAttribute('data-poster');
    if (poster) mediaCell.push(makeImage(document, poster, ''));
    const p = document.createElement('p');
    const a = document.createElement('a');
    a.href = videoSrc;
    a.textContent = videoSrc;
    p.append(a);
    mediaCell.push(p);
  } else if (bgImg) {
    mediaCell.push(makeImage(document, imageSrc(bgImg), bgImg.getAttribute('alt')));
  } else {
    // generic fallback: first image that is not part of the text content
    const anyImg = [...root.querySelectorAll('img')].find((i) => i !== svgHeadline && !i.closest('a, .hero-main__content'));
    if (anyImg) mediaCell.push(makeImage(document, imageSrc(anyImg), anyImg.getAttribute('alt')));
  }

  // ---- content cell
  const contentCell = [];
  const contentRoot = root.querySelector('.hero-main__content') || root;
  const eyebrow = contentRoot.querySelector('.hero-main__eyebrow, [class*="eyebrow"]');
  if (eyebrow && cleanText(eyebrow)) {
    const p = document.createElement('p');
    p.textContent = cleanText(eyebrow);
    contentCell.push(p);
  }

  const heading = contentRoot.querySelector('h1, h2, h3, h4:not(.hero-main__overlay-info-blurb)');
  if (svgHeadline) {
    // headline rendered as an SVG wordmark: keep the image and use its alt as the heading text
    const h1 = document.createElement('h1');
    if (heading && cleanText(heading)) h1.textContent = cleanText(heading);
    else h1.append(makeImage(document, svgHeadline.getAttribute('src'), svgHeadline.getAttribute('alt')));
    contentCell.push(h1);
    if (heading && cleanText(heading)) contentCell.push(makeImage(document, svgHeadline.getAttribute('src'), svgHeadline.getAttribute('alt')));
  } else if (heading && cleanText(heading)) {
    const level = /^H[1-6]$/.test(heading.tagName) ? heading.tagName.toLowerCase() : 'h1';
    // Hero rows unchanged (image row | content row: heading, subheading, CTA). The heading keeps its
    // line breaks and superscripts (e.g. "Worn<br>Wear<sup>®</sup>").
    const h = document.createElement(level);
    const copyInline = (src, dest) => {
      src.childNodes.forEach((n) => {
        if (n.nodeType === 3) { dest.append(document.createTextNode(n.textContent.replace(/\s+/g, ' '))); return; }
        if (n.nodeType !== 1) return;
        const tag = n.tagName.toLowerCase();
        if (tag === 'br') { dest.append(document.createElement('br')); return; }
        if (tag === 'sup' || tag === 'sub' || tag === 'em' || tag === 'strong') {
          const keep = document.createElement(tag); copyInline(n, keep); dest.append(keep); return;
        }
        if (['script', 'style', 'svg', 'button'].includes(tag)) return;
        copyInline(n, dest);
      });
    };
    copyInline(heading, h);
    if (!h.querySelector('br, sup, sub, em, strong')) h.textContent = cleanText(heading);
    else {
      if (h.firstChild && h.firstChild.nodeType === 3) h.firstChild.textContent = h.firstChild.textContent.replace(/^\s+/, '');
      if (h.lastChild && h.lastChild.nodeType === 3) h.lastChild.textContent = h.lastChild.textContent.replace(/\s+$/, '');
    }
    contentCell.push(h);
  }

  const used = new Set([eyebrow, heading].filter(Boolean));
  contentRoot.querySelectorAll('.hero-main__subhead, p, .hero-main__copy, .hero-main__body').forEach((p) => {
    if ([...used].some((u) => u.contains(p) || p.contains(u))) return;
    if (p.closest('.hero-main__overlay-info, .hero-main__cta-wrapper, a')) return;
    const text = cleanText(p);
    if (!text) return;
    used.add(p);
    const out = document.createElement('p');
    out.textContent = text;
    contentCell.push(out);
  });

  // CTAs: primary -> <strong>, secondary -> <em>; all in one paragraph so they render as a button group
  const ctas = [...contentRoot.querySelectorAll('a[href]')]
    .filter((a) => !a.closest('.hero-main__overlay-info') && cleanText(a));
  if (ctas.length) {
    const p = document.createElement('p');
    ctas.forEach((a, i) => {
      const secondary = /secondary|outlined/.test(a.className) && i > 0;
      p.append(makeLink(document, a, secondary ? 'em' : 'strong'));
      if (i < ctas.length - 1) p.append(' ');
    });
    contentCell.push(p);
  }

  // photo caption (shown behind the camera button on the source)
  const blurb = root.querySelector('.hero-main__overlay-info-blurb');
  const credit = root.querySelector('.hero-main__overlay-info-caption');
  if (cleanText(blurb) || cleanText(credit)) {
    const p = document.createElement('p');
    const em = document.createElement('em');
    em.textContent = [cleanText(blurb), cleanText(credit)].filter(Boolean).join(' Photo: ');
    p.append(em);
    contentCell.push(p);
  }

  const cells = [];
  if (mediaCell.length) cells.push([mediaCell]);
  cells.push([contentCell]);

  const variant = resolveVariant(element, document, params);
  const name = variant ? `hero-banner (${variant})` : 'hero-banner';
  const block = WebImporter.Blocks.createBlock(document, { name, cells });
  element.replaceWith(block);
}
