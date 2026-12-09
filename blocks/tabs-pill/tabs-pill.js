import { toClassName } from '../../scripts/aem.js';
import { loadFragment } from '../fragment/fragment.js';

let instance = 0;

/**
 * If a panel holds only a link to a fragment, replace it with the fragment content.
 * @param {Element} panel
 */
async function maybeLoadFragment(panel) {
  const links = panel.querySelectorAll('a');
  if (links.length !== 1) return;
  const link = links[0];
  if (panel.textContent.trim() !== link.textContent.trim()) return;
  let path;
  try {
    const url = new URL(link.href, window.location.href);
    if (url.origin !== window.location.origin && !/\.aem\.(page|live)$/.test(url.hostname)) return;
    path = url.pathname.replace(/\.(plain\.)?html$/, '');
  } catch (e) {
    return;
  }
  if (!path.includes('/fragments/')) return;
  const fragment = await loadFragment(path);
  if (fragment) {
    const sections = [...fragment.querySelectorAll(':scope > .section')];
    const nodes = sections.length
      ? sections.flatMap((s) => [...s.childNodes])
      : [...fragment.childNodes];
    panel.replaceChildren(...nodes);
  }
}

/**
 * tabs-pill
 * Each row: [tab label, panel content]. Panel may be a single /fragments/ link.
 * Options: light, alt, orange-light (styling hooks only).
 */
export default async function decorate(block) {
  instance += 1;
  const prefix = `tabs-pill-${instance}`;
  const tablist = document.createElement('div');
  tablist.className = 'tabs-pill-list';
  tablist.setAttribute('role', 'tablist');

  const rows = [...block.children].filter((row) => row.firstElementChild
    && row.firstElementChild.textContent.trim());
  const panels = [];
  const buttons = [];

  rows.forEach((row, i) => {
    const [labelCell, ...contentCells] = [...row.children];
    const id = `${prefix}-${toClassName(labelCell.textContent) || i}-${i}`;

    const panel = document.createElement('div');
    panel.className = 'tabs-pill-panel';
    panel.id = `tabpanel-${id}`;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', `tab-${id}`);
    panel.setAttribute('tabindex', '0');
    panel.hidden = i !== 0;
    contentCells.forEach((cell) => panel.append(...cell.childNodes));

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tabs-pill-tab';
    button.id = `tab-${id}`;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-controls', panel.id);
    button.setAttribute('aria-selected', i === 0 ? 'true' : 'false');
    button.tabIndex = i === 0 ? 0 : -1;
    button.textContent = labelCell.textContent.trim();

    panels.push(panel);
    buttons.push(button);
    tablist.append(button);
  });

  const select = (index, focus) => {
    buttons.forEach((btn, j) => {
      const active = j === index;
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
      btn.tabIndex = active ? 0 : -1;
      panels[j].hidden = !active;
    });
    if (focus) buttons[index].focus();
  };

  buttons.forEach((btn, i) => {
    btn.addEventListener('click', () => select(i));
    btn.addEventListener('keydown', (e) => {
      let next;
      if (e.key === 'ArrowRight') next = (i + 1) % buttons.length;
      else if (e.key === 'ArrowLeft') next = (i - 1 + buttons.length) % buttons.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = buttons.length - 1;
      if (next !== undefined) {
        e.preventDefault();
        select(next, true);
      }
    });
  });

  block.replaceChildren(tablist, ...panels);
  await Promise.all(panels.map((panel) => maybeLoadFragment(panel)));
}
