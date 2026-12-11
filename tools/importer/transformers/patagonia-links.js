/* eslint-disable */
/* global WebImporter */

/**
 * Keep links to migrated pages on the Edge Delivery site (afterTransform, pages and fragments).
 * A www.patagonia.com link (or a site-relative one) whose page was migrated becomes the page's EDS
 * path: no trailing slash or .html, lower-case, underscores as hyphens (the importer's page-path rule).
 * Links to pages that were not migrated (products, shop, account…) point at www.patagonia.com, so
 * they keep working instead of showing "page not found". Query strings and #anchors are kept.
 */
import { MIGRATED_PAGES, REDIRECT_SOURCES } from './migrated-pages.js';

const HOST = 'www.patagonia.com';

function edsPath(path) {
  const p = path.replace(/\/+$/, '') || '/';
  return p.replace(/\.html?$/i, '').toLowerCase().replace(/_/g, '-');
}

function isMigrated(path) {
  if (path === '' || path === '/') return true;
  const p = edsPath(path);
  return MIGRATED_PAGES.has(p) || REDIRECT_SOURCES.has(p) || REDIRECT_SOURCES.has(path);
}

function rewrite(href) {
  if (!href || href.startsWith('#') || href.startsWith('//')) return null;
  let url;
  const relative = href.startsWith('/');
  try {
    url = new URL(href, `https://${HOST}`);
  } catch (e) {
    return null;
  }
  if (url.hostname !== HOST && !relative) return null;
  if (url.pathname.startsWith('/on/demandware')) return relative ? `https://${HOST}${href}` : null;
  const tail = `${url.search}${url.hash}`;
  if (isMigrated(url.pathname)) {
    return `${url.pathname === '/' ? '/' : edsPath(url.pathname)}${tail}`;
  }
  return relative ? `https://${HOST}${url.pathname}${tail}` : null;
}

export default function transform(hookName, element, payload) {
  if (hookName !== 'afterTransform') return;
  element.querySelectorAll('a[href]').forEach((a) => {
    const next = rewrite(a.getAttribute('href'));
    if (next && next !== a.getAttribute('href')) a.setAttribute('href', next);
  });
}
