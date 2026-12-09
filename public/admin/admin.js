/**
 * Admin Dashboard Controller (Pre-Database Prototype)
 * Handles Patients & Staff directory tabs, account management, centralized
 * approval requests, events oversight, and read-only activity audit logs.
 */

let patientsActiveTab = 'all';
let staffActiveTab = 'all';
let reqStatusFilter = 'all';
let adminLogsRoleFilter = 'all';
let adminLogsPage = 1;
const ADMIN_LOGS_PAGE_SIZE = 10;

let pendingStaffPhotoData = null;

function formatShortDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
}

function updateDirectoryAndNavCounts() {
  const patients = PatientService.getAll();
  const staffList = StaffService.getAll();
  const pendingReqs = RequestService.getPendingCount();

  ['dir-count-patients', 'dir-count-patients-2'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = patients.length;
  });
  ['dir-count-staff', 'dir-count-staff-2'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = staffList.length;
  });

  const navBadge = document.getElementById('admin-nav-req-badge');
  if (navBadge) {
    navBadge.textContent = pendingReqs > 99 ? '99+' : String(pendingReqs);
    navBadge.hidden = pendingReqs === 0;
  }
}

/* ==========================================================================
   1. Admin Dashboard Overview
   ========================================================================== */
function renderDashboardStats() {
  const patients = PatientService.getAll();
  const staffList = StaffService.getAll();
  const pendingCount = RequestService.getPendingCount();
  const todayStr = ValidationHelpers.getLocalTodayISO();

  const totalEl = document.getElementById('stat-total-patients');
  const archivedEl = document.getElementById('stat-archived-patients');
  const staffEl = document.getElementById('stat-active-staff');
  const reqEl = document.getElementById('stat-pending-requests');
  const apptEl = document.getElementById('stat-total-appointments');

  if (totalEl) totalEl.textContent = patients.length;
  if (archivedEl) archivedEl.textContent = patients.filter((p) => p.archived).length;
  if (staffEl) staffEl.textContent = `${staffList.filter((s) => s.active).length} / ${staffList.length}`;
  if (reqEl) reqEl.textContent = pendingCount;
  if (apptEl) apptEl.textContent = EventService.getUpcoming(todayStr).length;

  renderAdminDashboardPending();
  renderAdminDashboardActivity();
  updateDirectoryAndNavCounts();
}

function renderAdminDashboardPending() {
  const container = document.getElementById('admin-dash-pending-list');
  if (!container) return;
  const pending = RequestService.getAll().filter((r) => r.status === 'pending');

  container.innerHTML = '';
  if (pending.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'No pending requests requiring approval.';
    container.appendChild(empty);
    return;
  }

  const list = document.createElement('div');
  list.className = 'recent-activity-list';
  pending.slice(0, 5).forEach((req) => {
    const row = document.createElement('div');
    row.className = 'recent-activity-item';

    const main = document.createElement('div');
    main.className = 'recent-activity-main';
    const t = document.createElement('div');
    t.className = 'recent-activity-title';
    t.textContent = `${req.requestCode} · ${req.typeLabel}`;
    const s = document.createElement('div');
    s.className = 'recent-activity-sub';
    s.textContent = `${req.targetLabel} · By ${req.requestedByName} (${req.reason})`;
    main.append(t, s);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'primary-btn kp-btn-sm';
    btn.textContent = 'Review';
    btn.addEventListener('click', () => {
      openRequestReviewModal(req, refreshAllAdminViews);
    });

    row.append(main, btn);
    list.appendChild(row);
  });
  container.appendChild(list);
}

function renderAdminDashboardActivity() {
  const container = document.getElementById('admin-dash-activity-list');
  if (!container) return;
  const logs = ActivityLogService.getAll().slice(0, 6);

  container.innerHTML = '';
  if (logs.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'No recent activity yet. Actions performed across the portal appear here.';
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
    t.textContent = `${act.activity} — ${act.userName}`;
    const s = document.createElement('div');
    s.className = 'recent-activity-sub';
    s.textContent = `${act.module} · ${act.date} ${act.time}`;
    main.append(t, s);

    const badge = makeStatusBadge(act.status || 'Completed');
    row.append(main, badge);
    list.appendChild(row);
  });
  container.appendChild(list);
}

/* ==========================================================================
   2. Patients Tab (Admin)
   ========================================================================== */
