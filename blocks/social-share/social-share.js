const NETWORKS = [
  { id: 'facebook', match: /facebook/i, share: (u) => `https://www.facebook.com/sharer/sharer.php?u=${u}` },
  { id: 'pinterest', match: /pinterest/i, share: (u, t) => `https://pinterest.com/pin/create/button/?url=${u}&description=${t}` },
  { id: 'twitter', match: /twitter|x\.com|^x$/i, share: (u, t) => `https://twitter.com/intent/tweet?url=${u}&text=${t}` },
  { id: 'linkedin', match: /linkedin/i, share: (u) => `https://www.linkedin.com/sharing/share-offsite/?url=${u}` },
  { id: 'email', match: /^mailto:|e-?mail/i, share: (u, t) => `mailto:?subject=${t}&body=${u}` },
  { id: 'instagram', match: /instagram/i },
  { id: 'spotify', match: /spotify/i },
  { id: 'apple-podcasts', match: /podcasts\.apple|apple podcast/i },
  { id: 'youtube', match: /youtube|youtu\.be/i },
  { id: 'website', match: /^(web\s?site|homepage|blog)$/i },
  { id: 'copy', match: /copy|link$/i },
  { id: 'print', match: /print/i },
];

const svg = (body, viewBox = '0 0 24 24') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" aria-hidden="true" focusable="false">${body}</svg>`;

const ICONS = {
  facebook: svg('<path d="M14 8h3V4h-3c-2.76 0-5 2.24-5 5v2H6v4h3v9h4v-9h3l1-4h-4V9c0-.55.45-1 1-1z"/>', '-0.5 2 24 24'),
  pinterest: svg('<path d="M204 6.5C101.4 6.5 0 74.9 0 185.6 0 256 39.6 296 63.6 296c9.9 0 15.6-27.6 15.6-35.4 0-9.3-23.7-29.1-23.7-67.8 0-80.4 61.2-137.4 140.4-137.4 68.1 0 118.5 38.7 118.5 109.8 0 53.1-21.3 152.7-90.3 152.7-24.9 0-46.2-18-46.2-43.8 0-37.8 26.4-74.4 26.4-113.4 0-66.2-93.9-54.2-93.9 25.8 0 16.8 2.1 35.4 9.6 50.7-13.8 59.4-42 147.9-42 209.1 0 18.9 2.7 37.5 4.5 56.4 3.4 3.8 1.7 3.4 6.9 1.5 50.4-69 48.6-82.5 71.4-172.8 12.3 23.4 44.1 36 69.3 36 106.2 0 153.9-103.5 153.9-196.8C384 71.3 298.2 6.5 204 6.5z"/>', '-64 0 512 512'),
  twitter: svg('<path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932zM17.61 20.644h2.039L6.486 3.24H4.298z"/>', '-2 -2 28 28'),
  linkedin: svg('<path d="M4.98 3.5C4.98 4.88 3.87 6 2.5 6S0 4.88 0 3.5 1.12 1 2.5 1s2.48 1.12 2.48 2.5zM.22 8h4.56v14H.22V8zm7.4 0h4.37v1.92h.06c.61-1.15 2.1-2.36 4.32-2.36 4.62 0 5.47 3.04 5.47 7v7.44h-4.56v-6.6c0-1.57-.03-3.6-2.2-3.6-2.2 0-2.53 1.72-2.53 3.49V22H7.62V8z"/>', '-3 -2.5 28 28'),
  email: svg('<path d="M2 5.5h20v13H2z"/><path class="knockout" d="M2.5 6l9.5 7.5L21.5 6M2.5 18l7-6.5M21.5 18l-7-6.5"/>'),
  copy: svg('<path d="M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z" transform="rotate(-45 12 12)"/>'),
  print: svg('<path d="M19 8H5c-1.66 0-3 1.34-3 3v6h4v4h12v-4h4v-6c0-1.66-1.34-3-3-3zm-3 11H8v-5h8v5zm3-7c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm-1-9H6v4h12V3z"/>'),
  instagram: svg('<path class="outline" d="M7 2.75h10A4.25 4.25 0 0 1 21.25 7v10A4.25 4.25 0 0 1 17 21.25H7A4.25 4.25 0 0 1 2.75 17V7A4.25 4.25 0 0 1 7 2.75z"/><circle class="outline" cx="12" cy="12" r="4.25"/><circle cx="17.4" cy="6.6" r="1.2"/>'),
  youtube: svg('<path d="M22.5 7.2a2.8 2.8 0 0 0-2-2C18.8 4.8 12 4.8 12 4.8s-6.8 0-8.5.4a2.8 2.8 0 0 0-2 2C1.1 8.9 1.1 12 1.1 12s0 3.1.4 4.8a2.8 2.8 0 0 0 2 2c1.7.4 8.5.4 8.5.4s6.8 0 8.5-.4a2.8 2.8 0 0 0 2-2c.4-1.7.4-4.8.4-4.8s0-3.1-.4-4.8z"/><path class="knockout-fill" d="M9.8 15.3V8.7l5.7 3.3z"/>'),
  spotify: svg('<circle cx="12" cy="12" r="11"/><path class="knockout" d="M6.2 8.9c3.9-1.2 8.3-.8 11.6 1.1M6.8 12.3c3.3-1 6.9-.6 9.8 1M7.5 15.5c2.7-.7 5.4-.5 7.7.8"/>'),
  // source icon--arrow-expand: diagonal arrow for personal sites
  website: svg('<path class="outline" d="M7.5 16.5 16.5 7.5M9.5 7.5h7v7"/>'),
  'apple-podcasts': svg('<circle cx="12" cy="9.8" r="2.4"/><path d="M10.4 13.6h3.2l-.7 7.6h-1.8z"/><path class="outline" d="M6.4 16.6a7.6 7.6 0 1 1 11.2 0M8.7 14.4a4.6 4.6 0 1 1 6.6 0"/>'),
};

