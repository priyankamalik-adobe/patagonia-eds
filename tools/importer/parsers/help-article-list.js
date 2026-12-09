/* eslint-disable */
/* global WebImporter */

import VARIANTS_MAP from './variants-map.js';

// Catalog variant classes for this block (page -> catalog selector -> class), shared across templates.
const VARIANTS = VARIANTS_MAP['help-article-list'] || {};

function pageKey(u) {
  try {
    const { origin, pathname } = new URL(u);
    return `${origin}${pathname.replace(/\/$/, '')}`;
  } catch (e) {
    return u || '';
  }
}

// Resolve the catalog variant class for this element: exact (page, selector) match first,
// then a DOM match of the page's selectors, then the page's single variant if it has only one.
function resolveVariant(element, document, params = {}) {
  const page = VARIANTS[pageKey(params.originalURL || '')];
  if (!page) return null;
  const idx = element.getAttribute ? element.getAttribute('data-excat-block') : null;
  const target = idx !== null && params.targets && params.targets.blocks
    ? params.targets.blocks[Number(idx)] : null;
  if (target && Object.prototype.hasOwnProperty.call(page, target.selector)) return page[target.selector];
  const hit = Object.entries(page).find(([sel]) => {
    try {
      const m = document.querySelector(sel);
      return m && (m === element || m.contains(element) || element.contains(m));
    } catch (e) {
      return false;
    }
  });
  if (hit) return hit[1];
  const values = [...new Set(Object.values(page))];
  return values.length === 1 ? values[0] : null;
}

function cleanText(node) {
  return (node ? node.textContent : '').replace(/\s+/g, ' ').trim();
}

function makeLink(document, a) {
  const link = document.createElement('a');
  link.href = a.getAttribute('href') || '#';
  link.textContent = cleanText(a) || a.getAttribute('data-topic-name') || a.getAttribute('aria-label') || link.href;
  return link;
}

// help-article-list rows:
//   [h1 topic heading]
//   [h2 linked article title, excerpt paragraph, meta paragraph] (one row per article)
//   [Load More] (ignored by the block; it pages client side)
//   [ul of topic links] (sidebar)
export default function parse(element, { document, params }) {
  const cells = [];

  // heading
  const headline = element.querySelector('.headlineTitle, .forceCommunityHeadline h1, h1');
  if (headline && cleanText(headline)) {
    const h1 = document.createElement('h1');
    h1.textContent = cleanText(headline);
    cells.push([[h1]]);
  }
  const headlineInfo = element.querySelector('.forceCommunityHeadline .headlineInfo, .forceCommunityHeadline .uiOutputRichText');
  if (headlineInfo && cleanText(headlineInfo)) {
    const p = document.createElement('p');
    p.textContent = cleanText(headlineInfo);
    cells.push([[p]]);
  }

  // articles
  const articleHeadings = [...element.querySelectorAll('h2.articleHeading, .articleHeading')]
    .filter((h, i, arr) => !arr.some((o) => o !== h && o.contains(h)));
  articleHeadings.forEach((heading) => {
    const item = heading.closest('div.border') || heading.parentElement.parentElement;
    const content = [];
    const h2 = document.createElement('h2');
    const a = heading.querySelector('a[href]');
    if (a) h2.append(makeLink(document, a));
    else h2.textContent = cleanText(heading);
    content.push(h2);

    [...item.children].forEach((child) => {
      if (child.contains(heading)) return;
      const text = cleanText(child);
      if (!text) return;
      const p = document.createElement('p');
      if (child.classList.contains('footer')) {
        // "1440273 Views • Apr 28, 2026"
        p.textContent = [...child.children].map((s) => cleanText(s)).filter(Boolean).join(' ');
      } else {
        const links = [...child.querySelectorAll('a[href]')];
        if (links.length) {
          // keep inline links in the excerpt
          child.childNodes.forEach((n) => {
            if (n.nodeType === 3) p.append(document.createTextNode(n.textContent.replace(/\s+/g, ' ')));
            else if (n.nodeType === 1 && n.tagName === 'A') p.append(makeLink(document, n));
            else if (n.nodeType === 1) p.append(document.createTextNode(n.textContent.replace(/\s+/g, ' ')));
          });
        } else {
          p.textContent = text;
        }
      }
      content.push(p);
    });
    cells.push([content]);
  });

  // load more button (visible text on source; the block ignores this row and renders its own)
  const more = element.querySelector('button.loadmore');
  if (more && cleanText(more)) {
    const p = document.createElement('p');
    p.textContent = cleanText(more);
    cells.push([[p]]);
  }

  // topic sidebar
  const topicLinks = [...element.querySelectorAll('.forceCommunityTopicCatalog a[href], a.topicHierarchy-top[href], .topicHierarchy-childrenList a[href]')]
    .filter((a, i, arr) => arr.indexOf(a) === i);
  if (topicLinks.length) {
    const ul = document.createElement('ul');
    topicLinks.forEach((a) => {
      const li = document.createElement('li');
      li.append(makeLink(document, a));
      ul.append(li);
    });
    cells.push([[ul]]);
  }

  const variant = resolveVariant(element, document, params);
  const name = variant ? `help-article-list (${variant})` : 'help-article-list';
  const block = WebImporter.Blocks.createBlock(document, { name, cells });
  element.replaceWith(block);
}
