import { createOptimizedPicture } from '../../scripts/aem.js';

function optimizeImages(root, width) {
  root.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width }]));
  });
}

/**
 * A "look" row is a single-cell row holding the lifestyle image (optionally
 * with a "View All" link). Every other row is a product card:
 * image | name, price, colour count, link.
 */
const PRICE = /^[^\p{L}\d]*\d[\d.,\s]*[^\p{L}]*$/u;
const COLOURS = /\bcolou?rs?\b/i;

/** Tags each card-body paragraph with its role: name, price, meta (colours) or cta (link). */
function tagBody(body) {
  let named = false;
  [...body.children].forEach((el) => {
    const text = el.textContent.trim();
    let role = 'meta';
    if (el.querySelector('a')) role = 'cta';
    else if (PRICE.test(text) || /^[$€£¥]/.test(text)) role = 'price';
    else if (!named && !COLOURS.test(text)) {
      role = 'name';
      named = true;
    }
    el.classList.add(`cards-shop-the-look-card-${role}`);
  });
}

function isLookRow(row) {
  const cells = [...row.children].filter((c) => c.textContent.trim() || c.querySelector('picture'));
  if (cells.length !== 1) return false;
  return !!cells[0].querySelector('picture');
}

export default function decorate(block) {
  const rows = [...block.children];
  let look = null;
  if (rows.length > 1 && isLookRow(rows[0])) {
    look = document.createElement('div');
    look.className = 'cards-shop-the-look-media';
    const cell = [...rows[0].children].find((c) => c.querySelector('picture'));
    const pic = cell.querySelector('picture');
    look.append(pic);
    const links = [...cell.querySelectorAll('a')];
    if (links.length) {
      const more = document.createElement('p');
      more.className = 'cards-shop-the-look-more';
      links.forEach((a) => more.append(a));
      look.append(more);
    }
    rows.shift().remove();
  }

  const ul = document.createElement('ul');
  ul.className = 'cards-shop-the-look-list';
  rows.forEach((row) => {
    if (!row.textContent.trim() && !row.querySelector('picture')) return;
    const li = document.createElement('li');
    li.className = 'cards-shop-the-look-card';
    while (row.firstElementChild) li.append(row.firstElementChild);
    [...li.children].forEach((cell) => {
      const onlyMedia = cell.querySelector('picture') && !cell.textContent.trim();
      cell.className = onlyMedia ? 'cards-shop-the-look-card-image' : 'cards-shop-the-look-card-body';
    });
    li.querySelectorAll('.cards-shop-the-look-card-body').forEach((cell) => {
      if (!cell.textContent.trim()) cell.remove();
      else tagBody(cell);
    });
    ul.append(li);
  });

  optimizeImages(ul, '300');
  if (look) optimizeImages(look, '2000');

  const items = document.createElement('div');
  items.className = 'cards-shop-the-look-items';
  items.append(ul);
  if (look) block.dataset.look = 'true';
  block.replaceChildren(...[look, items].filter(Boolean));
}
