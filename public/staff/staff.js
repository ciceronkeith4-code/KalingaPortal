function statusPill(text, className) {
  const span = document.createElement('span');
  span.className = `status-pill ${className}`;
  span.textContent = text;
  return span;
}

function renderDashboardStats() {
  const patients = PatientStore.getAll();
  const allRx = PatientStore.getAllPrescriptions(); 

  const activeEl = document.getElementById('stat-active-patients');
  const pendingRxEl = document.getElementById('stat-pending-rx');
  const archivedEl = document.getElementById('stat-archived-patients');
  const apptEl = document.getElementById('stat-total-appointments');

  if (activeEl) activeEl.textContent = patients.filter((p) => !p.archived).length;
    const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (pendingRxEl) pendingRxEl.textContent = allRx.filter((rx) => rx.dateGiven === todayStr).length;
  if (archivedEl) archivedEl.textContent = patients.filter((p) => p.archived).length;
  if (apptEl) apptEl.textContent = EventStore.getUpcoming(todayStr).length;
}
  
let patientsActiveTab = 'active';

const INACTIVE_AFTER_MONTHS = 6;

const PATIENT_TAB_HINTS = {
  active: 'Logged in within the last 6 months.',
  inactive: 'No login in the last 6 months (or never). They can still log in. Review and decide whether to deactivate.',
  archived: 'Turned off by staff. These residents cannot log in until activated again.'
};

// Logged in within the last 6 months? (never logged in = not recent)
function isRecentlyActive(patient) {
  if (!patient.lastLogin) return false;
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - INACTIVE_AFTER_MONTHS);
  return new Date(patient.lastLogin) >= cutoff;
}

// Which tab a patient belongs to: 'active', 'inactive' or 'archived' (shown as "Deactivated")
function patientTabOf(patient) {
  if (patient.archived) return 'archived';
  return isRecentlyActive(patient) ? 'active' : 'inactive';
}

function formatLastLogin(iso) {
  if (!iso) return 'Never';
  return new Date(iso).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
}

function getInitials(patient) {
  return (patient.name || patient.username)
    .split(' ').filter(Boolean).slice(0, 2)
    .map((word) => word[0].toUpperCase()).join('');
}

// e.g. "34 yrs · Female" (age comes from the birthdate)
function patientAgeSex(patient) {
  const d = patient.details || {};
  const age = calcAge(d.birthdate);
  const parts = [];
  if (age !== null) parts.push(`${age} yrs`);
  if (d.sex) parts.push(d.sex);
  return parts.join(' · ') || 'No details yet';
}

// Small colored status badge with a word (not color only)
function makeStatusBadge(kind, text) {
  const badge = document.createElement('span');
  badge.className = `patient-status patient-status--${kind}`;
  badge.textContent = text;
  return badge;
}

// "Penicillin, Shrimp" -> ["Penicillin", "Shrimp"]
function splitList(text) {
  return text.split(',').map((s) => s.trim()).filter(Boolean);
}