const CHECK_ICON = svg('<path d="M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/>');

function detect(text, href) {
  // the label wins: share URLs carry other networks in their query (e.g. utm_source=pinterest)
  let host = '';
  try {
    host = href && !href.startsWith('mailto:') ? new URL(href, window.location.href).hostname : '';
  } catch (e) {
    host = '';
  }
  const by = (value) => value && NETWORKS.find((n) => n.match.test(value));
  return by(text) || by(host) || (href && href.startsWith('mailto:') ? NETWORKS.find((n) => n.id === 'email') : by(href));
}

function isShareIntent(href) {
  return /sharer|share|intent\/tweet|pin\/create|^mailto:\?/i.test(href || '');
}

function buildItem(source) {
  const link = source.tagName === 'A' ? source : source.querySelector('a');
  const text = (link || source).textContent.trim();
  const href = link ? link.getAttribute('href') : '';
  const network = detect(text, href);
  const label = text || (network ? network.id : 'Share');
  const pageUrl = encodeURIComponent(window.location.href);
  const pageTitle = encodeURIComponent(document.title);

  let el;
  if (network && (network.id === 'copy' || network.id === 'print') && (!href || href === '#')) {
    el = document.createElement('button');
    el.type = 'button';
    el.addEventListener('click', () => {
      if (network.id === 'print') {
        window.print();
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(window.location.href).then(() => {
          el.dataset.copied = 'true';
          setTimeout(() => { delete el.dataset.copied; }, 2000);
        });
      }
    });
  } else {
    el = document.createElement('a');
    // share-intent links (or label-only items) target the current page
    if (network && network.share && (!href || href === '#' || isShareIntent(href))) {
      el.href = network.share(pageUrl, pageTitle);
    } else {
      el.href = href || '#';
    }
    if (!el.href.startsWith('mailto:')) {
      el.target = '_blank';
      el.rel = 'noopener noreferrer';
    }
  }

  el.className = 'social-share-link';
  if (network) el.dataset.network = network.id;
  el.setAttribute('aria-label', label);
  el.title = label;

  // keep an authored icon if present, else render the label
  const icon = (link || source).querySelector('.icon, picture, img, svg');
  if (icon) {
    el.append(icon);
    el.classList.add('has-icon');
  } else if (network && ICONS[network.id]) {
    const iconWrap = document.createElement('span');
    iconWrap.className = `icon icon-social-${network.id}`;
    iconWrap.innerHTML = ICONS[network.id];
    if (network.id === 'copy') {
      iconWrap.insertAdjacentHTML('beforeend', CHECK_ICON);
      iconWrap.lastElementChild.classList.add('social-share-copied');
    }
    el.append(iconWrap);
    el.classList.add('has-icon');
  }
  const span = document.createElement('span');
  span.className = 'social-share-label';
  span.textContent = label;
  el.append(span);

  const li = document.createElement('li');
  li.append(el);
  return li;
}

export default function decorate(block) {
  const ul = document.createElement('ul');
  ul.className = 'social-share-list';

  [...block.children].forEach((row) => {
    [...row.children].forEach((cell) => {
      const listItems = cell.querySelectorAll('li');
      const links = cell.querySelectorAll('a');
      if (listItems.length) {
        listItems.forEach((li) => ul.append(buildItem(li)));
      } else if (links.length) {
        links.forEach((a) => ul.append(buildItem(a)));
      } else if (cell.textContent.trim()) {
        cell.textContent.split(/[,\n]/).map((t) => t.trim()).filter(Boolean).forEach((t) => {
          const span = document.createElement('span');
          span.textContent = t;
          ul.append(buildItem(span));
        });
      }
    });
  });

  block.replaceChildren(ul);
}
