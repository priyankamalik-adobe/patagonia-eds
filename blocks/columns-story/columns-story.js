import { createOptimizedPicture } from '../../scripts/aem.js';

/**
 * columns-story: editorial two-column row — section heading on the left,
 * rounded image followed by body copy / lists / links on the right.
 * @param {Element} block
 */
export default function decorate(block) {
  const rows = [...block.children];
  const cols = rows[0] ? rows[0].children.length : 1;
  block.classList.add(`columns-story-${cols}-cols`);

  rows.forEach((row) => {
    row.classList.add('columns-story-row');

    // editorial story: a single cell that opens with a heading followed by copy
    // -> split the heading into its own column (heading beside the story).
    const lead = row.children.length === 1 ? row.firstElementChild.firstElementChild : null;
    if (lead && /^H[1-6]$/.test(lead.tagName) && lead.nextElementSibling) {
      const headingCol = document.createElement('div');
      headingCol.append(lead);
      row.prepend(headingCol);
    }

    [...row.children].forEach((col) => {
      const hasMedia = col.querySelector('picture, video, iframe');
      const text = col.textContent.trim();
      if (!hasMedia && !text) {
        col.classList.add('columns-story-empty');
        return;
      }
      if (hasMedia) {
        col.classList.add('columns-story-content-col');
        if (!text) col.classList.add('columns-story-img-col');
        col.querySelectorAll('p').forEach((p) => {
          if (p.querySelector('picture') && !p.textContent.trim()) p.classList.add('columns-story-image');
        });
      } else if (col.querySelector('h1, h2, h3, h4, h5, h6') && col.children.length <= 2) {
        col.classList.add('columns-story-heading-col');
      } else {
        col.classList.add('columns-story-content-col');
      }
      // photo credit line ("Photo: ...") styled as a caption
      col.querySelectorAll('p').forEach((p) => {
        if (/^photos?\b[^:]{0,12}:/i.test(p.textContent.trim())) p.classList.add('columns-story-caption');
      });
    });
  });

  block.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '900' }]));
  });
}
