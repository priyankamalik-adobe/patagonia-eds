import { createOptimizedPicture } from '../../scripts/aem.js';

function optimizeImages(block) {
  block.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '750' }]));
  });
}

// Options captured from Patagonia sliders despite their grid-* names: "product-tiles-carousel"
// (grid-5, grid-6, grid-9) and the "routing-tile-flex-layout" category tile slider (grid-image).
const CAROUSEL_OPTIONS = ['grid-5', 'grid-6', 'grid-9', 'grid-image'];

// Options that never slide: "light" is the Patagonia two-column section header (layouts.2column).
const STATIC_OPTIONS = ['light'];

// routing tiles: the photo links to the tile title, like the source card__block-link
function linkTileImages(ul) {
  ul.querySelectorAll(':scope > li').forEach((li) => {
    const href = li.querySelector('h1 a[href], h2 a[href], h3 a[href], h4 a[href], h5 a[href], h6 a[href]')?.href;
    const picture = li.querySelector('.cards-product-card-image picture');
    if (!href || !picture || picture.closest('a')) return;
    const link = document.createElement('a');
    link.href = href;
    link.className = 'cards-product-image-link';
    link.tabIndex = -1;
    link.setAttribute('aria-hidden', 'true');
    picture.replaceWith(link);
    link.append(picture);
  });
}

function hasToken(block, test) {
  return [...block.classList].some((c) => c !== 'block' && c !== 'cards-product' && test(c));
}

// Static product grid (product-list__grid): grid / grid-N and alt; everything else slides.
function isGridLayout(block) {
  return hasToken(block, (c) => (c.startsWith('grid') || c === 'alt') && !CAROUSEL_OPTIONS.includes(c));
}

function buildCarouselControls(block, track) {
  const nav = document.createElement('div');
  nav.className = 'cards-product-nav';
  ['prev', 'next'].forEach((dir) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `cards-product-${dir}`;
    btn.setAttribute('aria-label', dir === 'prev' ? 'Previous products' : 'Next products');
    btn.addEventListener('click', () => {
      const step = track.clientWidth * 0.8;
      track.scrollBy({ left: dir === 'prev' ? -step : step, behavior: 'smooth' });
    });
    nav.append(btn);
  });
  const update = () => {
    const max = track.scrollWidth - track.clientWidth - 1;
    nav.querySelector('.cards-product-prev').disabled = track.scrollLeft <= 0;
    nav.querySelector('.cards-product-next').disabled = track.scrollLeft >= max;
  };
  track.addEventListener('scroll', update, { passive: true });
  // the section is hidden while it loads, so re-check once the track gets its real size
  new ResizeObserver(update).observe(track);
  block.append(nav);
  update();
}

export default function decorate(block) {
  const ul = document.createElement('ul');
  ul.className = 'cards-product-list';
  [...block.children].forEach((row) => {
    const li = document.createElement('li');
    while (row.firstElementChild) li.append(row.firstElementChild);
    [...li.children].forEach((cell, i) => {
      const isEmpty = !cell.textContent.trim() && !cell.querySelector('picture, img');
      if (isEmpty && i === 0 && li.children.length > 1) {
        // image cell authored without an image: keep the tile's image frame
        cell.className = 'cards-product-card-image';
      } else if (cell.querySelector('picture') && !cell.textContent.trim()) {
        cell.className = 'cards-product-card-image';
      } else if (cell.querySelector('picture')) {
        // image cell that also carries a badge label
        cell.className = 'cards-product-card-image';
        const badge = [...cell.querySelectorAll('p')].find((p) => !p.querySelector('picture') && p.textContent.trim());
        if (badge) badge.classList.add('cards-product-badge');
      } else {
        cell.className = 'cards-product-card-body';
        const list = cell.querySelector('ul');
        if (list) list.classList.add('cards-product-swatches');
        const links = cell.querySelectorAll('a');
        if (links.length === 1 && !li.querySelector('.cards-product-stretched')) {
          links[0].classList.add('cards-product-stretched');
        }
      }
    });
    if (!li.children.length) return;
    if (li.querySelector('h1, h2, h3, h4, h5, h6')) li.classList.add('cards-product-promo');
    ul.append(li);
  });
  optimizeImages(ul);
  if (block.classList.contains('grid-image')) linkTileImages(ul);
  block.replaceChildren(ul);

  if (isGridLayout(block)) {
    block.classList.add('cards-product-is-grid');
  } else if (ul.children.length > 1 && !hasToken(block, (c) => STATIC_OPTIONS.includes(c))) {
    block.classList.add('cards-product-is-carousel');
    ul.classList.add('cards-product-track');
    buildCarouselControls(block, ul);
  }
}
