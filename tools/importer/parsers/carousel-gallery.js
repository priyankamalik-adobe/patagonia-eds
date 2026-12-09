/* eslint-disable */
/* global WebImporter */
import { resolveBlockVariant, blockName } from './resolve-variant.js';

// carousel-gallery (Carousel convention): 2 columns, one row per slide.
//   cell 1: image only; cell 2: caption/credit text (empty when the slide has none).
// Source: Patagonia Stories swiper gallery
//   .image-gallery__images > .swiper-wrapper > figure.image-gallery__slide
//     > .image-gallery__slide__img-wrapper img  +  figcaption.post__caption p

function largestFromSrcset(srcset) {
  if (!srcset) return '';
  let best = '';
  let bestW = -1;
  srcset.split(/,\s+(?=\S)/).forEach((part) => {
    const [url, size] = part.trim().split(/\s+/);
    const w = parseInt(size, 10) || 0;
    if (url && w >= bestW) { best = url; bestW = w; }
  });
  return best;
}

function imageSrc(img) {
  const src = largestFromSrcset(img.getAttribute('data-srcset') || img.getAttribute('srcset'))
    || img.getAttribute('data-src') || img.getAttribute('src') || '';
  return src.startsWith('data:') ? (img.getAttribute('data-src') || '') : src;
}

function cleanAlt(alt) {
  // WordPress titles used as alt can carry literal markup (e.g. "<i>¡Échale ganas!</i>")
  const a = (alt || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  return a === 'null' || a === 'undefined' ? '' : a;
}

function buildImage(document, slide) {
  // skip the low-res blur-up placeholder that sits next to the real image
  const img = [...slide.querySelectorAll('img')].find((i) => !/ls-blur-up-img/.test(i.className || '')
    && i.getAttribute('aria-hidden') !== 'true') || slide.querySelector('img');
  if (!img) return null;
  const src = imageSrc(img);
  if (!src) return null;
  const out = document.createElement('img');
  out.src = src;
  out.alt = cleanAlt(img.getAttribute('alt'));
  return out;
}

function buildCaption(document, slide) {
  const cap = slide.querySelector('figcaption, .post__caption');
  if (!cap) return null;
  const parts = [];
  const paras = [...cap.querySelectorAll('p')].filter((p) => p.textContent.trim());
  if (paras.length) {
    paras.forEach((p) => {
      const np = document.createElement('p');
      np.innerHTML = p.innerHTML.trim();
      parts.push(np);
    });
  } else {
    const text = cap.textContent.replace(/\s+/g, ' ').trim();
    if (text) {
      const np = document.createElement('p');
      np.textContent = text;
      parts.push(np);
    }
  }
  return parts.length ? parts : null;
}

export default function parse(element, { document, params }) {
  let slides = [...element.querySelectorAll('.image-gallery__slide, .swiper-slide')]
    .filter((s) => !s.classList.contains('swiper-slide-duplicate'));
  // a slide can match both selectors; also drop nested matches
  slides = slides.filter((s) => !slides.some((o) => o !== s && o.contains(s)));
  if (!slides.length) slides = [...element.querySelectorAll('figure')];

  // swiper loop mode clones slides; keep one per data-swiper-slide-index
  const seen = new Set();
  const cells = [];
  slides.forEach((slide) => {
    const idx = slide.getAttribute('data-swiper-slide-index');
    if (idx !== null) {
      if (seen.has(idx)) return;
      seen.add(idx);
    }
    const image = buildImage(document, slide);
    if (!image) return;
    cells.push([image, buildCaption(document, slide) || '']);
  });

  if (!cells.length) {
    element.remove();
    return;
  }

  const block = WebImporter.Blocks.createBlock(document, {
    name: blockName('carousel-gallery', resolveBlockVariant('carousel-gallery', element, document, params, null)),
    cells,
  });
  element.replaceWith(block);
}
