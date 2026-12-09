const PAGE_SIZE = 10;

function isNavList(cell) {
  const list = cell.querySelector(':scope > ul, :scope > ol');
  if (!list) return false;
  const others = [...cell.children].filter((el) => el !== list);
  return others.length === 0 && list.querySelector('a');
}

function isHeadingOnly(cells) {
  return cells.length === 1
    && cells[0].children.length === 1
    && /^H[1-6]$/.test(cells[0].firstElementChild.tagName);
}

function isLoadMore(cells) {
  const text = cells.map((c) => c.textContent.trim()).join(' ');
  return /^(load|show|view) more$/i.test(text);
}

function buildArticle(cells) {
  const li = document.createElement('li');
  li.className = 'help-article-list-item';
  cells.forEach((cell) => {
    [...cell.childNodes].forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE && !node.textContent.trim()) return;
      li.append(node);
    });
  });

  // first link (or heading) becomes the article title
  const heading = li.querySelector('h2, h3, h4, h5, h6');
  const firstLink = li.querySelector('a');
  if (heading) {
    heading.classList.add('help-article-list-title');
  } else if (firstLink) {
    const p = firstLink.closest('p');
    (p || firstLink).classList.add('help-article-list-title');
  }

  // last short paragraph with "views" or a date reads as meta
  const paras = [...li.querySelectorAll(':scope > p')]
    .filter((p) => !p.classList.contains('help-article-list-title'));
  if (paras.length > 1) {
    paras[paras.length - 1].classList.add('help-article-list-meta');
  }
  paras.forEach((p) => {
    if (!p.classList.contains('help-article-list-meta')) p.classList.add('help-article-list-excerpt');
  });
  return li;
}

export default function decorate(block) {
  const main = document.createElement('div');
  main.className = 'help-article-list-main';
  const list = document.createElement('ul');
  list.className = 'help-article-list-items';
  let aside = null;

  [...block.children].forEach((row) => {
    const cells = [...row.children];
    if (!cells.length || !row.textContent.trim()) return;

    if (isHeadingOnly(cells)) {
      const h = cells[0].firstElementChild;
      h.classList.add('help-article-list-heading');
      main.prepend(h);
      return;
    }
    if (isLoadMore(cells)) return;

    const navCell = cells.find((c) => isNavList(c));
    if (navCell && cells.length === 1) {
      if (!aside) {
        aside = document.createElement('nav');
        aside.className = 'help-article-list-sidebar';
        aside.setAttribute('aria-label', 'Help topics');
      }
      aside.append(...navCell.children);
      return;
    }

    list.append(buildArticle(cells));
  });

  main.append(list);

  const items = [...list.children];
  if (items.length > PAGE_SIZE) {
    items.slice(PAGE_SIZE).forEach((li) => { li.hidden = true; });
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'help-article-list-more';
    more.textContent = 'Load More';
    more.addEventListener('click', () => {
      const hidden = items.filter((li) => li.hidden);
      hidden.slice(0, PAGE_SIZE).forEach((li) => { li.hidden = false; });
      if (hidden.length <= PAGE_SIZE) more.remove();
    });
    main.append(more);
  }

  block.replaceChildren(main);
  if (aside) {
    block.append(aside);
    block.classList.add('has-sidebar');
  }
}
