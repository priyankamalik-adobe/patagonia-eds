/* eslint-disable */
/* global WebImporter */

/**
 * Patagonia sections transformer (template: brand-landing).
 *
 * The brand-landing template lists alternative section roots for its page variants
 * (actionworks about, html-slot, article content, store details, pro landing, page wrapper).
 * Only the ones present on the page are used:
 *  - beforeTransform: resolve matched sections, order them by document position, drop
 *    sections whose element wraps another matched section (e.g. div.page-wrapper around
 *    the article content), then insert <hr> before every non-first section. Styled sections
 *    get a temporary marker on their <hr>; a styled first section gets a temporary <hr> too.
 *  - afterTransform: add a Section Metadata block (style) at the end of each marked section,
 *    remove the marker attribute, and drop the first section's temporary <hr>.
 */

const MARKER = 'data-excat-section-id';
const FIRST = 'data-excat-first-section';

function findSectionElement(root, section) {
  const selectors = Array.isArray(section.selector) ? section.selector : [section.selector];
  for (const sel of selectors) {
    if (!sel) continue;
    try {
      const el = root.querySelector(sel);
      if (el) return el;
    } catch (e) {
      // invalid selector, try next
    }
  }
  return null;
}

function resolveSections(root, sections) {
  const found = sections
    .map((section) => ({ section, el: findSectionElement(root, section) }))
    .filter((s) => s.el);
  // De-duplicate elements matched by several sections (keep first in template order).
  const unique = found.filter((s, i) => found.findIndex((o) => o.el === s.el) === i);
  // Drop wrappers that contain another matched section element.
  const leaves = unique.filter((s) => !unique.some((o) => o !== s && s.el.contains(o.el)));
  // Document order.
  leaves.sort((a, b) => {
    if (a.el === b.el) return 0;
    // eslint-disable-next-line no-bitwise
    return (a.el.compareDocumentPosition(b.el) & 4) ? -1 : 1; // 4 = DOCUMENT_POSITION_FOLLOWING
  });
  return leaves;
}

// Plain data tables in default content: the importer would read their first row as a block name
// (e.g. "$0 - $50.00" -> block "0-50-00"). Turn each into a table-size-chart block (`alt` = no header
// row). Runs after block discovery, so tables inside detected blocks are left for their parsers.
function convertContentTables(element, payload) {
  const document = element.ownerDocument || element;
  const blockEls = (payload && payload.pageBlocks ? payload.pageBlocks : []).map((b) => b.element).filter(Boolean);
  [...element.querySelectorAll('table')].forEach((table) => {
    if (blockEls.some((b) => b === table || b.contains(table))) return;
    if (table.closest('header, footer, nav')) return;
    const rows = [...table.querySelectorAll('tr')].filter((tr) => tr.closest('table') === table);
    if (!rows.length) return;
    const hasHeader = rows[0].querySelector('th') && ![...rows[0].children].some((c) => c.tagName === 'TD');
    const cells = rows.map((tr) => [...tr.children].map((c) => {
      const div = document.createElement('div');
      div.innerHTML = c.innerHTML;
      return div;
    })).filter((r) => r.length);
    if (!cells.length) return;
    const width = Math.max(...cells.map((r) => r.length));
    const padded = cells.map((r) => (r.length < width ? [...r, ...Array(width - r.length).fill('')] : r));
    const centered = table.matches('.text-center') || table.querySelector('tr.text-center, td.text-center, th.text-center');
    const opts = [hasHeader ? '' : 'alt', centered ? 'centered' : ''].filter(Boolean);
    const name = opts.length ? `table-size-chart (${opts.join(', ')})` : 'table-size-chart';
    const block = WebImporter.Blocks.createBlock(document, { name, cells: padded });
    table.replaceWith(block);
  });
}

// A section break whose section ends up with no content (its source element was chrome removed by the
// cleanup, e.g. the brand-values strip) would leave an empty section: drop that break. A trailing break
// is dropped too, since the import script appends the final one before the page metadata.
function pruneEmptySections(root) {
  const document = root.ownerDocument || root;
  const hasContent = (node) => (node.nodeType === 3 && node.textContent.trim())
    || (node.nodeType === 1 && /^(IMG|PICTURE|TABLE|IFRAME|VIDEO)$/.test(node.tagName));
  const hrs = [...root.querySelectorAll('hr')];
  hrs.forEach((hr, i) => {
    const next = hrs[i + 1];
    const walker = document.createTreeWalker(root, 5);
    walker.currentNode = hr;
    let empty = true;
    for (let n = walker.nextNode(); n && n !== next; n = walker.nextNode()) {
      if (hasContent(n)) { empty = false; break; }
    }
    if (empty && !hr.hasAttribute(MARKER)) hr.remove();
  });
}

export default function transform(hookName, element, payload) {
  if (hookName === 'beforeTransform') {
    try { convertContentTables(element, payload); } catch (e) { /* keep the source tables */ }
  }
  if (hookName === 'afterTransform') {
    try { pruneEmptySections(element); } catch (e) { /* keep the breaks */ }
  }
  const template = payload && payload.template;
  const sections = (template && Array.isArray(template.sections)) ? template.sections : [];
  if (sections.length < 2) return;
  const document = element.ownerDocument || element;

  if (hookName === 'beforeTransform') {
    const found = resolveSections(element, sections);
    for (let i = found.length - 1; i >= 0; i -= 1) {
      const { section, el } = found[i];
      const isFirst = i === 0;
      if (isFirst && !section.style) continue;
      if (!el.parentNode) continue;
      const hr = document.createElement('hr');
      if (section.style) hr.setAttribute(MARKER, section.id);
      if (isFirst) hr.setAttribute(FIRST, 'true');
      el.parentNode.insertBefore(hr, el);
    }
  }

  if (hookName === 'afterTransform') {
    for (let i = sections.length - 1; i >= 0; i -= 1) {
      const section = sections[i];
      if (!section.style) continue;
      const marker = element.querySelector(`hr[${MARKER}="${section.id}"]`);
      if (!marker) continue;

      const metadata = WebImporter.Blocks.createBlock(document, {
        name: 'Section Metadata',
        cells: { style: section.style },
      });

      // End of this section = just before the next <hr> in document order.
      const hrs = [...element.querySelectorAll('hr')];
      const next = hrs[hrs.indexOf(marker) + 1];
      if (next) next.parentNode.insertBefore(metadata, next);
      else marker.parentNode.appendChild(metadata);

      if (marker.hasAttribute(FIRST)) marker.remove();
      else marker.removeAttribute(MARKER);
    }
  }
}
