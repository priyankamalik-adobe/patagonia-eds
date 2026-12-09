/* eslint-disable */
/* global WebImporter */

import cardsShopTheLookParser from './cards-shop-the-look.js';
import cardsProductParser from './cards-product.js';

// Blocks that can sit inside a tab panel; each is parsed in place so the panel's fragment keeps the block.
// Tabs rows unchanged (label cell | content cell = fragment link). Blocks nested in a panel are parsed first:
const NESTED_BLOCKS = [
  { selector: 'minimal-product-carousel > div > div > div:nth-of-type(2)', parser: cardsShopTheLookParser },
  // product grids in a tab panel (desktop copy only; the mobile duplicate is hidden on the source)
  // (target the d-none/d-xl-block container itself so the block table replaces it and isn't skipped as hidden)
  { selector: 'div.product-list__grid.d-xl-block', parser: cardsProductParser },
];

import VARIANTS_MAP from './variants-map.js';

// Catalog variant classes for this block (page -> catalog selector -> class), shared across templates.
const VARIANTS = VARIANTS_MAP['tabs-pill'] || {};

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

const SKIP_TAGS = ['script', 'style', 'svg', 'button', 'noscript', 'meta', 'link', 'template', 'input', 'select', 'form', 'iframe'];
const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'];
const INLINE_KEEP = ['a', 'strong', 'b', 'em', 'i', 'u', 'sup', 'sub', 'br'];
const BLOCKISH = 'div, p, section, article, aside, figure, ul, ol, li, table, h1, h2, h3, h4, h5, h6, img, picture, iframe, video, library-dis-image';

function isHidden(el) {
  return el.classList && (el.classList.contains('d-none') || el.getAttribute('aria-hidden') === 'true' || el.hidden);
}

function bestImageSrc(img) {
  const bad = (s) => !s || /^data:/.test(s) || /\/1x1\.(png|gif)/.test(s);
  const fromSet = (set) => {
    const parts = (set || '').split(',').map((p) => p.trim().split(/\s+/)[0]).filter(Boolean);
    return parts.length ? parts[parts.length - 1] : null;
  };
  const lib = img.closest && img.closest('library-dis-image');
  const candidates = [
    img.getAttribute('data-src'),
    fromSet(img.getAttribute('data-srcset')),
    img.getAttribute('src'),
    fromSet(img.getAttribute('srcset')),
    lib ? lib.getAttribute('base') : null,
  ];
  return candidates.find((s) => !bad(s)) || null;
}

function makeImage(document, src, alt) {
  const img = document.createElement('img');
  img.src = src;
  img.alt = alt && alt !== 'null' ? alt : '';
  return img;
}

// Copy inline content (text, links, emphasis, <br>) into `target`, dropping decoration.
function copyInline(source, target, document) {
  [...source.childNodes].forEach((node) => {
    if (node.nodeType === 3) {
      target.append(document.createTextNode(node.textContent.replace(/\s+/g, ' ')));
      return;
    }
    if (node.nodeType !== 1 || isHidden(node)) return;
    const tag = node.tagName.toLowerCase();
    if (SKIP_TAGS.includes(tag) || tag === 'img' || tag === 'picture') return;
    if (INLINE_KEEP.includes(tag)) {
      const copy = document.createElement(tag);
      if (tag === 'a') copy.href = node.getAttribute('href') || '';
      copyInline(node, copy, document);
      if (tag === 'br' || clean(copy.textContent)) target.append(copy);
      return;
    }
    // block-level children inside inline content (animated heading lines): keep line breaks
    if (['li', 'div', 'p'].includes(tag) && clean(target.textContent) && clean(node.textContent)) {
      target.append(document.createElement('br'));
    }
    copyInline(node, target, document);
  });
  return target;
}

