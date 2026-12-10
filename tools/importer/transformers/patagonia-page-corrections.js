/* eslint-disable */
/* global WebImporter */
// Persisted content edits (excat-persist-content-edit). Page corrections run on the page body for
// their URL; fragment corrections run on a fragment the import splits out, whichever page writes it.
// Keep `export default` the only export: the transformer save hook loads this file as a classic script.

// The 139KB "unnamed-file-1.svg" title art fails EDS preview (SVGs over 40KB are rejected).
const OVERSIZED_SVG = 'img[src$="/2022/03/unnamed-file-1.svg"]';
// Related-story card logo: drop the image and the paragraph/picture left empty around it.
const removeOversizedSvg = (main) => main.querySelectorAll(OVERSIZED_SVG).forEach((img) => {
  const holder = img.closest('p') || img.closest('picture') || img;
  const p = img.closest('p');
  if (p && !p.textContent.trim() && p.querySelectorAll('img').length === 1) p.remove();
  else holder.remove();
});
// Page title drawn as that SVG: keep the heading as text (the image's alt).
const svgTitleToText = (main) => main.querySelectorAll('h1').forEach((h) => {
  const img = h.querySelector(OVERSIZED_SVG);
  if (img && !h.textContent.trim()) h.textContent = (img.getAttribute('alt') || '').trim();
});

const CORRECTIONS = {
  'https://www.patagonia.com/stories/sports/climbing/becoming-a-boulderer/story-33470.html': [removeOversizedSvg],
  'https://www.patagonia.com/stories/sports/climbing/bouldering-excu/story-20805.html': [removeOversizedSvg],
  'https://www.patagonia.com/stories/sports/climbing/connecting-wall/video-118304.html': [svgTitleToText, removeOversizedSvg],
};

const FRAGMENT_CORRECTIONS = {
  // '<fragment document path, e.g. fragments/authors/jane-doe>': [(fragment, document) => { ... }],
};

const pageKey = (u) => {
  try { const { origin, pathname } = new URL(u); return `${origin}${pathname.replace(/\/$/, '')}`; }
  catch { return u; }
};

// The fragment's document path as the import saves it: no `.`, empty or trailing segments.
const fragmentKey = (p) => String(p).replace(/\\/g, '/').replace(/\.plain\.html$/, '').split('/')
  .reduce((parts, part) => {
    if (part === '..') parts.pop();
    else if (part && part !== '.') parts.push(part);
    return parts;
  }, [])
  .join('/');

function applyCorrections(element, payload, pageCorrections, fragmentCorrections) {
  const { document, params } = payload || {};
  if (!document || !params) return;
  if (element === document.body) {
    if (!params.originalURL) return;
    (pageCorrections[pageKey(params.originalURL)] || []).forEach((fix) => fix(element, document));
    return;
  }
  const fragment = (params.fragments || []).find((f) => f.element === element);
  if (!fragment || typeof fragment.path !== 'string') return;
  (fragmentCorrections[fragmentKey(fragment.path)] || []).forEach((fix) => fix(element, document));
}

export default function transform(hookName, element, payload) {
  if (hookName !== 'afterTransform') return;
  applyCorrections(element, payload, CORRECTIONS, FRAGMENT_CORRECTIONS);
}
