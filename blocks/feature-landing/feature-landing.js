import { createOptimizedPicture } from '../../scripts/aem.js';
import { loadFragment } from '../fragment/fragment.js';

const VIDEO_RE = /\.(mp4|webm|mov)(\?|#|$)/i;

function isMediaCell(cell) {
  if (!cell) return false;
  const videoLink = [...cell.querySelectorAll('a')].find((a) => VIDEO_RE.test(a.getAttribute('href') || ''));
  if (!cell.querySelector('picture, img, video') && !videoLink) return false;
  const text = cell.textContent.replace(videoLink ? videoLink.textContent : '', '').trim();
  return !cell.querySelector('h1, h2, h3, h4, h5, h6') && !text;
}

function videoFromLinks(root) {
  root.querySelectorAll('a').forEach((a) => {
    if (!VIDEO_RE.test(a.getAttribute('href') || '')) return;
    const video = document.createElement('video');
    video.muted = true;
    video.autoplay = true;
    video.loop = true;
    video.playsInline = true;
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    const img = root.querySelector('img');
    if (img) video.poster = img.src;
    const source = document.createElement('source');
    source.src = a.href;
    video.append(source);
    (a.closest('p') || a).replaceWith(video);
    root.querySelectorAll('picture').forEach((p) => p.remove());
  });
}

function optimizeImages(root) {
  root.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '1200' }]));
  });
}

function markActions(root) {
  root.querySelectorAll('p').forEach((p) => {
    const links = [...p.querySelectorAll('a')];
    if (links.length && p.textContent.trim() === links.map((a) => a.textContent.trim()).join('')) {
      p.classList.add('feature-landing-actions');
    }
  });
}

/** A row with one cell holding only a same-site link is a fragment reference. */
function fragmentPath(row) {
  const cells = [...row.children];
  if (cells.length !== 1) return null;
  const links = cells[0].querySelectorAll('a');
  if (links.length !== 1) return null;
  if (cells[0].textContent.trim() !== links[0].textContent.trim()) return null;
  const url = new URL(links[0].href, window.location.href);
  if (url.origin !== window.location.origin) return null;
  if (!url.pathname.includes('/fragments/')) return null;
  return url.pathname.replace(/\.(plain\.)?html$/, '');
}

function buildSection(row, kind) {
  const section = document.createElement('div');
  section.className = `feature-landing-${kind}`;
  const media = document.createElement('div');
  media.className = 'feature-landing-media';
  const content = document.createElement('div');
  content.className = 'feature-landing-content';
  [...row.children].forEach((cell) => {
    if (isMediaCell(cell) && !media.children.length) media.append(...cell.childNodes);
    else content.append(...cell.childNodes);
  });
  videoFromLinks(media);
  optimizeImages(media);
  optimizeImages(content);
  markActions(content);
  if (media.children.length) section.append(media);
  if (content.textContent.trim() || content.querySelector('picture, img')) section.append(content);
  if (!media.children.length) section.classList.add('no-media');
  // Mark paragraphs that follow an h2 / h4 so CSS needn't use sibling combinators (the DA editor
  // wraps each paragraph and heading separately, which breaks "h2 ~ p").
  const seen = new Set();
  [...content.children].forEach((el) => {
    if (el.tagName === 'H2' || el.tagName === 'H4') seen.add(el.tagName.toLowerCase());
    else if (el.tagName === 'P') seen.forEach((h) => el.classList.add(`feature-landing-after-${h}`));
  });
  return section;
}

export default async function decorate(block) {
  const rows = [...block.children];
  const out = [];
  const fragments = [];
  rows.forEach((row, i) => {
    const path = fragmentPath(row);
    if (path) {
      const holder = document.createElement('div');
      holder.className = 'feature-landing-fragment';
      out.push(holder);
      fragments.push(loadFragment(path).then((frag) => {
        if (frag) holder.append(...frag.childNodes);
      }));
      return;
    }
    const section = buildSection(row, i === 0 ? 'intro' : 'feature');
    if (i > 0) section.classList.add(i % 2 === 0 ? 'media-end' : 'media-start');
    out.push(section);
  });
  block.replaceChildren(...out);
  await Promise.all(fragments);
}
