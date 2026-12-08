/**
 * Shared client-side data layer for patient/resident records.
 * Pre-database in-memory store: changes exist only for the current page load
 * and reset cleanly on page reload until database integration is added.
 */

const PATIENTS_KEY = 'kalinga_patients';

// Usernames reserved for the fixed admin/staff logins (see login.js STATIC_ACCOUNTS).
// Kept in sync manually since this file loads on pages that don't load login.js.
const RESERVED_USERNAMES = ['admin.linkod', 'staff.linkod'];

const DEFAULT_PATIENTS = [
  {
    id: 'p-seed-1',
    username: 'user.linkod',
    password: 'linkod123',
    name: 'Resident LINKod',
    age: '',
    address: '',
    archived: false,
    prescriptions: [],
    schedule: []
  }
];

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function genId(prefix) {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

// Clear any legacy prototype localStorage entries so reloads always start clean
try {
  localStorage.removeItem(PATIENTS_KEY);
} catch (e) {
  /* ignore */
}

let inMemoryPatients = clone(DEFAULT_PATIENTS);

function loadPatients() {
  return clone(inMemoryPatients);
}

function savePatients(patients) {
  inMemoryPatients = clone(patients);
}

const PatientStore = {
  getAll() {
    return loadPatients();
  },

  getActive() {
    return loadPatients().filter((p) => !p.archived);
  },

  getById(id) {
    return loadPatients().find((p) => p.id === id) || null;
  },

  getByUsername(username) {
    return loadPatients().find((p) => p.username === username) || null;
  },

    // Saves the date and time a resident logs in (used for Active / Inactive)
  recordLogin(id) {
    const patients = loadPatients();
    const patient = patients.find((p) => p.id === id);
    if (!patient) return;
    patient.lastLogin = new Date().toISOString();
    savePatients(patients);
  },
  
  // Staff/Admin only: personal, medical and emergency details shown on My Details.
  // details = { birthdate, sex, civilStatus, contactNumber, bloodType, heightCm, weightKg,
  //             allergies: [], conditions: [], maintenanceMeds: [],
  //             emergencyContact: { name, relationship, contactNumber, address, sameAsResident },
  //             photo }
  updateDetails(id, details) {
    const patients = loadPatients();
    const patient = patients.find((p) => p.id === id);
    if (!patient) return { ok: false, error: 'Patient not found.' };
    const { address, ...rest } = details;
    if (address !== undefined) patient.address = address;
    patient.details = { ...(patient.details || {}), ...rest };
    if (rest.birthdate) {
      const computedAge = calcAge(rest.birthdate);
      if (computedAge !== null && computedAge >= 0) {
        patient.age = computedAge;
      }
    }
    savePatients(patients);
    return { ok: true };
  },
  
  create({ username, password, name, age, address }) {
    const patients = loadPatients();
    const cleanUsername = (username || '').trim();
    const cleanName = (name || '').trim();
    const lowerUsername = cleanUsername.toLowerCase();
    if (!cleanUsername || !password || !cleanName) {
      return { ok: false, error: 'Name, username, and password are required.' };
    }
    if (
      RESERVED_USERNAMES.some((r) => r.toLowerCase() === lowerUsername) ||
      patients.some((p) => (p.username || '').toLowerCase() === lowerUsername) ||
      inMemoryStaff.some((s) => s.username.toLowerCase() === lowerUsername)
    ) {
      return { ok: false, error: 'That username is already taken.' };
    }
    const patient = {
      id: genId('p'),
      username: cleanUsername,
      password,
      name: cleanName,
      age: age || '',
      address: (address || '').trim(),
      archived: false,
      prescriptions: [],
      schedule: []
    };
    patients.push(patient);
    savePatients(patients);
    return { ok: true, patient };
  },

  // Admin only: profile fields + password.
  updateProfile(id, { username, name, age, address, password }) {
    const patients = loadPatients();
    const patient = patients.find((p) => p.id === id);
    if (!patient) return { ok: false, error: 'Patient not found.' };

    const cleanUsername = (username || '').trim();
    const lowerUsername = cleanUsername.toLowerCase();
    if (cleanUsername && lowerUsername !== (patient.username || '').toLowerCase()) {
      if (
        RESERVED_USERNAMES.some((r) => r.toLowerCase() === lowerUsername) ||
        patients.some((p) => (p.username || '').toLowerCase() === lowerUsername && p.id !== id) ||
        inMemoryStaff.some((s) => s.username.toLowerCase() === lowerUsername)
      ) {
        return { ok: false, error: 'That username is already taken.' };
      }
      patient.username = cleanUsername;
    } else if (cleanUsername && cleanUsername !== patient.username) {
      patient.username = cleanUsername;
    }
    if (name && name.trim()) patient.name = name.trim();
    if (age !== undefined) patient.age = age;
    if (address !== undefined) patient.address = address.trim();
    if (password) patient.password = password;

    savePatients(patients);
    return { ok: true, patient };
  },

  // Admin only: permanently delete.
  remove(id) {
    const patients = loadPatients().filter((p) => p.id !== id);
    savePatients(patients);
    return { ok: true };
  },

  // Staff only: soft-suspend / restore access, profile data kept intact.
  setArchived(id, archived) {
    const patients = loadPatients();
    const patient = patients.find((p) => p.id === id);
    if (!patient) return { ok: false, error: 'Patient not found.' };
    patient.archived = archived;
    savePatients(patients);
    return { ok: true, patient };
  },

  acceptPrivacy(id) {
    const patients = loadPatients();
    const patient = patients.find((p) => p.id === id);
    if (!patient) return { ok: false, error: 'Patient not found.' };
    patient.privacyAccepted = true;
    patient.privacyAcceptedAt = new Date().toISOString();
    savePatients(patients);
    return { ok: true };
  },

  // Resident: request a prescription.
  requestPrescription(patientId, medicine, notes) {
    const patients = loadPatients();
    const patient = patients.find((p) => p.id === patientId);
    if (!patient) return { ok: false, error: 'Patient not found.' };
    patient.prescriptions.push({
      id: genId('rx'),
      medicine,
      notes: notes || '',
      status: 'requested',
      dateRequested: new Date().toISOString(),
      dateFulfilled: null
    });
    savePatients(patients);
    return { ok: true };
  },

  // Staff: add a prescription directly (already fulfilled) or fulfill an existing request.
  addPrescription(patientId, medicine, notes) {
    const patients = loadPatients();
    const patient = patients.find((p) => p.id === patientId);
    if (!patient) return { ok: false, error: 'Patient not found.' };
    patient.prescriptions.push({
      id: genId('rx'),
      medicine,
      notes: notes || '',
      status: 'fulfilled',
      dateRequested: new Date().toISOString(),
      dateFulfilled: new Date().toISOString()
    });
    savePatients(patients);
    return { ok: true };
  },

    // Staff: save a prescription in the new format (one checkup, many medicines).
  // details = { dateGiven, doctorName, eventId, medicines: [{ name, dose, unit, timesPerDay, days, note }] }
  createPrescription(patientId, details) {
    const patients = loadPatients();
    const patient = patients.find((p) => p.id === patientId);
    if (!patient) return { ok: false, error: 'Patient not found.' };
    if (!details.medicines || details.medicines.length === 0) {
      return { ok: false, error: 'Add at least one medicine.' };
    }
    patient.prescriptions.push({
      id: genId('rx'),
      dateGiven: details.dateGiven,
      doctorName: details.doctorName,
      eventId: details.eventId || null,
      photo: details.photo || null,
      medicines: details.medicines
    });
    savePatients(patients);
    return { ok: true };
  },

  fulfillPrescription(patientId, prescriptionId) {
    const patients = loadPatients();
    const patient = patients.find((p) => p.id === patientId);
    if (!patient) return { ok: false, error: 'Patient not found.' };
    const rx = patient.prescriptions.find((r) => r.id === prescriptionId);
    if (!rx) return { ok: false, error: 'Prescription not found.' };
    rx.status = 'fulfilled';
    rx.dateFulfilled = new Date().toISOString();
    savePatients(patients);
    return { ok: true };
  },

  deletePrescription(patientId, prescriptionId) {
    const patients = loadPatients();
    const patient = patients.find((p) => p.id === patientId);
    if (!patient) return { ok: false, error: 'Patient not found.' };
    patient.prescriptions = patient.prescriptions.filter((r) => r.id !== prescriptionId);
    savePatients(patients);
    return { ok: true };
  },

  // Resident: request an appointment.
  requestAppointment(patientId, date, time, reason) {
    const patients = loadPatients();
    const patient = patients.find((p) => p.id === patientId);
    if (!patient) return { ok: false, error: 'Patient not found.' };
    patient.schedule.push({
      id: genId('sch'),
      date,
      time,
      reason: reason || '',
      status: 'requested'
    });
    savePatients(patients);
    return { ok: true };
  },

  // Staff: set an appointment directly (already confirmed).
  addAppointment(patientId, date, time, reason) {
    const patients = loadPatients();
    const patient = patients.find((p) => p.id === patientId);
    if (!patient) return { ok: false, error: 'Patient not found.' };
    patient.schedule.push({
      id: genId('sch'),
      date,
      time,
      reason: reason || '',
      status: 'confirmed'
    });
    savePatients(patients);
    return { ok: true };
  },

  confirmAppointment(patientId, scheduleId) {
    const patients = loadPatients();
    const patient = patients.find((p) => p.id === patientId);
    if (!patient) return { ok: false, error: 'Patient not found.' };
    const appt = patient.schedule.find((s) => s.id === scheduleId);
    if (!appt) return { ok: false, error: 'Appointment not found.' };
    appt.status = 'confirmed';
    savePatients(patients);
    return { ok: true };
  },

  // Cancel/remove an appointment. Called with just the schedule entry id
  // (patientId isn't known at every call site), so search across patients.
  cancelAppointment(scheduleId) {
    const patients = loadPatients();
    for (const patient of patients) {
      const idx = patient.schedule.findIndex((s) => s.id === scheduleId);
      if (idx !== -1) {
        patient.schedule.splice(idx, 1);
        savePatients(patients);
        return { ok: true };
      }
    }
    return { ok: false, error: 'Appointment not found.' };
  },

  // Flattened views across all patients, used by admin (view-only) and staff.
  getAllPrescriptions() {
    return loadPatients().flatMap((p) =>
      p.prescriptions.map((rx) => ({ ...rx, patientId: p.id, patientName: p.name || p.username }))
    );
  },

  getAllSchedule() {
    return loadPatients().flatMap((p) =>
      p.schedule.map((s) => ({ ...s, patientId: p.id, patientName: p.name || p.username }))
    );
  }
};

window.PatientStore = PatientStore;


// ===== General barangay events (not tied to one patient) =====
const EVENTS_KEY = 'kalinga_events';

try {
  localStorage.removeItem(EVENTS_KEY);
} catch (e) {
  /* ignore */
}

let inMemoryEvents = [];

function loadEvents() {
  return clone(inMemoryEvents);
}

function saveEvents(events) {
  inMemoryEvents = clone(events);
}

const EventStore = {
  // All events, soonest first
  getAll() {
    return loadEvents().sort((a, b) =>
      `${a.date || ''}${a.startTime || ''}`.localeCompare(`${b.date || ''}${b.startTime || ''}`));
  },

  // Only events from today onward (what residents see)
  getUpcoming(today) {
    return this.getAll().filter((ev) => ev.date >= today);
  },

  getById(id) {
    return loadEvents().find((ev) => ev.id === id) || null;
  },

  // Staff: post a new event
  // details = { title, date, startTime, endTime, location, audience, notes }
  create(details) {
    if (!details.title || !details.date || !details.startTime || !details.location) {
      return { ok: false, error: 'Title, date, start time, and location are required.' };
    }
    if (details.endTime && details.endTime <= details.startTime) {
      return { ok: false, error: 'End time must be after the start time.' };
    }
    const events = loadEvents();
    events.push({
      id: genId('ev'),
      title: details.title,
      date: details.date,
      startTime: details.startTime,
      endTime: details.endTime || null,
      location: details.location,
      audience: details.audience || '',
      notes: details.notes || '',
      createdAt: new Date().toISOString()
    });
    saveEvents(events);
    return { ok: true };
  }
};

window.EventStore = EventStore;

// Age in years from a birthdate like "1992-03-12" (updates automatically every birthday)
function calcAge(birthdate) {
  if (!birthdate || typeof birthdate !== 'string') return null;
  const parts = birthdate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const [y, m, d] = parts;
  const today = new Date();
  let age = today.getFullYear() - y;
  // Not yet had this year's birthday? Then one year less.
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age -= 1;
  return age >= 0 ? age : null;
}
window.calcAge = calcAge;

// Shared client-side form validation helpers (used across Admin & Staff forms)
const ValidationHelpers = {
  isValidUsername(username) {
    return /^[A-Za-z0-9._-]{3,32}$/.test((username || '').trim());
  },
  isValidPhone(phone) {
    const clean = (phone || '').trim();
    if (!clean) return true; // optional unless enforced by caller
    if (!/^[0-9+\-\s().]+$/.test(clean)) return false;
    const digits = clean.replace(/\D/g, '');
    return digits.length >= 7 && digits.length <= 15;
  },
  getLocalTodayISO() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  },
  isValidBirthdate(dateStr) {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
    return dateStr >= '1900-01-01' && dateStr <= this.getLocalTodayISO();
  }
};
window.ValidationHelpers = ValidationHelpers;


