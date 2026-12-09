const SESSION_KEY = 'kalinga_session';

const ROLE_LABELS = {
  admin: 'Admin',
  staff: 'Staff',
  resident: 'Resident'
};

const ROLE_BADGES = {
  admin: 'ADMIN',
  staff: 'STAFF',
  resident: 'RESIDENT'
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

// Helper to check whether the current Staff user is still Active in StaffService
function isCurrentStaffActive() {
  if (!session || session.role !== 'staff') return true;
  if (typeof StaffService === 'undefined') return true;
  const rec = StaffService.getByUsername(session.username);
  return rec ? !!rec.active : true;
}

function getCurrentStaffRecord() {
  if (!session || session.role !== 'staff') return null;
  if (typeof StaffService === 'undefined') return null;
  return StaffService.getByUsername(session.username);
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
      label: 'Resident',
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

function renderNotificationsPanel() {
  const panel = document.getElementById('notif-dropdown');
  const btn = document.getElementById('notif-btn');
  if (!panel || !session || typeof NotificationService === 'undefined') return;

  const items = NotificationService.getForUser(session.role, session.username);
  const unreadCount = items.filter((n) => !n.read).length;

  const dot = btn ? btn.querySelector('.notif-dot') : null;
  if (dot) dot.style.display = unreadCount > 0 ? 'block' : 'none';

  let badge = document.getElementById('notif-unread-badge');
  if (btn) {
    if (!badge && unreadCount > 0) {
      badge = document.createElement('span');
      badge.id = 'notif-unread-badge';
      badge.className = 'notif-count-badge';
      btn.appendChild(badge);
    }
    if (badge) {
      badge.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
      badge.hidden = unreadCount === 0;
    }
  }

  panel.innerHTML = '';

  const header = document.createElement('div');
  header.className = 'notif-panel-header';
  const titleWrap = document.createElement('div');
  titleWrap.className = 'notif-panel-title-wrap';
  const title = document.createElement('span');
  title.className = 'notif-panel-title';
  title.textContent = 'Notifications';
  titleWrap.appendChild(title);
  if (unreadCount > 0) {
    const countPill = document.createElement('span');
    countPill.className = 'notif-panel-pill';
    countPill.textContent = `${unreadCount} unread`;
    titleWrap.appendChild(countPill);
  }
  header.appendChild(titleWrap);

  if (unreadCount > 0) {
    const markBtn = document.createElement('button');
    markBtn.type = 'button';
    markBtn.className = 'notif-mark-read-btn';
    markBtn.textContent = 'Mark all read';
    markBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      NotificationService.markAllAsRead(session.role, session.username);
      renderNotificationsPanel();
    });
    header.appendChild(markBtn);
  }
  panel.appendChild(header);

  if (items.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'notif-empty';
    empty.textContent = 'No notifications yet.';
    panel.appendChild(empty);
    return;
  }

  const list = document.createElement('div');
  list.className = 'notif-list';
  items.slice(0, 20).forEach((item) => {
    const btnItem = document.createElement('button');
    btnItem.type = 'button';
    btnItem.className = 'notif-item' + (item.read ? ' is-read' : ' is-unread');

    const topRow = document.createElement('div');
    topRow.className = 'notif-item-top';
    const itemTitle = document.createElement('span');
    itemTitle.className = 'notif-item-title';
    itemTitle.textContent = item.title;
    topRow.appendChild(itemTitle);
    if (!item.read) {
      const unreadDot = document.createElement('span');
      unreadDot.className = 'notif-item-dot';
      unreadDot.setAttribute('aria-label', 'Unread');
      topRow.appendChild(unreadDot);
    }

    const desc = document.createElement('p');
    desc.className = 'notif-item-desc';
    desc.textContent = item.description;

    const meta = document.createElement('span');
    meta.className = 'notif-item-meta';
    meta.textContent = `${item.date} · ${item.time}`;

    btnItem.append(topRow, desc, meta);
    btnItem.addEventListener('click', () => {
      NotificationService.markAsRead(item.id);
      closeAllDropdowns();
      renderNotificationsPanel();
      if (item.relatedView) {
        switchView(item.relatedView);
      }
      if (item.relatedRequestId && typeof RequestService !== 'undefined' && typeof openRequestReviewModal === 'function') {
        const req = RequestService.getById(item.relatedRequestId);
        if (req) {
          openRequestReviewModal(req, () => {
            document.dispatchEvent(new CustomEvent('kalinga:data-changed', { detail: { store: 'requests' } }));
          });
        }
      }
    });
    list.appendChild(btnItem);
  });
  panel.appendChild(list);
}

