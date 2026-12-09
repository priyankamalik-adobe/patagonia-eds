import { createOptimizedPicture } from '../../scripts/aem.js';

const VIDEO_RE = /\.(mp4|webm|mov|m3u8)(\?|#|$)/i;

function isVideoLink(a) {
  return a && VIDEO_RE.test(a.getAttribute('href') || '');
}

/**
 * A cell is "media" when it only holds a picture and/or a video link.
 */
function isMediaCell(cell) {
  if (!cell) return false;
  const hasPicture = !!cell.querySelector('picture, img, video');
  const videoLink = [...cell.querySelectorAll('a')].find(isVideoLink);
  if (!hasPicture && !videoLink) return false;
  const text = cell.textContent.replace(videoLink ? videoLink.textContent : '', '').trim();
  return !cell.querySelector('h1, h2, h3, h4, h5, h6') && text.length === 0;
}

function buildVideo(link, poster) {
  const video = document.createElement('video');
  video.muted = true;
  video.autoplay = true;
  video.loop = true;
  video.playsInline = true;
  video.setAttribute('muted', '');
  video.setAttribute('playsinline', '');
  video.setAttribute('aria-hidden', 'true');
  if (poster) video.poster = poster;
  const source = document.createElement('source');
  source.src = link.href;
  video.append(source);
  return video;
}

function optimizeImages(root) {
  root.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, true, [{ width: '2000' }]));
  });
}

let captionCount = 0;

const CAMERA_ICON = '<svg viewBox="0 0 16 24" width="16" height="24" aria-hidden="true" focusable="false">'
  + '<path fill="currentColor" d="M5.5 7 4.3 8.6H1.5A1.5 1.5 0 0 0 0 10.1v7.4A1.5 1.5 0 0 0 1.5 19h13a1.5 1.5 0 0 0 '
  + '1.5-1.5v-7.4a1.5 1.5 0 0 0-1.5-1.5h-2.8L10.5 7zM8 10.6a3.2 3.2 0 1 1 0 6.4 3.2 3.2 0 0 1 0-6.4"/></svg>';

const ELLIPSIS_ICON = '<svg viewBox="0 0 15 15" width="15" height="15" aria-hidden="true" focusable="false">'
  + '<path fill="currentColor" d="M2 6a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3m5.5 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3M13 6'
  + 'a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3"/></svg>';

/**
 * Caption disclosure: a camera (photo credit) or ellipsis (tile caption) button
 * that shows/hides the caption panel.
 */
function buildCaption(captionEls, tile = false) {
  captionCount += 1;
  const id = `hero-banner-caption-${captionCount}`;
  const panel = document.createElement('div');
  panel.className = 'hero-banner-caption';
  panel.id = id;
  panel.hidden = true;
  captionEls.forEach((el) => {
    const text = document.createElement('p');
    text.textContent = el.textContent.trim();
    panel.append(text);
  });

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'hero-banner-caption-toggle';
  toggle.setAttribute('aria-controls', id);
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-label', tile ? 'Show caption' : 'Photography caption');
  toggle.innerHTML = tile ? ELLIPSIS_ICON : CAMERA_ICON;

  const setOpen = (open) => {
    toggle.setAttribute('aria-expanded', String(open));
    panel.hidden = !open;
  };
  toggle.addEventListener('click', () => setOpen(panel.hidden));
  [toggle, panel].forEach((el) => el.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) {
      setOpen(false);
      toggle.focus();
    }
  }));
  return [panel, toggle];
}

function getLayout(block) {
  const tokens = [...block.classList];
  if (tokens.some((t) => t === 'split' || t.startsWith('split-'))) return 'split';
  if (tokens.includes('title-below')) return 'stacked';
  return 'overlay';
}

