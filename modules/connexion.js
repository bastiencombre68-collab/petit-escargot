const DEFAULT_PROFILE_PASSWORDS = {
  presidente: "celine2026",
  admin: "admin2026",
  tresorier: "tresorier2026",
  bureau: "bureau2026",
  ca: "ca2026",
  coordinateur: "coord2026",
  secretaire: "sec2026",
  salarie: "salarie2026",
  famille: "famille2026"
};

function getProfilePassword(roleKey) {
  if (state.profilePasswords && typeof state.profilePasswords[roleKey] === "string" && state.profilePasswords[roleKey].trim() !== "") {
    return state.profilePasswords[roleKey].trim();
  }
  return DEFAULT_PROFILE_PASSWORDS[roleKey] || "escargot2026";
}

function renderLoginScreen() {
  const preselected = state.lastLoginProfile || "presidente";
  return `<div class="panel" style="max-width:480px;margin:28px auto;padding:26px">
    <div style="text-align:center;margin-bottom:18px">
      <div class="brand-logo" style="width:74px;height:74px;margin:0 auto 12px">${state.customLogo ? `<img src="${state.customLogo}" alt="Logo">` : defaultSvgLogo()}</div>
      <h2 style="margin:0;color:var(--primary-dark)">Connexion à l'espace associatif</h2>
      <p style="margin:6px 0 0;color:var(--muted);font-size:0.9rem">Sélectionnez votre profil et saisissez votre mot de passe d'accès.</p>
    </div>

    <form onsubmit="submitLogin(event)" style="display:flex;flex-direction:column;gap:12px">
      <div class="field">
        <label for="loginProfileSelect">Profil d'accès</label>
        <select id="loginProfileSelect" onchange="onLoginProfileChange(this.value)">
          ${Object.keys(PROFILES).map(key => `<option value="${key}" ${preselected === key ? "selected" : ""}>${esc(PROFILES[key].label)}</option>`).join("")}
        </select>
      </div>

      <div class="field">
        <label for="loginPasswordInput">Mot de passe du profil</label>
        <div style="display:flex;gap:8px;align-items:center">
          <input type="password" id="loginPasswordInput" placeholder="Saisissez le mot de passe" style="flex:1" autocomplete="current-password" required />
          <button type="button" class="secondary small" onclick="toggleLoginPwdVisibility()" title="Afficher / masquer">👁️</button>
        </div>
      </div>

      <div id="loginErrorBox" class="pill locked" style="display:none;justify-content:center;padding:8px 12px"></div>

      <button type="submit" style="margin-top:4px;padding:11px 16px;font-size:1rem">Se connecter</button>
    </form>
  </div>`;
}

function onLoginProfileChange(val) {
  state.lastLoginProfile = val;
  saveSessionLocal();
  const err = document.getElementById("loginErrorBox");
  if (err) err.style.display = "none";
}

function toggleLoginPwdVisibility() {
  const inp = document.getElementById("loginPasswordInput");
  if (!inp) return;
  inp.type = inp.type === "password" ? "text" : "password";
}

function submitLogin(event) {
  if (event) event.preventDefault();
  const roleKey = document.getElementById("loginProfileSelect").value;
  const pwd = (document.getElementById("loginPasswordInput").value || "").trim();
  const expected = getProfilePassword(roleKey);
  const errBox = document.getElementById("loginErrorBox");

  if (pwd !== expected) {
    if (errBox) {
      errBox.textContent = "❌ Mot de passe incorrect pour le profil " + (PROFILES[roleKey] ? PROFILES[roleKey].label : roleKey) + ".";
      errBox.style.display = "flex";
    } else {
      alert("Mot de passe incorrect.");
    }
    return;
  }

  state.isAuthenticated = true;
  state.authenticatedRole = roleKey;
  state.currentProfile = roleKey;
  state.lastLoginProfile = roleKey;
  state.previewMember = false;
  state.activeTab = "dashboard";
  saveSessionLocal();
  render();
}

function logoutSession() {
  burgerOpen = false;
  state.isAuthenticated = false;
  state.authenticatedRole = "";
  state.previewMember = false;
  state.activeTab = "dashboard";
  saveSessionLocal();
  render();
}