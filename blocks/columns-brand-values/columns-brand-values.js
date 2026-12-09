import { createOptimizedPicture } from '../../scripts/aem.js';

/**
 * columns-brand-values: a row of equal-width value columns
 * (icon + statement heading + text link). Options: alt (compact inline row), dark.
 * @param {Element} block
 */
export default function decorate(block) {
  const rows = [...block.children];
  const maxCols = rows.reduce((max, row) => Math.max(max, row.children.length), 0);
  block.classList.add(`columns-brand-values-${maxCols || 1}-cols`);

  rows.forEach((row) => {
    row.classList.add('columns-brand-values-row');
    [...row.children].forEach((col) => {
      col.classList.add('columns-brand-values-item');
      if (!col.textContent.trim() && !col.querySelector('picture, img, .icon')) {
        col.classList.add('columns-brand-values-empty');
        return;
      }

      // icon: first picture / img / span.icon in the cell
      const icon = col.querySelector('picture, .icon, img');
      if (icon) {
        const holder = icon.closest('p') || icon;
        if (holder.parentElement === col && !holder.textContent.trim()) {
          holder.classList.add('columns-brand-values-icon');
        }
      }

      // links: trailing link-only paragraphs become the CTA link
      col.querySelectorAll('p').forEach((p) => {
        const links = p.querySelectorAll('a');
        if (links.length && p.textContent.trim() === [...links].map((a) => a.textContent).join('').trim()) {
          p.classList.add('columns-brand-values-link');
        }
      });
    });
  });

  block.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '200' }]));
  });
}
