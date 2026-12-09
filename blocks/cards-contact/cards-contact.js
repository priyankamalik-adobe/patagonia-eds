/**
 * Contact channel cards (e.g. Call / Chat / Engage). Each row is one card;
 * all cells of a row are merged into a single card body so authors may
 * split heading and details across cells or keep them in one.
 */
export default function decorate(block) {
  const ul = document.createElement('ul');
  ul.className = 'cards-contact-list';
  [...block.children].forEach((row) => {
    if (!row.textContent.trim() && !row.querySelector('picture, img')) return;
    const li = document.createElement('li');
    li.className = 'cards-contact-card';
    const body = document.createElement('div');
    body.className = 'cards-contact-card-body';
    [...row.children].forEach((cell) => {
      while (cell.firstChild) body.append(cell.firstChild);
    });
    // social icon links (icon-only anchors) are grouped in a row
    const iconLinks = [...body.querySelectorAll('a')].filter((a) => !a.textContent.trim() && a.querySelector('img, svg, .icon'));
    if (iconLinks.length) {
      const social = document.createElement('div');
      social.className = 'cards-contact-social';
      const parents = new Set(iconLinks.map((a) => a.parentElement));
      iconLinks.forEach((a) => social.append(a));
      parents.forEach((p) => {
        if (p !== body && !p.textContent.trim() && !p.children.length) p.remove();
      });
      body.append(social);
    }
    li.append(body);
    ul.append(li);
  });
  block.replaceChildren(ul);
}