// Walk `root` in document order and emit default content (headings, paragraphs, images, links)
// into `out`. Lit/web-component wrappers, hidden duplicates and slider controls are dropped.
function flowContent(root, document, out, opts = {}) {
  const state = { links: new Set(), texts: new Set(), ...opts };
  const trimEdges = (el) => {
    if (!el.querySelectorAll) return el;
    el.querySelectorAll('a, strong, em, b, i, u').forEach((n) => {
      if ([...n.childNodes].every((c) => c.nodeType === 3)) n.textContent = clean(n.textContent);
    });
    const strip = (pick, re) => {
      let n = pick(el);
      while (n && n.nodeType === 3 && !n.textContent.trim()) { n.remove(); n = pick(el); }
      if (n && n.nodeType === 3) n.textContent = n.textContent.replace(re, '');
    };
    strip((e) => e.firstChild, /^\s+/);
    strip((e) => e.lastChild, /\s+$/);
    return el;
  };
  const pushText = (raw) => {
    const el = trimEdges(raw);
    const hrefs = el.querySelectorAll ? [...el.querySelectorAll('a')].map((a) => a.getAttribute('href')).join(' ') : '';
    const key = `${el.tagName}|${clean(el.textContent)}|${hrefs}`;
    // drop repeats of recently emitted text (lit components render captions several times)
    state.recent = state.recent || [];
    if (!clean(el.textContent) || state.recent.includes(key)) return;
    state.recent.push(key);
    if (state.recent.length > 4) state.recent.shift();
    if (state.pendingHref && /^H[1-6]$/.test(el.tagName) && !el.querySelector('a')) {
      const a = document.createElement('a');
      a.href = state.pendingHref;
      a.append(...el.childNodes);
      el.append(a);
      state.pendingHref = null;
    }
    out.push(el);
  };
  const walk = (el) => {
    [...el.childNodes].forEach((node) => {
      if (node.nodeType === 3) {
        if (clean(node.textContent)) {
          const p = document.createElement('p');
          p.textContent = clean(node.textContent);
          pushText(p);
        }
        return;
      }
      if (node.nodeType !== 1 || isHidden(node)) return;
      const tag = node.tagName.toLowerCase();
      if (SKIP_TAGS.includes(tag)) return;
      if (state.skip && node.matches && node.matches(state.skip)) return;
      // A block table built by a nested block's parser (e.g. shop-the-look cards): keep it whole.
      if (tag === 'table') {
        out.push(node);
        return;
      }
      if (tag === 'img') {
        const src = bestImageSrc(node);
        if (src && !state.texts.has(`IMG|${src}`)) {
          state.texts.add(`IMG|${src}`);
          out.push(makeImage(document, src, node.getAttribute('alt')));
        }
        return;
      }
      if (tag === 'library-dis-image' && !node.querySelector('img') && node.getAttribute('base')) {
        out.push(makeImage(document, node.getAttribute('base'), node.getAttribute('alt')));
        return;
      }
      if (HEADINGS.includes(tag)) {
        // logo headings: keep their images
        node.querySelectorAll('img').forEach((img) => walk({ childNodes: [img] }));
        pushText(copyInline(node, document.createElement(tag), document));
        return;
      }
      if (tag === 'video') {
        const source = node.querySelector('source');
        const src = node.getAttribute('src') || (source && (source.getAttribute('src') || source.getAttribute('data-src')));
        const poster = node.getAttribute('poster');
        if (poster) out.push(makeImage(document, poster, ''));
        if (src) {
          const p = document.createElement('p');
          const a = document.createElement('a');
          a.href = src;
          a.textContent = src;
          p.append(a);
          out.push(p);
        }
        return;
      }
      if (tag === 'a') {
        const href = node.getAttribute('href');
        const text = clean(node.textContent);
        if (node.querySelector('img, picture, library-dis-image')) walk(node);
        // empty overlay link (card__link-full etc.): rebuild it on the next title instead
        if (!text && href && !node.querySelector('img, picture, library-dis-image')) { state.pendingHref = href; return; }
        if (!href || !text || state.links.has(`${href}|${text}`)) return;
        state.links.add(`${href}|${text}`);
        const p = document.createElement('p');
        const a = document.createElement('a');
        a.href = href;
        a.textContent = text;
        p.append(a);
        out.push(p);
        return;
      }
      if ((tag === 'ul' || tag === 'ol') && node.querySelector(':scope > li div, :scope > li p, :scope > li h1, :scope > li h2, :scope > li h3, :scope > li h4, :scope > li img')) {
        walk(node);
        return;
      }
      if (tag === 'ul' || tag === 'ol') {
        const list = document.createElement(tag);
        node.querySelectorAll(':scope > li').forEach((li) => {
          if (isHidden(li) || !clean(li.textContent)) return;
          list.append(copyInline(li, document.createElement('li'), document));
        });
        if (list.children.length) pushText(list);
        return;
      }
      const leaf = !node.querySelector(BLOCKISH);
      if ((tag === 'p' || leaf) && clean(node.textContent)) {
        node.querySelectorAll('a[href]').forEach((a) => state.links.add(`${a.getAttribute('href')}|${clean(a.textContent)}`));
        const cls = typeof node.className === 'string' ? node.className : '';
        const isTitle = /(^|[\s_-])(title|header|heading|headline)([\s_-]|$)/.test(cls) && !/subhead|eyebrow/.test(cls);
        pushText(copyInline(node, document.createElement(isTitle ? 'h3' : 'p'), document));
        if (tag === 'p') node.querySelectorAll('img').forEach((img) => walk({ childNodes: [img] }));
        return;
      }
      walk(node);
    });
  };
  walk(root);
  return out;
}

