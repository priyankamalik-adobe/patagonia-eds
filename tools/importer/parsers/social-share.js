/* eslint-disable */
/* global WebImporter */
import { resolveBlockVariant, blockName } from './resolve-variant.js';

// social-share: one row, one cell containing a list of links.
// Instance shapes (repeating unit differs, handled by fallback selectors):
//   share row:   section.social-share > div.container > ul.social-share-list > li.social-share-item
//                  > a.social-icon--{network} | button (print)
//   podcast row: ul.podcast-listen-on-list > li.podcast-listen-on-item > a (Spotify / Apple Podcasts ...)
//   fallback:    any li, else bare a/button
// The element may wrap the list in a container div or be the list itself (direct-child count varies),
// so items are collected by descendant query, never by child position.
// Real hrefs are kept; JS-only items (javascript:, '#', <button>) get the standard share URL for the
// network built from the page URL (params.originalURL), or stay as plain label text (copy link / print /
// unknown network), which the block turns into buttons.

const ITEM_SELECTORS = ['li.social-share-item', 'li.podcast-listen-on-item', 'li'];

const NETWORKS = [
  { id: 'facebook', label: 'Share on Facebook', match: /facebook/i, share: (u) => `https://www.facebook.com/sharer/sharer.php?u=${u}` },
  { id: 'pinterest', label: 'Share on Pinterest', match: /pinterest/i, share: (u, t) => `https://pinterest.com/pin/create/button/?url=${u}&description=${t}` },
  { id: 'twitter', label: 'Share on Twitter', match: /twitter|x\.com|--x\b|\bon x\b/i, share: (u, t) => `https://twitter.com/intent/tweet?url=${u}&text=${t}` },
  { id: 'linkedin', label: 'Share on LinkedIn', match: /linkedin/i, share: (u) => `https://www.linkedin.com/sharing/share-offsite/?url=${u}` },
  { id: 'email', label: 'Share on Email', match: /mailto:|e-?mail/i, share: (u, t) => `mailto:?subject=${t}&body=${u}` },
  { id: 'spotify', label: 'Listen on Spotify', match: /spotify/i },
  { id: 'apple-podcasts', label: 'Listen on Apple Podcasts', match: /podcasts\.apple|apple-podcast|apple podcast/i },
  { id: 'youtube', label: 'YouTube', match: /youtube|youtu\.be/i },
  { id: 'instagram', label: 'Instagram', match: /instagram/i },
  { id: 'copy', label: 'Copy link', match: /copy/i },
  { id: 'print', label: 'Print', match: /print/i },
];

function cleanText(node) {
  return (node ? node.textContent : '').replace(/\s+/g, ' ').trim();
}

function isJsOnly(href) {
  return !href || href === '#' || /^javascript:/i.test(href);
}

function detect(el, href) {
  const iconClasses = [...el.querySelectorAll('[class]')].map((n) => n.getAttribute('class')).join(' ');
  const hay = [href || '', el.getAttribute('class') || '', iconClasses, el.getAttribute('aria-label') || '', cleanText(el)].join(' ');
  return NETWORKS.find((n) => n.match.test(hay)) || null;
}

function pageUrl(params, document) {
  let u = (params && params.originalURL) || '';
  if (!u) {
    try { u = document.location.href; } catch (e) { u = ''; }
  }
  try {
    const url = new URL(u);
    url.hash = '';
    return url.toString();
  } catch (e) {
    return u;
  }
}

function pageTitle(document) {
  return cleanText(document.querySelector('h1')) || (document.title || '').trim();
}

function buildItem(document, source, page, title) {
  const link = source.matches('a, button') ? source : source.querySelector('a, button');
  if (!link) return null;
  const href = link.tagName === 'A' ? (link.getAttribute('href') || '').trim() : '';
  const network = detect(link, href);
  let label = cleanText(link.querySelector('.visually-hidden, .sr-only'))
    || (link.getAttribute('aria-label') || '').trim() || cleanText(link);
  // untranslated i18n keys (e.g. "common.blog.listenon") are not real labels
  if (!label || /^[\w-]+(\.[\w-]+)+$/.test(label)) label = network ? network.label : '';
  if (!label) return null;

  const li = document.createElement('li');
  if (!isJsOnly(href)) {
    const a = document.createElement('a');
    a.href = href;
    a.textContent = label;
    li.append(a);
  } else if (network && network.share && page) {
    const a = document.createElement('a');
    a.href = network.share(encodeURIComponent(page), encodeURIComponent(title));
    a.textContent = label;
    li.append(a);
  } else {
    li.textContent = network ? network.label : label;
  }
  return li;
}

function collectItems(element) {
  for (const sel of ITEM_SELECTORS) {
    let items = [...element.querySelectorAll(sel)];
    if (element.matches && element.matches(sel)) items.unshift(element);
    items = items.filter((s) => !items.some((o) => o !== s && o.contains(s)));
    if (items.length) return items;
  }
  return [...element.querySelectorAll('a, button')];
}

export default function parse(element, { document, params }) {
  const page = pageUrl(params, document);
  const title = pageTitle(document);
  const ul = document.createElement('ul');
  collectItems(element).forEach((s) => {
    const li = buildItem(document, s, page, title);
    if (li) ul.append(li);
  });

  if (!ul.children.length) {
    element.remove();
    return;
  }

  const cells = [[ul]];
  const block = WebImporter.Blocks.createBlock(document, {
    name: blockName('social-share', resolveBlockVariant('social-share', element, document, params, null)),
    cells,
  });
  element.replaceWith(block);
}