// Staff form to edit a resident's My Details (residents can only view)
function openPatientEditForm(patientId) {
  const patient = PatientStore.getById(patientId);
  if (!patient) return;
  const d = patient.details || {};
  const ec = d.emergencyContact || {};
  const title = patient.name || patient.username;

  const dialog = document.createElement('dialog');
  dialog.className = 'patient-summary patient-edit';
  dialog.setAttribute('aria-label', `Edit details for ${title}`);
  dialog.innerHTML = `
    <form class="patient-edit-form">
      <h3 class="patient-summary-name">Edit details</h3>
      <p class="patient-cell-sub patient-edit-for"></p>

      <fieldset>
        <legend>Personal information</legend>
        <div class="patient-edit-grid">
          <label>Birthdate<input type="date" name="birthdate"></label>
          <label>Sex<select name="sex"><option value="">Select</option><option>Female</option><option>Male</option></select></label>
          <label>Civil status<select name="civilStatus"><option value="">Select</option><option>Single</option><option>Married</option><option>Widowed</option><option>Separated</option></select></label>
          <label>Contact number<input type="tel" name="contactNumber" placeholder="e.g. 0917 123 4567"></label>
          <label class="full">Home address<input type="text" name="address"></label>
        </div>
      </fieldset>

      <fieldset>
        <legend>Medical information</legend>
        <div class="patient-edit-grid">
          <label>Blood type<select name="bloodType"><option value="">Unknown</option><option>A+</option><option>A-</option><option>B+</option><option>B-</option><option>AB+</option><option>AB-</option><option>O+</option><option>O-</option></select></label>
          <label>Height (cm)<input type="number" name="heightCm" min="30" max="250"></label>
          <label>Weight (kg)<input type="number" name="weightKg" min="1" max="300" step="0.1"></label>
          <label class="full">Allergies <span class="hint">(separate with commas)</span><input type="text" name="allergies" placeholder="e.g. Penicillin, Shrimp"></label>
          <label class="full">Existing conditions <span class="hint">(separate with commas)</span><input type="text" name="conditions"></label>
          <label class="full">Maintenance medicines <span class="hint">(separate with commas)</span><input type="text" name="maintenanceMeds"></label>
        </div>
      </fieldset>

      <fieldset>
        <legend>Emergency contact</legend>
        <div class="patient-edit-grid">
          <label>Name<input type="text" name="ecName"></label>
          <label>Relationship<input type="text" name="ecRelationship" placeholder="e.g. Husband"></label>
          <label>Contact number<input type="tel" name="ecContactNumber"></label>
          <label class="check full"><input type="checkbox" name="ecSame"> Same as resident's address</label>
          <label class="full">Address<input type="text" name="ecAddress"></label>
        </div>
      </fieldset>

      <fieldset>
        <legend>Photo</legend>
        <input type="file" disabled aria-describedby="photo-note">
        <p class="hint" id="photo-note">Photo upload will be available once the system's server (backend) is ready.</p>
      </fieldset>

      <p class="error-message patient-edit-error" role="alert" hidden></p>

      <div class="patient-summary-actions patient-edit-actions">
        <button type="submit" class="rx-btn">Save changes</button>
        <button type="button" class="rx-btn" data-cancel>Cancel</button>
      </div>
    </form>`;

  const form = dialog.querySelector('form');
  const f = form.elements;
  const editErr = dialog.querySelector('.patient-edit-error');
  dialog.querySelector('.patient-edit-for').textContent = title;

  // Fill in what's already saved (using .value keeps it safe from injected HTML)
  const now = new Date();
  f.birthdate.max = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  f.birthdate.value = d.birthdate || '';
  f.sex.value = d.sex || '';
  f.civilStatus.value = d.civilStatus || '';
  f.contactNumber.value = d.contactNumber || '';
  f.address.value = patient.address || '';
  f.bloodType.value = d.bloodType || '';
  f.heightCm.value = d.heightCm || '';
  f.weightKg.value = d.weightKg || '';
  f.allergies.value = (d.allergies || []).join(', ');
  f.conditions.value = (d.conditions || []).join(', ');
  f.maintenanceMeds.value = (d.maintenanceMeds || []).join(', ');
  f.ecName.value = ec.name || '';
  f.ecRelationship.value = ec.relationship || '';
  f.ecContactNumber.value = ec.contactNumber || '';
  f.ecSame.checked = !!ec.sameAsResident;
  f.ecAddress.value = ec.address || '';

  // Grey out the emergency address when "Same as resident's address" is ticked
  const syncEcAddress = () => { f.ecAddress.disabled = f.ecSame.checked; };
  f.ecSame.addEventListener('change', syncEcAddress);
  syncEcAddress();

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (editErr) {
      editErr.hidden = true;
      editErr.textContent = '';
    }
    const failEdit = (msg, field) => {
      if (editErr) {
        editErr.textContent = msg;
        editErr.hidden = false;
      } else {
        showToast(msg);
      }
      if (field) field.focus();
    };

    const birthdate = f.birthdate.value.trim();
    const contactNumber = f.contactNumber.value.trim();
    const ecContactNumber = f.ecContactNumber.value.trim();
    const heightRaw = f.heightCm.value.trim();
    const weightRaw = f.weightKg.value.trim();

    if (birthdate && !ValidationHelpers.isValidBirthdate(birthdate)) {
      return failEdit('Please enter a valid birthdate (not in the future).', f.birthdate);
    }
    if (contactNumber && !ValidationHelpers.isValidPhone(contactNumber)) {
      return failEdit('Please enter a valid contact number (7–15 digits).', f.contactNumber);
    }
    if (ecContactNumber && !ValidationHelpers.isValidPhone(ecContactNumber)) {
      return failEdit('Please enter a valid emergency contact number (7–15 digits).', f.ecContactNumber);
    }
    if (heightRaw) {
      const h = Number(heightRaw);
      if (Number.isNaN(h) || h < 30 || h > 250) {
        return failEdit('Height must be between 30 and 250 cm.', f.heightCm);
      }
    }
    if (weightRaw) {
      const w = Number(weightRaw);
      if (Number.isNaN(w) || w < 1 || w > 300) {
        return failEdit('Weight must be between 1 and 300 kg.', f.weightKg);
      }
    }

    const result = PatientStore.updateDetails(patient.id, {
      birthdate,
      sex: f.sex.value,
      civilStatus: f.civilStatus.value,
      contactNumber,
      address: f.address.value.trim(),
      bloodType: f.bloodType.value,
      heightCm: heightRaw ? Number(heightRaw) : null,
      weightKg: weightRaw ? Number(weightRaw) : null,
      allergies: splitList(f.allergies.value),
      conditions: splitList(f.conditions.value),
      maintenanceMeds: splitList(f.maintenanceMeds.value),
      emergencyContact: {
        name: f.ecName.value.trim(),
        relationship: f.ecRelationship.value.trim(),
        contactNumber: ecContactNumber,
        sameAsResident: f.ecSame.checked,
        address: f.ecSame.checked ? '' : f.ecAddress.value.trim()
      }
    });
    if (!result.ok) {
      return failEdit(result.error);
    }
    dialog.close();
    renderPatientsTable(document.getElementById('patients-table-search')?.value.trim() || '');
    showToast('Details saved.');
  });

  dialog.querySelector('[data-cancel]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove());
  document.body.appendChild(dialog);
  dialog.showModal();
}

