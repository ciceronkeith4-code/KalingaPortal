/**
 * Staff Dashboard Controller (Pre-Database Prototype)
 * Handles patient registry, prescription creation with image upload preview,
 * health event management, edit/deletion/account-status approval requests,
 * own activity logs, and inactive account protection.
 */

let patientsActiveTab = 'active';
let staffReqTab = 'all';
const INACTIVE_AFTER_MONTHS = 6;
const MAX_RX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB for browser localStorage safety
const ALLOWED_RX_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

let pendingRxPhoto = null; // { dataUrl, name, size, type }

const PATIENT_TAB_HINTS = {
  active: 'Logged in within the last 6 months.',
  inactive: 'No login in the last 6 months (or never). They can still log in. Submit a status request for deactivation.',
  archived: 'Deactivated via Admin approval. Residents cannot log in until reactivated.'
};

function isRecentlyActive(patient) {
  if (!patient.lastLogin) return false;
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - INACTIVE_AFTER_MONTHS);
  return new Date(patient.lastLogin) >= cutoff;
}

function patientTabOf(patient) {
  if (patient.archived) return 'archived';
  return isRecentlyActive(patient) ? 'active' : 'inactive';
}

function formatLastLogin(iso) {
  if (!iso) return 'Never';
  return new Date(iso).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
}

function getInitials(patient) {
  return (patient.name || patient.username || '?')
    .split(' ').filter(Boolean).slice(0, 2)
    .map((word) => word[0].toUpperCase()).join('');
}

function patientAgeSex(patient) {
  const d = patient.details || {};
  const age = calcAge(d.birthdate);
  const parts = [];
  if (age !== null) parts.push(`${age} yrs`);
  if (d.sex) parts.push(d.sex);
  return parts.join(' · ') || 'No details yet';
}

function splitList(text) {
  return text.split(',').map((s) => s.trim()).filter(Boolean);
}

/* ==========================================================================
   Staff Account Active / Inactive Guard
   ========================================================================== */
function applyStaffAccountAccessGuard() {
  const active = typeof isCurrentStaffActive === 'function' ? isCurrentStaffActive() : true;
  const staffRec = typeof getCurrentStaffRecord === 'function' ? getCurrentStaffRecord() : null;

  const topbarPill = document.getElementById('staff-topbar-status-pill');
  if (topbarPill) {
    topbarPill.className = `kp-badge kp-badge--${active ? 'active' : 'inactive'}`;
    topbarPill.textContent = active ? 'Active' : 'Inactive';
  }

  const banner = document.getElementById('staff-inactive-banner');
  if (banner) banner.hidden = active;

  const cardBadge = document.getElementById('staff-status-card-badge');
  const cardMeta = document.getElementById('staff-status-card-meta');
  if (cardBadge) {
    cardBadge.innerHTML = '';
    cardBadge.appendChild(makeStatusBadge(active ? 'Active' : 'Inactive'));
  }
  if (cardMeta && staffRec) {
    cardMeta.textContent = `${staffRec.name} (${staffRec.staffCode || staffRec.id}) · @${staffRec.username} · ${staffRec.position || 'Health Staff'}`;
  }

  // Restrict access to protected Staff sections when Inactive (while keeping records & history visible in logs/requests)
  document.querySelectorAll('.view[data-protected-staff="true"]').forEach((viewEl) => {
    let lockPanel = viewEl.querySelector('.staff-locked-overlay-card');
    const contentCard = viewEl.querySelector('.section-card');
    if (!active) {
      if (contentCard) contentCard.hidden = true;
      if (!lockPanel) {
        lockPanel = document.createElement('div');
        lockPanel.className = 'section-card staff-locked-overlay-card';
        lockPanel.innerHTML = `
          <h2>Access Restricted (Account Inactive)</h2>
          <p class="section-sub">Your staff account is currently marked <strong>Inactive</strong> by the Administrator. Protected workspace actions are disabled until your account is reactivated. Existing records and your activity history remain preserved.</p>
          <div class="form-actions">
            <button type="button" class="primary-btn staff-lock-req-btn">Request Account Activation</button>
            <button type="button" class="ghost-btn staff-lock-logs-btn">View My Activity Logs</button>
          </div>
        `;
        lockPanel.querySelector('.staff-lock-req-btn').addEventListener('click', () => {
          switchView('requests');
          if (staffRec) openStaffStatusRequestModal(staffRec, refreshAllStaffViews);
        });
        lockPanel.querySelector('.staff-lock-logs-btn').addEventListener('click', () => switchView('activity-logs'));
        viewEl.appendChild(lockPanel);
      }
      lockPanel.hidden = false;
    } else {
      if (contentCard) contentCard.hidden = false;
      if (lockPanel) lockPanel.hidden = true;
    }
  });
}

/* ==========================================================================
   1. Dashboard Overview
   ========================================================================== */
function renderDashboardStats() {
  const patients = PatientService.getAll();
  const allRx = PrescriptionService.getAll();
  const todayStr = ValidationHelpers.getLocalTodayISO();

  const activeEl = document.getElementById('stat-active-patients');
  const pendingRxEl = document.getElementById('stat-pending-rx');
  const archivedEl = document.getElementById('stat-archived-patients');
  const apptEl = document.getElementById('stat-total-appointments');

  if (activeEl) activeEl.textContent = patients.filter((p) => !p.archived).length;
  if (pendingRxEl) pendingRxEl.textContent = allRx.filter((rx) => rx.dateGiven === todayStr).length;
  if (archivedEl) archivedEl.textContent = patients.filter((p) => p.archived).length;
  if (apptEl) apptEl.textContent = EventService.getUpcoming(todayStr).length;

  renderStaffDashboardActivity();
  renderStaffDashboardRequests();
  updateStaffNavBadge();
}

function updateStaffNavBadge() {
  if (!session) return;
  const myPending = RequestService.getByRequester(session.username).filter((r) => r.status === 'pending').length;
  const badge = document.getElementById('staff-nav-req-badge');
  if (badge) {
    badge.textContent = myPending > 99 ? '99+' : String(myPending);
    badge.hidden = myPending === 0;
  }
}