// ===== Staff accounts created by admin =====
// In memory for now, like patients; saved for real once the database is added.
let inMemoryStaff = [];

// Is this username already used by any account (fixed, resident or staff)?
function isUsernameTaken(username) {
  const lower = (username || '').toLowerCase();
  return RESERVED_USERNAMES.some((r) => r.toLowerCase() === lower)
    || loadPatients().some((p) => (p.username || '').toLowerCase() === lower)
    || inMemoryStaff.some((s) => s.username.toLowerCase() === lower);
}

const StaffStore = {
  getAll() {
    return clone(inMemoryStaff);
  },

  getByUsername(username) {
    return clone(inMemoryStaff.find((s) => s.username === username) || null);
  },

  // Admin only: create a new staff account
  create({ name, username, password, position }) {
    const cleanUsername = (username || '').trim();
    if (!name || !cleanUsername || !password) {
      return { ok: false, error: 'Name, username, and password are required.' };
    }
    if (isUsernameTaken(cleanUsername)) {
      return { ok: false, error: 'That username is already taken.' };
    }
    const staff = {
      id: genId('s'),
      name,
      username: cleanUsername,
      password,
      position: position || '',
      active: true,
      createdAt: new Date().toISOString()
    };
    inMemoryStaff.push(staff);
    return { ok: true, staff: clone(staff) };
  },

  // Admin only: deactivate (false) or activate (true) a staff account
  setActive(id, active) {
    const staff = inMemoryStaff.find((s) => s.id === id);
    if (!staff) return { ok: false, error: 'Staff account not found.' };
    staff.active = active;
    return { ok: true };
  }
};

window.StaffStore = StaffStore;