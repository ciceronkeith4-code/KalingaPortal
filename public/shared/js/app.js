const SESSION_KEY = 'kalinga_session';

const ROLE_LABELS = {
  admin: 'Admin',
  staff: 'Staff',
  resident: 'Patient/Resident'
};

const ROLE_BADGES = {
  admin: 'ADMIN',
  staff: 'STAFF',
  resident: 'PATIENT/RESIDENT'
};

function getSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function clearSession() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch (e) {
    /* ignore */
  }
}

function dashboardUrlForRole(role) {
  if (role === 'admin') return '/admin/admin-dashboard.html';
  if (role === 'staff') return '/staff/staff-dashboard.html';
  return '/resident/resident-dashboard.html';
}

function getExpectedPageRole() {
  const p = (window.location.pathname || '').toLowerCase();
  if (p.includes('/admin/')) return 'admin';
  if (p.includes('/staff/')) return 'staff';
  if (p.includes('/resident/')) return 'resident';
  return null;
}

function enforceSessionAndRole() {
  const current = getSession();
  if (!current || !current.role || !current.privacyAcceptedAt) {
    clearSession();
    window.location.replace('/index.html');
    return null;
  }
  const expectedRole = getExpectedPageRole();
  if (expectedRole && current.role !== expectedRole) {
    window.location.replace(dashboardUrlForRole(current.role));
    return null;
  }
  return current;
}

// ---- Auth & Role guard: bounce back to login or user's authorized workspace ----
const session = enforceSessionAndRole();

