import { createOptimizedPicture } from '../../scripts/aem.js';

/**
 * columns-sidebar: main editorial column (meta line, body copy, optional
 * series heading + logo) with a boxed call-to-action aside in the last column.
 * @param {Element} block
 */
export default function decorate(block) {
  const rows = [...block.children];
  const cols = rows[0] ? rows[0].children.length : 1;
  block.classList.add(`columns-sidebar-${cols}-cols`);

  rows.forEach((row) => {
    row.classList.add('columns-sidebar-row');
    const cells = [...row.children];
    cells.forEach((col, i) => {
      if (!col.textContent.trim() && !col.querySelector('picture, img, .icon')) {
        col.classList.add('columns-sidebar-empty');
        return;
      }
      const isAside = cells.length > 1 && i === cells.length - 1;
      col.classList.add(isAside ? 'columns-sidebar-aside' : 'columns-sidebar-main');
    });

    // link-only paragraphs in the aside are its CTA
    row.querySelectorAll('.columns-sidebar-aside p').forEach((p) => {
      const a = p.querySelector('a');
      if (a && p.textContent.trim() === a.textContent.trim()) p.classList.add('columns-sidebar-cta');
    });

    // image-only paragraphs in the main column (series logos) centre
    row.querySelectorAll('.columns-sidebar-main p').forEach((p) => {
      if (p.querySelector('picture, img') && !p.textContent.trim()) p.classList.add('columns-sidebar-media');
    });
  });

  block.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '750' }]));
  });
}
