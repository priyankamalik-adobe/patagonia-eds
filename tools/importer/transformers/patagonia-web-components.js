/* eslint-disable */
/* global WebImporter */

/**
 * Patagonia web components keep their content in attributes and hidden slots, which parsers can't see.
 * beforeTransform rewrites each one IN PLACE (same position, one element for one element, so catalog
 * selectors that target its container still match) into plain light-DOM markup:
 *  - <multi-link-tile title image-src image-alt primary-url primary-display-name> + slot="ctaRegion" links
 *    -> <div class="multi-link-tile"><p><picture><img></picture></p><h3>title</h3><p>links…</p></div>
 */

function text(v) {
  return (v || '').replace(/\s+/g, ' ').trim();
}

function linkPara(document, href, label) {
  const p = document.createElement('p');
  const a = document.createElement('a');
  a.href = href;
  a.textContent = label;
  p.append(a);
  return p;
}

function rewriteMultiLinkTile(tile, document) {
  const wrap = document.createElement('div');
  wrap.className = 'multi-link-tile';
  const src = tile.getAttribute('image-src') || '';
  if (src) {
    const p = document.createElement('p');
    const img = document.createElement('img');
    img.src = src;
    img.alt = text(tile.getAttribute('image-alt'));
    p.append(img);
    wrap.append(p);
  }
  const eyebrow = text(tile.getAttribute('eyebrow'));
  if (eyebrow) {
    const p = document.createElement('p');
    p.textContent = eyebrow;
    wrap.append(p);
  }
  const title = text(tile.getAttribute('title'));
  const primary = tile.getAttribute('primary-url');
  if (title) {
    const h = document.createElement('h3');
    if (primary) {
      const a = document.createElement('a');
      a.href = primary;
      a.textContent = title;
      h.append(a);
    } else {
      h.textContent = title;
    }
    wrap.append(h);
  }
  const body = text(tile.getAttribute('body')) || text(tile.getAttribute('subtitle'));
  if (body) {
    const p = document.createElement('p');
    p.textContent = body;
    wrap.append(p);
  }
  const links = [...tile.querySelectorAll('[slot="ctaRegion"] a[href]')]
    .map((a) => [a.getAttribute('href'), text(a.textContent)])
    .filter(([href, label]) => href && label);
  if (links.length) {
    links.forEach(([href, label]) => wrap.append(linkPara(document, href, label)));
  } else if (primary && text(tile.getAttribute('primary-display-name'))) {
    wrap.append(linkPara(document, primary, text(tile.getAttribute('primary-display-name'))));
  }
  tile.replaceWith(wrap);
}

export default function transform(hookName, element, payload) {
  if (hookName !== 'beforeTransform') return;
  const document = element.ownerDocument || payload.document;
  // Empty full-tile links (chip cards: <a class="card__link-full" aria-label> with no text) don't survive
  // the importer's body re-creation, so record the href on the tile for the parsers.
  [...element.querySelectorAll('a.card__link-full[href], a.card__block-link[href]')].forEach((a) => {
    if (!text(a.textContent) && a.parentElement && !a.parentElement.hasAttribute('data-excat-href')) {
      a.parentElement.setAttribute('data-excat-href', a.getAttribute('href'));
    }
  });
  [...element.querySelectorAll('multi-link-tile')].forEach((tile) => {
    if (tile.closest('header, footer, patagonia-navigation, nav')) return;
    try {
      const card = tile.querySelector('.card');
      if (!card) { rewriteMultiLinkTile(tile, document); return; }
      // Rendered card present (catalog capture): keep it, only restore the title the component renders
      // from its `title` attribute (empty in the captured light DOM).
      // Body copy the component renders from its `body` attribute (HTML), e.g. size-guide measuring steps.
      const bodyHtml = (tile.getAttribute('body') || '').trim();
      // The rendered <p class="copy__body"> can't hold the body's own <p>s (the HTML parser closes it early,
      // leaving it empty and the paragraphs as stray siblings), so swap in a div built from the attribute.
      if (bodyHtml && !text((card.querySelector('.copy__body') || {}).textContent)) {
        const bodyEl = document.createElement('div');
        bodyEl.className = 'copy__body';
        bodyEl.innerHTML = bodyHtml;
        const old = card.querySelector('.copy__body');
        if (old) {
          const strays = [];
          let n = old.nextElementSibling;
          while (n && n.tagName === 'P' && !n.className) { strays.push(n); n = n.nextElementSibling; }
          strays.forEach((s) => s.remove());
          old.replaceWith(bodyEl);
        } else {
          (card.querySelector('.card__copy') || card).append(bodyEl);
        }
      }
      // Image and tile link the component renders from `image-src` / `primary-url`, when the capture lacks them.
      const src = tile.getAttribute('image-src');
      const hasImg = [...card.querySelectorAll('img')].some((i) => (i.getAttribute('src') || '').startsWith('http'));
      if (src && !hasImg) {
        const img = document.createElement('img');
        img.src = src;
        img.alt = text(tile.getAttribute('image-alt'));
        (card.querySelector('.card__image') || card).prepend(img);
      }
      const primary = tile.getAttribute('primary-url');
      if (primary && !card.querySelector('a[href]')) {
        const a = document.createElement('a');
        a.className = 'card__link-full';
        a.href = primary;
        a.textContent = text(tile.getAttribute('primary-display-name')) || text(tile.getAttribute('title')) || primary;
        card.append(a);
      }
      const title = text(tile.getAttribute('title'));
      if (!title) return;
      let titleEl = card.querySelector('.copy__title');
      if (!titleEl) {
        titleEl = document.createElement('p');
        titleEl.className = 'copy__title';
        (card.querySelector('.card__copy') || card).prepend(titleEl);
      }
      if (!text(titleEl.textContent)) titleEl.textContent = title;
      titleEl.classList.remove('d-none', 'visually-hidden', 'sr-only');
    } catch (e) { /* leave the tile as is */ }
  });
}
