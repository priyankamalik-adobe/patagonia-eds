/*
 * newsletter
 * Rows:
 *  - one cell of rich text (heading/paragraphs): content shown above the fields
 *  - two cells "Label | type": a field. type is one of text, email, password, tel,
 *    checkbox, select: A, B, C, radio: A, B. A label ending in "*" is required.
 *  - "action | https://..." sets the form action (otherwise submit is prevented)
 *  - "submit | Label" or a bold/italic (button) link: submit button
 *  - other links stay links (e.g. "Password Help?"); extra button links become
 *    secondary buttons (e.g. "Login via Passkey")
 * Layout: intro text above a (single-line on desktop) field + submit row; links
 * after the fields (e.g. privacy policy) render below as fine print.
 */

const FIELD_TYPES = ['text', 'email', 'password', 'tel', 'number', 'checkbox', 'select', 'radio', 'textarea'];
let uid = 0;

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
  const id = `newsletter-${name}-${uid}`;
  const wrap = document.createElement('div');
  wrap.className = `newsletter-field newsletter-field-${type}`;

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
  label.textContent = required ? `${clean} *` : clean;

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
  }
  input.id = id;
  input.name = name;
  if (type !== 'checkbox' && type !== 'select') input.placeholder = required ? `${clean}*` : clean;
  if (required) input.required = true;

  if (type === 'checkbox') {
    wrap.append(input, label);
  } else {
    wrap.append(label, input);
  }

  if (type === 'password') {
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'newsletter-reveal';
    toggle.setAttribute('aria-label', 'Show password');
    toggle.setAttribute('aria-pressed', 'false');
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

function makeButton(text, primary) {
  const btn = document.createElement('button');
  btn.type = primary ? 'submit' : 'button';
  btn.className = primary ? 'button newsletter-submit' : 'button secondary';
  btn.textContent = text;
  return btn;
}

export default function decorate(block) {
  const rows = [...block.children];
  const form = document.createElement('form');
  form.className = 'newsletter-form';
  form.noValidate = false;
  const header = document.createElement('div');
  header.className = 'newsletter-header';
  const fields = document.createElement('div');
  fields.className = 'newsletter-fields';
  const actions = document.createElement('div');
  actions.className = 'newsletter-actions';
  let action = '';
  let hasSubmit = false;

  rows.forEach((row) => {
    const cells = [...row.children];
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
      if (form.reportValidity()) form.dispatchEvent(new CustomEvent('newsletter:submit', { bubbles: true, detail: new FormData(form) }));
    });
  }

  if (fields.children.length) form.append(fields);
  if (actions.children.length) form.append(actions);

  const panel = document.createElement('div');
  panel.className = 'newsletter-panel';
  if (header.children.length) panel.append(header);
  panel.append(form);

  const single = fields.children.length === 1 && !fields.querySelector('fieldset, .newsletter-field-checkbox');
  block.classList.toggle('newsletter-inline', single);
  block.replaceChildren(panel);
}
