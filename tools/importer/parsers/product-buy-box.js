/* eslint-disable */
/* global WebImporter */

import VARIANTS_MAP from './variants-map.js';

// Catalog variant classes for this block (page -> catalog selector -> class), shared across templates.
// Fallback mirrors migration-work/block-context/product-buy-box/variants.json until the shared map
// carries a product-buy-box entry.
const FALLBACK_VARIANTS = {
  'https://www.patagonia.com/water-lines-a-life-on-marshes-rivers-seas-and-in-the-rain-hardcover-book/BK945.html': {
    'body > main > div > div.page.page-pdp.product-detail.page-pdp-2-col > section > div.page-pdp-2-col__right-column > div.column-wrapper > div.pdp-buy.pdp-buy--book > div > div.buy-config > div.veiled > div.buy-config__cta-group.buy-config__cta-group--ship': 'red',
  },
  'https://www.patagonia.com/worn-wear/product/used-ws-los-gatos-bomber-jacket/25240WW.html': {
    'body > main > div > div.page.page-pdp.product-detail.page-pdp-2-col > section > div.page-pdp-2-col__right-column > div.column-wrapper > div.pdp-buy > div > div.buy-config': 'alt',
  },
};
const VARIANTS = VARIANTS_MAP['product-buy-box'] || FALLBACK_VARIANTS;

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

// ---------- helpers ----------

