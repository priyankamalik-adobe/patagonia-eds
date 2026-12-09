const DEFAULT_ACTION = '/search';
const DEFAULT_PLACEHOLDER = 'How can we help?';
const SEARCH_ICON_PATH = 'M496 453L362 320a189 189 0 10-340-92 190 190 0 00298 135l133 133a14 14 0 0021 0l21-21a17 17 0 001-22M210 338a129 129 0 11130-130 129 129 0 01-130 130';

function buildIcon() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 520 520');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('class', 'search-help-icon');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', SEARCH_ICON_PATH);
  svg.append(path);
  return svg;
}

function isSearchLink(a) {
  return /search/i.test(a.getAttribute('href') || '') || /^search$/i.test(a.textContent.trim());
}

export default function decorate(block) {
  const links = [...block.querySelectorAll('a[href]')];
  const searchLink = links.find(isSearchLink);
  const navLinks = links.filter((a) => a !== searchLink);

  // placeholder: first text-only cell (no links)
  const textCell = [...block.querySelectorAll(':scope > div > div')]
    .find((cell) => cell.textContent.trim() && !cell.querySelector('a'));
  const placeholder = textCell ? textCell.textContent.trim() : DEFAULT_PLACEHOLDER;

  const nav = document.createElement('nav');
  nav.className = 'search-help-nav';
  nav.setAttribute('aria-label', 'Help');
  if (navLinks.length) {
    const ul = document.createElement('ul');
    navLinks.forEach((a) => {
      const li = document.createElement('li');
      a.className = '';
      li.append(a);
      ul.append(li);
    });
    nav.append(ul);
  }

  const form = document.createElement('form');
  form.className = 'search-help-box';
  form.setAttribute('role', 'search');
  form.method = 'get';
  form.action = searchLink ? searchLink.getAttribute('href') : DEFAULT_ACTION;

  const inputId = `search-help-input-${Math.random().toString(36).slice(2, 8)}`;
  const label = document.createElement('label');
  label.className = 'search-help-label';
  label.htmlFor = inputId;
  label.textContent = placeholder;

  const input = document.createElement('input');
  input.type = 'search';
  input.id = inputId;
  input.name = 'q';
  input.className = 'search-help-input';
  input.placeholder = placeholder;
  const q = new URL(window.location.href).searchParams.get('q');
  if (q) input.value = q;

  form.append(buildIcon(), label, input);
  form.addEventListener('submit', (e) => {
    if (!input.value.trim()) e.preventDefault();
  });

  block.replaceChildren(nav, form);
}
