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
    tr.title = 'Click to view complete patient details';
    tr.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      showPatientDetailsModal(patient);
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
    if (ev.date < today) tr.className = 'event-row--past';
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

  const addBtn = document.getElementById('add-patient-btn');
  if (addBtn) addBtn.addEventListener('click', () => openPatientForm(null));

  const cancelBtn = document.getElementById('patient-form-cancel');
  if (cancelBtn) cancelBtn.addEventListener('click', closePatientForm);

  const form = document.getElementById('patient-form');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const errorEl = document.getElementById('patient-form-error');
      errorEl.hidden = true;

      const id = document.getElementById('patient-form-id').value;
      const name = document.getElementById('patient-name').value.trim(); 
      const address = document.getElementById('patient-address').value.trim();
      const username = document.getElementById('patient-username').value.trim();
      const password = document.getElementById('patient-password').value;

      let result;
      if (id) {
        result = PatientStore.updateProfile(id, { username, name, address, password });
      } else {        result = PatientStore.updateProfile(id, { username, name, address, password });
        if (!password) {
          errorEl.textContent = 'Password is required for a new account.';
          errorEl.hidden = false;
          return;
        }
        result = PatientStore.create({ username, password, name, address });
      }

      if (!result.ok) {
        errorEl.textContent = result.error || 'Something went wrong.';
        errorEl.hidden = false;
        return;
      }

      // Save the rest of the My Details info (works for both Add and Edit)
      const val = (fieldId) => document.getElementById(fieldId).value.trim();
      const ecSame = document.getElementById('patient-ec-same').checked;
      PatientStore.updateDetails(id || result.patient.id, {
        birthdate: val('patient-birthdate'),
        sex: val('patient-sex'),
        civilStatus: val('patient-civil-status'),
        contactNumber: val('patient-contact'),
        bloodType: val('patient-blood-type'),
        heightCm: val('patient-height') ? Number(val('patient-height')) : null,
        weightKg: val('patient-weight') ? Number(val('patient-weight')) : null,
        allergies: splitList(val('patient-allergies')),
        conditions: splitList(val('patient-conditions')),
        maintenanceMeds: splitList(val('patient-meds')),
        emergencyContact: {
          name: val('patient-ec-name'),
          relationship: val('patient-ec-relationship'),
          contactNumber: val('patient-ec-contact'),
          sameAsResident: ecSame,
          address: ecSame ? '' : val('patient-ec-address')
        }
      });
      closePatientForm();
      const curSearch = document.getElementById('patients-table-search')?.value.trim() || '';
      renderPatientsTable(curSearch);
      renderDashboardStats();
      showToast(id ? 'Patient updated.' : 'Patient account created.');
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
