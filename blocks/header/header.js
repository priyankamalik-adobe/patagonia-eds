/*
 * Header block.
 * All copy, links and images come from the nav fragment (content/nav.plain.html).
 * This file only reads that fragment, builds the interactive chrome (panels,
 * search form, mobile drawer) and wires behaviour.
 *
 * Fragment sections (top-level <div>s, in order):
 *   0 brand      logo link (image + screen-reader text)
 *   1 utility    list of dropdown links (secondary bar) + a trailing link (right side)
 *   2 messages   rotating promo messages (title, body, CTA per item)
 *   3 primary    category list; each item may hold a list of columns + an image tile
 *   4 tools      search label + icon links (wishlist, account, cart)
 *   5 search     heading, popular-search links, cancel label
 *   6 mobile     drawer-only links (account, help, locale) + "shop all" label
 */

const DESKTOP = window.matchMedia('(width >= 1200px)');

/* ---------------------------------------------------------------- helpers */

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => {
    if (v === null || v === undefined || v === false) return;
    if (k === 'class') node.className = v;
    else node.setAttribute(k, v === true ? '' : v);
  });
  children.flat().forEach((c) => {
    if (c === null || c === undefined) return;
    node.append(typeof c === 'string' ? document.createTextNode(c) : c);
  });
  return node;
}

function icon(name, cls = '') {
  return el('span', { class: `nav-icon nav-icon-${name} ${cls}`.trim(), 'aria-hidden': 'true' });
}

let uid = 0;
function nextId(prefix) {
  uid += 1;
  return `${prefix}-${uid}`;
}

const text = (node) => (node ? node.textContent.replace(/\s+/g, ' ').trim() : '');

/**
 * Fetches the nav fragment. Metadata-independent dual fetch:
 * /content/nav.plain.html (local aem up) first, then /nav.plain.html (DA/EDS).
 * Parsed inertly so relative image paths can be resolved against the fragment URL.
 */
