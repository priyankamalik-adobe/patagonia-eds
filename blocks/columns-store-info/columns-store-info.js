import { createOptimizedPicture } from '../../scripts/aem.js';

/**
 * Moves a trailing heading (h2-h4) and everything after it out of the details
 * cell into a full-width area below the columns (events / social content).
 * @param {Element} block
 * @param {Element} details
 */
function splitExtra(block, details) {
  const heading = [...details.querySelectorAll(':scope > h2, :scope > h3, :scope > h4')]
    .find((h) => h.previousElementSibling);
  if (!heading) return;
  const extra = document.createElement('div');
  extra.className = 'columns-store-info-extra';
  let node = heading;
  while (node) {
    const next = node.nextSibling;
    extra.append(node);
    node = next;
  }
  block.append(extra);

  extra.querySelectorAll('p').forEach((p) => {
    const a = p.querySelector('a[href]');
    const text = p.textContent.trim();
    if (a && text === a.textContent.trim() && /^https?:\/\//i.test(text)) {
      // bare URL: embed it (events calendar)
      const iframe = document.createElement('iframe');
      iframe.src = a.href;
      iframe.title = `Content from ${new URL(a.href).hostname}`;
      iframe.loading = 'lazy';
      p.classList.remove('columns-store-info-link');
      p.classList.add('columns-store-info-embed');
      p.replaceChildren(iframe);
    } else if (!a && text.startsWith('@')) {
      p.classList.add('columns-store-info-handle');
    }
  });
}

/**
 * columns-store-info: narrow contact column (phone, address, directions link)
 * beside a wide "about the store" column (headings, copy).
 * Option: dark (store pages whose details cell also carries events/CTA/social content).
 * @param {Element} block
 */
export default function decorate(block) {
  const rows = [...block.children];
  const cols = rows[0] ? rows[0].children.length : 1;
  block.classList.add(`columns-store-info-${cols}-cols`);

  rows.forEach((row) => {
    row.classList.add('columns-store-info-row');
    const cells = [...row.children];
    cells.forEach((col, i) => {
      if (!col.textContent.trim() && !col.querySelector('picture, video, iframe')) {
        col.classList.add('columns-store-info-empty');
        return;
      }
      col.classList.add(i === 0 && cells.length > 1 ? 'columns-store-info-contact' : 'columns-store-info-details');
    });

    // telephone links and link-only paragraphs
    row.querySelectorAll('a[href^="tel:"]').forEach((a) => {
      a.classList.add('columns-store-info-phone');
      a.closest('p')?.classList.add('columns-store-info-phone-line');
    });
    row.querySelectorAll('p').forEach((p) => {
      const a = p.querySelector('a');
      if (a && p.textContent.trim() === a.textContent.trim() && !a.href.startsWith('tel:')) {
        p.classList.add('columns-store-info-link');
      }
    });
  });

  const details = block.querySelector('.columns-store-info-details');
  if (details) splitExtra(block, details);

  block.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '750' }]));
  });
}
