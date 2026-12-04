/**
 * Shared client-side data layer for patient/resident records.
 * Persisted in localStorage since this prototype has no backend yet.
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

function loadPatients() {
  try {
    const raw = localStorage.getItem(PATIENTS_KEY);
    if (!raw) {
      localStorage.setItem(PATIENTS_KEY, JSON.stringify(DEFAULT_PATIENTS));
      return clone(DEFAULT_PATIENTS);
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return clone(DEFAULT_PATIENTS);
    // Migrate legacy default seed credentials in existing browser localStorage.
    let migrated = false;
    const seed = parsed.find((p) => p && p.id === 'p-seed-1');
    if (seed && seed.username === 'user.kalinga') {
      seed.username = 'user.linkod';
      if (seed.password === 'kalinga123') seed.password = 'linkod123';
      if (seed.name === 'Resident Kalinga') seed.name = 'Resident LINKod';
      migrated = true;
    }
    if (migrated) savePatients(parsed);
    return parsed;
  } catch (e) {
    return clone(DEFAULT_PATIENTS);
  }
}

function savePatients(patients) {
  try {
    localStorage.setItem(PATIENTS_KEY, JSON.stringify(patients));
  } catch (e) {
    /* localStorage unavailable, changes stay in-memory for this call only */
  }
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
    savePatients(patients);
    return { ok: true };
  },
  
  create({ username, password, name, age, address }) {
    const patients = loadPatients();
    const cleanUsername = (username || '').trim();
    if (!cleanUsername || !password || !name) {
      return { ok: false, error: 'Name, username, and password are required.' };
    }
    if (RESERVED_USERNAMES.includes(cleanUsername) || patients.some((p) => p.username === cleanUsername)) {
      return { ok: false, error: 'That username is already taken.' };
    }
    const patient = {
      id: genId('p'),
      username: cleanUsername,
      password,
      name,
      age: age || '',
      address: address || '',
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
    if (cleanUsername && cleanUsername !== patient.username) {
      if (RESERVED_USERNAMES.includes(cleanUsername) || patients.some((p) => p.username === cleanUsername && p.id !== id)) {
        return { ok: false, error: 'That username is already taken.' };
      }
      patient.username = cleanUsername;
    }
    if (name) patient.name = name;
    if (age !== undefined) patient.age = age;
    if (address !== undefined) patient.address = address;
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

function loadEvents() {
  try {
    return JSON.parse(localStorage.getItem(EVENTS_KEY)) || [];
  } catch (e) {
    return [];
  }
}

function saveEvents(events) {
  localStorage.setItem(EVENTS_KEY, JSON.stringify(events));
}

const EventStore = {
  // All events, soonest first
  getAll() {
    return loadEvents().sort((a, b) =>
      (a.date + a.startTime).localeCompare(b.date + b.startTime));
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
  if (!birthdate) return null;
  const [y, m, d] = birthdate.split('-').map(Number);
  const today = new Date();
  let age = today.getFullYear() - y;
  // Not yet had this year's birthday? Then one year less.
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age -= 1;
  return age;
}
window.calcAge = calcAge;