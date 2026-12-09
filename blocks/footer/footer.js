/*
 * Footer block.
 * All copy, links and images come from the footer fragment (content/footer.plain.html).
 * The fragment is flat: one top-level <div> per band/column. Layout rules (generic):
 *  - first section with 2+ images  -> value band (a new item starts at each image paragraph)
 *  - last section                  -> bottom bar (text, locale trigger = paragraph with image
 *                                     and no link; anything from the first heading on is the
 *                                     locale picker: placeholders in <em>, nested list
 *                                     region > country (current one in <strong>) > language link)
 *  - remaining sections            -> sitemap columns, split into groups at each <h2>
 * Inside a column group:
 *  - <p><em>label</em><br>placeholder</p> + <p><strong>button</strong></p> -> inline e-mail form;
 *    <em>-only paragraphs after the button are the validation messages (invalid, general);
 *    an <h3> starts the success state shown after a valid submit
 *  - consecutive <p><em><a></a></em></p>  -> outlined pill buttons
 *  - <a href="#name">                     -> button that dispatches "consent.open-preferences"
 *                                            (#consent-*) or "footer:action" on window
 */

const text = (node) => (node ? node.textContent.replace(/\s+/g, ' ').trim() : '');

/**
 * Fetches the footer fragment. Metadata-independent dual fetch:
 * /content/footer.plain.html (local aem up) first, then /footer.plain.html (DA/EDS).
 * @returns {Promise<Element[]|null>} top-level section divs
 */