export default function decorate(block) {
  const cells = [...block.querySelectorAll(':scope > div > div')];
  const media = document.createElement('div');
  media.className = 'hero-banner-media';
  const content = document.createElement('div');
  content.className = 'hero-banner-content';

  cells.forEach((cell) => {
    if (isMediaCell(cell) && !media.children.length) {
      media.append(...cell.childNodes);
    } else {
      content.append(...cell.childNodes);
    }
  });

  // video links anywhere in media become background video
  const videoLink = [...media.querySelectorAll('a')].find(isVideoLink);
  if (videoLink) {
    const posterImg = media.querySelector('img');
    const video = buildVideo(videoLink, posterImg ? posterImg.src : '');
    const holder = videoLink.closest('p') || videoLink;
    holder.replaceWith(video);
    media.querySelectorAll('picture').forEach((p) => p.remove());
  }

  // drop empty paragraphs left behind
  [media, content].forEach((el) => el.querySelectorAll('p').forEach((p) => {
    if (!p.textContent.trim() && !p.querySelector('picture, img, video, a')) p.remove();
  }));

  // drop source <style> rules imported as text (e.g. "#id.hero { background: ... }")
  const CSS_TEXT_RE = /^[#.@][^{}]*\{[^{}]*\}(\s*[^{}]+\{[^{}]*\})*$/;
  [...content.children].forEach((el) => {
    if (!el.querySelector('picture, img, a') && CSS_TEXT_RE.test(el.textContent.trim())) el.remove();
  });

  // paragraphs holding only links become a button group
  // (bold link = primary, italic link = secondary, both = accent)
  content.querySelectorAll('p').forEach((p) => {
    const links = [...p.querySelectorAll('a')];
    const squash = (s) => s.replace(/\s+/g, '');
    if (!links.length || p.querySelector('picture, img')) return;
    if (squash(p.textContent) !== squash(links.map((a) => a.textContent).join(''))) return;
    p.classList.add('hero-banner-actions');
    links.forEach((a) => {
      const strong = a.closest('strong, b');
      const em = a.closest('em, i');
      a.classList.add('button');
      if (/youtube\.com|youtu\.be|vimeo\.com/i.test(a.href)) a.classList.add('has-play-icon');
      if (!a.matches('.primary, .secondary, .accent')) {
        if (strong && em) a.classList.add('accent');
        else if (em) a.classList.add('secondary');
        else a.classList.add('primary');
      }
      const outer = [strong, em].filter((el) => el && p.contains(el))
        .sort((x, y) => (x.contains(y) ? -1 : 1))[0];
      if (outer) outer.replaceWith(a);
    });
    [...p.childNodes].forEach((n) => { if (n.nodeType === Node.TEXT_NODE) n.remove(); });
  });

  // paragraphs that only hold an image (headline logos)
  content.querySelectorAll('p').forEach((p) => {
    if (p.querySelector('picture, img') && !p.textContent.trim()) p.classList.add('hero-banner-logo');
  });

  // a trailing all-italic paragraph is the photo caption, revealed by a toggle
  const paragraphs = [...content.querySelectorAll('p')];
  const last = paragraphs[paragraphs.length - 1];
  const lastEm = last && last.querySelector('em, i');
  const isCaption = last && lastEm && !last.querySelector('a, picture, img')
    // image-dark-4: a photo whose only text is its italic credit
    && (content.children.length > 1 || block.classList.contains('image-dark-4'))
    && lastEm.textContent.trim() === last.textContent.trim();
  const caption = isCaption ? last : null;
  if (caption) caption.remove();

  // image-blue-light marketing tile: its plain text sits behind an ellipsis caption button
  const tileCaption = block.classList.contains('image-blue-light')
    && !content.querySelector('h1, h2, h3, h4, h5, h6, a, picture, img')
    ? [...content.querySelectorAll('p')] : [];
  tileCaption.forEach((p) => p.remove());

  // first short paragraph before the heading is an eyebrow; without a heading,
  // a short lead paragraph followed by more text is an eyebrow too
  const heading = content.querySelector('h1, h2, h3, h4, h5, h6');
  const isPlain = (el) => el && el.tagName === 'P' && !el.className && !el.querySelector('a, picture, img');
  if (heading) {
    const prev = heading.previousElementSibling;
    if (isPlain(prev)) prev.classList.add('hero-banner-eyebrow');
  } else {
    const [first, second] = content.querySelectorAll('p');
    if (isPlain(first) && isPlain(second) && first.textContent.trim().length <= 40) {
      first.classList.add('hero-banner-eyebrow');
    }
  }

  const layout = getLayout(block);
  block.dataset.layout = layout;
  block.classList.toggle('no-media', !media.children.length);

  optimizeImages(media);

  const inner = document.createElement('div');
  inner.className = 'hero-banner-inner';
  if (media.children.length) inner.append(media);
  if (content.textContent.trim() || content.querySelector('picture, img')) inner.append(content);
  if (caption) inner.append(...buildCaption([caption]));
  if (tileCaption.length) inner.append(...buildCaption(tileCaption, true));
  block.replaceChildren(inner);
}
