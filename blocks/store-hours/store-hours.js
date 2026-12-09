const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

function parseTime(str) {
  const m = str.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const min = parseInt(m[2] || '0', 10);
  const ap = (m[3] || '').toLowerCase();
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  return h * 60 + min;
}

function isOpenNow(hoursText, now) {
  const parts = hoursText.split(/\s*[-–—]\s*|\s+to\s+/i);
  if (parts.length !== 2) return false;
  const start = parseTime(parts[0]);
  const end = parseTime(parts[1]);
  if (start === null || end === null) return false;
  const mins = now.getHours() * 60 + now.getMinutes();
  return mins >= start && mins < end;
}

export default function decorate(block) {
  const now = new Date();
  const today = DAYS[now.getDay()];
  const rows = [...block.children].filter((row) => row.textContent.trim());

  const table = document.createElement('dl');
  table.className = 'store-hours-list';
  let summary = 'Closed';
  let customSummary = null;

  rows.forEach((row) => {
    const cells = [...row.children];
    if (cells.length < 2) {
      // single-cell row overrides the toggle label
      customSummary = cells[0]?.textContent.trim() || null;
      return;
    }
    const day = cells[0].textContent.trim();
    const hours = cells[1].textContent.trim();
    const wrap = document.createElement('div');
    wrap.className = 'store-hours-row';
    const dt = document.createElement('dt');
    dt.textContent = day;
    const dd = document.createElement('dd');
    dd.textContent = hours;
    wrap.append(dt, dd);
    if (day.toLowerCase().startsWith(today.slice(0, 3))) {
      wrap.classList.add('is-today');
      wrap.setAttribute('aria-current', 'date');
      summary = isOpenNow(hours, now) ? `Open today ${hours}` : 'Closed';
    }
    table.append(wrap);
  });

  const details = document.createElement('details');
  details.className = 'store-hours-details';
  const sum = document.createElement('summary');
  sum.className = 'store-hours-summary';
  sum.textContent = customSummary || summary;
  details.append(sum, table);
  block.replaceChildren(details);
}
