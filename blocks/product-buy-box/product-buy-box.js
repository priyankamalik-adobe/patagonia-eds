import { createOptimizedPicture, decorateIcons } from '../../scripts/aem.js';

let groupId = 0;

function isMediaRow(cells) {
  return cells.length > 0 && cells.every((cell) => {
    const media = cell.querySelectorAll('picture, video, img');
    return media.length > 0 && !cell.textContent.trim();
  });
}

function isOptionList(cell) {
  const list = cell.querySelector(':scope > ul');
  if (!list || cell.children.length !== 1) return false;
  const items = [...list.children];
  return items.length > 1
    && items.every((li) => !li.querySelector('a, picture, ul, ol') && li.textContent.trim().length <= 40);
}

function buildOptionGroup(list) {
  groupId += 1;
  const group = document.createElement('div');
  group.className = 'product-buy-box-options';
  group.setAttribute('role', 'group');
  // an option carrying an emphasised "Unavailable" / "Sold out" note can't be the selection
  const unavailable = (li) => [...li.querySelectorAll('em, i')]
    .some((el) => /unavailable|sold out/i.test(el.textContent));
  const items = [...list.children];
  const firstAvailable = Math.max(0, items.findIndex((li) => !unavailable(li)));
  const buttons = items.map((li, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'product-buy-box-option';
    btn.innerHTML = li.innerHTML;
    btn.setAttribute('aria-pressed', i === firstAvailable ? 'true' : 'false');
    if (unavailable(li)) btn.setAttribute('aria-disabled', 'true');
    btn.dataset.group = groupId;
    return btn;
  });
  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.getAttribute('aria-disabled') === 'true') return;
      buttons.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
    });
  });
  group.append(...buttons);
  return group;
}

function isAccordionRow(cells) {
  if (cells.length !== 2) return false;
  const [label] = cells;
  if (label.querySelector('picture, h1, a, ul, ol')) return false;
  const text = label.textContent.trim();
  return text.length > 0 && text.length <= 60;
}

function buildAccordion(cells) {
  const details = document.createElement('details');
  details.className = 'product-buy-box-accordion';
  const summary = document.createElement('summary');
  summary.className = 'product-buy-box-accordion-label';
  summary.append(...cells[0].childNodes);
  const body = document.createElement('div');
  body.className = 'product-buy-box-accordion-body';
  body.append(...cells[1].childNodes);
  details.append(summary, body);
  return details;
}

function buildSection(cells) {
  const section = document.createElement('div');
  section.className = 'product-buy-box-section';
  if (cells.some((c) => c.querySelector('h1, h2'))) section.classList.add('product-buy-box-title');
  cells.forEach((cell) => {
    if (isOptionList(cell)) {
      section.append(buildOptionGroup(cell.firstElementChild));
      return;
    }
    const col = document.createElement('div');
    col.className = 'product-buy-box-cell';
    col.append(...cell.childNodes);
    section.append(col);
  });
  if (section.children.length > 1) section.classList.add('is-split');
  if (section.querySelector('.button')) section.classList.add('product-buy-box-cta');
  else if (section.textContent.trim().length > 200) section.classList.add('product-buy-box-description');
  return section;
}

/* `:icon-name:` shorthand left as text (local previews skip the pipeline's icon step) */
function decorateIconShorthand(block) {
  block.querySelectorAll('p').forEach((p) => {
    const match = p.textContent.trim().match(/^:([a-z0-9-]+):$/);
    if (!match || p.children.length) return;
    const span = document.createElement('span');
    span.className = `icon icon-${match[1]}`;
    p.replaceChildren(span);
  });
  decorateIcons(block);
}

export default function decorate(block) {
  decorateIconShorthand(block);
  const media = document.createElement('div');
  media.className = 'product-buy-box-media';
  const info = document.createElement('div');
  info.className = 'product-buy-box-info';

  [...block.children].forEach((row) => {
    const cells = [...row.children];
    if (!cells.length) return;
    if (isMediaRow(cells)) {
      cells.forEach((cell) => media.append(...cell.children));
      return;
    }
    if (!row.textContent.trim() && !row.querySelector('picture, video')) return;
    info.append(isAccordionRow(cells) ? buildAccordion(cells) : buildSection(cells));
  });

  media.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '750' }, { media: '(min-width: 900px)', width: '1200' }]));
  });

  block.replaceChildren();
  if (media.children.length) {
    block.append(media);
    block.classList.add('has-media');
  }
  block.append(info);
}
