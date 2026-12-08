const STATIC_ACCOUNTS = {
  'admin.linkod': { password: 'linkodadmin', role: 'admin', name: 'Admin LINKod' }
};

const ROLE_DISPLAY = {
  admin: {
    chip: 'Administrator',
    workspace: 'Admin Workspace',
    noticeTitle: 'Administrator accountability',
    noticeBody: 'As an authorized Barangay 386 Administrator, you access protected resident accounts and personal records strictly for official barangay duties. Do not share or export records outside authorized channels, and sign out on shared workstations.'
  },
  staff: {
    chip: 'Health Staff',
    workspace: 'Health Staff Workspace',
    noticeTitle: 'Staff confidentiality obligation',
    noticeBody: 'As authorized Barangay 386 Health Center personnel, you handle sensitive health details including allergies and prescriptions. Access only the records needed for active patient care and sign out when stepping away.'
  },
  resident: {
    chip: 'Patient / Resident',
    workspace: 'Resident Portal',
    noticeTitle: 'Account safety',
    noticeBody: 'Your personal profile, allergy alerts, and prescription records are visible only to you and authorized Barangay 386 Health Center personnel. Keep your password private and sign out after using shared devices.'
  }
};

const SESSION_KEY = 'kalinga_session';
const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

function dashboardUrlForRole(role) {
  if (role === 'admin') return '/admin/admin-dashboard.html';
  if (role === 'staff') return '/staff/staff-dashboard.html';
  return '/resident/resident-dashboard.html';
}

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

function setSession(username, role, name, patientId, privacyAcceptedAt) {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({
      username: username,
      role: role,
      name: name,
      patientId: patientId || null,
      privacyAcceptedAt: privacyAcceptedAt || new Date().toISOString()
    }));
  } catch (e) {
    /* sessionStorage unavailable, continue without persistence */
  }
}

(function redirectIfLoggedIn() {
  const session = getSession();
  if (session && session.role && session.privacyAcceptedAt) {
    window.location.href = dashboardUrlForRole(session.role);
  } else if (session) {
    clearSession();
  }
})();

function emitAuthState(state) {
  window.dispatchEvent(new CustomEvent('kalinga:auth-state', { detail: { state } }));
}

/* ==========================================================================
   DOM References
   ========================================================================== */

const toggleCheckbox = document.getElementById('toggle-password');
const passwordInput = document.getElementById('password');
const loginForm = document.getElementById('login-form');
const usernameInput = document.getElementById('username');
const errorEl = document.getElementById('login-error');
const submitBtn = document.getElementById('submit-btn') || document.querySelector('.sign-in-btn');

const whiteStage = document.getElementById('auth-white-stage');

const privacyDialog = document.getElementById('privacy-dialog');
const privacyAccountName = document.getElementById('privacy-account-name');
const privacyRoleChip = document.getElementById('privacy-role-chip');
const privacyRoleNoticeTitle = document.getElementById('privacy-role-notice-title');
const privacyRoleNoticeBody = document.getElementById('privacy-role-notice-body');
const privacyCheckbox = document.getElementById('privacy-agree-checkbox');
const privacyAgreeBtn = document.getElementById('privacy-agree-btn');
const privacyDeclineBtn = document.getElementById('privacy-decline-btn');

const unlockOverlay = document.getElementById('auth-unlock-overlay');
const unlockUserName = document.getElementById('unlock-user-name');
const unlockStatusText = document.getElementById('unlock-status-text');

const forgotPasswordBtn = document.getElementById('forgot-password-btn');
const forgotDialog = document.getElementById('forgot-password-dialog');
const forgotUnderstoodBtn = document.getElementById('forgot-understood-btn');
const forgotCancelBtn = document.getElementById('forgot-cancel-btn');
const forgotCloseBtn = document.getElementById('forgot-close-btn');

let pendingAuth = null;
let isBusy = false;

function setWhiteBackdrop(active) {
  if (whiteStage) {
    whiteStage.classList.toggle('is-active', active);
  }
}

if (toggleCheckbox && passwordInput) {
  toggleCheckbox.addEventListener('change', () => {
    passwordInput.type = toggleCheckbox.checked ? 'text' : 'password';
  });
}

function setSubmitLoading(isLoading) {
  if (!submitBtn) return;
  submitBtn.disabled = isLoading;
  submitBtn.classList.toggle('is-verifying', isLoading);
  if (isLoading) {
    submitBtn.innerHTML = '<span>SIGNING IN...</span>';
  } else {
    submitBtn.innerHTML =
      '<span>SIGN IN</span>' +
      '<svg class="btn-arrow-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<line x1="5" y1="12" x2="19" y2="12"></line>' +
        '<polyline points="12 5 19 12 12 19"></polyline>' +
      '</svg>';
  }
}

