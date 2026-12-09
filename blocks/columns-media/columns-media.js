import { createOptimizedPicture } from '../../scripts/aem.js';

const VIDEO_RE = /\.(mp4|webm|mov)(\?|#|$)/i;

function toVideo(link) {
  const video = document.createElement('video');
  video.src = link.href;
  video.muted = true;
  video.loop = true;
  video.autoplay = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  const poster = link.closest('div')?.querySelector('picture img');
  if (poster) video.poster = poster.src;
  return video;
}

/**
 * columns-media: a wide + narrow pair of rounded media tiles (image or looping video).
 * @param {Element} block
 */
export default function decorate(block) {
  const rows = [...block.children];
  const cols = rows[0] ? rows[0].children.length : 1;
  block.classList.add(`columns-media-${cols}-cols`);

  rows.forEach((row) => {
    row.classList.add('columns-media-row');
    [...row.children].forEach((col) => {
      col.classList.add('columns-media-tile');

      // a bare link to a video file becomes an inline looping video
      const videoLink = [...col.querySelectorAll('a')].find((a) => VIDEO_RE.test(a.href));
      if (videoLink) {
        const video = toVideo(videoLink);
        const holder = videoLink.closest('p') || videoLink;
        holder.replaceWith(video);
        col.querySelectorAll('picture').forEach((pic) => {
          const p = pic.closest('p');
          (p && p.parentElement === col && !p.textContent.trim() ? p : pic).remove();
        });
        col.classList.add('columns-media-video');
      }

      // a tile whose only extra content is one link: make the whole tile clickable
      const links = col.querySelectorAll('a');
      if (!videoLink && links.length === 1 && col.querySelector('picture')) {
        col.classList.add('columns-media-linked');
      }

      if (!col.querySelector('picture, video, iframe') && !col.textContent.trim()) {
        col.classList.add('columns-media-empty');
      }
    });
  });

  block.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '1200' }]));
  });
}
