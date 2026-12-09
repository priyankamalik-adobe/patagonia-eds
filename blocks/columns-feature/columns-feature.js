import { createOptimizedPicture } from '../../scripts/aem.js';

/**
 * columns-feature: image column beside a heading + text + CTA column.
 * Options: alt (text first, small framed/round image), image-dark (full-bleed image half).
 * @param {Element} block
 */
export default function decorate(block) {
  const rows = [...block.children];
  const cols = rows[0] ? rows[0].children.length : 1;
  block.classList.add(`columns-feature-${cols}-cols`);

  rows.forEach((row) => {
    row.classList.add('columns-feature-row');
    [...row.children].forEach((col) => {
      const pics = col.querySelectorAll('picture, video, iframe');
      const textless = !col.textContent.trim();
      if (pics.length && textless) {
        col.classList.add('columns-feature-img-col');
      } else if (!textless || col.children.length) {
        col.classList.add('columns-feature-text-col');
      } else {
        col.classList.add('columns-feature-empty');
      }
    });
    if (row.firstElementChild?.classList.contains('columns-feature-img-col')) {
      row.classList.add('columns-feature-img-first');
    }
  });

  // button-only paragraphs
  block.querySelectorAll('.columns-feature-text-col p').forEach((p) => {
    const a = p.querySelector('a');
    if (a && p.textContent.trim() === a.textContent.trim()) p.classList.add('columns-feature-cta');
  });

  block.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '1200' }]));
  });

  // image-dark: a small heading before the title is the photo caption, revealed by a camera button
  if (block.classList.contains('image-dark')) {
    block.querySelectorAll('.columns-feature-row').forEach((row, i) => {
      const imgCol = row.querySelector('.columns-feature-img-col');
      const caption = row.querySelector('.columns-feature-text-col :is(h5, h6)');
      if (!imgCol || !caption || imgCol.querySelector('.columns-feature-caption')) return;
      const id = `columns-feature-caption-${i}-${Math.random().toString(36).slice(2, 8)}`;
      const figcaption = document.createElement('p');
      figcaption.className = 'columns-feature-caption';
      figcaption.id = id;
      figcaption.textContent = caption.textContent;
      figcaption.hidden = true;
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'columns-feature-caption-toggle';
      toggle.setAttribute('aria-label', 'Show photo caption');
      toggle.setAttribute('aria-controls', id);
      toggle.setAttribute('aria-expanded', 'false');
      toggle.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="24" viewBox="0 0 16 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M5.5 7 4.4 8.5H2A1 1 0 0 0 1 9.5v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-2.4L10.5 7h-5ZM8 10.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6Zm0 1.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"/></svg>';
      toggle.addEventListener('click', () => {
        const open = toggle.getAttribute('aria-expanded') !== 'true';
        toggle.setAttribute('aria-expanded', String(open));
        toggle.setAttribute('aria-label', open ? 'Hide photo caption' : 'Show photo caption');
        figcaption.hidden = !open;
      });
      imgCol.append(figcaption, toggle);
      caption.remove();
    });
  }

  // alt: faded copy of the photo behind it (source's outer blob), decorative only
  if (block.classList.contains('alt')) {
    block.querySelectorAll('.columns-feature-img-col').forEach((col) => {
      const pic = col.querySelector('picture');
      if (!pic || col.querySelector('.columns-feature-blob')) return;
      const blob = pic.cloneNode(true);
      blob.classList.add('columns-feature-blob');
      blob.setAttribute('aria-hidden', 'true');
      blob.querySelectorAll('img').forEach((i) => { i.alt = ''; });
      pic.before(blob);
    });
  }
}
