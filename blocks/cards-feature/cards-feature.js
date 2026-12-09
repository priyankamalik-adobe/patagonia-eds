import { createOptimizedPicture } from '../../scripts/aem.js';

/**
 * Option tokens are compound (e.g. "title-overlay-carousel-blue"), so features
 * are detected by keyword inside any class on the block root.
 */
function hasFeature(block, feature) {
  const re = new RegExp(`(^|-)${feature}(-|$)`);
  return [...block.classList].some((c) => c !== 'cards-feature' && re.test(c));
}

// looks whose long copy sits behind a "more" toggle (source: marketing-tile--has-caption)
const CAPTION_LOOKS = [
  'carousel-4',
  'text-overlay-carousel-orange',
  'text-overlay-carousel-red',
  'text-overlay-carousel-cyan',
];

function optimizeImages(root) {
  root.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '750' }]));
  });
}

/** A paragraph holding nothing but one link is a call to action. */
function isCta(el) {
  if (el.tagName !== 'P') return false;
  const link = el.querySelector('a[href]');
  return !!link && el.textContent.trim() === link.textContent.trim();
}

/**
 * Tags the body copy so CSS can style it without positional selectors:
 * eyebrow (copy before the heading), subtitle (first of several lines after it),
 * and CTA links grouped in one row.
 */
function decorateBody(body, { cutout }) {
  const heading = body.querySelector('h1, h2, h3, h4, h5, h6');
  const children = [...body.children];
  const headingIndex = heading ? children.indexOf(heading) : -1;
  const ctas = children.filter(isCta);
  const copy = children.filter((el, i) => el.tagName === 'P' && !ctas.includes(el) && i > headingIndex);
  children.forEach((el, i) => {
    if (el.tagName === 'P' && headingIndex > -1 && i < headingIndex) el.classList.add('cards-feature-eyebrow');
  });
  if (copy.length > 1 || (cutout && copy.length === 1)) copy[0].classList.add('cards-feature-subtitle');
  if (ctas.length) {
    const group = document.createElement('div');
    group.className = 'cards-feature-ctas';
    ctas[0].before(group);
    ctas.forEach((p, i) => {
      p.classList.add('cards-feature-cta');
      if (i > 0) p.classList.add('cards-feature-cta-alt');
      group.append(p);
    });
  }
  return { heading, copy };
}

let captionId = 0;

/** Moves a card's long copy into a panel revealed by a toggle button. */
function buildCaption(li, copy) {
  if (!copy.length) return;
  captionId += 1;
  const panel = document.createElement('div');
  panel.className = 'cards-feature-caption';
  panel.id = `cards-feature-caption-${captionId}`;
  panel.hidden = true;
  panel.append(...copy);
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'cards-feature-caption-toggle';
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', panel.id);
  toggle.setAttribute('aria-label', 'Show caption');
  li.append(panel, toggle);
}

function bindCaptions(block) {
  block.addEventListener('click', (e) => {
    const toggle = e.target.closest('.cards-feature-caption-toggle');
    if (!toggle) return;
    const panel = block.querySelector(`#${toggle.getAttribute('aria-controls')}`);
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Hide caption' : 'Show caption');
    toggle.closest('.cards-feature-card').classList.toggle('is-caption-open', open);
    panel.hidden = !open;
  });
}

function buildCarousel(block, ul) {
  const nav = document.createElement('div');
  nav.className = 'cards-feature-nav';
  const prev = document.createElement('button');
  prev.type = 'button';
  prev.className = 'cards-feature-prev';
  prev.setAttribute('aria-label', 'Previous');
  const next = document.createElement('button');
  next.type = 'button';
  next.className = 'cards-feature-next';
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
  // track and tile sizes settle after images and fonts load
  new ResizeObserver(update).observe(ul);
  block.append(nav);
  requestAnimationFrame(update);
}

export default function decorate(block) {
  // normalized layout hooks for CSS
  if (hasFeature(block, 'title-overlay')) block.dataset.overlay = 'title';
  else if (hasFeature(block, 'text-overlay')) block.dataset.overlay = 'text';
  else if (block.classList.contains('carousel-4')) block.dataset.overlay = 'title';
  if (hasFeature(block, 'portrait')) block.dataset.media = 'portrait';
  else if (hasFeature(block, 'product-cutout')) block.dataset.media = 'cutout';
  if (hasFeature(block, 'steps')) block.dataset.layout = 'steps';
  if (hasFeature(block, 'icon')) block.dataset.layout = 'icon';
  if (hasFeature(block, 'alt')) block.dataset.layout = 'alt';
  const isCarousel = hasFeature(block, 'carousel');
  if (isCarousel) block.dataset.carousel = 'true';
  const captions = block.dataset.overlay === 'title'
    || CAPTION_LOOKS.some((look) => block.classList.contains(look));

  const ul = document.createElement('ul');
  ul.className = 'cards-feature-list';
  [...block.children].forEach((row) => {
    const li = document.createElement('li');
    li.className = 'cards-feature-card';
    while (row.firstElementChild) li.append(row.firstElementChild);
    [...li.children].forEach((cell) => {
      const onlyMedia = cell.children.length === 1
        && cell.querySelector(':scope > picture, :scope > p > picture:only-child')
        && !cell.textContent.trim();
      cell.className = onlyMedia ? 'cards-feature-card-image' : 'cards-feature-card-body';
    });
    // drop empty cells authors leave behind
    li.querySelectorAll('.cards-feature-card-body').forEach((cell) => {
      if (!cell.textContent.trim() && !cell.querySelector('picture, img, video, iframe')) cell.remove();
    });
    if (!li.children.length) return;
    li.querySelectorAll('.cards-feature-card-body').forEach((body) => {
      const { copy } = decorateBody(body, { cutout: block.dataset.media === 'cutout' });
      if (captions) buildCaption(li, copy);
    });
    ul.append(li);
  });

  optimizeImages(ul);
  block.dataset.cards = Math.min(ul.children.length, 4);

  block.replaceChildren(ul);
  if (captions) bindCaptions(block);
  if (ul.children.length > 1) buildCarousel(block, ul);
}
