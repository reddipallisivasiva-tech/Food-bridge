// Theme handling (move to top)
const rootHtml = document.documentElement;
function applyTheme(theme) {
  if (theme === 'dark') { rootHtml.classList.add('dark'); document.body.classList.add('dark'); }
  else { rootHtml.classList.remove('dark'); document.body.classList.remove('dark'); }
}
// Load/Save helpers (moved up so savedTheme can use storage)
const storage = {
  save(key, value) { localStorage.setItem(key, JSON.stringify(value)); },
  load(key, fallback) {
    try { const v = JSON.parse(localStorage.getItem(key) || "null"); return v ?? fallback; } catch { return fallback; }
  }
};
const savedTheme = storage.load('fb_theme', 'light');
applyTheme(savedTheme);

// User helpers (move up)
function saveUser(role, user) {
  if (role === "donor") {
    // Remove any existing donor with same email
    state.users.donors = state.users.donors.filter(u => u.email !== user.email);
    state.users.donors.push(user);
  } else if (role === "ngo") {
    state.users.ngos = state.users.ngos.filter(u => u.email !== user.email);
    state.users.ngos.push(user);
  }
  persist();
}

function findUser(role, email, password) {
  if (role === "donor") {
    return state.users.donors.find(u => u.email === email && u.password === password);
  } else if (role === "ngo") {
    return state.users.ngos.find(u => u.email === email && u.password === password);
  }
  return null;
}

// DOMContentLoaded event listeners at end
window.addEventListener('DOMContentLoaded', () => {
  console.log('[DEBUG] DOMContentLoaded event fired');
  const toggleBtn = document.getElementById('themeToggle');
  if (toggleBtn) {
    toggleBtn.onclick = () => {
      const next = (rootHtml.classList.contains('dark') ? 'light' : 'dark');
      applyTheme(next);
      storage.save('fb_theme', next);
      toggleBtn.textContent = next === 'dark' ? '☀' : '🌙';
    };
    toggleBtn.textContent = savedTheme === 'dark' ? '☀' : '🌙';
  }
});

// Initial render
window.addEventListener('DOMContentLoaded', () => {
  console.log('[DEBUG] Initial render event');
  if (state.screen === "onboard") {
    console.log('[DEBUG] Calling renderOnboard');
    renderOnboard();
  } else {
    console.log('[DEBUG] Calling renderLogin');
    renderLogin();
  }
});
console.log('[DEBUG] script.js loaded');
const main = document.getElementById("main");
const sidebar = document.getElementById("sidebar");

// Seed NGOs for prototype (fixed nearby NGOs for demo)
const seededNGOs = [
  { id: "ngo-1", name: "Helping Hands", location: "Downtown", coords: { lat: 17.4399, lng: 78.4983 } },
  { id: "ngo-2", name: "Food For All", location: "Uptown", coords: { lat: 17.4446, lng: 78.4661 } },
  { id: "ngo-3", name: "Care & Share", location: "Midtown", coords: { lat: 17.4230, lng: 78.4760 } },
];

// Global app state
let state = storage.load("fb_state", {
  screen: "onboard",
  onboardIdx: 0,
  role: "",
  users: { donors: [], ngos: [] },
  session: null, // {role, email}
  donor: {},
  ngo: {},
  donations: [], // {id, foodName, prepDate, prepTime, estQty, number, location, photoName, by:{role,email}, status, claimedBy}
  notifications: {}, // { [email]: [notifications] }
  ngos: seededNGOs,
});

// Helper to get notifications for current user
function getUserNotifications() {
  if (!state.session || !state.session.email) return [];
  return state.notifications[state.session.email] || [];
}

// Helper to add notification for current user
function addUserNotification(msg) {
  if (!state.session || !state.session.email) return;
  if (!state.notifications[state.session.email]) state.notifications[state.session.email] = [];
  state.notifications[state.session.email].push(msg);
  persist();
}

function persist() { storage.save("fb_state", state); }

// Utility: generate id
function uid(prefix) { return `${prefix}-${Math.random().toString(36).slice(2,9)}`; }

