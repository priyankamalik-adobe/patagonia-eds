import { createOptimizedPicture } from '../../scripts/aem.js';

function optimizeImages(el) {
  el.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '750' }]));
  });
}

function hasToken(block, test) {
  return [...block.classList].some((c) => c !== 'block' && c !== 'cards-category' && test(c));
}

function buildCarouselControls(block, track) {
  const nav = document.createElement('div');
  nav.className = 'cards-category-nav';
  ['prev', 'next'].forEach((dir) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `cards-category-${dir}`;
    btn.setAttribute('aria-label', dir === 'prev' ? 'Previous' : 'Next');
    btn.addEventListener('click', () => {
      const step = track.clientWidth * 0.8;
      track.scrollBy({ left: dir === 'prev' ? -step : step, behavior: 'smooth' });
    });
    nav.append(btn);
  });
  const update = () => {
    const max = track.scrollWidth - track.clientWidth - 1;
    nav.querySelector('.cards-category-prev').disabled = track.scrollLeft <= 0;
    nav.querySelector('.cards-category-next').disabled = track.scrollLeft >= max;
  };
  track.addEventListener('scroll', update, { passive: true });
  // sections are hidden while loading, so re-check once the track gets its real size
  new ResizeObserver(update).observe(track);
  block.append(nav);
  update();
}

export default function decorate(block) {
  const ul = document.createElement('ul');
  [...block.children].forEach((row) => {
    const li = document.createElement('li');
    while (row.firstElementChild) li.append(row.firstElementChild);
    [...li.children].forEach((cell) => {
      if (!cell.textContent.trim() && !cell.querySelector('picture, img')) {
        cell.remove();
        return;
      }
      if (cell.querySelector('picture') && !cell.textContent.trim()) {
        cell.className = 'cards-category-card-image';
      } else {
        cell.className = 'cards-category-card-body';
        // the first link/heading is the title; remaining links are sub-category chips
        const links = [...cell.querySelectorAll('a')];
        const heading = cell.querySelector('h1, h2, h3, h4, h5, h6');
        const titleLink = heading ? heading.querySelector('a') : links[0];
        // whole tile is clickable when every link in the cell points to the same place
        const sameTarget = titleLink && links.every((a) => a.href === titleLink.href);
        if (sameTarget) titleLink.classList.add('cards-category-stretched');
        const subLinks = links.filter((a) => a !== titleLink);
        if (subLinks.length) {
          const holder = subLinks[0].closest('ul, p');
          if (holder) holder.classList.add('cards-category-links');
        }
      }
    });
    if (!li.children.length) return;
    if (!li.querySelector('.cards-category-card-image')) li.classList.add('cards-category-no-image');
    ul.append(li);
  });
  optimizeImages(ul);
  block.replaceChildren(ul);

  // carousel-3: the photo also links to the card's first (Explore) link, as on the source
  if (block.classList.contains('carousel-3')) {
    ul.querySelectorAll(':scope > li').forEach((li) => {
      const image = li.querySelector('.cards-category-card-image');
      const first = li.querySelector('.cards-category-card-body a[href]');
      if (!image || !first || image.querySelector('a')) return;
      const link = document.createElement('a');
      link.className = 'cards-category-image-link';
      link.href = first.href;
      // hover caption over the photo (source .card__caption-heading)
      const caption = document.createElement('span');
      caption.className = 'cards-category-image-caption';
      caption.textContent = first.textContent.trim();
      link.append(caption);
      link.tabIndex = -1;
      link.setAttribute('aria-hidden', 'true');
      image.append(link);
    });
  }

  // default look with one Shop pill per card: the photo (or grey placeholder) links to it too
  const isShopLook = !hasToken(block, () => true)
    && ul.querySelector('p.cards-category-links')
    && !ul.querySelector('ul.cards-category-links');
  if (isShopLook) {
    block.classList.add('cards-category-shop');
    ul.querySelectorAll(':scope > li').forEach((li) => {
      const pill = li.querySelector('.cards-category-links a[href]');
      if (!pill || li.querySelector('.cards-category-card-image a')) return;
      const link = document.createElement('a');
      link.className = 'cards-category-image-link';
      link.href = pill.href;
      link.textContent = pill.textContent.trim();
      link.tabIndex = -1;
      link.setAttribute('aria-hidden', 'true');
      li.prepend(link);
    });
  }

  if (hasToken(block, (c) => c.includes('carousel')) && ul.children.length > 1) {
    block.classList.add('cards-category-is-carousel');
    buildCarouselControls(block, ul);
  }
}