// Simple pop-up with a quick summary of one patient (staff)
function openPatientSummary(patientId) {
  const patient = PatientStore.getById(patientId);
  if (!patient) return;
  const d = patient.details || {};
  const ec = d.emergencyContact || {};
  const title = patient.name || patient.username;

  const dialog = document.createElement('dialog');
  dialog.className = 'patient-summary';
  dialog.setAttribute('aria-label', `Summary for ${title}`);

  // Header: initials, name, age and sex
  const head = document.createElement('div');
  head.className = 'patient-summary-head';
  const avatar = document.createElement('span');
  avatar.className = 'patient-avatar patient-avatar--large';
  avatar.setAttribute('aria-hidden', 'true');
  avatar.textContent = getInitials(patient);
  const headText = document.createElement('div');
  const nameEl = document.createElement('h3');
  nameEl.className = 'patient-summary-name';
  nameEl.textContent = title;
  const subEl = document.createElement('p');
  subEl.className = 'patient-cell-sub';
  subEl.textContent = patientAgeSex(patient);
  headText.append(nameEl, subEl);
  head.append(avatar, headText);
  dialog.appendChild(head);

  // Rows of simple information
  const rows = document.createElement('dl');
  rows.className = 'patient-summary-rows';
  const addRow = (label, value, extraClass) => {
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.textContent = value || 'Not recorded';
    if (extraClass) dd.className = extraClass;
    rows.append(dt, dd);
  };
  addRow('Can log in', patient.archived ? 'No (deactivated)' : 'Yes');
  addRow('Last login', formatLastLogin(patient.lastLogin));
  addRow('Address', patient.address);
  addRow('Contact number', d.contactNumber);
  const allergies = (d.allergies || []).join(', ');
  addRow('Allergies', allergies ? `⚠ ${allergies}` : 'None recorded', allergies ? 'patient-summary-alert' : '');
  const ecText = ec.name ? `${ec.name}${ec.contactNumber ? ' · ' + ec.contactNumber : ''}` : '';
  addRow('Emergency contact', ecText);
  dialog.appendChild(rows);

  // Buttons
  const actions = document.createElement('div');
  actions.className = 'patient-summary-actions';

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.className = 'rx-btn';
  editBtn.textContent = 'Edit details';
  editBtn.addEventListener('click', () => {
    dialog.close();
    document.querySelector('.nav-item[data-view="accounts"]')?.click();
    openAddPatientForm(PatientStore.getById(patient.id));
  });

  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'rx-btn' + (patient.archived ? '' : ' patient-summary-danger');
  toggleBtn.textContent = patient.archived ? 'Activate' : 'Deactivate';
  toggleBtn.addEventListener('click', async () => {
    const willDeactivate = !patient.archived;
    dialog.close(); // close first, so the confirm box can be clicked
    const ok = await confirmDialog({
      title: willDeactivate ? 'Deactivate account?' : 'Activate account?',
      message: willDeactivate
        ? `${title} will not be able to log in until the account is activated again. Their records are kept.`
        : `${title} will be able to log in again.`,
      confirmLabel: willDeactivate ? 'Yes, deactivate' : 'Yes, activate',
      danger: willDeactivate
    });
    if (!ok) return;
    PatientStore.setArchived(patient.id, willDeactivate);
    renderPatientsTable(document.getElementById('patients-table-search')?.value.trim() || '');
    renderDashboardStats();
    showToast(willDeactivate ? 'Account deactivated.' : 'Account activated.');
  });

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'rx-btn';
  closeBtn.textContent = 'Close';
  closeBtn.addEventListener('click', () => dialog.close());

  actions.append(editBtn, toggleBtn, closeBtn);
  dialog.appendChild(actions);

  dialog.addEventListener('close', () => dialog.remove());
  document.body.appendChild(dialog);
  dialog.showModal();
}