// Utility: open Google Maps
function openMapsSearch(query) {
  // Prefer in-app picker when available; fallback to external maps
  if (typeof openMapPicker === 'function') {
    openMapPicker((lat, lng) => {
      console.log('[DEBUG] openMapsSearch selected location:', lat, lng);
    });
  } else {
    window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`, "_blank");
  }
}
function openMapsDirections(fromText, toText) {
  window.open(`https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(fromText)}&destination=${encodeURIComponent(toText)}&travelmode=driving`, "_blank");
}

// UI: toast helper
function showToast(message) {
  const existing = document.querySelector('.toast');
  if (existing) existing.remove();
  const t = document.createElement('div');
  t.className = 'toast fade-up';
  t.textContent = message;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3200);
}

// Sidebar
// Create safe late-bound wrappers so sidebar buttons can be clicked before real render functions are defined.
(function createLateBoundWrappers(){
  const names = [
    'renderDonorDashboard','renderDonateFood','renderDonorHistory','renderDonorStatus','renderNotifications','renderDonorProfile',
    'renderGuestDashboard','renderNGODashboard','renderNGOAvailable','renderNGOHistory','renderNGOProfile','renderDonorTrack','renderNGOTrack'
  ];
  window.__late = window.__late || {};
  names.forEach(name => {
    if (typeof window[name] !== 'function') {
      window[name] = function(...args) {
        const real = window.__late && window.__late[name];
        if (typeof real === 'function') return real(...args);
        // Minimal fallback: render a simple screen for the requested name
        const opt = name.replace(/^render/, '').replace(/([A-Z])/g, ' $1').trim();
        main.innerHTML = `<div class="dashboard"><h2>${opt}</h2><p>Loading... If this persists, try again in a moment.</p></div>`;
      };
    }
  });
})();

function renderSidebar(options) {
  sidebar.innerHTML = "";
  options.forEach(opt => {
    const btn = document.createElement("button");
    btn.textContent = opt;
    btn.onclick = () => handleSidebar(opt);
    sidebar.appendChild(btn);
  });
  // Append Sign Out when logged in
  if (state.session && state.role) {
    const spacer = document.createElement('div');
    spacer.style.flex = '1';
    sidebar.appendChild(spacer);
    const signBtn = document.createElement('button');
    signBtn.textContent = 'Sign Out';
    signBtn.className = 'signout-btn';
    signBtn.onclick = () => {
      state.session = null;
      state.role = "";
      // keep registered users, but clear in-memory role data
      state.donor = {};
      state.ngo = {};
      persist();
      renderLogin();
    };
    sidebar.appendChild(signBtn);
  }
}

function handleSidebar(opt) {
  // map actions to functions; check existence before calling
  const actions = {
    donor: {
      "Dashboard": 'renderDonorDashboard',
      "Donate Food": 'renderDonateFood',
      "Donation History": 'renderDonorHistory',
      "Check Status": 'renderDonorStatus',
      "Notifications": 'renderNotifications',
      "Profile": 'renderDonorProfile',
    },
    ngo: {
      "Dashboard": 'renderNGODashboard',
      "Available Donations": 'renderNGOAvailable',
      "Donation History": 'renderNGOHistory',
      "Notifications": 'renderNotifications',
      "Profile": 'renderNGOProfile',
    },
    guest: {
      "Dashboard": 'renderGuestDashboard',
      "Donate Food": 'renderDonateFood',
      "Check Status": 'renderDonorStatus',
    }
  };

  const role = state.role || 'guest';
  const fnName = actions[role] && actions[role][opt];
  if (fnName) {
    const fn = (typeof window[fnName] === 'function') ? window[fnName] : (typeof eval === 'function' && typeof globalThis[fnName] === 'function' ? globalThis[fnName] : null);
    if (typeof fn === 'function') {
      try { fn(); } catch (e) { console.error('[ERROR] handler failed for', opt, e); }
    } else {
      console.warn('[WARN] Handler function not available yet for', fnName, 'option:', opt, 'role:', role);
    }
  } else {
    console.warn('[WARN] No handler mapping for', opt, 'role:', role);
  }
}

// Onboarding
const OnboardingScreens = [
  { title: "Welcome to FoodBridge", desc: "Reduce food waste and help the needy with AI-powered connections." },
  { title: "Donor", desc: "Donate surplus food and track its journey to those in need." },
  { title: "NGO", desc: "Find and accept donations, serve communities efficiently." },
  { title: "Guest", desc: "Donate food instantly as a guest and make a difference." },
];

function renderOnboard() {
  sidebar.innerHTML = "";
  const data = OnboardingScreens[state.onboardIdx];
  main.innerHTML = `
    <div class="screen active">
      <h2>${data.title}</h2>
      <p>${data.desc}</p>
      <div class="onboard-progress">
        ${OnboardingScreens.map((_, i) => `<span class="${i === state.onboardIdx ? "active" : ""}"></span>`).join("")}
      console.log('SCRIPT LOADED: script.js is running');
      </div>
      <button id="nextOnboard">${state.onboardIdx < OnboardingScreens.length - 1 ? "Next" : "Get Started"}</button>
        console.log('DOM CONTENT LOADED');
    </div>
  `;
  document.getElementById("nextOnboard").onclick = () => {
        console.log("Next button clicked");
    if (state.onboardIdx < OnboardingScreens.length - 1) {
          console.log('Attaching click event to donorRegisterBtn');
      state.onboardIdx++;
            console.log('Donor Register Button CLICKED');
      persist();
      renderOnboard();
    } else {
      state.screen = "login";
      persist();
        console.log('NGO Register Button check');
      renderLogin();
          console.log('Attaching click event to ngoRegisterBtn');
    }
            console.log('NGO Register Button CLICKED');
  };
}

// Auth helpers

// Login / Register
function renderLogin() {
  sidebar.innerHTML = "";
  main.innerHTML = `
    <div class="login">
      <h2>Login to FoodBridge</h2>
      <div style="display: flex; flex-direction: column; gap: 1rem; align-items: center; margin-top: 2rem;">
        <button id="registerBtn">Register</button>
        <button id="guestBtn">Continue as Guest</button>
        <button id="signInBtn">Sign In</button>
      </div>
    </div>
  `;
  document.getElementById("registerBtn").onclick = () => {
    console.log('Register button clicked');
    renderRoleSelect();
  };
  document.getElementById("guestBtn").onclick = () => {
    console.log('Guest button clicked');
    state.role = "guest";
    state.session = { role: "guest", email: null };
    persist();
    renderSidebar(["Dashboard", "Donate Food", "Check Status"]);
    renderGuestDashboard();
  };
  document.getElementById("signInBtn").onclick = () => {
    console.log('Sign In button clicked');
    renderSignIn();
  };
}

function renderRoleSelect() {
  sidebar.innerHTML = "";
  main.innerHTML = `
    <div class="role-select">
      <h2>Select Your Role</h2>
      <button id="donorRole">Donor</button>
      <button id="ngoRole">NGO</button>
      <button id="backToLogin1" class="btn-outline">Back</button>
    </div>
  `;
  // Attach event handlers for role select buttons after rendering
  const backToLogin1Btn = document.getElementById("backToLogin1");
  if (backToLogin1Btn) backToLogin1Btn.onclick = renderLogin;
  const donorRoleBtn = document.getElementById("donorRole");
  if (donorRoleBtn) donorRoleBtn.onclick = renderDonorRegister;
  const ngoRoleBtn = document.getElementById("ngoRole");
  if (ngoRoleBtn) ngoRoleBtn.onclick = renderNGORegister;
}

function renderDonorRegister() {
  sidebar.innerHTML = "";
  main.innerHTML = `
    <div class="register">
      <h2>Donor Registration</h2>
      <div class="form-section">
        <label for="donorName">Full Name</label>
        <input id="donorName" placeholder="Enter your full name" />
      </div>
      <div class="form-section">
        <label for="donorEmail">Email Address</label>
        <input id="donorEmail" placeholder="Enter your email" />
      </div>
      <div class="form-section">
        <label for="donorPass">Password</label>
        <input id="donorPass" type="password" placeholder="Create a password" />
      </div>
      <div class="form-section">
        <label for="donorNumber">Phone Number</label>
        <input id="donorNumber" placeholder="10-digit phone number" maxlength="10" />
        <div id="donorNumberError" class="input-error" style="color:#d00000;font-size:0.95em;"></div>
      </div>
      <div class="form-section">
        <label>Location</label>
        <div id="donorLocationBox" class="location-box">Click to select location</div>
        <div id="donorLocText"></div>
        <div id="donorLocationOptions" class="location-options" style="display:none">
          <button id="donorCurrentLocOpt">Use Current Location</button>
          <button id="donorSearchLocOpt">Search Location</button>
        </div>
      </div>
      <button id="donorRegBtn">Register</button>
      <button id="backToRoleSelect1" class="btn-outline">Back</button>
    </div>
  `;
  // Attach event handlers only if elements exist
  const backToRoleSelect1 = document.getElementById("backToRoleSelect1");
  if (backToRoleSelect1) backToRoleSelect1.onclick = renderRoleSelect;

  const donorNumberInput = document.getElementById("donorNumber");
  const donorNumberError = document.getElementById("donorNumberError");
  if (donorNumberInput && donorNumberError) {
    donorNumberInput.addEventListener("input", () => {
      const val = donorNumberInput.value;
      if (!/^([6-9][0-9]{9})$/.test(val)) {
        donorNumberError.textContent = "Enter a valid 10-digit number starting with 6, 7, 8, or 9.";
      } else {
        donorNumberError.textContent = "";
      }
    });
  }

  const donorLocationBox = document.getElementById("donorLocationBox");
  if (donorLocationBox) {
    donorLocationBox.onclick = () => {
      const opts = document.getElementById("donorLocationOptions");
      if (opts) opts.style.display = opts.style.display === "none" ? "block" : "none";
    };
  }

  const donorCurrentLocOpt = document.getElementById("donorCurrentLocOpt");
  if (donorCurrentLocOpt) {
    donorCurrentLocOpt.onclick = () => {
      const locText = document.getElementById("donorLocText");
      if (locText) locText.textContent = "Detecting current location...";
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(pos => {
          const coords = pos.coords;
          const location = `Lat: ${coords.latitude.toFixed(4)}, Lng: ${coords.longitude.toFixed(4)}`;
          const donorLocationBox2 = document.getElementById("donorLocationBox");
          if (donorLocationBox2) donorLocationBox2.textContent = location;
          if (locText) locText.textContent = `Selected: ${location}`;
          state.donor.location = location;
          persist();
        }, () => {
          if (locText) locText.textContent = "Unable to get current location.";
        });
      } else {
        if (locText) locText.textContent = "Geolocation not supported.";
      }
      const opts = document.getElementById("donorLocationOptions");
      if (opts) opts.style.display = "none";
    };
  }

  const donorSearchLocOpt = document.getElementById("donorSearchLocOpt");
  if (donorSearchLocOpt) {
    donorSearchLocOpt.onclick = () => {
      openMapPicker((lat, lng) => {
        const location = `Lat: ${lat.toFixed(5)}, Lng: ${lng.toFixed(5)}`;
        const donorLocationBox2 = document.getElementById("donorLocationBox");
        if (donorLocationBox2) donorLocationBox2.textContent = location;
        const donorLocText = document.getElementById("donorLocText");
        if (donorLocText) donorLocText.textContent = `Selected: ${location}`;
        state.donor.location = location;
        persist();
      });
      const opts = document.getElementById("donorLocationOptions");
      if (opts) opts.style.display = "none";
    };
  }

  const donorRegBtn = document.getElementById("donorRegBtn");
  if (donorRegBtn) {
    donorRegBtn.onclick = () => {
      const nameEl = document.getElementById("donorName");
      const emailEl = document.getElementById("donorEmail");
      const passEl = document.getElementById("donorPass");
      const numberEl = document.getElementById("donorNumber");
      // Reset errors
      [nameEl, emailEl, passEl, numberEl].forEach(el => el && el.classList.remove('error'));
      const name = nameEl ? nameEl.value.trim() : "";
      const email = emailEl ? emailEl.value.trim().toLowerCase() : "";
      const password = passEl ? passEl.value : "";
      const number = numberEl ? numberEl.value.trim() : "";
      const location = (state.donor.location || '').toString().trim();
      // Validate
      let hasError = false;
      const emailOk = /.+@.+\..+/.test(email);
  const phoneRegex = /^([6-9][0-9]{9})$/;
  if (!name) { if (nameEl) nameEl.classList.add('error'); hasError = true; }
  if (!email || !emailOk) { if (emailEl) emailEl.classList.add('error'); hasError = true; }
  if (!password || password.length < 4) { if (passEl) passEl.classList.add('error'); hasError = true; }
  if (!number || !phoneRegex.test(number)) { if (numberEl) numberEl.classList.add('error'); hasError = true; }
      if (!location) { showToast('Select location: Use Current or Search Location'); hasError = true; }
      if (hasError) { showToast('Give valid credentials'); return; }
      state.donor.name = name;
      state.donor.email = email;
      state.donor.number = number;
      saveUser("donor", { ...state.donor, password });
      state.role = "donor";
      state.session = { role: "donor", email: state.donor.email };
      persist();
      console.log('Donor registration successful, redirecting to dashboard...');
      renderSidebar(["Dashboard", "Donate Food", "Donation History", "Check Status", "Notifications", "Profile"]);
      renderDonorDashboard('Registration successful!');
    };
  }
}

function renderNGORegister() {
  sidebar.innerHTML = "";
  main.innerHTML = `
    <div class="register">
      <h2>NGO Registration</h2>
      <div class="form-section">
        <label for="ngoOrg">Organisation Name</label>
        <input id="ngoOrg" placeholder="Organisation name" />
      </div>
      <div class="form-section">
        <label for="ngoName">Contact Name</label>
        <input id="ngoName" placeholder="Contact person's name" />
      </div>
      <div class="form-section">
        <label for="ngoEmail">Email Address</label>
        <input id="ngoEmail" placeholder="Email address" />
      </div>
      <div class="form-section">
        <label for="ngoPass">Password</label>
        <input id="ngoPass" type="password" placeholder="Create a password" />
      </div>
      <div class="form-section">
        <label for="ngoNumber">Phone Number</label>
        <input id="ngoNumber" placeholder="10-digit phone number" maxlength="10" />
        <div id="ngoNumberError" class="input-error" style="color:#d00000;font-size:0.95em;"></div>
      </div>
      <div class="form-section">
        <label>Location</label>
        <div id="ngoLocationBox" class="location-box">Click to select location</div>
        <div id="ngoLocText"></div>
        <div id="ngoLocationOptions" class="location-options" style="display:none">
          <button id="ngoCurrentLocOpt">Use Current Location</button>
          <button id="ngoSearchLocOpt">Search Location</button>
        </div>
      </div>
      <button id="ngoRegBtn">Register</button>
      <button id="backToRoleSelect2" class="btn-outline">Back</button>
    </div>
  `;
  document.getElementById("backToRoleSelect2").onclick = renderRoleSelect;
  // Phone number validation
  const ngoNumberInput = document.getElementById("ngoNumber");
  const ngoNumberError = document.getElementById("ngoNumberError");
  ngoNumberInput.addEventListener("input", () => {
    const val = ngoNumberInput.value;
    if (!/^([6-9][0-9]{9})$/.test(val)) {
      ngoNumberError.textContent = "Enter a valid 10-digit number starting with 6, 7, 8, or 9.";
    } else {
      ngoNumberError.textContent = "";
    }
  });
  // Location box click handler (safe attachments)
  const ngoLocationBox = document.getElementById("ngoLocationBox");
  if (ngoLocationBox) {
    ngoLocationBox.onclick = () => {
      const opts = document.getElementById("ngoLocationOptions");
      if (opts) opts.style.display = opts.style.display === "none" ? "block" : "none";
    };
  }
  const ngoCurrentLocOpt = document.getElementById("ngoCurrentLocOpt");
  if (ngoCurrentLocOpt) {
    ngoCurrentLocOpt.onclick = () => {
      const locText = document.getElementById("ngoLocText");
      if (locText) locText.textContent = "Detecting current location...";
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(pos => {
          const coords = pos.coords;
          const location = `Lat: ${coords.latitude.toFixed(4)}, Lng: ${coords.longitude.toFixed(4)}`;
          const ngoLocationBox2 = document.getElementById("ngoLocationBox");
          if (ngoLocationBox2) ngoLocationBox2.textContent = location;
          if (locText) locText.textContent = `Selected: ${location}`;
          state.ngo.location = location;
          persist();
        }, () => {
          if (locText) locText.textContent = "Unable to get current location.";
        });
      } else {
        if (locText) locText.textContent = "Geolocation not supported.";
      }
      const opts = document.getElementById("ngoLocationOptions");
      if (opts) opts.style.display = "none";
    };
  }
  const ngoSearchLocOpt = document.getElementById("ngoSearchLocOpt");
  if (ngoSearchLocOpt) {
    ngoSearchLocOpt.onclick = () => {
      openMapPicker((lat, lng) => {
        const location = `Lat: ${lat.toFixed(5)}, Lng: ${lng.toFixed(5)}`;
        const ngoLocationBox2 = document.getElementById("ngoLocationBox");
        if (ngoLocationBox2) ngoLocationBox2.textContent = location;
        const ngoLocText = document.getElementById("ngoLocText");
        if (ngoLocText) ngoLocText.textContent = `Selected: ${location}`;
        state.ngo.location = location;
        persist();
      });
      const opts = document.getElementById("ngoLocationOptions");
      if (opts) opts.style.display = "none";
    };
  }
  const ngoCurrentLocBtn = document.getElementById("ngoCurrentLoc");
  if (ngoCurrentLocBtn) {
    ngoCurrentLocBtn.onclick = () => {
      // Require basic credentials first
      const orgEl = document.getElementById("ngoOrg");
      const nameEl = document.getElementById("ngoName");
      const emailEl = document.getElementById("ngoEmail");
      const passEl = document.getElementById("ngoPass");
      const numEl = document.getElementById("ngoNumber");
      const orgVal = orgEl ? orgEl.value.trim() : "";
      const nameVal = nameEl ? nameEl.value.trim() : "";
      const emailVal = emailEl ? emailEl.value.trim() : "";
      const passVal = passEl ? passEl.value : "";
      const numVal = numEl ? numEl.value.trim() : "";
      if (!orgVal || !nameVal || !/.+@.+\..+/.test(emailVal) || !passVal || numVal.replace(/\D/g,'').length < 8) {
        showToast('Fill organisation, name, valid email, password, and phone first.');
        return;
      }
      const locText = document.getElementById("ngoLocText");
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(pos => {
          const { latitude, longitude } = pos.coords;
          state.ngo.location = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
          if (locText) locText.textContent = `Selected: ${state.ngo.location}`;
          persist();
        }, () => {
          state.ngo.location = "Current Location (AI)";
          if (locText) locText.textContent = `Selected: ${state.ngo.location}`;
          persist();
        });
      } else {
        state.ngo.location = "Current Location (AI)";
        const ngoLocText = document.getElementById("ngoLocText");
        if (ngoLocText) ngoLocText.textContent = `Selected: ${state.ngo.location}`;
        persist();
      }
    };
  }
  const ngoSearchLocBtn = document.getElementById("ngoSearchLoc");
  if (ngoSearchLocBtn) {
    ngoSearchLocBtn.onclick = () => {
      // Require basic credentials first
      const orgVal = (document.getElementById("ngoOrg") || {}).value || "";
      const nameVal = (document.getElementById("ngoName") || {}).value || "";
      const emailVal = (document.getElementById("ngoEmail") || {}).value || "";
      const passVal = (document.getElementById("ngoPass") || {}).value || "";
      const numVal = (document.getElementById("ngoNumber") || {}).value || "";
      if (!orgVal.trim() || !nameVal.trim() || !/.+@.+\..+/.test(emailVal.trim()) || !passVal || numVal.replace(/\D/g,'').length < 8) {
        showToast('Fill organisation, name, valid email, password, and phone first.');
        return;
      }
      openMapsSearch("Donor locations nearby");
      state.ngo.location = "Search Location (AI)";
      const ngoLocText = document.getElementById("ngoLocText");
      if (ngoLocText) ngoLocText.textContent = `Selected: ${state.ngo.location}`;
      persist();
    };
  }
  document.getElementById("ngoRegBtn").onclick = () => {
    console.log('[DEBUG] NGO Register button clicked');
    const orgEl = document.getElementById("ngoOrg");
    const nameEl = document.getElementById("ngoName");
    const emailEl = document.getElementById("ngoEmail");
    const passEl = document.getElementById("ngoPass");
    const numberEl = document.getElementById("ngoNumber");

    // Reset errors
    [orgEl, nameEl, emailEl, passEl, numberEl].forEach(el => el.classList.remove('error'));

    const org = orgEl.value.trim();
    const name = nameEl.value.trim();
    const email = emailEl.value.trim().toLowerCase();
    const password = passEl.value;
    const number = numberEl.value.trim();
    const location = (state.ngo.location || '').toString().trim();

  let hasError = false;
  console.log('[DEBUG] NGO registration values:', {org, name, email, password, number, location});
    const emailOk = /.+@.+\..+/.test(email);
  const phoneRegex = /^([6-9][0-9]{9})$/;
  if (!org) { orgEl.classList.add('error'); hasError = true; }
  if (!name) { nameEl.classList.add('error'); hasError = true; }
  if (!email || !emailOk) { emailEl.classList.add('error'); hasError = true; }
  if (!password || password.length < 4) { passEl.classList.add('error'); hasError = true; }
  if (!number || !phoneRegex.test(number)) { numberEl.classList.add('error'); hasError = true; }
    if (!location) { showToast('Select location: Use Current or Search Location'); hasError = true; }
  if (hasError) { showToast('Give valid credentials'); console.log('[DEBUG] NGO registration failed validation'); return; }

  state.ngo.org = org;
  console.log('[DEBUG] NGO registration passed validation, saving user and redirecting...');
    state.ngo.name = name;
    state.ngo.email = email;
    state.ngo.number = number;
    saveUser("ngo", { ...state.ngo, password });
    state.role = "ngo";
    state.session = { role: "ngo", email: state.ngo.email };
    persist();
  console.log('NGO registration successful, redirecting to dashboard...');
  renderSidebar(["Dashboard", "Available Donations", "Donation History", "Notifications", "Profile"]);
  // Prefer to call the real renderNGODashboard if available.
  const ngoDash = window['renderNGODashboard'];
  if (typeof ngoDash === 'function') {
    ngoDash('Registration successful!');
  } else {
    // If the function isn't available, render a minimal NGO dashboard immediately so user sees the right screen.
    console.warn('[WARN] renderNGODashboard not available; rendering inline fallback dashboard');
    main.innerHTML = `
      <div class="dashboard">
        <div class="success-msg">Registration successful!</div>
        <h2>Welcome, ${state.ngo.name || 'NGO'}!</h2>
        <button id="viewDonationsBtn">View Available Donations</button>
        <h3>Donation History</h3>
        <p>No donations yet.</p>
        <h3>Notifications</h3>
        <ul>${getUserNotifications().map(n => `<li>${n}</li>`).join("")}</ul>
      </div>
    `;
    const viewBtn = document.getElementById('viewDonationsBtn');
    if (viewBtn) viewBtn.onclick = () => {
      const fn = window['renderNGOAvailable'];
      if (typeof fn === 'function') fn();
      else console.warn('[WARN] renderNGOAvailable not available yet');
    };
  }
  };
}

function renderSignIn() {
  sidebar.innerHTML = "";
  main.innerHTML = `
    <div class="login">
      <h2>Sign In</h2>
      <input id="signEmail" placeholder="Email" />
      <input id="signPass" type="password" placeholder="Password" />
      <div>
        <button id="signAsDonor">Sign In as Donor</button>
        <button id="signAsNGO">Sign In as NGO</button>
      </div>
      <button id="backToLogin2" class="btn-outline">Back</button>
      <div id="signError" style="color:#b00020;margin-top:8px;"></div>
    </div>
  `;
  document.getElementById("backToLogin2").onclick = renderLogin;
  const doSign = (role) => {
    const emailEl = document.getElementById("signEmail");
    const passEl = document.getElementById("signPass");
    const signErrorEl = document.getElementById("signError");
    const email = emailEl ? emailEl.value.trim().toLowerCase() : "";
    const pass = passEl ? passEl.value : "";

    // Basic validation: require both email and password
    if (!email || !pass) {
      if (signErrorEl) signErrorEl.textContent = "Please enter both email and password.";
      else console.warn('[WARN] signError element not found to show sign-in validation message');
      return;
    }

    const user = findUser(role, email, pass);
    if (!user) {
      if (signErrorEl) signErrorEl.textContent = "Invalid email or password. If you registered before the latest update, please re-register or clear localStorage.";
      else console.warn('[WARN] signError element not found to show sign-in failure message');
      return;
    }
    state.session = { role, email };
    state.role = role;
    if (role === "donor") state.donor = { name: user.name, email: user.email, number: user.number, location: user.location };
    if (role === "ngo") state.ngo = { org: user.org, name: user.name, email: user.email, number: user.number, location: user.location };
    persist();
    if (role === "donor") {
      renderSidebar(["Dashboard", "Donate Food", "Donation History", "Check Status", "Notifications", "Profile"]);
      const fn = window['renderDonorDashboard'];
      if (typeof fn === 'function') fn();
      else {
        console.warn('[WARN] renderDonorDashboard not available; rendering inline fallback');
        main.innerHTML = `
          <div class="dashboard">
            <h2>Welcome, ${state.donor.name || 'Donor'}!</h2>
            <button id="donateFoodBtn">Donate Food</button>
          </div>
        `;
        const btn = document.getElementById('donateFoodBtn'); if (btn) btn.onclick = () => renderDonateFood();
      }
    } else {
      renderSidebar(["Dashboard", "Available Donations", "Donation History", "Notifications", "Profile"]);
      const fn = window['renderNGODashboard'];
      if (typeof fn === 'function') fn();
      else {
        console.warn('[WARN] renderNGODashboard not available; rendering inline fallback');
        main.innerHTML = `
          <div class="dashboard">
            <h2>Welcome, ${state.ngo.name || 'NGO'}!</h2>
            <button id="viewDonationsBtn">View Available Donations</button>
            <h3>Notifications</h3>
            <ul>${getUserNotifications().map(n => `<li>${n}</li>`).join("")}</ul>
          </div>
        `;
        const viewBtn = document.getElementById('viewDonationsBtn');
        if (viewBtn) viewBtn.onclick = () => { const a = window['renderNGOAvailable']; if (typeof a === 'function') a(); else console.warn('[WARN] renderNGOAvailable not available'); };
      }
    }
  };
  document.getElementById("signAsDonor").onclick = () => doSign("donor");
  document.getElementById("signAsNGO").onclick = () => doSign("ngo");
}

// Donor views
function renderDonorDashboard(successMsg) {
  main.innerHTML = `
    <div class="dashboard">
      ${successMsg ? `<div class="success-msg">${successMsg}</div>` : ''}
      <h2>Welcome, ${state.donor.name || "Donor"}!</h2>
      <button id="donateFoodBtn">Donate Food</button>
      <h3>Donation History</h3>
      ${state.donations.filter(d => d.by && d.by.email === (state.session && state.session.email)).length === 0
        ? "<p>No donations yet.</p>"
        : `<ul>${state.donations.filter(d => d.by && d.by.email === (state.session && state.session.email)).map(d => `<li>${d.foodName} (${d.estQty || 'N/A'}) - ${d.prepDate || ''} ${d.prepTime || ''}</li>`).join("")}</ul>`}
      <h3>Notifications</h3>
      <ul>${getUserNotifications().map(n => `<li>${n}</li>`).join("")}</ul>
    </div>
  `;
  document.getElementById("donateFoodBtn").onclick = renderDonateFood;
}

function renderDonateFood() {
  const defaultNumber = state.role === "donor" ? (state.donor.number || "") : "";
  const defaultLocation = state.role === "donor" ? (state.donor.location || "") : "";
  main.innerHTML = `
    <div class="donate-food">
      <h2>Donate Food</h2>
      <div class="form-section">
        <label for="foodPhoto">Upload Food Photo</label>
        <input id="foodPhoto" type="file" accept="image/*" />
      </div>
      <div class="form-section">
        <label for="foodName">Food Name</label>
        <input id="foodName" placeholder="Enter food name" />
      </div>
      <div class="form-section">
        <label for="prepDate">Preparation Date</label>
        <input id="prepDate" type="date" />
      </div>
      <div class="form-section">
        <label for="prepTime">Preparation Time</label>
        <input id="prepTime" type="time" />
      </div>
      <div class="form-section">
        <label for="estQty">Estimated Quantity</label>
        <input id="estQty" placeholder="e.g. 5 plates, 10 boxes, etc." />
      </div>
      <div class="form-section">
        <label for="contactNumber">Contact Number</label>
        <input id="contactNumber" placeholder="10-digit phone number" value="${defaultNumber}" maxlength="10" />
        <div id="contactNumberError" class="input-error" style="color:#d00000;font-size:0.95em;"></div>
      </div>
      <div class="form-section">
        <label>Pickup Location</label>
        <div id="pickupLocationBox" class="location-box">${defaultLocation ? defaultLocation : 'Click to select location'}</div>
        <button id="changePickupLocBtn" class="btn-outline" style="margin-top:0.5rem;">Change</button>
        <div id="pickupLocText"></div>
        <div id="pickupLocationOptions" class="location-options" style="display:none">
          <button id="pickupCurrentLocOpt">Use Current Location</button>
          <button id="pickupSearchLocOpt">Search Location</button>
        </div>
      </div>
      <button id="uploadFoodBtn">Upload Food</button>
    </div>
  `;
  // Change location button handler
  const changePickupLocBtn = document.getElementById("changePickupLocBtn");
  if (changePickupLocBtn) {
    changePickupLocBtn.onclick = () => {
      const opts = document.getElementById("pickupLocationOptions");
      if (opts) opts.style.display = opts.style.display === "none" ? "block" : "none";
    };
  }
  // Phone number validation
  const contactNumberInput = document.getElementById("contactNumber");
  const contactNumberError = document.getElementById("contactNumberError");
  if (contactNumberInput && contactNumberError) {
    contactNumberInput.addEventListener("input", () => {
      const val = contactNumberInput.value;
      if (!/^([6-9][0-9]{9})$/.test(val)) {
        contactNumberError.textContent = "Enter a valid 10-digit number starting with 6, 7, 8, or 9.";
      } else {
        contactNumberError.textContent = "";
      }
    });
  }
  // Location box click handler
  const pickupLocationBox = document.getElementById("pickupLocationBox");
  if (pickupLocationBox) {
    pickupLocationBox.onclick = () => {
      const opts = document.getElementById("pickupLocationOptions");
      if (opts) opts.style.display = opts.style.display === "none" ? "block" : "none";
    };
  }
  const pickupCurrentLocOpt = document.getElementById("pickupCurrentLocOpt");
  if (pickupCurrentLocOpt) {
    pickupCurrentLocOpt.onclick = () => {
      const locText = document.getElementById("pickupLocText");
      if (locText) locText.textContent = "Detecting current location...";
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(pos => {
          const coords = pos.coords;
          const location = `Lat: ${coords.latitude.toFixed(4)}, Lng: ${coords.longitude.toFixed(4)}`;
          const pickupLocationBox2 = document.getElementById("pickupLocationBox");
          if (pickupLocationBox2) pickupLocationBox2.textContent = location;
          if (locText) locText.textContent = `Selected: ${location}`;
          state.donor.location = location;
          persist();
        }, () => {
          if (locText) locText.textContent = "Unable to get current location.";
        });
      } else {
        if (locText) locText.textContent = "Geolocation not supported.";
      }
      const opts = document.getElementById("pickupLocationOptions");
      if (opts) opts.style.display = "none";
    };
  }
  const pickupSearchLocOpt = document.getElementById("pickupSearchLocOpt");
  if (pickupSearchLocOpt) {
    pickupSearchLocOpt.onclick = () => {
      openMapPicker((lat, lng) => {
        const location = `Lat: ${lat.toFixed(5)}, Lng: ${lng.toFixed(5)}`;
        const pickupLocationBox2 = document.getElementById("pickupLocationBox");
        if (pickupLocationBox2) pickupLocationBox2.textContent = location;
        const pickupLocText = document.getElementById("pickupLocText");
        if (pickupLocText) pickupLocText.textContent = `Selected: ${location}`;
        state.donor.location = location;
        persist();
      });
      const opts = document.getElementById("pickupLocationOptions");
      if (opts) opts.style.display = "none";
    };
  }

// Map picker implementation
let _mapPickerCallback = null;
function openMapPicker(onSelect) {
  _mapPickerCallback = onSelect;
  const modal = document.getElementById('mapPickerModal');
  if (!modal) return window.alert('Map picker not available');
  modal.style.display = 'flex';
  // initialize map
  const mapDiv = document.getElementById('mapPicker');
  mapDiv.innerHTML = '';
  const map = L.map(mapDiv).setView([17.44,78.48], 12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map);
  let marker = null;
  function placeMarker(latlng) {
    if (marker) marker.setLatLng(latlng);
    else marker = L.marker(latlng).addTo(map);
  }
  map.on('click', e => placeMarker(e.latlng));
  document.getElementById('mapPickerCancel').onclick = () => { modal.style.display = 'none'; map.remove(); };
  document.getElementById('mapPickerSelect').onclick = () => {
    if (!marker) return alert('Pick a point on the map first');
    const latlng = marker.getLatLng();
    modal.style.display = 'none';
    try { map.remove(); } catch (e) {}
    if (typeof _mapPickerCallback === 'function') _mapPickerCallback(latlng.lat, latlng.lng);
  };
}

// Quick demo runner to simulate a donation and NGO acceptance
function runQuickDemo() {
  console.log('[DEMO] Starting quick demo: will create a demo donor, post donation, then accept (simulated)');
  // Create demo donor account in state and sign in
  const demoEmail = 'demo@donor.local';
  state.users.donors = state.users.donors.filter(u => u.email !== demoEmail);
  state.users.donors.push({ name: 'Demo Donor', email: demoEmail, password: 'demo123', number: '9123456789', location: 'Demo Location' });
  state.session = { role: 'donor', email: demoEmail };
  state.role = 'donor';
  state.donor = { name: 'Demo Donor', email: demoEmail, number: '9123456789', location: 'Demo Location' };
  persist();
  // Create a donation
  const donation = { id: uid('don'), foodName: 'Demo Meal', prepDate: new Date().toISOString().slice(0,10), prepTime: '12:00', estQty: '5 plates', number: state.donor.number, location: state.donor.location, photoName: '', by: { role: 'donor', email: demoEmail }, status: 'posted', claimedBy: null };
  state.donations.unshift(donation);
  // Notify donor
  if (!state.notifications[demoEmail]) state.notifications[demoEmail] = [];
  state.notifications[demoEmail].unshift('AI: Demo donation posted');
  persist();
  // Simulate NGO acceptance from first seeded NGO
  setTimeout(() => {
    donation.claimedBy = state.ngos[0]?.id || 'ngo-demo';
    donation.status = 'accepted';
    if (!state.notifications[demoEmail]) state.notifications[demoEmail] = [];
    state.notifications[demoEmail].unshift(`AI: ${state.ngos[0].name} accepted your donation!`);
    // If demo donor is currently signed in, show immediate toast
    if (state.session && state.session.email === demoEmail) showToast(`${state.ngos[0].name} accepted your donation!`);
    persist();
    console.log('[DEMO] Donation accepted by NGO');
  }, 2000);
}
  const btnUseCurrent = document.getElementById("btnUseCurrent");
  if (btnUseCurrent) {
    btnUseCurrent.onclick = () => {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(pos => {
          const s = `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`;
          const pickupLocation = document.getElementById("pickupLocation");
          if (pickupLocation) pickupLocation.value = s;
        });
      }
    };
  }
  const btnSearchLoc = document.getElementById("btnSearchLoc");
  if (btnSearchLoc) btnSearchLoc.onclick = () => openMapsSearch("Pickup location");
  const uploadFoodBtn = document.getElementById("uploadFoodBtn");
  if (uploadFoodBtn) {
    uploadFoodBtn.onclick = () => {
    console.log('[DEBUG] Upload Food button clicked');
  const foodNameEl = document.getElementById("foodName");
  // prepDate is the actual id used in the form
  const numberEl = document.getElementById("contactNumber");
  // pickupLocation may be stored in state or shown in pickupLocationBox
  const pickupBox = document.getElementById("pickupLocationBox");
  const locationInput = document.getElementById("pickupLocation");

  const foodName = (foodNameEl && foodNameEl.value) ? foodNameEl.value.trim() : "";
  const number = numberEl && numberEl.value ? numberEl.value.trim() : "";
  const location = (locationInput && locationInput.value) ? locationInput.value.trim() : (state.donor.location || (pickupBox ? pickupBox.textContent.trim() : ""));
  const photoInput = document.getElementById("foodPhoto");
  const photoName = (photoInput && photoInput.files && photoInput.files[0]) ? photoInput.files[0].name : "";

  // Reset error styles
  [foodNameEl, numberEl, locationInput, pickupBox].forEach(el => el && el.classList && el.classList.remove('error'));
  console.log('[DEBUG] Upload Food values (pre-read):', {foodName, number, location, photoName});

    // Basic validation
    const prepDateEl = document.getElementById('prepDate');
    const prepTimeEl = document.getElementById('prepTime');
    const estQtyEl = document.getElementById('estQty');
    const prepDate = prepDateEl ? prepDateEl.value : '';
    const prepTime = prepTimeEl ? prepTimeEl.value : '';
    const estQty = estQtyEl ? estQtyEl.value.trim() : '';
  console.log('[DEBUG] Upload Food values (post-read):', {foodName, prepDate, prepTime, estQty, number, location, photoName});

    let hasError = false;
    const phoneRegex = /^([6-9][0-9]{9})$/;
    if (!foodName) { if (foodNameEl) foodNameEl.classList.add('error'); hasError = true; }
    // prepDate must be present and not in the future (preparation date cannot be future)
    if (!prepDate) { if (prepDateEl) prepDateEl.classList.add('error'); hasError = true; }
    else {
      const pd = new Date(prepDate + 'T' + (prepTime || '00:00'));
      const now = new Date();
      if (isNaN(pd.getTime()) || pd > now) { if (prepDateEl) prepDateEl.classList.add('error'); hasError = true; }
    }
    if (!number || !phoneRegex.test(number)) { if (numberEl) numberEl.classList.add('error'); hasError = true; }
    if (!location) { if (pickupBox) pickupBox.classList.add('error'); hasError = true; }
    if (hasError) { showToast('Please complete all required fields (valid prep date/time and phone).'); console.log('[DEBUG] Upload Food failed validation'); return; }

    const donation = {
      id: uid("don"),
      foodName,
      prepDate,
      prepTime,
      estQty,
      number,
      location,
      photoName,
      by: { role: state.session ? state.session.role : (state.role || 'guest'), email: state.session ? state.session.email : null },
      status: "posted",
      claimedBy: null,
    };
    state.donations.unshift(donation);
    console.log('[DEBUG] Donation uploaded:', donation);
    // Notify the donor (per-user notifications)
    if (donation.by && donation.by.email) addUserNotification("AI: Your donation has been posted and nearby NGOs are being notified.");
    persist();
    // Open maps to show nearby NGOs for the demo
    openMapsSearch("NGO near me");
    renderDonorMap(donation.id);
  };
}

function renderDonorMap(latestDonationId) {
  const latest = state.donations.find(d => d.id === latestDonationId) || state.donations[0];
  main.innerHTML = `
    <div class="map-section">
      <h2>Nearby NGOs (AI)</h2>
      <div class="map-placeholder">[Google Maps nearby NGOs]</div>
      <ul id="ngoList"></ul>
      <h3>Your Uploaded Donations</h3>
  <ul>${state.donations.map(d => `<li>${d.foodName} (${d.estQty || 'N/A'}) - ${d.prepDate || ''} ${d.prepTime || ''} ${d.claimedBy ? '<span class="claimed">(claimed)</span>' : ''}</li>`).join("")}</ul>
    </div>
  `;
  const ngoList = document.getElementById("ngoList");
  console.log('[DEBUG] Rendering NGOs in Donor Map:', state.ngos);
  state.ngos.forEach(ngo => {
    const claimed = latest && latest.claimedBy && latest.claimedBy !== ngo.id;
    const isClaimer = latest && latest.claimedBy === ngo.id;
    const li = document.createElement("li");
    li.innerHTML = `${ngo.name} - ${ngo.location} ${
      claimed ? `<span class="claimed">Already Claimed</span>` : isClaimer ? `<span>Accepted</span>` : `<button data-accept>Accept (simulate)</button>`
    }`;
    const btn = li.querySelector("[data-accept]");
    if (btn) {
      btn.onclick = () => {
        // Simulate NGO acceptance from donor view (for demo)
        latest.claimedBy = ngo.id;
        latest.status = "accepted";
        // Notify donor who posted
        if (latest.by && latest.by.email) {
          if (!state.notifications[latest.by.email]) state.notifications[latest.by.email] = [];
          state.notifications[latest.by.email].unshift(`AI: ${ngo.name} accepted your donation!`);
          // If the donor is currently signed in, show an immediate toast
          if (state.session && state.session.email === latest.by.email) showToast(`${ngo.name} accepted your donation!`);
        }
        persist();
        renderDonorTrack(latest);
      };
    }
    ngoList.appendChild(li);
  });
}

function renderDonorTrack(donation) {
  const d = donation || state.donations[0];
  const ngo = d ? state.ngos.find(n => n.id === d.claimedBy) : null;
  main.innerHTML = `
    <div class="map-section">
      <h2>Live Tracking (AI)</h2>
      <div class="map-placeholder">[Live Map: NGO route]</div>
      <p>${ngo ? `NGO ${ngo.name} is on the way to collect your donation!` : "Waiting for NGO to accept..."}</p>
      ${d && ngo ? `<button id="openRoute">Open Route</button>` : ''}
    </div>
  `;
  if (d && ngo) {
    document.getElementById("openRoute").onclick = () => {
      openMapsDirections(ngo.location, d.location);
    };
  }
}

function renderDonorHistory() {
  const totals = {
    count: state.donations.length,
  };
  main.innerHTML = `
    <div class="dashboard">
      <h2>Donation History</h2>
      ${state.donations.filter(d => d.by && d.by.email === (state.session && state.session.email)).length === 0
        ? "<p>No donations yet.</p>"
        : `<ul>${state.donations.filter(d => d.by && d.by.email === (state.session && state.session.email)).map(d => `<li>${d.foodName} (${d.estQty || 'N/A'}) - ${d.prepDate || ''} ${d.prepTime || ''} - ${d.status}</li>`).join("")}</ul>`}
    </div>
  `;
}

function renderDonorStatus() {
  const d = state.donations[0];
  main.innerHTML = `
    <div class="dashboard">
      <h2>Donation Status</h2>
      ${d ? `
      <ul>
        <li>Donation Posted</li>
        <li>${d.claimedBy ? "NGO Accepted" : "Waiting for NGO..."}</li>
        <li>${d.status === 'received' || d.status === 'served' ? "NGO Received" : ""}</li>
        <li>${d.status === 'served' ? "Food Served" : ""}</li>
      </ul>
      <button id="trackLocationBtn">Track Location</button>
      ` : '<p>No current donation.</p>'}
    </div>
  `;
  if (d) document.getElementById("trackLocationBtn").onclick = () => renderDonorTrack(d);
}

function renderNotifications() {
  main.innerHTML = `
    <div class="notifications">
      <h2>Notifications</h2>
      <ul>${getUserNotifications().map(n => `<li>${n}</li>`).join("")}</ul>
    </div>
  `;
}

function renderDonorProfile() {
  main.innerHTML = `
    <div class="dashboard">
      <h2>Profile</h2>
      <p>Name: ${state.donor.name || ""}</p>
      <p>Email: ${state.donor.email || ""}</p>
      <p>Number: ${state.donor.number || ""}</p>
      <p>Location: ${state.donor.location || ""}</p>
      <button id="editDonorProfileBtn">Edit Profile</button>
    </div>
  `;
  document.getElementById("editDonorProfileBtn").onclick = () => {
    main.innerHTML = `
      <div class="dashboard">
        <h2>Edit Profile</h2>
        <input id="editName" value="${state.donor.name || ""}" />
        <input id="editEmail" value="${state.donor.email || ""}" />
        <input id="editNumber" value="${state.donor.number || ""}" />
        <input id="editLocation" value="${state.donor.location || ""}" />
        <button id="saveDonorProfileBtn">Save</button>
      </div>
    `;
    document.getElementById("saveDonorProfileBtn").onclick = () => {
      state.donor.name = document.getElementById("editName").value;
      state.donor.email = document.getElementById("editEmail").value;
      state.donor.number = document.getElementById("editNumber").value;
      state.donor.location = document.getElementById("editLocation").value;
      saveUser("donor", { ...state.donor, password: (state.users.donors.find(u => u.email === state.donor.email) || {}).password || "" });
      persist();
      renderDonorProfile();
    };
  };
}

// Expose commonly used render functions to global scope so runtime lookup works
window.renderDonorDashboard = renderDonorDashboard;
window.renderDonateFood = renderDonateFood;
window.renderDonorHistory = renderDonorHistory;
window.renderDonorStatus = renderDonorStatus;
window.renderNotifications = renderNotifications;
window.renderDonorProfile = renderDonorProfile;
window.renderDonorTrack = renderDonorTrack;

window.renderNGODashboard = renderNGODashboard;
window.renderNGOAvailable = renderNGOAvailable;
window.renderNGOHistory = renderNGOHistory;
window.renderNGOProfile = renderNGOProfile;
window.openMapPicker = openMapPicker;
window.runQuickDemo = runQuickDemo;

// NGO views
function renderNGODashboard(successMsg) {
  main.innerHTML = `
    <div class="dashboard">
      ${successMsg ? `<div class="success-msg">${successMsg}</div>` : ''}
      <h2>Welcome, ${state.ngo.name || "NGO"}!</h2>
      <button id="viewDonationsBtn">View Available Donations</button>
      <h3>Donation History</h3>
      <p>No donations yet.</p>
      <h3>Notifications</h3>
      <ul>${getUserNotifications().map(n => `<li>${n}</li>`).join("")}</ul>
    </div>
  `;
  document.getElementById("viewDonationsBtn").onclick = renderNGOAvailable;
}

function renderNGOAvailable() {
  const available = state.donations.filter(d => !d.claimedBy);
  main.innerHTML = `
    <div class="dashboard">
      <h2>Available Donations</h2>
      ${available.length === 0 ? `<div><p>No donations available.</p><button id="requestFoodBtn">Request Food</button></div>` : `<ul id="ngoDonationList"></ul>`}
    </div>
  `;
    if (available.length === 0) {
    const btn = document.getElementById("requestFoodBtn");
    if (btn) btn.onclick = () => {
      // Add notification only for this NGO's account
      if (state.session && state.session.email) addUserNotification("AI: NGO requested food from nearby donors.");
      persist();
      renderNotifications();
    };
  } else {
    const ngoDonationList = document.getElementById("ngoDonationList");
    available.forEach(d => {
  const li = document.createElement("li");
  li.innerHTML = `${d.foodName} - ${d.prepDate || ''} ${d.prepTime || ''} - ${d.estQty || ''} - ${d.location} <button data-acc>Accept</button> <button data-dec>Decline</button>`;
      li.querySelector("[data-acc]").onclick = () => {
        d.claimedBy = state.ngos[0]?.id || "ngo-demo"; // simulate current NGO for demo
        d.status = "accepted";
        // Notify donor who posted
        if (d.by && d.by.email) {
          if (d.by && d.by.email) {
            if (!state.notifications[d.by.email]) state.notifications[d.by.email] = [];
            state.notifications[d.by.email].unshift("AI: Your donation was accepted by an NGO!");
          }
        }
        persist();
        openMapsDirections(state.ngo.location || "NGO location", d.location || "Donor location");
        renderNGOTrack(d);
      };
      li.querySelector("[data-dec]").onclick = () => {
        // Notify NGO
        if (state.session && state.session.email) addUserNotification("AI: You declined a donation.");
        persist();
        renderNGOAvailable();
      };
      ngoDonationList.appendChild(li);
    });
  }
}

function renderNGOTrack(donation) {
  main.innerHTML = `
    <div class="map-section">
      <h2>Live Map: Route to Donor</h2>
      <div class="map-placeholder">[Live Map: Route]</div>
      <p>Donor notified: NGO is on the way!</p>
      <button id="openRoute">Open Route</button>
    </div>
  `;
  document.getElementById("openRoute").onclick = () => openMapsDirections(state.ngo.location || "NGO location", donation.location || "Donor location");
}

function renderNGOHistory() {
  main.innerHTML = `
    <div class="dashboard">
      <h2>Donation History</h2>
      <p>No donations yet.</p>
    </div>
  `;
}

function renderNGOProfile() {
  main.innerHTML = `
    <div class="dashboard">
      <h2>Profile</h2>
      <p>Organisation: ${state.ngo.org || ""}</p>
      <p>Name: ${state.ngo.name || ""}</p>
      <p>Email: ${state.ngo.email || ""}</p>
      <p>Number: ${state.ngo.number || ""}</p>
      <p>Location: ${state.ngo.location || ""}</p>
      <button id="editNGOProfileBtn">Edit Profile</button>
    </div>
  `;
  document.getElementById("editNGOProfileBtn").onclick = () => {
    main.innerHTML = `
      <div class="dashboard">
        <h2>Edit Profile</h2>
        <input id="editOrg" value="${state.ngo.org || ""}" />
        <input id="editName" value="${state.ngo.name || ""}" />
        <input id="editEmail" value="${state.ngo.email || ""}" />
        <input id="editNumber" value="${state.ngo.number || ""}" />
        <input id="editLocation" value="${state.ngo.location || ""}" />
        <button id="saveNGOProfileBtn">Save</button>
      </div>
    `;
    document.getElementById("saveNGOProfileBtn").onclick = () => {
      state.ngo.org = document.getElementById("editOrg").value;
      state.ngo.name = document.getElementById("editName").value;
      state.ngo.email = document.getElementById("editEmail").value;
      state.ngo.number = document.getElementById("editNumber").value;
      state.ngo.location = document.getElementById("editLocation").value;
      saveUser("ngo", { ...state.ngo, password: (state.users.ngos.find(u => u.email === state.ngo.email) || {}).password || "" });
      persist();
      renderNGOProfile();
    };
  };
}

// Guest
function renderGuestDashboard() {
  main.innerHTML = `
    <div class="dashboard">
  <h2>Welcome, Guest!</h2>
      <div style="display:flex;gap:1rem;justify-content:center;margin-top:1rem;">
        <button id="guestDonateBtn">Donate Food</button>
        <button id="guestBackBtn" class="btn-outline">Back</button>
      </div>
    </div>
  `;
  document.getElementById("guestDonateBtn").onclick = renderDonateFood;
  const guestBackBtn = document.getElementById('guestBackBtn'); if (guestBackBtn) guestBackBtn.onclick = renderLogin;
}

function renderOnboard() {
  console.log('[DEBUG] renderOnboard called');
  // ...existing code...
}

function renderLogin() {
  console.log('[DEBUG] renderLogin called');
  // ...existing code...
}


// User helpers
function saveUser(role, user) {
  if (role === "donor") {
    // Remove any existing donor with same email
    state.users.donors = state.users.donors.filter(u => u.email !== user.email);
    state.users.donors.push(user);
  } else if (role === "ngo") {
    state.users.ngos = state.users.ngos.filter(u => u.email !== user.email);
    state.users.ngos.push(user);
  }
  persist();
}

function findUser(role, email, password) {
  if (role === "donor") {
    return state.users.donors.find(u => u.email === email && u.password === password);
  } else if (role === "ngo") {
    return state.users.ngos.find(u => u.email === email && u.password === password);
  }
  return null;
}

// END OF FILE PATCH: Add missing closing brace
}