// Re-verify session when restored from browser back-forward cache (e.g. Back after Logout)
window.addEventListener('pageshow', () => {
  enforceSessionAndRole();
});

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatTime12Shared(hhmm) {
  if (!hhmm || typeof hhmm !== 'string' || !hhmm.includes(':')) return '';
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${suffix}`;
}

function formatLongDateShared(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return 'TBD';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const [y, m, d] = parts;
  return new Date(y, m - 1, d).toLocaleDateString('en-PH', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  });
}

// Icon-only table row action button. The icon itself comes from the
// existing CSS `::before` background keyed off data-action/.danger (see
// dashboard.css), so this just wires up the button shell, a hover tooltip,
// and an accessible name for screen readers - no visible text label.
const SHORT_ACTION_LABELS = {
  details: 'View',
  edit: 'Edit',
  archive: 'Archive',
  unarchive: 'Restore',
  fulfill: 'Fulfill',
  cancel: 'Cancel',
  print: 'Print',
  confirm: 'Confirm',
  revert: 'Revert',
  delete: 'Delete'
};

function makeIconRowBtn({ action, label, extraClass }) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'row-btn' + (extraClass ? ' ' + extraClass : '');
  btn.dataset.action = action;
  btn.dataset.shortLabel = SHORT_ACTION_LABELS[action] || label;
  btn.title = label;
  btn.setAttribute('aria-label', label);
  return btn;
}

function initials(name) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  return parts.slice(0, 2).map((p) => p[0].toUpperCase()).join('');
}

function ordinalSuffix(day) {
  if (day > 3 && day < 21) return 'th';
  switch (day % 10) {
    case 1: return 'st';
    case 2: return 'nd';
    case 3: return 'rd';
    default: return 'th';
  }
}

function formatDateTime(date) {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = date.getDate();
  const dayName = days[date.getDay()];
  const monthName = months[date.getMonth()];
  const year = date.getFullYear();

  let hours = date.getHours();
  const minutes = date.getMinutes().toString().padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  if (hours === 0) hours = 12;

  return `${dayName} ${monthName} ${day}${ordinalSuffix(day)}, ${year} ${hours}:${minutes} ${ampm}`;
}

function updateClock() {
  const el = document.getElementById('current-datetime');
  if (!el) return;
  el.textContent = formatDateTime(new Date());
}

function toggleDropdown(panel, trigger) {
  if (!panel) return;
  const isHidden = panel.hasAttribute('hidden');
  document.querySelectorAll('.dropdown-panel').forEach((p) => p.setAttribute('hidden', ''));
  document.querySelectorAll('[aria-expanded]').forEach((t) => t.setAttribute('aria-expanded', 'false'));
  if (isHidden) {
    panel.removeAttribute('hidden');
    if (trigger) trigger.setAttribute('aria-expanded', 'true');
  }
}

function closeAllDropdowns() {
  document.querySelectorAll('.dropdown-panel').forEach((p) => p.setAttribute('hidden', ''));
  document.querySelectorAll('[aria-expanded]').forEach((t) => t.setAttribute('aria-expanded', 'false'));
}

function showToast(message) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.innerHTML = '';

  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('width', '20');
  icon.setAttribute('height', '20');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('fill', 'none');
  icon.setAttribute('stroke', 'currentColor');
  icon.setAttribute('stroke-width', '2.5');
  icon.setAttribute('stroke-linecap', 'round');
  icon.setAttribute('stroke-linejoin', 'round');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M20 6 9 17l-5-5');
  icon.appendChild(path);

  const text = document.createElement('span');
  text.textContent = message;

  toast.appendChild(icon);
  toast.appendChild(text);
  toast.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toast.classList.remove('show'), 2600);
}

/**
 * Accessible confirmation dialog used in place of window.confirm() for
 * destructive/state-changing actions (delete, archive). Returns a Promise
 * that resolves true/false. Built with textContent (never innerHTML) for
 * any caller-supplied strings since patient names are user-entered data.
 */
function confirmDialog({ title, message, confirmLabel, cancelLabel, danger }) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'confirm-overlay';

    const dialog = document.createElement('div');
    dialog.className = 'confirm-dialog';
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-modal', 'true');

    const icon = document.createElement('div');
    icon.className = 'confirm-icon' + (danger ? ' confirm-icon-danger' : '');
    icon.innerHTML = danger
      ? '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4"></path><path d="M12 17h.01"></path><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"></path></svg>'
      : '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><path d="M12 16v-4"></path><path d="M12 8h.01"></path></svg>';

    const heading = document.createElement('h2');
    heading.textContent = title;

    const body = document.createElement('p');
    body.textContent = message;

    const actions = document.createElement('div');
    actions.className = 'confirm-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'ghost-btn';
    cancelBtn.textContent = cancelLabel || 'Cancel';

    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.className = danger ? 'danger-btn' : 'primary-btn';
    okBtn.textContent = confirmLabel || 'Yes, Continue';

    actions.appendChild(cancelBtn);
    actions.appendChild(okBtn);
    dialog.appendChild(icon);
    dialog.appendChild(heading);
    dialog.appendChild(body);
    dialog.appendChild(actions);
    overlay.appendChild(dialog);
    document.body.appendChild(overlay);
    okBtn.focus();

    function cleanup(result) {
      document.removeEventListener('keydown', onKeydown);
      overlay.remove();
      resolve(result);
    }
    function onKeydown(e) {
      if (e.key === 'Escape') cleanup(false);
    }

    document.addEventListener('keydown', onKeydown);
    cancelBtn.addEventListener('click', () => cleanup(false));
    okBtn.addEventListener('click', () => cleanup(true));
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) cleanup(false);
    });
  });
}

/**
 * Patient Information Modal
 * Displays comprehensive patient details, prescriptions history, and consultation schedule.
 */
function showPatientDetailsModal(patientInput) {
  if (!patientInput) return;
  const patient = (typeof PatientStore !== 'undefined' && patientInput.id && PatientStore.getById(patientInput.id))
    || patientInput;
  const existing = document.getElementById('patient-details-modal');
  if (existing) existing.remove();

  const previouslyFocused = document.activeElement;
  const prescriptions = Array.isArray(patient.prescriptions) ? patient.prescriptions : [];
  const d = patient.details || {};
  const ec = d.emergencyContact || {};
  const computedAge = (typeof calcAge === 'function' && d.birthdate) ? calcAge(d.birthdate) : null;
  const displayAge = computedAge !== null
    ? `${computedAge} years old`
    : (patient.age ? `${patient.age} years old` : 'Not specified');

  const overlay = document.createElement('div');
  overlay.id = 'patient-details-modal';
  overlay.className = 'patient-modal-overlay';

  const modal = document.createElement('div');
  modal.className = 'patient-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'patient-modal-heading');

  // Header
  const header = document.createElement('div');
  header.className = 'patient-modal-header';

  const userBlock = document.createElement('div');
  userBlock.className = 'patient-modal-user-block';

  const avatar = document.createElement('div');
  avatar.className = 'patient-modal-avatar';
  avatar.textContent = initials(patient.name || patient.username);

  const nameGroup = document.createElement('div');
  nameGroup.className = 'patient-modal-name-group';
  const nameHeading = document.createElement('h2');
  nameHeading.id = 'patient-modal-heading';
  nameHeading.className = 'patient-modal-name';
  nameHeading.textContent = patient.name || patient.username;

  const metaRow = document.createElement('div');
  metaRow.className = 'patient-modal-meta';

  const userTag = document.createElement('span');
  userTag.className = 'patient-modal-username';
  userTag.textContent = `@${patient.username}`;

  const statusBadge = document.createElement('span');
  statusBadge.className = `status-pill ${patient.archived ? 'archived' : 'active'}`;
  statusBadge.textContent = patient.archived ? 'Archived' : 'Active';

  metaRow.appendChild(userTag);
  metaRow.appendChild(statusBadge);
  nameGroup.appendChild(nameHeading);
  nameGroup.appendChild(metaRow);
  userBlock.appendChild(avatar);
  userBlock.appendChild(nameGroup);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'modal-close-btn';
  closeBtn.setAttribute('aria-label', 'Close');
  closeBtn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
  closeBtn.addEventListener('click', close);

  header.appendChild(userBlock);
  header.appendChild(closeBtn);
  modal.appendChild(header);

  // Details & Credentials Grid
  const grid = document.createElement('div');
  grid.className = 'patient-details-grid';

  const heightWeight = (d.heightCm || d.weightKg)
    ? `${d.heightCm ? d.heightCm + ' cm' : '-'} / ${d.weightKg ? d.weightKg + ' kg' : '-'}`
    : 'Not recorded';
  const ecSummary = ec.name
    ? `${ec.name}${ec.relationship ? ' (' + ec.relationship + ')' : ''}${ec.contactNumber ? ' · ' + ec.contactNumber : ''}`
    : 'Not recorded';

  const fields = [
    { label: 'Username', value: patient.username || '-' },
    { label: 'Age / Sex', value: d.sex ? `${displayAge} · ${d.sex}` : displayAge },
    { label: 'Birthdate', value: d.birthdate || 'Not recorded' },
    { label: 'Contact Number', value: d.contactNumber || 'Not recorded' },
    { label: 'Barangay Address', value: patient.address || 'Not specified', full: true },
    { label: 'Blood Type', value: d.bloodType || 'Unknown' },
    { label: 'Height / Weight', value: heightWeight },
    { label: 'Allergies', value: (d.allergies && d.allergies.length) ? d.allergies.join(', ') : 'None recorded', full: true },
    { label: 'Existing Conditions', value: (d.conditions && d.conditions.length) ? d.conditions.join(', ') : 'None recorded', full: true },
    { label: 'Maintenance Medicines', value: (d.maintenanceMeds && d.maintenanceMeds.length) ? d.maintenanceMeds.join(', ') : 'None recorded', full: true },
    { label: 'Emergency Contact', value: ecSummary, full: true }
  ];

  fields.forEach(f => {
    const box = document.createElement('div');
    box.className = 'patient-detail-box' + (f.full ? ' patient-detail-box--full' : '');
    const lbl = document.createElement('div');
    lbl.className = 'patient-detail-label';
    lbl.textContent = f.label;
    const val = document.createElement('div');
    val.className = 'patient-detail-val';
    val.textContent = f.value;
    box.appendChild(lbl);
    box.appendChild(val);
    grid.appendChild(box);
  });

  if (session && session.role === 'admin') {
    const pwdBox = document.createElement('div');
    pwdBox.className = 'patient-detail-box patient-detail-box--full';
    const pwdLbl = document.createElement('div');
    pwdLbl.className = 'patient-detail-label';
    pwdLbl.textContent = 'Account Password';

    const pwdRow = document.createElement('div');
    pwdRow.className = 'patient-detail-secret-row';

    const pwdVal = document.createElement('div');
    pwdVal.className = 'patient-detail-val';
    const realPwd = patient.password || 'Not set';
    let revealed = false;
    pwdVal.textContent = patient.password ? '••••••••' : 'Not set';

    pwdRow.appendChild(pwdVal);

    if (patient.password) {
      const revealBtn = document.createElement('button');
      revealBtn.type = 'button';
      revealBtn.className = 'patient-secret-toggle-btn';
      revealBtn.textContent = 'Show';
      revealBtn.addEventListener('click', () => {
        revealed = !revealed;
        pwdVal.textContent = revealed ? realPwd : '••••••••';
        revealBtn.textContent = revealed ? 'Hide' : 'Show';
      });
      pwdRow.appendChild(revealBtn);
    }

    pwdBox.appendChild(pwdLbl);
    pwdBox.appendChild(pwdRow);
    grid.appendChild(pwdBox);
  }
  modal.appendChild(grid);

  // Prescriptions Section
  const rxSection = document.createElement('div');
  rxSection.className = 'patient-history-section';
  const rxTitle = document.createElement('h3');
  rxTitle.className = 'patient-history-title';
  rxTitle.innerHTML = `Prescriptions Record <span class="patient-history-count">${prescriptions.length}</span>`;
  rxSection.appendChild(rxTitle);

  if (prescriptions.length === 0) {
    const emptyRx = document.createElement('div');
    emptyRx.className = 'patient-history-empty';
    emptyRx.textContent = 'No prescription records logged.';
    rxSection.appendChild(emptyRx);
  } else {
    const rxList = document.createElement('div');
    rxList.className = 'patient-history-list';
    prescriptions.forEach(rx => {
      const item = document.createElement('div');
      item.className = 'patient-history-item';
      const main = document.createElement('div');
      main.className = 'patient-history-item-main';
      const t = document.createElement('div');
      t.className = 'patient-history-item-title';
      const s = document.createElement('div');
      s.className = 'patient-history-item-sub';

      if (Array.isArray(rx.medicines) && rx.medicines.length > 0) {
        t.textContent = rx.medicines.map((m) => `${m.name} (${m.dose} ${m.unit})`).join(', ');
        const metaParts = [];
        if (rx.dateGiven) metaParts.push(rx.dateGiven);
        if (rx.doctorName) metaParts.push(rx.doctorName);
        s.textContent = metaParts.join(' · ') || 'Prescribed regimen';
        main.appendChild(t);
        main.appendChild(s);

        const pill = document.createElement('span');
        pill.className = 'status-pill fulfilled';
        pill.textContent = `${rx.medicines.length} med${rx.medicines.length === 1 ? '' : 's'}`;
        item.appendChild(main);
        item.appendChild(pill);
      } else {
        t.textContent = rx.medicine || 'Prescription';
        s.textContent = rx.notes ? `Instructions: ${rx.notes}` : 'Standard regimen';
        main.appendChild(t);
        main.appendChild(s);

        const pill = document.createElement('span');
        pill.className = `status-pill ${rx.status === 'fulfilled' ? 'fulfilled' : 'requested'}`;
        pill.textContent = rx.status === 'fulfilled' ? 'Fulfilled' : 'Requested';
        item.appendChild(main);
        item.appendChild(pill);
      }

      rxList.appendChild(item);
    });
    rxSection.appendChild(rxList);
  }
  modal.appendChild(rxSection);

  // Actions Footer
  const actions = document.createElement('div');
  actions.className = 'patient-modal-actions';

  if (session && session.role === 'admin' && typeof openPatientForm === 'function') {
    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'primary-btn';
    editBtn.textContent = 'Edit Patient Record';
    editBtn.addEventListener('click', () => {
      close();
      openPatientForm(patient);
    });
    actions.appendChild(editBtn);
  }

  const closeFootBtn = document.createElement('button');
  closeFootBtn.type = 'button';
  closeFootBtn.className = 'ghost-btn';
  closeFootBtn.textContent = 'Close';
  closeFootBtn.addEventListener('click', close);
  actions.appendChild(closeFootBtn);

  modal.appendChild(actions);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
  closeBtn.focus();

  function close() {
    document.removeEventListener('keydown', onKey);
    overlay.remove();
    if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
      previouslyFocused.focus();
    }
  }
  function onKey(e) {
    if (e.key === 'Escape') close();
  }
  document.addEventListener('keydown', onKey);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
}

/**
 * Barangay Health Event Details Modal
 * Opens when an event chip on the calendar or an event row in the table is clicked.
 */
function showEventDetailsModal(ev) {
  if (!ev) return;
  const existing = document.getElementById('event-details-modal');
  if (existing) existing.remove();

  const previouslyFocused = document.activeElement;
  const overlay = document.createElement('div');
  overlay.id = 'event-details-modal';
  overlay.className = 'appt-modal-overlay';

  const modal = document.createElement('div');
  modal.className = 'appt-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'event-modal-heading');

  const header = document.createElement('div');
  header.className = 'appt-modal-header';
  const heading = document.createElement('h3');
  heading.id = 'event-modal-heading';
  heading.textContent = ev.title || 'Health Event';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'modal-close-btn';
  closeBtn.setAttribute('aria-label', 'Close');
  closeBtn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
  closeBtn.addEventListener('click', close);

  header.appendChild(heading);
  header.appendChild(closeBtn);
  modal.appendChild(header);

  const body = document.createElement('div');
  body.className = 'appt-modal-body';

  const startStr = formatTime12Shared(ev.startTime || ev.time);
  const endStr = ev.endTime ? formatTime12Shared(ev.endTime) : '';
  const timeText = endStr ? `${startStr} – ${endStr}` : (startStr || 'TBD');

  const infoItems = [
    {
      label: 'Date',
      val: formatLongDateShared(ev.date),
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>'
    },
    {
      label: 'Time',
      val: timeText,
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>'
    },
    {
      label: 'Location',
      val: ev.location || 'Barangay 386 Health Center',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>'
    },
    {
      label: 'Who Should Attend',
      val: ev.audience || 'All Barangay 386 Residents',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>'
    }
  ];

  if (ev.notes) {
    infoItems.push({
      label: 'Notes & Reminders',
      val: ev.notes,
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>'
    });
  }

  infoItems.forEach((item) => {
    const row = document.createElement('div');
    row.className = 'appt-info-row';
    const ic = document.createElement('div');
    ic.className = 'appt-info-icon';
    ic.innerHTML = item.icon;
    const content = document.createElement('div');
    content.className = 'appt-info-content';
    const lbl = document.createElement('div');
    lbl.className = 'appt-info-label';
    lbl.textContent = item.label;
    const v = document.createElement('div');
    v.className = 'appt-info-val';
    v.textContent = item.val;
    content.appendChild(lbl);
    content.appendChild(v);
    row.appendChild(ic);
    row.appendChild(content);
    body.appendChild(row);
  });
  modal.appendChild(body);

  const actions = document.createElement('div');
  actions.className = 'appt-modal-actions';

  const closeFootBtn = document.createElement('button');
  closeFootBtn.type = 'button';
  closeFootBtn.className = 'ghost-btn';
  closeFootBtn.textContent = 'Close';
  closeFootBtn.addEventListener('click', close);
  actions.appendChild(closeFootBtn);

  modal.appendChild(actions);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
  closeBtn.focus();

  function close() {
    document.removeEventListener('keydown', onKey);
    overlay.remove();
    if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
      previouslyFocused.focus();
    }
  }
  function onKey(e) {
    if (e.key === 'Escape') close();
  }
  document.addEventListener('keydown', onKey);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
}

/**
 * Appointment Details Modal
 * Opens when an appointment chip or schedule item is clicked in calendar or list.
 */
function showAppointmentDetailsModal(appt, userRole, onUpdate) {
  if (!appt) return;
  const existing = document.getElementById('appt-details-modal');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'appt-details-modal';
  overlay.className = 'appt-modal-overlay';

  const modal = document.createElement('div');
  modal.className = 'appt-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');

  const header = document.createElement('div');
  header.className = 'appt-modal-header';
  const heading = document.createElement('h3');
  heading.textContent = 'Consultation Appointment';

  const closeBtn = document.createElement('button');
  closeBtn.className = 'modal-close-btn';
  closeBtn.setAttribute('aria-label', 'Close');
  closeBtn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
  closeBtn.addEventListener('click', close);

  header.appendChild(heading);
  header.appendChild(closeBtn);
  modal.appendChild(header);

  const body = document.createElement('div');
  body.className = 'appt-modal-body';

  const infoItems = [
    {
      label: 'Patient',
      val: appt.patientName || appt.patientUsername || 'Unknown',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>'
    },
    {
      label: 'Date & Time',
      val: `${appt.date || 'TBD'} at ${appt.time || 'TBD'}`,
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>'
    },
    {
      label: 'Reason for Visit',
      val: appt.reason || 'General Consultation',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>'
    },
    {
      label: 'Status',
      val: (appt.status || 'requested').toUpperCase(),
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 14 14"></polyline></svg>'
    }
  ];

  infoItems.forEach(item => {
    const row = document.createElement('div');
    row.className = 'appt-info-row';
    const ic = document.createElement('div');
    ic.className = 'appt-info-icon';
    ic.innerHTML = item.icon;
    const content = document.createElement('div');
    content.className = 'appt-info-content';
    const lbl = document.createElement('div');
    lbl.className = 'appt-info-label';
    lbl.textContent = item.label;
    const v = document.createElement('div');
    v.className = 'appt-info-val';
    v.textContent = item.val;
    content.appendChild(lbl);
    content.appendChild(v);
    row.appendChild(ic);
    row.appendChild(content);
    body.appendChild(row);
  });
  modal.appendChild(body);

  const actions = document.createElement('div');
  actions.className = 'appt-modal-actions';

  const role = userRole || (session ? session.role : '');
  if ((role === 'staff' || role === 'admin') && appt.status === 'requested') {
    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = 'primary-btn';
    confirmBtn.textContent = 'Confirm Appointment';
    confirmBtn.addEventListener('click', () => {
      if (typeof PatientStore !== 'undefined' && PatientStore.confirmAppointment) {
        PatientStore.confirmAppointment(appt.patientId, appt.id);
        showToast('Appointment confirmed.');
        if (typeof onUpdate === 'function') onUpdate();
        close();
      }
    });
    actions.appendChild(confirmBtn);
  }

  if ((role === 'staff' || role === 'admin') && appt.status !== 'cancelled') {
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'ghost-btn';
    cancelBtn.style.color = 'var(--red-primary)';
    cancelBtn.textContent = 'Cancel Appointment';
    cancelBtn.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Cancel appointment?',
        message: `Are you sure you want to cancel the appointment for ${appt.patientName || appt.patientUsername}?`,
        confirmLabel: 'Yes, Cancel Appointment',
        danger: true
      });
      if (ok) {
        if (typeof PatientStore !== 'undefined' && PatientStore.cancelAppointment) {
          PatientStore.cancelAppointment(appt.id);
          showToast('Appointment cancelled.');
          if (typeof onUpdate === 'function') onUpdate();
          close();
        }
      }
    });
    actions.appendChild(cancelBtn);
  }

  const closeFootBtn = document.createElement('button');
  closeFootBtn.type = 'button';
  closeFootBtn.className = 'ghost-btn';
  closeFootBtn.textContent = 'Close';
  closeFootBtn.addEventListener('click', close);
  actions.appendChild(closeFootBtn);

  modal.appendChild(actions);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  function close() {
    document.removeEventListener('keydown', onKey);
    overlay.remove();
  }
  function onKey(e) {
    if (e.key === 'Escape') close();
  }
  document.addEventListener('keydown', onKey);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
}

/**
 * Prescription Details & Printable Slip Modal
 */
function showPrescriptionDetailsModal(rx, role, onUpdate) {
  if (!rx) return;
  const existing = document.getElementById('prescription-details-modal');
  if (existing) existing.remove();

  const previouslyFocused = document.activeElement;
  const overlay = document.createElement('div');
  overlay.id = 'prescription-details-modal';
  overlay.className = 'appt-modal-overlay';

  const modal = document.createElement('div');
  modal.className = 'appt-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'rx-modal-heading');

  const header = document.createElement('div');
  header.className = 'appt-modal-header';

  const titleGroup = document.createElement('div');
  const title = document.createElement('h3');
  title.id = 'rx-modal-heading';
  title.className = 'appt-modal-title';
  title.textContent = 'Prescription Details';

  const sub = document.createElement('p');
  sub.className = 'appt-modal-sub';
  sub.textContent = 'Barangay 386 Health Center Dispensary';

  titleGroup.appendChild(title);
  titleGroup.appendChild(sub);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'modal-close-btn';
  closeBtn.setAttribute('aria-label', 'Close modal');
  closeBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
  closeBtn.addEventListener('click', close);

  header.appendChild(titleGroup);
  header.appendChild(closeBtn);
  modal.appendChild(header);

  // Body
  const body = document.createElement('div');
  body.className = 'appt-modal-body';

  const grid = document.createElement('div');
  grid.className = 'appt-info-grid';

  function addField(label, value, isFullWidth = false, isPill = false) {
    const item = document.createElement('div');
    item.className = 'appt-info-item' + (isFullWidth ? ' appt-info-item--full' : '');
    const lbl = document.createElement('span');
    lbl.className = 'appt-info-label';
    lbl.textContent = label;
    item.appendChild(lbl);

    if (isPill) {
      const pill = document.createElement('span');
      pill.className = `status-pill ${value === 'fulfilled' ? 'fulfilled' : 'requested'}`;
      pill.textContent = value === 'fulfilled' ? 'Fulfilled' : 'Requested';
      item.appendChild(pill);
    } else {
      const val = document.createElement('span');
      val.className = 'appt-info-val';
      val.textContent = value || '-';
      item.appendChild(val);
    }
    grid.appendChild(item);
  }

  addField('Patient', rx.patientName || rx.patientUsername || 'Resident', true);
  if (Array.isArray(rx.medicines) && rx.medicines.length > 0) {
    addField('Date Given', rx.dateGiven ? formatLongDateShared(rx.dateGiven) : '-');
    addField('Doctor', rx.doctorName || '-');
    if (rx.eventId && typeof EventStore !== 'undefined') {
      const ev = EventStore.getById(rx.eventId);
      if (ev) addField('Linked Event', `${ev.title} (${ev.date})`, true);
    }

    const medItem = document.createElement('div');
    medItem.className = 'appt-info-item appt-info-item--full';
    const medLbl = document.createElement('span');
    medLbl.className = 'appt-info-label';
    medLbl.textContent = `Prescribed Medicines (${rx.medicines.length})`;
    medItem.appendChild(medLbl);

    const medList = document.createElement('ol');
    medList.className = 'rx-modal-med-list';
    rx.medicines.forEach((m) => {
      const li = document.createElement('li');
      li.className = 'rx-modal-med-item';

      const medName = document.createElement('div');
      medName.className = 'rx-modal-med-name';
      medName.textContent = m.name;

      const medMeta = document.createElement('div');
      medMeta.className = 'rx-modal-med-meta';
      medMeta.textContent = `${m.dose} ${m.unit} · ${m.timesPerDay}x/day · ${m.days} day${m.days === 1 ? '' : 's'}`;

      li.appendChild(medName);
      li.appendChild(medMeta);

      if (m.note) {
        const medNote = document.createElement('div');
        medNote.className = 'rx-modal-med-note';
        medNote.textContent = `Note: ${m.note}`;
        li.appendChild(medNote);
      }
      medList.appendChild(li);
    });
    medItem.appendChild(medList);
    grid.appendChild(medItem);
  } else {
    addField('Status', rx.status, false, true);
    addField('Medicine', rx.medicine, true);
    addField('Notes / Dosage', rx.notes || 'As prescribed by doctor', true);
    if (rx.dateFulfilled) {
      addField('Fulfilled Date', new Date(rx.dateFulfilled).toLocaleString(), true);
    }
  }

  body.appendChild(grid);
  modal.appendChild(body);

  // Actions (secondary on left, primary on right)
  const actions = document.createElement('div');
  actions.className = 'appt-modal-actions';

  const closeFootBtn = document.createElement('button');
  closeFootBtn.type = 'button';
  closeFootBtn.className = 'ghost-btn';
  closeFootBtn.textContent = 'Close';
  closeFootBtn.addEventListener('click', close);
  actions.appendChild(closeFootBtn);

  if ((role === 'staff' || role === 'admin') && rx.status === 'requested') {
    const fulfillBtn = document.createElement('button');
    fulfillBtn.type = 'button';
    fulfillBtn.className = 'primary-btn';
    fulfillBtn.style.background = '#065F28';
    fulfillBtn.textContent = 'Fulfill Prescription';
    fulfillBtn.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Fulfill Prescription?',
        message: `Confirm that ${rx.medicine || 'this medicine'} has been dispensed to ${rx.patientName || 'the patient'}.`,
        confirmLabel: 'Yes, Fulfill'
      });
      if (!ok) return;
      if (typeof PatientStore !== 'undefined' && PatientStore.fulfillPrescription) {
        PatientStore.fulfillPrescription(rx.patientId, rx.id);
        if (typeof showToast === 'function') showToast('Prescription fulfilled.');
        if (typeof onUpdate === 'function') onUpdate();
        close();
      }
    });
    actions.appendChild(fulfillBtn);
  }

  const printBtn = document.createElement('button');
  printBtn.type = 'button';
  printBtn.className = 'primary-btn';
  printBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg><span>Print Slip</span>';
  printBtn.addEventListener('click', () => {
    printPrescriptionSlip(rx);
  });
  actions.appendChild(printBtn);

  modal.appendChild(actions);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
  closeBtn.focus();

  function close() {
    document.removeEventListener('keydown', onKey);
    overlay.remove();
    if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
      previouslyFocused.focus();
    }
  }
  function onKey(e) {
    if (e.key === 'Escape') close();
  }
  document.addEventListener('keydown', onKey);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
}

function printPrescriptionSlip(rx) {
  const printWindow = window.open('', '_blank', 'width=650,height=600');
  if (!printWindow) {
    showToast('Please allow popups to print prescription slips.');
    return;
  }
  const dateStr = rx.dateGiven
    ? formatLongDateShared(rx.dateGiven)
    : new Date().toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' });
  const safePatient = escapeHtml(rx.patientName || rx.patientUsername || 'Resident');
  const safeDoctor = escapeHtml(rx.doctorName || 'Attending Health Staff / Officer');

  let rxContentHtml = '';
  if (Array.isArray(rx.medicines) && rx.medicines.length > 0) {
    const items = rx.medicines.map((m, idx) => {
      const medName = escapeHtml(m.name);
      const medRegimen = escapeHtml(`${m.dose} ${m.unit} · ${m.timesPerDay}x a day · ${m.days} day${m.days === 1 ? '' : 's'}`);
      const medNote = m.note ? `<div class="notes">Note: ${escapeHtml(m.note)}</div>` : '';
      return `<div class="med-item"><div class="medicine">${idx + 1}. ${medName}</div><div class="notes">${medRegimen}</div>${medNote}</div>`;
    }).join('');
    rxContentHtml = items;
  } else {
    rxContentHtml = `
      <div class="medicine">${escapeHtml(rx.medicine || 'Prescription')}</div>
      <div class="notes"><strong>Instructions:</strong> ${escapeHtml(rx.notes || 'Take as directed by health officer.')}</div>
    `;
  }

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Prescription Slip - ${safePatient}</title>
      <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 30px; color: #111827; }
        .header { text-align: center; border-bottom: 2px solid #1B2A80; padding-bottom: 12px; margin-bottom: 24px; }
        .header h1 { margin: 0; color: #1B2A80; font-size: 20px; text-transform: uppercase; }
        .header p { margin: 4px 0 0; color: #4B5563; font-size: 13px; font-weight: 600; }
        .info-row { display: flex; justify-content: space-between; margin-bottom: 16px; font-size: 14px; gap: 16px; }
        .rx-box { border: 1.5px solid #D1D5DB; border-radius: 8px; padding: 20px; background: #F9FAFB; margin-bottom: 24px; }
        .rx-symbol { font-size: 32px; font-weight: bold; font-family: serif; color: #1B2A80; line-height: 1; margin-bottom: 10px; }
        .med-item { padding: 8px 0; border-bottom: 1px solid #E5E7EB; }
        .med-item:last-child { border-bottom: none; }
        .medicine { font-size: 17px; font-weight: bold; color: #000; margin-bottom: 4px; }
        .notes { font-size: 14px; color: #374151; line-height: 1.5; }
        .footer { margin-top: 40px; display: flex; justify-content: space-between; align-items: flex-end; font-size: 12px; }
        .sig-line { border-top: 1px solid #9CA3AF; width: 220px; text-align: center; padding-top: 6px; }
        @media print { button { display: none; } }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>Barangay 386 Health Center</h1>
        <p>Metro Manila · Dispensary & Medical Care Services</p>
      </div>
      <div class="info-row">
        <div><strong>Patient:</strong> ${safePatient}</div>
        <div><strong>Date:</strong> ${escapeHtml(dateStr)}</div>
      </div>
      <div class="rx-box">
        <div class="rx-symbol">&#8478;</div>
        ${rxContentHtml}
      </div>
      <div class="footer">
        <div>Official Barangay 386 Medical Record Slip</div>
        <div class="sig-line">${safeDoctor}</div>
      </div>
      <script>window.onload = function() { window.print(); };</script>
    </body>
    </html>
  `);
  printWindow.document.close();
}