// Opens the resident form: empty for a new resident, filled in when editing
function openAddPatientForm(patient) {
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
    passwordField.required = false; // blank = keep the current password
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

function closeAddPatientForm() {
  // In the Accounts tab the form stays open; "closing" just clears it for the next resident
  openAddPatientForm();
}

function renderPatientsTable(searchQuery = '') {
  const tbody = document.getElementById('patients-table-body');
  const emptyEl = document.getElementById('patients-empty');
  const countBadge = document.getElementById('patients-records-count');
  if (!tbody) return;

  const allPatients = PatientStore.getAll();
  ['active', 'inactive', 'archived'].forEach((tab) => {
    const el = document.getElementById(`patients-tab-count-${tab}`);
    if (el) el.textContent = allPatients.filter((p) => patientTabOf(p) === tab).length;
  });
  const hintEl = document.getElementById('patients-tab-hint');
  if (hintEl) hintEl.textContent = PATIENT_TAB_HINTS[patientsActiveTab];

  let patients = allPatients.filter((p) => patientTabOf(p) === patientsActiveTab);
  const totalCount = patients.length;
  const tabLabel = patientsActiveTab === 'archived' ? 'deactivated' : patientsActiveTab;

  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    patients = patients.filter((p) =>
      (p.name && p.name.toLowerCase().includes(q)) ||
      (p.username && p.username.toLowerCase().includes(q)) ||
      (p.address && p.address.toLowerCase().includes(q))
    );
  }

  if (countBadge) {
    countBadge.textContent = searchQuery
      ? `${patients.length} of ${totalCount} ${tabLabel} patients`
      : `${totalCount} ${tabLabel} patient${totalCount === 1 ? '' : 's'}`;
  }

  tbody.innerHTML = '';

  if (patients.length === 0) {
    if (emptyEl) {
      emptyEl.hidden = false;
      emptyEl.style.display = 'flex';
      const msgNode = emptyEl.querySelector('.empty-state-msg') || emptyEl.lastChild;
      msgNode.textContent = searchQuery
        ? `No patients found matching "${searchQuery}".`
        : `No ${tabLabel} patients.`;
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
    tr.tabIndex = 0; // reachable with the keyboard
    tr.title = 'Click to see a quick summary';
    const open = () => openPatientSummary(patient.id);
    tr.addEventListener('click', open);
    tr.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    });

    // Name: initials + name + age/sex
    const nameTd = document.createElement('td');
    nameTd.className = 'col-name';
    nameTd.dataset.label = 'Name';
    const cell = document.createElement('div');
    cell.className = 'patient-cell';
    const avatar = document.createElement('span');
    avatar.className = 'patient-avatar';
    avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = getInitials(patient);
    const text = document.createElement('div');
    const nameEl = document.createElement('div');
    nameEl.className = 'patient-cell-name';
    nameEl.textContent = patient.name || patient.username;
    const subEl = document.createElement('div');
    subEl.className = 'patient-cell-sub';
    subEl.textContent = patientAgeSex(patient);
    text.append(nameEl, subEl);
    cell.append(avatar, text);
    nameTd.appendChild(cell);
    tr.appendChild(nameTd);

    // Last login
    const loginTd = document.createElement('td');
    loginTd.className = 'col-last-login';
    loginTd.dataset.label = 'Last login';
    loginTd.textContent = formatLastLogin(patient.lastLogin);
    tr.appendChild(loginTd);

    // Status: Deactivated rows also show Active / Inactive
    const statusTd = document.createElement('td');
    statusTd.className = 'col-status';
    statusTd.dataset.label = 'Status';
    if (patient.archived) statusTd.appendChild(makeStatusBadge('deactivated', 'Deactivated'));
    statusTd.appendChild(isRecentlyActive(patient)
      ? makeStatusBadge('active', 'Active')
      : makeStatusBadge('inactive', 'Inactive'));
    tr.appendChild(statusTd);
 
    tbody.appendChild(tr);
  });
}