function renderPatientsTable(searchQuery = '') {
  const tbody = document.getElementById('patients-table-body');
  const emptyEl = document.getElementById('patients-empty');
  const countBadge = document.getElementById('patients-records-count');
  if (!tbody) return;

  const allPatients = PatientService.getAll();
  const pendingIds = new Set(
    RequestService.getAll()
      .filter((r) => r.type === 'patient_status' && r.status === 'pending')
      .map((r) => r.targetId)
  );

  const countMap = {
    all: allPatients.length,
    active: allPatients.filter((p) => !p.archived).length,
    archived: allPatients.filter((p) => p.archived).length,
    pending: allPatients.filter((p) => pendingIds.has(p.id)).length
  };
  Object.entries(countMap).forEach(([tab, num]) => {
    const el = document.getElementById(`patients-tab-count-${tab}`);
    if (el) el.textContent = num;
  });

  let patients = allPatients;
  if (patientsActiveTab === 'active') patients = allPatients.filter((p) => !p.archived);
  else if (patientsActiveTab === 'archived') patients = allPatients.filter((p) => p.archived);
  else if (patientsActiveTab === 'pending') patients = allPatients.filter((p) => pendingIds.has(p.id));

  const totalCount = patients.length;

  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    patients = patients.filter((p) =>
      (p.name && p.name.toLowerCase().includes(q)) ||
      (p.username && p.username.toLowerCase().includes(q)) ||
      (p.patientCode && p.patientCode.toLowerCase().includes(q)) ||
      (p.address && p.address.toLowerCase().includes(q)) ||
      (p.details?.contactNumber && p.details.contactNumber.toLowerCase().includes(q))
    );
  }

  if (countBadge) {
    countBadge.textContent = searchQuery
      ? `${patients.length} of ${totalCount} residents`
      : `${totalCount} resident${totalCount === 1 ? '' : 's'}`;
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
          : 'No resident records in this filter.';
      }
    }
    return;
  }

  if (emptyEl) {
    emptyEl.hidden = true;
    emptyEl.style.display = 'none';
  }

  patients.forEach((patient) => {
    const pendingReq = RequestService.getPendingForRecord('patient_status', patient.id);
    const latestReq = RequestService.getForRecord('patient', patient.id)
      .find((r) => r.type === 'patient_status') || null;

    const tr = document.createElement('tr');
    tr.className = 'patient-row-clickable';
    tr.tabIndex = 0;
    tr.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      showPatientDetailsModal(patient, { onUpdate: refreshAllAdminViews });
    });
    tr.addEventListener('keydown', (e) => {
      if (e.target.closest('button')) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        showPatientDetailsModal(patient, { onUpdate: refreshAllAdminViews });
      }
    });

    // Col 1: Patient Info
    const infoTd = document.createElement('td');
    infoTd.className = 'col-align-left';
    infoTd.dataset.label = 'Resident Info';
    const cell = document.createElement('div');
    cell.className = 'patient-cell';
    const avatar = document.createElement('span');
    avatar.className = 'patient-avatar';
    avatar.textContent = initials(patient.name || patient.username);
    const txt = document.createElement('div');
    const nameEl = document.createElement('div');
    nameEl.className = 'patient-cell-name';
    nameEl.textContent = patient.name || patient.username;
    const subEl = document.createElement('div');
    subEl.className = 'patient-cell-sub';
    subEl.textContent = `${patient.patientCode || patient.id} · @${patient.username}`;
    txt.append(nameEl, subEl);
    cell.append(avatar, txt);
    infoTd.appendChild(cell);
    tr.appendChild(infoTd);

    // Col 2: Contact Info
    const contactTd = document.createElement('td');
    contactTd.className = 'col-align-left';
    contactTd.dataset.label = 'Contact Info';
    const contactMain = document.createElement('div');
    contactMain.className = 'table-cell-primary cell-truncate';
    contactMain.textContent = patient.details?.contactNumber || 'No contact';
    contactMain.title = contactMain.textContent;
    const addrSub = document.createElement('div');
    addrSub.className = 'table-cell-sub cell-clamp-2';
    addrSub.textContent = patient.address || 'No address';
    addrSub.title = addrSub.textContent;
    contactTd.append(contactMain, addrSub);
    tr.appendChild(contactTd);

    // Col 3: Account Status
    const statusTd = document.createElement('td');
    statusTd.className = 'col-align-center';
    statusTd.dataset.label = 'Account Status';
    statusTd.appendChild(makeStatusBadge(patient.archived ? 'Inactive' : 'Active'));
    tr.appendChild(statusTd);

    // Col 4: Request Status (clear separation from Account Status)
    const reqTd = document.createElement('td');
    reqTd.className = 'col-align-center';
    reqTd.dataset.label = 'Request Status';
    if (pendingReq) {
      reqTd.appendChild(makeStatusBadge('Pending', `Pending (${pendingReq.requestedAction === 'activate' ? 'Activate' : 'Deactivate'})`));
    } else if (latestReq) {
      reqTd.appendChild(makeStatusBadge(latestReq.status));
    } else {
      reqTd.appendChild(makeStatusBadge('None', 'No Requests'));
    }
    tr.appendChild(reqTd);

    // Col 5: Direct Admin Actions (View | Edit | Activate/Deactivate)
    const actionsTd = document.createElement('td');
    actionsTd.className = 'actions-cell col-align-center';
    actionsTd.dataset.label = 'Actions';

    const viewBtn = document.createElement('button');
    viewBtn.type = 'button';
    viewBtn.className = 'ghost-btn kp-btn-sm';
    viewBtn.textContent = 'View';
    viewBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      showPatientDetailsModal(patient, { onUpdate: refreshAllAdminViews });
    });

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'ghost-btn kp-btn-sm';
    editBtn.textContent = 'Edit';
    editBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openPatientForm(patient);
    });

    const willDeactivate = !patient.archived;
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = (willDeactivate ? 'danger-btn' : 'primary-btn') + ' kp-btn-sm';
    toggleBtn.textContent = willDeactivate ? 'Deactivate' : 'Activate';
    toggleBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const ok = await confirmDialog({
        title: willDeactivate ? 'Deactivate Resident Account?' : 'Activate Resident Account?',
        message: willDeactivate
          ? `${patient.name || patient.username} will be marked Inactive and unable to log in. All records and history are preserved.`
          : `${patient.name || patient.username} will be marked Active and able to log in again.`,
        confirmLabel: willDeactivate ? 'Yes, Deactivate' : 'Yes, Activate',
        danger: willDeactivate
      });
      if (!ok) return;
      PatientService.setArchivedByAdmin(patient.id, willDeactivate);
      showToast(willDeactivate ? 'Resident account deactivated.' : 'Resident account activated.');
      refreshAllAdminViews();
    });

    const actionsRow = document.createElement('div');
    actionsRow.className = 'actions-row';
    actionsRow.append(viewBtn, editBtn, toggleBtn);
    actionsTd.appendChild(actionsRow);
    tr.appendChild(actionsTd);
    tbody.appendChild(tr);
  });
}

