function statusPill(text, className) {
  const span = document.createElement('span');
  span.className = `status-pill ${className}`;
  span.textContent = text;
  return span;
}

function getMyPatient() {
  if (!session || !session.patientId) return null;
  return PatientStore.getById(session.patientId);
}

function renderDashboardStats() {
  const patient = getMyPatient();
  const rxEl = document.getElementById('stat-my-prescriptions');
  const apptEl = document.getElementById('stat-upcoming-appointments');
  const rxCount = patient
    ? (patient.prescriptions || []).filter((rx) => Array.isArray(rx.medicines)).length
    : 0;
  if (rxEl) rxEl.textContent = rxCount;
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (apptEl) apptEl.textContent = EventStore.getUpcoming(todayStr).length;

  renderResidentRecentActivity(patient);
}

function renderResidentRecentActivity(patient) {
  const container = document.querySelector('#view-dashboard .activity-card');
  if (!container) return;
  const header = container.querySelector('.activity-card-header');
  container.innerHTML = '';
  if (header) container.appendChild(header);

  const items = [];
  if (patient && Array.isArray(patient.prescriptions)) {
    patient.prescriptions.slice(-3).reverse().forEach((rx) => {
      const meds = Array.isArray(rx.medicines) ? rx.medicines.map((m) => m.name).join(', ') : (rx.medicine || 'Prescription');
      items.push({
        title: `Prescription recorded (${rx.dateGiven || 'Recent'})`,
        sub: `${meds}${rx.doctorName ? ` · ${rx.doctorName}` : ''}`
      });
    });
  }
  if (items.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'No recent activity yet.';
    container.appendChild(empty);
    return;
  }
  const list = document.createElement('div');
  list.className = 'recent-activity-list';
  items.forEach((it) => {
    const row = document.createElement('div');
    row.className = 'recent-activity-item';
    const main = document.createElement('div');
    const t = document.createElement('div');
    t.className = 'recent-activity-title';
    t.textContent = it.title;
    const s = document.createElement('div');
    s.className = 'recent-activity-sub';
    s.textContent = it.sub;
    main.append(t, s);
    row.appendChild(main);
    list.appendChild(row);
  });
  container.appendChild(list);
}

// Small helper: create an element with a class and (safe) text
function makeEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

// "2026-11-20" -> "Nov 20, 2026"
function formatRxDate(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return 'Unknown date';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const [y, m, d] = parts;
  return new Date(y, m - 1, d).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
}

// Find the event's name from its id (empty if walk-in or not found)
function getEventName(eventId) {
  if (!eventId) return '';
  const event = EventStore.getById(eventId);
  return event ? event.title : '';
}

// One number box, e.g. label "Dose", value "500 mg"
function makeNumBox(label, value) {
  const box = makeEl('div', 'rx-num');
  box.appendChild(makeEl('span', 'rx-num-label', label));
  box.appendChild(makeEl('span', 'rx-num-value', value));
  return box;
}

// Opens the prescription photo in a pop-up window inside the page
function openRxPhoto(rx) {
  const title = `Prescription photo, ${formatRxDate(rx.dateGiven)}`;
  const dialog = makeEl('dialog', 'rx-photo-dialog');
  dialog.setAttribute('aria-label', title);
  dialog.appendChild(makeEl('h3', 'rx-photo-title', title));

  const img = makeEl('img', 'rx-photo-img');
  img.src = rx.photo;
  img.alt = `Photo of the signed prescription from ${rx.doctorName}`;
  dialog.appendChild(img);

  const closeBtn = makeEl('button', 'rx-btn', 'Close');
  closeBtn.type = 'button';
  closeBtn.addEventListener('click', () => dialog.close());
  dialog.appendChild(closeBtn);

  dialog.addEventListener('close', () => dialog.remove());
  document.body.appendChild(dialog);
  dialog.showModal();
}