function setupPatientSearchAutocomplete(searchInputId, hiddenInputId, clearBtnId, listContainerId) {
  const searchInput = document.getElementById(searchInputId);
  const hiddenInput = document.getElementById(hiddenInputId);
  const clearBtn = document.getElementById(clearBtnId);
  const listContainer = document.getElementById(listContainerId);
  if (!searchInput || !hiddenInput || !listContainer) return;

  function renderList(query = '') {
    const active = PatientStore.getActive();
    let filtered = active;
    if (query) {
      const q = query.toLowerCase();
      filtered = active.filter((p) =>
        (p.name && p.name.toLowerCase().includes(q)) ||
        (p.username && p.username.toLowerCase().includes(q))
      );
    }

    listContainer.innerHTML = '';
    if (filtered.length === 0) {
      const emptyDiv = document.createElement('div');
      emptyDiv.className = 'patient-autocomplete-empty';
      emptyDiv.textContent = query ? 'No matching patients found' : 'No active patients';
      listContainer.appendChild(emptyDiv);
      listContainer.hidden = false;
      return;
    }

    filtered.forEach((patient) => {
      const item = document.createElement('div');
      item.className = 'patient-autocomplete-item';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'patient-auto-name';
      nameSpan.textContent = patient.name || patient.username;

      const userSpan = document.createElement('span');
      userSpan.className = 'patient-auto-user';
      userSpan.textContent = `@${patient.username}`;

      item.appendChild(nameSpan);
      item.appendChild(userSpan);

      item.addEventListener('mousedown', (e) => {
        e.preventDefault();
        selectPatient(patient);
      });
      listContainer.appendChild(item);
    });
    listContainer.hidden = false;
  }

  function selectPatient(patient) {
    const label = patient.name ? `${patient.name} (@${patient.username})` : `@${patient.username}`;
    searchInput.value = label;
    hiddenInput.value = patient.id;
    listContainer.hidden = true;
    if (clearBtn) clearBtn.hidden = false;
  }

  searchInput.addEventListener('focus', () => {
    renderList(searchInput.value.trim());
  });

  searchInput.addEventListener('click', () => {
    renderList(searchInput.value.trim());
  });

  searchInput.addEventListener('input', (e) => {
    const val = e.target.value.trim();
    if (clearBtn) clearBtn.hidden = !val;

    // Check for exact match
    const active = PatientStore.getActive();
    const exactMatch = active.find((p) => {
      const fullLabel = p.name ? `${p.name} (@${p.username})` : `@${p.username}`;
      return fullLabel.toLowerCase() === val.toLowerCase() ||
             (p.username && `@${p.username}`.toLowerCase() === val.toLowerCase()) ||
             (p.name && p.name.toLowerCase() === val.toLowerCase());
    });
    if (exactMatch) {
      hiddenInput.value = exactMatch.id;
    } else {
      hiddenInput.value = '';
    }

    renderList(val);
  });

  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      listContainer.hidden = true;
    } else if (e.key === 'Enter') {
      const firstItem = listContainer.querySelector('.patient-autocomplete-item');
      if (firstItem && !listContainer.hidden) {
        e.preventDefault();
        firstItem.dispatchEvent(new MouseEvent('mousedown'));
      }
    }
  });

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      searchInput.value = '';
      hiddenInput.value = '';
      clearBtn.hidden = true;
      listContainer.hidden = true;
      searchInput.focus();
    });
  }

  document.addEventListener('click', (e) => {
    if (!searchInput.contains(e.target) && !listContainer.contains(e.target)) {
      listContainer.hidden = true;
    }
  });
}

function fillEventOptions() {
  const select = document.getElementById('rx-event');
  if (!select) return;
  const previousValue = select.value;
  select.length = 1; // keep "None (walk-in)"
  EventStore.getAll().forEach((ev) => {
    const opt = document.createElement('option');
    opt.value = ev.id;
    opt.textContent = `${ev.title} (${ev.date})`;
    select.appendChild(opt);
  });
  if (previousValue && Array.from(select.options).some((o) => o.value === previousValue)) {
    select.value = previousValue;
  }
}

