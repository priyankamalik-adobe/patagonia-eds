import { createOptimizedPicture } from '../../scripts/aem.js';

function optimizeImages(el) {
  el.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '750' }]));
  });
}

/**
 * Tags the parts of a card body: tag (before title), title-art picture,
 * meta (author / location), blurb, actions and duration (after actions).
 * Returns the card type: video (has duration), article (has meta) or overlay.
 */
function decorateBody(cell) {
  const heading = cell.querySelector('h1, h2, h3, h4, h5, h6');
  if (heading) heading.classList.add('cards-story-title');

  // trailing "View All" tile: a lone link, no title
  const links = cell.querySelectorAll('a');
  if (!heading && links.length === 1 && cell.textContent.trim() === links[0].textContent.trim()) {
    links[0].classList.add('cards-story-view-all-link');
    return 'view-all';
  }

  const buttons = [...cell.querySelectorAll('a')].filter((a) => a.closest('strong, em') || a.classList.contains('button'));
  const actions = buttons.length ? buttons[buttons.length - 1].closest('p') : null;
  if (actions) actions.classList.add('cards-story-actions');

  const texts = [];
  let afterTitle = !heading;
  let afterActions = false;
  [...cell.children].forEach((child) => {
    if (child === heading) {
      afterTitle = true;
      return;
    }
    if (child === actions) {
      afterActions = true;
      return;
    }
    if (child.querySelector('picture') && !child.textContent.trim()) {
      child.classList.add('cards-story-art');
      return;
    }
    if (!child.textContent.trim()) return;
    if (afterActions) child.classList.add('cards-story-duration');
    else if (!afterTitle) child.classList.add('cards-story-tag');
    else texts.push(child);
  });

  const isVideo = !!cell.querySelector('.cards-story-duration');
  if (!isVideo && texts.length > 1) texts.shift().classList.add('cards-story-meta');
  texts.forEach((p) => p.classList.add('cards-story-blurb'));

  if (isVideo) return 'video';
  // stories without an author are still article tiles: their CTA is a read time
  const readTime = actions && /\bmin\.? read\b/i.test(actions.textContent);
  return cell.querySelector('.cards-story-meta') || readTime ? 'article' : 'overlay';
}

/**
 * Mirrors the source tile: the whole card is one link (labelled by the title)
 * and the heading keeps the title text.
 */
function buildCardLink(li) {
  const heading = li.querySelector('.cards-story-title');
  const titleLink = heading?.querySelector('a[href]');
  if (!titleLink) return;
  const span = document.createElement('span');
  span.append(...titleLink.childNodes);
  titleLink.replaceWith(span);
  const link = document.createElement('a');
  link.className = 'cards-story-link';
  link.href = titleLink.href;
  link.setAttribute('aria-label', span.textContent.trim());
  if (titleLink.target) link.target = titleLink.target;
  li.prepend(link);
}

function buildCarouselControls(block, track) {
  const nav = document.createElement('div');
  nav.className = 'cards-story-nav';
  const step = () => {
    const card = track.querySelector('.cards-story-card');
    if (!card) return track.clientWidth;
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    const width = card.getBoundingClientRect().width + gap;
    const inner = track.clientWidth - (parseFloat(getComputedStyle(track).paddingLeft) || 0) * 2;
    return Math.max(1, Math.floor((inner + gap) / width)) * width;
  };
  ['prev', 'next'].forEach((dir) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `cards-story-${dir}`;
    btn.setAttribute('aria-label', dir === 'prev' ? 'Previous stories' : 'Next stories');
    btn.addEventListener('click', () => {
      track.scrollBy({ left: dir === 'prev' ? -step() : step(), behavior: 'smooth' });
    });
    nav.append(btn);
  });
  const update = () => {
    const max = track.scrollWidth - track.clientWidth - 1;
    nav.querySelector('.cards-story-prev').disabled = track.scrollLeft <= 0;
    nav.querySelector('.cards-story-next').disabled = track.scrollLeft >= max;
  };
  track.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  if (window.ResizeObserver) new ResizeObserver(update).observe(track);
  block.append(nav);
  requestAnimationFrame(update);
}

export default function decorate(block) {
  const ul = document.createElement('ul');
  ul.className = 'cards-story-track';
  [...block.children].forEach((row) => {
    const li = document.createElement('li');
    while (row.firstElementChild) li.append(row.firstElementChild);
    let type = 'overlay';
    [...li.children].forEach((cell) => {
      if (!cell.children.length && !cell.textContent.trim()) {
        cell.remove();
      } else if (cell.querySelector('picture') && !cell.textContent.trim()) {
        cell.className = 'cards-story-card-image';
      } else {
        cell.className = 'cards-story-card-body';
        type = decorateBody(cell);
      }
    });
    if (!li.children.length) return;
    // tiles without an image are plain colour blocks, never text-over-image
    if (!li.querySelector('.cards-story-card-image') && type !== 'view-all') type = 'no-image';
    li.classList.add('cards-story-card', `cards-story-${type}`);
    if (li.querySelector('.cards-story-art')) li.classList.add('cards-story-has-art');
    buildCardLink(li);
    ul.append(li);
  });
  optimizeImages(ul);
  block.replaceChildren(ul);

  // every source look is a slider: controls appear only when the cards overflow
  if (ul.children.length > 1) {
    block.classList.add('cards-story-is-carousel');
    buildCarouselControls(block, ul);
  }
}