function renderStaffDashboardActivity() {
  const container = document.getElementById('staff-dash-activity-list');
  if (!container || !session) return;
  const logs = ActivityLogService.getByUser(session.username).slice(0, 5);
  container.innerHTML = '';

  if (logs.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'No recent activity yet. Actions you perform will be logged here.';
    container.appendChild(empty);
    return;
  }

  const list = document.createElement('div');
  list.className = 'recent-activity-list';
  logs.forEach((act) => {
    const row = document.createElement('div');
    row.className = 'recent-activity-item';
    const main = document.createElement('div');
    main.className = 'recent-activity-main';
    const t = document.createElement('div');
    t.className = 'recent-activity-title';
    t.textContent = act.activity;
    const s = document.createElement('div');
    s.className = 'recent-activity-sub';
    s.textContent = `${act.module} · ${act.date} ${act.time}`;
    main.append(t, s);
    row.append(main, makeStatusBadge(act.status || 'Completed'));
    list.appendChild(row);
  });
  container.appendChild(list);
}

function renderStaffDashboardRequests() {
  const container = document.getElementById('staff-dash-requests-list');
  if (!container || !session) return;
  const reqs = RequestService.getByRequester(session.username).slice(0, 5);
  container.innerHTML = '';

  if (reqs.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'No submitted requests yet.';
    container.appendChild(empty);
    return;
  }

  const list = document.createElement('div');
  list.className = 'recent-activity-list';
  reqs.forEach((req) => {
    const row = document.createElement('div');
    row.className = 'recent-activity-item';
    const main = document.createElement('div');
    main.className = 'recent-activity-main';
    const t = document.createElement('div');
    t.className = 'recent-activity-title';
    t.textContent = `${req.requestCode} · ${req.typeLabel}`;
    const s = document.createElement('div');
    s.className = 'recent-activity-sub';
    s.textContent = `${req.targetLabel} · ${req.reason}`;
    main.append(t, s);
    row.append(main, makeStatusBadge(req.status));
    list.appendChild(row);
  });
  container.appendChild(list);
}

/* ==========================================================================
   2. Patients Registry (Staff)
   ========================================================================== */
function renderPatientsTable(searchQuery = '') {
  const tbody = document.getElementById('patients-table-body');
  const emptyEl = document.getElementById('patients-empty');
  const countBadge = document.getElementById('patients-records-count');
  if (!tbody) return;

  const allPatients = PatientService.getAll();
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
      (p.patientCode && p.patientCode.toLowerCase().includes(q)) ||
      (p.address && p.address.toLowerCase().includes(q))
    );
  }

  if (countBadge) {
    countBadge.textContent = searchQuery
      ? `${patients.length} of ${totalCount} ${tabLabel} residents`
      : `${totalCount} ${tabLabel} resident${totalCount === 1 ? '' : 's'}`;
  }

  tbody.innerHTML = '';

  if (patients.length === 0) {
    if (emptyEl) {
      emptyEl.hidden = false;
      emptyEl.style.display = 'flex';
      const msgNode = emptyEl.querySelector('.empty-state-msg');
      if (msgNode) {
        msgNode.textContent = searchQuery
          ? `No residents found matching "${searchQuery}".`
          : `No ${tabLabel} residents.`;
      }
    }
    return;
  }
  if (emptyEl) {
    emptyEl.hidden = true;
    emptyEl.style.display = 'none';
  }

  patients.forEach((patient) => {
    const pendingEdit = RequestService.getPendingForRecord('edit_request', patient.id);
    const pendingStatus = RequestService.getPendingForRecord('patient_status', patient.id);

    const tr = document.createElement('tr');
    tr.className = 'patient-row-clickable';
    tr.tabIndex = 0;
    const openDetail = () => showPatientDetailsModal(patient, { onUpdate: refreshAllStaffViews });
    tr.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      openDetail();
    });
    tr.addEventListener('keydown', (e) => {
      if (e.target.closest('button')) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openDetail();
      }
    });

    // Name
    const nameTd = document.createElement('td');
    nameTd.className = 'col-align-left';
    nameTd.dataset.label = 'Resident Info';
    const cell = document.createElement('div');
    cell.className = 'patient-cell';
    const avatar = document.createElement('span');
    avatar.className = 'patient-avatar';
    avatar.textContent = getInitials(patient);
    const text = document.createElement('div');
    const nameEl = document.createElement('div');
    nameEl.className = 'patient-cell-name';
    nameEl.textContent = patient.name || patient.username;
    const subEl = document.createElement('div');
    subEl.className = 'patient-cell-sub';
    subEl.textContent = `${patient.patientCode || patient.id} · ${patientAgeSex(patient)}`;
    text.append(nameEl, subEl);
    cell.append(avatar, text);
    nameTd.appendChild(cell);
    tr.appendChild(nameTd);

    // Last Login
    const loginTd = document.createElement('td');
    loginTd.dataset.label = 'Last Login';
    loginTd.className = 'col-align-left cell-nowrap';
    loginTd.textContent = formatLastLogin(patient.lastLogin);
    tr.appendChild(loginTd);

    // Account Status (separate from Request Status)
    const statusTd = document.createElement('td');
    statusTd.className = 'col-align-center';
    statusTd.dataset.label = 'Status';
    statusTd.appendChild(makeStatusBadge(patient.archived ? 'Inactive' : (isRecentlyActive(patient) ? 'Active' : 'Inactive')));
    tr.appendChild(statusTd);

    // Request Status
    const latestReq = RequestService.getForRecord('patient', patient.id)[0] || null;
    const reqTd = document.createElement('td');
    reqTd.className = 'col-align-center';
    reqTd.dataset.label = 'Request Status';
    if (pendingStatus || pendingEdit) {
      reqTd.appendChild(makeStatusBadge('Pending', pendingStatus ? 'Status Pending' : 'Edit Pending'));
    } else if (latestReq) {
      reqTd.appendChild(makeStatusBadge(latestReq.status));
    } else {
      reqTd.appendChild(makeStatusBadge('None', 'No Requests'));
    }
    tr.appendChild(reqTd);

    // Actions
    const actionsTd = document.createElement('td');
    actionsTd.className = 'actions-cell col-align-center';
    actionsTd.dataset.label = 'Actions';

    const viewBtn = document.createElement('button');
    viewBtn.type = 'button';
    viewBtn.className = 'ghost-btn kp-btn-sm';
    viewBtn.textContent = 'View';
    viewBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openDetail();
    });

    const editReqBtn = document.createElement('button');
    editReqBtn.type = 'button';
    editReqBtn.className = 'ghost-btn kp-btn-sm';
    editReqBtn.textContent = 'Req. Edit';
    editReqBtn.title = 'Submit Edit Request';
    editReqBtn.disabled = !!pendingEdit;
    editReqBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openEditRequestModal('patient', patient, refreshAllStaffViews);
    });

    const statusReqBtn = document.createElement('button');
    statusReqBtn.type = 'button';
    statusReqBtn.className = 'ghost-btn kp-btn-sm';
    statusReqBtn.textContent = 'Req. Status';
    statusReqBtn.title = patient.archived ? 'Request Activation' : 'Request Deactivation';
    statusReqBtn.disabled = !!pendingStatus;
    statusReqBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openPatientStatusRequestModal(patient, patient.archived ? 'activate' : 'deactivate', refreshAllStaffViews);
    });

    const actionsRow = document.createElement('div');
    actionsRow.className = 'actions-row';
    actionsRow.append(viewBtn, editReqBtn, statusReqBtn);
    actionsTd.appendChild(actionsRow);
    tr.appendChild(actionsTd);
    tbody.appendChild(tr);
  });
}