function renderPrescriptionsTable(searchQuery = '') {
  const tbody = document.getElementById('prescriptions-table-body');
  const emptyEl = document.getElementById('prescriptions-empty');
  const countBadge = document.getElementById('rx-records-count');
  if (!tbody) return;

  // Adds one table cell with safe text
  function addCell(tr, className, label, text) {
    const td = document.createElement('td');
    td.className = className;
    td.dataset.label = label;
    td.textContent = text;
    td.title = text;
    tr.appendChild(td);
  }

  // New-format prescriptions only (with a medicines list), newest first
  let entries = PatientStore.getAllPrescriptions()
    .filter((rx) => Array.isArray(rx.medicines))
    .sort((a, b) => b.dateGiven.localeCompare(a.dateGiven));
  const totalCount = entries.length;

  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    entries = entries.filter((rx) =>
      (rx.patientName && rx.patientName.toLowerCase().includes(q)) ||
      (rx.doctorName && rx.doctorName.toLowerCase().includes(q)) ||
      rx.dateGiven.includes(q) ||
      rx.medicines.some((m) => m.name.toLowerCase().includes(q))
    );
  }

  if (countBadge) {
    countBadge.textContent = searchQuery
      ? `${entries.length} of ${totalCount} records`
      : `${totalCount} records total`;
  }

  tbody.innerHTML = '';

  if (entries.length === 0) {
    if (emptyEl) {
      emptyEl.hidden = false;
      emptyEl.style.display = 'flex';
      const msgNode = emptyEl.querySelector('.empty-state-msg') || emptyEl.lastChild;
      msgNode.textContent = searchQuery
        ? `No prescriptions found matching "${searchQuery}".`
        : 'No prescriptions yet.';
    }
    return;
  }
  if (emptyEl) {
    emptyEl.hidden = true;
    emptyEl.style.display = 'none';
  }

  entries.forEach((rx) => {
    const tr = document.createElement('tr');
    tr.className = 'patient-row-clickable';
    tr.tabIndex = 0;
    tr.title = 'Click to view prescription details and print slip';
    const openRx = () => {
      if (typeof showPrescriptionDetailsModal === 'function') {
        showPrescriptionDetailsModal(rx, 'staff');
      }
    };
    tr.addEventListener('click', openRx);
    tr.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openRx();
      }
    });
    addCell(tr, 'col-patient', 'Patient', rx.patientName);
    addCell(tr, 'col-date', 'Date given', rx.dateGiven);
    addCell(tr, 'col-doctor', 'Doctor', rx.doctorName);
    addCell(tr, 'col-medicine', 'Medicines', rx.medicines.map((m) => m.name).join(', '));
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

