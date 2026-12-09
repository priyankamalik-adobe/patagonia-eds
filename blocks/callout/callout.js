import { createOptimizedPicture } from '../../scripts/aem.js';

function isMediaCell(cell) {
  if (!cell || !cell.querySelector('picture, img')) return false;
  return !cell.querySelector('h1, h2, h3, h4, h5, h6') && !cell.textContent.trim();
}

function optimizeImages(root) {
  root.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '1200' }]));
  });
}

export default function decorate(block) {
  const cells = [...block.querySelectorAll(':scope > div > div')];
  const media = document.createElement('div');
  media.className = 'callout-media';
  const body = document.createElement('div');
  body.className = 'callout-body';

  cells.forEach((cell) => {
    if (isMediaCell(cell)) media.append(...cell.childNodes);
    else body.append(...cell.childNodes);
  });

  // small icon images inside the body (e.g. calendar badge) are kept as icons
  body.querySelectorAll('p').forEach((p) => {
    if (!p.textContent.trim() && !p.querySelector('picture, img, a')) p.remove();
    else if (p.querySelector('a') && p.textContent.trim() === [...p.querySelectorAll('a')].map((a) => a.textContent.trim()).join('')) {
      p.classList.add('callout-actions');
    }
  });

  // repeated paragraphs (e.g. a hidden source copy of a pull quote): keep the last copy
  const normalize = (el) => el.textContent.replace(/[“”"'‘’\s]/g, '').toLowerCase();
  const seen = new Map();
  body.querySelectorAll('p').forEach((p) => {
    const key = normalize(p);
    if (!key) return;
    seen.get(key)?.remove();
    seen.set(key, p);
  });

  // a paragraph that is only emphasis is a citation (pull quote attribution)
  body.querySelectorAll('p').forEach((p) => {
    const em = p.querySelector('em, i');
    if (em && !p.querySelector('a') && em.textContent.trim() === p.textContent.trim()) {
      p.classList.add('callout-citation');
    }
  });

  optimizeImages(media);

  const children = [];
  if (media.children.length) children.push(media);

  // inline-in-text: the box (up to its call to action) is floated inside the story text after it
  if (block.classList.contains('inline-in-text')) {
    const actions = body.querySelector('.callout-actions');
    const text = document.createElement('div');
    text.className = 'callout-text';
    if (actions) {
      let next = actions.nextSibling;
      while (next) {
        const node = next;
        next = node.nextSibling;
        text.append(node);
      }
    }
    const box = document.createElement('aside');
    box.className = 'callout-body';
    box.append(...body.childNodes);
    if (box.textContent.trim()) children.push(box);
    if (text.textContent.trim()) children.push(text);
  } else if (body.textContent.trim() || body.querySelector('picture, img')) {
    children.push(body);
  }
  block.classList.toggle('no-media', !media.children.length);

  // the whole callout is a link when it has media and a single link
  const links = body.querySelectorAll('a');
  if (media.children.length && links.length === 1 && !block.classList.contains('inline-in-text')) {
    block.classList.add('callout-linked');
  }

  block.replaceChildren(...children);
}
