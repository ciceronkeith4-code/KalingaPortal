function renderDashboardStats() {
  const patients = PatientStore.getAll();
  const totalEl = document.getElementById('stat-total-patients');
  const archivedEl = document.getElementById('stat-archived-patients');
  const apptEl = document.getElementById('stat-total-appointments');

  if (totalEl) totalEl.textContent = patients.length;
  if (archivedEl) archivedEl.textContent = patients.filter((p) => p.archived).length;
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (apptEl) apptEl.textContent = EventStore.getUpcoming(todayStr).length;
}

function statusPill(text, className) {
  const span = document.createElement('span');
  span.className = `status-pill ${className}`;
  span.textContent = text;
  return span;
}

let patientsActiveTab = 'active';

function renderPatientsTable(searchQuery = '') {
  const tbody = document.getElementById('patients-table-body');
  const emptyEl = document.getElementById('patients-empty');
  const countBadge = document.getElementById('patients-records-count');
  const activeCountEl = document.getElementById('patients-tab-count-active');
  const archivedCountEl = document.getElementById('patients-tab-count-archived');
  if (!tbody) return;

  const allPatients = PatientStore.getAll();
  if (activeCountEl) activeCountEl.textContent = allPatients.filter((p) => !p.archived).length;
  if (archivedCountEl) archivedCountEl.textContent = allPatients.filter((p) => p.archived).length;

  let patients = allPatients.filter((p) => (patientsActiveTab === 'archived' ? p.archived : !p.archived));
  const totalCount = patients.length;

  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    patients = patients.filter((p) =>
      (p.name && p.name.toLowerCase().includes(q)) ||
      (p.username && p.username.toLowerCase().includes(q)) ||
      (p.address && p.address.toLowerCase().includes(q)) ||
      (p.age !== undefined && String(p.age).includes(q))
    );
  }

  if (countBadge) {
    if (searchQuery) {
      countBadge.textContent = `${patients.length} of ${totalCount} ${patientsActiveTab} patients`;
    } else {
      countBadge.textContent = `${totalCount} ${patientsActiveTab} patient${totalCount === 1 ? '' : 's'}`;
    }
  }

  tbody.innerHTML = '';

  if (patients.length === 0) {
    if (emptyEl) {
      emptyEl.hidden = false;
      emptyEl.style.display = 'flex';
      const msgNode = emptyEl.querySelector('.empty-state-msg') || emptyEl.lastChild;
      if (searchQuery) {
        msgNode.textContent = `No patients found matching "${searchQuery}".`;
      } else {
        msgNode.textContent = patientsActiveTab === 'archived' ? 'No archived patients.' : 'No active patients.';
      }
    }
    return;
  }

  if (emptyEl) {
    emptyEl.hidden = true;
    emptyEl.style.display = 'none';
  }

  patients.forEach((patient) => {
    const tr = document.createElement('tr');
    tr.className = 'patient-row-clickable';
    tr.tabIndex = 0;
    tr.title = 'Click to view complete patient details';
    tr.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      showPatientDetailsModal(patient);
    });
    tr.addEventListener('keydown', (e) => {
      if (e.target.closest('button')) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        showPatientDetailsModal(patient);
      }
    });

    const nameTd = document.createElement('td');
    nameTd.className = 'col-name' + (!patient.name ? ' table-empty-val' : '');
    nameTd.textContent = patient.name || patient.username || '-';
    nameTd.title = patient.name || patient.username || '-';
    tr.appendChild(nameTd);

    const statusTd = document.createElement('td');
    statusTd.className = 'col-status';
    statusTd.appendChild(patient.archived ? statusPill('Archived', 'archived') : statusPill('Active', 'active'));
    tr.appendChild(statusTd);

    const actionsTd = document.createElement('td');
    actionsTd.className = 'actions-cell col-actions';

    // Details button
    const detailsBtn = makeIconRowBtn({ action: 'details', label: 'View details' });
    detailsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      showPatientDetailsModal(patient);
    });
    actionsTd.appendChild(detailsBtn);

    const editBtn = makeIconRowBtn({ action: 'edit', label: 'Edit patient' });
    editBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openPatientForm(patient);
    });
    actionsTd.appendChild(editBtn);

    const toggleBtn = makeIconRowBtn({
      action: patient.archived ? 'unarchive' : 'archive',
      label: patient.archived ? 'Unarchive' : 'Archive'
    });
    toggleBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const willArchive = !patient.archived;
      const ok = await confirmDialog({
        title: willArchive ? 'Archive this patient?' : 'Restore this patient?',
        message: willArchive
          ? `${patient.name || patient.username} will no longer be able to log in until restored. Their records are kept.`
          : `${patient.name || patient.username} will be able to log in again.`,
        confirmLabel: willArchive ? 'Yes, Archive' : 'Yes, Restore',
        cancelLabel: 'Cancel',
        danger: willArchive
      });
      if (!ok) return;
      PatientStore.setArchived(patient.id, willArchive);
      const curSearch = document.getElementById('patients-table-search')?.value.trim() || '';
      renderPatientsTable(curSearch);
      renderDashboardStats();
      showToast(willArchive ? 'Patient archived.' : 'Patient restored.');
    });
    actionsTd.appendChild(toggleBtn);



    tr.appendChild(actionsTd);
    tbody.appendChild(tr);
  });
}