function triggerErrorRecoil() {
  if (!loginForm || reducedMotionQuery.matches || typeof loginForm.animate !== 'function') return;
  loginForm.animate(
    [
      { transform: 'translate3d(0, 0, 0)' },
      { transform: 'translate3d(-6px, 0, 0)', offset: 0.18 },
      { transform: 'translate3d(5px, 0, 0)', offset: 0.38 },
      { transform: 'translate3d(-3px, 0, 0)', offset: 0.58 },
      { transform: 'translate3d(1.5px, 0, 0)', offset: 0.78 },
      { transform: 'translate3d(0, 0, 0)' }
    ],
    {
      duration: 360,
      easing: 'cubic-bezier(0.23, 1, 0.32, 1)'
    }
  );
}

function showError(message, withRecoil = true) {
  if (!errorEl) return;
  errorEl.textContent = message;
  errorEl.hidden = false;
  errorEl.style.animation = 'none';
  void errorEl.offsetHeight;
  errorEl.style.animation = '';
  setSubmitLoading(false);
  emitAuthState('error');
  if (withRecoil) triggerErrorRecoil();
}

function clearError() {
  if (!errorEl) return;
  errorEl.hidden = true;
  errorEl.textContent = '';
}

/* ==========================================================================
   Modern Web Guidance Top-Layer <dialog> Exit Animation Fallback
   ========================================================================== */

let supportsDisplayTransition;
function canTransitionDisplay() {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransition;
}

function supportsTopLayerExit() {
  return window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay();
}

async function closeTopLayer(dialog, returnValue = '') {
  if (!dialog || !dialog.open) return;
  if (!supportsTopLayerExit()) {
    dialog.setAttribute('data-closing', '');
    const animations = dialog.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((r) => window.setTimeout(r, 450))
      ]);
    }
    if (!dialog.hasAttribute('data-closing')) return;
    dialog.removeAttribute('data-closing');
  }
  dialog.close(returnValue);
}

/* ==========================================================================
   Data Privacy Notice Modal Flow (Mandatory on EVERY Login for All Roles)
   ========================================================================== */

function populatePrivacyDialog(auth) {
  const roleInfo = ROLE_DISPLAY[auth.role] || ROLE_DISPLAY.resident;
  if (privacyAccountName) {
    privacyAccountName.textContent = `${auth.name} (@${auth.username})`;
  }
  if (privacyRoleChip) {
    privacyRoleChip.textContent = roleInfo.chip;
  }
  if (privacyRoleNoticeTitle) {
    privacyRoleNoticeTitle.textContent = roleInfo.noticeTitle;
  }
  if (privacyRoleNoticeBody) {
    privacyRoleNoticeBody.textContent = roleInfo.noticeBody;
  }
  if (privacyCheckbox) {
    privacyCheckbox.checked = false;
  }
  if (privacyAgreeBtn) {
    privacyAgreeBtn.disabled = true;
  }
  const scrollBody = privacyDialog ? privacyDialog.querySelector('.privacy-body') : null;
  if (scrollBody) scrollBody.scrollTop = 0;
}

function openPrivacyNotice(auth) {
  if (!privacyDialog || typeof privacyDialog.showModal !== 'function') {
    const accepted = window.confirm(
      'Data Privacy Notice (R.A. 10173): By continuing, you agree to the Barangay 386 LINKod Portal Data Privacy Notice.'
    );
    if (accepted) {
      finalizeLoginWithAnimation(auth);
    } else {
      cancelPendingLogin();
    }
    return;
  }

  pendingAuth = auth;
  populatePrivacyDialog(auth);
  emitAuthState('privacy');
  privacyDialog.returnValue = '';
  privacyDialog.showModal();
}

function cancelPendingLogin(showDeclineMessage = true) {
  pendingAuth = null;
  isBusy = false;
  setWhiteBackdrop(false);
  setSubmitLoading(false);
  emitAuthState('idle');
  if (showDeclineMessage) {
    showError('You must acknowledge and agree to the Data Privacy Notice (R.A. 10173) to sign in.', false);
  } else {
    clearError();
  }
}

if (privacyCheckbox && privacyAgreeBtn) {
  privacyCheckbox.addEventListener('change', () => {
    privacyAgreeBtn.disabled = !privacyCheckbox.checked;
  });
}

