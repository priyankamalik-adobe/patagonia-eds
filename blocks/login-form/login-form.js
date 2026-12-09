/*
 * login-form
 * Rows:
 *  - one cell of rich text (heading/paragraphs): content shown above the fields
 *  - two cells "Label | type": a field. type is one of text, email, password, tel,
 *    checkbox, select: A, B, C, radio: A, B. A label ending in "*" is required.
 *  - "action | https://..." sets the form action (otherwise submit is prevented)
 *  - "submit | Label" or a bold/italic (button) link: submit button
 *  - other links stay links (e.g. "Password Help?"); extra button links become
 *    secondary buttons (e.g. "Login via Passkey")
 * Option intro-beside: the first row is shown in a column beside the form panel.
 */

const FIELD_TYPES = ['text', 'email', 'password', 'tel', 'number', 'checkbox', 'select', 'radio', 'textarea'];
let uid = 0;
const EYE_ICON = '<svg viewBox="0 0 30 28" width="30" height="28" aria-hidden="true" focusable="false">'
  + '<path fill="none" stroke="currentColor" stroke-width="2.4" d="M3 14c2.6-4.6 6.9-7.5 12-7.5S24.4 9.4 27 14c-2.6 4.6-6.9 7.5-12 7.5S5.6 18.6 3 14Z"/>'
  + '<circle cx="15" cy="14" r="3.6" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';

function parseType(raw) {
  const text = (raw || '').trim();
  const [head, ...rest] = text.split(':');
  const type = head.trim().toLowerCase();
  const choices = rest.join(':').split(',').map((s) => s.trim()).filter(Boolean);
  return { type, choices };
}

function slug(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'field';
}

function buildField(labelText, type, choices) {
  uid += 1;
  const required = /\*\s*$/.test(labelText);
  const clean = labelText.replace(/\*\s*$/, '').trim();
  const name = slug(clean);
  const id = `login-form-${name}-${uid}`;
  const wrap = document.createElement('div');
  wrap.className = `login-form-field login-form-field-${type}`;
  if (required) wrap.classList.add('login-form-field-required');

  if (type === 'radio') {
    const fieldset = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = clean;
    fieldset.append(legend);
    choices.forEach((choice, i) => {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = name;
      input.value = choice;
      if (i === 0) input.checked = true;
      label.append(input, document.createTextNode(` ${choice}`));
      fieldset.append(label);
    });
    wrap.append(fieldset);
    return wrap;
  }

  const label = document.createElement('label');
  label.htmlFor = id;
  // the required asterisk is drawn by CSS (.login-form-field-required label::after)
  label.textContent = clean;

  let input;
  if (type === 'select') {
    input = document.createElement('select');
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = clean;
    input.append(placeholder);
    choices.forEach((choice) => {
      const opt = document.createElement('option');
      opt.value = choice;
      opt.textContent = choice;
      input.append(opt);
    });
  } else if (type === 'textarea') {
    input = document.createElement('textarea');
  } else {
    input = document.createElement('input');
    input.type = type;
    if (type === 'email') input.autocomplete = 'email';
    if (type === 'password') input.autocomplete = 'current-password';
    // blank placeholder lets CSS float the label once the field has a value
    if (type !== 'checkbox') input.placeholder = ' ';
  }
  input.id = id;
  input.name = name;
  if (required) input.required = true;

  if (type === 'checkbox') {
    wrap.append(input, label);
  } else {
    wrap.append(label, input);
  }

  if (type === 'password') {
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'login-form-reveal';
    toggle.setAttribute('aria-label', 'Show password');
    toggle.setAttribute('aria-pressed', 'false');
    toggle.innerHTML = EYE_ICON;
    toggle.addEventListener('click', () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      toggle.setAttribute('aria-pressed', String(show));
      toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    });
    wrap.append(toggle);
  }
  return wrap;
}

/**
 * intro-beside: a "prompt" paragraph directly followed by a plain list becomes a
 * category select; content after it stays hidden until a category is chosen.
 */