// Opens a clean print page with the prescription photo, then prints it
function printRxPhoto(rx) {
  const win = window.open('', '_blank');
  if (!win) {
    showToast('Please allow pop-ups so the prescription can be printed.');
    return;
  }
  const doc = win.document;
  const patient = getMyPatient();
  const patientName = patient ? (patient.name || patient.username) : '';
  doc.title = `Prescription - ${formatRxDate(rx.dateGiven)}`;

  const style = doc.createElement('style');
  style.textContent = `
    @page { margin: 15mm; }
    body { font-family: Arial, sans-serif; color: #000; margin: 0; }
    .head { display: flex; justify-content: space-between; border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 16px; }
    .head p { margin: 2px 0; }
    img { display: block; max-width: 100%; max-height: 210mm; margin: 0 auto; }
    .foot { display: flex; justify-content: space-between; border-top: 1px solid #999; margin-top: 16px; padding-top: 6px; font-size: 11px; color: #444; }
  `;
  doc.head.appendChild(style);

  const head = makeEl('div', 'head');
  const left = makeEl('div');
  left.appendChild(makeEl('p', '', 'Barangay 386 Health Center'));
  left.appendChild(makeEl('p', '', 'Quiapo, Manila'));
  const right = makeEl('div');
  right.appendChild(makeEl('p', '', `Resident: ${patientName}`));
  right.appendChild(makeEl('p', '', `Date given: ${formatRxDate(rx.dateGiven)}`));
  head.append(left, right);

  const img = makeEl('img');
  img.alt = `Signed prescription from ${rx.doctorName}`;

  const foot = makeEl('div', 'foot');
  foot.appendChild(makeEl('span', '', `Printed from LINKod Portal on ${new Date().toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })}`));
  foot.appendChild(makeEl('span', '', `Ref no. ${rx.id}`));

  doc.body.append(head, img, foot);

  // Print only after the photo has finished loading, then close the tab
  img.addEventListener('load', () => {
    win.focus();
    win.print();
  });
  win.addEventListener('afterprint', () => win.close());
  img.src = new URL(rx.photo, window.location.href).href;
}

// How many older prescriptions to show at a time
const OLDER_PAGE_SIZE = 5;
let olderShownCount = OLDER_PAGE_SIZE;

// "2026-11-20" -> "NOVEMBER 2026"
function formatRxMonth(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return 'RECORDS';
  const parts = isoDate.split('-').map(Number);
  if (parts.length < 2 || parts.some(Number.isNaN)) return isoDate;
  const [y, m] = parts;
  return new Date(y, m - 1, 1).toLocaleDateString('en-PH', { month: 'long', year: 'numeric' }).toUpperCase();
}

// Saves the prescription photo to the resident's device (after a privacy warning)
// Opens the full prescription slip (the same one staff print) so the resident can "Save as PDF"
async function downloadRxSlip(rx) {
  const message = 'Your prescription slip will open so you can save it as a PDF on this phone or computer. Anyone who uses this device can see it.';
  const ok = typeof confirmDialog === 'function'
    ? await confirmDialog({ title: 'Save to this device?', message, confirmLabel: 'Yes, continue' })
    : window.confirm(`Save to this device?\n\n${message}`);
  if (!ok) return;
  const patient = getMyPatient();
  printPrescriptionSlip({ ...rx, patientName: patient ? (patient.name || patient.username) : '' });
}

