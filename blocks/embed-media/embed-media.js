/**
 * embed-media
 * Lazy-loads a YouTube, Vimeo, SoundCloud or generic iframe from the authored link.
 * Any other authored content (text, credits) is kept as a caption below the media.
 * An authored picture becomes a click-to-play placeholder.
 * Options: dark — when its link is not a media/player URL (help-center "Featured Topics"),
 * nothing is embedded: the link is consumed and the rest renders as a tile list caption.
 */
const MEDIA_HOSTS = /(youtube\.com|youtu\.be|vimeo\.com|soundcloud\.com|spotify\.com|player\.|\/embed)/i;

function youtubeSrc(url, autoplay) {
  let vid = url.searchParams.get('v');
  if (url.hostname.includes('youtu.be')) [, vid] = url.pathname.split('/');
  if (!vid) {
    const m = url.pathname.match(/\/(?:embed|shorts|live)\/([^/?]+)/);
    if (m) [, vid] = m;
  }
  if (!vid) return url.href;
  const params = new URLSearchParams({ rel: '0' });
  if (autoplay) {
    params.set('autoplay', '1');
    params.set('mute', '1');
  }
  return `https://www.youtube.com/embed/${encodeURIComponent(vid)}?${params}`;
}

function vimeoSrc(url, autoplay) {
  if (url.hostname.startsWith('player.')) return url.href;
  const id = url.pathname.split('/').filter(Boolean).find((p) => /^\d+$/.test(p));
  if (!id) return url.href;
  return `https://player.vimeo.com/video/${id}${autoplay ? '?autoplay=1&muted=1' : ''}`;
}

function getEmbed(url, autoplay) {
  const host = url.hostname;
  if (host.includes('youtube') || host.includes('youtu.be')) {
    return { type: 'youtube', src: youtubeSrc(url, autoplay), title: 'YouTube video' };
  }
  if (host.includes('vimeo')) return { type: 'vimeo', src: vimeoSrc(url, autoplay), title: 'Vimeo video' };
  if (host.includes('soundcloud')) {
    const src = host.startsWith('w.') ? url.href
      : `https://w.soundcloud.com/player/?url=${encodeURIComponent(url.href)}&visual=true`;
    return { type: 'soundcloud', src, title: 'SoundCloud audio' };
  }
  return { type: 'generic', src: url.href, title: `Content from ${host}` };
}

function loadEmbed(block, frame, url, autoplay) {
  if (block.classList.contains('embed-media-is-loaded')) return;
  const { type, src, title } = getEmbed(url, autoplay);
  const iframe = document.createElement('iframe');
  iframe.src = src;
  iframe.title = title;
  iframe.loading = 'lazy';
  iframe.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media; clipboard-write';
  iframe.allowFullscreen = true;
  frame.replaceChildren(iframe);
  block.classList.add('embed-media-is-loaded', `embed-media-${type}`);
}

export default function decorate(block) {
  const links = [...block.querySelectorAll('a[href]')];
  const mediaLink = links.find((a) => MEDIA_HOSTS.test(a.href)) || links[0];
  if (!mediaLink) return;
  let url;
  try {
    url = new URL(mediaLink.href, window.location.href);
  } catch (e) {
    return;
  }
  const placeholder = block.querySelector('picture');

  // remove the media link (and its wrapper when it holds nothing else); keep the rest as caption
  const linkWrapper = mediaLink.closest('p, li') || mediaLink;
  if (linkWrapper.textContent.trim() === mediaLink.textContent.trim()) linkWrapper.remove();
  else mediaLink.remove();
  if (placeholder) (placeholder.closest('p') || placeholder).remove();

  const caption = document.createElement('div');
  caption.className = 'embed-media-caption';
  [...block.querySelectorAll(':scope > div > div')].forEach((cell) => caption.append(...cell.childNodes));

  const { type } = getEmbed(url, false);
  if (type === 'generic' && block.classList.contains('dark') && !MEDIA_HOSTS.test(url.href)) {
    block.replaceChildren(caption);
    return;
  }

  const frame = document.createElement('div');
  frame.className = 'embed-media-frame';
  if (type === 'soundcloud') frame.classList.add('embed-media-frame-audio');
  if (type === 'generic') frame.classList.add('embed-media-frame-generic');

  block.replaceChildren(frame);
  if (caption.textContent.trim()) block.append(caption);

  if (placeholder) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'embed-media-placeholder';
    button.setAttribute('aria-label', 'Play');
    button.append(placeholder);
    button.addEventListener('click', () => loadEmbed(block, frame, url, true));
    frame.append(button);
  } else {
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        observer.disconnect();
        loadEmbed(block, frame, url, false);
      }
    }, { rootMargin: '200px' });
    observer.observe(block);
  }
}