/* ==========================================================================
   3. Accounts Form (Add Patient)
   ========================================================================== */
function openAddPatientForm() {
  const form = document.getElementById('patient-form');
  const errorEl = document.getElementById('patient-form-error');
  if (!form) return;
  form.reset();
  if (errorEl) {
    errorEl.hidden = true;
    errorEl.textContent = '';
  }
  document.getElementById('patient-form-title').textContent = 'Add Resident';
  document.getElementById('patient-form-id').value = '';
  document.getElementById('patient-password').required = true;
  document.getElementById('patient-birthdate').max = ValidationHelpers.getLocalTodayISO();
  const ecSame = document.getElementById('patient-ec-same');
  const ecAddress = document.getElementById('patient-ec-address');
  ecAddress.disabled = ecSame.checked;
  ecSame.onchange = () => { ecAddress.disabled = ecSame.checked; };
}

/* ==========================================================================
   4. Prescriptions + Image Upload (Phase 5)
   ========================================================================== */
function setupPrescriptionPhotoUpload() {
  const dropzone = document.getElementById('rx-dropzone');
  const fileInput = document.getElementById('rx-photo-input');
  const emptyView = document.getElementById('rx-dropzone-empty');
  const previewCard = document.getElementById('rx-preview-card');
  const previewImg = document.getElementById('rx-preview-img');
  const filenameEl = document.getElementById('rx-preview-filename');
  const filesizeEl = document.getElementById('rx-preview-filesize');
  const replaceBtn = document.getElementById('rx-replace-photo-btn');
  const removeBtn = document.getElementById('rx-remove-photo-btn');
  const errorEl = document.getElementById('rx-photo-error');
  if (!dropzone || !fileInput) return;

  function showPhotoError(msg) {
    if (!errorEl) return;
    errorEl.textContent = msg;
    errorEl.hidden = false;
  }

  function clearPhotoError() {
    if (!errorEl) return;
    errorEl.textContent = '';
    errorEl.hidden = true;
  }

  function clearSelectedPhoto() {
    pendingRxPhoto = null;
    fileInput.value = '';
    if (previewImg) previewImg.src = '';
    if (previewCard) previewCard.hidden = true;
    if (emptyView) emptyView.hidden = false;
    clearPhotoError();
  }

  function handleFile(file) {
    clearPhotoError();
    if (!file) return;
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const validMime = ALLOWED_RX_TYPES.includes(file.type);
    const validExt = ['jpg', 'jpeg', 'png', 'webp'].includes(ext);
    if (!validMime && !validExt) {
      showPhotoError('Unsupported file format. Please upload a JPG, JPEG, PNG, or WEBP image.');
      fileInput.value = '';
      return;
    }
    if (file.size > MAX_RX_IMAGE_BYTES) {
      showPhotoError(`File is too large (${formatBytes(file.size)}). Maximum allowed size is 2 MB.`);
      fileInput.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      pendingRxPhoto = {
        dataUrl: reader.result,
        name: file.name,
        size: file.size,
        type: file.type || `image/${ext === 'jpg' ? 'jpeg' : ext}`
      };
      if (previewImg) previewImg.src = reader.result;
      if (filenameEl) filenameEl.textContent = file.name;
      if (filesizeEl) filesizeEl.textContent = `${formatBytes(file.size)} · Ready to attach`;
      if (emptyView) emptyView.hidden = true;
      if (previewCard) previewCard.hidden = false;
    };
    reader.onerror = () => {
      showPhotoError('Failed to read image file. Please try another file.');
    };
    reader.readAsDataURL(file);
  }

  dropzone.addEventListener('click', (e) => {
    if (e.target.closest('button')) return;
    fileInput.click();
  });
  dropzone.addEventListener('keydown', (e) => {
    if (e.target.closest('button')) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });

  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('is-dragover');
  });
  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('is-dragover');
  });
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('is-dragover');
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFile(file);
  });

  fileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  });

  replaceBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    fileInput.click();
  });
  removeBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    clearSelectedPhoto();
  });

  return { clearSelectedPhoto };
}