// Opens a clean copy of the resident's My Details so they can "Save as PDF"
// (their right to get a copy of their personal data under the Data Privacy Act)
async function downloadMyDetails() {
  const patient = getMyPatient();
  if (!patient) return;
  const message = 'Your details will open so you can save them as a PDF on this phone or computer. Anyone who uses this device can see them.';
  const ok = typeof confirmDialog === 'function'
    ? await confirmDialog({ title: 'Save to this device?', message, confirmLabel: 'Yes, continue' })
    : window.confirm(`Save to this device?\n\n${message}`);
  if (!ok) return;

  const win = window.open('', '_blank', 'width=700,height=800');
  if (!win) {
    showToast('Please allow pop-ups so your details can be downloaded.');
    return;
  }
  const d = patient.details || {};
  const ec = d.emergencyContact || {};
  const esc = (v) => escapeHtml(v === null || v === undefined || v === '' ? 'Not recorded' : String(v));
  const list = (arr) => (arr && arr.length ? arr.join(', ') : 'None recorded');
  const age = calcAge(d.birthdate);
  const ageSex = [age !== null ? `${age} years old` : '', d.sex || ''].filter(Boolean).join(' · ');
  const hw = (d.heightCm || d.weightKg) ? `${d.heightCm ? d.heightCm + ' cm' : '-'} / ${d.weightKg ? d.weightKg + ' kg' : '-'}` : '';
  const row = (label, value, full) => `<div${full ? ' class="full"' : ''}><span>${label}:</span> ${value}</div>`;
  const downloadedOn = new Date().toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' });

  win.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>My Health Record Details - ${esc(patient.name || patient.username)}</title>
      <style>
        @page { margin: 15mm; }
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 10px 24px; color: #111827; }
        .header { text-align: center; border-bottom: 2px solid #1B2A80; padding-bottom: 12px; margin-bottom: 10px; }
        .header h1 { margin: 0; color: #1B2A80; font-size: 20px; text-transform: uppercase; letter-spacing: 0.04em; }
        .header p { margin: 4px 0 0; color: #4B5563; font-size: 13px; font-weight: 600; }
        h2 { margin: 18px 0 6px; font-size: 13px; color: #1B2A80; text-transform: uppercase; letter-spacing: 0.05em; }
        .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 20px; font-size: 14px; }
        .grid .full { grid-column: 1 / -1; }
        .grid span { color: #4B5563; }
        .footer { display: flex; justify-content: space-between; border-top: 1px solid #9CA3AF; margin-top: 24px; padding-top: 6px; font-size: 11px; color: #4B5563; }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>My Health Record Details</h1>
        <p>Barangay 386 Health Center · Quiapo, Manila · LINKod Portal</p>
      </div>
      <h2>Personal information</h2>
      <div class="grid">
        ${row('Name', esc(patient.name || patient.username))}
        ${row('Age / Sex', esc(ageSex))}
        ${row('Birthdate', esc(d.birthdate ? formatLongDate(d.birthdate) : ''))}
        ${row('Civil status', esc(d.civilStatus))}
        ${row('Home address', esc(patient.address), true)}
        ${row('Contact number', esc(d.contactNumber))}
        ${row('Username', esc(patient.username))}
      </div>
      <h2>Medical information</h2>
      <div class="grid">
        ${row('Blood type', esc(d.bloodType))}
        ${row('Height / Weight', esc(hw))}
        ${row('Allergies', esc(list(d.allergies)), true)}
        ${row('Existing conditions', esc(list(d.conditions)), true)}
        ${row('Maintenance medicines', esc(list(d.maintenanceMeds)), true)}
      </div>
      <h2>Emergency contact</h2>
      <div class="grid">
        ${row('Name', esc(ec.name))}
        ${row('Relationship', esc(ec.relationship))}
        ${row('Contact number', esc(ec.contactNumber))}
        ${row('Address', esc(ec.sameAsResident ? "Same as resident's address" : ec.address))}
      </div>
      <div class="footer">
        <span>Downloaded from LINKod on ${escapeHtml(downloadedOn)}</span>
        <span>Confidential</span>
      </div>
      <script>window.onload = function () { window.print(); };<\/script>
    </body>
    </html>
  `);
  win.document.close();
}


// Builds one full prescription card (same design as before)
function buildRxCard(rx, isLatest) {
  const card = makeEl('article', 'rx-card');

  const header = makeEl('div', 'rx-card-header');
  const top = makeEl('div', 'rx-card-top');
  top.appendChild(makeEl('h3', 'rx-card-date', formatRxDate(rx.dateGiven)));
  if (isLatest) top.appendChild(makeEl('span', 'rx-latest-tag', 'Latest'));
  header.appendChild(top);
  header.appendChild(makeEl('p', 'rx-card-meta', `Prescribed by ${rx.doctorName}`));
  const eventName = rx.eventName || getEventName(rx.eventId);
  if (eventName) header.appendChild(makeEl('p', 'rx-card-meta', `From event: ${eventName}`));
  card.appendChild(header);

  const medList = makeEl('ol', 'rx-med-list');
  rx.medicines.forEach((med) => {
    const item = makeEl('li', 'rx-med');
    item.appendChild(makeEl('p', 'rx-med-name', med.name));
    const nums = makeEl('div', 'rx-med-numbers');
    nums.appendChild(makeNumBox('Dose', `${med.dose} ${med.unit}`));
    nums.appendChild(makeNumBox('Times a day', `${med.timesPerDay}x`));
    nums.appendChild(makeNumBox('For how long', `${med.days} days`));
    item.appendChild(nums);
    if (med.note) item.appendChild(makeEl('p', 'rx-med-note', med.note));
    medList.appendChild(item);
  });
  card.appendChild(medList);

  // Preview of the uploaded signed prescription, right on the card (tap to enlarge)
  if (rx.photo) {
    card.appendChild(makeEl('p', 'rx-preview-label', 'Your signed prescription from the doctor'));
    const preview = makeEl('button', 'rx-preview');
    preview.type = 'button';
    preview.setAttribute('aria-label', 'Open the signed prescription in a larger view');
    const img = makeEl('img', 'rx-preview-img');
    img.src = rx.photo;
    img.alt = `Signed prescription from ${rx.doctorName}`;
    img.loading = 'lazy';
    preview.append(img, makeEl('span', 'rx-preview-hint', 'Tap to enlarge'));
    preview.addEventListener('click', () => openRxPhoto(rx));
    card.appendChild(preview);
  } else {
    card.appendChild(makeEl('p', 'rx-preview-missing', 'No signed prescription photo on file.'));
  }

  const actions = makeEl('div', 'rx-card-actions');
  if (rx.photo) {
    const printBtn = makeEl('button', 'rx-btn', 'Print photo');
    printBtn.type = 'button';
    printBtn.addEventListener('click', () => printRxPhoto(rx));
    actions.appendChild(printBtn);
  }
  // Download slip: the full prescription slip (portal prescription + signed photo)
  const slipBtn = makeEl('button', 'rx-btn', 'Download slip');
  slipBtn.type = 'button';
  slipBtn.addEventListener('click', () => downloadRxSlip(rx));
  actions.appendChild(slipBtn);
  card.appendChild(actions);
  return card;
}

// One short row for an older prescription; tapping it opens the full card
function buildRxRow(rx, index) {
  const wrap = makeEl('div', 'rx-row-wrap');
  const panelId = `rx-panel-${index}`;

  const row = makeEl('button', 'rx-row');
  row.type = 'button';
  row.setAttribute('aria-expanded', 'false');
  row.setAttribute('aria-controls', panelId);
  row.appendChild(makeEl('span', 'rx-row-date', formatRxDate(rx.dateGiven)));
  row.appendChild(makeEl('span', 'rx-row-names', rx.medicines.map((m) => m.name).join(', ')));
  const count = rx.medicines.length;
  row.appendChild(makeEl('span', 'rx-row-count', `${count} ${count === 1 ? 'medicine' : 'medicines'}`));

  const panel = makeEl('div', 'rx-row-panel');
  panel.id = panelId;
  panel.hidden = true;
  panel.appendChild(buildRxCard(rx, false));

  row.addEventListener('click', () => {
    const willOpen = panel.hidden;
    panel.hidden = !willOpen;
    row.setAttribute('aria-expanded', String(willOpen));
  });

  wrap.append(row, panel);
  return wrap;
}

function renderPrescriptions() {
  const list = document.getElementById('prescriptions-list');
  const emptyEl = document.getElementById('prescriptions-empty');
  if (!list) return;

  const patient = getMyPatient();
  // Only new-format prescriptions (with a medicines list), newest first
  const entries = (patient ? patient.prescriptions : [])
    .filter((rx) => Array.isArray(rx.medicines))
    .sort((a, b) => b.dateGiven.localeCompare(a.dateGiven));
  list.innerHTML = '';

  if (entries.length === 0) {
    if (emptyEl) emptyEl.hidden = false;
    return;
  }
  if (emptyEl) emptyEl.hidden = true;

  // 1. Latest prescription, fully open
  list.appendChild(buildRxCard(entries[0], true));

  // 2. Older prescriptions as short rows, grouped by month
  const older = entries.slice(1);
  let lastMonth = '';
  older.slice(0, olderShownCount).forEach((rx, i) => {
    const month = formatRxMonth(rx.dateGiven);
    if (month !== lastMonth) {
      list.appendChild(makeEl('h3', 'rx-month-heading', month));
      lastMonth = month;
    }
    list.appendChild(buildRxRow(rx, i));
  });

  // 3. "Show older prescriptions" if there are more
  if (older.length > olderShownCount) {
    const moreBtn = makeEl('button', 'rx-btn rx-more-btn', 'Show older prescriptions');
    moreBtn.type = 'button';
    moreBtn.addEventListener('click', () => {
      olderShownCount += OLDER_PAGE_SIZE;
      renderPrescriptions();
    });
    list.appendChild(moreBtn);
  }
}

// "13:30" -> "1:30 PM"
function formatTime12(hhmm) {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${suffix}`;
}

// How many upcoming events residents see
const MAX_EVENTS_SHOWN = 3;

// Returns "Today", "Tonight" (6 PM or later), "Tomorrow", or "" (no badge)
function getWhenLabel(ev, today) {
  if (ev.date === today) return ev.startTime >= '18:00' ? 'Tonight' : 'Today';
  const t = new Date();
  t.setDate(t.getDate() + 1);
  const tomorrow = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  return ev.date === tomorrow ? 'Tomorrow' : '';
}

function renderSchedule() {
  const list = document.getElementById('events-list');
  const emptyEl = document.getElementById('events-empty');
  if (!list) return;

  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const events = EventStore.getUpcoming(today).slice(0, MAX_EVENTS_SHOWN);
  list.innerHTML = '';
  if (emptyEl) emptyEl.hidden = events.length > 0;

  events.forEach((ev) => {
    const [y, m, d] = ev.date.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);

    const card = makeEl('article', 'event-card');

    // Big date badge, e.g. "DEC 3" (hidden from screen readers; the full date is read below)
    const badge = makeEl('div', 'event-date-badge');
    badge.setAttribute('aria-hidden', 'true');
    badge.appendChild(makeEl('span', 'event-date-month', dateObj.toLocaleDateString('en-PH', { month: 'short' }).toUpperCase()));
    badge.appendChild(makeEl('span', 'event-date-day', String(d)));
    card.appendChild(badge);

    const body = makeEl('div', 'event-card-body');
    const whenLabel = getWhenLabel(ev, today);
    if (whenLabel) body.appendChild(makeEl('span', 'event-when', whenLabel));
    body.appendChild(makeEl('h3', 'event-title', ev.title));
    if (ev.audience) body.appendChild(makeEl('p', 'event-audience', `For: ${ev.audience}`));
    const fullDate = dateObj.toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric' });
    const time = ev.endTime
      ? `${formatTime12(ev.startTime)} – ${formatTime12(ev.endTime)}`
      : formatTime12(ev.startTime);
    body.appendChild(makeEl('p', 'event-meta', `${fullDate}, ${time}`));
    body.appendChild(makeEl('p', 'event-meta', ev.location));
    if (ev.notes) body.appendChild(makeEl('p', 'event-notes', ev.notes));
    card.appendChild(body);

    list.appendChild(card);
  });

  // Populate the Events Table List view (shown when toggled from Calendar)
  const tbody = document.getElementById('schedule-table-body');
  if (tbody) {
    const all = EventStore.getAll();
    const upcoming = all.filter((ev) => ev.date >= today);
    const past = all.filter((ev) => ev.date < today).reverse();
    const tableEntries = upcoming.concat(past);

    tbody.innerHTML = '';
    if (tableEntries.length === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 5;
      td.className = 'table-empty-val';
      td.textContent = 'No events yet.';
      tr.appendChild(td);
      tbody.appendChild(tr);
    } else {
      tableEntries.forEach((ev) => {
        const tr = document.createElement('tr');
        tr.className = 'patient-row-clickable' + (ev.date < today ? ' event-row--past' : '');
        tr.tabIndex = 0;
        tr.title = 'Click to view event details';
        tr.addEventListener('click', () => {
          if (typeof showEventDetailsModal === 'function') showEventDetailsModal(ev);
        });
        tr.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (typeof showEventDetailsModal === 'function') showEventDetailsModal(ev);
          }
        });
        const time = ev.endTime
          ? `${formatTime12(ev.startTime)} – ${formatTime12(ev.endTime)}`
          : formatTime12(ev.startTime);
        const cells = [
          ['col-align-center cell-nowrap', 'Date', ev.date],
          ['col-align-center cell-nowrap', 'Time', time],
          ['col-align-left', 'Event', ev.title],
          ['col-align-left', 'Location', ev.location],
          ['col-align-left', 'Who should attend', ev.audience || '-']
        ];
        cells.forEach(([className, label, text]) => {
          const td = document.createElement('td');
          td.className = className;
          td.dataset.label = label;
          td.textContent = text;
          td.title = text;
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
    }
  }

  if (typeof KalingaCalendar !== 'undefined' && KalingaCalendar.container) {
    KalingaCalendar.render();
  }
}

// "1992-03-12" -> "March 12, 1992"
function formatLongDate(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return '';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const [y, m, d] = parts;
  return new Date(y, m - 1, d).toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' });
}

// One label + value pair; shows "Not recorded" when empty
function makeField(label, value, fullWidth) {
  const field = makeEl('div', 'details-field' + (fullWidth ? ' details-field--full' : ''));
  field.appendChild(makeEl('p', 'details-label', label));
  field.appendChild(makeEl('p', 'details-value' + (value ? '' : ' details-value--empty'), value || 'Not recorded'));
  return field;
}

// A label with a list of chips, e.g. Allergies: [Penicillin] [Shrimp]
function makeChipField(label, items, isAlert) {
  const field = makeEl('div', 'details-field details-field--full');
  field.appendChild(makeEl('p', 'details-label', label));
  if (!items || items.length === 0) {
    field.appendChild(makeEl('p', 'details-value details-value--empty', 'None recorded'));
    return field;
  }
  const chips = makeEl('ul', 'details-chips');
  items.forEach((item) => {
    chips.appendChild(makeEl('li', 'details-chip' + (isAlert ? ' details-chip--alert' : ''), item));
  });
  field.appendChild(chips);
  return field;
}

// A titled card with a grid of fields inside
function makeDetailsCard(title, fields) {
  const card = makeEl('section', 'details-card');
  card.appendChild(makeEl('h3', 'details-card-title', title));
  const grid = makeEl('div', 'details-grid');
  fields.forEach((f) => grid.appendChild(f));
  card.appendChild(grid);
  return card;
}

function renderDetails() {
  const container = document.getElementById('my-details');
  if (!container) return;
  const patient = getMyPatient();
  container.innerHTML = '';
  if (!patient) return;
  const d = patient.details || {};
  const ec = d.emergencyContact || {};

  // 1. Header: photo (or initials), name, age and sex
  const header = makeEl('section', 'details-card details-header');
  if (d.photo) {
    const img = makeEl('img', 'details-photo');
    img.src = d.photo;
    img.alt = `Photo of ${patient.name || patient.username}`;
    header.appendChild(img);
  } else {
    const initials = (patient.name || patient.username)
      .split(' ').filter(Boolean).slice(0, 2)
      .map((word) => word[0].toUpperCase()).join('');
    const avatar = makeEl('div', 'details-photo details-photo--initials', initials);
    avatar.setAttribute('aria-hidden', 'true');
    header.appendChild(avatar);
  }
  const info = makeEl('div', 'details-header-info');
  info.appendChild(makeEl('p', 'details-name', patient.name || patient.username));
  const age = calcAge(d.birthdate);
  const ageText = age !== null ? `${age} years old` : 'Age not recorded';
  info.appendChild(makeEl('p', 'details-sub', d.sex ? `${ageText} · ${d.sex}` : ageText));
  info.appendChild(makeEl('p', 'details-sub', `Username: ${patient.username}`));
  header.appendChild(info);
  container.appendChild(header);

  // 2. Personal information
  container.appendChild(makeDetailsCard('Personal information', [
    makeField('Birthdate', d.birthdate ? formatLongDate(d.birthdate) : ''),
    makeField('Civil status', d.civilStatus),
    makeField('Contact number', d.contactNumber),
    makeField('Home address', patient.address)
  ]));

  // 3. Medical information
  const heightWeight = (d.heightCm || d.weightKg)
    ? `${d.heightCm ? d.heightCm + ' cm' : '-'} / ${d.weightKg ? d.weightKg + ' kg' : '-'}`
    : '';
  container.appendChild(makeDetailsCard('Medical information', [
    makeField('Blood type', d.bloodType),
    makeField('Height / Weight', heightWeight),
    makeChipField('Allergies', d.allergies, true),
    makeChipField('Existing conditions', d.conditions),
    makeChipField('Maintenance medicines', d.maintenanceMeds)
  ]));

  // 4. Emergency contact
  const ecAddress = ec.sameAsResident ? "Same as resident's address" : ec.address;
  container.appendChild(makeDetailsCard('Emergency contact', [
    makeField('Name', ec.name),
    makeField('Relationship', ec.relationship),
    makeField('Contact number', ec.contactNumber),
    makeField('Address', ecAddress)
  ]));
}

document.addEventListener('DOMContentLoaded', () => {
  const downloadDetailsBtn = document.getElementById('download-details-btn');
  if (downloadDetailsBtn) downloadDetailsBtn.addEventListener('click', downloadMyDetails);

  renderDashboardStats();
  renderPrescriptions();
  renderSchedule();
  renderDetails();

  if (typeof KalingaCalendar !== 'undefined') {
    KalingaCalendar.init({
      container: 'calendar-widget-container',
      role: 'resident',
      onUpdate: () => {
        renderSchedule();
        renderDashboardStats();
      }
    });
  }
  
  document.addEventListener('kalinga:viewchange', (e) => {
    if (e.detail.view === 'dashboard') renderDashboardStats();
    if (e.detail.view === 'prescriptions') renderPrescriptions();
    if (e.detail.view === 'schedule') {
      renderSchedule();
      if (typeof KalingaCalendar !== 'undefined') KalingaCalendar.render();
    }
    if (e.detail.view === 'details') renderDetails();
  });
});
