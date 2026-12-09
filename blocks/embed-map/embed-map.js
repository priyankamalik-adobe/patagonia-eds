/**
 * embed-map
 * Lazy-loads a map iframe from an authored Google Maps link (place, search, or /embed URL),
 * or from plain address text when no link is present. An authored picture is a static
 * click-to-load placeholder.
 * Options: alt (full-width, taller map).
 */
function toEmbedSrc(url) {
  const { hostname, pathname, searchParams } = url;
  const isGoogle = /(^|\.)google\.[a-z.]+$/.test(hostname) || /(^|\.)goo\.gl$/.test(hostname);
  if (!isGoogle) return url.href;
  if (pathname.startsWith('/maps/embed') || searchParams.get('output') === 'embed') return url.href;
  let query = searchParams.get('q') || searchParams.get('query') || searchParams.get('destination');
  if (!query) {
    const place = pathname.match(/\/maps\/(?:place|search)\/([^/]+)/);
    if (place) query = decodeURIComponent(place[1].replace(/\+/g, ' '));
  }
  if (!query) {
    const coords = pathname.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    if (coords) query = `${coords[1]},${coords[2]}`;
  }
  if (!query) return url.href;
  return `https://maps.google.com/maps?q=${encodeURIComponent(query)}&output=embed`;
}

function loadMap(block, frame, src) {
  if (block.classList.contains('embed-map-is-loaded')) return;
  const iframe = document.createElement('iframe');
  iframe.src = src;
  iframe.title = 'Map';
  iframe.loading = 'lazy';
  iframe.referrerPolicy = 'no-referrer-when-downgrade';
  iframe.allowFullscreen = true;
  frame.replaceChildren(iframe);
  block.classList.add('embed-map-is-loaded');
}

export default function decorate(block) {
  const link = block.querySelector('a[href]');
  let src;
  if (link) {
    try {
      src = toEmbedSrc(new URL(link.href, window.location.href));
    } catch (e) {
      src = null;
    }
  } else if (block.textContent.trim()) {
    const address = block.textContent.trim().replace(/\s+/g, ' ');
    src = `https://maps.google.com/maps?q=${encodeURIComponent(address)}&output=embed`;
  }
  if (!src) return;

  const placeholder = block.querySelector('picture');
  const frame = document.createElement('div');
  frame.className = 'embed-map-frame';
  block.replaceChildren(frame);

  if (placeholder) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'embed-map-placeholder';
    button.setAttribute('aria-label', 'Load map');
    button.append(placeholder);
    button.addEventListener('click', () => loadMap(block, frame, src));
    frame.append(button);
  } else {
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        observer.disconnect();
        loadMap(block, frame, src);
      }
    }, { rootMargin: '200px' });
    observer.observe(block);
  }
}