function buildIntro(nodes) {
  const intro = document.createElement('div');
  intro.className = 'login-form-intro';
  const els = nodes.filter((n) => n.nodeType === Node.ELEMENT_NODE
    || (n.nodeType === Node.TEXT_NODE && n.textContent.trim()));
  const listIndex = els.findIndex((el, i) => i > 0 && el.matches?.('ul')
    && els[i - 1].matches?.('p') && !el.querySelector('a') && el.querySelector('li'));
  if (listIndex < 0) {
    intro.append(...els);
    return intro;
  }

  const lead = document.createElement('div');
  lead.className = 'login-form-intro-lead';
  lead.append(...els.slice(0, listIndex - 1));

  uid += 1;
  const promptText = els[listIndex - 1].textContent.trim();
  const id = `login-form-${slug(promptText)}-${uid}`;
  const field = document.createElement('div');
  field.className = 'login-form-intro-select';
  const label = document.createElement('label');
  label.htmlFor = id;
  label.textContent = promptText;
  const select = document.createElement('select');
  select.id = id;
  select.name = slug(promptText.replace(/^[^:]*:/, ''));
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = promptText.replace(/^[^:]*:\s*/, '') || promptText;
  select.append(placeholder);
  [...els[listIndex].querySelectorAll('li')].forEach((li) => {
    const opt = document.createElement('option');
    opt.value = li.textContent.trim();
    opt.textContent = opt.value;
    select.append(opt);
  });
  field.append(label, select);

  const more = document.createElement('div');
  more.className = 'login-form-intro-more';
  more.hidden = true;
  more.append(...els.slice(listIndex + 1));
  select.addEventListener('change', () => { more.hidden = !select.value; });

  if (lead.childNodes.length) intro.append(lead);
  intro.append(field);
  if (more.childNodes.length) intro.append(more);
  return intro;
}

function makeButton(text, primary) {
  const btn = document.createElement('button');
  btn.type = primary ? 'submit' : 'button';
  btn.className = primary ? 'button login-form-submit' : 'button secondary';
  btn.textContent = text;
  return btn;
}

export default function decorate(block) {
  const rows = [...block.children];
  const form = document.createElement('form');
  form.className = 'login-form-form';
  form.noValidate = false;
  const header = document.createElement('div');
  header.className = 'login-form-header';
  const fields = document.createElement('div');
  fields.className = 'login-form-fields';
  const actions = document.createElement('div');
  actions.className = 'login-form-actions';
  let intro = null;
  let action = '';
  let hasSubmit = false;

  rows.forEach((row, index) => {
    const cells = [...row.children];
    if (block.classList.contains('intro-beside') && index === 0 && cells.length) {
      intro = buildIntro(cells.flatMap((c) => [...c.childNodes]));
      return;
    }
    if (cells.length >= 2) {
      const key = cells[0].textContent.trim();
      const value = cells[1].textContent.trim();
      if (key.toLowerCase() === 'action') {
        action = cells[1].querySelector('a')?.href || value;
        return;
      }
      if (key.toLowerCase() === 'submit') {
        actions.append(makeButton(value || 'Submit', !hasSubmit));
        hasSubmit = true;
        return;
      }
      const { type, choices } = parseType(value);
      if (FIELD_TYPES.includes(type)) {
        fields.append(buildField(key, type, choices));
        return;
      }
    }
    // rich text row: button links become buttons, other links stay
    const target = fields.children.length ? actions : header;
    cells.forEach((cell) => {
      [...cell.children].forEach((el) => {
        const btnLink = el.matches('p') && el.querySelector(':scope > strong > a, :scope > em > a');
        if (btnLink && el.textContent.trim() === btnLink.textContent.trim()) {
          const primary = !hasSubmit;
          const btn = makeButton(btnLink.textContent.trim(), primary);
          if (!primary) {
            const href = btnLink.getAttribute('href');
            if (href && href !== '#') btn.addEventListener('click', () => { window.location.href = btnLink.href; });
          }
          hasSubmit = true;
          actions.append(btn);
        } else {
          target.append(el);
        }
      });
    });
  });

  if (!hasSubmit && fields.children.length) actions.prepend(makeButton('Submit', true));

  if (action) {
    form.action = action;
    form.method = 'post';
  } else {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (form.reportValidity()) form.dispatchEvent(new CustomEvent('login-form:submit', { bubbles: true, detail: new FormData(form) }));
    });
  }

  if (fields.children.length) form.append(fields);
  if (actions.children.length) form.append(actions);

  const panel = document.createElement('div');
  panel.className = 'login-form-panel';
  if (header.children.length) panel.append(header);
  panel.append(form);

  block.replaceChildren(...(intro ? [intro, panel] : [panel]));
}