function printPrescriptionSlip(rx) {
  const printWindow = window.open('', '_blank', 'width=700,height=800');
  if (!printWindow) {
    showToast('Please allow popups to print prescription slips.');
    return;
  }
  const dateStr = rx.dateGiven
    ? formatLongDateShared(rx.dateGiven)
    : new Date().toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' });
  const printedOn = new Date().toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' });
  const safeResident = escapeHtml(rx.patientName || rx.patientUsername || 'Resident');
  const safeDoctor = escapeHtml(rx.doctorName || 'Not recorded');

  // Event: the saved name, or (for older prescriptions) the linked event's title
  let eventText = rx.eventName || '';
  if (!eventText && rx.eventId && typeof EventService !== 'undefined') {
    const ev = EventService.getById(rx.eventId);
    if (ev) eventText = ev.title;
  }
  const safeEvent = escapeHtml(eventText || 'Not recorded');
  const safeRef = escapeHtml(rx.rxCode || rx.id || '');

  // Medicines typed into the portal
  let rxContentHtml = '';
  if (Array.isArray(rx.medicines) && rx.medicines.length > 0) {
    rxContentHtml = rx.medicines.map((m, idx) => {
      const parts = [`${m.dose} ${m.unit}`, `${m.timesPerDay}x a day`, `${m.days} day${m.days === 1 ? '' : 's'}`];
      if (m.note) parts.push(m.note);
      return `<div class="med-item"><div class="medicine">${idx + 1}. ${escapeHtml(m.name)}</div><div class="notes">${escapeHtml(parts.join(' · '))}</div></div>`;
    }).join('');
  } else {
    rxContentHtml = `<div class="medicine">${escapeHtml(rx.medicine || 'Prescription')}</div>
      <div class="notes">${escapeHtml(rx.notes || 'Take as directed by health officer.')}</div>`;
  }

  // Uploaded photo of the doctor's signed prescription (the signature is on the paper)
  const safePhoto = typeof rx.photo === 'string' && /^(data:image\/|\/|https?:)/.test(rx.photo) ? escapeHtml(rx.photo) : '';
  const photoHtml = safePhoto
    ? `<img class="rx-photo" src="${safePhoto}" alt="Signed prescription from ${safeDoctor}">`
    : '<p class="no-photo">No signed prescription photo on file.</p>';

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Prescription - ${safeResident}</title>
      <style>
        @page { margin: 15mm; }
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 10px 24px; color: #111827; }
        .header { text-align: center; border-bottom: 2px solid #1B2A80; padding-bottom: 12px; margin-bottom: 18px; }
        .header h1 { margin: 0; color: #1B2A80; font-size: 20px; text-transform: uppercase; letter-spacing: 0.04em; }
        .header p { margin: 4px 0 0; color: #4B5563; font-size: 13px; font-weight: 600; }
        .info { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 20px; margin-bottom: 16px; font-size: 14px; }
        .info span { color: #4B5563; }
        .rx-box { border: 1.5px solid #D1D5DB; border-radius: 8px; padding: 16px 20px; background: #F9FAFB; }
        .rx-symbol { font-size: 30px; font-weight: bold; font-family: serif; color: #1B2A80; line-height: 1; margin-bottom: 8px; }
        .med-item { padding: 8px 0; border-bottom: 1px solid #E5E7EB; }
        .med-item:last-child { border-bottom: none; }
        .medicine { font-size: 16px; font-weight: bold; color: #000; margin-bottom: 3px; }
        .notes { font-size: 14px; color: #374151; line-height: 1.5; }
        .photo-title { margin: 20px 0 8px; font-size: 12px; font-weight: 700; letter-spacing: 0.05em; color: #1B2A80; text-transform: uppercase; }
        .rx-photo { display: block; max-width: 100%; max-height: 120mm; margin: 0 auto; border: 1px solid #D1D5DB; border-radius: 4px; }
        .no-photo { font-style: italic; color: #6B7280; font-size: 13px; }
        .footer { display: flex; justify-content: space-between; border-top: 1px solid #9CA3AF; margin-top: 20px; padding-top: 6px; font-size: 11px; color: #4B5563; }
        .rx-box, .rx-photo { break-inside: avoid; }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>Barangay 386 Health Center</h1>
        <p>Quiapo, Manila · LINKod Portal</p>
      </div>
      <div class="info">
        <div><span>Resident:</span> ${safeResident}</div>
        <div><span>Date given:</span> ${escapeHtml(dateStr)}</div>
        <div><span>Doctor:</span> ${safeDoctor}</div>
        <div><span>Event:</span> ${safeEvent}</div>
      </div>
      <div class="rx-box">
        <div class="rx-symbol">&#8478;</div>
        ${rxContentHtml}
      </div>
      <p class="photo-title">Signed prescription from the doctor</p>
      ${photoHtml}
      <div class="footer">
        <span>Printed from LINKod on ${escapeHtml(printedOn)}</span>
        <span>${safeRef ? 'Ref no. ' + safeRef : ''}</span>
      </div>
      <script>window.onload = function () { window.print(); };<\/script>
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

  const notifBtn = document.getElementById('notif-btn');
  const notifPanel = document.getElementById('notif-dropdown');
  if (notifBtn && notifPanel) {
    notifBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      renderNotificationsPanel();
      toggleDropdown(notifPanel, notifBtn);
    });
  }
  renderNotificationsPanel();
  document.addEventListener('kalinga:data-changed', renderNotificationsPanel);

  // Prototype mode notice placed quietly at the bottom of the workspace
  const mainEl = document.querySelector('.main');
  if (mainEl && !document.getElementById('proto-mode-banner')) {
    const protoBar = document.createElement('footer');
    protoBar.id = 'proto-mode-banner';
    protoBar.className = 'proto-mode-footer';
    protoBar.setAttribute('role', 'note');
    protoBar.innerHTML = '<span class="proto-mode-pill">Prototype Mode</span><span class="proto-mode-text">Temporary browser storage active (no database connected). Data stays on this browser only.</span>';
    mainEl.appendChild(protoBar);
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

  // Logout (records activity entry before clearing session)
  document.querySelectorAll('[data-action="logout"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (session && typeof ActivityLogService !== 'undefined') {
        ActivityLogService.record({
          actor: session,
          activity: 'Logged Out',
          activityType: 'auth',
          module: 'Authentication',
          description: `${session.name || session.username} signed out of the ${ROLE_LABELS[session.role] || 'User'} workspace.`,
          relatedRecordId: session.patientId || session.username,
          relatedRecordLabel: `@${session.username}`
        });
      }
      clearSession();
      window.location.href = '/index.html';
    });
  });

  // Reset Demo Data button (if present in Profile Settings)
  document.querySelectorAll('[data-action="reset-demo"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Reset Prototype Data?',
        message: 'This clears all temporary browser records, requests, activity logs, notifications, and uploaded prescription previews back to initial demo defaults.',
        confirmLabel: 'Yes, Reset Demo',
        danger: true
      });
      if (!ok) return;
      if (typeof resetPrototypeData === 'function') {
        resetPrototypeData();
        showToast('Temporary prototype data reset.');
        window.location.reload();
      }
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