document.addEventListener('DOMContentLoaded', () => {
  renderDashboardStats();
  renderPatientsTable();
  renderPrescriptionsTable();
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

    // Accounts tab: show the resident form, ready to fill in
  document.addEventListener('kalinga:viewchange', (e) => {
    if (e.detail.view === 'accounts') openAddPatientForm();
  });
  const cancelPatientBtn = document.getElementById('patient-form-cancel');
  if (cancelPatientBtn) cancelPatientBtn.addEventListener('click', closeAddPatientForm);

  const addPatientForm = document.getElementById('patient-form');
  if (addPatientForm) {
    let isSavingPatient = false;
    addPatientForm.addEventListener('submit', (e) => {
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

      const val = (id) => (document.getElementById(id)?.value || '').trim();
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
      // When editing, the password is optional (blank = keep the current one)
      const editingId = val('patient-form-id');
      if (!editingId && !password) return showFormError('Password is required for a new account.', 'patient-password');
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
                const result = editingId
          ? PatientStore.updateProfile(editingId, { username, name, address, password })
          : PatientStore.create({ username, password, name, age: computedAge ?? '', address });
        if (!result.ok) {
          showFormError(result.error || 'Something went wrong.', 'patient-username');
          return;
        }

        // Save the rest of the My Details info on the new account
        const ecSame = document.getElementById('patient-ec-same').checked;
        PatientStore.updateDetails(editingId || result.patient.id, {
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
        closeAddPatientForm();
        const curSearch = document.getElementById('patients-table-search')?.value.trim() || '';
        renderPatientsTable(curSearch);
        renderDashboardStats();
                if (editingId) {
          // Edited: go back to the Patients list where staff started
          document.querySelector('.nav-item[data-view="patients"]')?.click();
          showToast('Patient updated.');
        } else {
          showToast('Patient account created (listed under Inactive until first login).');
        }
      } finally {
        isSavingPatient = false;
      }
    });
  }

  // Prescriptions Table Live Search
  const rxSearch = document.getElementById('rx-table-search');
  const rxSearchClear = document.getElementById('rx-table-search-clear');
  if (rxSearch) {
    rxSearch.addEventListener('input', (e) => {
      const q = e.target.value.trim();
      if (rxSearchClear) rxSearchClear.hidden = !q;
      renderPrescriptionsTable(q);
    });
  }
  if (rxSearchClear) {
    rxSearchClear.addEventListener('click', () => {
      if (rxSearch) {
        rxSearch.value = '';
        rxSearchClear.hidden = true;
        renderPrescriptionsTable('');
        rxSearch.focus();
      }
    });
  }

  // Searchable Patient Autocomplete for Prescription Form
  setupPatientSearchAutocomplete('rx-patient-search', 'rx-patient', 'rx-patient-search-clear', 'rx-patient-autocomplete');

  if (typeof KalingaCalendar !== 'undefined') {
    KalingaCalendar.init({
      container: 'calendar-widget-container',
      role: 'staff',
      onUpdate: () => {
        renderScheduleTable();
        renderDashboardStats();
      }
    });
  }

  const rxForm = document.getElementById('prescription-form');
  if (rxForm) {
        const MAX_MEDICINES = 5;
    const medRows = document.getElementById('rx-med-rows');
    const addMedBtn = document.getElementById('rx-add-med');
    let medRowCount = 0;

    // Today's date as YYYY-MM-DD (local time)
    function rxToday() {
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    }

    // Adds one empty medicine row (max 5)
    function addMedRow() {
      if (medRows.children.length >= MAX_MEDICINES) return;
      medRowCount += 1;
      const n = medRowCount;
      const row = document.createElement('div');
      row.className = 'rx-med-row';
      row.innerHTML = `
        <div class="form-field rx-med-name-field"><label for="med-name-${n}">Medicine</label><input type="text" id="med-name-${n}" class="med-name" placeholder="e.g. Amoxicillin" required></div>
        <div class="form-field"><label for="med-dose-${n}">Dose</label><input type="number" id="med-dose-${n}" class="med-dose" min="0.01" step="any" required></div>
        <div class="form-field"><label for="med-unit-${n}">Unit</label><select id="med-unit-${n}" class="med-unit"><option>mg</option><option>ml</option><option>tablet</option></select></div>
        <div class="form-field"><label for="med-times-${n}">Times a day</label><input type="number" id="med-times-${n}" class="med-times" min="1" max="24" required></div>
        <div class="form-field"><label for="med-days-${n}">Days</label><input type="number" id="med-days-${n}" class="med-days" min="1" max="365" required></div>
        <div class="form-field rx-med-note-field"><label for="med-note-${n}">Note (optional)</label><input type="text" id="med-note-${n}" class="med-note" placeholder="e.g. After meals"></div>
        <button type="button" class="rx-btn rx-remove-med-btn">Remove this row</button>`;
      row.querySelector('.rx-remove-med-btn').addEventListener('click', () => {
        row.remove();
        updateMedButtons();
      });
      medRows.appendChild(row);
      updateMedButtons();
    }

    // Hide "Remove" when only 1 row is left, and hide "Add" at 5 rows
    function updateMedButtons() {
      const rows = medRows.querySelectorAll('.rx-med-row');
      rows.forEach((r) => { r.querySelector('.rx-remove-med-btn').hidden = rows.length === 1; });
      addMedBtn.hidden = rows.length >= MAX_MEDICINES;
    }

    // Back to one empty row (after saving)
    function resetMedRows() {
      medRows.innerHTML = '';
      addMedRow();
    }

    addMedBtn.addEventListener('click', addMedRow);
    const rxDateInput = document.getElementById('rx-date');
    rxDateInput.value = rxToday();
    rxDateInput.max = rxToday(); // a prescription can't be given in the future
    fillEventOptions();
    resetMedRows();
    rxForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const rxErrorEl = document.getElementById('rx-form-error');
      const showRxError = (msg, focusEl) => {
        if (rxErrorEl) {
          rxErrorEl.textContent = msg;
          rxErrorEl.hidden = false;
        } else {
          showToast(msg);
        }
        if (focusEl) focusEl.focus();
      };
      if (rxErrorEl) {
        rxErrorEl.hidden = true;
        rxErrorEl.textContent = '';
      }

      let patientId = document.getElementById('rx-patient').value;
      const rxSearchInput = document.getElementById('rx-patient-search');

      // Only auto-match on an exact name, username, or "Name (@username)" match
      if (!patientId && rxSearchInput && rxSearchInput.value.trim()) {
        const val = rxSearchInput.value.trim().toLowerCase();
        const active = PatientStore.getActive();
        const exactMatch = active.find((p) => {
          const fullLabel = p.name ? `${p.name} (@${p.username})` : `@${p.username}`;
          return fullLabel.toLowerCase() === val ||
                 (p.name && p.name.toLowerCase() === val) ||
                 (p.username && (p.username.toLowerCase() === val || `@${p.username}`.toLowerCase() === val));
        });
        if (exactMatch) {
          patientId = exactMatch.id;
          document.getElementById('rx-patient').value = exactMatch.id;
        }
      }

      if (!patientId) {
        return showRxError('Please select a valid active patient from the search list.', rxSearchInput);
      }

      const dateGiven = rxDateInput.value;
      if (!dateGiven || dateGiven > rxToday()) {
        return showRxError('Please enter a valid date given (today or earlier).', rxDateInput);
      }

      const doctorInput = document.getElementById('rx-doctor');
      const doctorName = doctorInput.value.trim();
      if (!doctorName) {
        return showRxError('Doctor name is required.', doctorInput);
      }

      // Collect and validate every medicine row
      const rowEls = [...medRows.querySelectorAll('.rx-med-row')];
      const medicines = [];
      for (let i = 0; i < rowEls.length; i++) {
        const row = rowEls[i];
        const nameEl = row.querySelector('.med-name');
        const doseEl = row.querySelector('.med-dose');
        const timesEl = row.querySelector('.med-times');
        const daysEl = row.querySelector('.med-days');
        const medName = nameEl.value.trim();
        const dose = Number(doseEl.value);
        const timesPerDay = Number(timesEl.value);
        const days = Number(daysEl.value);

        if (!medName) return showRxError(`Please enter a medicine name for item #${i + 1}.`, nameEl);
        if (Number.isNaN(dose) || dose <= 0) return showRxError(`Dose for "${medName}" must be greater than 0.`, doseEl);
        if (Number.isNaN(timesPerDay) || timesPerDay < 1 || timesPerDay > 24) {
          return showRxError(`Times a day for "${medName}" must be between 1 and 24.`, timesEl);
        }
        if (Number.isNaN(days) || days < 1 || days > 365) {
          return showRxError(`Days for "${medName}" must be between 1 and 365.`, daysEl);
        }

        medicines.push({
          name: medName,
          dose,
          unit: row.querySelector('.med-unit').value,
          timesPerDay,
          days,
          note: row.querySelector('.med-note').value.trim()
        });
      }

      const result = PatientStore.createPrescription(patientId, {
        dateGiven,
        doctorName,
        eventId: document.getElementById('rx-event').value || null,
        medicines
      });
      if (!result.ok) {
        return showRxError(result.error);
      }

      rxForm.reset();
      resetMedRows();
      rxDateInput.value = rxToday();
      if (rxSearchInput) rxSearchInput.value = '';
      document.getElementById('rx-patient').value = '';
      const clearBtn = document.getElementById('rx-patient-search-clear');
      if (clearBtn) clearBtn.hidden = true;

      const curRxSearch = document.getElementById('rx-table-search')?.value.trim() || '';
      renderPrescriptionsTable(curRxSearch);
      renderDashboardStats();
      showToast('Prescription added.');
    });
  }

  const schForm = document.getElementById('schedule-form');
  if (schForm) {
    // Returns today's date as YYYY-MM-DD (local time, not UTC)
    function getToday() {
      const now = new Date();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const day = String(now.getDate()).padStart(2, '0');
      return `${now.getFullYear()}-${month}-${day}`;
    }

    // Grey out past dates in the date picker
    document.getElementById('sch-date').min = getToday();
    schForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const schErrorEl = document.getElementById('sch-form-error');
      const showSchError = (msg, focusId) => {
        if (schErrorEl) {
          schErrorEl.textContent = msg;
          schErrorEl.hidden = false;
        } else {
          showToast(msg);
        }
        if (focusId) {
          const el = document.getElementById(focusId);
          if (el) el.focus();
        }
      };
      if (schErrorEl) {
        schErrorEl.hidden = true;
        schErrorEl.textContent = '';
      }

      const title = document.getElementById('ev-title').value.trim();
      const date = document.getElementById('sch-date').value;
      const startTime = document.getElementById('ev-start').value;
      const endTime = document.getElementById('ev-end').value;
      const location = document.getElementById('ev-location').value.trim();

      if (!title) return showSchError('Event title is required.', 'ev-title');
      if (!date) return showSchError('Event date is required.', 'sch-date');
      if (date < getToday()) {
        return showSchError('Events cannot be set in the past. Please choose today or a future date.', 'sch-date');
      }
      if (!startTime) return showSchError('Start time is required.', 'ev-start');
      if (endTime && endTime <= startTime) {
        return showSchError('End time must be after the start time.', 'ev-end');
      }
      if (!location) return showSchError('Event location is required.', 'ev-location');

      const result = EventStore.create({
        title,
        date,
        startTime,
        endTime,
        location,
        audience: document.getElementById('ev-audience').value.trim(),
        notes: document.getElementById('ev-notes').value.trim()
      });
      if (!result.ok) {
        return showSchError(result.error);
      }

      schForm.reset(); // Location goes back to its pre-filled value
      fillEventOptions();
      renderScheduleTable();
      renderDashboardStats();
      showToast('Event posted.');
    });
  }

  document.addEventListener('kalinga:viewchange', (e) => {
    if (e.detail.view === 'dashboard') renderDashboardStats();
    if (e.detail.view === 'patients') {
      const curPatientsSearch = document.getElementById('patients-table-search')?.value.trim() || '';
      renderPatientsTable(curPatientsSearch);
    }
    if (e.detail.view === 'prescriptions') {
      fillEventOptions();
      const curRxSearch = document.getElementById('rx-table-search')?.value.trim() || '';
      renderPrescriptionsTable(curRxSearch);
    }
    if (e.detail.view === 'schedule') {
      renderScheduleTable();
      if (typeof KalingaCalendar !== 'undefined') KalingaCalendar.render();
    }
  });
});
