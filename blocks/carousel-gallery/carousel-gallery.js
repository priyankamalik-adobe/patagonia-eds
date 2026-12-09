import { createOptimizedPicture } from '../../scripts/aem.js';

function optimizeImages(el) {
  el.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '1600' }]));
  });
}

export default function decorate(block) {
  const track = document.createElement('ul');
  track.className = 'carousel-gallery-slides';
  [...block.children].forEach((row) => {
    const cells = [...row.children];
    if (!cells.length) return;
    const li = document.createElement('li');
    li.className = 'carousel-gallery-slide';
    cells.forEach((cell) => {
      if (cell.querySelector('picture') && !cell.textContent.trim()) {
        cell.className = 'carousel-gallery-slide-image';
      } else if (cell.textContent.trim() || cell.children.length) {
        cell.className = 'carousel-gallery-slide-caption';
      } else return;
      li.append(cell);
    });
    if (li.children.length) track.append(li);
  });
  optimizeImages(track);

  const slides = [...track.children];
  const total = slides.length;
  slides.forEach((s, i) => {
    s.setAttribute('aria-roledescription', 'slide');
    s.setAttribute('aria-label', `${i + 1} of ${total}`);
  });
  block.setAttribute('role', 'region');
  block.setAttribute('aria-roledescription', 'carousel');
  block.replaceChildren(track);
  if (total < 2) return;

  const counter = document.createElement('div');
  counter.className = 'carousel-gallery-counter';
  counter.setAttribute('aria-live', 'polite');

  const nav = document.createElement('div');
  nav.className = 'carousel-gallery-nav';
  const go = (dir) => {
    const idx = Math.round(track.scrollLeft / track.clientWidth);
    const next = (idx + dir + total) % total;
    track.scrollTo({ left: next * track.clientWidth, behavior: 'smooth' });
  };
  ['prev', 'next'].forEach((dir) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `carousel-gallery-${dir}`;
    btn.setAttribute('aria-label', dir === 'prev' ? 'Previous slide' : 'Next slide');
    const path = dir === 'prev' ? 'M12.5 4 6.5 10l6 6' : 'M7.5 4l6 6-6 6';
    btn.innerHTML = `<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false"><path d="${path}" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>`;
    btn.addEventListener('click', () => go(dir === 'prev' ? -1 : 1));
    nav.append(btn);
  });

  let current = -1;
  const update = () => {
    const idx = Math.min(total - 1, Math.round(track.scrollLeft / (track.clientWidth || 1)));
    if (idx === current) return;
    current = idx;
    counter.innerHTML = `<span class="carousel-gallery-current">${idx + 1}</span>/<span class="carousel-gallery-total">${total}</span>`;
  };
  track.addEventListener('scroll', update, { passive: true });
  update();
  block.append(counter, nav);
}