function slugify(text) {
  return clean(text).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'item';
}

function pageSlugPath(params) {
  try {
    const { pathname } = new URL(params.originalURL);
    const p = pathname.replace(/\/$/, '').replace(/\.html?$/, '');
    return p.split('/').filter(Boolean).map(slugify).join('/') || 'index';
  } catch (e) {
    return 'page';
  }
}

// Wrap `nodes` into a fragment document and register it on params.fragments; returns the path.
function registerFragment(document, params, path, nodes) {
  const el = document.createElement('div');
  nodes.forEach((n) => el.append(n));
  if (params && Array.isArray(params.fragments)) params.fragments.push({ element: el, path });
  return path;
}

function fragmentLink(document, path) {
  const a = document.createElement('a');
  a.href = path;
  a.textContent = path;
  return a;
}

// Tab labels: pane-tab buttons (Patagonia multi-tool pane tabs) or generic role=tab elements.
function findLabels(scope) {
  const buttons = [...scope.querySelectorAll('.pane-tabs__btn-group button, .pane-tab, [role="tab"]')]
    .filter((b, i, all) => all.indexOf(b) === i && !all.some((o) => o !== b && o.contains(b)));
  return buttons.map((b) => clean((b.querySelector('.pane-tab__txt') || b).textContent) || clean(b.getAttribute('aria-label')))
    .filter(Boolean);
}

// Panels live in .pane-tabs__content, a sibling of the tab wrapper; some catalog selectors match
// only the wrapper, others the whole multi-tool section.
function findPanels(element) {
  const paneTabs = element.closest('.pane-tabs') || element.querySelector('.pane-tabs');
  const content = (paneTabs && paneTabs.querySelector(':scope > .pane-tabs__content'))
    || element.querySelector('.pane-tabs__content')
    || (element.parentElement && element.parentElement.querySelector(':scope > .pane-tabs__content'));
  if (!content) return { content: null, panels: [] };
  return { content, panels: [...content.children] };
}

export default function parse(element, { document, params }) {
  const variant = resolveVariant(element, document, params);
  const name = variant ? `tabs-pill (${variant})` : 'tabs-pill';

  const labels = findLabels(element);
  const { content, panels } = findPanels(element);

  // Section header (title/intro) when the selector matched the whole multi-tool section.
  const header = element.querySelector('.multi-tool__header');
  if (header) {
    const intro = flowContent(header, document, []);
    intro.forEach((n) => element.before(n));
  }

  if (!labels.length) {
    // Slider controls without tabs (prev/next buttons only): nothing to author.
    const leftover = flowContent(element, document, []);
    leftover.forEach((n) => element.before(n));
    element.remove();
    return;
  }

  params = params || {};
  params.tabsPillCount = (params.tabsPillCount || 0) + 1;
  const base = `/fragments/${pageSlugPath(params)}/tabs-${params.tabsPillCount}`;

  const cells = labels.map((label, i) => {
    const panel = panels[i];
    // Blocks nested in a tab panel are parsed into block tables before the panel is flattened.
    if (panel) {
      NESTED_BLOCKS.forEach(({ selector, parser }) => {
        panel.querySelectorAll(selector).forEach((el) => {
          try { parser(el, { document, params }); } catch (e) { /* keep the panel's plain content */ }
        });
      });
    }
    const nodes = panel ? flowContent(panel, document, []) : [];
    if (!nodes.length) return [label, ''];
    if (!params.fragments) return [label, nodes];
    const path = `${base}/${slugify(label)}`;
    registerFragment(document, params, path, nodes);
    return [label, fragmentLink(document, path)];
  });

  const block = WebImporter.Blocks.createBlock(document, { name, cells });
  if (content && !element.contains(content)) content.remove();
  element.replaceWith(block);
}
