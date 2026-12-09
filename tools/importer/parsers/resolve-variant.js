/* eslint-disable */
// Shared catalog variant lookup for parsers that build their block name directly.
// Same resolution as the other parsers' resolveVariant: the element's catalog selector (params.targets),
// then a DOM match, then the page's single variant. `fallback` is used when the page isn't in the catalog.
import VARIANTS_MAP from './variants-map.js';

function pageKey(u) {
  try {
    const { origin, pathname } = new URL(u);
    return `${origin}${pathname.replace(/\/$/, '')}`;
  } catch (e) {
    return u;
  }
}

export function resolveBlockVariant(block, element, document, params = {}, fallback = null) {
  const page = (VARIANTS_MAP[block] || {})[pageKey(params.originalURL || '')];
  if (!page) return fallback;
  const idx = element && element.getAttribute ? element.getAttribute('data-excat-block') : null;
  const target = idx !== null && params.targets && params.targets.blocks ? params.targets.blocks[Number(idx)] : null;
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
  return values.length === 1 ? values[0] : fallback;
}

export function blockName(block, variant) {
  return variant ? `${block} (${variant})` : block;
}