function setupPatientSearchAutocomplete(searchInputId, hiddenInputId, clearBtnId, listContainerId) {
  const searchInput = document.getElementById(searchInputId);
  const hiddenInput = document.getElementById(hiddenInputId);
  const clearBtn = document.getElementById(clearBtnId);
  const listContainer = document.getElementById(listContainerId);
  if (!searchInput || !hiddenInput || !listContainer) return;

  function renderList(query = '') {
    const active = PatientService.getActive();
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
      emptyDiv.textContent = query ? 'No matching residents found' : 'No active residents';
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
      item.append(nameSpan, userSpan);

      item.addEventListener('mousedown', (e) => {
        e.preventDefault();
        const label = patient.name ? `${patient.name} (@${patient.username})` : `@${patient.username}`;
        searchInput.value = label;
        hiddenInput.value = patient.id;
        listContainer.hidden = true;
        if (clearBtn) clearBtn.hidden = false;
      });
      listContainer.appendChild(item);
    });
    listContainer.hidden = false;
  }

  searchInput.addEventListener('focus', () => renderList(searchInput.value.trim()));
  searchInput.addEventListener('click', () => renderList(searchInput.value.trim()));
  searchInput.addEventListener('input', (e) => {
    const val = e.target.value.trim();
    if (clearBtn) clearBtn.hidden = !val;
    const active = PatientService.getActive();
    const exactMatch = active.find((p) => {
      const fullLabel = p.name ? `${p.name} (@${p.username})` : `@${p.username}`;
      return fullLabel.toLowerCase() === val.toLowerCase() ||
        (p.username && `@${p.username}`.toLowerCase() === val.toLowerCase()) ||
        (p.name && p.name.toLowerCase() === val.toLowerCase());
    });
    hiddenInput.value = exactMatch ? exactMatch.id : '';
    renderList(val);
  });

  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') listContainer.hidden = true;
    else if (e.key === 'Enter') {
      const firstItem = listContainer.querySelector('.patient-autocomplete-item');
      if (firstItem && !listContainer.hidden) {
        e.preventDefault();
        firstItem.dispatchEvent(new MouseEvent('mousedown'));
      }
    }
  });

  clearBtn?.addEventListener('click', () => {
    searchInput.value = '';
    hiddenInput.value = '';
    clearBtn.hidden = true;
    listContainer.hidden = true;
    searchInput.focus();
  });

  document.addEventListener('click', (e) => {
    if (!searchInput.contains(e.target) && !listContainer.contains(e.target)) {
      listContainer.hidden = true;
    }
  });
}

// Fills Event suggestions if a suggestion list exists (the Event box is now a plain text box)
function fillEventOptions() {
  const list = document.getElementById('rx-event-options');
  if (!list) return;
  list.innerHTML = '';
  const addOption = (text) => {
    const opt = document.createElement('option');
    opt.value = text;
    list.appendChild(opt);
  };
  EventService.getAll().slice().reverse().forEach((ev) => addOption(ev.title));
}

function renderPrescriptionsTable(searchQuery = '') {
  const tbody = document.getElementById('prescriptions-table-body');
  const emptyEl = document.getElementById('prescriptions-empty');
  const countBadge = document.getElementById('rx-records-count');
  if (!tbody) return;

  let entries = PrescriptionService.getAll()
    .filter((rx) => Array.isArray(rx.medicines))
    .sort((a, b) => (b.dateGiven || '').localeCompare(a.dateGiven || ''));
  const totalCount = entries.length;

  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    entries = entries.filter((rx) =>
      (rx.patientName && rx.patientName.toLowerCase().includes(q)) ||
      (rx.doctorName && rx.doctorName.toLowerCase().includes(q)) ||
      (rx.dateGiven && rx.dateGiven.includes(q)) ||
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
      const msgNode = emptyEl.querySelector('.empty-state-msg');
      if (msgNode) {
        msgNode.textContent = searchQuery
          ? `No prescriptions found matching "${searchQuery}".`
          : 'No prescriptions yet.';
      }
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
    const openRx = () => showPrescriptionDetailsModal(rx, 'staff', refreshAllStaffViews);
    tr.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      openRx();
    });
    tr.addEventListener('keydown', (e) => {
      if (e.target.closest('button')) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openRx();
      }
    });

    const addCell = (label, text, cls = 'col-align-left') => {
      const td = document.createElement('td');
      td.className = cls;
      td.dataset.label = label;
      td.textContent = text;
      tr.appendChild(td);
    };

    addCell('Resident', rx.patientName, 'col-align-left table-cell-primary cell-truncate');
    addCell('Date Given', rx.dateGiven, 'col-align-center cell-nowrap');
    addCell('Doctor', rx.doctorName, 'col-align-left cell-truncate');
    addCell('Medicines', rx.medicines.map((m) => m.name).join(', '), 'col-align-left cell-clamp-2');

    const imgTd = document.createElement('td');
    imgTd.className = 'col-align-center';
    imgTd.dataset.label = 'Image';
    imgTd.appendChild(makeStatusBadge(rx.photo ? 'Active' : 'None', rx.photo ? 'Attached' : 'No Image'));
    tr.appendChild(imgTd);

    const actTd = document.createElement('td');
    actTd.className = 'actions-cell col-align-center';
    actTd.dataset.label = 'Action';
    const viewBtn = document.createElement('button');
    viewBtn.type = 'button';
    viewBtn.className = 'ghost-btn kp-btn-sm';
    viewBtn.textContent = 'View';
    viewBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openRx();
    });
    const actionsRow = document.createElement('div');
    actionsRow.className = 'actions-row';
    actionsRow.appendChild(viewBtn);
    actTd.appendChild(actionsRow);
    tr.appendChild(actTd);

    tbody.appendChild(tr);
  });
}

/* ==========================================================================
   5. Events Table (With View, Request Edit & Request Delete)
   ========================================================================== */