async function fetchNavFragment() {
  let resp = await fetch('/content/nav.plain.html');
  if (!resp.ok) resp = await fetch('/nav.plain.html');
  if (!resp.ok) return null;
  const html = await resp.text();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const base = resp.url || window.location.href;
  doc.querySelectorAll('img[src]').forEach((img) => {
    const src = img.getAttribute('src');
    if (!/^([a-z]+:|\/|#)/i.test(src)) img.setAttribute('src', new URL(src, base).pathname);
  });
  doc.querySelectorAll('img').forEach((img) => {
    img.setAttribute('loading', 'lazy');
    img.setAttribute('decoding', 'async');
  });
  return [...doc.body.children].filter((c) => c.tagName === 'DIV');
}

/* ------------------------------------------------------------ data model */

/** Reads one entry (<li>) of a fragment menu list into a plain model. */
function readEntry(li) {
  const labelNode = li.querySelector(':scope > a, :scope > p, :scope > strong');
  const link = labelNode && labelNode.tagName === 'A' ? labelNode : labelNode?.querySelector('a');
  const entry = {
    label: text(link || labelNode),
    href: link ? link.getAttribute('href') : null,
    cols: [],
    tile: null,
    promo: null,
  };
  const list = li.querySelector(':scope > ul');
  if (!list) return entry;
  [...list.children].forEach((child) => {
    const img = child.querySelector('img');
    const heading = child.querySelector('h1, h2, h3, h4, h5, h6');
    if (img) {
      const paras = [...child.querySelectorAll(':scope > p')];
      const ctaLink = [...child.querySelectorAll('a')].find((a) => text(a));
      entry.tile = {
        img,
        href: (img.closest('a') || ctaLink)?.getAttribute('href'),
        label: text(paras.find((p) => !p.querySelector('img, a'))),
        cta: ctaLink ? { label: text(ctaLink), href: ctaLink.getAttribute('href') } : null,
        dark: !!child.querySelector('em a, a em'),
      };
    } else if (heading) {
      entry.promo = child;
    } else {
      const title = child.querySelector(':scope > a, :scope > p, :scope > strong');
      const titleLink = title && title.tagName === 'A' ? title : title?.querySelector('a');
      const links = [...child.querySelectorAll(':scope > ul > li > a')].map((a) => ({
        label: text(a),
        href: a.getAttribute('href'),
      }));
      entry.cols.push({ title: text(titleLink || title), href: titleLink ? titleLink.getAttribute('href') : null, links });
    }
  });
  return entry;
}

function readMenu(section) {
  const list = section?.querySelector(':scope > ul');
  return list ? [...list.children].map(readEntry) : [];
}

/* -------------------------------------------------------- desktop panels */

function buildColumns(entry) {
  const cols = el('ul', { class: 'nav-cols' });
  entry.cols.forEach((col) => {
    const title = col.href
      ? el('a', { class: 'nav-col-title', href: col.href }, col.title)
      : el('span', { class: 'nav-col-title' }, col.title);
    const links = el('ul', { class: 'nav-col-links', 'aria-label': col.title });
    col.links.forEach((l) => links.append(el('li', {}, el('a', { href: l.href }, l.label))));
    cols.append(el('li', { class: 'nav-col' }, title, links));
  });
  if (entry.promo) {
    const card = el('li', { class: 'nav-col nav-promo' });
    const box = el('div', { class: 'nav-promo-card' });
    [...entry.promo.childNodes].forEach((n) => box.append(n.cloneNode(true)));
    card.append(box);
    cols.append(card);
  }
  return cols;
}

function buildTile(tile) {
  if (!tile) return null;
  const wrap = el('div', { class: `nav-tile${tile.dark ? ' nav-tile-light' : ''}` });
  const media = el('a', {
    class: 'nav-tile-media', href: tile.href, tabindex: '-1', 'aria-hidden': 'true',
  }, tile.img.cloneNode(true));
  const body = el('div', { class: 'nav-tile-body' }, el('p', { class: 'nav-tile-label' }, tile.label));
  if (tile.cta) body.append(el('a', { class: 'nav-tile-cta', href: tile.cta.href }, tile.cta.label));
  wrap.append(media, body);
  return wrap;
}

const state = { open: null, via: null, closeTimer: null };

function setBackdrop(nav, on) {
  nav.classList.toggle('nav-has-open', on);
}

function closePanels(nav) {
  nav.querySelectorAll('.nav-trigger[aria-expanded="true"], .nav-a11y-toggle[aria-expanded="true"]')
    .forEach((t) => t.setAttribute('aria-expanded', 'false'));
  nav.querySelectorAll('.nav-entry.is-open').forEach((i) => i.classList.remove('is-open'));
  state.open = null;
  state.via = null;
  setBackdrop(nav, !!nav.querySelector('.nav-messages-btn[aria-expanded="true"], .nav-search-btn[aria-expanded="true"]'));
}

function openPanel(nav, item, via = 'hover') {
  if (!item || !DESKTOP.matches) return;
  clearTimeout(state.closeTimer);
  if (state.open === item) {
    if (via === 'click') state.via = via;
    return;
  }
  closePanels(nav);
  const msgBtn = nav.querySelector('.nav-messages-btn[aria-expanded="true"]');
  if (msgBtn) msgBtn.click();
  item.classList.add('is-open');
  item.querySelectorAll(':scope > .nav-trigger, :scope > .nav-a11y-toggle')
    .forEach((t) => t.setAttribute('aria-expanded', 'true'));
  state.open = item;
  state.via = via;
  setBackdrop(nav, true);
}

/** Builds a desktop menu (secondary or primary) from the fragment model. */
function buildDesktopMenu(nav, entries, {
  listTag = 'ul', itemTag = 'li', cls, label, panelClass = 'nav-overflow',
}) {
  const navEl = el('nav', { class: cls, 'aria-label': label });
  const list = listTag ? el(listTag, { class: `${cls}-list` }) : navEl;
  entries.forEach((entry) => {
    const hasPanel = entry.cols.length > 0 || !!entry.tile || !!entry.promo;
    const item = el(itemTag, { class: `nav-entry${hasPanel ? ' has-children' : ''}` });
    const panelId = nextId('nav-overflow');
    const triggerAttrs = {
      class: `nav-link${hasPanel ? ' nav-trigger' : ''}`,
      'aria-expanded': hasPanel ? 'false' : null,
      'aria-controls': hasPanel ? panelId : null,
      'aria-haspopup': hasPanel ? 'true' : null,
    };
    const trigger = entry.href
      ? el('a', { ...triggerAttrs, href: entry.href }, entry.label)
      : el('button', { ...triggerAttrs, type: 'button' }, entry.label);
    trigger.dataset.label = entry.label;
    item.append(trigger);
    if (hasPanel) {
      // keyboard disclosure button (mirrors the source's a11y dropdown toggle)
      const a11y = el('button', {
        class: 'nav-a11y-toggle', type: 'button', 'aria-label': `${entry.label} Menu`, 'aria-expanded': 'false', 'aria-controls': panelId,
      }, icon('chevron-down'));
      a11y.addEventListener('click', () => {
        if (state.open === item && state.via === 'click') closePanels(nav);
        else openPanel(nav, item, 'click');
      });
      item.append(a11y);
      const panel = el('div', { class: panelClass, id: panelId });
      panel.append(buildColumns(entry));
      const tile = buildTile(entry.tile);
      if (tile) panel.append(tile);
      item.append(panel);
      item.addEventListener('mouseenter', () => openPanel(nav, item));
      item.addEventListener('mouseleave', () => {
        clearTimeout(state.closeTimer);
        state.closeTimer = setTimeout(() => {
          if (state.open === item) closePanels(nav);
        }, 80);
      });
      // button triggers (no href) open on click as well as hover, like the source
      if (!entry.href) trigger.addEventListener('click', () => openPanel(nav, item, 'click'));
    }
    list.append(item);
  });
  if (list !== navEl) navEl.append(list);
  return navEl;
}

/* --------------------------------------------------------------- messages */

function buildMessages(nav, section) {
  const items = [...(section?.querySelectorAll(':scope > ul > li') || [])].map((li) => {
    const paras = [...li.querySelectorAll(':scope > p')];
    const cta = li.querySelector('a');
    return {
      title: text(paras[0]),
      body: text(paras.find((p, i) => i > 0 && !p.querySelector('a'))),
      cta: cta ? { label: text(cta), href: cta.getAttribute('href') } : null,
    };
  });
  if (!items.length) return { button: null, panel: null };
  const panelId = nextId('nav-messages');
  const button = el('button', {
    class: 'nav-messages-btn', type: 'button', 'aria-expanded': 'false', 'aria-controls': panelId, 'aria-label': items.map((m) => m.title).join(' | '),
  });
  items.forEach((m, i) => button.append(el('span', { class: `nav-message${i === 0 ? ' is-active' : ''}` }, el('span', {}, m.title), icon('chevron-down', 'nav-message-chevron'))));
  const grid = el('div', { class: 'nav-messages-grid' });
  items.forEach((m) => {
    const cell = el('div', { class: 'nav-messages-cell' }, el('p', { class: 'nav-messages-title' }, m.title), el('p', { class: 'nav-messages-body' }, m.body));
    if (m.cta) cell.append(el('p', {}, el('a', { class: 'nav-messages-cta', href: m.cta.href }, m.cta.label)));
    grid.append(cell);
  });
  const close = el('button', { class: 'nav-messages-close', type: 'button', 'aria-label': 'Close messages' }, icon('close'));
  const panel = el('div', { class: 'nav-messages-overflow', id: panelId, hidden: true }, grid, close);

  const toggle = (force) => {
    const open = force ?? button.getAttribute('aria-expanded') !== 'true';
    if (open) closePanels(nav);
    button.setAttribute('aria-expanded', String(open));
    panel.hidden = !open;
    setBackdrop(nav, open || !!state.open);
  };
  button.addEventListener('click', () => toggle());
  close.addEventListener('click', () => toggle(false));

  if (items.length > 1 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    let idx = 0;
    setInterval(() => {
      if (button.getAttribute('aria-expanded') === 'true') return;
      const msgs = button.querySelectorAll('.nav-message');
      msgs[idx].classList.remove('is-active');
      idx = (idx + 1) % msgs.length;
      msgs[idx].classList.add('is-active');
    }, 5000);
  }
  return { button, panel };
}

/* ----------------------------------------------------------------- search */

function buildSearch(nav, toolsSection, searchSection) {
  const toolsList = toolsSection?.querySelector(':scope > ul');
  const searchLi = toolsList ? [...toolsList.children].find((li) => !li.querySelector('a')) : null;
  const searchLabel = text(searchLi) || 'Search';
  const searchImg = searchLi?.querySelector('img');
  const panelId = nextId('nav-search');

  const button = el('button', {
    class: 'nav-tool nav-search-btn', type: 'button', 'aria-label': searchLabel, 'aria-expanded': 'false', 'aria-controls': panelId,
  }, searchImg ? searchImg.cloneNode(true) : null, el('span', { class: 'nav-search-label' }, searchLabel));

  const paras = [...(searchSection?.querySelectorAll(':scope > p') || [])];
  const heading = text(paras[0]);
  const cancelLabel = text(paras[paras.length - 1]) || 'Cancel';
  const popular = el('ul', { class: 'nav-search-popular' });
  searchSection?.querySelectorAll(':scope > ul > li > a').forEach((a) => popular.append(el('li', {}, el('a', { href: a.getAttribute('href') }, text(a)))));

  const inputId = nextId('nav-search-input');
  const input = el('input', {
    id: inputId, type: 'search', name: 'q', autocomplete: 'off', 'aria-label': searchLabel,
  });
  const form = el(
    'form',
    {
      class: 'nav-search-form', action: '/search', method: 'get', role: 'search',
    },
    el('label', { class: 'nav-sr-only', for: inputId }, searchLabel),
    el('button', { class: 'nav-search-submit', type: 'submit', 'aria-label': searchLabel }, icon('search-large')),
    input,
  );
  const cancel = el('button', { class: 'nav-search-cancel', type: 'button' }, cancelLabel);
  const results = el('div', { class: 'nav-search-results' });
  if (heading) results.append(el('p', { class: 'nav-search-heading' }, heading));
  results.append(popular);
  const panel = el('div', {
    class: 'nav-search', id: panelId, hidden: true, role: 'dialog', 'aria-label': searchLabel,
  }, el('div', { class: 'nav-search-inner' }, el('div', { class: 'nav-search-bar' }, form, cancel), results));

  const toggle = (force) => {
    const open = force ?? button.getAttribute('aria-expanded') !== 'true';
    if (open) closePanels(nav);
    button.setAttribute('aria-expanded', String(open));
    panel.hidden = !open;
    nav.classList.toggle('nav-search-open', open);
    setBackdrop(nav, open);
    if (open) input.focus();
  };
  button.addEventListener('click', () => toggle());
  cancel.addEventListener('click', () => toggle(false));
  return { button, panel, toggle };
}

function buildTools(toolsSection, searchButton) {
  const tools = el('div', { class: 'nav-tools' });
  if (searchButton) tools.append(searchButton);
  // Published pages wrap an icon-only link in <p> (li > p > a > picture);
  // the local file has li > a > img.
  toolsSection?.querySelectorAll(':scope > ul > li > a, :scope > ul > li > p > a').forEach((a) => {
    const img = a.querySelector('img');
    const name = img?.getAttribute('alt') || text(a);
    const link = el('a', { class: 'nav-tool', href: a.getAttribute('href'), 'aria-label': name }, img ? img.cloneNode(true) : name);
    tools.append(link);
  });
  return tools;
}

/* ------------------------------------------------------ mobile off-canvas */

function panelHeader({ back, title, lead }) {
  const head = el('div', { class: 'nav-panel-header' });
  if (back) head.append(el('button', { class: 'nav-back', type: 'button', 'aria-label': 'Back' }, icon('chevron-left')));
  if (lead) head.append(lead);
  if (title) head.append(el('div', { class: 'nav-panel-title' }, el('span', {}, title)));
  head.append(el('button', { class: 'nav-close', type: 'button', 'aria-label': 'Close menu' }, icon('close')));
  return head;
}

function drillButton(label, targetId) {
  return el('button', { class: 'nav-item-button', type: 'button', 'aria-controls': targetId }, el('span', {}, label), icon('chevron-right', 'nav-chevron'));
}

/**
 * Builds the slide-in panel tree: depth 0 = root list, depth 1 = an entry's
 * columns, depth 2 = a column's links. Each drill-down replaces the view.
 */
function buildOffcanvas({
  primary, secondary, utility, mobileSection, findStore,
}) {
  const content = el('div', { class: 'nav-content' });
  const shopAll = text(mobileSection?.querySelector(':scope > p'));
  const panels = [];

  const makePanel = (depth, title, parentId, tag = 'div') => {
    const id = nextId('nav-panel');
    const panel = el(tag, {
      class: `nav-panel ${depth === 0 ? 'nav-panel-active' : 'nav-panel-hidden'}`, id, 'data-depth': String(depth),
    });
    if (parentId) panel.dataset.parent = parentId;
    if (depth > 0) panel.append(panelHeader({ back: true, title }));
    panels.push(panel);
    return panel;
  };

  const root = makePanel(0, null, null, 'nav');
  root.setAttribute('aria-label', 'Menu');
  const lead = findStore ? el('a', { class: 'nav-find-store', href: findStore.getAttribute('href') }, icon('map-pin'), el('span', {}, text(findStore))) : null;
  root.append(panelHeader({ lead }));

  const addEntries = (list, entries, withShopAll) => {
    entries.forEach((entry) => {
      const hasChildren = entry.cols.length > 0 || entry.promo || entry.tile;
      if (!hasChildren) {
        list.append(el('li', {}, el('a', { href: entry.href }, entry.label)));
        return;
      }
      const p1 = makePanel(1, entry.label, root.id);
      list.append(el('li', {}, drillButton(entry.label, p1.id)));
      const l1 = el('ul', { class: 'nav-panel-list' });
      if (withShopAll && entry.href && shopAll) l1.append(el('li', {}, el('a', { href: entry.href }, shopAll)));
      entry.cols.forEach((col) => {
        if (!col.links.length) {
          l1.append(el('li', {}, el('a', { href: col.href }, col.title)));
          return;
        }
        const p2 = makePanel(2, col.title, p1.id);
        l1.append(el('li', {}, drillButton(col.title, p2.id)));
        const l2 = el('ul', { class: 'nav-panel-list' });
        if (withShopAll && col.href && shopAll) l2.append(el('li', {}, el('a', { href: col.href }, shopAll)));
        col.links.forEach((l) => l2.append(el('li', {}, el('a', { href: l.href }, l.label))));
        p2.append(l2);
      });
      p1.append(l1);
      if (entry.promo) {
        const box = el('div', { class: 'nav-promo-card nav-panel-promo' });
        [...entry.promo.childNodes].forEach((n) => box.append(n.cloneNode(true)));
        p1.append(box);
      }
      const tile = buildTile(entry.tile);
      if (tile) p1.append(tile);
    });
  };

  const l0 = el('ul', { class: 'nav-panel-list nav-panel-list-primary' });
  addEntries(l0, primary, true);
  root.append(l0);
  if (secondary.length) {
    const ls = el('ul', { class: 'nav-panel-list nav-panel-list-secondary' });
    addEntries(ls, secondary, false);
    root.append(ls);
  }
  if (utility.length) {
    const lu = el('ul', { class: 'nav-panel-list nav-panel-list-utility' });
    utility.forEach((li) => {
      const a = li.querySelector('a');
      const img = li.querySelector('img');
      if (a) lu.append(el('li', {}, el('a', { href: a.getAttribute('href') }, text(a))));
      else lu.append(el('li', { class: 'nav-locale' }, el('span', { class: 'nav-locale-label' }, text(li), img ? img.cloneNode(true) : null)));
    });
    root.append(lu);
  }
  content.append(...panels);
  return content;
}

function showPanel(content, target, fromPanel, backwards) {
  if (!target) return;
  content.querySelectorAll(':scope > .nav-panel').forEach((p) => {
    if (p !== target && p !== fromPanel) {
      p.classList.remove('nav-panel-active', 'nav-panel-left');
      p.classList.add('nav-panel-hidden');
    }
  });
  if (fromPanel) {
    fromPanel.classList.remove('nav-panel-active');
    fromPanel.classList.add('nav-panel-hidden');
    fromPanel.classList.toggle('nav-panel-left', !backwards);
  }
  target.classList.remove('nav-panel-hidden', 'nav-panel-left');
  target.classList.add('nav-panel-active');
  target.scrollTop = 0;
}

function resetPanels(content) {
  if (!content) return;
  content.querySelectorAll(':scope > .nav-panel').forEach((p) => {
    const isRoot = p.dataset.depth === '0';
    p.classList.remove('nav-panel-left');
    p.classList.toggle('nav-panel-active', isRoot);
    p.classList.toggle('nav-panel-hidden', !isRoot);
  });
}

/* ------------------------------------------------------------------ main */

export default async function decorate(block) {
  const sections = await fetchNavFragment();
  if (!sections) return;
  const [brandS, utilityS, messagesS, primaryS, toolsS, searchS, mobileS] = sections;

  block.textContent = '';
  const nav = el('div', { class: 'nav-root', id: 'nav' });

  // hamburger first in DOM (mobile toggle); listener on the wrapper so both the
  // button and its wrapper toggle the drawer.
  const hamburgerBtn = el('button', {
    type: 'button', class: 'nav-hamburger-btn', 'aria-label': 'Open menu', 'aria-expanded': 'false', 'aria-controls': 'nav-offcanvas',
  }, icon('hamburger'));
  const hamburger = el('div', { class: 'nav-hamburger' }, hamburgerBtn);
  const offcanvas = el('div', {
    class: 'nav-offcanvas', id: 'nav-offcanvas', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Menu',
  });

  // brand
  const brandLink = brandS?.querySelector('a');
  const brand = el('div', { class: 'nav-brand' });
  if (brandLink) {
    const logo = el('a', { class: 'nav-logo', href: brandLink.getAttribute('href') });
    const img = brandLink.querySelector('img');
    if (img) {
      const logoImg = img.cloneNode(true);
      logoImg.removeAttribute('loading');
      logoImg.setAttribute('fetchpriority', 'high');
      logo.append(logoImg);
    }
    const label = text(brandLink);
    if (label) logo.append(el('span', { class: 'nav-sr-only' }, label));
    brand.append(logo);
  }

  // secondary bar
  const secondaryEntries = readMenu(utilityS);
  const findStore = utilityS?.querySelector(':scope > p a');
  const secondaryNav = buildDesktopMenu(nav, secondaryEntries, {
    listTag: null,
    itemTag: 'div',
    cls: 'nav-secondary-links',
    label: 'Secondary Navigation',
    panelClass: 'nav-overflow nav-utility-overflow',
  });
  const messages = buildMessages(nav, messagesS);
  const secondary = el(
    'div',
    { class: 'nav-secondary' },
    el(
      'div',
      { class: 'nav-secondary-grid' },
      secondaryNav,
      el('div', { class: 'nav-secondary-center' }, messages.button),
      el('div', { class: 'nav-secondary-right' }, findStore ? el('a', { href: findStore.getAttribute('href') }, text(findStore)) : null),
    ),
  );

  // primary row
  const primaryEntries = readMenu(primaryS);
  const search = buildSearch(nav, toolsS, searchS);
  const sectionsNav = buildDesktopMenu(nav, primaryEntries, { cls: 'nav-sections', label: 'Primary Navigation' });
  const primary = el(
    'div',
    { class: 'nav-primary' },
    el('div', { class: 'nav-primary-top' }, brand, buildTools(toolsS, search.button)),
    el('div', { class: 'nav-primary-bottom' }, sectionsNav),
  );

  const backdrop = el('div', { class: 'nav-backdrop', 'aria-hidden': 'true' });
  nav.append(hamburger, offcanvas, secondary, primary);
  if (messages.panel) nav.append(messages.panel);
  nav.append(search.panel, backdrop);
  block.append(nav);

  const utilityItems = [...(mobileS?.querySelectorAll(':scope > ul > li') || [])];

  /* ---- off-canvas lifecycle (built only below the desktop breakpoint) ---- */
  const header = block.closest('header');
  const setDrawer = (open) => {
    hamburgerBtn.setAttribute('aria-expanded', String(open));
    hamburgerBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    nav.classList.toggle('nav-offcanvas-open', open);
    document.body.style.overflow = open ? 'hidden' : '';
    if (open) resetPanels(offcanvas.querySelector('.nav-content'));
  };
  const buildMobile = () => {
    if (offcanvas.firstChild) return;
    offcanvas.append(buildOffcanvas({
      primary: primaryEntries,
      secondary: secondaryEntries,
      utility: utilityItems,
      mobileSection: mobileS,
      findStore,
    }));
  };
  offcanvas.addEventListener('click', (e) => {
    const content = offcanvas.querySelector('.nav-content');
    const drill = e.target.closest('.nav-item-button');
    if (drill) {
      showPanel(content, document.getElementById(drill.getAttribute('aria-controls')), drill.closest('.nav-panel'), false);
      return;
    }
    const back = e.target.closest('.nav-back');
    if (back) {
      const current = back.closest('.nav-panel');
      showPanel(content, document.getElementById(current.dataset.parent), current, true);
      return;
    }
    if (e.target.closest('.nav-close')) setDrawer(false);
  });
  hamburger.addEventListener('click', () => {
    if (!DESKTOP.matches) buildMobile();
    setDrawer(hamburgerBtn.getAttribute('aria-expanded') !== 'true');
  });

  /* ---- global close behaviours ---- */
  const closeAll = () => {
    closePanels(nav);
    if (messages.button?.getAttribute('aria-expanded') === 'true') messages.button.click();
    if (search.button.getAttribute('aria-expanded') === 'true') search.toggle(false);
    setBackdrop(nav, false);
  };
  backdrop.addEventListener('click', () => {
    closeAll();
    // tablet: the 400px side drawer sits over the dimmed page; tapping the page closes it (source)
    if (nav.classList.contains('nav-offcanvas-open')) setDrawer(false);
  });
  backdrop.addEventListener('mouseenter', () => { if (state.open) closePanels(nav); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    closeAll();
    if (nav.classList.contains('nav-offcanvas-open')) setDrawer(false);
  });

  /* ---- viewport changes: reset everything when crossing the breakpoint ---- */
  const onBreakpoint = () => {
    closeAll();
    setDrawer(false);
    if (DESKTOP.matches) offcanvas.textContent = '';
    else buildMobile();
  };
  DESKTOP.addEventListener('change', onBreakpoint);
  if (!DESKTOP.matches) buildMobile();

  /* ---- sticky: hide on scroll down, show primary row on scroll up ---- */
  if (header) {
    let lastY = window.scrollY;
    let ticking = false;
    const onScroll = () => {
      const y = window.scrollY;
      const h = nav.offsetHeight;
      if (y <= h || nav.classList.contains('nav-offcanvas-open')) {
        header.classList.remove('nav-scroll-down', 'nav-scroll-up');
      } else if (y > lastY + 2 && !state.open && search.panel.hidden) {
        header.classList.add('nav-scroll-down');
        header.classList.remove('nav-scroll-up');
      } else if (y < lastY - 2) {
        header.classList.add('nav-scroll-up');
        header.classList.remove('nav-scroll-down');
      }
      lastY = y;
      ticking = false;
    };
    window.addEventListener('scroll', () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(onScroll);
      }
    }, { passive: true });
  }
}
