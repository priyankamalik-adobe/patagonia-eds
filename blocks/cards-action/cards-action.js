import { createOptimizedPicture } from '../../scripts/aem.js';

/**
 * Option tokens are compound (e.g. "title-overlay-carousel-blue"), so features
 * are detected by keyword inside any class on the block root.
 */
function hasFeature(block, feature) {
  const re = new RegExp(`(^|-)${feature}(-|$)`);
  return [...block.classList].some((c) => c !== 'cards-action' && re.test(c));
}

function optimizeImages(root) {
  root.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '750' }]));
  });
}

function buildCarousel(block, ul) {
  const nav = document.createElement('div');
  nav.className = 'cards-action-nav';
  const prev = document.createElement('button');
  prev.type = 'button';
  prev.className = 'cards-action-prev';
  prev.setAttribute('aria-label', 'Previous');
  const next = document.createElement('button');
  next.type = 'button';
  next.className = 'cards-action-next';
  next.setAttribute('aria-label', 'Next');
  nav.append(prev, next);

  const step = () => {
    const card = ul.querySelector(':scope > li');
    const gap = parseFloat(getComputedStyle(ul).columnGap) || 0;
    return card ? card.getBoundingClientRect().width + gap : ul.clientWidth;
  };
  const update = () => {
    prev.disabled = ul.scrollLeft <= 1;
    next.disabled = ul.scrollLeft + ul.clientWidth >= ul.scrollWidth - 1;
  };
  prev.addEventListener('click', () => ul.scrollBy({ left: -step(), behavior: 'smooth' }));
  next.addEventListener('click', () => ul.scrollBy({ left: step(), behavior: 'smooth' }));
  ul.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  // the section is hidden while blocks load, so re-check once the track is laid out
  if (window.ResizeObserver) new ResizeObserver(update).observe(ul);
  block.append(nav);
  requestAnimationFrame(update);
}

export default function decorate(block) {
  const ul = document.createElement('ul');
  ul.className = 'cards-action-list';
  [...block.children].forEach((row) => {
    const li = document.createElement('li');
    li.className = 'cards-action-card';
    while (row.firstElementChild) li.append(row.firstElementChild);
    [...li.children].forEach((cell) => {
      const onlyMedia = cell.children.length === 1
        && cell.querySelector(':scope > picture, :scope > p > picture:only-child')
        && !cell.textContent.trim();
      cell.className = onlyMedia ? 'cards-action-card-image' : 'cards-action-card-body';
    });
    // drop empty cells authors leave behind
    li.querySelectorAll('.cards-action-card-body').forEach((cell) => {
      if (!cell.textContent.trim() && !cell.querySelector('picture, img, video, iframe')) cell.remove();
    });
    if (!li.children.length) return;
    ul.append(li);
  });

  optimizeImages(ul);

  const isVideoMeta = (text) => /^\d{1,2}(:\d{2}){1,2}$/.test(text);
  const isDurationMeta = (text) => isVideoMeta(text) || /^\d+\s*min$/i.test(text);

  ul.querySelectorAll(':scope > li').forEach((li) => {
    if (li.firstElementChild?.classList.contains('cards-action-card-image')) li.classList.add('has-image');
    // last link-only paragraph becomes the card call to action
    const body = li.querySelector('.cards-action-card-body:last-child');
    const last = body?.lastElementChild;
    if (last && last.tagName === 'P' && last.children.length === 1 && last.querySelector('a')
      && last.textContent.trim() === last.querySelector('a').textContent.trim()) {
      last.classList.add('cards-action-card-cta');
      li.classList.add('has-cta');
    }
    if (!body) return;
    // a paragraph authored before the heading is card meta: an author byline,
    // or a running time (video "7:53", podcast "39 Min") shown beside the CTA
    let meta = null;
    let headingSeen = false;
    [...body.children].forEach((el) => {
      if (/^H[1-6]$/.test(el.tagName)) headingSeen = true;
      if (el.tagName !== 'P' || el.classList.contains('cards-action-card-cta')) return;
      if (!headingSeen && !meta && body.querySelector('h1, h2, h3, h4, h5, h6')) {
        meta = el;
        el.classList.add('cards-action-card-meta');
        const text = el.textContent.trim();
        if (isDurationMeta(text)) el.classList.add('cards-action-card-duration');
        if (isVideoMeta(text)) li.classList.add('is-video');
      } else {
        el.classList.add('cards-action-card-text');
      }
    });
    // "image" option (routing tiles): square image above the title and CTA;
    // the image links to the CTA target (card__block-link), skipped by keyboard/AT
    if (block.classList.contains('image')) {
      // a bare link left in the cell (no paragraph) is the CTA too
      const bare = body.lastElementChild;
      if (bare?.tagName === 'A' && !li.classList.contains('has-cta')) {
        const p = document.createElement('p');
        p.className = 'cards-action-card-cta';
        bare.replaceWith(p);
        p.append(bare);
        li.classList.add('has-cta');
      }
      const cta = li.querySelector('.cards-action-card-cta a');
      const media = li.querySelector('.cards-action-card-image');
      if (cta && media) {
        const link = document.createElement('a');
        link.className = 'cards-action-card-link';
        link.href = cta.href;
        link.tabIndex = -1;
        link.setAttribute('aria-hidden', 'true');
        link.textContent = cta.textContent.trim();
        media.prepend(link);
      }
      return;
    }
    // films and action tiles (no byline) run the image full-bleed behind the text
    if (li.classList.contains('has-image') && li.classList.contains('has-cta')
      && (li.classList.contains('is-video') || !meta)) {
      li.classList.add('is-overlay');
    }
  });

  // "grid*" options show 4 cards per view on desktop; every option scrolls
  // horizontally with prev/next buttons once the cards overflow the track
  const isGrid = hasFeature(block, 'grid');
  block.dataset.layout = isGrid ? 'grid' : 'carousel';
  block.dataset.carousel = 'true';

  block.replaceChildren(ul);
  if (ul.children.length > 1) buildCarousel(block, ul);
}