// "13:30" -> "1:30 PM"
function formatTime12(hhmm) {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${suffix}`;
}

function renderScheduleTable() {
  const tbody = document.getElementById('schedule-table-body');
  if (!tbody) return;

  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const all = EventStore.getAll();
  // Upcoming first (soonest on top), then past events (most recent first)
  const upcoming = all.filter((ev) => ev.date >= today);
  const past = all.filter((ev) => ev.date < today).reverse();
  const entries = upcoming.concat(past);

  tbody.innerHTML = '';

  if (entries.length === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 5;
    td.className = 'table-empty-val';
    td.textContent = 'No events yet.';
    tr.appendChild(td);
    tbody.appendChild(tr);
  }

  entries.forEach((ev) => {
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
      ['col-date', 'Date', ev.date],
      ['col-time', 'Time', time],
      ['col-reason', 'Event', ev.title],
      ['col-location', 'Location', ev.location],
      ['col-audience', 'Who should attend', ev.audience || '-']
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

  if (typeof KalingaCalendar !== 'undefined') KalingaCalendar.render();
}

// "Penicillin, Shrimp" -> ["Penicillin", "Shrimp"]
function splitList(text) {
  return text.split(',').map((s) => s.trim()).filter(Boolean);
}

// Opens the patient form: empty for Add, filled in for Edit
function openPatientForm(patient) {
  const form = document.getElementById('patient-form');
  const errorEl = document.getElementById('patient-form-error');
  if (!form) return;

  // Show only the resident form (and jump to the Accounts tab when editing)
  if (patient) document.querySelector('.nav-item[data-view="accounts"]')?.click();
  document.getElementById('account-type-picker').hidden = true;
  document.getElementById('staff-form').hidden = true;

  form.reset(); // clears every field at once
  errorEl.hidden = true;
  errorEl.textContent = '';

  const set = (id, value) => { document.getElementById(id).value = value ?? ''; };
  const passwordField = document.getElementById('patient-password');
  const d = (patient && patient.details) || {};
  const ec = d.emergencyContact || {};

  if (patient) {
    document.getElementById('patient-form-title').textContent = 'Edit Patient';
    set('patient-form-id', patient.id);
    set('patient-name', patient.name);
    set('patient-username', patient.username);
    set('patient-address', patient.address);
    set('patient-birthdate', d.birthdate);
    set('patient-sex', d.sex);
    set('patient-civil-status', d.civilStatus);
    set('patient-contact', d.contactNumber);
    set('patient-blood-type', d.bloodType);
    set('patient-height', d.heightCm);
    set('patient-weight', d.weightKg);
    set('patient-allergies', (d.allergies || []).join(', '));
    set('patient-conditions', (d.conditions || []).join(', '));
    set('patient-meds', (d.maintenanceMeds || []).join(', '));
    set('patient-ec-name', ec.name);
    set('patient-ec-relationship', ec.relationship);
    set('patient-ec-contact', ec.contactNumber);
    set('patient-ec-address', ec.address);
    document.getElementById('patient-ec-same').checked = !!ec.sameAsResident;
    // When editing, the password can stay blank to keep the current one
    passwordField.required = false;
    passwordField.placeholder = 'Leave blank to keep current password';
  } else {
    document.getElementById('patient-form-title').textContent = 'Add Patient';
    set('patient-form-id', '');
    passwordField.required = true;
    passwordField.placeholder = '';
  }

  // Birthdate can't be in the future
  const now = new Date();
  document.getElementById('patient-birthdate').max =
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  // Grey out the emergency address when "Same as resident's address" is ticked
  const ecSame = document.getElementById('patient-ec-same');
  const ecAddress = document.getElementById('patient-ec-address');
  ecAddress.disabled = ecSame.checked;
  ecSame.onchange = () => { ecAddress.disabled = ecSame.checked; };

  form.hidden = false;
  document.getElementById('patient-name').focus();
}

function closePatientForm() {
  const form = document.getElementById('patient-form');
  if (form) form.hidden = true;
  document.getElementById('account-type-picker').hidden = false; // back to the Resident / Staff choice
}


document.addEventListener('DOMContentLoaded', () => {
  renderDashboardStats();
  renderPatientsTable();
  renderScheduleTable();

  // Patients Table Live Search
  const patientsSearch = document.getElementById('patients-table-search');
  const patientsSearchClear = document.getElementById('patients-table-search-clear');
  if (patientsSearch) {
    patientsSearch.addEventListener('input', (e) => {
      const q = e.target.value.trim();
      if (patientsSearchClear) patientsSearchClear.hidden = !q;
      renderPatientsTable(q);
    });
  }
  if (patientsSearchClear) {
    patientsSearchClear.addEventListener('click', () => {
      if (patientsSearch) {
        patientsSearch.value = '';
        patientsSearchClear.hidden = true;
        renderPatientsTable('');
        patientsSearch.focus();
      }
    });
  }

  // Patients Active / Archived Tabs
  const patientsTabs = document.getElementById('patients-view-tabs');
  if (patientsTabs) {
    patientsTabs.querySelectorAll('.view-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        patientsActiveTab = btn.dataset.tab;
        patientsTabs.querySelectorAll('.view-tab-btn').forEach((b) => {
          const isActive = b === btn;
          b.classList.toggle('active', isActive);
          b.setAttribute('aria-selected', isActive ? 'true' : 'false');
        });
        renderPatientsTable(patientsSearch?.value.trim() || '');
      });
    });
  }

  if (typeof KalingaCalendar !== 'undefined') {
    KalingaCalendar.init({
      container: 'calendar-widget-container',
      role: 'admin',
      onUpdate: () => {
        renderScheduleTable();
        renderDashboardStats();
      }
    });
  }

    // Accounts tab: choose Resident or Staff
  const staffForm = document.getElementById('staff-form');
  const picker = document.getElementById('account-type-picker');
  document.getElementById('choose-resident').addEventListener('click', () => openPatientForm(null));
  document.getElementById('choose-staff').addEventListener('click', () => {
    staffForm.reset();
    document.getElementById('staff-form-error').hidden = true;
    picker.hidden = true;
    staffForm.hidden = false;
    document.getElementById('staff-name').focus();
  });
  document.getElementById('staff-form-cancel').addEventListener('click', () => {
    staffForm.hidden = true;
    picker.hidden = false;
  });
  staffForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const errorEl = document.getElementById('staff-form-error');
    const result = StaffStore.create({
      name: document.getElementById('staff-name').value.trim(),
      username: document.getElementById('staff-username').value.trim(),
      password: document.getElementById('staff-password').value,
      position: document.getElementById('staff-position').value.trim()
    });
    if (!result.ok) {
      errorEl.textContent = result.error;
      errorEl.hidden = false;
      return;
    }
    staffForm.hidden = true;
    picker.hidden = false;
    showToast('Staff account created.');
  });

  const cancelBtn = document.getElementById('patient-form-cancel');
  if (cancelBtn) cancelBtn.addEventListener('click', closePatientForm);

  const form = document.getElementById('patient-form');
  if (form) {
    let isSavingPatient = false;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (isSavingPatient) return;

      const errorEl = document.getElementById('patient-form-error');
      const showFormError = (msg, focusId) => {
        errorEl.textContent = msg;
        errorEl.hidden = false;
        if (focusId) {
          const el = document.getElementById(focusId);
          if (el) el.focus();
        }
      };

      errorEl.hidden = true;
      errorEl.textContent = '';

      const val = (fieldId) => (document.getElementById(fieldId)?.value || '').trim();
      const id = val('patient-form-id');
      const name = val('patient-name');
      const address = val('patient-address');
      const username = val('patient-username');
      const password = document.getElementById('patient-password').value;
      const birthdate = val('patient-birthdate');
      const sex = val('patient-sex');
      const contactNumber = val('patient-contact');
      const ecContactNumber = val('patient-ec-contact');
      const heightRaw = val('patient-height');
      const weightRaw = val('patient-weight');

      if (!name) return showFormError('Full name is required.', 'patient-name');
      if (!username) return showFormError('Username is required.', 'patient-username');
      if (!ValidationHelpers.isValidUsername(username)) {
        return showFormError('Username must be 3–32 characters using only letters, numbers, dots, underscores, or hyphens (no spaces).', 'patient-username');
      }
      if (!id && !password) {
        return showFormError('Password is required for a new account.', 'patient-password');
      }
      if (password && password.length < 6) {
        return showFormError('Password must be at least 6 characters long.', 'patient-password');
      }
      if (!birthdate || !ValidationHelpers.isValidBirthdate(birthdate)) {
        return showFormError('Please enter a valid birthdate (not in the future).', 'patient-birthdate');
      }
      if (!sex) return showFormError('Please select the patient’s sex.', 'patient-sex');
      if (!address) return showFormError('Home address is required.', 'patient-address');
      if (contactNumber && !ValidationHelpers.isValidPhone(contactNumber)) {
        return showFormError('Please enter a valid contact number (7–15 digits).', 'patient-contact');
      }
      if (ecContactNumber && !ValidationHelpers.isValidPhone(ecContactNumber)) {
        return showFormError('Please enter a valid emergency contact number (7–15 digits).', 'patient-ec-contact');
      }
      if (heightRaw) {
        const h = Number(heightRaw);
        if (Number.isNaN(h) || h < 30 || h > 250) {
          return showFormError('Height must be between 30 and 250 cm.', 'patient-height');
        }
      }
      if (weightRaw) {
        const w = Number(weightRaw);
        if (Number.isNaN(w) || w < 1 || w > 300) {
          return showFormError('Weight must be between 1 and 300 kg.', 'patient-weight');
        }
      }

      isSavingPatient = true;
      try {
        const computedAge = calcAge(birthdate);
        let result;
        if (id) {
          result = PatientStore.updateProfile(id, { username, name, age: computedAge ?? '', address, password });
        } else {
          result = PatientStore.create({ username, password, name, age: computedAge ?? '', address });
        }

        if (!result.ok) {
          showFormError(result.error || 'Something went wrong.', 'patient-username');
          return;
        }

        // Save the rest of the My Details info (works for both Add and Edit)
        const ecSame = document.getElementById('patient-ec-same').checked;
        PatientStore.updateDetails(id || result.patient.id, {
          birthdate,
          sex,
          civilStatus: val('patient-civil-status'),
          contactNumber,
          bloodType: val('patient-blood-type'),
          heightCm: heightRaw ? Number(heightRaw) : null,
          weightKg: weightRaw ? Number(weightRaw) : null,
          allergies: splitList(val('patient-allergies')),
          conditions: splitList(val('patient-conditions')),
          maintenanceMeds: splitList(val('patient-meds')),
          emergencyContact: {
            name: val('patient-ec-name'),
            relationship: val('patient-ec-relationship'),
            contactNumber: ecContactNumber,
            sameAsResident: ecSame,
            address: ecSame ? '' : val('patient-ec-address')
          }
        });
        closePatientForm();
        const curSearch = document.getElementById('patients-table-search')?.value.trim() || '';
        renderPatientsTable(curSearch);
        renderDashboardStats();
                if (id) {
          // Edited: go back to the Patients list, like staff
          document.querySelector('.nav-item[data-view="patients"]')?.click();
          showToast('Patient updated.');
        } else {
          showToast('Patient account created.');
        }
      } finally {
        isSavingPatient = false;
      }
    });
  }

  document.addEventListener('kalinga:viewchange', (e) => {
    if (e.detail.view === 'patients') {
      const curSearch = document.getElementById('patients-table-search')?.value.trim() || '';
      renderPatientsTable(curSearch);
    }
    if (e.detail.view === 'schedule') {
      renderScheduleTable();
      if (typeof KalingaCalendar !== 'undefined') KalingaCalendar.render();
    }
    if (e.detail.view === 'dashboard') renderDashboardStats();
  });
});
