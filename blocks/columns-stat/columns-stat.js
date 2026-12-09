import { createOptimizedPicture } from '../../scripts/aem.js';

/**
 * columns-stat: heading + body copy beside a circular image with an optional
 * statistic (heading/number + caption) overlaid on it.
 * Options: alt (smaller circle, dark-on-light stat), alt-2 (stat sits in the text column,
 * circle is image only).
 * @param {Element} block
 */
export default function decorate(block) {
  const rows = [...block.children];
  const cols = rows[0] ? rows[0].children.length : 1;
  block.classList.add(`columns-stat-${cols}-cols`);

  rows.forEach((row) => {
    row.classList.add('columns-stat-row');
    [...row.children].forEach((col) => {
      const pic = col.querySelector('picture');
      if (pic) {
        col.classList.add('columns-stat-media-col');
        const figure = document.createElement('div');
        figure.className = 'columns-stat-circle';
        const picHolder = pic.closest('p');
        const media = document.createElement('div');
        media.className = 'columns-stat-image';
        media.append(pic);
        if (picHolder && picHolder.parentElement === col && !picHolder.textContent.trim()) {
          picHolder.remove();
        }
        figure.append(media);
        // anything left in the cell is the overlaid stat
        const rest = [...col.childNodes].filter((n) => n.nodeType === 1 || n.textContent.trim());
        if (rest.length) {
          const stat = document.createElement('div');
          stat.className = 'columns-stat-overlay';
          stat.append(...rest);
          figure.append(stat);
          col.classList.add('columns-stat-has-overlay');
        }
        col.replaceChildren(figure);
      } else if (col.textContent.trim()) {
        col.classList.add('columns-stat-text-col');
        // second paragraph = the stat caption (alt-2 draws it inside the blob); a class keeps the
        // styling independent of sibling position, which the DA editor's wrappers change
        const paras = [...col.querySelectorAll('p')];
        if (paras[1]) paras[1].classList.add('columns-stat-caption');
      } else {
        col.classList.add('columns-stat-empty');
      }
    });
  });

  block.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '400' }]));
  });
}