function formatTime12(hhmm) {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${suffix}`;
}

function renderScheduleTable() {
  const tbody = document.getElementById('schedule-table-body');
  if (!tbody) return;

  const today = ValidationHelpers.getLocalTodayISO();
  const all = EventService.getAll();
  const upcoming = all.filter((ev) => ev.date >= today);
  const past = all.filter((ev) => ev.date < today).reverse();
  const entries = upcoming.concat(past);

  tbody.innerHTML = '';

  if (entries.length === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 6;
    td.className = 'table-empty-val';
    td.textContent = 'No events yet.';
    tr.appendChild(td);
    tbody.appendChild(tr);
  }

  entries.forEach((ev) => {
    const pendingDel = RequestService.getPendingForRecord('event_deletion', ev.id);
    const pendingEdit = RequestService.getPendingForRecord('edit_request', ev.id);

    const tr = document.createElement('tr');
    tr.className = 'patient-row-clickable' + (ev.date < today ? ' event-row--past' : '');
    tr.tabIndex = 0;
    const openEv = () => showEventDetailsModal(ev, { onUpdate: refreshAllStaffViews });
    tr.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      openEv();
    });
    tr.addEventListener('keydown', (e) => {
      if (e.target.closest('button')) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openEv();
      }
    });

    const time = ev.endTime
      ? `${formatTime12(ev.startTime)} – ${formatTime12(ev.endTime)}`
      : formatTime12(ev.startTime);

    const addTd = (label, text, cls = 'col-align-left') => {
      const td = document.createElement('td');
      td.className = cls;
      td.dataset.label = label;
      td.textContent = text;
      tr.appendChild(td);
    };

    addTd('Date', ev.date, 'col-align-center cell-nowrap');
    addTd('Time', time, 'col-align-center');

    const evTd = document.createElement('td');
    evTd.className = 'col-align-left';
    evTd.dataset.label = 'Event';
    const evTitle = document.createElement('div');
    evTitle.className = 'table-cell-primary';
    evTitle.textContent = ev.title;
    evTd.appendChild(evTitle);
    if (pendingDel) evTd.appendChild(makeStatusBadge('Pending', 'Deletion Pending'));
    if (pendingEdit) evTd.appendChild(makeStatusBadge('Pending', 'Edit Pending'));
    tr.appendChild(evTd);

    addTd('Location', ev.location, 'col-align-left');
    addTd('Audience', ev.audience || '-', 'col-align-left');

    const actTd = document.createElement('td');
    actTd.className = 'actions-cell col-align-center';
    actTd.dataset.label = 'Actions';

    const viewBtn = document.createElement('button');
    viewBtn.type = 'button';
    viewBtn.className = 'ghost-btn kp-btn-sm';
    viewBtn.textContent = 'View';
    viewBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openEv();
    });

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'ghost-btn kp-btn-sm';
    editBtn.textContent = 'Req. Edit';
    editBtn.title = 'Submit Edit Request';
    editBtn.disabled = !!pendingEdit;
    editBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openEditRequestModal('event', ev, refreshAllStaffViews);
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'danger-btn kp-btn-sm';
    delBtn.textContent = 'Delete';
    delBtn.title = 'Submit Deletion Request';
    delBtn.disabled = !!pendingDel;
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openEventDeletionRequestModal(ev, refreshAllStaffViews);
    });

    const actionsRow = document.createElement('div');
    actionsRow.className = 'actions-row';
    actionsRow.append(viewBtn, editBtn, delBtn);
    actTd.appendChild(actionsRow);
    tr.appendChild(actTd);
    tbody.appendChild(tr);
  });

  if (typeof KalingaCalendar !== 'undefined') KalingaCalendar.render();
}

/* ==========================================================================
   6. Staff Requests Tracker & Account Status Request
   ========================================================================== */
function renderStaffRequestsTable() {
  const tbody = document.getElementById('staff-req-table-body');
  const emptyEl = document.getElementById('staff-req-empty');
  if (!tbody || !session) return;

  const myReqs = RequestService.getByRequester(session.username);
  const counts = {
    all: myReqs.length,
    pending: myReqs.filter((r) => r.status === 'pending').length,
    approved: myReqs.filter((r) => r.status === 'approved').length,
    rejected: myReqs.filter((r) => r.status === 'rejected').length
  };
  Object.entries(counts).forEach(([k, v]) => {
    const el = document.getElementById(`sreq-count-${k}`);
    if (el) el.textContent = v;
  });

  const cat = document.getElementById('staff-req-category')?.value || 'all';
  const q = (document.getElementById('staff-req-search')?.value || '').trim().toLowerCase();

  let list = myReqs;
  if (staffReqTab !== 'all') list = list.filter((r) => r.status === staffReqTab);
  if (cat !== 'all') list = list.filter((r) => r.type === cat);
  if (q) {
    list = list.filter((r) =>
      (r.requestCode && r.requestCode.toLowerCase().includes(q)) ||
      (r.targetLabel && r.targetLabel.toLowerCase().includes(q)) ||
      (r.reason && r.reason.toLowerCase().includes(q)) ||
      (r.typeLabel && r.typeLabel.toLowerCase().includes(q))
    );
  }

  tbody.innerHTML = '';
  if (list.length === 0) {
    if (emptyEl) {
      emptyEl.hidden = false;
      emptyEl.style.display = 'flex';
    }
    return;
  }
  if (emptyEl) {
    emptyEl.hidden = true;
    emptyEl.style.display = 'none';
  }

  list.forEach((req) => {
    const tr = document.createElement('tr');
    tr.className = 'patient-row-clickable';
    tr.tabIndex = 0;
    const openReq = () => openRequestReviewModal(req);
    tr.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      openReq();
    });
    tr.addEventListener('keydown', (e) => {
      if (e.target.closest('button')) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openReq();
      }
    });

    const addTd = (label, text, cls = 'col-align-left') => {
      const td = document.createElement('td');
      td.className = cls;
      td.dataset.label = label;
      td.textContent = text;
      tr.appendChild(td);
    };

    addTd('Request ID', req.requestCode || req.id, 'col-align-left cell-nowrap');
    addTd('Type', req.typeLabel, 'col-align-left');
    addTd('Related Record', req.targetLabel, 'col-align-left');
    addTd('Reason', req.reason, 'col-align-left');

    const subTd = document.createElement('td');
    subTd.className = 'col-align-center';
    subTd.dataset.label = 'Date Submitted';
    const subDate = document.createElement('div');
    subDate.className = 'table-cell-primary cell-nowrap';
    subDate.textContent = req.createdAt ? new Date(req.createdAt).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
    const subTime = document.createElement('div');
    subTime.className = 'table-cell-sub cell-nowrap';
    subTime.textContent = req.createdAt ? new Date(req.createdAt).toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' }) : '';
    subTd.append(subDate, subTime);
    tr.appendChild(subTd);

    const stTd = document.createElement('td');
    stTd.className = 'col-align-center';
    stTd.dataset.label = 'Status';
    stTd.appendChild(makeStatusBadge(req.status));
    tr.appendChild(stTd);

    addTd('Admin Remarks', req.adminRemarks || '—', 'col-align-left cell-clamp-2');

    const actTd = document.createElement('td');
    actTd.className = 'actions-cell col-align-center';
    actTd.dataset.label = 'Action';
    const viewBtn = document.createElement('button');
    viewBtn.type = 'button';
    viewBtn.className = 'ghost-btn kp-btn-sm';
    viewBtn.textContent = 'View';
    viewBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openReq();
    });
    const actionsRow = document.createElement('div');
    actionsRow.className = 'actions-row';
    actionsRow.appendChild(viewBtn);
    actTd.appendChild(actionsRow);
    tr.appendChild(actTd);

    tbody.appendChild(tr);
  });
}

/* ==========================================================================
   7. Staff Activity Logs (Own Activities Only)
   ========================================================================== */
function renderStaffActivityLogs() {
  const tbody = document.getElementById('staff-logs-table-body');
  const emptyEl = document.getElementById('staff-logs-empty');
  if (!tbody || !session) return;

  const ownLogs = ActivityLogService.getByUser(session.username);
  const q = (document.getElementById('staff-logs-search')?.value || '').trim().toLowerCase();
  const typeFilter = document.getElementById('staff-logs-type')?.value || 'all';
  const dateFilter = document.getElementById('staff-logs-date')?.value || '';
  const statusFilter = document.getElementById('staff-logs-status')?.value || 'all';

  const filtered = ownLogs.filter((l) => {
    if (typeFilter !== 'all' && l.activityType !== typeFilter) return false;
    if (dateFilter && l.date !== dateFilter) return false;
    if (statusFilter !== 'all' && l.status !== statusFilter) return false;
    if (q) {
      const hay = [l.activity, l.description, l.module, l.relatedRecordLabel].filter(Boolean).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  tbody.innerHTML = '';
  if (filtered.length === 0) {
    if (emptyEl) {
      emptyEl.hidden = false;
      emptyEl.style.display = 'flex';
    }
    return;
  }
  if (emptyEl) {
    emptyEl.hidden = true;
    emptyEl.style.display = 'none';
  }

  filtered.forEach((act) => {
    const tr = document.createElement('tr');
    tr.className = 'patient-row-clickable';
    tr.tabIndex = 0;
    const openDetail = () => showActivityDetailModal(act);
    tr.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      openDetail();
    });
    tr.addEventListener('keydown', (e) => {
      if (e.target.closest('button')) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openDetail();
      }
    });

    const addTd = (label, text) => {
      const td = document.createElement('td');
      td.dataset.label = label;
      td.textContent = text;
      tr.appendChild(td);
    };

    const actTd = document.createElement('td');
    actTd.dataset.label = 'Activity';
    actTd.className = 'col-align-left kp-activity-name';
    actTd.textContent = act.activity;
    actTd.title = act.activity;
    tr.appendChild(actTd);

    const descTd = document.createElement('td');
    descTd.className = 'col-align-left';
    descTd.dataset.label = 'Description';
    const descDiv = document.createElement('div');
    descDiv.className = 'cell-clamp-2';
    descDiv.textContent = act.description || '—';
    descDiv.title = act.description || '';
    descTd.appendChild(descDiv);
    tr.appendChild(descTd);

    const modTd = document.createElement('td');
    modTd.dataset.label = 'Module';
    modTd.className = 'col-align-left cell-truncate';
    modTd.textContent = act.module;
    tr.appendChild(modTd);

    const dtTd = document.createElement('td');
    dtTd.className = 'col-align-center';
    dtTd.dataset.label = 'Date & Time';
    const dLine = document.createElement('div');
    dLine.className = 'table-cell-primary cell-nowrap';
    dLine.textContent = act.date;
    const tLine = document.createElement('div');
    tLine.className = 'table-cell-sub cell-nowrap';
    tLine.textContent = act.time;
    dtTd.append(dLine, tLine);
    tr.appendChild(dtTd);

    const stTd = document.createElement('td');
    stTd.className = 'col-align-center';
    stTd.dataset.label = 'Status';
    const actStatus = act.status || 'Completed';
    if (actStatus === 'Pending' || actStatus === 'Approved' || actStatus === 'Rejected') {
      stTd.appendChild(makeStatusBadge(actStatus));
    } else {
      const plainSt = document.createElement('span');
      plainSt.className = 'table-empty-val';
      plainSt.textContent = '—';
      stTd.appendChild(plainSt);
    }
    tr.appendChild(stTd);

    const btnTd = document.createElement('td');
    btnTd.className = 'actions-cell col-align-center';
    btnTd.dataset.label = 'Details';
    const viewBtn = document.createElement('button');
    viewBtn.type = 'button';
    viewBtn.className = 'ghost-btn kp-btn-sm';
    viewBtn.textContent = 'View';
    viewBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openDetail();
    });
    const actionsRow = document.createElement('div');
    actionsRow.className = 'actions-row';
    actionsRow.appendChild(viewBtn);
    btnTd.appendChild(actionsRow);
    tr.appendChild(btnTd);

    tbody.appendChild(tr);
  });
}

function refreshAllStaffViews() {
  applyStaffAccountAccessGuard();
  renderDashboardStats();
  renderPatientsTable(document.getElementById('patients-table-search')?.value.trim() || '');
  fillEventOptions();
  renderPrescriptionsTable(document.getElementById('rx-table-search')?.value.trim() || '');
  renderScheduleTable();
  renderStaffRequestsTable();
  renderStaffActivityLogs();
}

document.addEventListener('DOMContentLoaded', () => {
  refreshAllStaffViews();
  openAddPatientForm();

  // Dashboard Quick Nav
  document.getElementById('staff-dash-open-logs')?.addEventListener('click', () => switchView('activity-logs'));
  document.getElementById('staff-dash-open-requests')?.addEventListener('click', () => switchView('requests'));

  // Account Status Request Buttons
  const triggerStaffStatusModal = () => {
    const staffRec = typeof getCurrentStaffRecord === 'function' ? getCurrentStaffRecord() : null;
    if (!staffRec) {
      showToast('Staff account record not found.');
      return;
    }
    openStaffStatusRequestModal(staffRec, refreshAllStaffViews);
  };
  document.getElementById('staff-open-account-status-req')?.addEventListener('click', triggerStaffStatusModal);
  document.getElementById('staff-banner-request-activate')?.addEventListener('click', triggerStaffStatusModal);
  document.getElementById('profile-account-status-btn')?.addEventListener('click', triggerStaffStatusModal);

  // Patients Search & Tabs
  const patientsSearch = document.getElementById('patients-table-search');
  const patientsSearchClear = document.getElementById('patients-table-search-clear');
  patientsSearch?.addEventListener('input', (e) => {
    const q = e.target.value.trim();
    if (patientsSearchClear) patientsSearchClear.hidden = !q;
    renderPatientsTable(q);
  });
  patientsSearchClear?.addEventListener('click', () => {
    patientsSearch.value = '';
    patientsSearchClear.hidden = true;
    renderPatientsTable('');
    patientsSearch.focus();
  });

  const patientsTabs = document.getElementById('patients-view-tabs');
  patientsTabs?.querySelectorAll('.view-tab-btn').forEach((btn) => {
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

  // Accounts Form (Add Patient)
  document.getElementById('patient-form-cancel')?.addEventListener('click', openAddPatientForm);
  const addPatientForm = document.getElementById('patient-form');
  if (addPatientForm) {
    let isSavingPatient = false;
    addPatientForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!isCurrentStaffActive()) {
        showToast('Inactive accounts cannot add resident records.');
        return;
      }
      if (isSavingPatient) return;

      const errorEl = document.getElementById('patient-form-error');
      const showFormError = (msg, focusId) => {
        errorEl.textContent = msg;
        errorEl.hidden = false;
        if (focusId) document.getElementById(focusId)?.focus();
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
        return showFormError('Username must be 3–32 characters using only letters, numbers, dots, underscores, or hyphens.', 'patient-username');
      }
      if (!password) return showFormError('Password is required for a new account.', 'patient-password');
      if (password.length < 6) return showFormError('Password must be at least 6 characters long.', 'patient-password');
      if (!birthdate || !ValidationHelpers.isValidBirthdate(birthdate)) {
        return showFormError('Please enter a valid birthdate (not in the future).', 'patient-birthdate');
      }
      if (!sex) return showFormError('Please select the resident’s sex.', 'patient-sex');
      if (!address) return showFormError('Home address is required.', 'patient-address');
      if (contactNumber && !ValidationHelpers.isValidPhone(contactNumber)) {
        return showFormError('Please enter a valid contact number (7–15 digits).', 'patient-contact');
      }
      if (ecContactNumber && !ValidationHelpers.isValidPhone(ecContactNumber)) {
        return showFormError('Please enter a valid emergency contact number (7–15 digits).', 'patient-ec-contact');
      }
      if (heightRaw) {
        const h = Number(heightRaw);
        if (Number.isNaN(h) || h < 30 || h > 250) return showFormError('Height must be between 30 and 250 cm.', 'patient-height');
      }
      if (weightRaw) {
        const w = Number(weightRaw);
        if (Number.isNaN(w) || w < 1 || w > 300) return showFormError('Weight must be between 1 and 300 kg.', 'patient-weight');
      }

      isSavingPatient = true;
      try {
        const computedAge = calcAge(birthdate);
        const result = PatientService.create({ username, password, name, age: computedAge ?? '', address });
        if (!result.ok) {
          showFormError(result.error || 'Something went wrong.', 'patient-username');
          return;
        }
        const ecSame = document.getElementById('patient-ec-same').checked;
        PatientService.updateDetails(result.patient.id, {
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
        }, null, { silentLog: true });

        openAddPatientForm();
        refreshAllStaffViews();
        showToast('Resident account created (listed under Inactive until first login).');
      } finally {
        isSavingPatient = false;
      }
    });
  }

  // Prescriptions Search + Autocomplete + Photo Upload
  const rxSearch = document.getElementById('rx-table-search');
  const rxSearchClear = document.getElementById('rx-table-search-clear');
  rxSearch?.addEventListener('input', (e) => {
    const q = e.target.value.trim();
    if (rxSearchClear) rxSearchClear.hidden = !q;
    renderPrescriptionsTable(q);
  });
  rxSearchClear?.addEventListener('click', () => {
    rxSearch.value = '';
    rxSearchClear.hidden = true;
    renderPrescriptionsTable('');
    rxSearch.focus();
  });

  setupPatientSearchAutocomplete('rx-patient-search', 'rx-patient', 'rx-patient-search-clear', 'rx-patient-autocomplete');
  const photoUploader = setupPrescriptionPhotoUpload();

  if (typeof KalingaCalendar !== 'undefined') {
    KalingaCalendar.init({
      container: 'calendar-widget-container',
      role: 'staff',
      onUpdate: refreshAllStaffViews
    });
  }

  const rxForm = document.getElementById('prescription-form');
  if (rxForm) {
    const MAX_MEDICINES = 5;
    const medRows = document.getElementById('rx-med-rows');
    const addMedBtn = document.getElementById('rx-add-med');
    let medRowCount = 0;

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

    function updateMedButtons() {
      const rows = medRows.querySelectorAll('.rx-med-row');
      rows.forEach((r) => { r.querySelector('.rx-remove-med-btn').hidden = rows.length === 1; });
      addMedBtn.hidden = rows.length >= MAX_MEDICINES;
    }

    function resetMedRows() {
      medRows.innerHTML = '';
      addMedRow();
    }

    addMedBtn.addEventListener('click', addMedRow);
    const rxDateInput = document.getElementById('rx-date');
    rxDateInput.value = ValidationHelpers.getLocalTodayISO();
    rxDateInput.max = ValidationHelpers.getLocalTodayISO();
    fillEventOptions();
    resetMedRows();

    rxForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!isCurrentStaffActive()) {
        showToast('Inactive accounts cannot create prescriptions.');
        return;
      }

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

      if (!patientId && rxSearchInput && rxSearchInput.value.trim()) {
        const val = rxSearchInput.value.trim().toLowerCase();
        const active = PatientService.getActive();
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

      if (!patientId) return showRxError('Please select a valid active resident from the search list.', rxSearchInput);

      const dateGiven = rxDateInput.value;
      if (!dateGiven || dateGiven > ValidationHelpers.getLocalTodayISO()) {
        return showRxError('Please enter a valid date given (today or earlier).', rxDateInput);
      }

      const doctorInput = document.getElementById('rx-doctor');
      const doctorName = doctorInput.value.trim();
      if (!doctorName) return showRxError('Doctor name is required.', doctorInput);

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
        if (Number.isNaN(timesPerDay) || timesPerDay < 1 || timesPerDay > 24) return showRxError(`Times a day for "${medName}" must be 1–24.`, timesEl);
        if (Number.isNaN(days) || days < 1 || days > 365) return showRxError(`Days for "${medName}" must be 1–365.`, daysEl);

        medicines.push({
          name: medName,
          dose,
          unit: row.querySelector('.med-unit').value,
          timesPerDay,
          days,
          note: row.querySelector('.med-note').value.trim()
        });
      }

            // Event is required: typed text, or a posted event picked from the suggestions
      const eventName = document.getElementById('rx-event').value.trim();
      if (!eventName) return showRxError('Please enter the event the resident attended.', document.getElementById('rx-event'));
      // Photo of the doctor's signed prescription is required
      if (!pendingRxPhoto) return showRxError('Please upload a photo of the signed prescription from the doctor.', document.getElementById('rx-dropzone'));
      const matchedEvent = EventService.getAll().find((ev) => ev.title.toLowerCase() === eventName.toLowerCase());
      const result = PrescriptionService.create(patientId, {
        dateGiven,
        doctorName,
        eventId: matchedEvent ? matchedEvent.id : null, eventName,
        photo: pendingRxPhoto ? pendingRxPhoto.dataUrl : null,
        photoMeta: pendingRxPhoto ? { name: pendingRxPhoto.name, size: pendingRxPhoto.size, type: pendingRxPhoto.type } : null,
        medicines
      });
      if (!result.ok) return showRxError(result.error);

      rxForm.reset();
      resetMedRows();
      if (photoUploader) photoUploader.clearSelectedPhoto();
      rxDateInput.value = ValidationHelpers.getLocalTodayISO();
      if (rxSearchInput) rxSearchInput.value = '';
      document.getElementById('rx-patient').value = '';
      const clearBtn = document.getElementById('rx-patient-search-clear');
      if (clearBtn) clearBtn.hidden = true;

      refreshAllStaffViews();
      showToast('Prescription added.');
    });
  }

  // Events Creation Form
  const schForm = document.getElementById('schedule-form');
  if (schForm) {
    document.getElementById('sch-date').min = ValidationHelpers.getLocalTodayISO();
    schForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!isCurrentStaffActive()) {
        showToast('Inactive accounts cannot post new events.');
        return;
      }

      const schErrorEl = document.getElementById('sch-form-error');
      const showSchError = (msg, focusId) => {
        if (schErrorEl) {
          schErrorEl.textContent = msg;
          schErrorEl.hidden = false;
        }
        if (focusId) document.getElementById(focusId)?.focus();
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
      if (date < ValidationHelpers.getLocalTodayISO()) return showSchError('Events cannot be set in the past.', 'sch-date');
      if (!startTime) return showSchError('Start time is required.', 'ev-start');
      if (endTime && endTime <= startTime) return showSchError('End time must be after the start time.', 'ev-end');
      if (!location) return showSchError('Event location is required.', 'ev-location');

      const result = EventService.create({
        title,
        date,
        startTime,
        endTime,
        location,
        audience: document.getElementById('ev-audience').value.trim(),
        notes: document.getElementById('ev-notes').value.trim()
      });
      if (!result.ok) return showSchError(result.error);

      schForm.reset();
      refreshAllStaffViews();
      showToast('Event posted.');
    });
  }

  // Staff Requests Tracker Filters
  const sReqTabs = document.getElementById('staff-req-tabs');
  sReqTabs?.querySelectorAll('.view-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      staffReqTab = btn.dataset.sreqTab;
      sReqTabs.querySelectorAll('.view-tab-btn').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      renderStaffRequestsTable();
    });
  });
  const sReqSearch = document.getElementById('staff-req-search');
  const sReqClear = document.getElementById('staff-req-search-clear');
  sReqSearch?.addEventListener('input', () => {
    if (sReqClear) sReqClear.hidden = !sReqSearch.value;
    renderStaffRequestsTable();
  });
  sReqClear?.addEventListener('click', () => {
    if (sReqSearch) {
      sReqSearch.value = '';
      sReqSearch.focus();
    }
    sReqClear.hidden = true;
    renderStaffRequestsTable();
  });
  document.getElementById('staff-req-category')?.addEventListener('change', renderStaffRequestsTable);

  // Staff Activity Logs Filters
  const sLogsSearch = document.getElementById('staff-logs-search');
  const sLogsClear = document.getElementById('staff-logs-search-clear');
  sLogsSearch?.addEventListener('input', () => {
    if (sLogsClear) sLogsClear.hidden = !sLogsSearch.value;
    renderStaffActivityLogs();
  });
  sLogsClear?.addEventListener('click', () => {
    if (sLogsSearch) {
      sLogsSearch.value = '';
      sLogsSearch.focus();
    }
    sLogsClear.hidden = true;
    renderStaffActivityLogs();
  });
  ['staff-logs-type', 'staff-logs-date', 'staff-logs-status'].forEach((id) => {
    document.getElementById(id)?.addEventListener('change', renderStaffActivityLogs);
  });
  document.getElementById('staff-logs-clear')?.addEventListener('click', () => {
    const t = document.getElementById('staff-logs-type');
    const d = document.getElementById('staff-logs-date');
    const st = document.getElementById('staff-logs-status');
    if (sLogsSearch) sLogsSearch.value = '';
    if (sLogsClear) sLogsClear.hidden = true;
    if (t) t.value = 'all';
    if (d) d.value = '';
    if (st) st.value = 'all';
    renderStaffActivityLogs();
  });

  document.addEventListener('kalinga:viewchange', (e) => {
    applyStaffAccountAccessGuard();
    if (e.detail.view === 'dashboard') renderDashboardStats();
    if (e.detail.view === 'patients') renderPatientsTable(patientsSearch?.value.trim() || '');
    if (e.detail.view === 'accounts') openAddPatientForm();
    if (e.detail.view === 'prescriptions') {
      fillEventOptions();
      renderPrescriptionsTable(rxSearch?.value.trim() || '');
    }
    if (e.detail.view === 'schedule') renderScheduleTable();
    if (e.detail.view === 'requests') renderStaffRequestsTable();
    if (e.detail.view === 'activity-logs') renderStaffActivityLogs();
  });

  document.addEventListener('kalinga:data-changed', refreshAllStaffViews);
});