function clean(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

// Hidden UI state (d-none / sr-only / hidden), checked up to (and including) the boundary.
function isHidden(node, boundary) {
  let el = node;
  while (el && el.nodeType === 1) {
    const cls = ` ${el.getAttribute('class') || ''} `;
    if (/\s(d-none|sr-only)\s/.test(cls) || el.hasAttribute('hidden')) return true;
    if (el === boundary) break;
    el = el.parentElement;
  }
  return false;
}

// Visible text of a node, ignoring sr-only / d-none descendants.
function visibleText(node) {
  if (!node) return '';
  const copy = node.cloneNode(true);
  copy.querySelectorAll('.sr-only, .d-none, [hidden], script, style, svg').forEach((n) => n.remove());
  return clean(copy.textContent);
}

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

function mediaSrc(container) {
  const pic = container.matches('picture') ? container : container.querySelector('picture');
  const img = container.matches('img') ? container : container.querySelector('img');
  const fromSources = pic ? [...pic.querySelectorAll('source')]
    .map((s) => largestFromSrcset(s.getAttribute('srcset') || s.getAttribute('data-srcset')))
    .find(Boolean) : '';
  const src = fromSources
    || (img && (largestFromSrcset(img.getAttribute('srcset') || img.getAttribute('data-srcset'))
      || img.getAttribute('data-src') || img.getAttribute('src'))) || '';
  return { src, alt: img ? clean(img.getAttribute('alt')) : '' };
}

// Dynamic Media swatch thumbs carry a tiny sw/sh; request the large rendition instead.
function upscaleSwatch(src) {
  if (!src) return src;
  return src.replace(/([?&])sw=\d+/, '$1sw=1400').replace(/([?&])sh=\d+/, '$1sh=1400');
}

function makeImg(document, src, alt) {
  const img = document.createElement('img');
  img.src = src;
  if (alt) img.alt = alt;
  return img;
}

function p(document, text, tag) {
  const para = document.createElement('p');
  if (tag) {
    const inner = document.createElement(tag);
    inner.textContent = text;
    para.append(inner);
  } else {
    para.textContent = text;
  }
  return para;
}

function list(document, items) {
  const ul = document.createElement('ul');
  items.forEach((t) => {
    const li = document.createElement('li');
    li.textContent = t;
    ul.append(li);
  });
  return ul;
}

function dedupe(arr) {
  return [...new Set(arr.filter(Boolean))];
}

// Price block (.price): sale price, struck list price, discount label.
function buildPrice(document, priceWrap) {
  if (!priceWrap) return null;
  const sale = clean((priceWrap.querySelector('.sales .value') || {}).textContent);
  const listPrice = clean((priceWrap.querySelector('.strike-through .value, .list .value') || {}).textContent);
  const discount = clean((priceWrap.querySelector('.discount-percentage') || {}).textContent);
  const fallback = sale || listPrice ? '' : clean(priceWrap.textContent);
  if (!sale && !listPrice && !fallback) return null;
  const para = document.createElement('p');
  if (fallback) {
    para.textContent = fallback;
    return para;
  }
  if (sale) {
    const strong = document.createElement('strong');
    strong.textContent = sale;
    para.append(strong);
  }
  if (listPrice && listPrice !== sale) {
    if (para.childNodes.length) para.append(' ');
    const del = document.createElement('del');
    del.textContent = listPrice;
    para.append(del);
  }
  if (discount) para.append(` ${discount}`);
  return para;
}

export default function parse(element, { document, params }) {
  const cells = [];
  const consumed = [];

  // Instance shapes differ: the "alt" instance IS div.buy-config (tabs li.nav-item > options > CTA),
  // the "red" instance is only its div.buy-config__cta-group. Resolve the buy-config root either way.
  const root = element.matches('.buy-config') ? element : (element.closest('.buy-config') || element);
  const pdp = element.closest('.page-pdp, .product-detail') || null;

  // ---------- media: product gallery (largest rendition of every asset) ----------
  const mediaCell = [];
  const gallery = pdp ? pdp.querySelector('.product-gallery, .js-product-gallery') : null;
  if (gallery) {
    const seen = new Set();
    gallery.querySelectorAll(':scope > li').forEach((asset) => {
      const video = asset.querySelector('video');
      if (video) {
        const source = video.querySelector('source');
        const vsrc = video.getAttribute('src') || (source && source.getAttribute('src'));
        if (vsrc && !seen.has(vsrc)) {
          seen.add(vsrc);
          const a = document.createElement('a');
          a.href = vsrc;
          a.textContent = vsrc;
          mediaCell.push(a);
        }
        return;
      }
      if (!asset.querySelector('picture, img')) return;
      const { src, alt } = mediaSrc(asset);
      if (src && !seen.has(src)) {
        seen.add(src);
        mediaCell.push(makeImg(document, src, alt));
      }
    });
    const galleryWrap = gallery.closest('.page-pdp-2-col__left-column, .product-gallery-wrapper') || gallery;
    if (!galleryWrap.contains(element)) consumed.push(galleryWrap);
  }

  // ---------- title + price ----------
  const intro = pdp ? pdp.querySelector('.pdp-intro') : null;
  const h1Src = (intro && intro.querySelector('h1')) || (pdp && pdp.querySelector('h1.pdp-intro__title'));
  let h1 = null;
  if (h1Src && clean(h1Src.textContent)) {
    h1 = document.createElement('h1');
    h1.textContent = clean(h1Src.textContent);
  }
  const introPrice = intro ? intro.querySelector('.buy-config-price, .price') : null;
  const ctaPrice = root.querySelector('.buy-config__cta-btn-pricing .price');
  const priceEl = buildPrice(document, introPrice || ctaPrice);
  // Worn Wear (used) PDP: the gallery's Worn Wear logo badge (inline SVG sprite) as an icon above the title.
  let titleCell = h1;
  if (h1 && pdp && pdp.querySelector('.product-gallery-wrapper.is-used .card__logo--used')) {
    titleCell = [p(document, ':logo-worn-wear:'), h1];
  }
  if (h1 && priceEl) cells.push([titleCell, priceEl]);
  else if (h1) cells.push([titleCell]);
  else if (priceEl) cells.push([priceEl]);

  // ---------- rating ----------
  const reviews = intro ? intro.querySelector('.pdp-intro__reviews') : null;
  if (reviews) {
    const ratingNode = reviews.querySelector('[class*="rating"], [itemprop="ratingValue"], [class*="stars"]');
    const ratingText = visibleText(ratingNode || reviews).replace(/write your review/i, '').trim();
    if (ratingText && /\d/.test(ratingText)) cells.push([p(document, ratingText)]);
  }
  if (intro && !intro.contains(element)) consumed.push(intro);

  // ---------- Shop New / Shop Used tabs (li.nav-item > button.tab-list__btn) ----------
  const tabLabels = [...root.querySelectorAll('.tab-group--list > li.nav-item, .nav-tabs > li.nav-item')]
    .map((li) => {
      const btn = li.querySelector('.tab-list__btn, button') || li;
      return visibleText(btn.querySelector('.tab-list__label:not(.label--secondary)') || btn);
    })
    .filter(Boolean);
  // Shop New / Shop Used toggle (Worn Wear PDP): keep each pill's visible secondary label (e.g. "Unavailable").
  const shopUsedItems = [...root.querySelectorAll('.tab-group--shop-used .tab-group--list > li.nav-item')];
  const secondary = shopUsedItems.map((li) => visibleText(li.querySelector('.tab-list__label.label--secondary')));
  if (tabLabels.length > 1 && shopUsedItems.length === tabLabels.length && secondary.some(Boolean)) {
    const ul = list(document, tabLabels);
    [...ul.children].forEach((li, i) => {
      if (!secondary[i]) return;
      const em = document.createElement('em');
      em.textContent = secondary[i];
      li.append(document.createElement('br'), em);
    });
    cells.push([ul]);
  } else if (tabLabels.length > 1) cells.push([list(document, dedupe(tabLabels))]);

  // ---------- variation attributes (colour / size / condition / format) ----------
  const swatchImages = [];
  root.querySelectorAll('.variation-attributes > .variation-wrapper').forEach((wrap) => {
    if (isHidden(wrap, root)) return;
    const colors = wrap.querySelector('.pdp-colors');
    if (colors) {
      if (isHidden(colors, wrap)) return;
      const label = clean((colors.querySelector('.color-display--label') || {}).textContent) || 'Color';
      const current = clean((colors.querySelector('.color-display--name') || {}).textContent);
      const names = [];
      colors.querySelectorAll('.pdp-colors--swatches').forEach((li) => {
        const img = li.querySelector('img');
        const btn = li.querySelector('button');
        const name = clean((img && (img.getAttribute('alt') || img.getAttribute('title')))
          || (btn && btn.getAttribute('aria-label')) || '')
          .replace(/\s*\([^)]*\)\s*$/, '');
        if (name) names.push(name);
        if (img) {
          const { src, alt } = mediaSrc(img);
          if (src) swatchImages.push({ src: upscaleSwatch(src), alt: alt || name });
        }
      });
      if (current || names.length) cells.push([p(document, current ? `${label}: ${current}` : label, 'strong')]);
      const values = dedupe(names);
      if (values.length > 1) cells.push([list(document, values)]);
      return;
    }
    const label = clean((wrap.querySelector('.variation-attributes--label') || {}).textContent);
    const values = dedupe([...wrap.querySelectorAll('label.is-radio, option')].map((opt) => {
      const name = visibleText(opt.querySelector('strong') || opt);
      const price = clean((opt.querySelector('.radio-inventory-msg--price') || {}).textContent);
      return price ? `${name} – ${price}` : name;
    }));
    if (!label && !values.length) return;
    if (values.length === 1) {
      cells.push([p(document, label ? `${label}: ${values[0]}` : values[0], 'strong')]);
    } else {
      if (label) cells.push([p(document, label, 'strong')]);
      if (values.length) cells.push([list(document, values)]);
    }
    const guide = wrap.querySelector('.size-display--size-guide a[href]');
    if (guide && clean(guide.textContent)) {
      const a = document.createElement('a');
      a.href = guide.getAttribute('href');
      a.textContent = clean(guide.textContent);
      const para = document.createElement('p');
      para.append(a);
      cells.push([para]);
    }
  });

  // No gallery on the page: keep the colour swatch product shots as the media column.
  if (!mediaCell.length) {
    const seen = new Set();
    swatchImages.forEach(({ src, alt }) => {
      if (seen.has(src)) return;
      seen.add(src);
      mediaCell.push(makeImg(document, src, alt));
    });
  }
  if (mediaCell.length) cells.unshift([mediaCell]);

  // ---------- visible status messages and promotions ----------
  root.querySelectorAll('.buy-config__status-message alert-box').forEach((box) => {
    if (isHidden(box, root)) return;
    const text = visibleText(box.querySelector('.alert-box__content') || box);
    if (text) cells.push([p(document, text)]);
  });
  dedupe([...root.querySelectorAll('.promotions')]
    .filter((n) => !isHidden(n, root))
    .map((n) => visibleText(n)))
    .forEach((text) => cells.push([p(document, text)]));

  // ---------- CTA (no commerce backend: authored link to the product page) ----------
  const ctaBtn = root.querySelector('.buy-config__cta-btn-group .add-to-cart');
  const ctaLabel = ctaBtn
    ? (visibleText(ctaBtn.querySelector('.buy-config__cta-btn-text')) || clean(ctaBtn.getAttribute('data-add-to-bag')))
    : '';
  if (ctaLabel) {
    const para = document.createElement('p');
    const strong = document.createElement('strong');
    const a = document.createElement('a');
    a.href = (params && params.originalURL) || '#';
    a.textContent = ctaLabel;
    strong.append(a);
    para.append(strong);
    cells.push([para]);
  }

  // ---------- delivery / pickup (only when inside this block's own source element) ----------
  const delivery = element.querySelector('.choose-delivery-pickup');
  if (delivery && !isHidden(delivery, element)) {
    const opts = dedupe([...delivery.querySelectorAll('label.is-radio')]
      .map((l) => visibleText(l.querySelector('strong') || l)));
    if (opts.length > 1) cells.push([list(document, opts)]);
    else if (opts.length) cells.push([p(document, opts[0], 'strong')]);
    const msg = visibleText(delivery.querySelector('.delivery-message'));
    if (msg) cells.push([p(document, msg)]);
  }

  // ---------- pay-in-4 messaging ----------
  const scope = root.parentElement || root;
  const bnpl = root.querySelector('.bnpl-messaging') || scope.querySelector('.additional-buy-config .bnpl-messaging');
  if (bnpl && !isHidden(bnpl, scope)) {
    const copy = bnpl.cloneNode(true);
    copy.querySelectorAll('.bnpl-messaging__klarna-button').forEach((b) => b.replaceWith(document.createTextNode(' Klarna ')));
    copy.querySelectorAll('.bnpl-messaging__afterpay-button').forEach((b) => b.replaceWith(document.createTextNode(' Afterpay')));
    const text = clean(copy.textContent).replace(/\s+\./g, '.');
    if (text) cells.push([p(document, text)]);
    const row = bnpl.closest('.row');
    if (!element.contains(bnpl) && row && !row.contains(element)) consumed.push(row);
  }

  // ---------- description + style number ----------
  const desc = pdp ? pdp.querySelector('.pdp__content-description, .pdp__content-copy') : null;
  if (desc && !desc.contains(element)) {
    const copy = desc.querySelector('.pdp__content-copy') || desc;
    const descCell = [];
    copy.querySelectorAll('p, ul, ol, h2, h3, h4').forEach((n) => {
      if (n.parentElement.closest('p, ul, ol')) return;
      if (!clean(n.textContent)) return;
      const clone = n.cloneNode(true);
      clone.removeAttribute('class');
      clone.removeAttribute('itemprop');
      descCell.push(clone);
    });
    if (!descCell.length && clean(copy.textContent)) descCell.push(p(document, clean(copy.textContent)));
    if (descCell.length) cells.push([descCell]);
    // Worn Wear PDP gallery caption ("Image is for general reference only ...") shown over the gallery.
    const galleryNote = pdp.querySelector('.product-gallery-wrapper.is-used .gallery-controls__caption-pill--asset-label .gallery-controls__caption-pill__text');
    const noteText = visibleText(galleryNote);
    if (noteText) cells.push([p(document, noteText, 'em')]);
    consumed.push(desc);
  }
  const styleNo = pdp ? pdp.querySelector('.buy-config__title .style-no') : null;
  if (styleNo && !styleNo.contains(element)) {
    const text = visibleText(styleNo);
    if (text) cells.push([p(document, text)]);
    consumed.push(styleNo.closest('.buy-config__title'));
  }

  // Buy-config siblings of the CTA group (red shape) were folded into this block.
  if (root !== element && element.parentElement) {
    [...element.parentElement.children].forEach((child) => {
      if (child !== element) consumed.push(child);
    });
  }

  const variant = resolveVariant(element, document, params);
  const block = WebImporter.Blocks.createBlock(document, {
    name: variant ? `product-buy-box (${variant})` : 'product-buy-box',
    cells,
  });
  // Rendered recommendation tiles inside the buy-config (PDP drawer) are stashed for cards-product, whose
  // "Similar to this Product" slider can hold only unloaded skeleton tiles for the same product ids.
  if (params) {
    root.querySelectorAll('product-tile[data-pid]:not(.skeleton)').forEach((t) => {
      params.loadedProductTiles = params.loadedProductTiles || {};
      const pid = t.getAttribute('data-pid');
      if (pid && !params.loadedProductTiles[pid]) params.loadedProductTiles[pid] = t.cloneNode(true);
    });
  }
  element.replaceWith(block);

  // Remove source nodes whose content now lives in the block (prevents duplicate default content).
  consumed.forEach((n) => {
    if (n && n.parentNode && !n.contains(block)) n.remove();
  });
}