if (privacyDeclineBtn && privacyDialog) {
  privacyDeclineBtn.addEventListener('click', () => {
    closeTopLayer(privacyDialog, 'decline');
  });
}

if (privacyAgreeBtn && privacyDialog) {
  privacyAgreeBtn.addEventListener('click', () => {
    if (!privacyCheckbox || !privacyCheckbox.checked) return;
    closeTopLayer(privacyDialog, 'agree');
  });
}

if (privacyDialog) {
  privacyDialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeTopLayer(privacyDialog, 'decline');
  });

  privacyDialog.addEventListener('close', () => {
    const choice = privacyDialog.returnValue;
    privacyDialog.returnValue = '';
    const auth = pendingAuth;
    pendingAuth = null;

    if (choice === 'agree' && auth) {
      finalizeLoginWithAnimation(auth);
    } else {
      cancelPendingLogin(true);
    }
  });
}

/* ==========================================================================
   Forgot Password Informational Modal (Barangay Office Verification Notice)
   ========================================================================== */

function openForgotPasswordModal() {
  if (isBusy) return;
  if (!forgotDialog) return;
  // Prevent duplicate modal instances
  if (forgotDialog.open) return;

  if (typeof forgotDialog.showModal !== 'function') {
    window.alert(
      'Forgot Your Password?\n\n' +
      'If you have forgotten your password, please visit the Barangay Office personally to request assistance with changing or resetting your account password.\n\n' +
      'For security purposes, password changes must be processed and verified by authorized Barangay personnel.'
    );
    return;
  }

  forgotDialog.returnValue = '';
  forgotDialog.showModal();
}

function closeForgotPasswordModal(reason = 'dismiss') {
  if (!forgotDialog || !forgotDialog.open) return;
  closeTopLayer(forgotDialog, reason);
}

if (forgotPasswordBtn) {
  forgotPasswordBtn.addEventListener('click', (e) => {
    e.preventDefault();
    openForgotPasswordModal();
  });
}

if (forgotUnderstoodBtn) {
  forgotUnderstoodBtn.addEventListener('click', () => {
    closeForgotPasswordModal('understood');
  });
}

if (forgotCancelBtn) {
  forgotCancelBtn.addEventListener('click', () => {
    closeForgotPasswordModal('cancel');
  });
}

if (forgotCloseBtn) {
  forgotCloseBtn.addEventListener('click', () => {
    closeForgotPasswordModal('close');
  });
}

if (forgotDialog) {
  forgotDialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeForgotPasswordModal('escape');
  });

  forgotDialog.addEventListener('close', () => {
    forgotDialog.returnValue = '';
  });

  // Fallback for browsers without native closedby="any" (e.g., Safari)
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const isOutsideDialog = (e) => {
      const r = forgotDialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    forgotDialog.addEventListener('pointerdown', (e) => {
      pressedOutside = isOutsideDialog(e);
    });
    forgotDialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && isOutsideDialog(e)) {
        closeForgotPasswordModal('backdrop');
      }
      pressedOutside = false;
    });
  }
}

/* ==========================================================================
   Minimal Pure-White Portal Entry Transition
   ========================================================================== */

function finalizeLoginWithAnimation(auth) {
  const acceptedAt = new Date().toISOString();

  if (auth.role === 'resident' && auth.patientId && typeof PatientStore !== 'undefined') {
    PatientStore.recordLogin(auth.patientId);
    if (typeof PatientStore.acceptPrivacy === 'function') {
      PatientStore.acceptPrivacy(auth.patientId);
    }
  }
  setSession(auth.username, auth.role, auth.name, auth.patientId, acceptedAt);

  if (typeof ActivityLogService !== 'undefined') {
    ActivityLogService.record({
      actor: auth,
      activity: 'Logged In',
      activityType: 'auth',
      module: 'Authentication',
      description: `${auth.name || auth.username} signed in to the ${(ROLE_DISPLAY[auth.role] || ROLE_DISPLAY.resident).workspace}.`,
      relatedRecordId: auth.patientId || auth.username,
      relatedRecordLabel: `@${auth.username}`
    });
  }

  const targetUrl = dashboardUrlForRole(auth.role);
  const roleInfo = ROLE_DISPLAY[auth.role] || ROLE_DISPLAY.resident;

  if (!unlockOverlay) {
    window.location.href = targetUrl;
    return;
  }

  if (unlockUserName) unlockUserName.textContent = auth.name || auth.username;
  if (unlockStatusText) {
    unlockStatusText.textContent = reducedMotionQuery.matches
      ? `Opening ${roleInfo.workspace}...`
      : 'Confirming session...';
  }

  setWhiteBackdrop(true);
  unlockOverlay.classList.remove('is-visible', 'is-scanning', 'is-granted', 'is-handoff');
  unlockOverlay.hidden = false;
  emitAuthState('unlocking');

  if (reducedMotionQuery.matches) {
    window.requestAnimationFrame(() => {
      unlockOverlay.classList.add('is-visible', 'is-granted');
    });
    window.setTimeout(() => {
      window.location.href = targetUrl;
    }, 240);
    return;
  }

  window.requestAnimationFrame(() => {
    unlockOverlay.classList.add('is-visible', 'is-scanning');
  });

  window.setTimeout(() => {
    unlockOverlay.classList.remove('is-scanning');
    unlockOverlay.classList.add('is-granted');
    if (unlockStatusText) {
      unlockStatusText.textContent = `Opening ${roleInfo.workspace}...`;
    }
  }, 440);

  window.setTimeout(() => {
    unlockOverlay.classList.add('is-handoff');
  }, 780);

  window.setTimeout(() => {
    window.location.href = targetUrl;
  }, 960);
}

