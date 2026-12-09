/**
 * Shared client-side data & service layer (Pre-Database Prototype).
 *
 * IMPORTANT:
 * There is NO database or backend server in this phase.
 * All records, requests, activity logs, notifications, and prescription image
 * previews are stored temporarily in browser localStorage (with in-memory fallback)
 * so workflows persist across dashboard switches and page refreshes during testing.
 *
 * Service modules are structured cleanly so a future developer can swap
 * localStorage persistence for REST/GraphQL/database API calls without
 * rebuilding the UI.
 */

(function (global) {
  const STORAGE_NS = 'kalinga_proto_v1_';
  const KEYS = {
    patients: `${STORAGE_NS}patients`,
    staff: `${STORAGE_NS}staff`,
    events: `${STORAGE_NS}events`,
    requests: `${STORAGE_NS}requests`,
    activities: `${STORAGE_NS}activities`,
    notifications: `${STORAGE_NS}notifications`
  };

  // Legacy keys from earlier prototype (cleanly removed once if present)
  try {
    localStorage.removeItem('kalinga_patients');
    localStorage.removeItem('kalinga_events');
  } catch (e) {
    /* ignore */
  }

  // Only Admin static login remains reserved; staff.linkod is seeded in StaffService
  // so Admin can inspect, activate, and deactivate it.
  const RESERVED_USERNAMES = ['admin.linkod'];

  const DEFAULT_PATIENTS = [
    {
      id: 'p-seed-1',
      patientCode: 'PAT-001',
      username: 'user.linkod',
      password: 'linkod123',
      name: 'Resident LINKod',
      age: '',
      address: 'Barangay 386, Quiapo, Manila',
      archived: false,
      createdAt: '2026-01-15T08:00:00.000Z',
      details: {
        contactNumber: '0917 386 0001'
      },
      prescriptions: [],
      schedule: []
    }
  ];

  const DEFAULT_STAFF = [
    {
      id: 's-seed-1',
      staffCode: 'STF-001',
      name: 'Staff LINKod',
      username: 'staff.linkod',
      password: 'linkodstaff123',
      position: 'Barangay Health Worker',
      contactNumber: '0917 386 0002',
      email: 'staff.linkod@brgy386.local',
      photo: null,
      active: true,
      createdAt: '2026-01-15T08:00:00.000Z'
    }
  ];

  const DEFAULT_EVENTS = [];

  const memoryFallback = {
    patients: clone(DEFAULT_PATIENTS),
    staff: clone(DEFAULT_STAFF),
    events: clone(DEFAULT_EVENTS),
    requests: [],
    activities: [],
    notifications: []
  };

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function genId(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function readStore(name, defaultValue) {
    try {
      const raw = localStorage.getItem(KEYS[name]);
      if (raw === null) {
        const seeded = clone(defaultValue);
        writeStore(name, seeded);
        return seeded;
      }
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : clone(defaultValue);
    } catch (e) {
      return clone(memoryFallback[name]);
    }
  }

  function writeStore(name, value) {
    const data = clone(value);
    memoryFallback[name] = data;
    try {
      localStorage.setItem(KEYS[name], JSON.stringify(data));
      return { ok: true };
    } catch (e) {
      return { ok: false, quotaExceeded: true, error: 'Browser temporary storage limit reached.' };
    }
  }

  function getCurrentActor() {
    try {
      const raw = sessionStorage.getItem('kalinga_session');
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function getLocalDateISO(dateObj = new Date()) {
    return `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dateObj.getDate()).padStart(2, '0')}`;
  }

  function formatLocalTime(dateObj = new Date()) {
    return dateObj.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
  }

  function nextCode(prefix, list, field) {
    let maxNum = 0;
    list.forEach((item) => {
      const code = item[field] || '';
      const m = String(code).match(/\d+$/);
      if (m) maxNum = Math.max(maxNum, Number(m[0]));
    });
    return `${prefix}-${String(maxNum + 1).padStart(3, '0')}`;
  }

  function calcAge(birthdate) {
    if (!birthdate || typeof birthdate !== 'string') return null;
    const parts = birthdate.split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
    const [y, m, d] = parts;
    const today = new Date();
    let age = today.getFullYear() - y;
    if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age -= 1;
    return age >= 0 ? age : null;
  }

  const ValidationHelpers = {
    isValidUsername(username) {
      return /^[A-Za-z0-9._-]{3,32}$/.test((username || '').trim());
    },
    isValidPhone(phone) {
      const clean = (phone || '').trim();
      if (!clean) return true;
      if (!/^[0-9+\-\s().]+$/.test(clean)) return false;
      const digits = clean.replace(/\D/g, '');
      return digits.length >= 7 && digits.length <= 15;
    },
    isValidEmail(email) {
      const clean = (email || '').trim();
      if (!clean) return true;
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
    },
    getLocalTodayISO() {
      return getLocalDateISO(new Date());
    },
    isValidBirthdate(dateStr) {
      if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
      return dateStr >= '1900-01-01' && dateStr <= this.getLocalTodayISO();
    }
  };

  function isUsernameTaken(username, excludeType, excludeId) {
    const lower = (username || '').trim().toLowerCase();
    if (!lower) return false;
    if (RESERVED_USERNAMES.some((r) => r.toLowerCase() === lower)) return true;
    const patients = readStore('patients', DEFAULT_PATIENTS);
    if (patients.some((p) => (p.username || '').toLowerCase() === lower && !(excludeType === 'patient' && p.id === excludeId))) {
      return true;
    }
    const staff = readStore('staff', DEFAULT_STAFF);
    if (staff.some((s) => (s.username || '').toLowerCase() === lower && !(excludeType === 'staff' && s.id === excludeId))) {
      return true;
    }
    return false;
  }

  /* ========================================================================
     1. Activity Log Service (Read-only audit trail driven by real actions)
     ======================================================================== */
  const ActivityLogService = {
    getAll() {
      const list = readStore('activities', []);
      return list.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
    },

    getByRole(role) {
      return this.getAll().filter((a) => a.userRole === role);
    },

    getByUser(username) {
      if (!username) return [];
      const lower = username.toLowerCase();
      return this.getAll().filter((a) => (a.userUsername || '').toLowerCase() === lower);
    },

    getByRecordId(recordId) {
      if (!recordId) return [];
      return this.getAll().filter((a) => a.relatedRecordId === recordId);
    },

    getById(id) {
      return this.getAll().find((a) => a.id === id) || null;
    },

    record({
      actor,
      activity,
      activityType = 'update',
      module = 'System',
      description = '',
      previousValue = null,
      updatedValue = null,
      relatedRecordId = null,
      relatedRecordLabel = null,
      status = 'Completed'
    }) {
      const resolvedActor = actor || getCurrentActor() || { name: 'System', username: 'system', role: 'system' };
      const now = new Date();
      const activities = readStore('activities', []);
      const entry = {
        id: genId('act'),
        logCode: nextCode('LOG', activities, 'logCode'),
        userName: resolvedActor.name || resolvedActor.username || 'System',
        userUsername: resolvedActor.username || 'system',
        userRole: resolvedActor.role || 'system',
        activity: activity || 'Action Performed',
        activityType,
        module,
        description,
        date: getLocalDateISO(now),
        time: formatLocalTime(now),
        timestamp: now.toISOString(),
        previousValue: previousValue !== undefined && previousValue !== null && previousValue !== '' ? String(previousValue) : null,
        updatedValue: updatedValue !== undefined && updatedValue !== null && updatedValue !== '' ? String(updatedValue) : null,
        relatedRecordId: relatedRecordId || null,
        relatedRecordLabel: relatedRecordLabel || null,
        status: status || 'Completed'
      };
      activities.unshift(entry);
      if (activities.length > 500) activities.length = 500;
      writeStore('activities', activities);
      emitDataChange('activities', entry);
      return clone(entry);
    }
  };

  // One-time cleanup of previously stored localStorage activity logs only (preserves patients, staff, events, requests)
  try {
    if (typeof localStorage !== 'undefined' && !localStorage.getItem('kalinga_proto_v1_logs_cleared_once')) {
      writeStore('activities', []);
      localStorage.setItem('kalinga_proto_v1_logs_cleared_once', '1');
    }
  } catch (e) {
    /* ignore */
  }

  /* ========================================================================
     2. Notification Service (Action-driven alerts for Admin & Staff)
     ======================================================================== */
  const NotificationService = {
    getAll() {
      const list = readStore('notifications', []);
      return list.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
    },

    getForUser(role, username) {
      return this.getAll().filter((n) => {
        if (n.targetRole !== role) return false;
        if (n.targetUsername && username) {
          return n.targetUsername.toLowerCase() === username.toLowerCase();
        }
        return !n.targetUsername;
      });
    },

    getUnreadCount(role, username) {
      return this.getForUser(role, username).filter((n) => !n.read).length;
    },

    notify({
      targetRole,
      targetUsername = null,
      title,
      description,
      relatedRequestId = null,
      relatedView = null,
      category = 'info'
    }) {
      const now = new Date();
      const list = readStore('notifications', []);
      const item = {
        id: genId('notif'),
        targetRole,
        targetUsername,
        title,
        description,
        relatedRequestId,
        relatedView,
        category,
        date: getLocalDateISO(now),
        time: formatLocalTime(now),
        timestamp: now.toISOString(),
        read: false
      };
      list.unshift(item);
      if (list.length > 200) list.length = 200;
      writeStore('notifications', list);
      emitDataChange('notifications', item);
      return clone(item);
    },

    markAsRead(id) {
      const list = readStore('notifications', []);
      const item = list.find((n) => n.id === id);
      if (!item) return;
      item.read = true;
      writeStore('notifications', list);
      emitDataChange('notifications', item);
    },

    markAllAsRead(role, username) {
      const list = readStore('notifications', []);
      let changed = false;
      list.forEach((n) => {
        if (n.targetRole === role && (!n.targetUsername || (username && n.targetUsername.toLowerCase() === username.toLowerCase()))) {
          if (!n.read) {
            n.read = true;
            changed = true;
          }
        }
      });
      if (changed) {
        writeStore('notifications', list);
        emitDataChange('notifications', null);
      }
    }
  };

  /* ========================================================================
     3. Patient Management Service
     ======================================================================== */
  const PatientService = {
    getAll() {
      return readStore('patients', DEFAULT_PATIENTS);
    },

    getActive() {
      return this.getAll().filter((p) => !p.archived);
    },

    getById(id) {
      return this.getAll().find((p) => p.id === id) || null;
    },

    getByUsername(username) {
      if (!username) return null;
      return this.getAll().find((p) => (p.username || '').toLowerCase() === username.toLowerCase()) || null;
    },

    recordLogin(id) {
      const patients = this.getAll();
      const patient = patients.find((p) => p.id === id);
      if (!patient) return;
      patient.lastLogin = new Date().toISOString();
      writeStore('patients', patients);
    },

    acceptPrivacy(id) {
      const patients = this.getAll();
      const patient = patients.find((p) => p.id === id);
      if (!patient) return { ok: false, error: 'Resident not found.' };
      patient.privacyAccepted = true;
      patient.privacyAcceptedAt = new Date().toISOString();
      writeStore('patients', patients);
      return { ok: true };
    },

    create({ username, password, name, age, address }, actor) {
      const patients = this.getAll();
      const cleanUsername = (username || '').trim();
      const cleanName = (name || '').trim();
      if (!cleanUsername || !password || !cleanName) {
        return { ok: false, error: 'Name, username, and password are required.' };
      }
      if (isUsernameTaken(cleanUsername)) {
        return { ok: false, error: 'That username is already taken.' };
      }
      const patient = {
        id: genId('p'),
        patientCode: nextCode('PAT', patients, 'patientCode'),
        username: cleanUsername,
        password,
        name: cleanName,
        age: age || '',
        address: (address || '').trim(),
        archived: false,
        createdAt: new Date().toISOString(),
        details: {},
        prescriptions: [],
        schedule: []
      };
      patients.push(patient);
      writeStore('patients', patients);

      ActivityLogService.record({
        actor,
        activity: 'Created Resident Record',
        activityType: 'create',
        module: 'Residents',
        description: `Registered resident account for ${patient.name} (@${patient.username}).`,
        updatedValue: `${patient.name} (@${patient.username})`,
        relatedRecordId: patient.id,
        relatedRecordLabel: `${patient.name} (${patient.patientCode})`
      });

      emitDataChange('patients', patient);
      return { ok: true, patient: clone(patient) };
    },

    updateProfile(id, { username, name, age, address, password }, actor, options = {}) {
      const patients = this.getAll();
      const patient = patients.find((p) => p.id === id);
      if (!patient) return { ok: false, error: 'Resident not found.' };

      const prevSummary = `${patient.name} (@${patient.username}) · ${patient.address || 'No address'}`;
      const cleanUsername = (username || '').trim();
      if (cleanUsername && cleanUsername.toLowerCase() !== (patient.username || '').toLowerCase()) {
        if (isUsernameTaken(cleanUsername, 'patient', id)) {
          return { ok: false, error: 'That username is already taken.' };
        }
        patient.username = cleanUsername;
      } else if (cleanUsername) {
        patient.username = cleanUsername;
      }
      if (name && name.trim()) patient.name = name.trim();
      if (age !== undefined) patient.age = age;
      if (address !== undefined) patient.address = String(address).trim();
      if (password) patient.password = password;
      patient.updatedAt = new Date().toISOString();

      writeStore('patients', patients);

      if (!options.silentLog) {
        const nextSummary = `${patient.name} (@${patient.username}) · ${patient.address || 'No address'}`;
        ActivityLogService.record({
          actor,
          activity: 'Updated Resident Profile',
          activityType: 'update',
          module: 'Residents',
          description: `Updated profile information for ${patient.name}.`,
          previousValue: prevSummary,
          updatedValue: nextSummary,
          relatedRecordId: patient.id,
          relatedRecordLabel: `${patient.name} (${patient.patientCode || patient.id})`
        });
      }

      emitDataChange('patients', patient);
      return { ok: true, patient: clone(patient) };
    },

    updateDetails(id, details, actor, options = {}) {
      const patients = this.getAll();
      const patient = patients.find((p) => p.id === id);
      if (!patient) return { ok: false, error: 'Resident not found.' };

      const prevDetails = clone(patient.details || {});
      const { address, ...rest } = details;
      if (address !== undefined) patient.address = address;
      patient.details = { ...(patient.details || {}), ...rest };
      if (rest.birthdate) {
        const computedAge = calcAge(rest.birthdate);
        if (computedAge !== null && computedAge >= 0) {
          patient.age = computedAge;
        }
      }
      patient.updatedAt = new Date().toISOString();
      writeStore('patients', patients);

      if (!options.silentLog) {
        ActivityLogService.record({
          actor,
          activity: 'Updated Resident Medical Details',
          activityType: 'update',
          module: 'Residents',
          description: `Updated personal/medical details for ${patient.name || patient.username}.`,
          previousValue: prevDetails.contactNumber ? `Contact: ${prevDetails.contactNumber}` : null,
          updatedValue: patient.details.contactNumber ? `Contact: ${patient.details.contactNumber}` : null,
          relatedRecordId: patient.id,
          relatedRecordLabel: `${patient.name || patient.username} (${patient.patientCode || patient.id})`
        });
      }

      emitDataChange('patients', patient);
      return { ok: true, patient: clone(patient) };
    },

    // Internal/approval-only status toggle (Patient status changes go through RequestService)
    _setArchivedDirect(id, archived) {
      const patients = this.getAll();
      const patient = patients.find((p) => p.id === id);
      if (!patient) return { ok: false, error: 'Resident not found.' };
      patient.archived = !!archived;
      patient.updatedAt = new Date().toISOString();
      writeStore('patients', patients);
      emitDataChange('patients', patient);
      return { ok: true, patient: clone(patient) };
    },

    // Admin direct status toggle (no request workflow needed for Admin)
    setArchivedByAdmin(id, archived, actor) {
      const existing = this.getById(id);
      if (!existing) return { ok: false, error: 'Resident not found.' };
      const prevStatus = existing.archived ? 'Inactive' : 'Active';
      const nextStatus = archived ? 'Inactive' : 'Active';
      const res = this._setArchivedDirect(id, archived);
      if (!res.ok) return res;

      ActivityLogService.record({
        actor,
        activity: archived ? 'Deactivated Resident Account' : 'Activated Resident Account',
        activityType: 'status_change',
        module: 'Residents',
        description: `${archived ? 'Deactivated' : 'Activated'} resident account for ${existing.name || existing.username}.`,
        previousValue: prevStatus,
        updatedValue: nextStatus,
        relatedRecordId: existing.id,
        relatedRecordLabel: `${existing.name || existing.username} (${existing.patientCode || existing.id})`
      });

      return res;
    },

    // Kept for backwards compatibility
    setArchived(id, archived) {
      return this._setArchivedDirect(id, archived);
    },

    remove(id) {
      const patients = this.getAll().filter((p) => p.id !== id);
      writeStore('patients', patients);
      emitDataChange('patients', null);
      return { ok: true };
    },

    requestPrescription(patientId, medicine, notes) {
      const patients = this.getAll();
      const patient = patients.find((p) => p.id === patientId);
      if (!patient) return { ok: false, error: 'Resident not found.' };
      patient.prescriptions.push({
        id: genId('rx'),
        medicine,
        notes: notes || '',
        status: 'requested',
        dateRequested: new Date().toISOString(),
        dateFulfilled: null
      });
      writeStore('patients', patients);
      return { ok: true };
    },

    addPrescription(patientId, medicine, notes) {
      const patients = this.getAll();
      const patient = patients.find((p) => p.id === patientId);
      if (!patient) return { ok: false, error: 'Resident not found.' };
      patient.prescriptions.push({
        id: genId('rx'),
        medicine,
        notes: notes || '',
        status: 'fulfilled',
        dateRequested: new Date().toISOString(),
        dateFulfilled: new Date().toISOString()
      });
      writeStore('patients', patients);
      return { ok: true };
    },

    createPrescription(patientId, details, actor) {
      return PrescriptionService.create(patientId, details, actor);
    },

    fulfillPrescription(patientId, prescriptionId) {
      const patients = this.getAll();
      const patient = patients.find((p) => p.id === patientId);
      if (!patient) return { ok: false, error: 'Resident not found.' };
      const rx = patient.prescriptions.find((r) => r.id === prescriptionId);
      if (!rx) return { ok: false, error: 'Prescription not found.' };
      rx.status = 'fulfilled';
      rx.dateFulfilled = new Date().toISOString();
      writeStore('patients', patients);
      return { ok: true };
    },

    deletePrescription(patientId, prescriptionId) {
      const patients = this.getAll();
      const patient = patients.find((p) => p.id === patientId);
      if (!patient) return { ok: false, error: 'Resident not found.' };
      patient.prescriptions = patient.prescriptions.filter((r) => r.id !== prescriptionId);
      writeStore('patients', patients);
      return { ok: true };
    },

    requestAppointment(patientId, date, time, reason) {
      const patients = this.getAll();
      const patient = patients.find((p) => p.id === patientId);
      if (!patient) return { ok: false, error: 'Resident not found.' };
      patient.schedule.push({
        id: genId('sch'),
        date,
        time,
        reason: reason || '',
        status: 'requested'
      });
      writeStore('patients', patients);
      return { ok: true };
    },

    addAppointment(patientId, date, time, reason) {
      const patients = this.getAll();
      const patient = patients.find((p) => p.id === patientId);
      if (!patient) return { ok: false, error: 'Resident not found.' };
      patient.schedule.push({
        id: genId('sch'),
        date,
        time,
        reason: reason || '',
        status: 'confirmed'
      });
      writeStore('patients', patients);
      return { ok: true };
    },

    confirmAppointment(patientId, scheduleId) {
      const patients = this.getAll();
      const patient = patients.find((p) => p.id === patientId);
      if (!patient) return { ok: false, error: 'Resident not found.' };
      const appt = patient.schedule.find((s) => s.id === scheduleId);
      if (!appt) return { ok: false, error: 'Appointment not found.' };
      appt.status = 'confirmed';
      writeStore('patients', patients);
      return { ok: true };
    },

    cancelAppointment(scheduleId) {
      const patients = this.getAll();
      for (const patient of patients) {
        const idx = patient.schedule.findIndex((s) => s.id === scheduleId);
        if (idx !== -1) {
          patient.schedule.splice(idx, 1);
          writeStore('patients', patients);
          return { ok: true };
        }
      }
      return { ok: false, error: 'Appointment not found.' };
    },

    getAllPrescriptions() {
      return this.getAll().flatMap((p) =>
        (p.prescriptions || []).map((rx) => ({
          ...rx,
          patientId: p.id,
          patientCode: p.patientCode || p.id,
          patientName: p.name || p.username,
          patientUsername: p.username
        }))
      );
    },

    getAllSchedule() {
      return this.getAll().flatMap((p) =>
        (p.schedule || []).map((s) => ({
          ...s,
          patientId: p.id,
          patientName: p.name || p.username
        }))
      );
    }
  };

  /* ========================================================================
     4. Prescription Management Service
     ======================================================================== */
  const PrescriptionService = {
    getAll() {
      return PatientService.getAllPrescriptions();
    },

    getById(prescriptionId) {
      return this.getAll().find((rx) => rx.id === prescriptionId) || null;
    },

    create(patientId, details, actor) {
      const patients = PatientService.getAll();
      const patient = patients.find((p) => p.id === patientId);
      if (!patient) return { ok: false, error: 'Resident not found.' };
      if (!details.medicines || details.medicines.length === 0) {
        return { ok: false, error: 'Add at least one medicine.' };
      }
      if (!details.photo) {
        return { ok: false, error: 'A photo of the signed prescription is required.' };
      }
      const rx = {
        id: genId('rx'),
        rxCode: `RX-${Date.now().toString(36).toUpperCase().slice(-5)}`,
        dateGiven: details.dateGiven,
        doctorName: details.doctorName,
        eventId: details.eventId || null,
        eventName: details.eventName || '',
        photo: details.photo || null,
        photoMeta: details.photoMeta || null,
        medicines: details.medicines,
        createdAt: new Date().toISOString(),
        createdBy: (actor || getCurrentActor())?.name || 'Health Staff'
      };
      patient.prescriptions.push(rx);
      const saved = writeStore('patients', patients);
      if (!saved.ok) {
        return {
          ok: false,
          error: 'Could not save prescription in temporary browser storage (image may be too large). Try a smaller image.'
        };
      }

      const medSummary = details.medicines.map((m) => m.name).join(', ');
      ActivityLogService.record({
        actor,
        activity: rx.photo ? 'Created Prescription with Image Upload' : 'Created Prescription',
        activityType: 'prescription',
        module: 'Prescriptions',
        description: `Issued prescription (${medSummary}) for ${patient.name || patient.username}${rx.photo ? ' with attached prescription image' : ''}.`,
        updatedValue: `${medSummary}${rx.photoMeta ? ` [Image: ${rx.photoMeta.name}]` : ''}`,
        relatedRecordId: rx.id,
        relatedRecordLabel: `${patient.name || patient.username} (${rx.rxCode})`
      });

      emitDataChange('prescriptions', rx);
      return { ok: true, prescription: clone(rx) };
    }
  };

  /* ========================================================================
     5. Staff Management Service
     ======================================================================== */
  const StaffService = {
    getAll() {
      return readStore('staff', DEFAULT_STAFF);
    },

    getById(id) {
      return this.getAll().find((s) => s.id === id) || null;
    },

    getByUsername(username) {
      if (!username) return null;
      return this.getAll().find((s) => (s.username || '').toLowerCase() === username.toLowerCase()) || null;
    },

    create({ name, username, password, position, contactNumber, email, photo }, actor) {
      const staffList = this.getAll();
      const cleanName = (name || '').trim();
      const cleanUsername = (username || '').trim();
      if (!cleanName || !cleanUsername || !password) {
        return { ok: false, error: 'Name, username, and password are required.' };
      }
      if (!ValidationHelpers.isValidUsername(cleanUsername)) {
        return { ok: false, error: 'Username must be 3–32 characters using only letters, numbers, dots, underscores, or hyphens.' };
      }
      if (password.length < 6) {
        return { ok: false, error: 'Password must be at least 6 characters long.' };
      }
      if (contactNumber && !ValidationHelpers.isValidPhone(contactNumber)) {
        return { ok: false, error: 'Please enter a valid contact number (7–15 digits).' };
      }
      if (email && !ValidationHelpers.isValidEmail(email)) {
        return { ok: false, error: 'Please enter a valid email address.' };
      }
      if (isUsernameTaken(cleanUsername)) {
        return { ok: false, error: 'That username is already taken.' };
      }

      const staff = {
        id: genId('s'),
        staffCode: nextCode('STF', staffList, 'staffCode'),
        name: cleanName,
        username: cleanUsername,
        password,
        position: (position || '').trim() || 'Barangay Health Worker',
        contactNumber: (contactNumber || '').trim(),
        email: (email || '').trim(),
        photo: photo || null,
        active: true,
        createdAt: new Date().toISOString()
      };
      staffList.push(staff);
      writeStore('staff', staffList);

      ActivityLogService.record({
        actor,
        activity: 'Created Staff Account',
        activityType: 'create',
        module: 'Staff',
        description: `Created staff account for ${staff.name} (@${staff.username}) as ${staff.position}.`,
        updatedValue: `Active · ${staff.position}`,
        relatedRecordId: staff.id,
        relatedRecordLabel: `${staff.name} (${staff.staffCode})`
      });

      emitDataChange('staff', staff);
      return { ok: true, staff: clone(staff) };
    },

    _setActiveDirect(id, active) {
      const staffList = this.getAll();
      const staff = staffList.find((s) => s.id === id);
      if (!staff) return { ok: false, error: 'Staff account not found.' };
      staff.active = !!active;
      staff.updatedAt = new Date().toISOString();
      writeStore('staff', staffList);
      emitDataChange('staff', staff);
      return { ok: true, staff: clone(staff) };
    },

    setActive(id, active, actor) {
      const existing = this.getById(id);
      if (!existing) return { ok: false, error: 'Staff account not found.' };
      const prevStatus = existing.active ? 'Active' : 'Inactive';
      const nextStatus = active ? 'Active' : 'Inactive';
      const res = this._setActiveDirect(id, active);
      if (!res.ok) return res;

      ActivityLogService.record({
        actor,
        activity: active ? 'Activated Staff Account' : 'Deactivated Staff Account',
        activityType: 'status_change',
        module: 'Staff',
        description: `${active ? 'Activated' : 'Deactivated'} staff account for ${existing.name} (@${existing.username}).`,
        previousValue: prevStatus,
        updatedValue: nextStatus,
        relatedRecordId: existing.id,
        relatedRecordLabel: `${existing.name} (${existing.staffCode || existing.id})`
      });

      NotificationService.notify({
        targetRole: 'staff',
        targetUsername: existing.username,
        title: active ? 'Account Activated' : 'Account Deactivated',
        description: active
          ? 'Your staff account has been activated by the Administrator. Full access restored.'
          : 'Your staff account has been set to Inactive by the Administrator. Protected sections are restricted.',
        relatedView: 'requests',
        category: active ? 'approved' : 'rejected'
      });

      return res;
    },

    updateProfile(id, { name, username, password, position, contactNumber, email, photo }, actor) {
      const staffList = this.getAll();
      const staff = staffList.find((s) => s.id === id);
      if (!staff) return { ok: false, error: 'Staff account not found.' };

      const cleanName = (name || '').trim();
      const cleanUsername = (username || '').trim();
      if (!cleanName || !cleanUsername) {
        return { ok: false, error: 'Name and username are required.' };
      }
      if (!ValidationHelpers.isValidUsername(cleanUsername)) {
        return { ok: false, error: 'Username must be 3–32 characters using only letters, numbers, dots, underscores, or hyphens.' };
      }
      if (password && password.length < 6) {
        return { ok: false, error: 'Password must be at least 6 characters long.' };
      }
      if (contactNumber && !ValidationHelpers.isValidPhone(contactNumber)) {
        return { ok: false, error: 'Please enter a valid contact number (7–15 digits).' };
      }
      if (email && !ValidationHelpers.isValidEmail(email)) {
        return { ok: false, error: 'Please enter a valid email address.' };
      }
      if (cleanUsername.toLowerCase() !== (staff.username || '').toLowerCase() && isUsernameTaken(cleanUsername, 'staff', id)) {
        return { ok: false, error: 'That username is already taken.' };
      }

      const prevSummary = `${staff.name} (@${staff.username}) · ${staff.position || 'Health Worker'}`;
      staff.name = cleanName;
      staff.username = cleanUsername;
      if (password) staff.password = password;
      staff.position = (position || '').trim() || 'Barangay Health Worker';
      staff.contactNumber = (contactNumber || '').trim();
      staff.email = (email || '').trim();
      if (photo !== undefined) staff.photo = photo;
      staff.updatedAt = new Date().toISOString();

      writeStore('staff', staffList);

      const nextSummary = `${staff.name} (@${staff.username}) · ${staff.position}`;
      ActivityLogService.record({
        actor,
        activity: 'Updated Staff Account',
        activityType: 'update',
        module: 'Staff',
        description: `Updated staff account details for ${staff.name} (@${staff.username}).`,
        previousValue: prevSummary,
        updatedValue: nextSummary,
        relatedRecordId: staff.id,
        relatedRecordLabel: `${staff.name} (${staff.staffCode || staff.id})`
      });

      emitDataChange('staff', staff);
      return { ok: true, staff: clone(staff) };
    }
  };

  /* ========================================================================
     6. Event Management Service
     ======================================================================== */
  const EventService = {
    getAll() {
      return readStore('events', DEFAULT_EVENTS).sort((a, b) =>
        `${a.date || ''}${a.startTime || ''}`.localeCompare(`${b.date || ''}${b.startTime || ''}`));
    },

    getUpcoming(today) {
      return this.getAll().filter((ev) => ev.date >= today);
    },

    getById(id) {
      return this.getAll().find((ev) => ev.id === id) || null;
    },

    create(details, actor) {
      if (!details.title || !details.date || !details.startTime || !details.location) {
        return { ok: false, error: 'Title, date, start time, and location are required.' };
      }
      if (details.endTime && details.endTime <= details.startTime) {
        return { ok: false, error: 'End time must be after the start time.' };
      }
      const events = readStore('events', DEFAULT_EVENTS);
      const ev = {
        id: genId('ev'),
        eventCode: nextCode('EVT', events, 'eventCode'),
        title: details.title,
        date: details.date,
        startTime: details.startTime,
        endTime: details.endTime || null,
        location: details.location,
        audience: details.audience || '',
        notes: details.notes || '',
        createdBy: (actor || getCurrentActor())?.name || 'Health Staff',
        createdAt: new Date().toISOString()
      };
      events.push(ev);
      writeStore('events', events);

      ActivityLogService.record({
        actor,
        activity: 'Created Health Event',
        activityType: 'create',
        module: 'Events',
        description: `Posted barangay health event "${ev.title}" on ${ev.date} at ${ev.location}.`,
        updatedValue: `${ev.title} (${ev.date})`,
        relatedRecordId: ev.id,
        relatedRecordLabel: `${ev.title} (${ev.eventCode})`
      });

      emitDataChange('events', ev);
      return { ok: true, event: clone(ev) };
    },

    _updateDirect(id, updates) {
      const events = readStore('events', DEFAULT_EVENTS);
      const ev = events.find((item) => item.id === id);
      if (!ev) return { ok: false, error: 'Event not found.' };
      Object.assign(ev, updates, { updatedAt: new Date().toISOString() });
      writeStore('events', events);
      emitDataChange('events', ev);
      return { ok: true, event: clone(ev) };
    },

    _removeDirect(id) {
      const events = readStore('events', DEFAULT_EVENTS);
      const exists = events.some((ev) => ev.id === id);
      if (!exists) return { ok: false, error: 'Event not found.' };
      writeStore('events', events.filter((ev) => ev.id !== id));
      emitDataChange('events', null);
      return { ok: true };
    },

    updateByAdmin(id, details, actor) {
      const existing = this.getById(id);
      if (!existing) return { ok: false, error: 'Event not found.' };
      if (!details.title || !details.date || !details.startTime || !details.location) {
        return { ok: false, error: 'Title, date, start time, and location are required.' };
      }
      if (details.endTime && details.endTime <= details.startTime) {
        return { ok: false, error: 'End time must be after the start time.' };
      }
      const prevSummary = `${existing.title} (${existing.date} ${existing.startTime})`;
      const res = this._updateDirect(id, {
        title: details.title.trim(),
        date: details.date,
        startTime: details.startTime,
        endTime: details.endTime || null,
        location: details.location.trim(),
        audience: (details.audience || '').trim(),
        notes: (details.notes || '').trim()
      });
      if (!res.ok) return res;

      const nextSummary = `${res.event.title} (${res.event.date} ${res.event.startTime})`;
      ActivityLogService.record({
        actor,
        activity: 'Updated Health Event',
        activityType: 'update',
        module: 'Events',
        description: `Updated event "${res.event.title}" (${res.event.date}).`,
        previousValue: prevSummary,
        updatedValue: nextSummary,
        relatedRecordId: existing.id,
        relatedRecordLabel: `${res.event.title} (${existing.eventCode || existing.id})`
      });

      return res;
    },

    removeByAdmin(id, actor) {
      const existing = this.getById(id);
      if (!existing) return { ok: false, error: 'Event not found.' };
      const res = this._removeDirect(id);
      if (!res.ok) return res;

      ActivityLogService.record({
        actor,
        activity: 'Deleted Health Event',
        activityType: 'status_change',
        module: 'Events',
        description: `Directly deleted event "${existing.title}" (${existing.date}).`,
        previousValue: `${existing.title} (${existing.date})`,
        updatedValue: 'Deleted by Admin',
        relatedRecordId: existing.id,
        relatedRecordLabel: `${existing.title} (${existing.eventCode || existing.id})`
      });

      return res;
    }
  };

  /* ========================================================================
     7. Request Management Service (Centralized Approvals)
     ======================================================================== */
  const REQUEST_TYPE_LABELS = {
    event_deletion: 'Event Deletion',
    patient_status: 'Resident Account Status',
    staff_status: 'Staff Account Status',
    edit_request: 'Edit Request'
  };

  function summarizeFields(obj) {
    if (!obj || typeof obj !== 'object') return '';
    return Object.entries(obj)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`)
      .join(' | ');
  }

  const RequestService = {
    TYPE_LABELS: REQUEST_TYPE_LABELS,

    getAll() {
      const list = readStore('requests', []);
      return list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    },

    getById(id) {
      return this.getAll().find((r) => r.id === id) || null;
    },

    getByRequester(username) {
      if (!username) return [];
      const lower = username.toLowerCase();
      return this.getAll().filter((r) => (r.requestedByUsername || '').toLowerCase() === lower);
    },

    getForRecord(targetType, targetId) {
      return this.getAll().filter((r) => r.targetType === targetType && r.targetId === targetId);
    },

    getPendingCount() {
      return this.getAll().filter((r) => r.status === 'pending').length;
    },

    hasPendingFor(type, targetId) {
      return this.getAll().some((r) => r.type === type && r.targetId === targetId && r.status === 'pending');
    },

    getPendingForRecord(type, targetId) {
      return this.getAll().find((r) => r.type === type && r.targetId === targetId && r.status === 'pending') || null;
    },

    submitEventDeletion({ eventId, reason, explanation = '', actor }) {
      const resolvedActor = actor || getCurrentActor();
      const ev = EventService.getById(eventId);
      if (!ev) return { ok: false, error: 'Event not found.' };
      if (!reason) return { ok: false, error: 'Please select a deletion reason.' };
      if (reason === 'Other' && !explanation.trim()) {
        return { ok: false, error: 'Please provide an explanation when selecting Other.' };
      }
      if (this.hasPendingFor('event_deletion', eventId)) {
        return { ok: false, error: 'A deletion request for this event is already pending Admin review.' };
      }

      const requests = readStore('requests', []);
      const req = {
        id: genId('req'),
        requestCode: nextCode('REQ', requests, 'requestCode'),
        type: 'event_deletion',
        typeLabel: REQUEST_TYPE_LABELS.event_deletion,
        targetType: 'event',
        targetId: ev.id,
        targetLabel: ev.title,
        requestedAction: 'delete',
        requestedByName: resolvedActor?.name || resolvedActor?.username || 'Staff',
        requestedByUsername: resolvedActor?.username || 'staff',
        requestedByRole: resolvedActor?.role || 'staff',
        reason,
        explanation: explanation.trim(),
        originalData: clone(ev),
        proposedData: null,
        status: 'pending',
        adminRemarks: '',
        createdAt: new Date().toISOString(),
        reviewedAt: null,
        reviewedBy: null
      };
      requests.unshift(req);
      writeStore('requests', requests);

      ActivityLogService.record({
        actor: resolvedActor,
        activity: 'Submitted Event Deletion Request',
        activityType: 'request',
        module: 'Events',
        description: `Requested deletion of event "${ev.title}" (${ev.date}). Reason: ${reason}.`,
        previousValue: `Active Event (${ev.title})`,
        updatedValue: 'Pending Deletion Approval',
        relatedRecordId: ev.id,
        relatedRecordLabel: `${ev.title} (${req.requestCode})`,
        status: 'Pending'
      });

      NotificationService.notify({
        targetRole: 'admin',
        title: 'New Event Deletion Request',
        description: `${req.requestedByName} requested to delete "${ev.title}" (${reason}).`,
        relatedRequestId: req.id,
        relatedView: 'requests',
        category: 'request'
      });

      emitDataChange('requests', req);
      return { ok: true, request: clone(req) };
    },

    submitPatientStatus({ patientId, requestedAction, reason, explanation = '', actor }) {
      const resolvedActor = actor || getCurrentActor();
      const patient = PatientService.getById(patientId);
      if (!patient) return { ok: false, error: 'Resident record not found.' };
      if (!requestedAction || !['activate', 'deactivate'].includes(requestedAction)) {
        return { ok: false, error: 'Please select Activate or Deactivate.' };
      }
      if (requestedAction === 'deactivate' && patient.archived) {
        return { ok: false, error: 'This resident account is already deactivated.' };
      }
      if (requestedAction === 'activate' && !patient.archived) {
        return { ok: false, error: 'This resident account is already active.' };
      }
      if (!reason) return { ok: false, error: 'Please select a reason for this status change.' };
      if (reason === 'Other' && !explanation.trim()) {
        return { ok: false, error: 'Please provide an explanation when selecting Other.' };
      }
      if (this.hasPendingFor('patient_status', patientId)) {
        return { ok: false, error: 'A status change request for this resident is already pending Admin review.' };
      }

      const currentStatus = patient.archived ? 'Deactivated' : 'Active';
      const targetStatus = requestedAction === 'deactivate' ? 'Deactivated' : 'Active';
      const requests = readStore('requests', []);
      const req = {
        id: genId('req'),
        requestCode: nextCode('REQ', requests, 'requestCode'),
        type: 'patient_status',
        typeLabel: REQUEST_TYPE_LABELS.patient_status,
        targetType: 'patient',
        targetId: patient.id,
        targetLabel: `${patient.name || patient.username} (${patient.patientCode || patient.id})`,
        requestedAction,
        currentStatus,
        requestedStatus: targetStatus,
        requestedByName: resolvedActor?.name || resolvedActor?.username || 'User',
        requestedByUsername: resolvedActor?.username || 'user',
        requestedByRole: resolvedActor?.role || 'staff',
        reason,
        explanation: explanation.trim(),
        originalData: {
          name: patient.name,
          username: patient.username,
          patientCode: patient.patientCode || patient.id,
          status: currentStatus
        },
        proposedData: { status: targetStatus },
        status: 'pending',
        adminRemarks: '',
        createdAt: new Date().toISOString(),
        reviewedAt: null,
        reviewedBy: null
      };
      requests.unshift(req);
      writeStore('requests', requests);

      ActivityLogService.record({
        actor: resolvedActor,
        activity: `Requested Resident ${requestedAction === 'activate' ? 'Activation' : 'Deactivation'}`,
        activityType: 'request',
        module: 'Residents',
        description: `Submitted request to ${requestedAction} resident ${patient.name || patient.username}. Reason: ${reason}.`,
        previousValue: currentStatus,
        updatedValue: `Pending -> ${targetStatus}`,
        relatedRecordId: patient.id,
        relatedRecordLabel: `${patient.name || patient.username} (${req.requestCode})`,
        status: 'Pending'
      });

      NotificationService.notify({
        targetRole: 'admin',
        title: 'New Resident Account Status Request',
        description: `${req.requestedByName} requested to ${requestedAction} ${patient.name || patient.username}.`,
        relatedRequestId: req.id,
        relatedView: 'requests',
        category: 'request'
      });

      emitDataChange('requests', req);
      return { ok: true, request: clone(req) };
    },

    submitStaffStatus({ staffId, requestedAction, reason, explanation = '', actor }) {
      const resolvedActor = actor || getCurrentActor();
      const staff = StaffService.getById(staffId);
      if (!staff) return { ok: false, error: 'Staff account not found.' };
      if (!requestedAction || !['activate', 'deactivate'].includes(requestedAction)) {
        return { ok: false, error: 'Please select Activate or Deactivate.' };
      }
      if (requestedAction === 'activate' && staff.active) {
        return { ok: false, error: 'Your staff account is already Active.' };
      }
      if (requestedAction === 'deactivate' && !staff.active) {
        return { ok: false, error: 'Your staff account is already Inactive.' };
      }
      if (!reason) return { ok: false, error: 'Please select a reason.' };
      if (reason === 'Other' && !explanation.trim()) {
        return { ok: false, error: 'Please provide an additional explanation when selecting Other.' };
      }
      if (this.hasPendingFor('staff_status', staffId)) {
        return { ok: false, error: 'An account status request for this staff account is already pending.' };
      }

      const currentStatus = staff.active ? 'Active' : 'Inactive';
      const targetStatus = requestedAction === 'activate' ? 'Active' : 'Inactive';
      const requests = readStore('requests', []);
      const req = {
        id: genId('req'),
        requestCode: nextCode('REQ', requests, 'requestCode'),
        type: 'staff_status',
        typeLabel: REQUEST_TYPE_LABELS.staff_status,
        targetType: 'staff',
        targetId: staff.id,
        targetLabel: `${staff.name} (${staff.staffCode || staff.id})`,
        requestedAction,
        currentStatus,
        requestedStatus: targetStatus,
        requestedByName: resolvedActor?.name || staff.name,
        requestedByUsername: resolvedActor?.username || staff.username,
        requestedByRole: resolvedActor?.role || 'staff',
        reason,
        explanation: explanation.trim(),
        originalData: {
          name: staff.name,
          username: staff.username,
          staffCode: staff.staffCode || staff.id,
          status: currentStatus
        },
        proposedData: { status: targetStatus },
        status: 'pending',
        adminRemarks: '',
        createdAt: new Date().toISOString(),
        reviewedAt: null,
        reviewedBy: null
      };
      requests.unshift(req);
      writeStore('requests', requests);

      ActivityLogService.record({
        actor: resolvedActor,
        activity: `Submitted Staff Account ${requestedAction === 'activate' ? 'Activation' : 'Deactivation'} Request`,
        activityType: 'request',
        module: 'Staff',
        description: `Requested to ${requestedAction} staff account @${staff.username}. Reason: ${reason}.`,
        previousValue: currentStatus,
        updatedValue: `Pending -> ${targetStatus}`,
        relatedRecordId: staff.id,
        relatedRecordLabel: `${staff.name} (${req.requestCode})`,
        status: 'Pending'
      });

      NotificationService.notify({
        targetRole: 'admin',
        title: 'New Staff Account Status Request',
        description: `${staff.name} requested to ${requestedAction} their staff account (${reason}).`,
        relatedRequestId: req.id,
        relatedView: 'requests',
        category: 'request'
      });

      emitDataChange('requests', req);
      return { ok: true, request: clone(req) };
    },

    submitEditRequest({ targetType, targetId, originalData, proposedData, reason, explanation = '', actor }) {
      const resolvedActor = actor || getCurrentActor();
      if (!['patient', 'event'].includes(targetType)) {
        return { ok: false, error: 'Unsupported record type for edit request.' };
      }
      const record = targetType === 'patient'
        ? PatientService.getById(targetId)
        : EventService.getById(targetId);
      if (!record) return { ok: false, error: 'Target record not found.' };
      if (!reason) return { ok: false, error: 'Please select a reason for this edit request.' };
      if (reason === 'Other' && !explanation.trim()) {
        return { ok: false, error: 'Please provide an explanation when selecting Other.' };
      }
      if (this.hasPendingFor('edit_request', targetId)) {
        return { ok: false, error: 'An edit request for this record is already pending Admin review.' };
      }

      const changedKeys = Object.keys(proposedData || {}).filter(
        (key) => JSON.stringify(originalData[key] ?? '') !== JSON.stringify(proposedData[key] ?? '')
      );
      if (changedKeys.length === 0) {
        return { ok: false, error: 'Please modify at least one field before submitting an edit request.' };
      }

      const requests = readStore('requests', []);
      const recordLabel = targetType === 'patient'
        ? `${record.name || record.username} (${record.patientCode || record.id})`
        : `${record.title} (${record.eventCode || record.id})`;

      const req = {
        id: genId('req'),
        requestCode: nextCode('REQ', requests, 'requestCode'),
        type: 'edit_request',
        typeLabel: REQUEST_TYPE_LABELS.edit_request,
        targetType,
        targetId,
        targetLabel: recordLabel,
        requestedAction: 'edit',
        requestedByName: resolvedActor?.name || resolvedActor?.username || 'Staff',
        requestedByUsername: resolvedActor?.username || 'staff',
        requestedByRole: resolvedActor?.role || 'staff',
        reason,
        explanation: explanation.trim(),
        originalData: clone(originalData),
        proposedData: clone(proposedData),
        changedFields: changedKeys,
        status: 'pending',
        adminRemarks: '',
        createdAt: new Date().toISOString(),
        reviewedAt: null,
        reviewedBy: null
      };
      requests.unshift(req);
      writeStore('requests', requests);

      ActivityLogService.record({
        actor: resolvedActor,
        activity: `Submitted ${targetType === 'patient' ? 'Patient' : 'Event'} Edit Request`,
        activityType: 'request',
        module: targetType === 'patient' ? 'Residents' : 'Events',
        description: `Requested edits to ${recordLabel} (${changedKeys.join(', ')}). Reason: ${reason}.`,
        previousValue: summarizeFields(originalData),
        updatedValue: summarizeFields(proposedData),
        relatedRecordId: targetId,
        relatedRecordLabel: `${recordLabel} (${req.requestCode})`,
        status: 'Pending'
      });

      NotificationService.notify({
        targetRole: 'admin',
        title: 'New Staff Edit Request',
        description: `${req.requestedByName} submitted an edit request for ${recordLabel}.`,
        relatedRequestId: req.id,
        relatedView: 'requests',
        category: 'request'
      });

      emitDataChange('requests', req);
      return { ok: true, request: clone(req) };
    },

    processRequest({ requestId, decision, adminRemarks = '', actor }) {
      const resolvedActor = actor || getCurrentActor();
      if (!['approved', 'rejected'].includes(decision)) {
        return { ok: false, error: 'Invalid decision.' };
      }
      const requests = readStore('requests', []);
      const req = requests.find((r) => r.id === requestId);
      if (!req) return { ok: false, error: 'Request not found.' };
      if (req.status !== 'pending') {
        return { ok: false, error: `This request has already been ${req.status}.` };
      }

      const remarks = (adminRemarks || '').trim();
      req.status = decision;
      req.adminRemarks = remarks;
      req.reviewedAt = new Date().toISOString();
      req.reviewedBy = resolvedActor?.name || resolvedActor?.username || 'Admin';

      let applyError = null;
      if (decision === 'approved') {
        if (req.type === 'event_deletion') {
          const res = EventService._removeDirect(req.targetId);
          if (!res.ok) applyError = res.error;
        } else if (req.type === 'patient_status') {
          const res = PatientService._setArchivedDirect(req.targetId, req.requestedAction === 'deactivate');
          if (!res.ok) applyError = res.error;
        } else if (req.type === 'staff_status') {
          const res = StaffService._setActiveDirect(req.targetId, req.requestedAction === 'activate');
          if (!res.ok) applyError = res.error;
        } else if (req.type === 'edit_request') {
          if (req.targetType === 'patient') {
            const p = req.proposedData || {};
            const resProfile = PatientService.updateProfile(
              req.targetId,
              { name: p.name, address: p.address },
              resolvedActor,
              { silentLog: true }
            );
            if (!resProfile.ok) {
              applyError = resProfile.error;
            } else {
              PatientService.updateDetails(
                req.targetId,
                {
                  birthdate: p.birthdate,
                  sex: p.sex,
                  civilStatus: p.civilStatus,
                  contactNumber: p.contactNumber,
                  bloodType: p.bloodType,
                  heightCm: p.heightCm ? Number(p.heightCm) : null,
                  weightKg: p.weightKg ? Number(p.weightKg) : null,
                  allergies: Array.isArray(p.allergies) ? p.allergies : String(p.allergies || '').split(',').map((s) => s.trim()).filter(Boolean),
                  conditions: Array.isArray(p.conditions) ? p.conditions : String(p.conditions || '').split(',').map((s) => s.trim()).filter(Boolean),
                  maintenanceMeds: Array.isArray(p.maintenanceMeds) ? p.maintenanceMeds : String(p.maintenanceMeds || '').split(',').map((s) => s.trim()).filter(Boolean),
                  emergencyContact: {
                    name: p.ecName || '',
                    relationship: p.ecRelationship || '',
                    contactNumber: p.ecContactNumber || '',
                    sameAsResident: !!p.ecSame,
                    address: p.ecSame ? '' : (p.ecAddress || '')
                  }
                },
                resolvedActor,
                { silentLog: true }
              );
            }
          } else if (req.targetType === 'event') {
            const eData = req.proposedData || {};
            const resEv = EventService._updateDirect(req.targetId, {
              title: eData.title,
              date: eData.date,
              startTime: eData.startTime,
              endTime: eData.endTime || null,
              location: eData.location,
              audience: eData.audience || '',
              notes: eData.notes || ''
            });
            if (!resEv.ok) applyError = resEv.error;
          }
        }
      }

      if (applyError) {
        return { ok: false, error: applyError };
      }

      writeStore('requests', requests);

      const actionVerb = decision === 'approved' ? 'Approved' : 'Rejected';
      const modMap = {
        event_deletion: 'Events',
        patient_status: 'Residents',
        staff_status: 'Staff',
        edit_request: req.targetType === 'patient' ? 'Residents' : 'Events'
      };

      ActivityLogService.record({
        actor: resolvedActor,
        activity: `${actionVerb} ${req.typeLabel}`,
        activityType: 'approval',
        module: modMap[req.type] || 'Requests',
        description: `${actionVerb} ${req.typeLabel.toLowerCase()} (${req.requestCode}) for ${req.targetLabel} requested by ${req.requestedByName}.${remarks ? ` Remarks: ${remarks}` : ''}`,
        previousValue: req.type === 'edit_request' ? summarizeFields(req.originalData) : (req.currentStatus || 'Pending'),
        updatedValue: decision === 'approved'
          ? (req.type === 'edit_request' ? summarizeFields(req.proposedData) : (req.requestedStatus || 'Deleted / Approved'))
          : 'Rejected (Record Preserved)',
        relatedRecordId: req.targetId,
        relatedRecordLabel: `${req.targetLabel} (${req.requestCode})`,
        status: actionVerb
      });

      if (req.requestedByRole === 'staff') {
        const titleMap = {
          event_deletion: `Event Deletion ${actionVerb}`,
          patient_status: `Resident Status Request ${actionVerb}`,
          staff_status: `Account Status Request ${actionVerb}`,
          edit_request: `Edit Request ${actionVerb}`
        };
        NotificationService.notify({
          targetRole: 'staff',
          targetUsername: req.requestedByUsername,
          title: titleMap[req.type] || `Request ${actionVerb}`,
          description: `Your ${req.typeLabel.toLowerCase()} for ${req.targetLabel} was ${decision}.${remarks ? ` Admin remarks: "${remarks}"` : ''}`,
          relatedRequestId: req.id,
          relatedView: 'requests',
          category: decision
        });
      }

      emitDataChange('requests', req);
      return { ok: true, request: clone(req) };
    }
  };

  function emitDataChange(storeName, payload) {
    try {
      document.dispatchEvent(new CustomEvent('kalinga:data-changed', {
        detail: { store: storeName, payload }
      }));
    } catch (e) {
      /* ignore if document unavailable */
    }
  }

  function resetPrototypeData() {
    writeStore('patients', DEFAULT_PATIENTS);
    writeStore('staff', DEFAULT_STAFF);
    writeStore('events', DEFAULT_EVENTS);
    writeStore('requests', []);
    writeStore('activities', []);
    writeStore('notifications', []);
    emitDataChange('all', null);
  }

  // Expose Services + Backwards-Compatible Store Aliases
  global.PatientService = PatientService;
  global.StaffService = StaffService;
  global.EventService = EventService;
  global.PrescriptionService = PrescriptionService;
  global.RequestService = RequestService;
  global.ActivityLogService = ActivityLogService;
  global.NotificationService = NotificationService;

  global.PatientStore = PatientService;
  global.StaffStore = StaffService;
  global.EventStore = EventService;

  global.RESERVED_USERNAMES = RESERVED_USERNAMES;
  global.calcAge = calcAge;
  global.ValidationHelpers = ValidationHelpers;
  global.resetPrototypeData = resetPrototypeData;
})(window);