function switchView(viewName) {
  closeAllDropdowns();
  document.querySelectorAll('.view').forEach((v) => v.setAttribute('hidden', ''));
  const target = document.getElementById(`view-${viewName}`);
  if (target) target.removeAttribute('hidden');

  document.querySelectorAll('.nav-item[data-view]').forEach((item) => {
    item.classList.toggle('active', item.dataset.view === viewName);
  });

  const mainEl = document.querySelector('.main');
  if (mainEl) mainEl.scrollTop = 0;

  document.dispatchEvent(new CustomEvent('kalinga:viewchange', { detail: { view: viewName } }));
}

document.addEventListener('DOMContentLoaded', () => {
  // Populate profile info from session
  const chipName = document.querySelectorAll('.chip-name');
  const chipRole = document.querySelectorAll('.chip-role');
  const roleBadges = document.querySelectorAll('.role-badge');
  const panelEmail = document.getElementById('panel-email');

  if (session) {
    const roleLabel = ROLE_LABELS[session.role] || 'User';
    const roleBadge = ROLE_BADGES[session.role] || 'USER';

    chipName.forEach((el) => (el.textContent = session.name || session.username));
    chipRole.forEach((el) => (el.textContent = roleLabel));
    roleBadges.forEach((el) => (el.textContent = roleBadge));
    if (panelEmail) panelEmail.textContent = session.username;

    const profileUsername = document.getElementById('profile-username');
    const profileRole = document.getElementById('profile-role');
    const profileDisplayName = document.getElementById('profile-display-name');
    const profileHandle = document.getElementById('profile-handle');
    const profileAvatar = document.getElementById('profile-avatar');
    if (profileUsername) profileUsername.textContent = session.username;
    if (profileRole) profileRole.textContent = roleLabel;
    if (profileDisplayName) profileDisplayName.textContent = session.name || session.username;
    if (profileHandle) profileHandle.textContent = `@${session.username}`;
    if (profileAvatar) profileAvatar.textContent = initials(session.name || session.username);
  }

  // Clock
  updateClock();
  setInterval(updateClock, 1000);

  // Nav view switching
  document.querySelectorAll('.nav-item[data-view]').forEach((item) => {
    item.addEventListener('click', () => switchView(item.dataset.view));
  });

  // Profile dropdown
  const profileChip = document.getElementById('profile-chip');
  const profilePanel = document.getElementById('profile-dropdown');
  if (profileChip && profilePanel) {
    profileChip.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleDropdown(profilePanel, profileChip);
    });
  }

  // Notification dropdown
  const notifBtn = document.getElementById('notif-btn');
  const notifPanel = document.getElementById('notif-dropdown');
  if (notifBtn && notifPanel) {
    notifBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleDropdown(notifPanel, notifBtn);
    });
  }

  document.addEventListener('click', closeAllDropdowns);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAllDropdowns();
  });
  document.querySelectorAll('.dropdown-panel').forEach((p) => p.addEventListener('click', (e) => e.stopPropagation()));

  // Profile settings link -> switch to profile view
  document.querySelectorAll('[data-action="profile-settings"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      closeAllDropdowns();
      switchView('profile');
    });
  });

  // Logout
  document.querySelectorAll('[data-action="logout"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      clearSession();
      window.location.href = '/index.html';
    });
  });

  // Placeholder action buttons (no backend yet) -> friendly toast instead of dead click
  document.querySelectorAll('[data-action="not-ready"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      showToast('No data yet — this will be available once records are added.');
    });
  });

  // Sidebar Collapse Toggle
  const appContainer = document.querySelector('.app');
  const sidebarToggleBtn = document.getElementById('sidebar-toggle-btn');
  const brandHeader = document.querySelector('.brand');
  const SIDEBAR_COLLAPSED_KEY = 'kalinga_sidebar_collapsed';

  function setSidebarCollapsed(collapsed) {
    if (!appContainer) return;
    if (collapsed) {
      appContainer.classList.add('sidebar-collapsed');
      if (sidebarToggleBtn) {
        sidebarToggleBtn.setAttribute('aria-expanded', 'false');
        sidebarToggleBtn.setAttribute('title', 'Expand sidebar');
      }
    } else {
      appContainer.classList.remove('sidebar-collapsed');
      if (sidebarToggleBtn) {
        sidebarToggleBtn.setAttribute('aria-expanded', 'true');
        sidebarToggleBtn.setAttribute('title', 'Collapse sidebar');
      }
    }
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? 'true' : 'false');
    } catch (e) {
      /* ignore */
    }
  }

  // Restore previous collapsed state on load
  try {
    if (localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true') {
      setSidebarCollapsed(true);
    }
  } catch (e) {
    /* ignore */
  }

  if (sidebarToggleBtn) {
    sidebarToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isCurrentlyCollapsed = appContainer ? appContainer.classList.contains('sidebar-collapsed') : false;
      setSidebarCollapsed(!isCurrentlyCollapsed);
    });
  }

  if (brandHeader) {
    brandHeader.addEventListener('click', () => {
      if (appContainer && appContainer.classList.contains('sidebar-collapsed')) {
        setSidebarCollapsed(false);
      }
    });
  }

  // Default view
  switchView('dashboard');

  // Clean up any previously stored color-scheme preference
  try {
    localStorage.removeItem('color-scheme');
  } catch (e) {
    /* ignore */
  }
});