/* ==========================================================================
   3. Staff Tab (Admin)
   ========================================================================== */
function renderStaffTable(searchQuery = '') {
  const tbody = document.getElementById('staff-table-body');
  const emptyEl = document.getElementById('staff-empty');
  const countBadge = document.getElementById('staff-records-count');
  if (!tbody) return;

  const allStaff = StaffService.getAll();
  const countMap = {
    all: allStaff.length,
    active: allStaff.filter((s) => s.active).length,
    inactive: allStaff.filter((s) => !s.active).length
  };
  Object.entries(countMap).forEach(([tab, num]) => {
    const el = document.getElementById(`staff-tab-count-${tab}`);
    if (el) el.textContent = num;
  });

  let list = allStaff;
  if (staffActiveTab === 'active') list = allStaff.filter((s) => s.active);
  else if (staffActiveTab === 'inactive') list = allStaff.filter((s) => !s.active);

  const totalCount = list.length;

  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    list = list.filter((s) =>
      (s.name && s.name.toLowerCase().includes(q)) ||
      (s.username && s.username.toLowerCase().includes(q)) ||
      (s.staffCode && s.staffCode.toLowerCase().includes(q)) ||
      (s.position && s.position.toLowerCase().includes(q)) ||
      (s.contactNumber && s.contactNumber.toLowerCase().includes(q)) ||
      (s.email && s.email.toLowerCase().includes(q))
    );
  }

  if (countBadge) {
    countBadge.textContent = searchQuery
      ? `${list.length} of ${totalCount} staff`
      : `${totalCount} staff member${totalCount === 1 ? '' : 's'}`;
  }

  tbody.innerHTML = '';

  if (list.length === 0) {
    if (emptyEl) {
      emptyEl.hidden = false;
      emptyEl.style.display = 'flex';
      const msgNode = emptyEl.querySelector('.empty-state-msg');
      if (msgNode) {
        msgNode.textContent = searchQuery
          ? `No staff found matching "${searchQuery}".`
          : 'No staff accounts in this status filter.';
      }
    }
    return;
  }

  if (emptyEl) {
    emptyEl.hidden = true;
    emptyEl.style.display = 'none';
  }

  list.forEach((staff) => {
    const staffActivities = ActivityLogService.getByUser(staff.username);
    const latestAct = staffActivities[0] || null;

    const tr = document.createElement('tr');
    tr.className = 'patient-row-clickable';
    tr.tabIndex = 0;
    tr.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      showStaffDetailsModal(staff, { onUpdate: refreshAllAdminViews });
    });
    tr.addEventListener('keydown', (e) => {
      if (e.target.closest('button')) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        showStaffDetailsModal(staff, { onUpdate: refreshAllAdminViews });
      }
    });

    // Col 1: Staff Information (Photo/Avatar + Name + ID/Username/Position)
    const nameTd = document.createElement('td');
    nameTd.className = 'col-align-left';
    nameTd.dataset.label = 'Staff Information';
    const cell = document.createElement('div');
    cell.className = 'patient-cell';
    if (staff.photo) {
      const img = document.createElement('img');
      img.src = staff.photo;
      img.alt = staff.name;
      img.className = 'staff-avatar-img';
      cell.appendChild(img);
    } else {
      const av = document.createElement('span');
      av.className = 'patient-avatar';
      av.textContent = initials(staff.name);
      cell.appendChild(av);
    }
    const txt = document.createElement('div');
    const nEl = document.createElement('div');
    nEl.className = 'patient-cell-name';
    nEl.textContent = staff.name;
    nEl.title = staff.name;
    const uEl = document.createElement('div');
    uEl.className = 'patient-cell-sub';
    uEl.textContent = `${staff.staffCode || staff.id} · @${staff.username} · ${staff.position || 'Health Worker'}`;
    uEl.title = uEl.textContent;
    txt.append(nEl, uEl);
    cell.appendChild(txt);
    nameTd.appendChild(cell);
    tr.appendChild(nameTd);

    // Col 2: Contact Information
    const contactTd = document.createElement('td');
    contactTd.className = 'col-align-left';
    contactTd.dataset.label = 'Contact Information';
    const phoneEl = document.createElement('div');
    phoneEl.className = 'table-cell-primary cell-truncate';
    phoneEl.textContent = staff.contactNumber || 'No phone';
    phoneEl.title = phoneEl.textContent;
    const emailEl = document.createElement('div');
    emailEl.className = 'table-cell-sub cell-truncate';
    emailEl.textContent = staff.email || 'No email';
    emailEl.title = emailEl.textContent;
    contactTd.append(phoneEl, emailEl);
    tr.appendChild(contactTd);

    // Col 3: Account Status
    const statusTd = document.createElement('td');
    statusTd.className = 'col-align-center';
    statusTd.dataset.label = 'Account Status';
    statusTd.appendChild(makeStatusBadge(staff.active ? 'Active' : 'Inactive'));
    tr.appendChild(statusTd);

    // Col 4: Recent Activity
    const actTd = document.createElement('td');
    actTd.className = 'col-align-left';
    actTd.dataset.label = 'Recent Activity';
    const recentMain = document.createElement('div');
    recentMain.className = 'table-cell-primary cell-truncate';
    recentMain.textContent = latestAct ? latestAct.activity : 'No activity yet';
    recentMain.title = recentMain.textContent;
    const createdSub = document.createElement('div');
    createdSub.className = 'table-cell-sub cell-truncate';
    createdSub.textContent = latestAct
      ? `${latestAct.date} · ${staffActivities.length} total log(s)`
      : `Created ${formatShortDate(staff.createdAt)}`;
    actTd.append(recentMain, createdSub);
    tr.appendChild(actTd);

    // Col 5: Direct Admin Actions (View | Edit | Activate/Deactivate)
    const actionsTd = document.createElement('td');
    actionsTd.className = 'actions-cell col-align-center';
    actionsTd.dataset.label = 'Actions';

    const viewBtn = document.createElement('button');
    viewBtn.type = 'button';
    viewBtn.className = 'ghost-btn kp-btn-sm';
    viewBtn.textContent = 'View';
    viewBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      showStaffDetailsModal(staff, { onUpdate: refreshAllAdminViews });
    });

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'ghost-btn kp-btn-sm';
    editBtn.textContent = 'Edit';
    editBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openEditStaffModal(staff, refreshAllAdminViews);
    });

    const willActivate = !staff.active;
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = (willActivate ? 'primary-btn' : 'danger-btn') + ' kp-btn-sm';
    toggleBtn.textContent = willActivate ? 'Activate' : 'Deactivate';
    toggleBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const ok = await confirmDialog({
        title: willActivate ? 'Activate Staff Account?' : 'Deactivate Staff Account?',
        message: willActivate
          ? `${staff.name} (@${staff.username}) will regain full access to Staff dashboard sections.`
          : `${staff.name} (@${staff.username}) will be marked Inactive and blocked from protected Staff dashboard sections. All records and activity history will be preserved.`,
        confirmLabel: willActivate ? 'Yes, Activate' : 'Yes, Deactivate',
        danger: !willActivate
      });
      if (!ok) return;
      StaffService.setActive(staff.id, willActivate);
      showToast(willActivate ? 'Staff account activated.' : 'Staff account deactivated.');
      refreshAllAdminViews();
    });

    const actionsRow = document.createElement('div');
    actionsRow.className = 'actions-row';
    actionsRow.append(viewBtn, editBtn, toggleBtn);
    actionsTd.appendChild(actionsRow);
    tr.appendChild(actionsTd);
    tbody.appendChild(tr);
  });
}

