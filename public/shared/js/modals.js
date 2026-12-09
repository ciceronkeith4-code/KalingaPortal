/**
 * Shared accessible modal components for Detailed Views, Requests, Approvals,
 * Activity Inspection, and Image Lightbox (Pre-Database Prototype).
 */

(function (global) {
  const EVENT_DELETION_REASONS = [
    'Event Cancelled',
    'Duplicate Event',
    'Incorrect Event Information',
    'Event No Longer Relevant',
    'Created by Mistake',
    'Other'
  ];

  const PATIENT_STATUS_REASONS = [
    'Resident Relocation',
    'Extended Account Inactivity',
    'Resident Request',
    'Account Reactivation Verified',
    'Administrative Update',
    'Other'
  ];

  const STAFF_STATUS_REASONS = [
    'Temporary Leave',
    'Account Access Issue',
    'Employment Status Update',
    'Administrative Request',
    'Security Concern',
    'Other'
  ];

  const EDIT_REQUEST_REASONS = [
    'Incorrect Information',
    'Outdated Information',
    'Typographical Error',
    'Missing Information',
    'Resident Information Correction',
    'Other'
  ];

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function formatDateTimeShort(iso) {
    if (!iso) return 'Not available';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-PH', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    });
  }

  function makeStatusBadge(status, labelOverride) {
    const norm = String(status || '').toLowerCase().replace(/[^a-z0-9_-]/g, '');
    const span = el('span', `kp-badge kp-badge--${norm}`, labelOverride || status);
    return span;
  }

  function createModalDialog(headingText, subtitleText, extraClass = '') {
    const dialog = document.createElement('dialog');
    dialog.className = `kp-dialog ${extraClass}`.trim();
    const titleId = `kp-dlg-title-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    dialog.setAttribute('aria-labelledby', titleId);

    const header = el('header', 'kp-dialog-header');
    const titleWrap = el('div', 'kp-dialog-title-wrap');
    const h = el('h1', 'kp-dialog-title', headingText);
    h.id = titleId;
    titleWrap.appendChild(h);
    if (subtitleText) {
      titleWrap.appendChild(el('p', 'kp-dialog-subtitle', subtitleText));
    }

    const closeBtn = el('button', 'modal-close-btn');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close dialog');
    closeBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';

    header.append(titleWrap, closeBtn);

    const body = el('div', 'kp-dialog-body');
    const footer = el('footer', 'kp-dialog-footer');

    dialog.append(header, body, footer);

    closeBtn.addEventListener('click', () => dialog.close('close'));
    dialog.addEventListener('close', () => {
      dialog.returnValue = '';
      dialog.remove();
    });

    // Backdrop light-dismiss fallback if outside click on non-dirty modal
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = dialog.getAttribute('closedby') === 'any' && isOutside(e);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && isOutside(e)) dialog.close('backdrop');
        pressedOutside = false;
      });
    }

    return { dialog, header, body, footer, closeBtn };
  }

  function makeDetailSection(title, contentNode) {
    const sec = el('section', 'dv-section');
    const head = el('div', 'dv-section-head');
    head.appendChild(el('h2', 'dv-section-title', title));
    sec.append(head, contentNode);
    return sec;
  }

  function makeKeyValueGrid(items) {
    const grid = el('div', 'dv-kv-grid');
    items.forEach(({ label, value, full, badge }) => {
      const box = el('div', 'dv-kv-item' + (full ? ' dv-kv-item--full' : ''));
      box.appendChild(el('span', 'dv-kv-label', label));
      if (badge) {
        const wrap = el('div', 'dv-kv-val');
        wrap.appendChild(badge);
        box.appendChild(wrap);
      } else {
        box.appendChild(el('span', 'dv-kv-val', value || 'Not recorded'));
      }
      grid.appendChild(box);
    });
    return grid;
  }

  function makeHistoryList(entries, emptyText, mapper) {
    if (!entries || entries.length === 0) {
      return el('div', 'dv-empty', emptyText);
    }
    const list = el('div', 'dv-history-list');
    entries.forEach((entry) => list.appendChild(mapper(entry)));
    return list;
  }

  /* ========================================================================
     Full-Size Image Lightbox
     ======================================================================== */
  function showImageLightbox(src, title = 'Image Preview', metaText = '') {
    if (!src) return;
    const { dialog, body, footer } = createModalDialog(title, metaText || 'Temporary browser preview', 'kp-dialog--wide');
    dialog.setAttribute('closedby', 'any');

    const wrap = el('div', 'kp-lightbox-wrap');
    const img = document.createElement('img');
    img.src = src;
    img.alt = title;
    img.className = 'kp-lightbox-img';
    wrap.appendChild(img);
    body.appendChild(wrap);

    const closeBtn = el('button', 'ghost-btn', 'Close');
    closeBtn.type = 'button';
    closeBtn.autofocus = true;
    closeBtn.addEventListener('click', () => dialog.close());
    footer.appendChild(closeBtn);

    document.body.appendChild(dialog);
    dialog.showModal();
  }

  /* ========================================================================
     Comprehensive 8-Section Detailed Views
     ======================================================================== */
  function showPatientDetailsModal(patientInput, options = {}) {
    if (!patientInput) return;
    const patient = (global.PatientService && patientInput.id && global.PatientService.getById(patientInput.id))
      || patientInput;
    const d = patient.details || {};
    const ec = d.emergencyContact || {};
    const computedAge = (typeof global.calcAge === 'function' && d.birthdate) ? global.calcAge(d.birthdate) : null;
    const displayAge = computedAge !== null
      ? `${computedAge} years old`
      : (patient.age ? `${patient.age} years old` : 'Not specified');

    const pendingStatusReq = global.RequestService ? global.RequestService.getPendingForRecord('patient_status', patient.id) : null;
    const pendingEditReq = global.RequestService ? global.RequestService.getPendingForRecord('edit_request', patient.id) : null;
    const activities = global.ActivityLogService ? global.ActivityLogService.getByRecordId(patient.id) : [];
    const approvals = global.RequestService ? global.RequestService.getForRecord('patient', patient.id) : [];
    const prescriptions = Array.isArray(patient.prescriptions) ? patient.prescriptions : [];
    const role = (typeof session !== 'undefined' && session) ? session.role : '';

    const { dialog, body, footer } = createModalDialog(
      patient.name || patient.username,
      `${patient.patientCode || patient.id} · @${patient.username}`,
      'kp-dialog--large'
    );
    dialog.setAttribute('closedby', 'any');

    // 1. Record Overview
    const overview = el('div', 'dv-overview');
    const avatar = el('div', 'dv-avatar', typeof initials === 'function' ? initials(patient.name || patient.username) : '?');
    const ovText = el('div', 'dv-overview-text');
    ovText.appendChild(el('div', 'dv-overview-name', patient.name || patient.username));
    ovText.appendChild(el('div', 'dv-overview-meta', `Resident ID: ${patient.patientCode || patient.id} · Username: @${patient.username}`));
    const badges = el('div', 'dv-badge-row');
    badges.appendChild(makeStatusBadge(patient.archived ? 'Deactivated' : 'Active'));
    if (pendingStatusReq) {
      badges.appendChild(makeStatusBadge('Pending', `Pending ${pendingStatusReq.requestedAction}`));
    }
    if (pendingEditReq) {
      badges.appendChild(makeStatusBadge('Pending', 'Pending Edit'));
    }
    ovText.appendChild(badges);
    overview.append(avatar, ovText);
    body.appendChild(makeDetailSection('Record Overview', overview));

    // 2. Primary Information
    body.appendChild(makeDetailSection('Primary Information', makeKeyValueGrid([
      { label: 'Full Name', value: patient.name },
      { label: 'Username', value: `@${patient.username}` },
      { label: 'Age / Sex', value: d.sex ? `${displayAge} · ${d.sex}` : displayAge },
      { label: 'Birthdate', value: d.birthdate || 'Not recorded' },
      { label: 'Contact Number', value: d.contactNumber || 'Not recorded' },
      { label: 'Last Portal Login', value: patient.lastLogin ? formatDateTimeShort(patient.lastLogin) : 'Never logged in' },
      { label: 'Barangay Address', value: patient.address || 'Not specified', full: true }
    ])));

    // 3. Additional Information (Medical + Emergency Contact + Admin password toggle)
    const heightWeight = (d.heightCm || d.weightKg)
      ? `${d.heightCm ? d.heightCm + ' cm' : '-'} / ${d.weightKg ? d.weightKg + ' kg' : '-'}`
      : 'Not recorded';
    const ecSummary = ec.name
      ? `${ec.name}${ec.relationship ? ' (' + ec.relationship + ')' : ''}${ec.contactNumber ? ' · ' + ec.contactNumber : ''}${ec.sameAsResident ? ' · Same address' : (ec.address ? ' · ' + ec.address : '')}`
      : 'Not recorded';

    const additionalItems = [
      { label: 'Civil Status', value: d.civilStatus || 'Not recorded' },
      { label: 'Blood Type', value: d.bloodType || 'Unknown' },
      { label: 'Height / Weight', value: heightWeight },
      { label: 'Account Created', value: patient.createdAt ? formatDateTimeShort(patient.createdAt) : 'Seeded record' },
      { label: 'Allergies', value: (d.allergies && d.allergies.length) ? d.allergies.join(', ') : 'None recorded', full: true },
      { label: 'Existing Conditions', value: (d.conditions && d.conditions.length) ? d.conditions.join(', ') : 'None recorded', full: true },
      { label: 'Maintenance Medicines', value: (d.maintenanceMeds && d.maintenanceMeds.length) ? d.maintenanceMeds.join(', ') : 'None recorded', full: true },
      { label: 'Emergency Contact', value: ecSummary, full: true }
    ];

    const additionalWrap = el('div', 'dv-stack');
    additionalWrap.appendChild(makeKeyValueGrid(additionalItems));

    if (role === 'admin' && patient.password) {
      const pwdBox = el('div', 'dv-secret-box');
      const pwdLabel = el('span', 'dv-kv-label', 'Account Password (Admin View)');
      const pwdRow = el('div', 'patient-detail-secret-row');
      const pwdVal = el('span', 'dv-kv-val', '••••••••');
      const toggleBtn = el('button', 'patient-secret-toggle-btn', 'Show');
      toggleBtn.type = 'button';
      let shown = false;
      toggleBtn.addEventListener('click', () => {
        shown = !shown;
        pwdVal.textContent = shown ? patient.password : '••••••••';
        toggleBtn.textContent = shown ? 'Hide' : 'Show';
      });
      pwdRow.append(pwdVal, toggleBtn);
      pwdBox.append(pwdLabel, pwdRow);
      additionalWrap.appendChild(pwdBox);
    }
    body.appendChild(makeDetailSection('Additional Information', additionalWrap));

    // 4. Related Information (Prescriptions)
    const rxListNode = makeHistoryList(
      prescriptions,
      'No prescription records logged for this resident.',
      (rx) => {
        const item = el('div', 'dv-history-item');
        const main = el('div', 'dv-history-main');
        if (Array.isArray(rx.medicines) && rx.medicines.length > 0) {
          main.appendChild(el('div', 'dv-history-title', rx.medicines.map((m) => `${m.name} (${m.dose} ${m.unit})`).join(', ')));
          main.appendChild(el('div', 'dv-history-sub', `${rx.dateGiven || 'No date'} · ${rx.doctorName || 'Attending Staff'}${rx.photo ? ' · Image attached' : ''}`));
        } else {
          main.appendChild(el('div', 'dv-history-title', rx.medicine || 'Prescription'));
          main.appendChild(el('div', 'dv-history-sub', rx.notes || 'Standard regimen'));
        }
        const viewRxBtn = el('button', 'ghost-btn kp-btn-sm', 'View');
        viewRxBtn.type = 'button';
        viewRxBtn.addEventListener('click', () => {
          dialog.close();
          showPrescriptionDetailsModal({
            ...rx,
            patientId: patient.id,
            patientName: patient.name || patient.username,
            patientUsername: patient.username
          }, role, options.onUpdate);
        });
        item.append(main, viewRxBtn);
        return item;
      }
    );
    body.appendChild(makeDetailSection(`Related Information · Prescriptions (${prescriptions.length})`, rxListNode));

    // 5. Attachments and Images (from prescriptions with photos)
    const rxPhotos = prescriptions.filter((rx) => !!rx.photo);
    const attNode = rxPhotos.length === 0
      ? el('div', 'dv-empty', 'No uploaded prescription images or attachments.')
      : (() => {
        const grid = el('div', 'dv-attachments-grid');
        rxPhotos.forEach((rx) => {
          const card = el('div', 'dv-attachment-card');
          const img = document.createElement('img');
          img.src = rx.photo;
          img.alt = `Prescription image (${rx.dateGiven || ''})`;
          img.className = 'dv-attachment-thumb';
          img.addEventListener('click', () => showImageLightbox(rx.photo, `Prescription (${rx.dateGiven || 'Image'})`, rx.photoMeta ? `${rx.photoMeta.name} (${formatBytes(rx.photoMeta.size)})` : ''));
          const cap = el('div', 'dv-attachment-caption', `${rx.dateGiven || 'Prescription'}${rx.photoMeta?.name ? ` · ${rx.photoMeta.name}` : ''}`);
          card.append(img, cap);
          grid.appendChild(card);
        });
        return grid;
      })();
    body.appendChild(makeDetailSection('Attachments and Images', attNode));

    // 6. Activity History
    body.appendChild(makeDetailSection('Activity History', makeHistoryList(
      activities.slice(0, 10),
      'No activity logged for this resident record yet.',
      (act) => {
        const item = el('div', 'dv-history-item');
        const main = el('div', 'dv-history-main');
        main.appendChild(el('div', 'dv-history-title', `${act.activity} — ${act.userName}`));
        main.appendChild(el('div', 'dv-history-sub', `${act.date} ${act.time} · ${act.description}`));
        item.append(main, makeStatusBadge(act.status || 'Completed'));
        return item;
      }
    )));

    // 7. Approval History
    body.appendChild(makeDetailSection('Approval History', makeHistoryList(
      approvals,
      'No status or edit approval requests submitted for this resident.',
      (req) => {
        const item = el('div', 'dv-history-item');
        const main = el('div', 'dv-history-main');
        main.appendChild(el('div', 'dv-history-title', `${req.requestCode} · ${req.typeLabel} (${req.reason})`));
        main.appendChild(el('div', 'dv-history-sub', `By ${req.requestedByName} on ${formatDateTimeShort(req.createdAt)}${req.adminRemarks ? ` · Remarks: ${req.adminRemarks}` : ''}`));
        item.append(main, makeStatusBadge(req.status));
        return item;
      }
    )));

    // 8. Current Status
    const statusGrid = makeKeyValueGrid([
      {
        label: 'Account Status',
        badge: makeStatusBadge(patient.archived ? 'Inactive' : 'Active')
      },
      {
        label: 'Approval Request Status',
        badge: pendingStatusReq
          ? makeStatusBadge('Pending', `Pending ${pendingStatusReq.requestedAction === 'activate' ? 'Activation' : 'Deactivation'}`)
          : makeStatusBadge('None', 'No Requests')
      }
    ]);
    body.appendChild(makeDetailSection('Current Status', statusGrid));

    // Footer actions
    const closeFootBtn = el('button', 'ghost-btn', 'Close');
    closeFootBtn.type = 'button';
    closeFootBtn.autofocus = true;
    closeFootBtn.addEventListener('click', () => dialog.close());
    footer.appendChild(closeFootBtn);

    if (role === 'staff' && !options.readOnly) {
      const reqStatusBtn = el('button', 'ghost-btn', patient.archived ? 'Request Activation' : 'Request Deactivation');
      reqStatusBtn.type = 'button';
      reqStatusBtn.disabled = !!pendingStatusReq;
      reqStatusBtn.addEventListener('click', () => {
        dialog.close();
        openPatientStatusRequestModal(patient, patient.archived ? 'activate' : 'deactivate', options.onUpdate);
      });
      footer.appendChild(reqStatusBtn);

      const reqEditBtn = el('button', 'primary-btn', 'Request Edit');
      reqEditBtn.type = 'button';
      reqEditBtn.disabled = !!pendingEditReq;
      reqEditBtn.addEventListener('click', () => {
        dialog.close();
        openEditRequestModal('patient', patient, options.onUpdate);
      });
      footer.appendChild(reqEditBtn);
    } else if (role === 'admin') {
      if (pendingStatusReq) {
        const reviewBtn = el('button', 'ghost-btn', 'Review Pending Request');
        reviewBtn.type = 'button';
        reviewBtn.addEventListener('click', () => {
          dialog.close();
          openRequestReviewModal(pendingStatusReq, options.onUpdate);
        });
        footer.appendChild(reviewBtn);
      }

      const willActivate = !!patient.archived;
      const directStatusBtn = el('button', willActivate ? 'ghost-btn' : 'danger-btn', willActivate ? 'Activate Resident' : 'Deactivate Resident');
      directStatusBtn.type = 'button';
      directStatusBtn.addEventListener('click', async () => {
        dialog.close();
        const ok = await confirmDialog({
          title: willActivate ? 'Activate Resident Account?' : 'Deactivate Resident Account?',
          message: willActivate
            ? `${patient.name || patient.username} will be marked Active and able to log in again.`
            : `${patient.name || patient.username} will be marked Inactive and unable to log in. All medical and prescription history is preserved.`,
          confirmLabel: willActivate ? 'Yes, Activate' : 'Yes, Deactivate',
          danger: !willActivate
        });
        if (!ok) return;
        global.PatientService.setArchivedByAdmin(patient.id, !willActivate);
        if (typeof showToast === 'function') showToast(willActivate ? 'Resident activated.' : 'Resident deactivated.');
        if (typeof options.onUpdate === 'function') options.onUpdate();
      });
      footer.appendChild(directStatusBtn);

      if (typeof global.openPatientForm === 'function') {
        const editBtn = el('button', 'primary-btn', 'Edit Resident');
        editBtn.type = 'button';
        editBtn.addEventListener('click', () => {
          dialog.close();
          global.openPatientForm(patient);
        });
        footer.appendChild(editBtn);
      }
    }

    document.body.appendChild(dialog);
    dialog.showModal();
  }

  function showStaffDetailsModal(staffInput, options = {}) {
    if (!staffInput) return;
    const staff = (global.StaffService && staffInput.id && global.StaffService.getById(staffInput.id)) || staffInput;
    const activities = global.ActivityLogService ? global.ActivityLogService.getByUser(staff.username) : [];
    const approvals = global.RequestService ? global.RequestService.getForRecord('staff', staff.id) : [];
    const pendingReq = global.RequestService ? global.RequestService.getPendingForRecord('staff_status', staff.id) : null;
    const role = (typeof session !== 'undefined' && session) ? session.role : '';

    const { dialog, body, footer } = createModalDialog(
      staff.name,
      `${staff.staffCode || staff.id} · @${staff.username}`,
      'kp-dialog--large'
    );
    dialog.setAttribute('closedby', 'any');

    // 1. Overview
    const overview = el('div', 'dv-overview');
    if (staff.photo) {
      const img = document.createElement('img');
      img.src = staff.photo;
      img.alt = staff.name;
      img.className = 'dv-avatar-img';
      overview.appendChild(img);
    } else {
      overview.appendChild(el('div', 'dv-avatar', typeof initials === 'function' ? initials(staff.name) : 'ST'));
    }
    const ovText = el('div', 'dv-overview-text');
    ovText.appendChild(el('div', 'dv-overview-name', staff.name));
    ovText.appendChild(el('div', 'dv-overview-meta', `${staff.position || 'Barangay Health Worker'} · ${staff.staffCode || staff.id}`));
    const badges = el('div', 'dv-badge-row');
    badges.appendChild(makeStatusBadge(staff.active ? 'Active' : 'Inactive'));
    if (pendingReq) badges.appendChild(makeStatusBadge('Pending', `Pending ${pendingReq.requestedAction}`));
    ovText.appendChild(badges);
    overview.appendChild(ovText);
    body.appendChild(makeDetailSection('Record Overview', overview));

    // 2. Primary Info
    body.appendChild(makeDetailSection('Primary Information', makeKeyValueGrid([
      { label: 'Staff Name', value: staff.name },
      { label: 'Staff Identification', value: staff.staffCode || staff.id },
      { label: 'Username', value: `@${staff.username}` },
      { label: 'Position / Role', value: staff.position || 'Barangay Health Worker' },
      { label: 'Contact Number', value: staff.contactNumber || 'Not provided' },
      { label: 'Email Address', value: staff.email || 'Not provided' },
      { label: 'Account Created', value: staff.createdAt ? formatDateTimeShort(staff.createdAt) : 'Seeded account' },
      { label: 'Last Updated', value: staff.updatedAt ? formatDateTimeShort(staff.updatedAt) : 'No updates yet' }
    ])));

    // 3. Recent Activity
    body.appendChild(makeDetailSection(`Activity History (${activities.length})`, makeHistoryList(
      activities.slice(0, 12),
      'No activity recorded for this staff member yet.',
      (act) => {
        const item = el('div', 'dv-history-item');
        const main = el('div', 'dv-history-main');
        main.appendChild(el('div', 'dv-history-title', `${act.activity} (${act.module})`));
        main.appendChild(el('div', 'dv-history-sub', `${act.date} ${act.time} · ${act.description}`));
        item.append(main, makeStatusBadge(act.status || 'Completed'));
        return item;
      }
    )));

    // 4. Approval History
    body.appendChild(makeDetailSection('Approval History', makeHistoryList(
      approvals,
      'No account status requests logged for this staff member.',
      (req) => {
        const item = el('div', 'dv-history-item');
        const main = el('div', 'dv-history-main');
        main.appendChild(el('div', 'dv-history-title', `${req.requestCode} · ${req.requestedAction.toUpperCase()} (${req.reason})`));
        main.appendChild(el('div', 'dv-history-sub', `Submitted ${formatDateTimeShort(req.createdAt)}${req.adminRemarks ? ` · Remarks: ${req.adminRemarks}` : ''}`));
        item.append(main, makeStatusBadge(req.status));
        return item;
      }
    )));

    const closeBtn = el('button', 'ghost-btn', 'Close');
    closeBtn.type = 'button';
    closeBtn.autofocus = true;
    closeBtn.addEventListener('click', () => dialog.close());
    footer.appendChild(closeBtn);

    if (role === 'admin') {
      const editBtn = el('button', 'ghost-btn', 'Edit Staff');
      editBtn.type = 'button';
      editBtn.addEventListener('click', () => {
        dialog.close();
        openEditStaffModal(staff, options.onUpdate);
      });
      footer.appendChild(editBtn);

      const willActivate = !staff.active;
      const toggleBtn = el('button', willActivate ? 'primary-btn' : 'danger-btn', willActivate ? 'Activate Staff' : 'Deactivate Staff');
      toggleBtn.type = 'button';
      toggleBtn.addEventListener('click', async () => {
        dialog.close();
        const ok = await confirmDialog({
          title: willActivate ? 'Activate Staff Account?' : 'Deactivate Staff Account?',
          message: willActivate
            ? `${staff.name} (@${staff.username}) will regain full Staff dashboard access.`
            : `${staff.name} (@${staff.username}) will be marked Inactive and blocked from protected Staff dashboard sections. All records and history are preserved.`,
          confirmLabel: willActivate ? 'Yes, Activate' : 'Yes, Deactivate',
          danger: !willActivate
        });
        if (!ok) return;
        global.StaffService.setActive(staff.id, willActivate);
        if (typeof showToast === 'function') showToast(willActivate ? 'Staff account activated.' : 'Staff account deactivated.');
        if (typeof options.onUpdate === 'function') options.onUpdate();
      });
      footer.appendChild(toggleBtn);
    }

    document.body.appendChild(dialog);
    dialog.showModal();
  }

  function showEventDetailsModal(evInput, options = {}) {
    if (!evInput) return;
    const ev = (global.EventService && evInput.id && global.EventService.getById(evInput.id)) || evInput;
    const role = (typeof session !== 'undefined' && session) ? session.role : '';
    const pendingDel = global.RequestService ? global.RequestService.getPendingForRecord('event_deletion', ev.id) : null;
    const pendingEdit = global.RequestService ? global.RequestService.getPendingForRecord('edit_request', ev.id) : null;
    const activities = global.ActivityLogService ? global.ActivityLogService.getByRecordId(ev.id) : [];
    const approvals = global.RequestService ? global.RequestService.getForRecord('event', ev.id) : [];

    const startStr = typeof formatTime12Shared === 'function' ? formatTime12Shared(ev.startTime || ev.time) : (ev.startTime || '');
    const endStr = ev.endTime && typeof formatTime12Shared === 'function' ? formatTime12Shared(ev.endTime) : '';
    const timeText = endStr ? `${startStr} – ${endStr}` : (startStr || 'TBD');
    const dateText = typeof formatLongDateShared === 'function' ? formatLongDateShared(ev.date) : ev.date;

    const { dialog, body, footer } = createModalDialog(
      ev.title || 'Health Event',
      `${ev.eventCode || ev.id} · Barangay 386 Health Event`,
      'kp-dialog--large'
    );
    dialog.setAttribute('closedby', 'any');

    // 1. Overview & Status
    const overview = el('div', 'dv-overview');
    overview.appendChild(el('div', 'dv-avatar', 'EV'));
    const ovText = el('div', 'dv-overview-text');
    ovText.appendChild(el('div', 'dv-overview-name', ev.title || 'Health Event'));
    ovText.appendChild(el('div', 'dv-overview-meta', `${dateText} · ${timeText}`));
    const badges = el('div', 'dv-badge-row');
    badges.appendChild(makeStatusBadge('Active', 'Scheduled'));
    if (pendingDel) badges.appendChild(makeStatusBadge('Pending', 'Pending Deletion'));
    if (pendingEdit) badges.appendChild(makeStatusBadge('Pending', 'Pending Edit'));
    ovText.appendChild(badges);
    overview.appendChild(ovText);
    body.appendChild(makeDetailSection('Record Overview', overview));

    // 2. Primary Information
    body.appendChild(makeDetailSection('Primary Information', makeKeyValueGrid([
      { label: 'Event Title', value: ev.title, full: true },
      { label: 'Date', value: dateText },
      { label: 'Time', value: timeText },
      { label: 'Location', value: ev.location || 'Barangay 386 Health Center' },
      { label: 'Target Audience', value: ev.audience || 'All Barangay 386 Residents' }
    ])));

    // 3. Additional Information
    body.appendChild(makeDetailSection('Additional Information', makeKeyValueGrid([
      { label: 'Posted By', value: ev.createdBy || 'Barangay Health Staff' },
      { label: 'Posted On', value: ev.createdAt ? formatDateTimeShort(ev.createdAt) : 'Not recorded' },
      { label: 'Notes & Reminders', value: ev.notes || 'No additional reminders.', full: true }
    ])));

    // 4. Activity & Approval History (Admin & Staff)
    if (role === 'admin' || role === 'staff') {
      body.appendChild(makeDetailSection('Activity History', makeHistoryList(
        activities.slice(0, 8),
        'No activity logged for this event yet.',
        (act) => {
          const item = el('div', 'dv-history-item');
          const main = el('div', 'dv-history-main');
          main.appendChild(el('div', 'dv-history-title', `${act.activity} — ${act.userName}`));
          main.appendChild(el('div', 'dv-history-sub', `${act.date} ${act.time} · ${act.description}`));
          item.append(main, makeStatusBadge(act.status || 'Completed'));
          return item;
        }
      )));

      body.appendChild(makeDetailSection('Approval History', makeHistoryList(
        approvals,
        'No edit or deletion requests submitted for this event.',
        (req) => {
          const item = el('div', 'dv-history-item');
          const main = el('div', 'dv-history-main');
          main.appendChild(el('div', 'dv-history-title', `${req.requestCode} · ${req.typeLabel} (${req.reason})`));
          main.appendChild(el('div', 'dv-history-sub', `By ${req.requestedByName} on ${formatDateTimeShort(req.createdAt)}${req.adminRemarks ? ` · Remarks: ${req.adminRemarks}` : ''}`));
          item.append(main, makeStatusBadge(req.status));
          return item;
        }
      )));
    }

    const closeBtn = el('button', 'ghost-btn', 'Close');
    closeBtn.type = 'button';
    closeBtn.autofocus = true;
    closeBtn.addEventListener('click', () => dialog.close());
    footer.appendChild(closeBtn);

    if (role === 'staff' && !options.readOnly) {
      const editReqBtn = el('button', 'ghost-btn', pendingEdit ? 'Edit Pending' : 'Request Edit');
      editReqBtn.type = 'button';
      editReqBtn.disabled = !!pendingEdit;
      editReqBtn.addEventListener('click', () => {
        dialog.close();
        openEditRequestModal('event', ev, options.onUpdate);
      });
      footer.appendChild(editReqBtn);

      const delReqBtn = el('button', 'danger-btn', pendingDel ? 'Deletion Pending' : 'Request Delete');
      delReqBtn.type = 'button';
      delReqBtn.disabled = !!pendingDel;
      delReqBtn.addEventListener('click', () => {
        dialog.close();
        openEventDeletionRequestModal(ev, options.onUpdate);
      });
      footer.appendChild(delReqBtn);
    } else if (role === 'admin') {
      if (pendingDel || pendingEdit) {
        const targetReq = pendingDel || pendingEdit;
        const reviewBtn = el('button', 'ghost-btn', pendingDel ? 'Review Deletion Req.' : 'Review Edit Req.');
        reviewBtn.type = 'button';
        reviewBtn.addEventListener('click', () => {
          dialog.close();
          openRequestReviewModal(targetReq, options.onUpdate);
        });
        footer.appendChild(reviewBtn);
      }

      const editBtn = el('button', 'primary-btn', 'Edit Event');
      editBtn.type = 'button';
      editBtn.addEventListener('click', () => {
        dialog.close();
        openEditEventModal(ev, options.onUpdate);
      });
      footer.appendChild(editBtn);

      const delBtn = el('button', 'danger-btn', 'Delete Event');
      delBtn.type = 'button';
      delBtn.addEventListener('click', async () => {
        dialog.close();
        const ok = await confirmDialog({
          title: 'Delete Event?',
          message: `Permanently remove "${ev.title}" (${ev.date}) from Barangay 386 Health Events?`,
          confirmLabel: 'Yes, Delete',
          danger: true
        });
        if (!ok) return;
        global.EventService.removeByAdmin(ev.id);
        if (typeof showToast === 'function') showToast('Event deleted.');
        if (typeof options.onUpdate === 'function') options.onUpdate();
      });
      footer.appendChild(delBtn);
    }

    document.body.appendChild(dialog);
    dialog.showModal();
  }

  function formatBytes(bytes) {
    if (!bytes && bytes !== 0) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function showPrescriptionDetailsModal(rx, role, onUpdate) {
    if (!rx) return;
    const activeRole = role || ((typeof session !== 'undefined' && session) ? session.role : '');
    const activities = global.ActivityLogService ? global.ActivityLogService.getByRecordId(rx.id) : [];

    const { dialog, body, footer } = createModalDialog(
      'Prescription Details',
      `${rx.rxCode || rx.id} · Barangay 386 Health Center Dispensary`,
      'kp-dialog--large'
    );
    dialog.setAttribute('closedby', 'any');

    // 1. Overview & Primary Info
    const linkedEv = (rx.eventId && global.EventService) ? global.EventService.getById(rx.eventId) : null;
    body.appendChild(makeDetailSection('Prescription Overview', makeKeyValueGrid([
      { label: 'Resident Name', value: rx.patientName || rx.patientUsername || 'Resident' },
      { label: 'Prescription Date', value: rx.dateGiven && typeof formatLongDateShared === 'function' ? formatLongDateShared(rx.dateGiven) : (rx.dateGiven || '-') },
      { label: 'Prescribing Doctor', value: rx.doctorName || 'Attending Officer' },
      { label: 'Recorded By', value: rx.createdBy || 'Barangay Health Staff' },
      { label: 'Linked Event', value: linkedEv ? `${linkedEv.title} (${linkedEv.date})` : (rx.eventName || 'Not recorded'), full: true }
    ])));

    // 2. Medicines
    if (Array.isArray(rx.medicines) && rx.medicines.length > 0) {
      const medList = el('ol', 'rx-modal-med-list');
      rx.medicines.forEach((m) => {
        const li = el('li', 'rx-modal-med-item');
        li.appendChild(el('div', 'rx-modal-med-name', m.name));
        li.appendChild(el('div', 'rx-modal-med-meta', `${m.dose} ${m.unit} · ${m.timesPerDay}x/day · ${m.days} day${m.days === 1 ? '' : 's'}`));
        if (m.note) li.appendChild(el('div', 'rx-modal-med-note', `Note: ${m.note}`));
        medList.appendChild(li);
      });
      body.appendChild(makeDetailSection(`Prescribed Medicines (${rx.medicines.length})`, medList));
    } else {
      body.appendChild(makeDetailSection('Prescription Summary', makeKeyValueGrid([
        { label: 'Medicine', value: rx.medicine },
        { label: 'Status', badge: makeStatusBadge(rx.status === 'fulfilled' ? 'Active' : 'Pending', rx.status === 'fulfilled' ? 'Fulfilled' : 'Requested') },
        { label: 'Notes / Dosage', value: rx.notes || 'As prescribed by doctor', full: true }
      ])));
    }

    // 3. Uploaded Prescription Image
    const imgWrap = el('div', 'dv-rx-image-wrap');
    if (rx.photo) {
      const card = el('div', 'dv-rx-photo-card');
      const img = document.createElement('img');
      img.src = rx.photo;
      img.alt = `Uploaded prescription for ${rx.patientName || 'patient'}`;
      img.className = 'dv-rx-photo-preview';
      img.addEventListener('click', () => showImageLightbox(
        rx.photo,
        `Prescription Image — ${rx.patientName || 'Patient'}`,
        rx.photoMeta ? `${rx.photoMeta.name} (${formatBytes(rx.photoMeta.size)})` : ''
      ));

      const metaBar = el('div', 'dv-rx-photo-meta');
      const infoText = rx.photoMeta
        ? `${rx.photoMeta.name} · ${formatBytes(rx.photoMeta.size)}`
        : 'Attached prescription image (temporary local preview)';
      metaBar.appendChild(el('span', 'dv-rx-photo-filename', infoText));

      const fullBtn = el('button', 'ghost-btn kp-btn-sm', 'Full-Size Preview');
      fullBtn.type = 'button';
      fullBtn.addEventListener('click', () => showImageLightbox(
        rx.photo,
        `Prescription Image — ${rx.patientName || 'Patient'}`,
        infoText
      ));
      metaBar.appendChild(fullBtn);
      card.append(img, metaBar);
      imgWrap.appendChild(card);
    } else {
      imgWrap.appendChild(el('div', 'dv-empty', 'No prescription image attached to this record.'));
    }
    body.appendChild(makeDetailSection('Uploaded Prescription Image', imgWrap));

    // 4. Activity History
    if (activeRole === 'admin' || activeRole === 'staff') {
      body.appendChild(makeDetailSection('Activity History', makeHistoryList(
        activities,
        'No activity entries linked to this prescription.',
        (act) => {
          const item = el('div', 'dv-history-item');
          const main = el('div', 'dv-history-main');
          main.appendChild(el('div', 'dv-history-title', `${act.activity} — ${act.userName}`));
          main.appendChild(el('div', 'dv-history-sub', `${act.date} ${act.time} · ${act.description}`));
          item.append(main, makeStatusBadge(act.status || 'Completed'));
          return item;
        }
      )));
    }

    const closeBtn = el('button', 'ghost-btn', 'Close');
    closeBtn.type = 'button';
    closeBtn.autofocus = true;
    closeBtn.addEventListener('click', () => dialog.close());
    footer.appendChild(closeBtn);

    if ((activeRole === 'staff' || activeRole === 'admin') && rx.status === 'requested') {
      const fulfillBtn = el('button', 'primary-btn', 'Fulfill Prescription');
      fulfillBtn.type = 'button';
      fulfillBtn.addEventListener('click', async () => {
        dialog.close();
        const ok = await confirmDialog({
          title: 'Fulfill Prescription?',
          message: `Confirm that ${rx.medicine || 'this medicine'} has been dispensed to ${rx.patientName || 'the patient'}.`,
          confirmLabel: 'Yes, Fulfill'
        });
        if (!ok) return;
        global.PatientService.fulfillPrescription(rx.patientId, rx.id);
        if (typeof showToast === 'function') showToast('Prescription fulfilled.');
        if (typeof onUpdate === 'function') onUpdate();
      });
      footer.appendChild(fulfillBtn);
    }

    const printBtn = el('button', 'primary-btn', 'Print Slip');
    printBtn.type = 'button';
    printBtn.addEventListener('click', () => {
      if (typeof global.printPrescriptionSlip === 'function') {
        global.printPrescriptionSlip(rx);
      }
    });
    footer.appendChild(printBtn);

    document.body.appendChild(dialog);
    dialog.showModal();
  }

  function showActivityDetailModal(act) {
    if (!act) return;
    const { dialog, body, footer } = createModalDialog(
      act.activity || 'Activity Detail',
      `${act.logCode || act.id} · Read-Only Audit Record`,
      'kp-dialog--medium'
    );
    dialog.setAttribute('closedby', 'any');

    body.appendChild(makeDetailSection('Activity Overview', makeKeyValueGrid([
      { label: 'User Name', value: act.userName },
      { label: 'User Role', value: String(act.userRole || '').toUpperCase() },
      { label: 'Activity Performed', value: act.activity },
      { label: 'Module Affected', value: act.module },
      { label: 'Date', value: act.date },
      { label: 'Time', value: act.time },
      { label: 'Status', badge: makeStatusBadge(act.status || 'Completed') },
      { label: 'Related Record', value: act.relatedRecordLabel || act.relatedRecordId || 'None' },
      { label: 'Description', value: act.description, full: true }
    ])));

    if (act.previousValue || act.updatedValue) {
      body.appendChild(makeDetailSection('Change Values', makeKeyValueGrid([
        { label: 'Previous Value', value: act.previousValue || 'N/A', full: true },
        { label: 'Updated Value', value: act.updatedValue || 'N/A', full: true }
      ])));
    }

    const closeBtn = el('button', 'ghost-btn', 'Close');
    closeBtn.type = 'button';
    closeBtn.autofocus = true;
    closeBtn.addEventListener('click', () => dialog.close());
    footer.appendChild(closeBtn);

    document.body.appendChild(dialog);
    dialog.showModal();
  }

  /* ========================================================================
     Staff Event Deletion Request Modal
     ======================================================================== */
  function openEventDeletionRequestModal(ev, onSubmitted) {
    if (!ev) return;
    const { dialog, body, footer } = createModalDialog(
      'Request Event Deletion',
      'Staff cannot directly delete events. Submit a deletion request for Admin approval.',
      'kp-dialog--medium'
    );
    dialog.setAttribute('closedby', 'closerequest');

    const form = document.createElement('form');
    form.className = 'kp-modal-form';

    const evBox = el('div', 'kp-summary-banner');
    evBox.appendChild(el('div', 'kp-summary-banner-label', 'Selected Event'));
    evBox.appendChild(el('div', 'kp-summary-banner-title', `${ev.title} (${ev.eventCode || ev.id})`));
    evBox.appendChild(el('div', 'kp-summary-banner-sub', `${ev.date} · ${ev.startTime || ''}${ev.location ? ` · ${ev.location}` : ''}`));
    form.appendChild(evBox);

    const reasonField = el('div', 'form-field');
    const reasonLabel = el('label', '', 'Deletion Reason ');
    reasonLabel.htmlFor = 'del-req-reason';
    reasonLabel.appendChild(el('span', 'req', '*'));
    const reasonSelect = document.createElement('select');
    reasonSelect.id = 'del-req-reason';
    reasonSelect.required = true;
    const defOpt = document.createElement('option');
    defOpt.value = '';
    defOpt.textContent = 'Select a reason...';
    reasonSelect.appendChild(defOpt);
    EVENT_DELETION_REASONS.forEach((r) => {
      const opt = document.createElement('option');
      opt.value = r;
      opt.textContent = r;
      reasonSelect.appendChild(opt);
    });
    reasonField.append(reasonLabel, reasonSelect);
    form.appendChild(reasonField);

    const expField = el('div', 'form-field');
    const expLabel = el('label', '', 'Additional Explanation');
    expLabel.htmlFor = 'del-req-exp';
    const expReqStar = el('span', 'req', ' *');
    expReqStar.hidden = true;
    expLabel.appendChild(expReqStar);
    const expInput = document.createElement('textarea');
    expInput.id = 'del-req-exp';
    expInput.rows = 3;
    expInput.placeholder = 'Provide context for the Administrator...';
    expField.append(expLabel, expInput);
    expField.hidden = true;
    form.appendChild(expField);

    // Live review preview box before submission
    const reviewBox = el('div', 'kp-review-summary');
    reviewBox.hidden = true;
    form.appendChild(reviewBox);

    const errorEl = el('p', 'error-message');
    errorEl.role = 'alert';
    errorEl.hidden = true;
    form.appendChild(errorEl);

    function syncOtherAndSummary() {
      const r = reasonSelect.value;
      const isOther = r === 'Other';
      expField.hidden = !r;
      expInput.required = isOther;
      expReqStar.hidden = !isOther;

      if (r) {
        reviewBox.hidden = false;
        reviewBox.innerHTML = '';
        reviewBox.appendChild(el('div', 'kp-review-title', 'Request Summary Preview'));
        reviewBox.appendChild(el('div', 'kp-review-row', `Event: ${ev.title} (${ev.date})`));
        reviewBox.appendChild(el('div', 'kp-review-row', `Reason: ${r}`));
        if (expInput.value.trim()) {
          reviewBox.appendChild(el('div', 'kp-review-row', `Explanation: ${expInput.value.trim()}`));
        }
      } else {
        reviewBox.hidden = true;
      }
    }

    reasonSelect.addEventListener('change', () => {
      errorEl.hidden = true;
      syncOtherAndSummary();
    });
    expInput.addEventListener('input', () => {
      errorEl.hidden = true;
      syncOtherAndSummary();
    });

    const cancelBtn = el('button', 'ghost-btn', 'Cancel');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', () => dialog.close());

    const submitBtn = el('button', 'danger-btn', 'Submit Request');
    submitBtn.type = 'submit';
    form.appendChild(el('div', 'kp-inline-actions'));
    body.appendChild(form);
    footer.append(cancelBtn, submitBtn);

    submitBtn.addEventListener('click', () => form.requestSubmit());

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      errorEl.hidden = true;
      const reason = reasonSelect.value;
      const explanation = expInput.value.trim();
      if (!reason) {
        errorEl.textContent = 'Please select a deletion reason.';
        errorEl.hidden = false;
        reasonSelect.focus();
        return;
      }
      if (reason === 'Other' && !explanation) {
        errorEl.textContent = 'Additional explanation is required when selecting Other.';
        errorEl.hidden = false;
        expInput.focus();
        return;
      }

      const res = global.RequestService.submitEventDeletion({
        eventId: ev.id,
        reason,
        explanation
      });
      if (!res.ok) {
        errorEl.textContent = res.error;
        errorEl.hidden = false;
        return;
      }
      dialog.close('submitted');
      if (typeof showToast === 'function') showToast('Event deletion request submitted for Admin approval.');
      if (typeof onSubmitted === 'function') onSubmitted(res.request);
    });

    document.body.appendChild(dialog);
    dialog.showModal();
    reasonSelect.focus();
  }

  /* ========================================================================
     Patient Account Activation / Deactivation Request Modal
     ======================================================================== */
  function openPatientStatusRequestModal(patient, defaultAction, onSubmitted) {
    if (!patient) return;
    const { dialog, body, footer } = createModalDialog(
      'Resident Account Status Request',
      'Status changes take effect only after Admin review and approval.',
      'kp-dialog--medium'
    );
    dialog.setAttribute('closedby', 'closerequest');

    const form = document.createElement('form');
    form.className = 'kp-modal-form';

    const banner = el('div', 'kp-summary-banner');
    banner.appendChild(el('div', 'kp-summary-banner-label', 'Resident Account'));
    banner.appendChild(el('div', 'kp-summary-banner-title', `${patient.name || patient.username} (${patient.patientCode || patient.id})`));
    banner.appendChild(el('div', 'kp-summary-banner-sub', `Current Status: ${patient.archived ? 'Deactivated' : 'Active'}`));
    form.appendChild(banner);

    const actionField = el('div', 'form-field');
    const actionLabel = el('label', '', 'Requested Action ');
    actionLabel.htmlFor = 'pat-req-action';
    actionLabel.appendChild(el('span', 'req', '*'));
    const actionSelect = document.createElement('select');
    actionSelect.id = 'pat-req-action';
    actionSelect.required = true;
    [
      { val: 'activate', label: 'Activate Account' },
      { val: 'deactivate', label: 'Deactivate Account' }
    ].forEach((optData) => {
      const opt = document.createElement('option');
      opt.value = optData.val;
      opt.textContent = optData.label;
      actionSelect.appendChild(opt);
    });
    actionSelect.value = defaultAction || (patient.archived ? 'activate' : 'deactivate');
    actionField.append(actionLabel, actionSelect);
    form.appendChild(actionField);

    const reasonField = el('div', 'form-field');
    const reasonLabel = el('label', '', 'Reason ');
    reasonLabel.htmlFor = 'pat-req-reason';
    reasonLabel.appendChild(el('span', 'req', '*'));
    const reasonSelect = document.createElement('select');
    reasonSelect.id = 'pat-req-reason';
    reasonSelect.required = true;
    const defOpt = document.createElement('option');
    defOpt.value = '';
    defOpt.textContent = 'Select a reason...';
    reasonSelect.appendChild(defOpt);
    PATIENT_STATUS_REASONS.forEach((r) => {
      const opt = document.createElement('option');
      opt.value = r;
      opt.textContent = r;
      reasonSelect.appendChild(opt);
    });
    reasonField.append(reasonLabel, reasonSelect);
    form.appendChild(reasonField);

    const expField = el('div', 'form-field');
    const expLabel = el('label', '', 'Additional Explanation');
    expLabel.htmlFor = 'pat-req-exp';
    const expStar = el('span', 'req', ' *');
    expStar.hidden = true;
    expLabel.appendChild(expStar);
    const expInput = document.createElement('textarea');
    expInput.id = 'pat-req-exp';
    expInput.rows = 3;
    expInput.placeholder = 'Optional notes for Admin approval...';
    expField.append(expLabel, expInput);
    form.appendChild(expField);

    reasonSelect.addEventListener('change', () => {
      const isOther = reasonSelect.value === 'Other';
      expInput.required = isOther;
      expStar.hidden = !isOther;
      expInput.placeholder = isOther ? 'Please explain why this account status change is needed (required)...' : 'Optional notes for Admin approval...';
    });

    const errorEl = el('p', 'error-message');
    errorEl.role = 'alert';
    errorEl.hidden = true;
    form.appendChild(errorEl);

    body.appendChild(form);

    const cancelBtn = el('button', 'ghost-btn', 'Cancel');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', () => dialog.close());
    const submitBtn = el('button', 'primary-btn', 'Submit Request');
    submitBtn.type = 'button';
    submitBtn.addEventListener('click', () => form.requestSubmit());
    footer.append(cancelBtn, submitBtn);

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      errorEl.hidden = true;
      const requestedAction = actionSelect.value;
      const reason = reasonSelect.value;
      const explanation = expInput.value.trim();
      if (!reason) {
        errorEl.textContent = 'Please select a reason.';
        errorEl.hidden = false;
        reasonSelect.focus();
        return;
      }
      if (reason === 'Other' && !explanation) {
        errorEl.textContent = 'Additional explanation is required when selecting Other.';
        errorEl.hidden = false;
        expInput.focus();
        return;
      }

      const res = global.RequestService.submitPatientStatus({
        patientId: patient.id,
        requestedAction,
        reason,
        explanation
      });
      if (!res.ok) {
        errorEl.textContent = res.error;
        errorEl.hidden = false;
        return;
      }
      dialog.close('submitted');
      if (typeof showToast === 'function') showToast('Resident account status request submitted.');
      if (typeof onSubmitted === 'function') onSubmitted(res.request);
    });

    document.body.appendChild(dialog);
    dialog.showModal();
    reasonSelect.focus();
  }

  /* ========================================================================
     Staff Account Status Request Modal
     ======================================================================== */
  function openStaffStatusRequestModal(staff, onSubmitted) {
    if (!staff) return;
    const { dialog, body, footer } = createModalDialog(
      'Staff Account Status Request',
      'Submit an account activation or deactivation request for Admin review.',
      'kp-dialog--medium'
    );
    dialog.setAttribute('closedby', 'closerequest');

    const form = document.createElement('form');
    form.className = 'kp-modal-form';

    const banner = el('div', 'kp-summary-banner');
    banner.appendChild(el('div', 'kp-summary-banner-label', 'Staff Account'));
    banner.appendChild(el('div', 'kp-summary-banner-title', `${staff.name} (${staff.staffCode || staff.id})`));
    banner.appendChild(el('div', 'kp-summary-banner-sub', `Current Status: ${staff.active ? 'Active' : 'Inactive'}`));
    form.appendChild(banner);

    const actionField = el('div', 'form-field');
    const actionLabel = el('label', '', 'Request Option ');
    actionLabel.htmlFor = 'stf-req-action';
    actionLabel.appendChild(el('span', 'req', '*'));
    const actionSelect = document.createElement('select');
    actionSelect.id = 'stf-req-action';
    actionSelect.required = true;
    [
      { val: 'activate', label: 'Activate Account' },
      { val: 'deactivate', label: 'Deactivate Account' }
    ].forEach((optData) => {
      const opt = document.createElement('option');
      opt.value = optData.val;
      opt.textContent = optData.label;
      actionSelect.appendChild(opt);
    });
    actionSelect.value = staff.active ? 'deactivate' : 'activate';
    actionField.append(actionLabel, actionSelect);
    form.appendChild(actionField);

    const reasonField = el('div', 'form-field');
    const reasonLabel = el('label', '', 'Reason ');
    reasonLabel.htmlFor = 'stf-req-reason';
    reasonLabel.appendChild(el('span', 'req', '*'));
    const reasonSelect = document.createElement('select');
    reasonSelect.id = 'stf-req-reason';
    reasonSelect.required = true;
    const defOpt = document.createElement('option');
    defOpt.value = '';
    defOpt.textContent = 'Select a reason...';
    reasonSelect.appendChild(defOpt);
    STAFF_STATUS_REASONS.forEach((r) => {
      const opt = document.createElement('option');
      opt.value = r;
      opt.textContent = r;
      reasonSelect.appendChild(opt);
    });
    reasonField.append(reasonLabel, reasonSelect);
    form.appendChild(reasonField);

    const expField = el('div', 'form-field');
    const expLabel = el('label', '', 'Additional Explanation');
    expLabel.htmlFor = 'stf-req-exp';
    const expStar = el('span', 'req', ' *');
    expStar.hidden = true;
    expLabel.appendChild(expStar);
    const expInput = document.createElement('textarea');
    expInput.id = 'stf-req-exp';
    expInput.rows = 3;
    expInput.placeholder = 'Optional notes...';
    expField.append(expLabel, expInput);
    form.appendChild(expField);

    const reviewBox = el('div', 'kp-review-summary');
    reviewBox.hidden = true;
    form.appendChild(reviewBox);

    function syncPreview() {
      const isOther = reasonSelect.value === 'Other';
      expInput.required = isOther;
      expStar.hidden = !isOther;
      expInput.placeholder = isOther ? 'Please provide an explanation (required)...' : 'Optional notes...';

      if (reasonSelect.value) {
        reviewBox.hidden = false;
        reviewBox.innerHTML = '';
        reviewBox.appendChild(el('div', 'kp-review-title', 'Review Request'));
        reviewBox.appendChild(el('div', 'kp-review-row', `Current: ${staff.active ? 'Active' : 'Inactive'} -> Requested: ${actionSelect.value === 'activate' ? 'Active' : 'Inactive'}`));
        reviewBox.appendChild(el('div', 'kp-review-row', `Reason: ${reasonSelect.value}`));
        if (expInput.value.trim()) {
          reviewBox.appendChild(el('div', 'kp-review-row', `Explanation: ${expInput.value.trim()}`));
        }
      } else {
        reviewBox.hidden = true;
      }
    }
    actionSelect.addEventListener('change', syncPreview);
    reasonSelect.addEventListener('change', syncPreview);
    expInput.addEventListener('input', syncPreview);

    const errorEl = el('p', 'error-message');
    errorEl.role = 'alert';
    errorEl.hidden = true;
    form.appendChild(errorEl);
    body.appendChild(form);

    const cancelBtn = el('button', 'ghost-btn', 'Cancel');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', () => dialog.close());
    const submitBtn = el('button', 'primary-btn', 'Submit Request');
    submitBtn.type = 'button';
    submitBtn.addEventListener('click', () => form.requestSubmit());
    footer.append(cancelBtn, submitBtn);

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      errorEl.hidden = true;
      const requestedAction = actionSelect.value;
      const reason = reasonSelect.value;
      const explanation = expInput.value.trim();
      if (!reason) {
        errorEl.textContent = 'Please select a reason.';
        errorEl.hidden = false;
        reasonSelect.focus();
        return;
      }
      if (reason === 'Other' && !explanation) {
        errorEl.textContent = 'Additional explanation is required when selecting Other.';
        errorEl.hidden = false;
        expInput.focus();
        return;
      }

      const res = global.RequestService.submitStaffStatus({
        staffId: staff.id,
        requestedAction,
        reason,
        explanation
      });
      if (!res.ok) {
        errorEl.textContent = res.error;
        errorEl.hidden = false;
        return;
      }
      dialog.close('submitted');
      if (typeof showToast === 'function') showToast('Account status request submitted to Admin.');
      if (typeof onSubmitted === 'function') onSubmitted(res.request);
    });

    document.body.appendChild(dialog);
    dialog.showModal();
    actionSelect.focus();
  }

  /* ========================================================================
     Staff Edit Request Modal (Original vs Proposed Changes)
     ======================================================================== */
  function openEditRequestModal(targetType, record, onSubmitted) {
    if (!record) return;
    const isPatient = targetType === 'patient';
    const recordName = isPatient ? (record.name || record.username) : record.title;

    const { dialog, body, footer } = createModalDialog(
      `Edit Request: ${recordName}`,
      'Proposed changes require Admin approval before updating the record.',
      'kp-dialog--xlarge'
    );
    dialog.setAttribute('closedby', 'closerequest');

    const form = document.createElement('form');
    form.className = 'kp-modal-form';

    let originalData = {};
    const fieldConfigs = [];

    if (isPatient) {
      const d = record.details || {};
      const ec = d.emergencyContact || {};
      originalData = {
        name: record.name || '',
        address: record.address || '',
        birthdate: d.birthdate || '',
        sex: d.sex || '',
        civilStatus: d.civilStatus || '',
        contactNumber: d.contactNumber || '',
        bloodType: d.bloodType || '',
        heightCm: d.heightCm ? String(d.heightCm) : '',
        weightKg: d.weightKg ? String(d.weightKg) : '',
        allergies: (d.allergies || []).join(', '),
        conditions: (d.conditions || []).join(', '),
        maintenanceMeds: (d.maintenanceMeds || []).join(', '),
        ecName: ec.name || '',
        ecRelationship: ec.relationship || '',
        ecContactNumber: ec.contactNumber || '',
        ecAddress: ec.sameAsResident ? (record.address || '') : (ec.address || '')
      };
      fieldConfigs.push(
        { key: 'name', label: 'Full Name', type: 'text', required: true },
        { key: 'birthdate', label: 'Birthdate', type: 'date' },
        { key: 'sex', label: 'Sex', type: 'select', options: ['', 'Female', 'Male'] },
        { key: 'civilStatus', label: 'Civil Status', type: 'select', options: ['', 'Single', 'Married', 'Widowed', 'Separated'] },
        { key: 'contactNumber', label: 'Contact Number', type: 'tel' },
        { key: 'address', label: 'Home Address', type: 'text', required: true },
        { key: 'bloodType', label: 'Blood Type', type: 'select', options: ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] },
        { key: 'heightCm', label: 'Height (cm)', type: 'number' },
        { key: 'weightKg', label: 'Weight (kg)', type: 'number' },
        { key: 'allergies', label: 'Allergies (comma-separated)', type: 'text' },
        { key: 'conditions', label: 'Existing Conditions', type: 'text' },
        { key: 'maintenanceMeds', label: 'Maintenance Medicines', type: 'text' },
        { key: 'ecName', label: 'Emergency Contact Name', type: 'text' },
        { key: 'ecRelationship', label: 'Relationship', type: 'text' },
        { key: 'ecContactNumber', label: 'Emergency Contact Number', type: 'tel' },
        { key: 'ecAddress', label: 'Emergency Contact Address', type: 'text' }
      );
    } else {
      originalData = {
        title: record.title || '',
        date: record.date || '',
        startTime: record.startTime || '',
        endTime: record.endTime || '',
        location: record.location || '',
        audience: record.audience || '',
        notes: record.notes || ''
      };
      fieldConfigs.push(
        { key: 'title', label: 'Event Title', type: 'text', required: true },
        { key: 'date', label: 'Date', type: 'date', required: true },
        { key: 'startTime', label: 'Start Time', type: 'time', required: true },
        { key: 'endTime', label: 'End Time', type: 'time' },
        { key: 'location', label: 'Location', type: 'text', required: true },
        { key: 'audience', label: 'Who Should Attend', type: 'text' },
        { key: 'notes', label: 'Notes', type: 'text' }
      );
    }

    const splitWrap = el('div', 'kp-edit-split');

    // Left: Original Information
    const origCol = el('div', 'kp-edit-col kp-edit-col--original');
    origCol.appendChild(el('h2', 'kp-edit-col-title', 'Original Information'));
    const origList = el('dl', 'kp-orig-list');
    fieldConfigs.forEach((fc) => {
      const row = el('div', 'kp-orig-row');
      row.appendChild(el('dt', '', fc.label));
      row.appendChild(el('dd', '', originalData[fc.key] || 'Not recorded'));
      origList.appendChild(row);
    });
    origCol.appendChild(origList);

    // Right: Proposed Changes
    const propCol = el('div', 'kp-edit-col kp-edit-col--proposed');
    propCol.appendChild(el('h2', 'kp-edit-col-title', 'Proposed Changes'));
    const propGrid = el('div', 'kp-prop-grid');
    const inputMap = {};

    fieldConfigs.forEach((fc) => {
      const fWrap = el('div', 'form-field');
      const lbl = el('label', '', fc.label);
      lbl.htmlFor = `edit-prop-${fc.key}`;
      if (fc.required) lbl.appendChild(el('span', 'req', ' *'));

      let control;
      if (fc.type === 'select') {
        control = document.createElement('select');
        fc.options.forEach((o) => {
          const opt = document.createElement('option');
          opt.value = o;
          opt.textContent = o || 'Select / Unspecified';
          control.appendChild(opt);
        });
      } else {
        control = document.createElement('input');
        control.type = fc.type;
        if (fc.key === 'weightKg') control.step = '0.1';
        if (fc.key === 'birthdate') control.max = global.ValidationHelpers.getLocalTodayISO();
      }
      control.id = `edit-prop-${fc.key}`;
      control.value = originalData[fc.key] ?? '';
      if (fc.required) control.required = true;
      inputMap[fc.key] = control;
      fWrap.append(lbl, control);
      propGrid.appendChild(fWrap);
    });
    propCol.appendChild(propGrid);
    splitWrap.append(origCol, propCol);
    form.appendChild(splitWrap);

    // Reason + Explanation
    const reasonPanel = el('div', 'kp-edit-reason-panel');
    const rField = el('div', 'form-field');
    const rLbl = el('label', '', 'Reason for Edit Request ');
    rLbl.htmlFor = 'edit-req-reason';
    rLbl.appendChild(el('span', 'req', '*'));
    const rSelect = document.createElement('select');
    rSelect.id = 'edit-req-reason';
    rSelect.required = true;
    const rDef = document.createElement('option');
    rDef.value = '';
    rDef.textContent = 'Select a reason...';
    rSelect.appendChild(rDef);
    EDIT_REQUEST_REASONS.forEach((r) => {
      const opt = document.createElement('option');
      opt.value = r;
      opt.textContent = r;
      rSelect.appendChild(opt);
    });
    rField.append(rLbl, rSelect);

    const eField = el('div', 'form-field');
    const eLbl = el('label', '', 'Additional Explanation');
    eLbl.htmlFor = 'edit-req-exp';
    const eStar = el('span', 'req', ' *');
    eStar.hidden = true;
    eLbl.appendChild(eStar);
    const eInput = document.createElement('textarea');
    eInput.id = 'edit-req-exp';
    eInput.rows = 2;
    eInput.placeholder = 'Explain what needs correction...';
    eField.append(eLbl, eInput);

    rSelect.addEventListener('change', () => {
      const isOther = rSelect.value === 'Other';
      eInput.required = isOther;
      eStar.hidden = !isOther;
    });

    reasonPanel.append(rField, eField);
    form.appendChild(reasonPanel);

    const errorEl = el('p', 'error-message');
    errorEl.role = 'alert';
    errorEl.hidden = true;
    form.appendChild(errorEl);
    body.appendChild(form);

    const cancelBtn = el('button', 'ghost-btn', 'Cancel');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', () => dialog.close());
    const submitBtn = el('button', 'primary-btn', 'Submit Edit Request');
    submitBtn.type = 'button';
    submitBtn.addEventListener('click', () => form.requestSubmit());
    footer.append(cancelBtn, submitBtn);

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      errorEl.hidden = true;
      const proposedData = {};
      fieldConfigs.forEach((fc) => {
        proposedData[fc.key] = (inputMap[fc.key].value || '').trim();
      });

      if (isPatient) {
        if (!proposedData.name) {
          errorEl.textContent = 'Full name is required.';
          errorEl.hidden = false;
          inputMap.name.focus();
          return;
        }
        if (!proposedData.address) {
          errorEl.textContent = 'Home address is required.';
          errorEl.hidden = false;
          inputMap.address.focus();
          return;
        }
        if (proposedData.birthdate && !global.ValidationHelpers.isValidBirthdate(proposedData.birthdate)) {
          errorEl.textContent = 'Please enter a valid birthdate.';
          errorEl.hidden = false;
          inputMap.birthdate.focus();
          return;
        }
        if (proposedData.contactNumber && !global.ValidationHelpers.isValidPhone(proposedData.contactNumber)) {
          errorEl.textContent = 'Please enter a valid contact number (7–15 digits).';
          errorEl.hidden = false;
          inputMap.contactNumber.focus();
          return;
        }
        if (proposedData.ecContactNumber && !global.ValidationHelpers.isValidPhone(proposedData.ecContactNumber)) {
          errorEl.textContent = 'Please enter a valid emergency contact number.';
          errorEl.hidden = false;
          inputMap.ecContactNumber.focus();
          return;
        }
      } else {
        if (!proposedData.title || !proposedData.date || !proposedData.startTime || !proposedData.location) {
          errorEl.textContent = 'Title, date, start time, and location are required.';
          errorEl.hidden = false;
          return;
        }
        if (proposedData.endTime && proposedData.endTime <= proposedData.startTime) {
          errorEl.textContent = 'End time must be after start time.';
          errorEl.hidden = false;
          inputMap.endTime.focus();
          return;
        }
      }

      const reason = rSelect.value;
      const explanation = eInput.value.trim();
      if (!reason) {
        errorEl.textContent = 'Please select a reason for this edit request.';
        errorEl.hidden = false;
        rSelect.focus();
        return;
      }
      if (reason === 'Other' && !explanation) {
        errorEl.textContent = 'Additional explanation is required when selecting Other.';
        errorEl.hidden = false;
        eInput.focus();
        return;
      }

      const res = global.RequestService.submitEditRequest({
        targetType,
        targetId: record.id,
        originalData,
        proposedData,
        reason,
        explanation
      });
      if (!res.ok) {
        errorEl.textContent = res.error;
        errorEl.hidden = false;
        return;
      }
      dialog.close('submitted');
      if (typeof showToast === 'function') showToast('Edit request submitted for Admin approval.');
      if (typeof onSubmitted === 'function') onSubmitted(res.request);
    });

    document.body.appendChild(dialog);
    dialog.showModal();
  }

  /* ========================================================================
     Admin Centralized Request Review & Approval Modal
     ======================================================================== */
  function openRequestReviewModal(reqInput, onProcessed) {
    if (!reqInput) return;
    const req = (global.RequestService && reqInput.id && global.RequestService.getById(reqInput.id)) || reqInput;
    const role = (typeof session !== 'undefined' && session) ? session.role : '';
    const isAdminPending = role === 'admin' && req.status === 'pending';

    const { dialog, body, footer } = createModalDialog(
      `${req.requestCode || req.id} · ${req.typeLabel}`,
      `Submitted by ${req.requestedByName} (@${req.requestedByUsername}) on ${formatDateTimeShort(req.createdAt)}`,
      'kp-dialog--large'
    );
    dialog.setAttribute('closedby', 'any');

    // Overview
    body.appendChild(makeDetailSection('Request Overview', makeKeyValueGrid([
      { label: 'Request ID', value: req.requestCode || req.id },
      { label: 'Request Category', value: req.typeLabel },
      { label: 'Requesting User', value: `${req.requestedByName} (@${req.requestedByUsername})` },
      { label: 'Related Record', value: req.targetLabel },
      { label: 'Reason', value: req.reason },
      { label: 'Submission Date', value: formatDateTimeShort(req.createdAt) },
      { label: 'Current Status', badge: makeStatusBadge(req.status) },
      { label: 'Additional Explanation', value: req.explanation || 'None provided', full: true }
    ])));

    // Specific payload details
    if (req.type === 'edit_request' && req.originalData && req.proposedData) {
      const diffWrap = el('div', 'kp-diff-list');
      const keys = Object.keys(req.proposedData);
      keys.forEach((k) => {
        const origVal = String(req.originalData[k] ?? '');
        const propVal = String(req.proposedData[k] ?? '');
        const changed = origVal !== propVal;
        const row = el('div', 'kp-diff-row' + (changed ? ' kp-diff-row--changed' : ''));
        row.appendChild(el('div', 'kp-diff-field', k));
        row.appendChild(el('div', 'kp-diff-orig', origVal || '—'));
        row.appendChild(el('div', 'kp-diff-prop', propVal || '—'));
        diffWrap.appendChild(row);
      });
      const headerRow = el('div', 'kp-diff-row kp-diff-row--head');
      headerRow.append(el('div', '', 'Field'), el('div', '', 'Original Value'), el('div', '', 'Proposed Value'));
      diffWrap.prepend(headerRow);
      body.appendChild(makeDetailSection('Original vs. Proposed Changes', diffWrap));
    } else if (req.type === 'event_deletion' && req.originalData) {
      const ev = req.originalData;
      body.appendChild(makeDetailSection('Target Event Details', makeKeyValueGrid([
        { label: 'Event Title', value: ev.title, full: true },
        { label: 'Date', value: ev.date },
        { label: 'Time', value: ev.endTime ? `${ev.startTime} – ${ev.endTime}` : ev.startTime },
        { label: 'Location', value: ev.location },
        { label: 'Audience', value: ev.audience || 'All residents' },
        { label: 'Notes', value: ev.notes || 'None', full: true }
      ])));
    } else if (req.type === 'patient_status' || req.type === 'staff_status') {
      body.appendChild(makeDetailSection('Requested Account Change', makeKeyValueGrid([
        { label: 'Current Account Status', badge: makeStatusBadge(req.currentStatus) },
        { label: 'Requested Account Status', badge: makeStatusBadge(req.requestedStatus) }
      ])));
    }

    // Admin Remarks / Decision Info
    let remarksTextarea = null;
    if (isAdminPending) {
      const remField = el('div', 'form-field');
      const remLbl = el('label', '', 'Admin Remarks (Optional)');
      remLbl.htmlFor = 'admin-req-remarks';
      remarksTextarea = document.createElement('textarea');
      remarksTextarea.id = 'admin-req-remarks';
      remarksTextarea.rows = 3;
      remarksTextarea.placeholder = 'Add remarks or instructions for the requesting staff member...';
      remField.append(remLbl, remarksTextarea);
      body.appendChild(makeDetailSection('Administrator Review', remField));
    } else {
      body.appendChild(makeDetailSection('Review Outcome', makeKeyValueGrid([
        { label: 'Decision', badge: makeStatusBadge(req.status) },
        { label: 'Reviewed By', value: req.reviewedBy || 'Pending review' },
        { label: 'Reviewed On', value: req.reviewedAt ? formatDateTimeShort(req.reviewedAt) : 'Not reviewed yet' },
        { label: 'Admin Remarks', value: req.adminRemarks || 'No remarks provided', full: true }
      ])));
    }

    const closeBtn = el('button', 'ghost-btn', 'Close');
    closeBtn.type = 'button';
    closeBtn.autofocus = true;
    closeBtn.addEventListener('click', () => dialog.close());
    footer.appendChild(closeBtn);

    if (isAdminPending) {
      const rejectBtn = el('button', 'danger-btn', 'Reject Request');
      rejectBtn.type = 'button';
      rejectBtn.addEventListener('click', async () => {
        const remarks = remarksTextarea ? remarksTextarea.value.trim() : '';
        dialog.close();
        const ok = await confirmDialog({
          title: 'Reject This Request?',
          message: `Reject ${req.requestCode} (${req.typeLabel}) from ${req.requestedByName}? Existing records will remain unchanged.`,
          confirmLabel: 'Yes, Reject',
          danger: true
        });
        if (!ok) return;
        const res = global.RequestService.processRequest({
          requestId: req.id,
          decision: 'rejected',
          adminRemarks: remarks
        });
        if (res.ok) {
          if (typeof showToast === 'function') showToast('Request rejected.');
          if (typeof onProcessed === 'function') onProcessed(res.request);
        } else if (typeof showToast === 'function') {
          showToast(res.error || 'Could not process request.');
        }
      });

      const approveBtn = el('button', 'primary-btn', 'Approve Request');
      approveBtn.type = 'button';
      approveBtn.addEventListener('click', async () => {
        const remarks = remarksTextarea ? remarksTextarea.value.trim() : '';
        dialog.close();
        const ok = await confirmDialog({
          title: 'Approve This Request?',
          message: `Approve ${req.requestCode} (${req.typeLabel}) for ${req.targetLabel}? The requested change will be applied immediately.`,
          confirmLabel: 'Yes, Approve'
        });
        if (!ok) return;
        const res = global.RequestService.processRequest({
          requestId: req.id,
          decision: 'approved',
          adminRemarks: remarks
        });
        if (res.ok) {
          if (typeof showToast === 'function') showToast('Request approved and applied.');
          if (typeof onProcessed === 'function') onProcessed(res.request);
        } else if (typeof showToast === 'function') {
          showToast(res.error || 'Could not process request.');
        }
      });

      footer.append(rejectBtn, approveBtn);
    }

    document.body.appendChild(dialog);
    dialog.showModal();
  }

  /* ========================================================================
     Admin Direct Edit Staff Modal
     ======================================================================== */
  function openEditStaffModal(staffInput, onUpdated) {
    if (!staffInput) return;
    const staff = (global.StaffService && staffInput.id && global.StaffService.getById(staffInput.id)) || staffInput;
    const { dialog, body, footer } = createModalDialog(
      `Edit Staff: ${staff.name}`,
      `${staff.staffCode || staff.id} · Direct Administrator Update`,
      'kp-dialog--medium'
    );
    dialog.setAttribute('closedby', 'closerequest');

    const form = document.createElement('form');
    form.className = 'kp-modal-form';

    const grid = el('div', 'form-grid');
    const makeInputField = (id, label, type, val, required, placeholder = '') => {
      const wrap = el('div', 'form-field');
      const lbl = el('label', '', label);
      lbl.htmlFor = id;
      if (required) lbl.appendChild(el('span', 'req', ' *'));
      const inp = document.createElement('input');
      inp.type = type;
      inp.id = id;
      inp.value = val ?? '';
      if (required) inp.required = true;
      if (placeholder) inp.placeholder = placeholder;
      wrap.append(lbl, inp);
      return { wrap, inp };
    };

    const fName = makeInputField('edit-stf-name', 'Full Name', 'text', staff.name, true);
    const fUser = makeInputField('edit-stf-user', 'Username', 'text', staff.username, true);
    const fPos = makeInputField('edit-stf-pos', 'Position', 'text', staff.position, false, 'e.g. Barangay Health Worker');
    const fPhone = makeInputField('edit-stf-phone', 'Contact Number', 'tel', staff.contactNumber, false, 'e.g. 0917 123 4567');
    const fEmail = makeInputField('edit-stf-email', 'Email Address', 'email', staff.email, false, 'e.g. staff@brgy386.local');
    const fPwd = makeInputField('edit-stf-pwd', 'New Password (optional)', 'text', '', false, 'Leave blank to keep current password');
    grid.append(fName.wrap, fUser.wrap, fPos.wrap, fPhone.wrap, fEmail.wrap, fPwd.wrap);
    form.appendChild(grid);

    const errorEl = el('p', 'error-message');
    errorEl.role = 'alert';
    errorEl.hidden = true;
    form.appendChild(errorEl);
    body.appendChild(form);

    const cancelBtn = el('button', 'ghost-btn', 'Cancel');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', () => dialog.close());
    const saveBtn = el('button', 'primary-btn', 'Save Changes');
    saveBtn.type = 'button';
    saveBtn.addEventListener('click', () => form.requestSubmit());
    footer.append(cancelBtn, saveBtn);

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      errorEl.hidden = true;
      const res = global.StaffService.updateProfile(staff.id, {
        name: fName.inp.value.trim(),
        username: fUser.inp.value.trim(),
        position: fPos.inp.value.trim(),
        contactNumber: fPhone.inp.value.trim(),
        email: fEmail.inp.value.trim(),
        password: fPwd.inp.value
      });
      if (!res.ok) {
        errorEl.textContent = res.error;
        errorEl.hidden = false;
        return;
      }
      dialog.close('saved');
      if (typeof showToast === 'function') showToast('Staff account updated.');
      if (typeof onUpdated === 'function') onUpdated(res.staff);
    });

    document.body.appendChild(dialog);
    dialog.showModal();
    fName.inp.focus();
  }

  /* ========================================================================
     Admin Direct Edit Event Modal
     ======================================================================== */
  function openEditEventModal(evInput, onUpdated) {
    if (!evInput) return;
    const ev = (global.EventService && evInput.id && global.EventService.getById(evInput.id)) || evInput;
    const { dialog, body, footer } = createModalDialog(
      `Edit Event: ${ev.title}`,
      `${ev.eventCode || ev.id} · Direct Administrator Update`,
      'kp-dialog--medium'
    );
    dialog.setAttribute('closedby', 'closerequest');

    const form = document.createElement('form');
    form.className = 'kp-modal-form';

    const grid = el('div', 'form-grid');
    const makeInputField = (id, label, type, val, required, full = false) => {
      const wrap = el('div', 'form-field' + (full ? ' form-field--full' : ''));
      const lbl = el('label', '', label);
      lbl.htmlFor = id;
      if (required) lbl.appendChild(el('span', 'req', ' *'));
      const inp = document.createElement('input');
      inp.type = type;
      inp.id = id;
      inp.value = val ?? '';
      if (required) inp.required = true;
      wrap.append(lbl, inp);
      return { wrap, inp };
    };

    const fTitle = makeInputField('edit-ev-title', 'Event Title', 'text', ev.title, true, true);
    const fDate = makeInputField('edit-ev-date', 'Date', 'date', ev.date, true);
    const fStart = makeInputField('edit-ev-start', 'Start Time', 'time', ev.startTime, true);
    const fEnd = makeInputField('edit-ev-end', 'End Time (optional)', 'time', ev.endTime || '', false);
    const fLoc = makeInputField('edit-ev-loc', 'Location', 'text', ev.location, true);
    const fAud = makeInputField('edit-ev-aud', 'Target Audience (optional)', 'text', ev.audience || '', false, true);
    const fNotes = makeInputField('edit-ev-notes', 'Notes (optional)', 'text', ev.notes || '', false, true);
    grid.append(fTitle.wrap, fDate.wrap, fStart.wrap, fEnd.wrap, fLoc.wrap, fAud.wrap, fNotes.wrap);
    form.appendChild(grid);

    const errorEl = el('p', 'error-message');
    errorEl.role = 'alert';
    errorEl.hidden = true;
    form.appendChild(errorEl);
    body.appendChild(form);

    const cancelBtn = el('button', 'ghost-btn', 'Cancel');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', () => dialog.close());
    const saveBtn = el('button', 'primary-btn', 'Save Changes');
    saveBtn.type = 'button';
    saveBtn.addEventListener('click', () => form.requestSubmit());
    footer.append(cancelBtn, saveBtn);

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      errorEl.hidden = true;
      const res = global.EventService.updateByAdmin(ev.id, {
        title: fTitle.inp.value.trim(),
        date: fDate.inp.value,
        startTime: fStart.inp.value,
        endTime: fEnd.inp.value,
        location: fLoc.inp.value.trim(),
        audience: fAud.inp.value.trim(),
        notes: fNotes.inp.value.trim()
      });
      if (!res.ok) {
        errorEl.textContent = res.error;
        errorEl.hidden = false;
        return;
      }
      dialog.close('saved');
      if (typeof showToast === 'function') showToast('Event updated.');
      if (typeof onUpdated === 'function') onUpdated(res.event);
    });

    document.body.appendChild(dialog);
    dialog.showModal();
    fTitle.inp.focus();
  }

  global.showPatientDetailsModal = showPatientDetailsModal;
  global.showStaffDetailsModal = showStaffDetailsModal;
  global.showEventDetailsModal = showEventDetailsModal;
  global.showPrescriptionDetailsModal = showPrescriptionDetailsModal;
  global.showActivityDetailModal = showActivityDetailModal;
  global.showImageLightbox = showImageLightbox;
  global.openEventDeletionRequestModal = openEventDeletionRequestModal;
  global.openPatientStatusRequestModal = openPatientStatusRequestModal;
  global.openStaffStatusRequestModal = openStaffStatusRequestModal;
  global.openEditRequestModal = openEditRequestModal;
  global.openEditStaffModal = openEditStaffModal;
  global.openEditEventModal = openEditEventModal;
  global.openRequestReviewModal = openRequestReviewModal;
  global.formatBytes = formatBytes;
  global.formatDateTimeShort = formatDateTimeShort;
  global.makeStatusBadge = makeStatusBadge;
})(window);