async function fetchFooterFragment() {
  let resp = await fetch('/content/footer.plain.html');
  if (!resp.ok) resp = await fetch('/footer.plain.html');
  if (!resp.ok) return null;
  const html = await resp.text();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const base = resp.url || window.location.href;
  doc.querySelectorAll('img[src]').forEach((img) => {
    const src = img.getAttribute('src');
    if (!/^([a-z]+:|\/|#)/i.test(src)) img.setAttribute('src', new URL(src, base).pathname);
    img.setAttribute('loading', 'lazy');
    img.setAttribute('decoding', 'async');
  });
  return [...doc.body.children].filter((c) => c.tagName === 'DIV');
}

/** Opens links to other hosts and files in a new tab (source behaviour). */
function decorateLinks(root) {
  root.querySelectorAll('a[href]').forEach((a) => {
    const href = a.getAttribute('href');
    if (/^(tel|mailto):|^#/.test(href)) return;
    const url = new URL(href, window.location.href);
    const isFile = /\.(pdf|zip|docx?)$/i.test(url.pathname);
    if (url.origin !== window.location.origin || isFile) {
      a.target = '_blank';
      a.rel = 'noopener';
    }
  });
}

/** Turns in-page action links (#name) into buttons that notify the page. */
function decorateActionLinks(root) {
  root.querySelectorAll('a[href^="#"]').forEach((a) => {
    const name = a.getAttribute('href').slice(1);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'footer-action';
    button.textContent = text(a);
    button.addEventListener('click', () => {
      const type = name.startsWith('consent') ? 'consent.open-preferences' : 'footer:action';
      window.dispatchEvent(new CustomEvent(type, { detail: { action: name, source: 'footer' } }));
    });
    a.replaceWith(button);
  });
}

/** Groups consecutive pill paragraphs (<p><em><a/></em></p>) into a pill cloud. */
function decoratePills(group) {
  let cloud = null;
  [...group.children].forEach((el) => {
    const link = el.tagName === 'P' && el.children.length === 1 && el.firstElementChild.tagName === 'EM'
      && el.firstElementChild.children.length === 1 && el.firstElementChild.firstElementChild.tagName === 'A'
      && text(el) === text(el.firstElementChild) ? el.firstElementChild.firstElementChild : null;
    if (!link) {
      cloud = null;
      return;
    }
    if (!cloud) {
      cloud = document.createElement('div');
      cloud.className = 'footer-pills';
      el.before(cloud);
    }
    link.className = 'footer-pill';
    cloud.append(link);
    el.remove();
  });
}

/** Builds the inline e-mail sign-up form from the group's label/button/message paragraphs. */
function decorateForm(group) {
  const children = [...group.children];
  const fieldP = children.find((el) => el.tagName === 'P' && el.querySelector(':scope > em') && el.querySelector('br') && !el.querySelector('a'));
  const buttonP = children.find((el) => el.tagName === 'P' && !el.querySelector('a')
    && el.children.length === 1 && el.firstElementChild.tagName === 'STRONG' && text(el) === text(el.firstElementChild));
  if (!fieldP || !buttonP) return;

  const label = text(fieldP.querySelector('em'));
  const placeholder = text(fieldP).replace(label, '').trim();
  const messages = children
    .slice(children.indexOf(buttonP) + 1)
    .filter((el) => el.tagName === 'P' && el.children.length === 1 && el.firstElementChild.tagName === 'EM' && text(el) === text(el.firstElementChild));
  const [invalidMsg, generalMsg] = messages.map((m) => text(m));

  const form = document.createElement('form');
  form.className = 'footer-form';
  form.noValidate = true;
  const field = document.createElement('div');
  field.className = 'footer-form-field';
  const fieldLabel = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'email';
  input.name = 'email';
  input.required = true;
  input.autocomplete = 'email';
  input.placeholder = placeholder;
  const labelText = document.createElement('span');
  labelText.textContent = label;
  fieldLabel.append(input, labelText);
  const fieldError = document.createElement('p');
  fieldError.className = 'footer-form-error';
  fieldError.hidden = true;
  field.append(fieldLabel, fieldError);

  const submit = document.createElement('button');
  submit.type = 'submit';
  submit.className = 'footer-form-submit';
  submit.textContent = text(buttonP);
  const formError = document.createElement('p');
  formError.className = 'footer-form-error';
  formError.hidden = true;
  form.append(field, submit, formError);

  const sync = () => fieldLabel.classList.toggle('filled', input.value.trim() !== '');
  input.addEventListener('input', sync);
  input.addEventListener('blur', sync);

  // success state: from the first <h3> to the end of the group
  const successStart = children.find((el) => el.tagName === 'H3');
  let success = null;
  if (successStart) {
    success = document.createElement('div');
    success.className = 'footer-form-success';
    success.hidden = true;
    const rest = children.slice(children.indexOf(successStart));
    rest.forEach((el) => {
      const strongLink = el.tagName === 'P' && el.querySelector(':scope > strong > a');
      if (strongLink) strongLink.classList.add('footer-form-cta');
      else if (el.tagName === 'P' && el.querySelector(':scope > a')) el.querySelector(':scope > a').classList.add('footer-form-login');
      success.append(el);
    });
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const value = input.value.trim();
    const valid = value !== '' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
    fieldError.hidden = value === '' || valid;
    fieldError.textContent = fieldError.hidden ? '' : (invalidMsg || '');
    formError.hidden = valid;
    formError.textContent = valid ? '' : (generalMsg || '');
    input.setAttribute('aria-invalid', String(!valid));
    if (!valid) return;
    // no subscription backend is migrated: show the success state client-side
    form.hidden = true;
    group.querySelectorAll(':scope > .footer-form-intro').forEach((el) => { el.hidden = true; });
    if (success) success.hidden = false;
  });

  fieldP.replaceWith(form);
  buttonP.remove();
  messages.forEach((m) => m.remove());
  // privacy copy sits inside the form below the button (source order)
  const privacy = children.find((el, i) => i > children.indexOf(buttonP) && el.tagName === 'P' && el.querySelector('a') && !messages.includes(el) && (!successStart || i < children.indexOf(successStart)));
  if (privacy) {
    privacy.className = 'footer-form-note';
    form.append(privacy);
  }
  // heading + intro hide with the form on success
  [...group.children].slice(0, [...group.children].indexOf(form)).forEach((el) => el.classList.add('footer-form-intro'));
  if (success) form.after(success);
  group.classList.add('footer-group-form');
}

/** Splits a column section into <h2> groups and decorates each. */
function buildColumn(section) {
  const column = document.createElement('div');
  column.className = 'footer-column';
  let group = null;
  [...section.children].forEach((el) => {
    if (el.tagName === 'H2' || !group) {
      group = document.createElement('div');
      group.className = 'footer-group';
      column.append(group);
    }
    group.append(el);
  });
  column.querySelectorAll('.footer-group').forEach((g) => {
    decorateForm(g);
    decoratePills(g);
    const lists = g.querySelectorAll(':scope > ul');
    if (lists.length > 1) {
      const split = document.createElement('div');
      split.className = 'footer-links-split';
      lists[0].before(split);
      split.append(...lists);
    }
  });
  return column;
}

/** Value band: a new item starts at every paragraph holding an image. */
function buildBand(section) {
  const band = document.createElement('div');
  band.className = 'footer-band';
  const row = document.createElement('div');
  row.className = 'footer-band-row';
  let item = null;
  [...section.children].forEach((el) => {
    if (el.querySelector('img') || !item) {
      item = document.createElement('div');
      item.className = 'footer-band-item';
      row.append(item);
    }
    if (el.querySelector('img')) el.className = 'footer-band-icon';
    else if (el.querySelector('a')) el.className = 'footer-band-cta';
    else el.className = 'footer-band-text';
    item.append(el);
  });
  band.append(row);
  return band;
}

/* ------------------------------------------------------------ locale picker */

/** Reads the nested region > country > language list into a model. */
function readLocales(list) {
  const ownText = (li) => {
    const strong = li.querySelector(':scope > strong');
    if (strong) return text(strong);
    return [...li.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent).join(' ').trim();
  };
  return [...list.querySelectorAll(':scope > li')].map((r) => ({
    label: ownText(r),
    countries: [...r.querySelectorAll(':scope > ul > li')].map((c) => ({
      label: ownText(c),
      current: !!c.querySelector(':scope > strong'),
      languages: [...c.querySelectorAll(':scope > ul > li > a')].map((a) => ({ label: text(a), href: a.getAttribute('href') })),
    })),
  }));
}

function buildSelect(placeholder) {
  const select = document.createElement('select');
  select.setAttribute('aria-label', placeholder);
  const opt = document.createElement('option');
  opt.value = '';
  opt.textContent = placeholder;
  select.append(opt);
  return select;
}

function fillSelect(select, items) {
  while (select.options.length > 1) select.remove(1);
  items.forEach((item, i) => {
    const opt = document.createElement('option');
    opt.value = String(i);
    opt.textContent = item.label;
    select.append(opt);
  });
  select.value = '';
}

/** Builds the location dialog (appended to <body>, like the source's remote modal). */
function buildLocaleDialog(pickerEls) {
  const heading = pickerEls.find((el) => /^H[1-6]$/.test(el.tagName));
  const placeholders = [...(pickerEls.find((el) => el.tagName === 'P' && el.querySelector('em'))?.querySelectorAll('em') || [])].map(text);
  const list = pickerEls.find((el) => el.tagName === 'UL');
  if (!list) return null;
  const regions = readLocales(list);

  const dialog = document.createElement('dialog');
  dialog.className = 'footer-locale-dialog';
  const card = document.createElement('div');
  card.className = 'footer-locale-card';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'footer-locale-close';
  close.setAttribute('aria-label', 'Close');
  close.addEventListener('click', () => dialog.close());
  const title = document.createElement('p');
  title.className = 'footer-locale-title';
  title.textContent = text(heading);
  dialog.setAttribute('aria-label', text(heading));

  const [regionSel, countrySel, langSel] = [0, 1, 2].map((i) => buildSelect(placeholders[i] || ''));
  fillSelect(regionSel, regions);
  const fields = [regionSel, countrySel, langSel].map((sel) => {
    const wrap = document.createElement('div');
    wrap.className = 'footer-locale-field';
    wrap.append(sel);
    return wrap;
  });

  const region = () => regions[Number(regionSel.value)];
  const country = () => region()?.countries[Number(countrySel.value)];
  regionSel.addEventListener('change', () => {
    fillSelect(countrySel, region() ? region().countries : []);
    fillSelect(langSel, []);
  });
  countrySel.addEventListener('change', () => fillSelect(langSel, country() ? country().languages : []));
  langSel.addEventListener('change', () => {
    const lang = country()?.languages[Number(langSel.value)];
    if (!lang) return;
    const url = new URL(lang.href, window.location.href);
    if (url.origin === window.location.origin && url.pathname === '/') {
      dialog.close(); // already on this site
      return;
    }
    window.location.href = url.href;
  });

  // preselect the current region/country
  const rIdx = regions.findIndex((r) => r.countries.some((c) => c.current));
  if (rIdx >= 0) {
    regionSel.value = String(rIdx);
    fillSelect(countrySel, regions[rIdx].countries);
    countrySel.value = String(regions[rIdx].countries.findIndex((c) => c.current));
    fillSelect(langSel, country().languages);
  }

  card.append(close, title, ...fields);
  dialog.append(card);
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  return dialog;
}

function buildBottom(section) {
  const bottom = document.createElement('div');
  bottom.className = 'footer-bottom';
  const children = [...section.children];
  const pickerStart = children.findIndex((el) => /^H[1-6]$/.test(el.tagName));
  const barEls = pickerStart >= 0 ? children.slice(0, pickerStart) : children;
  const pickerEls = pickerStart >= 0 ? children.slice(pickerStart) : [];

  barEls.forEach((el) => {
    const img = el.querySelector('img');
    if (img && !el.querySelector('a')) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'footer-locale-button';
      button.setAttribute('aria-label', img.alt || text(el));
      button.setAttribute('aria-haspopup', 'dialog');
      const label = document.createElement('span');
      label.className = 'footer-locale-label';
      label.textContent = text(el);
      const flag = document.createElement('span');
      flag.className = 'footer-locale-icon';
      img.alt = '';
      flag.append(img);
      button.append(label, flag);
      const dialog = buildLocaleDialog(pickerEls);
      if (dialog) {
        document.body.append(dialog);
        button.addEventListener('click', () => dialog.showModal());
      }
      bottom.append(button);
    } else {
      el.className = 'footer-copyright';
      bottom.append(el);
    }
  });
  return bottom;
}

/**
 * loads and decorates the footer
 * @param {Element} block The footer block element
 */
export default async function decorate(block) {
  const sections = await fetchFooterFragment();
  block.textContent = '';
  if (!sections || !sections.length) return;

  const rest = [...sections];
  const bandSection = rest[0].querySelectorAll('img').length > 1 && rest.length > 2 ? rest.shift() : null;
  const bottomSection = rest.length > 1 ? rest.pop() : null;

  if (bandSection) block.append(buildBand(bandSection));
  const main = document.createElement('div');
  main.className = 'footer-main';
  const sitemap = document.createElement('div');
  sitemap.className = 'footer-sitemap';
  rest.forEach((s) => sitemap.append(buildColumn(s)));
  main.append(sitemap);
  if (bottomSection) main.append(buildBottom(bottomSection));
  block.append(main);

  decorateActionLinks(block);
  decorateLinks(block);
}
