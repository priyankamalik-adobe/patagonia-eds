/**
 * accordion-disclosure
 * Each row: [summary label, body content]. Rendered as native <details>/<summary>.
 * Options: dark, dark-light (styling hooks only).
 */
export default function decorate(block) {
  const items = [];
  [...block.children].forEach((row) => {
    const cells = [...row.children];
    if (!cells.length || !row.textContent.trim()) {
      if (!row.querySelector('picture, img, iframe')) return;
    }
    const [labelCell, ...bodyCells] = cells;
    const details = document.createElement('details');
    details.className = 'accordion-disclosure-item';

    const summary = document.createElement('summary');
    summary.className = 'accordion-disclosure-item-label';
    const labelText = document.createElement('span');
    if (labelCell) {
      // unwrap a single paragraph/heading so summary keeps inline layout
      const only = labelCell.children.length === 1 ? labelCell.firstElementChild : null;
      if (only && /^(P|H[1-6])$/.test(only.tagName)) labelText.append(...only.childNodes);
      else labelText.append(...labelCell.childNodes);
    }
    summary.append(labelText);

    const body = document.createElement('div');
    body.className = 'accordion-disclosure-item-body';
    bodyCells.forEach((cell) => body.append(...cell.childNodes));

    details.append(summary, body);
    items.push(details);
  });
  block.replaceChildren(...items);
}