/* ==========================================================================
   4. Centralized Request Management (Admin)
   ========================================================================== */
function renderRequestsTable() {
  const tbody = document.getElementById('requests-table-body');
  const emptyEl = document.getElementById('requests-empty');
  const countBadge = document.getElementById('requests-records-count');
  if (!tbody) return;

  const allReqs = RequestService.getAll();
  const counts = {
    all: allReqs.length,
    pending: allReqs.filter((r) => r.status === 'pending').length,
    approved: allReqs.filter((r) => r.status === 'approved').length,
    rejected: allReqs.filter((r) => r.status === 'rejected').length
  };
  Object.entries(counts).forEach(([k, v]) => {
    const el = document.getElementById(`req-count-${k}`);
    if (el) el.textContent = v;
  });

  const catFilter = document.getElementById('requests-category-filter')?.value || 'all';
  const searchQuery = (document.getElementById('requests-search')?.value || '').trim().toLowerCase();

  let filtered = allReqs;
  if (reqStatusFilter !== 'all') filtered = filtered.filter((r) => r.status === reqStatusFilter);
  if (catFilter !== 'all') filtered = filtered.filter((r) => r.type === catFilter);
  if (searchQuery) {
    filtered = filtered.filter((r) =>
      (r.requestCode && r.requestCode.toLowerCase().includes(searchQuery)) ||
      (r.typeLabel && r.typeLabel.toLowerCase().includes(searchQuery)) ||
      (r.requestedByName && r.requestedByName.toLowerCase().includes(searchQuery)) ||
      (r.requestedByUsername && r.requestedByUsername.toLowerCase().includes(searchQuery)) ||
      (r.targetLabel && r.targetLabel.toLowerCase().includes(searchQuery)) ||
      (r.reason && r.reason.toLowerCase().includes(searchQuery))
    );
  }

  if (countBadge) {
    countBadge.textContent = `${filtered.length} request${filtered.length === 1 ? '' : 's'}`;
  }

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

  filtered.forEach((req) => {
    const tr = document.createElement('tr');
    tr.className = 'patient-row-clickable';
    tr.tabIndex = 0;
    const openReview = () => openRequestReviewModal(req, refreshAllAdminViews);
    tr.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      openReview();
    });
    tr.addEventListener('keydown', (e) => {
      if (e.target.closest('button')) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openReview();
      }
    });

    const addTextTd = (label, text, sub, align = 'col-align-left') => {
      const td = document.createElement('td');
      td.className = align;
      td.dataset.label = label;
      const p = document.createElement('div');
      p.className = 'table-cell-primary';
      p.textContent = text;
      td.appendChild(p);
      if (sub) {
        const s = document.createElement('div');
        s.className = 'table-cell-sub';
        s.textContent = sub;
        td.appendChild(s);
      }
      tr.appendChild(td);
    };

    addTextTd('Request ID', req.requestCode || req.id);
    addTextTd('Request Type', req.typeLabel);
    addTextTd('Requesting User', req.requestedByName, `@${req.requestedByUsername}`);
    addTextTd('Related Record', req.targetLabel);
    addTextTd('Reason', req.reason, req.explanation ? req.explanation.slice(0, 48) : '');
    addTextTd('Submitted', formatShortDate(req.createdAt), null, 'col-align-center cell-nowrap');

    const stTd = document.createElement('td');
    stTd.className = 'col-align-center';
    stTd.dataset.label = 'Status';
    stTd.appendChild(makeStatusBadge(req.status));
    tr.appendChild(stTd);

    const actTd = document.createElement('td');
    actTd.className = 'actions-cell col-align-center';
    actTd.dataset.label = 'Actions';
    const actionsRow = document.createElement('div');
    actionsRow.className = 'actions-row';

    const viewBtn = document.createElement('button');
    viewBtn.type = 'button';
    viewBtn.className = 'ghost-btn kp-btn-sm';
    viewBtn.textContent = 'View';
    viewBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openReview();
    });
    actionsRow.appendChild(viewBtn);

    if (req.status === 'pending') {
      const appBtn = document.createElement('button');
      appBtn.type = 'button';
      appBtn.className = 'primary-btn kp-btn-sm';
      appBtn.textContent = 'Approve';
      appBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const ok = await confirmDialog({
          title: 'Approve Request?',
          message: `Approve ${req.requestCode} (${req.typeLabel}) for ${req.targetLabel}?`,
          confirmLabel: 'Yes, Approve'
        });
        if (!ok) return;
        const res = RequestService.processRequest({ requestId: req.id, decision: 'approved', adminRemarks: '' });
        if (res.ok) {
          showToast('Request approved.');
          refreshAllAdminViews();
        }
      });

      const rejBtn = document.createElement('button');
      rejBtn.type = 'button';
      rejBtn.className = 'danger-btn kp-btn-sm';
      rejBtn.textContent = 'Reject';
      rejBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const ok = await confirmDialog({
          title: 'Reject Request?',
          message: `Reject ${req.requestCode} (${req.typeLabel}) for ${req.targetLabel}?`,
          confirmLabel: 'Yes, Reject',
          danger: true
        });
        if (!ok) return;
        const res = RequestService.processRequest({ requestId: req.id, decision: 'rejected', adminRemarks: '' });
        if (res.ok) {
          showToast('Request rejected.');
          refreshAllAdminViews();
        }
      });
      actionsRow.append(appBtn, rejBtn);
    }

    actTd.appendChild(actionsRow);
    tr.appendChild(actTd);

    tbody.appendChild(tr);
  });
}

