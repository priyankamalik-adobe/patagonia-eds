import { createOptimizedPicture } from '../../scripts/aem.js';

const ELLIPSIS_ICON = '<svg class="columns-quote-icon-more" viewBox="0 0 15 15" width="15" height="15" aria-hidden="true" focusable="false">'
  + '<path fill="currentColor" d="M2 6a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3m5.5 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3M13 6'
  + 'a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3"/></svg>';

const CLOSE_ICON = '<svg class="columns-quote-icon-close" viewBox="0 0 10 10" width="10" height="10" aria-hidden="true" focusable="false">'
  + '<path fill="none" stroke="currentColor" stroke-width="1.5" d="m1 1 8 8M9 1 1 9"/></svg>';

let captionCount = 0;

/**
 * Moves the photo credit (<em> in the attribution paragraph) into a caption panel
 * on the image, revealed by an ellipsis toggle (source: marketing-tile caption).
 * @param {Element} imgCol
 * @param {Element} cite
 */
function buildCaption(imgCol, cite) {
  const credits = [...cite.querySelectorAll('em')];
  if (!credits.length) return;

  captionCount += 1;
  const panel = document.createElement('div');
  panel.className = 'columns-quote-caption';
  panel.id = `columns-quote-caption-${captionCount}`;
  panel.hidden = true;
  credits.forEach((em) => {
    const text = document.createElement('p');
    text.textContent = em.textContent.trim();
    panel.append(text);
    em.remove();
  });

  // drop the <br> and whitespace the credit leaves behind
  while (cite.lastChild && (cite.lastChild.nodeName === 'BR'
    || (cite.lastChild.nodeType === Node.TEXT_NODE && !cite.lastChild.textContent.trim()))) {
    cite.lastChild.remove();
  }
  if (!cite.textContent.trim()) cite.remove();

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'columns-quote-caption-toggle';
  toggle.setAttribute('aria-controls', panel.id);
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-label', 'Show caption');
  toggle.innerHTML = ELLIPSIS_ICON + CLOSE_ICON;

  imgCol.append(panel, toggle);
}

function setCaption(toggle, open) {
  const panel = document.getElementById(toggle.getAttribute('aria-controls'));
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'Hide caption' : 'Show caption');
  if (panel) panel.hidden = !open;
}

/**
 * columns-quote: large image beside a pull-quote card (quote + attribution).
 * Options: red, cyan (band colour).
 * @param {Element} block
 */
export default function decorate(block) {
  const rows = [...block.children];
  const cols = rows[0] ? rows[0].children.length : 1;
  block.classList.add(`columns-quote-${cols}-cols`);

  rows.forEach((row) => {
    row.classList.add('columns-quote-row');
    let imgCol = null;
    let cite = null;
    [...row.children].forEach((col) => {
      if (col.querySelector('picture, video') && !col.textContent.trim()) {
        col.classList.add('columns-quote-img-col');
        imgCol = imgCol || col;
      } else if (col.textContent.trim()) {
        col.classList.add('columns-quote-text-col');
        // first paragraph/blockquote is the quote; the last paragraph is the attribution
        const paras = [...col.querySelectorAll(':scope > p, :scope > blockquote')];
        if (paras.length) paras[0].classList.add('columns-quote-quote');
        if (paras.length > 1) {
          cite = paras[paras.length - 1];
          cite.classList.add('columns-quote-cite');
        }
      } else {
        col.classList.add('columns-quote-empty');
      }
    });
    if (imgCol && cite) buildCaption(imgCol, cite);
  });

  block.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '1200' }]));
  });

  block.addEventListener('click', (e) => {
    const toggle = e.target.closest('.columns-quote-caption-toggle');
    if (toggle) setCaption(toggle, toggle.getAttribute('aria-expanded') !== 'true');
  });

  block.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const imgCol = e.target.closest('.columns-quote-img-col');
    const toggle = imgCol && imgCol.querySelector('.columns-quote-caption-toggle[aria-expanded="true"]');
    if (!toggle) return;
    setCaption(toggle, false);
    toggle.focus();
  });
}