/* ==========================================================================
   Login Form Submission & Credential Verification
   ========================================================================== */

function validateCredentials(username, password) {
  const staticAccount = STATIC_ACCOUNTS[username];
  if (staticAccount) {
    if (staticAccount.password !== password) {
      return { ok: false, error: 'Wrong username or password. Please try again.', clearPassword: true };
    }
    return {
      ok: true,
      auth: {
        username: username,
        role: staticAccount.role,
        name: staticAccount.name,
        patientId: null
      }
    };
  }

  // Staff accounts created by admin
  const staffAccount = typeof StaffStore !== 'undefined' ? StaffStore.getByUsername(username) : null;
  if (staffAccount) {
    if (staffAccount.password !== password) {
      return { ok: false, error: 'Wrong username or password. Please try again.', clearPassword: true };
    }
    if (!staffAccount.active) {
      return {
        ok: false,
        error: 'This account has been deactivated. Please contact the barangay administrator.',
        clearPassword: true
      };
    }
    return {
      ok: true,
      auth: {
        username: username,
        role: 'staff',
        name: staffAccount.name,
        patientId: null
      }
    };
  }
  
  const patient = typeof PatientStore !== 'undefined' ? PatientStore.getByUsername(username) : null;
  if (!patient) {
    return { ok: false, error: 'Wrong username or password. Please try again.', clearPassword: true };
  }
  if (patient.password !== password) {
    return { ok: false, error: 'Wrong username or password. Please try again.', clearPassword: true };
  }
  if (patient.archived) {
    return {
      ok: false,
      error: 'This account has been deactivated or archived. Please contact the barangay office.',
      clearPassword: true
    };
  }

  return {
    ok: true,
    auth: {
      username: username,
      role: 'resident',
      name: patient.name || username,
      patientId: patient.id
    }
  };
}

if (loginForm && usernameInput && passwordInput) {
  loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (isBusy) return;
    clearError();

    const username = usernameInput.value.trim();
    const password = passwordInput.value;

    if (!username || !password) {
      showError('Please enter both your username and password.');
      return;
    }

    const result = validateCredentials(username, password);
    if (!result.ok) {
      showError(result.error);
      if (result.clearPassword) {
        passwordInput.value = '';
        passwordInput.focus();
      }
      return;
    }

    isBusy = true;
    setSubmitLoading(true);
    setWhiteBackdrop(true);
    emitAuthState('verifying');

    const delay = reducedMotionQuery.matches ? 20 : 180;
    window.setTimeout(() => {
      openPrivacyNotice(result.auth);
    }, delay);
  });
}

// Replay entrance animations and reset overlays if restored from browser back-forward cache
window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    isBusy = false;
    pendingAuth = null;
    setWhiteBackdrop(false);
    setSubmitLoading(false);
    emitAuthState('idle');
    if (unlockOverlay) {
      unlockOverlay.hidden = true;
      unlockOverlay.classList.remove('is-visible', 'is-scanning', 'is-granted', 'is-handoff');
    }
    if (privacyDialog && privacyDialog.open) {
      privacyDialog.close('');
    }
    if (forgotDialog && forgotDialog.open) {
      forgotDialog.close('');
    }
    const animElements = document.querySelectorAll(
      '.top-nav, .hero-headline, .hero-description, .input-field-group, .form-aux-row, .sign-in-btn'
    );
    animElements.forEach((el) => {
      el.style.animation = 'none';
      void el.offsetHeight;
      el.style.animation = '';
    });
  }
});