/* ==========================================================================
   5. Admin Activity Logs (Read-Only with Filters, Sort & Pagination)
   ========================================================================== */
function populateAdminLogUserFilter(allLogs) {
  const userSelect = document.getElementById('admin-logs-user');
  if (!userSelect) return;
  const currentVal = userSelect.value;
  const seen = new Map();
  allLogs.forEach((l) => {
    if (l.userUsername && !seen.has(l.userUsername)) {
      seen.set(l.userUsername, `${l.userName} (@${l.userUsername})`);
    }
  });
  userSelect.length = 1; // keep "All Users"
  seen.forEach((label, username) => {
    const opt = document.createElement('option');
    opt.value = username;
    opt.textContent = label;
    userSelect.appendChild(opt);
  });
  if (currentVal && Array.from(userSelect.options).some((o) => o.value === currentVal)) {
    userSelect.value = currentVal;
  }
}

function renderAdminActivityLogs() {
  const tbody = document.getElementById('admin-logs-table-body');
  const emptyEl = document.getElementById('admin-logs-empty');
  const countEl = document.getElementById('admin-logs-count');
  const pagEl = document.getElementById('admin-logs-pagination');
  if (!tbody) return;

  const allLogs = ActivityLogService.getAll();
  populateAdminLogUserFilter(allLogs);

  const countAll = document.getElementById('log-count-all');
  const countAdmin = document.getElementById('log-count-admin');
  const countStaff = document.getElementById('log-count-staff');
  if (countAll) countAll.textContent = allLogs.length;
  if (countAdmin) countAdmin.textContent = allLogs.filter((l) => l.userRole === 'admin').length;
  if (countStaff) countStaff.textContent = allLogs.filter((l) => l.userRole === 'staff').length;

  const search = (document.getElementById('admin-logs-search')?.value || '').trim().toLowerCase();
  const userFilter = document.getElementById('admin-logs-user')?.value || 'all';
  const typeFilter = document.getElementById('admin-logs-type')?.value || 'all';
  const moduleFilter = document.getElementById('admin-logs-module')?.value || 'all';
  const dateFrom = document.getElementById('admin-logs-date-from')?.value || '';
  const dateTo = document.getElementById('admin-logs-date-to')?.value || '';
  const sortMode = document.getElementById('admin-logs-sort')?.value || 'newest';

  let filtered = allLogs.filter((l) => {
    if (adminLogsRoleFilter !== 'all' && l.userRole !== adminLogsRoleFilter) return false;
    if (userFilter !== 'all' && l.userUsername !== userFilter) return false;
    if (typeFilter !== 'all' && l.activityType !== typeFilter) return false;
    if (moduleFilter !== 'all' && l.module !== moduleFilter) return false;
    if (dateFrom && l.date < dateFrom) return false;
    if (dateTo && l.date > dateTo) return false;
    if (search) {
      const hay = [
        l.userName,
        l.userUsername,
        l.activity,
        l.module,
        l.description,
        l.relatedRecordLabel,
        l.previousValue,
        l.updatedValue
      ].filter(Boolean).join(' ').toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  if (sortMode === 'oldest') {
    filtered = filtered.slice().sort((a, b) => (a.timestamp || '').localeCompare(b.timestamp || ''));
  } else if (sortMode === 'user') {
    filtered = filtered.slice().sort((a, b) => (a.userName || '').localeCompare(b.userName || ''));
  } else if (sortMode === 'module') {
    filtered = filtered.slice().sort((a, b) => (a.module || '').localeCompare(b.module || ''));
  }

  const totalPages = Math.max(1, Math.ceil(filtered.length / ADMIN_LOGS_PAGE_SIZE));
  if (adminLogsPage > totalPages) adminLogsPage = totalPages;
  const start = (adminLogsPage - 1) * ADMIN_LOGS_PAGE_SIZE;
  const pageItems = filtered.slice(start, start + ADMIN_LOGS_PAGE_SIZE);

  if (countEl) {
    countEl.textContent = `${filtered.length} entr${filtered.length === 1 ? 'y' : 'ies'}`;
  }

  tbody.innerHTML = '';
  if (pageItems.length === 0) {
    if (emptyEl) {
      emptyEl.hidden = false;
      emptyEl.style.display = 'flex';
    }
    if (pagEl) pagEl.hidden = true;
    return;
  }
  if (emptyEl) {
    emptyEl.hidden = true;
    emptyEl.style.display = 'none';
  }

  pageItems.forEach((act) => {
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

    const userTd = document.createElement('td');
    userTd.className = 'col-align-left';
    userTd.dataset.label = 'User';
    const uName = document.createElement('div');
    uName.className = 'table-cell-primary';
    uName.textContent = act.userName;
    const uRole = document.createElement('div');
    uRole.className = 'table-cell-sub';
    uRole.textContent = `${String(act.userRole || '').toUpperCase()} · @${act.userUsername}`;
    userTd.append(uName, uRole);
    tr.appendChild(userTd);

    const actTd = document.createElement('td');
    actTd.className = 'col-align-left';
    actTd.dataset.label = 'Activity';
    const aTitle = document.createElement('div');
    aTitle.className = 'kp-activity-name';
    aTitle.textContent = act.activity;
    aTitle.title = act.activity;
    actTd.appendChild(aTitle);
    tr.appendChild(actTd);

    const modTd = document.createElement('td');
    modTd.dataset.label = 'Module';
    modTd.className = 'col-align-left cell-truncate';
    modTd.textContent = act.module;
    modTd.title = act.module;
    tr.appendChild(modTd);

    const descTd = document.createElement('td');
    descTd.className = 'col-align-left';
    descTd.dataset.label = 'Description';
    const descSpan = document.createElement('div');
    descSpan.className = 'cell-clamp-2';
    descSpan.textContent = act.description || '—';
    descSpan.title = act.description || '';
    descTd.appendChild(descSpan);
    tr.appendChild(descTd);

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

    const chgTd = document.createElement('td');
    chgTd.className = 'col-align-left';
    chgTd.dataset.label = 'Changes / Record';
    const recTxt = document.createElement('div');
    recTxt.className = 'table-cell-primary cell-truncate';
    recTxt.textContent = act.relatedRecordLabel || '—';
    recTxt.title = act.relatedRecordLabel || '';
    chgTd.appendChild(recTxt);
    if (act.previousValue || act.updatedValue) {
      const diffTxt = document.createElement('div');
      diffTxt.className = 'table-cell-sub cell-truncate';
      diffTxt.textContent = `${act.previousValue || '—'} → ${act.updatedValue || '—'}`;
      diffTxt.title = diffTxt.textContent;
      chgTd.appendChild(diffTxt);
    }
    tr.appendChild(chgTd);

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

  if (pagEl) {
    pagEl.hidden = totalPages <= 1;
    pagEl.innerHTML = '';
    if (totalPages > 1) {
      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'ghost-btn kp-btn-sm';
      prevBtn.textContent = 'Previous';
      prevBtn.disabled = adminLogsPage <= 1;
      prevBtn.addEventListener('click', () => {
        adminLogsPage -= 1;
        renderAdminActivityLogs();
      });

      const info = document.createElement('span');
      info.className = 'pagination-info';
      info.textContent = `Page ${adminLogsPage} of ${totalPages}`;

      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'ghost-btn kp-btn-sm';
      nextBtn.textContent = 'Next';
      nextBtn.disabled = adminLogsPage >= totalPages;
      nextBtn.addEventListener('click', () => {
        adminLogsPage += 1;
        renderAdminActivityLogs();
      });

      pagEl.append(prevBtn, info, nextBtn);
    }
  }
}

/* ==========================================================================
   6. Events Table (Admin)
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
    const tr = document.createElement('tr');
    tr.className = 'patient-row-clickable' + (ev.date < today ? ' event-row--past' : '');
    tr.tabIndex = 0;
    const openEv = () => showEventDetailsModal(ev, { onUpdate: refreshAllAdminViews });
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
    const cells = [
      ['col-align-center cell-nowrap', 'Date', ev.date],
      ['col-align-center', 'Time', time],
      ['col-align-left', 'Event', pendingDel ? `${ev.title} (Del. Requested)` : ev.title],
      ['col-align-left', 'Location', ev.location],
      ['col-align-left', 'Audience', ev.audience || '-']
    ];
    cells.forEach(([className, label, text]) => {
      const td = document.createElement('td');
      td.className = className;
      td.dataset.label = label;
      td.textContent = text;
      td.title = text;
      tr.appendChild(td);
    });

    const actTd = document.createElement('td');
    actTd.className = 'actions-cell col-align-center';
    actTd.dataset.label = 'Actions';
    const actionsRow = document.createElement('div');
    actionsRow.className = 'actions-row';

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
    editBtn.textContent = 'Edit';
    editBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openEditEventModal(ev, refreshAllAdminViews);
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'danger-btn kp-btn-sm';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const ok = await confirmDialog({
        title: 'Delete Event?',
        message: `Permanently delete "${ev.title}" (${ev.date})?`,
        confirmLabel: 'Yes, Delete',
        danger: true
      });
      if (!ok) return;
      EventService.removeByAdmin(ev.id);
      showToast('Event deleted.');
      refreshAllAdminViews();
    });

    actionsRow.append(viewBtn, editBtn, delBtn);
    actTd.appendChild(actionsRow);
    tr.appendChild(actTd);

    tbody.appendChild(tr);
  });

  if (typeof KalingaCalendar !== 'undefined') KalingaCalendar.render();
}

/* ==========================================================================
   7. Accounts Form Helpers (Resident & Staff Creation)
   ========================================================================== */
function splitList(text) {
  return text.split(',').map((s) => s.trim()).filter(Boolean);
}

function openPatientForm(patient) {
  const form = document.getElementById('patient-form');
  const errorEl = document.getElementById('patient-form-error');
  if (!form) return;

  if (patient) switchView('accounts');
  document.getElementById('account-type-picker').hidden = true;
  document.getElementById('staff-form').hidden = true;

  form.reset();
  errorEl.hidden = true;
  errorEl.textContent = '';

  const set = (id, value) => { document.getElementById(id).value = value ?? ''; };
  const passwordField = document.getElementById('patient-password');
  const d = (patient && patient.details) || {};
  const ec = d.emergencyContact || {};

  if (patient) {
    document.getElementById('patient-form-title').textContent = 'Edit Resident';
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
    passwordField.required = false;
    passwordField.placeholder = 'Leave blank to keep current password';
  } else {
    document.getElementById('patient-form-title').textContent = 'Add Resident';
    set('patient-form-id', '');
    passwordField.required = true;
    passwordField.placeholder = '';
  }

  document.getElementById('patient-birthdate').max = ValidationHelpers.getLocalTodayISO();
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
  document.getElementById('account-type-picker').hidden = false;
}

function openStaffCreationForm() {
  const staffForm = document.getElementById('staff-form');
  const picker = document.getElementById('account-type-picker');
  const patientForm = document.getElementById('patient-form');
  if (!staffForm) return;
  if (patientForm) patientForm.hidden = true;
  staffForm.reset();
  pendingStaffPhotoData = null;
  const wrap = document.getElementById('staff-photo-preview-wrap');
  if (wrap) wrap.hidden = true;
  document.getElementById('staff-form-error').hidden = true;
  picker.hidden = true;
  staffForm.hidden = false;
  document.getElementById('staff-name').focus();
}

function refreshAllAdminViews() {
  renderDashboardStats();
  renderPatientsTable(document.getElementById('patients-table-search')?.value.trim() || '');
  renderStaffTable(document.getElementById('staff-table-search')?.value.trim() || '');
  renderRequestsTable();
  renderScheduleTable();
  renderAdminActivityLogs();
}

window.openPatientForm = openPatientForm;

document.addEventListener('DOMContentLoaded', () => {
  refreshAllAdminViews();

  // Dashboard quick links
  document.getElementById('dash-open-requests')?.addEventListener('click', () => switchView('requests'));
  document.getElementById('dash-open-logs')?.addEventListener('click', () => switchView('activity-logs'));

  // Directory side-by-side tabs (Patients <-> Staff)
  document.querySelectorAll('.dir-tab-btn[data-dir-target]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.dirTarget));
  });

  // Quick Add buttons from Patients / Staff tabs
  document.getElementById('add-patient-btn')?.addEventListener('click', () => {
    switchView('accounts');
    openPatientForm(null);
  });
  document.getElementById('add-staff-btn')?.addEventListener('click', () => {
    switchView('accounts');
    openStaffCreationForm();
  });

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
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      renderPatientsTable(patientsSearch?.value.trim() || '');
    });
  });

  // Staff Search & Tabs
  const staffSearch = document.getElementById('staff-table-search');
  const staffSearchClear = document.getElementById('staff-table-search-clear');
  staffSearch?.addEventListener('input', (e) => {
    const q = e.target.value.trim();
    if (staffSearchClear) staffSearchClear.hidden = !q;
    renderStaffTable(q);
  });
  staffSearchClear?.addEventListener('click', () => {
    staffSearch.value = '';
    staffSearchClear.hidden = true;
    renderStaffTable('');
    staffSearch.focus();
  });

  const staffTabs = document.getElementById('staff-view-tabs');
  staffTabs?.querySelectorAll('.view-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      staffActiveTab = btn.dataset.staffTab;
      staffTabs.querySelectorAll('.view-tab-btn').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      renderStaffTable(staffSearch?.value.trim() || '');
    });
  });

  // Requests Filter Controls
  const reqTabs = document.getElementById('requests-status-tabs');
  reqTabs?.querySelectorAll('.view-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      reqStatusFilter = btn.dataset.reqStatus;
      reqTabs.querySelectorAll('.view-tab-btn').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      renderRequestsTable();
    });
  });
  const reqSearch = document.getElementById('requests-search');
  const reqSearchClear = document.getElementById('requests-search-clear');
  reqSearch?.addEventListener('input', (e) => {
    if (reqSearchClear) reqSearchClear.hidden = !e.target.value.trim();
    renderRequestsTable();
  });
  reqSearchClear?.addEventListener('click', () => {
    reqSearch.value = '';
    reqSearchClear.hidden = true;
    renderRequestsTable();
    reqSearch.focus();
  });
  document.getElementById('requests-category-filter')?.addEventListener('change', renderRequestsTable);

  // Activity Logs Filters
  const logTabs = document.getElementById('admin-logs-role-tabs');
  logTabs?.querySelectorAll('.view-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      adminLogsRoleFilter = btn.dataset.logRole;
      adminLogsPage = 1;
      logTabs.querySelectorAll('.view-tab-btn').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      renderAdminActivityLogs();
    });
  });
  const logSearch = document.getElementById('admin-logs-search');
  const logSearchClear = document.getElementById('admin-logs-search-clear');
  logSearch?.addEventListener('input', (e) => {
    adminLogsPage = 1;
    if (logSearchClear) logSearchClear.hidden = !e.target.value.trim();
    renderAdminActivityLogs();
  });
  logSearchClear?.addEventListener('click', () => {
    logSearch.value = '';
    logSearchClear.hidden = true;
    adminLogsPage = 1;
    renderAdminActivityLogs();
  });
  ['admin-logs-user', 'admin-logs-type', 'admin-logs-module', 'admin-logs-date-from', 'admin-logs-date-to', 'admin-logs-sort'].forEach((id) => {
    document.getElementById(id)?.addEventListener('change', () => {
      adminLogsPage = 1;
      renderAdminActivityLogs();
    });
  });
  document.getElementById('admin-logs-reset-filters')?.addEventListener('click', () => {
    if (logSearch) logSearch.value = '';
    if (logSearchClear) logSearchClear.hidden = true;
    ['admin-logs-user', 'admin-logs-type', 'admin-logs-module'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = 'all';
    });
    const df = document.getElementById('admin-logs-date-from');
    const dt = document.getElementById('admin-logs-date-to');
    if (df) df.value = '';
    if (dt) dt.value = '';
    const sort = document.getElementById('admin-logs-sort');
    if (sort) sort.value = 'newest';
    adminLogsPage = 1;
    renderAdminActivityLogs();
  });

  // Calendar Init
  if (typeof KalingaCalendar !== 'undefined') {
    KalingaCalendar.init({
      container: 'calendar-widget-container',
      role: 'admin',
      onUpdate: refreshAllAdminViews
    });
  }

  // Accounts Tab: Resident / Staff Choice & Staff Photo Preview
  const staffForm = document.getElementById('staff-form');
  const picker = document.getElementById('account-type-picker');
  document.getElementById('choose-resident')?.addEventListener('click', () => openPatientForm(null));
  document.getElementById('choose-staff')?.addEventListener('click', openStaffCreationForm);
  document.getElementById('staff-form-cancel')?.addEventListener('click', () => {
    staffForm.hidden = true;
    picker.hidden = false;
  });

  const staffPhotoInput = document.getElementById('staff-photo');
  const staffPhotoWrap = document.getElementById('staff-photo-preview-wrap');
  const staffPhotoImg = document.getElementById('staff-photo-preview');
  const staffPhotoRemove = document.getElementById('staff-photo-remove');
  staffPhotoInput?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      showToast('Please select a JPG, PNG, or WEBP image.');
      staffPhotoInput.value = '';
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) {
      showToast('Profile image must be 1.5 MB or smaller.');
      staffPhotoInput.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      pendingStaffPhotoData = reader.result;
      if (staffPhotoImg) staffPhotoImg.src = reader.result;
      if (staffPhotoWrap) staffPhotoWrap.hidden = false;
    };
    reader.readAsDataURL(file);
  });
  staffPhotoRemove?.addEventListener('click', () => {
    pendingStaffPhotoData = null;
    if (staffPhotoInput) staffPhotoInput.value = '';
    if (staffPhotoWrap) staffPhotoWrap.hidden = true;
  });

  staffForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const errorEl = document.getElementById('staff-form-error');
    errorEl.hidden = true;
    const result = StaffService.create({
      name: document.getElementById('staff-name').value.trim(),
      username: document.getElementById('staff-username').value.trim(),
      password: document.getElementById('staff-password').value,
      position: document.getElementById('staff-position').value.trim(),
      contactNumber: document.getElementById('staff-contact').value.trim(),
      email: document.getElementById('staff-email').value.trim(),
      photo: pendingStaffPhotoData
    });
    if (!result.ok) {
      errorEl.textContent = result.error;
      errorEl.hidden = false;
      return;
    }
    pendingStaffPhotoData = null;
    staffForm.hidden = true;
    picker.hidden = false;
    refreshAllAdminViews();
    showToast('Staff account created.');
  });

  // Patient Add/Edit Form
  document.getElementById('patient-form-cancel')?.addEventListener('click', closePatientForm);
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
        if (focusId) document.getElementById(focusId)?.focus();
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
      if (!id && !password) return showFormError('Password is required for a new account.', 'patient-password');
      if (password && password.length < 6) {
        return showFormError('Password must be at least 6 characters long.', 'patient-password');
      }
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
          result = PatientService.updateProfile(id, { username, name, age: computedAge ?? '', address, password });
        } else {
          result = PatientService.create({ username, password, name, age: computedAge ?? '', address });
        }
        if (!result.ok) {
          showFormError(result.error || 'Something went wrong.', 'patient-username');
          return;
        }

        const ecSame = document.getElementById('patient-ec-same').checked;
        PatientService.updateDetails(id || result.patient.id, {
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
        }, null, { silentLog: !id });

        closePatientForm();
        refreshAllAdminViews();
        if (id) {
          switchView('patients');
          showToast('Resident updated.');
        } else {
          showToast('Resident account created.');
        }
      } finally {
        isSavingPatient = false;
      }
    });
  }

  document.addEventListener('kalinga:viewchange', (e) => {
    if (e.detail.view === 'dashboard') renderDashboardStats();
    if (e.detail.view === 'patients') renderPatientsTable(patientsSearch?.value.trim() || '');
    if (e.detail.view === 'staff') renderStaffTable(staffSearch?.value.trim() || '');
    if (e.detail.view === 'requests') renderRequestsTable();
    if (e.detail.view === 'schedule') renderScheduleTable();
    if (e.detail.view === 'activity-logs') renderAdminActivityLogs();
  });

  document.addEventListener('kalinga:data-changed', refreshAllAdminViews);
});
