/**
 * page-nav
 * Default: a horizontal row of in-page / category links (scrolls sideways on narrow screens).
 * alt: filter / sort dropdowns. Each label paragraph followed by a list becomes a toggle
 * button that opens that list of links.
 */

function collectLinks(root) {
  return [...root.querySelectorAll('a')].map((a) => {
    a.className = 'page-nav-link';
    const container = a.closest('.button-container');
    if (container) container.classList.remove('button-container');
    return a;
  });
}

function buildList(links, className) {
  const ul = document.createElement('ul');
  ul.className = className;
  links.forEach((a) => {
    const li = document.createElement('li');
    li.className = 'page-nav-item';
    li.append(a);
    ul.append(li);
  });
  return ul;
}

function setOpen(dropdown, open) {
  const button = dropdown.querySelector('.page-nav-toggle');
  const menu = dropdown.querySelector('.page-nav-menu');
  button.setAttribute('aria-expanded', open ? 'true' : 'false');
  dropdown.classList.toggle('open', open);
  menu.inert = !open;
}

function closeAll(block, except) {
  block.querySelectorAll('.page-nav-dropdown.open').forEach((d) => {
    if (d !== except) setOpen(d, false);
  });
}

/** Pairs of { label, links } from label paragraphs/headings followed by lists. */
function readGroups(block) {
  const groups = [];
  let current = null;
  [...block.querySelectorAll(':scope > div > div')].forEach((cell) => {
    [...cell.querySelectorAll('p, h1, h2, h3, h4, h5, h6, ul, ol')].forEach((el) => {
      if (el.closest('ul, ol') && el.closest('ul, ol') !== el) return;
      if (el.matches('ul, ol')) {
        const links = collectLinks(el);
        if (!links.length) return;
        if (current && !current.links.length) current.links = links;
        else groups.push({ label: '', links });
        current = null;
      } else if (!el.querySelector('a') && el.textContent.trim()) {
        current = { label: el.textContent.trim(), links: [] };
        groups.push(current);
      }
    });
  });
  return groups.filter((g) => g.links.length);
}

function decorateDropdowns(block, nav) {
  const groups = readGroups(block);
  const ul = document.createElement('ul');
  ul.className = 'page-nav-dropdowns';
  groups.forEach(({ label, links }, i) => {
    const li = document.createElement('li');
    li.className = 'page-nav-dropdown';
    const id = `page-nav-menu-${Math.random().toString(36).slice(2, 8)}-${i}`;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'page-nav-toggle';
    button.textContent = label || links[0].textContent.trim();
    button.setAttribute('aria-haspopup', 'true');
    button.setAttribute('aria-controls', id);
    const menu = buildList(links, 'page-nav-menu');
    menu.id = id;
    li.append(button, menu);
    ul.append(li);
    setOpen(li, false);
  });
  nav.append(ul);

  block.addEventListener('click', (e) => {
    const button = e.target.closest('.page-nav-toggle');
    if (!button) return;
    const dropdown = button.closest('.page-nav-dropdown');
    const open = !dropdown.classList.contains('open');
    closeAll(block, dropdown);
    setOpen(dropdown, open);
  });
  block.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const dropdown = e.target.closest('.page-nav-dropdown.open');
    if (!dropdown) return;
    setOpen(dropdown, false);
    dropdown.querySelector('.page-nav-toggle').focus();
  });
  block.addEventListener('focusout', (e) => {
    const dropdown = e.target.closest('.page-nav-dropdown.open');
    if (dropdown && !dropdown.contains(e.relatedTarget)) setOpen(dropdown, false);
  });
  document.addEventListener('click', (e) => {
    if (!block.contains(e.target)) closeAll(block);
  });
}

const normalizePath = (path) => path
  .replace(/^\/content(?=\/)/, '')
  .replace(/\/index(\.html)?$/, '/')
  .replace(/\.html$/, '')
  .replace(/\/+$/, '') || '/';

function markCurrent(el) {
  el.classList.add('active');
  el.setAttribute('aria-current', 'page');
  el.closest('.page-nav-item')?.classList.add('active');
}

/** Default links; a list item without a link is the current page (kept as plain text). */
function readDefaultItems(block) {
  const items = [...block.querySelectorAll('li')].filter((li) => !li.querySelector('li'));
  if (!items.length) return collectLinks(block);
  return items.map((li) => {
    const [a] = collectLinks(li);
    if (a) return a;
    const text = li.textContent.trim();
    if (!text) return null;
    const span = document.createElement('span');
    span.className = 'page-nav-link';
    span.textContent = text;
    span.setAttribute('aria-current', 'page');
    return span;
  }).filter(Boolean);
}

function markActiveLink(list) {
  const current = list.querySelector('.page-nav-link[aria-current="page"]');
  if (current) {
    markCurrent(current);
    return;
  }
  const here = normalizePath(window.location.pathname);
  const match = [...list.querySelectorAll('a.page-nav-link')].find((a) => {
    try {
      return normalizePath(new URL(a.href, window.location.href).pathname) === here;
    } catch {
      return false;
    }
  });
  if (match) markCurrent(match);
}

export default function decorate(block) {
  const isAlt = block.classList.contains('alt');
  const nav = document.createElement('nav');
  nav.className = 'page-nav-list';
  nav.setAttribute('aria-label', isAlt ? 'Filter and sort' : 'Page navigation');

  if (isAlt) {
    decorateDropdowns(block, nav);
  } else {
    const list = buildList(readDefaultItems(block), 'page-nav-links');
    markActiveLink(list);
    nav.append(list);
  }

  block.replaceChildren(nav);
}
