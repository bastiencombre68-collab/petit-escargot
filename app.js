const STORAGE_PREFIX = "petit_escargot_mod_v2_";
const LEGACY_STORAGE_KEY = "petit_escargot_app_v1";
const SUPA_CFG_KEY = "petit_escargot_supabase_cfg_v1";

const MODULE_DEFINITIONS = {
  dernieres_infos: { keys: ["lastMinuteInfos", "expiredCommentMode"], label: "Dernières infos et événements à venir" },
  rh: { keys: ["rhDocs"], label: "Ressources Humaines" },
  reunions: { keys: ["meetings"], label: "Réunions" },
  familles: { keys: ["familyAlerts", "familyDocs"], label: "Espace Familles" },
  adherents: { keys: ["adherents"], label: "Adhérents" },
  evenements: { keys: ["events"], label: "Événements" },
  tresorerie: { keys: ["treasury"], label: "Trésorerie" },
  courses: { keys: ["shoppingDate", "shoppingItems"], label: "Liste de courses" },
  travaux: { keys: ["works"], label: "Travaux" },
  gouvernance: { keys: ["permissions", "customLogo", "profilePasswords", "supaConfig"], label: "Droits, Mots de passe & Logo" }
};

const KEY_TO_MODULE = {};
Object.keys(MODULE_DEFINITIONS).forEach(modKey => {
  MODULE_DEFINITIONS[modKey].keys.forEach(k => { KEY_TO_MODULE[k] = modKey; });
});

const LOGO_BACKUP_KEY = "petit_escargot_logo_v1";
const DEFAULT_SUPA_CONFIG = Object.assign(
  {
    url: "https://nocthfogqrnxikmrkwwf.supabase.co",
    key: "sb_publishable_DdpHV6yvxvbVs5aZ8u-UTA_EyzJ5HgL",
    recordId: "petit_escargot_main",
    autoSync: true
  },
  (typeof window !== "undefined" && window.PETIT_ESCARGOT_SUPABASE_CONFIG) ? window.PETIT_ESCARGOT_SUPABASE_CONFIG : {}
);

function loadSupaConfig() {
  const fallback = Object.assign({}, DEFAULT_SUPA_CONFIG);
  try {
    const raw = localStorage.getItem(SUPA_CFG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && (parsed.url || parsed.key)) {
        return Object.assign({}, fallback, parsed);
      }
    }
    const rawMod = localStorage.getItem(STORAGE_PREFIX + "gouvernance");
    if (rawMod) {
      const mod = JSON.parse(rawMod);
      if (mod && mod.supaConfig && (mod.supaConfig.url || mod.supaConfig.key)) {
        localStorage.setItem(SUPA_CFG_KEY, JSON.stringify(mod.supaConfig));
        return Object.assign({}, fallback, mod.supaConfig);
      }
    }
  } catch (e) {}
  return fallback;
}

function saveSupaConfig(cfg) {
  const clean = Object.assign({ url: "", key: "", recordId: "petit_escargot_main", autoSync: true }, cfg || {});
  supaConfig = clean;
  try {
    localStorage.setItem(SUPA_CFG_KEY, JSON.stringify(clean));
  } catch (e) {}
  if (typeof state === "object" && state) {
    state.supaConfig = Object.assign({}, clean);
    saveModuleLocal("gouvernance");
  }
  initSupabaseClient();
}

let supaConfig = loadSupaConfig();
let supaClient = null;
let supaStatus = { state: "local", text: "☁️ Mode local" };
const moduleSyncTimers = {};
const dirtyModules = new Set();

function initSupabaseClient() {
  supaClient = null;
  if (!supaConfig.url || !supaConfig.key) {
    setSupaStatus("local", "☁️ Mode local");
    return null;
  }
  if (!window.supabase || typeof window.supabase.createClient !== "function") {
    setSupaStatus("warn", "⚠️ SDK Supabase hors ligne");
    return null;
  }
  try {
    supaClient = window.supabase.createClient(supaConfig.url.trim(), supaConfig.key.trim());
    setSupaStatus("ok", "☁️ Supabase prêt");
    return supaClient;
  } catch (e) {
    setSupaStatus("err", "⚠️ Config Supabase invalide");
    return null;
  }
}

function setSupaStatus(mode, text) {
  supaStatus = { state: mode, text };
  const badge = document.getElementById("supaBadge");
  if (!badge) return;
  badge.textContent = text;
  badge.className = "pill" + (mode === "ok" ? " ok" : mode === "warn" ? " warn" : mode === "err" ? " locked" : "");
}

function extractModulePayload(modKey) {
  const def = MODULE_DEFINITIONS[modKey];
  if (!def) return {};
  const payload = {};
  def.keys.forEach(k => {
    payload[k] = JSON.parse(JSON.stringify(state[k]));
  });
  return payload;
}

function applyModulePayload(modKey, payload) {
  const def = MODULE_DEFINITIONS[modKey];
  if (!def || !payload) return;
  def.keys.forEach(k => {
    if (Object.prototype.hasOwnProperty.call(payload, k)) {
      if (k === "customLogo" && !payload[k] && state.customLogo) {
        return;
      }
      if (k === "supaConfig" && payload[k] && (payload[k].url || payload[k].key)) {
        supaConfig = Object.assign({}, supaConfig, payload[k]);
        try { localStorage.setItem(SUPA_CFG_KEY, JSON.stringify(supaConfig)); } catch (e) {}
      }
      state[k] = payload[k];
    }
  });
  if (state.customLogo) {
    try { localStorage.setItem(LOGO_BACKUP_KEY, state.customLogo); } catch (e) {}
  }
  saveModuleLocal(modKey);
}

function setCustomLogoAndSync(dataUrl) {
  if (!canEditLogo()) {
    alert("Seuls les profils Présidente et Administrateur peuvent modifier le logo.");
    return;
  }
  state.customLogo = dataUrl || "";
  if (state.customLogo) {
    try { localStorage.setItem(LOGO_BACKUP_KEY, state.customLogo); } catch (e) {}
  }
  dirtyModules.add("gouvernance");
  saveModuleLocal("gouvernance");
  saveSessionLocal();
  if (typeof _petitEscargotBaseRender === "function") {
    _petitEscargotBaseRender();
  } else {
    render();
  }
  bindAutomaticLogoUploadListeners();
  if (supaConfig && supaConfig.url && supaConfig.key) {
    clearTimeout(moduleSyncTimers["gouvernance"]);
    pushModuleToSupabase("gouvernance");
  }
}

function saveModuleLocal(modKey) {
  try {
    localStorage.setItem(STORAGE_PREFIX + modKey, JSON.stringify(extractModulePayload(modKey)));
  } catch (e) {
    alert("Espace de stockage local saturé pour le module " + modKey + ".");
  }
}

async function pushModuleToSupabase(modKey) {
  if (!supaClient) initSupabaseClient();
  if (!supaClient) return false;
  const label = MODULE_DEFINITIONS[modKey] ? MODULE_DEFINITIONS[modKey].label : modKey;
  setSupaStatus("warn", "⏳ Envoi (" + label + ")...");
  try {
    const eff = effectiveProfile();
    const author = PROFILES[eff] ? PROFILES[eff].label : eff;
    const payload = extractModulePayload(modKey);
    const { error } = await supaClient
      .from("association_modules")
      .upsert({
        space_id: supaConfig.recordId || "petit_escargot_main",
        module_key: modKey,
        data: payload,
        updated_at: new Date().toISOString(),
        updated_by: author
      }, { onConflict: "space_id,module_key" });
    if (error) {
      console.error("Supabase module push error:", modKey, error);
      dirtyModules.add(modKey);
      setSupaStatus("err", "⚠️ Erreur Supabase (" + label + ")");
      return false;
    }
    dirtyModules.delete(modKey);
    setSupaStatus("ok", "☁️ " + label + " synchro (" + new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) + ")");
    return true;
  } catch (err) {
    console.error("Supabase module push exception:", modKey, err);
    setSupaStatus("err", "⚠️ Hors ligne");
    return false;
  }
}

async function pushAllModulesToSupabase() {
  const modKeys = Object.keys(MODULE_DEFINITIONS);
  let allOk = true;
  for (const modKey of modKeys) {
    const ok = await pushModuleToSupabase(modKey);
    if (!ok) allOk = false;
  }
  return allOk;
}

async function pullModuleFromSupabase(modKey, silent, forceOverwrite) {
  if (!supaClient) initSupabaseClient();
  if (!supaClient) {
    if (!silent) alert("Configurez d'abord l'URL et la clé Publishable Supabase dans Paramètres.");
    return false;
  }
  if (!forceOverwrite && dirtyModules.has(modKey)) {
    return false;
  }
  try {
    const { data, error } = await supaClient
      .from("association_modules")
      .select("data, updated_at, updated_by")
      .eq("space_id", supaConfig.recordId || "petit_escargot_main")
      .eq("module_key", modKey)
      .maybeSingle();
    if (error) {
      console.error("Supabase module pull error:", modKey, error);
      if (!silent) alert("Erreur Supabase (" + modKey + ") : " + error.message);
      return false;
    }
    if (!forceOverwrite && dirtyModules.has(modKey)) {
      return false;
    }
    if (data && data.data) {
      applyModulePayload(modKey, data.data);
      if (!isUserEditingForm()) {
        render();
      } else {
        window.__petitEscargotPendingRender = true;
      }
    }
    return true;
  } catch (err) {
    console.error("Supabase module pull exception:", modKey, err);
    return false;
  }
}

async function pullStateFromSupabase(silent, forceOverwrite) {
  if (!supaClient) initSupabaseClient();
  if (!supaClient) {
    if (!silent) alert("Configurez d'abord l'URL et la clé Publishable Supabase dans Paramètres.");
    return false;
  }
  setSupaStatus("warn", "⏳ Chargement modules...");
  try {
    const { data, error } = await supaClient
      .from("association_modules")
      .select("module_key, data, updated_at, updated_by")
      .eq("space_id", supaConfig.recordId || "petit_escargot_main");
    if (error) {
      console.error("Supabase pull all error:", error);
      setSupaStatus("err", "⚠️ Erreur lecture");
      if (!silent) alert("Erreur Supabase : " + error.message);
      return false;
    }
    if (Array.isArray(data) && data.length > 0) {
      data.forEach(row => {
        if (row && row.module_key && row.data) {
          if (!forceOverwrite && dirtyModules.has(row.module_key)) return;
          applyModulePayload(row.module_key, row.data);
        }
      });
      if (!state.customLogo) {
        try {
          const bak = localStorage.getItem(LOGO_BACKUP_KEY);
          if (bak) state.customLogo = bak;
        } catch (e) {}
      }
      if (!isUserEditingForm()) {
        render();
      } else {
        window.__petitEscargotPendingRender = true;
      }
      setSupaStatus("ok", "☁️ À jour (" + new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) + ")");
    } else {
      setSupaStatus("ok", "☁️ Connecté (modules vides)");
    }
    return true;
  } catch (err) {
    console.error("Supabase pull exception:", err);
    setSupaStatus("err", "⚠️ Hors ligne");
    if (!silent) alert("Impossible de joindre Supabase.");
    return false;
  }
}

async function manualSupabasePull() {
  if (!supaConfig.url || !supaConfig.key) {
    render();
    return;
  }
  await pullStateFromSupabase(false, true);
}

function scheduleModuleSync(modKey) {
  if (!modKey || !MODULE_DEFINITIONS[modKey]) return;
  saveModuleLocal(modKey);
  dirtyModules.add(modKey);
  if (!supaConfig.url || !supaConfig.key || supaConfig.autoSync === false) return;
  clearTimeout(moduleSyncTimers[modKey]);
  moduleSyncTimers[modKey] = setTimeout(() => {
    pushModuleToSupabase(modKey);
  }, 400);
}

const PROFILES = {
  presidente: { label: "Présidente (Céline Combre)", isAdminOrPres: true },
  admin: { label: "Administrateur", isAdminOrPres: true },
  tresorier: { label: "Trésorier", isAdminOrPres: false },
  bureau: { label: "Membre du bureau", isAdminOrPres: false },
  ca: { label: "Membre du CA", isAdminOrPres: false },
  coordinateur: { label: "Coordinateur", isAdminOrPres: false },
  secretaire: { label: "Secrétaire", isAdminOrPres: false },
  salarie: { label: "Salarié", isAdminOrPres: false },
  famille: { label: "Parent / Membre usager", isAdminOrPres: false }
};

const TABS = [
  { id: "dernieres_infos", icon: "📣", title: "Dernières infos et événements à venir", desc: "Infos de dernière minute par la Présidente, le Bureau et le CA, avec durée d'affichage définie à la rédaction.", accent: true },
  { id: "rh", icon: "📋", title: "Ressources Humaines / Vie du salarié", desc: "Règlement intérieur, mutuelle, fiches de poste et grilles de compétences.", accent: false },
  { id: "reunions", icon: "🗓️", title: "Vie de l'association / Réunions", desc: "Calendrier des prochaines réunions et comptes rendus d'AG.", accent: true },
  { id: "familles", icon: "👨‍👩‍👧", title: "Espace Familles / Membres usagers", desc: "Alertes prioritaires, projets pédagogiques et documents à signer.", accent: false },
  { id: "adherents", icon: "🐌", title: "Adhérents", desc: "Registre des membres, compétences et suivi des cotisations.", accent: true },
  { id: "evenements", icon: "🎉", title: "Événements", desc: "Organisation des sorties, ateliers et temps forts de l'association.", accent: false },
  { id: "tresorerie", icon: "💶", title: "Trésorerie", desc: "Suivi des recettes, dépenses et solde associatif.", accent: true },
  { id: "courses", icon: "🛒", title: "Liste de courses", desc: "Besoins matériels et alimentaires avec impression dédiée.", accent: false },
  { id: "travaux", icon: "🛠️", title: "Travaux", desc: "Entretien des locaux, priorités et suivi budgétaire des chantiers.", accent: true }
];

const DEFAULT_PERMISSIONS = {
  dernieres_infos: { presidente: true, admin: true, tresorier: true, bureau: true, ca: true, coordinateur: true, secretaire: true, salarie: true, famille: true },
  rh: { presidente: true, admin: true, tresorier: false, bureau: true, ca: true, coordinateur: true, secretaire: false, salarie: true, famille: false },
  reunions: { presidente: true, admin: true, tresorier: true, bureau: true, ca: true, coordinateur: true, secretaire: true, salarie: true, famille: true },
  familles: { presidente: true, admin: true, tresorier: false, bureau: false, ca: false, coordinateur: true, secretaire: true, salarie: false, famille: true },
  adherents: { presidente: true, admin: true, tresorier: true, bureau: false, ca: false, coordinateur: true, secretaire: true, salarie: false, famille: false },
  evenements: { presidente: true, admin: true, tresorier: true, bureau: true, ca: true, coordinateur: true, secretaire: true, salarie: true, famille: true },
  tresorerie: { presidente: true, admin: true, tresorier: true, bureau: true, ca: false, coordinateur: false, secretaire: true, salarie: false, famille: false },
  courses: { presidente: true, admin: true, tresorier: true, bureau: true, ca: false, coordinateur: true, secretaire: true, salarie: true, famille: false },
  travaux: { presidente: true, admin: true, tresorier: true, bureau: true, ca: false, coordinateur: true, secretaire: true, salarie: true, famille: false }
};

const defaultState = {
  isAuthenticated: false,
  authenticatedRole: "",
  lastLoginProfile: "presidente",
  currentProfile: "presidente",
  previewMember: false,
  activeTab: "dashboard",
  customLogo: "",
  supaConfig: { url: "", key: "", recordId: "petit_escargot_main", autoSync: true },
  profilePasswords: {
    presidente: "celine2026",
    admin: "admin2026",
    tresorier: "tresorier2026",
    bureau: "bureau2026",
    ca: "ca2026",
    coordinateur: "coord2026",
    secretaire: "sec2026",
    salarie: "salarie2026",
    famille: "famille2026"
  },
  permissions: JSON.parse(JSON.stringify(DEFAULT_PERMISSIONS)),
  rhDocs: [
    { id: "rh1", category: "Règlement intérieur", title: "Règlement intérieur de la structure", note: "Version applicable à l'ensemble de l'équipe.", fileName: "", fileData: "", date: "2026-09-01" },
    { id: "rh2", category: "Dispense mutuelle", title: "Attestation de refus / dispense mutuelle", note: "Formulaire annuel à compléter avec justificatif.", fileName: "", fileData: "", date: "2026-09-01" },
    { id: "rh3", category: "Fiches de poste", title: "Fiches de poste — Emplois repères", note: "Référentiel des missions par emploi repère.", fileName: "", fileData: "", date: "2026-09-01" },
    { id: "rh4", category: "Grilles de compétences", title: "Grille d'entretien professionnel annuel", note: "Support d'évaluation et d'évolution professionnelle.", fileName: "", fileData: "", date: "2026-09-01" }
  ],
  meetings: [
    { id: "m1", type: "Conseil d'Administration", date: "2026-12-15", title: "Préparation du bilan de fin d'année", summary: "Ordre du jour : renouvellement des contrats, point trésorerie et travaux." }
  ],
  familyAlerts: [
    { id: "fa1", deadline: "2026-12-18", title: "Renouvellement des contrats annuels", message: "Merci de déposer votre dossier complet signé avant la date limite indiquée." }
  ],
  familyDocs: [
    { id: "fd1", group: "Documents généraux", title: "Projet pédagogique 2026-2027", mode: "readonly", content: "Projet éducatif et pédagogique de l'Association Petit Escargot : respect du rythme de chaque enfant, accueil bienveillant et coéducation avec les familles.", fileName: "", fileData: "" },
    { id: "fd2", group: "Action requise des parents", title: "Règlement intérieur à signer", mode: "download", content: "Document à consulter, imprimer ou télécharger, signer et remettre à la direction.", fileName: "", fileData: "" }
  ],
  adherents: [
    { id: "a1", name: "Administrateur", role: "Administrateur du site", address: "", job: "", paidDate: "", paidMode: "", competences: ["Membre du bureau", "Membre du CA", "Membre usager"] },
    { id: "a2", name: "Céline Combre", role: "Présidente", address: "", job: "", paidDate: "", paidMode: "", competences: ["Membre du bureau", "Membre du CA", "Membre usager"] }
  ],
  events: [],
  treasury: [],
  shoppingDate: "",
  shoppingItems: [],
  works: [],
  lastMinuteInfos: [
    {
      id: "info_init_1",
      title: "Bienvenue dans Dernières infos et événements à venir",
      author: "Céline Combre (Présidente)",
      authorRole: "presidente",
      createdAt: new Date().toISOString(),
      commentDurationMinutes: 1440,
      comments: [
        {
          id: "c_init_1",
          author: "Céline Combre (Présidente)",
          text: "Les commentaires publiés sur cette info restent visibles selon la durée choisie lors de leur rédaction.",
          createdAt: new Date().toISOString(),
          displayDurationMinutes: 1440
        }
      ]
    }
  ],
  expiredCommentMode: "badge"
};

function loadState() {
  const base = JSON.parse(JSON.stringify(defaultState));
  try {
    const sess = JSON.parse(localStorage.getItem(STORAGE_PREFIX + "session") || "{}");
    if (typeof sess.isAuthenticated === "boolean") base.isAuthenticated = sess.isAuthenticated;
    if (sess.authenticatedRole) base.authenticatedRole = sess.authenticatedRole;
    if (sess.lastLoginProfile) base.lastLoginProfile = sess.lastLoginProfile;
    if (sess.currentProfile) base.currentProfile = sess.currentProfile;
    if (typeof sess.previewMember === "boolean") base.previewMember = sess.previewMember;
    if (sess.activeTab) base.activeTab = sess.activeTab;
  } catch (e) {}

  let legacy = null;
  try {
    const rawLegacy = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (rawLegacy) legacy = JSON.parse(rawLegacy);
  } catch (e) {}

  Object.keys(MODULE_DEFINITIONS).forEach(modKey => {
    const def = MODULE_DEFINITIONS[modKey];
    let loadedMod = null;
    try {
      const rawMod = localStorage.getItem(STORAGE_PREFIX + modKey);
      if (rawMod) loadedMod = JSON.parse(rawMod);
    } catch (e) {}

    def.keys.forEach(k => {
      if (loadedMod && Object.prototype.hasOwnProperty.call(loadedMod, k)) {
        if (k === "permissions" || k === "profilePasswords") {
          base[k] = Object.assign({}, base[k], loadedMod[k]);
        } else {
          base[k] = loadedMod[k];
        }
      } else if (legacy && Object.prototype.hasOwnProperty.call(legacy, k)) {
        base[k] = legacy[k];
      }
    });
  });

  Object.keys(DEFAULT_PERMISSIONS).forEach(tabId => {
    if (!base.permissions[tabId]) base.permissions[tabId] = {};
    Object.keys(DEFAULT_PERMISSIONS[tabId]).forEach(roleKey => {
      if (typeof base.permissions[tabId][roleKey] !== "boolean") {
        base.permissions[tabId][roleKey] = DEFAULT_PERMISSIONS[tabId][roleKey];
      }
    });
  });

  if (!base.customLogo) {
    try {
      const logoBak = localStorage.getItem(LOGO_BACKUP_KEY);
      if (logoBak) base.customLogo = logoBak;
    } catch (e) {}
  }
  if ((!base.supaConfig || (!base.supaConfig.url && !base.supaConfig.key)) && supaConfig && (supaConfig.url || supaConfig.key)) {
    base.supaConfig = Object.assign({}, supaConfig);
  }
  try {
    const params = new URLSearchParams(window.location.search);
    const urlProf = (params.get("profil") || "").trim().toLowerCase();
    if (urlProf && PROFILES[urlProf]) {
      base.currentProfile = urlProf;
    }
  } catch (e) {}
  return base;
}

let state = loadState();
let editingAdherentId = null;
let editingWorkId = null;
let resetArmed = false;
let burgerOpen = false;

function saveSessionLocal() {
  try {
    localStorage.setItem(STORAGE_PREFIX + "session", JSON.stringify({
      isAuthenticated: !!state.isAuthenticated,
      authenticatedRole: state.authenticatedRole || "",
      lastLoginProfile: state.lastLoginProfile || "presidente",
      currentProfile: state.currentProfile,
      previewMember: state.previewMember,
      activeTab: state.activeTab
    }));
  } catch (e) {}
}

function saveModule(modKey) {
  saveSessionLocal();
  if (modKey && MODULE_DEFINITIONS[modKey]) {
    scheduleModuleSync(modKey);
    return;
  }
  Object.keys(MODULE_DEFINITIONS).forEach(m => scheduleModuleSync(m));
}

function saveState() {
  saveSessionLocal();
  const tabToMod = {
    dernieres_infos: "dernieres_infos",
    rh: "rh",
    reunions: "reunions",
    familles: "familles",
    adherents: "adherents",
    evenements: "evenements",
    tresorerie: "tresorerie",
    courses: "courses",
    travaux: "travaux",
    matrice: "gouvernance",
    parametres: "gouvernance"
  };
  const activeMod = tabToMod[state.activeTab];
  if (activeMod) {
    scheduleModuleSync(activeMod);
  } else {
    Object.keys(MODULE_DEFINITIONS).forEach(m => saveModuleLocal(m));
  }
}

function effectiveProfile() {
  if (state.previewMember) return "famille";
  return state.currentProfile || "presidente";
}

function isValidator() {
  if (state.previewMember) return false;
  return state.currentProfile === "presidente" || state.currentProfile === "admin";
}

function canAccessTab(tabId) {
  if (tabId === "dashboard") return true;
  if (tabId === "parametres" || tabId === "matrice") return isValidator();
  const p = effectiveProfile();
  if (p === "presidente" || p === "admin") return true;
  return !!(state.permissions[tabId] && state.permissions[tabId][p]);
}

function defaultSvgLogo() {
  return `<svg viewBox="0 0 120 120" width="56" height="56" aria-hidden="true">
    <circle cx="60" cy="60" r="44" fill="none" stroke="#c7a354" stroke-width="2.2"/>
    <circle cx="60" cy="60" r="41" fill="none" stroke="#dcc07a" stroke-width="0.9"/>
    <path d="M27 72 Q42 75 56 71 Q74 68 88 73 Q95 75 99 72" fill="none" stroke="#4f5659" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M77 71 C77 56, 56 50, 49 60 C44 67, 50 74, 58 72 C65 70, 66 61, 60 58" fill="none" stroke="#4f5659" stroke-width="3.2" stroke-linecap="round"/>
    <circle cx="58" cy="64" r="4.5" fill="#181b1c"/>
  </svg>`;
}

function renderLogo() {
  const box = document.getElementById("headerLogo");
  if (!box) return;
  if (state.customLogo) {
    try { localStorage.setItem(LOGO_BACKUP_KEY, state.customLogo); } catch (e) {}
    box.innerHTML = `<img src="${state.customLogo}" alt="Logo Association Petit Escargot" onerror="this.parentElement.innerHTML=defaultSvgLogo()">`;
  } else {
    box.innerHTML = defaultSvgLogo();
  }
}

function esc(str) {
  return String(str || "").replace(/[&<>"']/g, s => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[s]));
}

function openModal(title, html) {
  document.getElementById("modalTitle").textContent = title;
  document.getElementById("modalBody").innerHTML = html;
  document.getElementById("docModal").classList.add("open");
}

function closeModal() {
  document.getElementById("docModal").classList.remove("open");
}

function positionBurgerMenu() {
  const menu = document.getElementById("burgerMenu");
  const btn = document.getElementById("burgerBtn");
  if (!menu || !btn) return;
  const rect = btn.getBoundingClientRect();
  const pad = 12;
  const maxW = Math.min(290, window.innerWidth - pad * 2);
  menu.style.width = maxW + "px";
  const topPos = Math.min(window.innerHeight - 120, Math.max(12, rect.bottom + 8));
  menu.style.top = topPos + "px";
  const rightOffset = Math.max(pad, window.innerWidth - rect.right);
  const clampedRight = Math.min(window.innerWidth - maxW - pad, rightOffset);
  menu.style.right = Math.max(pad, clampedRight) + "px";
  menu.style.left = "auto";
  menu.style.maxHeight = Math.max(180, window.innerHeight - topPos - pad) + "px";
}

function toggleBurgerMenu(event) {
  if (event) event.stopPropagation();
  burgerOpen = !burgerOpen;
  const menu = document.getElementById("burgerMenu");
  const btn = document.getElementById("burgerBtn");
  if (burgerOpen) positionBurgerMenu();
  if (menu) menu.classList.toggle("open", burgerOpen);
  if (btn) btn.setAttribute("aria-expanded", burgerOpen ? "true" : "false");
}

window.addEventListener("resize", function() {
  if (burgerOpen) positionBurgerMenu();
});

document.addEventListener("click", function(e) {
  if (!burgerOpen) return;
  const wrap = document.querySelector(".burger-wrap");
  if (wrap && !wrap.contains(e.target)) {
    burgerOpen = false;
    const menu = document.getElementById("burgerMenu");
    const btn = document.getElementById("burgerBtn");
    if (menu) menu.classList.remove("open");
    if (btn) btn.setAttribute("aria-expanded", "false");
  }
});

function isRealValidatorSession() {
  const authRole = state.authenticatedRole || state.currentProfile;
  return authRole === "presidente" || authRole === "admin";
}

function changeProfile(val) {
  if (!isRealValidatorSession()) {
    render();
    return;
  }
  state.currentProfile = val;
  if (val !== "presidente" && val !== "admin") state.previewMember = false;
  if (!canAccessTab(state.activeTab)) state.activeTab = "dashboard";
  saveSessionLocal();
  render();
}

function togglePreview() {
  if (state.currentProfile !== "presidente" && state.currentProfile !== "admin") return;
  state.previewMember = !state.previewMember;
  if (!canAccessTab(state.activeTab)) state.activeTab = "dashboard";
  saveState();
  render();
}

function goTab(tabId) {
  burgerOpen = false;
  if (!canAccessTab(tabId)) {
    alert("Accès restreint : cet onglet nécessite la validation de Céline Combre (Présidente) ou de l'Administrateur.");
    return;
  }
  state.activeTab = tabId;
  saveSessionLocal();
  render();
  if (supaConfig.url && supaConfig.key && MODULE_DEFINITIONS[tabId] && !dirtyModules.has(tabId)) {
    pullModuleFromSupabase(tabId, true, false);
  }
}

function renderBurgerMenu() {
  const menu = document.getElementById("burgerMenu");
  if (!menu) return;
  let html = `<button type="button" role="menuitem" class="burger-item ${state.activeTab === "dashboard" ? "active" : ""}" onclick="goTab('dashboard')">🏠 Tableau de bord</button>`;
  html += `<div class="burger-sep"></div>`;
  TABS.forEach(t => {
    const ok = canAccessTab(t.id);
    const activeCls = state.activeTab === t.id ? "active" : "";
    const lockedCls = ok ? "" : "locked-card";
    html += `<button type="button" role="menuitem" class="burger-item ${activeCls} ${lockedCls}" onclick="goTab('${t.id}')">${t.icon} ${esc(t.title)}${ok ? "" : " 🔒"}</button>`;
  });
  if (isValidator()) {
    html += `<div class="burger-sep"></div>`;
    html += `<button type="button" role="menuitem" class="burger-item ${state.activeTab === "matrice" ? "active" : ""}" onclick="goTab('matrice')">🔐 Matrice des droits</button>`;
    html += `<button type="button" role="menuitem" class="burger-item ${state.activeTab === "parametres" ? "active" : ""}" onclick="goTab('parametres')">⚙️ Paramètres</button>`;
  }
  menu.innerHTML = html;
  menu.classList.toggle("open", burgerOpen);
  if (burgerOpen) positionBurgerMenu();
}

function renderDashboard() {
  return `<div class="dashboard-stack" data-ui-version="v7">
    ${TABS.map(t => {
      const ok = canAccessTab(t.id);
      return `<div class="dash-card ${t.accent ? "accent-gold" : ""} ${ok ? "" : "locked-card"}" onclick="goTab('${t.id}')">
        <div class="dash-card-main">
          <div class="dash-icon" aria-hidden="true">${t.icon}</div>
          <div>
            <h3>${esc(t.title)}</h3>
            <p>${esc(t.desc)}</p>
          </div>
        </div>
        <span class="pill ${ok ? "ok" : "locked"}">${ok ? "Accès autorisé" : "Validation requise"}</span>
      </div>`;
    }).join("")}
  </div>`;
}

function deleteItem(collection, id) {
  state[collection] = state[collection].filter(x => x.id !== id);
  const modKey = KEY_TO_MODULE[collection];
  saveModule(modKey);
  render();
}

function downloadCsv(filename, rows) {
  const csv = rows.map(r => r.map(v => '"' + String(v || "").replace(/"/g, '""') + '"').join(";")).join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
}

function bindDropzone(dzId, handler) {
  const dz = document.getElementById(dzId);
  if (!dz) return;
  dz.addEventListener("dragover", e => { e.preventDefault(); dz.classList.add("dragover"); });
  dz.addEventListener("dragleave", () => dz.classList.remove("dragover"));
  dz.addEventListener("drop", e => {
    e.preventDefault();
    dz.classList.remove("dragover");
    if (e.dataTransfer.files && e.dataTransfer.files[0]) handler(e.dataTransfer.files[0]);
  });
}

function bindDragDrop() {
  bindDropzone("rhDropzone", handleRhFile);
  bindDropzone("trDropzone", handleTreasuryFile);
}

function render() {
  renderLogo();
  const topControls = document.querySelector("header.topbar .controls");
  const main = document.getElementById("mainContent");
  if (!main) return;
  if (!state.isAuthenticated) {
    if (topControls) topControls.style.display = "none";
    main.innerHTML = typeof renderLoginScreen === "function"
      ? renderLoginScreen()
      : '<div class="panel">Module connexion.js manquant dans modules/.</div>';
    return;
  }
  if (topControls) topControls.style.display = "";

  const canSwitchProfile = isRealValidatorSession();
  const sel = document.getElementById("profileSelect");
  const lockedBadge = document.getElementById("profileLockedBadge");
  if (sel) {
    sel.value = state.currentProfile;
    sel.style.display = canSwitchProfile ? "" : "none";
    sel.disabled = !canSwitchProfile;
  }
  if (lockedBadge) {
    if (canSwitchProfile) {
      lockedBadge.style.display = "none";
    } else {
      const profLabel = PROFILES[state.currentProfile] ? PROFILES[state.currentProfile].label : state.currentProfile;
      lockedBadge.style.display = "inline-flex";
      lockedBadge.innerHTML = `🔒 ${esc(profLabel)}`;
    }
  }
  const prevBtn = document.getElementById("previewToggleBtn");
  if (prevBtn) {
    prevBtn.style.display = canSwitchProfile ? "" : "none";
    prevBtn.textContent = state.previewMember ? "Aperçu adhérent : ON" : "Aperçu adhérent : OFF";
  }
  renderBurgerMenu();

  if (!canAccessTab(state.activeTab)) state.activeTab = "dashboard";

  try {
    switch (state.activeTab) {
      case "dernieres_infos": main.innerHTML = renderDernieresInfos(); break;
      case "rh": main.innerHTML = renderRH(); bindDragDrop(); break;
      case "reunions": main.innerHTML = renderReunions(); break;
      case "familles": main.innerHTML = renderFamilles(); break;
      case "adherents": main.innerHTML = renderAdherents(); break;
      case "evenements": main.innerHTML = renderEvenements(); break;
      case "tresorerie": main.innerHTML = renderTresorerie(); bindDragDrop(); break;
      case "courses": main.innerHTML = renderCourses(); break;
      case "travaux": main.innerHTML = renderTravaux(); break;
      case "matrice": main.innerHTML = renderMatrice(); break;
      case "parametres": main.innerHTML = renderParametres(); break;
      default: main.innerHTML = renderDashboard();
    }
  } catch (err) {
    console.error("Render error:", err);
    main.innerHTML = `<div class="panel"><h3>Erreur d'affichage</h3><p>${esc(err && err.message ? err.message : String(err))}</p><button type="button" onclick="state.activeTab='dashboard';render();">Retour au tableau de bord</button></div>`;
  }
}


const SNAPSHOT_STORAGE_KEY = "petit_escargot_snapshots_v1";
const SNAPSHOT_INTERVAL_MS = 3 * 60 * 1000;
const SNAPSHOT_MAX_COUNT = 10;

function getSnapshots() {
  try {
    const raw = localStorage.getItem(SNAPSHOT_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function createLocalSnapshot(reason) {
  try {
    const snapshots = getSnapshots();
    const payload = {};
    Object.keys(MODULE_DEFINITIONS).forEach(modKey => {
      payload[modKey] = extractModulePayload(modKey);
    });
    const entry = {
      id: "snap_" + Date.now(),
      createdAt: new Date().toISOString(),
      reason: reason || "auto",
      profile: effectiveProfile(),
      modules: payload
    };
    const next = [entry].concat(snapshots).slice(0, SNAPSHOT_MAX_COUNT);
    localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(next));
    return entry;
  } catch (e) {
    console.warn("Snapshot local impossible (quota):", e);
    return null;
  }
}

function restoreSnapshot(snapshotId) {
  const snapshots = getSnapshots();
  const snap = snapshots.find(s => s.id === snapshotId);
  if (!snap || !snap.modules) {
    alert("Sauvegarde introuvable.");
    return false;
  }
  if (!confirm("Restaurer la sauvegarde du " + new Date(snap.createdAt).toLocaleString("fr-FR") + " ?")) {
    return false;
  }
  Object.keys(MODULE_DEFINITIONS).forEach(modKey => {
    if (snap.modules[modKey]) {
      applyModulePayload(modKey, snap.modules[modKey]);
      dirtyModules.add(modKey);
    }
  });
  saveSessionLocal();
  render();
  if (supaConfig.url && supaConfig.key && supaConfig.autoSync !== false) {
    pushAllModulesToSupabase();
  }
  alert("Sauvegarde restaurée.");
  return true;
}

function downloadSnapshotJson(snapshotId) {
  const snapshots = getSnapshots();
  const snap = snapshotId ? snapshots.find(s => s.id === snapshotId) : snapshots[0];
  if (!snap) {
    alert("Aucune sauvegarde disponible.");
    return;
  }
  const blob = new Blob([JSON.stringify(snap, null, 2)], { type: "application/json;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "petit-escargot-sauvegarde-" + snap.id + ".json";
  a.click();
}

setInterval(function() {
  if (!state || !state.isAuthenticated) return;
  createLocalSnapshot("auto_3min");
}, SNAPSHOT_INTERVAL_MS);

const SUPABASE_AUTO_PULL_INTERVAL_MS = 20000;
let supaRealtimeChannel = null;
let isSyncingFromCloud = false;

function startSupabaseRealtimeSync() {
  if (!supaClient || typeof supaClient.channel !== "function") return;
  try {
    if (supaRealtimeChannel && typeof supaClient.removeChannel === "function") {
      supaClient.removeChannel(supaRealtimeChannel);
    }
    const spaceId = supaConfig.recordId || "petit_escargot_main";
    supaRealtimeChannel = supaClient
      .channel("assoc_modules_" + spaceId)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "association_modules",
          filter: "space_id=eq." + spaceId
        },
        function(payload) {
          const row = payload && (payload.new || payload.record);
          if (!row || !row.module_key || !row.data) return;
          if (dirtyModules.has(row.module_key)) return;
          isSyncingFromCloud = true;
          try {
            applyModulePayload(row.module_key, row.data);
            if (!isUserEditingForm()) {
              render();
            } else {
              window.__petitEscargotPendingRender = true;
            }
            setSupaStatus("ok", "☁️ Synchro temps réel (" + new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) + ")");
          } finally {
            isSyncingFromCloud = false;
          }
        }
      )
      .subscribe();
  } catch (e) {
    console.warn("Realtime Supabase indisponible, repli sur synchronisation périodique:", e);
  }
}

async function autoSyncFromSupabaseIfNeeded() {
  if (!supaConfig || !supaConfig.url || !supaConfig.key) return;
  if (supaConfig.autoSync === false) return;
  if (isUserEditingForm()) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    setSupaStatus("err", "⚠️ Hors ligne");
    return;
  }
  if (!supaClient) {
    initSupabaseClient();
    startSupabaseRealtimeSync();
  }
  if (isSyncingFromCloud) return;
  isSyncingFromCloud = true;
  try {
    if (dirtyModules.size > 0) {
      for (const m of Array.from(dirtyModules)) {
        await pushModuleToSupabase(m);
      }
    }
    await pullStateFromSupabase(true, false);
  } finally {
    isSyncingFromCloud = false;
  }
}

setInterval(function() {
  if (!state || !state.isAuthenticated) return;
  autoSyncFromSupabaseIfNeeded();
}, SUPABASE_AUTO_PULL_INTERVAL_MS);

if (typeof document !== "undefined" && document.addEventListener) {
  document.addEventListener("visibilitychange", function() {
    if (document.visibilityState === "visible" && state && state.isAuthenticated) {
      autoSyncFromSupabaseIfNeeded();
    }
  });
}

if (typeof window !== "undefined" && window.addEventListener) {
  window.addEventListener("online", function() {
    if (state && state.isAuthenticated) {
      autoSyncFromSupabaseIfNeeded();
    }
  });
}


function canEditLogo() {
  if (!state || !state.isAuthenticated) return false;
  if (state.previewMember) return false;
  const authRole = state.authenticatedRole || state.currentProfile;
  const activeProf = effectiveProfile();
  return (authRole === "presidente" || authRole === "admin") && (activeProf === "presidente" || activeProf === "admin");
}

function syncLogoControlsForRoles() {
  if (typeof document === "undefined" || !document.querySelectorAll) return;
  const allowed = canEditLogo();
  const inputs = document.querySelectorAll('input[type="file"][id*="logo" i], input[type="file"][name*="logo" i], input[type="file"][data-logo-upload]');
  inputs.forEach(inp => {
    inp.disabled = !allowed;
    if (allowed) {
      inp.removeAttribute("disabled");
      inp.style.pointerEvents = "auto";
      inp.style.opacity = "1";
    } else {
      inp.setAttribute("disabled", "disabled");
      inp.style.pointerEvents = "none";
      inp.style.opacity = "0.5";
    }
  });
  const buttons = document.querySelectorAll('button[id*="logo" i], button[data-logo-action], [data-logo-upload-btn]');
  buttons.forEach(btn => {
    btn.disabled = !allowed;
    if (allowed) {
      btn.removeAttribute("disabled");
      btn.style.pointerEvents = "auto";
      btn.style.opacity = "1";
    } else {
      btn.setAttribute("disabled", "disabled");
      btn.style.pointerEvents = "none";
      btn.style.opacity = "0.5";
    }
  });
}

function handleLogoFileInputChange(event) {
  if (!canEditLogo()) {
    alert("Seuls les profils Présidente et Administrateur peuvent modifier le logo.");
    return;
  }
  const input = event && event.target ? event.target : null;
  const file = input && input.files && input.files[0] ? input.files[0] : null;
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(e) {
    const dataUrl = e && e.target ? e.target.result : "";
    if (typeof dataUrl === "string" && dataUrl) {
      setCustomLogoAndSync(dataUrl);
    }
  };
  reader.readAsDataURL(file);
}

function bindAutomaticLogoUploadListeners() {
  if (typeof document === "undefined" || !document.querySelectorAll) return;
  const candidates = document.querySelectorAll('input[type="file"][id*="logo" i], input[type="file"][name*="logo" i], input[type="file"][data-logo-upload]');
  candidates.forEach(inp => {
    if (inp.dataset.autoLogoBound === "1") return;
    inp.dataset.autoLogoBound = "1";
    inp.addEventListener("change", handleLogoFileInputChange);
  });
}


const DEFAULT_RH_CATEGORIES = [
  "Règlement intérieur",
  "Dispense mutuelle",
  "Fiches de poste",
  "Grilles de compétences",
  "Demande de congés",
  "Autre"
];

function ensureRhCategoryOptions() {
  if (typeof document === "undefined" || !document.querySelectorAll) return;
  const selects = document.querySelectorAll(
    'select#rhCategory, select#rhCat, select[name*="category" i][id*="rh" i], select[name*="categorie" i], select[data-rh-category]'
  );
  let targets = Array.from(selects);
  if (targets.length === 0 && state && state.activeTab === "rh") {
    targets = Array.from(document.querySelectorAll("select")).filter(sel => {
      const texts = Array.from(sel.options).map(o => (o.textContent || "").trim().toLowerCase());
      return texts.some(t => t.includes("règlement intérieur") || t.includes("reglement interieur") || t.includes("dispense mutuelle") || t.includes("fiches de poste"));
    });
  }
  targets.forEach(sel => {
    const existing = Array.from(sel.options).map(o => (o.value || o.textContent || "").trim().toLowerCase());
    ["Demande de congés", "Autre"].forEach(label => {
      if (!existing.includes(label.toLowerCase())) {
        const opt = document.createElement("option");
        opt.value = label;
        opt.textContent = label;
        sel.appendChild(opt);
      }
    });
  });
}


function isUserEditingForm() {
  if (typeof document === "undefined") return false;
  const active = document.activeElement;
  if (active && /^(INPUT|TEXTAREA|SELECT)$/i.test(active.tagName)) {
    return true;
  }
  const fileInputs = document.querySelectorAll('input[type="file"]');
  for (const inp of fileInputs) {
    if (inp.files && inp.files.length > 0) return true;
  }
  return false;
}

const _petitEscargotBaseRender = render;
render = function() {
  window.__petitEscargotPendingRender = false;
  _petitEscargotBaseRender();
  syncLogoControlsForRoles();
  bindAutomaticLogoUploadListeners();
  ensureRhCategoryOptions();
};

if (typeof document !== "undefined" && document.addEventListener) {
  document.addEventListener("focusout", function() {
    setTimeout(function() {
      if (window.__petitEscargotPendingRender && !isUserEditingForm()) {
        render();
      }
    }, 500);
  });
}

// Synchronisation globale automatique : tout changement de module est poussé vers Supabase
const _petitEscargotBaseSaveState = saveState;
saveState = function() {
  _petitEscargotBaseSaveState();
  if (supaConfig && supaConfig.url && supaConfig.key && supaConfig.autoSync !== false) {
    const tabToMod = {
      dernieres_infos: "dernieres_infos",
      rh: "rh",
      reunions: "reunions",
      familles: "familles",
      adherents: "adherents",
      evenements: "evenements",
      tresorerie: "tresorerie",
      courses: "courses",
      travaux: "travaux",
      matrice: "gouvernance",
      parametres: "gouvernance"
    };
    const activeMod = tabToMod[state.activeTab];
    if (activeMod) {
      dirtyModules.add(activeMod);
      clearTimeout(moduleSyncTimers[activeMod]);
      moduleSyncTimers[activeMod] = setTimeout(() => {
        pushModuleToSupabase(activeMod);
      }, 250);
    }
  }
};

render();
initSupabaseClient();
if (supaConfig.url && supaConfig.key) {
  startSupabaseRealtimeSync();
  pullStateFromSupabase(true, false);
}


const RH_DRAFT_KEY = "petit_escargot_rh_draft_v1";
window.__rhDraftActive = false;

function isRhFormField(el) {
  if (!el || !el.closest) return false;
  if (el.closest("#rhForm, [data-rh-form], .rh-form")) return true;
  const id = (el.id || "").toLowerCase();
  const name = (el.name || "").toLowerCase();
  return id.includes("rh") || name.includes("rh");
}

function readRhDraftFromDom() {
  if (typeof document === "undefined") return null;
  const inputs = Array.from(document.querySelectorAll("input, textarea, select")).filter(isRhFormField);
  if (!inputs.length) return null;
  const draft = { fields: {}, hasContent: false, updatedAt: Date.now() };
  inputs.forEach((el, idx) => {
    const key = el.id || el.name || ("rh_field_" + idx);
    if (el.type === "file") {
      if (el.files && el.files.length > 0) {
        draft.hasContent = true;
        draft.fields[key] = { type: "file", name: el.files[0].name || "" };
      }
    } else if (el.type === "checkbox" || el.type === "radio") {
      draft.fields[key] = { type: el.type, checked: !!el.checked };
      if (el.checked) draft.hasContent = true;
    } else {
      draft.fields[key] = { type: el.tagName.toLowerCase(), value: el.value || "" };
      if ((el.value || "").trim().length > 0) draft.hasContent = true;
    }
  });
  return draft;
}

function saveRhDraft() {
  try {
    const draft = readRhDraftFromDom();
    if (!draft || !draft.hasContent) {
      window.__rhDraftActive = false;
      sessionStorage.removeItem(RH_DRAFT_KEY);
      return;
    }
    window.__rhDraftActive = true;
    sessionStorage.setItem(RH_DRAFT_KEY, JSON.stringify(draft));
  } catch (e) {}
}

function restoreRhDraft() {
  try {
    const raw = sessionStorage.getItem(RH_DRAFT_KEY);
    if (!raw) return;
    const draft = JSON.parse(raw);
    if (!draft || !draft.fields) return;
    const inputs = Array.from(document.querySelectorAll("input, textarea, select")).filter(isRhFormField);
    inputs.forEach((el, idx) => {
      const key = el.id || el.name || ("rh_field_" + idx);
      const saved = draft.fields[key];
      if (!saved) return;
      if (saved.type === "checkbox" || saved.type === "radio") {
        el.checked = !!saved.checked;
      } else if (saved.type !== "file" && typeof saved.value === "string" && !el.value) {
        el.value = saved.value;
      }
    });
    window.__rhDraftActive = !!draft.hasContent;
  } catch (e) {}
}

function clearRhDraft() {
  window.__rhDraftActive = false;
  try { sessionStorage.removeItem(RH_DRAFT_KEY); } catch (e) {}
}

const _origIsUserEditingForm = isUserEditingForm;
isUserEditingForm = function() {
  if (window.__rhDraftActive) return true;
  return _origIsUserEditingForm();
};

if (typeof document !== "undefined" && document.addEventListener) {
  document.addEventListener("input", function(e) {
    if (isRhFormField(e.target)) saveRhDraft();
  }, true);
  document.addEventListener("change", function(e) {
    if (isRhFormField(e.target)) saveRhDraft();
  }, true);
  document.addEventListener("submit", function(e) {
    if (isRhFormField(e.target)) clearRhDraft();
  }, true);
  document.addEventListener("click", function(e) {
    const btn = e.target && e.target.closest ? e.target.closest("button") : null;
    if (!btn) return;
    const txt = (btn.textContent || "").toLowerCase();
    if (isRhFormField(btn) && (txt.includes("ajouter") || txt.includes("enregistrer") || txt.includes("valider"))) {
      setTimeout(clearRhDraft, 300);
    }
  }, true);
}

const _v12Render = render;
render = function() {
  _v12Render();
  if (state && state.activeTab === "rh") {
    restoreRhDraft();
  }
};


function normalizeMeetingTypeDropdown() {
  if (typeof document === "undefined" || !document.querySelectorAll) return;
  if (!state || state.activeTab !== "reunions") return;

  const selects = Array.from(document.querySelectorAll("select"));
  selects.forEach(sel => {
    const options = Array.from(sel.options);
    const texts = options.map(o => (o.textContent || "").trim().toLowerCase());
    const isMeetingSelect =
      sel.id.toLowerCase().includes("meeting") ||
      sel.id.toLowerCase().includes("reunion") ||
      (sel.name || "").toLowerCase().includes("meeting") ||
      (sel.name || "").toLowerCase().includes("reunion") ||
      texts.some(t =>
        t.includes("conseil d'administration") ||
        t.includes("conseil d administration") ||
        t.includes("assemblée générale") ||
        t.includes("assemblee generale") ||
        t.includes("réunion d'équipe") ||
        t.includes("reunion d'equipe") ||
        t.includes("réunion d équipe")
      );
    if (!isMeetingSelect) return;

    // Remove "Réunion d'équipe"
    Array.from(sel.options).forEach(opt => {
      const val = ((opt.value || "") + " " + (opt.textContent || "")).toLowerCase();
      if (val.includes("équipe") || val.includes("equipe")) {
        opt.remove();
      }
    });

    // Fix spelling in existing options
    Array.from(sel.options).forEach(opt => {
      let t = (opt.textContent || "").trim();
      t = t.replace(/assemblée\s+général(?!e)/gi, "Assemblée générale");
      t = t.replace(/assemblee\s+general(?!e)/gi, "Assemblée générale");
      t = t.replace(/évènement/gi, "événement");
      t = t.replace(/evenement/gi, "événement");
      t = t.replace(/reunion/gi, "Réunion");
      t = t.replace(/conseil\s+d\s+administration/gi, "Conseil d'Administration");
      opt.textContent = t;
    });

    // Ensure "Assemblée générale extraordinaire" exists
    const hasAGE = Array.from(sel.options).some(o => {
      const t = (o.textContent || "").toLowerCase();
      return t.includes("extraordinaire");
    });
    if (!hasAGE) {
      const opt = document.createElement("option");
      opt.value = "Assemblée générale extraordinaire";
      opt.textContent = "Assemblée générale extraordinaire";
      sel.appendChild(opt);
    }
  });
}

function fixVisibleFrenchTypos() {
  if (typeof document === "undefined" || !document.createTreeWalker) return;
  const root = document.getElementById("mainContent") || document.body;
  if (!root) return;
  const replacements = [
    [/\bévènements\b/gi, (m) => m[0] === "É" ? "Événements" : "événements"],
    [/\bévènement\b/gi, (m) => m[0] === "É" ? "Événement" : "événement"],
    [/\bassemblée\s+général(?!e)\b/gi, (m) => m[0] === "A" ? "Assemblée générale" : "assemblée générale"],
    [/\bassemblee\s+general(?!e)\b/gi, (m) => m[0] === "A" ? "Assemblée générale" : "assemblée générale"],
    [/\bvie\s+de\s+l\s+association\b/gi, "Vie de l'association"],
    [/\bressource\s+humaine\b/gi, "Ressources Humaines"]
  ];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
  let node;
  while ((node = walker.nextNode())) {
    const parentTag = node.parentElement ? node.parentElement.tagName : "";
    if (/^(SCRIPT|STYLE|INPUT|TEXTAREA)$/i.test(parentTag)) continue;
    let txt = node.nodeValue;
    if (!txt) continue;
    let changed = false;
    replacements.forEach(([regex, rep]) => {
      const next = txt.replace(regex, rep);
      if (next !== txt) {
        txt = next;
        changed = true;
      }
    });
    if (changed) node.nodeValue = txt;
  }
}

const _v13Render = render;
render = function() {
  _v13Render();
  normalizeMeetingTypeDropdown();
  fixVisibleFrenchTypos();
};


const DEFAULT_ASSOC_CATEGORIES = [
  "AG",
  "AG extraordinaire",
  "Conseil d'administration",
  "Bureau",
  "Règlement intérieur",
  "Statuts",
  "Bilans comptables",
  "Autre"
];

function canEditAssocDocs() {
  if (!state || !state.isAuthenticated) return false;
  if (state.previewMember) return false;
  const authRole = state.authenticatedRole || state.currentProfile;
  const activeProf = effectiveProfile();
  const allowedRoles = ["presidente", "secretaire", "admin"];
  return allowedRoles.includes(authRole) && allowedRoles.includes(activeProf);
}

function getAssocDocsList() {
  if (!state) return [];
  if (!Array.isArray(state.meetings)) state.meetings = [];
  return state.meetings;
}

window.__assocSearchQuery = "";
window.__assocSearchCategory = "";

function setAssocSearchQuery(val) {
  window.__assocSearchQuery = String(val || "");
  renderAssocDocsListOnly();
}

function setAssocSearchCategory(val) {
  window.__assocSearchCategory = String(val || "");
  renderAssocDocsListOnly();
}

function buildAssocDocsListHtml(docs) {
  const canEdit = canEditAssocDocs();
  const q = (window.__assocSearchQuery || "").trim().toLowerCase();
  const catFilter = (window.__assocSearchCategory || "").trim().toLowerCase();

  const filtered = docs.filter(d => {
    const cat = (d.category || d.type || "Autre").toLowerCase();
    if (catFilter && cat !== catFilter) return false;
    if (!q) return true;
    const hay = [
      d.title || "",
      d.category || d.type || "",
      d.date || "",
      d.note || d.summary || "",
      d.fileName || ""
    ].join(" ").toLowerCase();
    return hay.includes(q);
  });

  if (docs.length === 0) {
    return `<p style="opacity:.75;">Aucun document déposé pour le moment.</p>`;
  }
  if (filtered.length === 0) {
    return `<p style="opacity:.75;">Aucun document ne correspond à votre recherche.</p>`;
  }
  return filtered.map(d => {
    const cat = d.category || d.type || "Autre";
    const desc = d.note || d.summary || "";
    const hasFile = !!d.fileData;
    return `<div class="panel" style="margin-top:12px;display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">
      <div style="flex:1;min-width:220px;">
        <span class="pill ok" style="margin-bottom:6px;display:inline-block;">${esc(cat)}</span>
        <h4 style="margin:4px 0;">${esc(d.title || "Document sans titre")}</h4>
        <p style="margin:4px 0;font-size:0.9rem;opacity:.85;">${esc(d.date || "")}${desc ? " — " + esc(desc) : ""}</p>
        ${hasFile ? `<p style="margin:4px 0;font-size:0.85rem;">📎 ${esc(d.fileName || "Pièce jointe")}</p>` : ""}
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        ${hasFile ? `<a href="${d.fileData}" download="${esc(d.fileName || d.title)}" style="padding:6px 10px;border-radius:6px;border:1px solid #c7a354;text-decoration:none;color:inherit;font-size:0.85rem;">⬇️ Télécharger</a>` : ""}
        <button type="button" onclick="openAssocDoc('${esc(d.id)}')">👁️ Voir</button>
        ${canEdit ? `<button type="button" onclick="deleteAssocDoc('${esc(d.id)}')">🗑️ Supprimer</button>` : ""}
      </div>
    </div>`;
  }).join("");
}

function renderAssocDocsListOnly() {
  const container = document.getElementById("assocDocsListContainer");
  const countEl = document.getElementById("assocDocsCount");
  const docs = getAssocDocsList();
  if (countEl) {
    const q = (window.__assocSearchQuery || "").trim().toLowerCase();
    const catFilter = (window.__assocSearchCategory || "").trim().toLowerCase();
    const filteredCount = docs.filter(d => {
      const cat = (d.category || d.type || "Autre").toLowerCase();
      if (catFilter && cat !== catFilter) return false;
      if (!q) return true;
      return [d.title || "", d.category || d.type || "", d.date || "", d.note || d.summary || "", d.fileName || ""].join(" ").toLowerCase().includes(q);
    }).length;
    countEl.textContent = (q || catFilter) ? `${filteredCount} / ${docs.length}` : String(docs.length);
  }
  if (container) {
    container.innerHTML = buildAssocDocsListHtml(docs);
  }
}

function deleteAssocDoc(id) {
  if (!canEditAssocDocs()) {
    alert("Seules la Présidente, la Secrétaire et l'Administrateur peuvent supprimer des documents dans Vie de l'association.");
    return;
  }
  deleteItem("meetings", id);
}

function handleAssocDocFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(e) {
    window.__pendingAssocDocFile = {
      name: file.name || "document",
      data: e && e.target ? e.target.result : ""
    };
    const lbl = document.getElementById("assocFileLabel");
    if (lbl) lbl.textContent = "Fichier prêt : " + window.__pendingAssocDocFile.name;
    saveAssocDraft();
  };
  reader.readAsDataURL(file);
}

function addAssocDoc() {
  if (!canEditAssocDocs()) {
    alert("Seules la Présidente, la Secrétaire et l'Administrateur peuvent ajouter des documents dans Vie de l'association.");
    return;
  }
  const catEl = document.getElementById("assocCategory");
  const titleEl = document.getElementById("assocTitle");
  const noteEl = document.getElementById("assocNote");
  const dateEl = document.getElementById("assocDate");
  const fileInput = document.getElementById("assocFileInput");

  const category = (catEl ? catEl.value : "AG") || "AG";
  const title = (titleEl ? titleEl.value : "").trim();
  const note = (noteEl ? noteEl.value : "").trim();
  const date = (dateEl && dateEl.value) ? dateEl.value : new Date().toISOString().slice(0, 10);

  if (!title) {
    alert("Veuillez saisir un titre pour le document.");
    return;
  }

  const finalize = function(fileName, fileData) {
    const docs = getAssocDocsList();
    docs.unshift({
      id: "ad_" + Date.now(),
      type: category,
      category: category,
      date: date,
      title: title,
      summary: note,
      note: note,
      fileName: fileName || "",
      fileData: fileData || ""
    });
    window.__pendingAssocDocFile = null;
    clearAssocDraft();
    saveModule("reunions");
    render();
  };

  if (window.__pendingAssocDocFile && window.__pendingAssocDocFile.data) {
    finalize(window.__pendingAssocDocFile.name, window.__pendingAssocDocFile.data);
    return;
  }
  const f = fileInput && fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;
  if (f) {
    const reader = new FileReader();
    reader.onload = function(e) {
      finalize(f.name || "document", e && e.target ? e.target.result : "");
    };
    reader.readAsDataURL(f);
  } else {
    finalize("", "");
  }
}

function openAssocDoc(id) {
  const doc = getAssocDocsList().find(d => d.id === id);
  if (!doc) return;
  let body = `<p><strong>Catégorie :</strong> ${esc(doc.category || doc.type || "Autre")}</p>`;
  body += `<p><strong>Date :</strong> ${esc(doc.date || "")}</p>`;
  if (doc.note || doc.summary) {
    body += `<p>${esc(doc.note || doc.summary)}</p>`;
  }
  if (doc.fileData) {
    body += `<div style="margin-top:12px;"><a href="${doc.fileData}" download="${esc(doc.fileName || doc.title)}" class="btn" style="display:inline-block;padding:8px 14px;border-radius:8px;background:#c7a354;color:#181b1c;text-decoration:none;font-weight:600;">⬇️ Télécharger ${esc(doc.fileName || "le document")}</a></div>`;
  }
  openModal(doc.title || "Document", body);
}

function renderAssocDocsView() {
  const docs = getAssocDocsList();
  const canEdit = canEditAssocDocs();
  const optionsHtml = DEFAULT_ASSOC_CATEGORIES
    .map(c => `<option value="${esc(c)}">${esc(c)}</option>`)
    .join("");
  const filterOptionsHtml = `<option value="">Toutes les catégories</option>` + DEFAULT_ASSOC_CATEGORIES
    .map(c => `<option value="${esc(c)}"${(window.__assocSearchCategory || "") === c ? " selected" : ""}>${esc(c)}</option>`)
    .join("");

  const formHtml = canEdit
    ? `<div class="panel" id="assocForm" data-assoc-form="1">
    <h2 style="margin-top:0;">🗓️ Vie de l'association — Dépôt de documents</h2>
    <p style="opacity:.85;margin-top:4px;">Déposez et classez les documents officiels de l'association. Modification réservée à la <strong>Présidente</strong>, à la <strong>Secrétaire</strong> et à l'<strong>Administrateur</strong> ; consultation selon la matrice des droits.</p>

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-top:14px;">
      <div>
        <label for="assocCategory" style="display:block;font-weight:600;margin-bottom:4px;">Catégorie</label>
        <select id="assocCategory" name="assocCategory" style="width:100%;padding:8px;border-radius:8px;">
          ${optionsHtml}
        </select>
      </div>
      <div>
        <label for="assocDate" style="display:block;font-weight:600;margin-bottom:4px;">Date</label>
        <input id="assocDate" name="assocDate" type="date" value="${new Date().toISOString().slice(0, 10)}" style="width:100%;padding:8px;border-radius:8px;">
      </div>
    </div>

    <div style="margin-top:10px;">
      <label for="assocTitle" style="display:block;font-weight:600;margin-bottom:4px;">Titre du document</label>
      <input id="assocTitle" name="assocTitle" type="text" placeholder="Ex. Compte rendu AG 2026" style="width:100%;padding:8px;border-radius:8px;">
    </div>

    <div style="margin-top:10px;">
      <label for="assocNote" style="display:block;font-weight:600;margin-bottom:4px;">Note / Résumé (optionnel)</label>
      <textarea id="assocNote" name="assocNote" rows="3" placeholder="Précisions ou ordre du jour..." style="width:100%;padding:8px;border-radius:8px;"></textarea>
    </div>

    <div id="assocDropzone" class="dropzone" style="margin-top:12px;padding:14px;border:2px dashed #c7a354;border-radius:10px;text-align:center;">
      <p style="margin:0 0 8px 0;" id="assocFileLabel">Glissez un fichier ici ou sélectionnez-le :</p>
      <input id="assocFileInput" name="assocFileInput" type="file" onchange="if(this.files&&this.files[0])handleAssocDocFile(this.files[0]);">
    </div>

    <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap;">
      <button type="button" onclick="addAssocDoc()" style="padding:10px 16px;border-radius:8px;background:#c7a354;color:#181b1c;border:none;font-weight:600;cursor:pointer;">➕ Ajouter le document</button>
    </div>
  </div>`
    : `<div class="panel">
    <h2 style="margin-top:0;">🗓️ Vie de l'association — Documents</h2>
    <p style="opacity:.85;margin-top:4px;">🔒 Lecture seule : seuls les profils <strong>Présidente</strong>, <strong>Secrétaire</strong> et <strong>Administrateur</strong> peuvent ajouter ou supprimer des documents dans ce dossier.</p>
  </div>`;

  return `${formHtml}

  <div class="panel" style="margin-top:14px;">
    <h3 style="margin-top:0;">Documents déposés (<span id="assocDocsCount">${docs.length}</span>)</h3>
    <div style="display:grid;grid-template-columns:2fr 1fr;gap:10px;margin:10px 0 6px 0;">
      <input id="assocSearchInput" type="search" value="${esc(window.__assocSearchQuery || "")}" oninput="setAssocSearchQuery(this.value)" placeholder="🔍 Rechercher un document (titre, date, mot-clé, fichier)..." style="width:100%;padding:8px 10px;border-radius:8px;">
      <select id="assocSearchCategory" onchange="setAssocSearchCategory(this.value)" style="width:100%;padding:8px;border-radius:8px;">
        ${filterOptionsHtml}
      </select>
    </div>
    <div id="assocDocsListContainer">
      ${buildAssocDocsListHtml(docs)}
    </div>
  </div>`;
}

// Brouillon automatique pour le formulaire Vie de l'association (évite tout effacement pendant la saisie)
const ASSOC_DRAFT_KEY = "petit_escargot_assoc_draft_v1";
window.__assocDraftActive = false;

function isAssocFormField(el) {
  if (!el || !el.closest) return false;
  if (el.closest("#assocForm, [data-assoc-form]")) return true;
  const id = (el.id || "").toLowerCase();
  return id.startsWith("assoc");
}

function saveAssocDraft() {
  try {
    const cat = document.getElementById("assocCategory");
    const date = document.getElementById("assocDate");
    const title = document.getElementById("assocTitle");
    const note = document.getElementById("assocNote");
    if (!cat && !title && !note) return;
    const hasContent = !!((title && title.value.trim()) || (note && note.value.trim()) || (window.__pendingAssocDocFile && window.__pendingAssocDocFile.data));
    if (!hasContent) {
      window.__assocDraftActive = false;
      sessionStorage.removeItem(ASSOC_DRAFT_KEY);
      return;
    }
    window.__assocDraftActive = true;
    sessionStorage.setItem(ASSOC_DRAFT_KEY, JSON.stringify({
      category: cat ? cat.value : "AG",
      date: date ? date.value : "",
      title: title ? title.value : "",
      note: note ? note.value : ""
    }));
  } catch (e) {}
}

function restoreAssocDraft() {
  try {
    const raw = sessionStorage.getItem(ASSOC_DRAFT_KEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    const cat = document.getElementById("assocCategory");
    const date = document.getElementById("assocDate");
    const title = document.getElementById("assocTitle");
    const note = document.getElementById("assocNote");
    if (cat && d.category) cat.value = d.category;
    if (date && d.date) date.value = d.date;
    if (title && d.title && !title.value) title.value = d.title;
    if (note && d.note && !note.value) note.value = d.note;
    if (window.__pendingAssocDocFile && window.__pendingAssocDocFile.name) {
      const lbl = document.getElementById("assocFileLabel");
      if (lbl) lbl.textContent = "Fichier prêt : " + window.__pendingAssocDocFile.name;
    }
    window.__assocDraftActive = true;
  } catch (e) {}
}

function clearAssocDraft() {
  window.__assocDraftActive = false;
  try { sessionStorage.removeItem(ASSOC_DRAFT_KEY); } catch (e) {}
}

const _v14IsUserEditingForm = isUserEditingForm;
isUserEditingForm = function() {
  if (window.__assocDraftActive) return true;
  return _v14IsUserEditingForm();
};

if (typeof document !== "undefined" && document.addEventListener) {
  document.addEventListener("input", function(e) {
    if (isAssocFormField(e.target)) saveAssocDraft();
  }, true);
  document.addEventListener("change", function(e) {
    if (isAssocFormField(e.target)) saveAssocDraft();
  }, true);
}

// Replace the reunions tab rendering with our document-deposit interface
renderReunions = function() {
  return renderAssocDocsView();
};

const _v14Render = render;
render = function() {
  _v14Render();
  if (state && state.activeTab === "reunions") {
    bindDropzone("assocDropzone", handleAssocDocFile);
    restoreAssocDraft();
  }
};


// Champs intégrés au formulaire Adhérents, entre Profession et Date de paiement.
function integrerCoordonneesAdherent() {
  if (!state || !state.isAuthenticated || state.activeTab !== "adherents") return;
  const main = document.getElementById("mainContent");
  if (!main || main.querySelector("#adherentTelephone")) return;
  const controls = Array.from(main.querySelectorAll("label, input, select"));
  const profession = controls.find(el => /profession/i.test((el.textContent || "") + " " + (el.placeholder || "") + " " + (el.id || "")));
  const date = controls.find(el => /date.*(paiement|cotisation)|paidDate/i.test((el.textContent || "") + " " + (el.placeholder || "") + " " + (el.id || "")));
  if (!profession || !date) return;
  // Insérer immédiatement avant le groupe « Date de paiement ».
  const target = date.tagName === "LABEL" ? date : (date.closest("label") || date);
  const wrap = document.createElement("div");
  wrap.id = "coordonneesAdherentForm";
  wrap.innerHTML = `<label for="adherentTelephone">Numéro de téléphone</label>
    <input id="adherentTelephone" name="telephone" type="tel" autocomplete="tel" style="width:100%;margin:6px 0 12px;">
    <label for="adherentEmail">Adresse e-mail</label>
    <input id="adherentEmail" name="email" type="email" autocomplete="email" style="width:100%;margin:6px 0 12px;">`;
  target.parentNode.insertBefore(wrap, target);
  // Reprendre la présentation des champs existants.
  const modelInput = main.querySelector('input[id*="job" i], input[id*="profession" i]') ||
    main.querySelector('input:not([type="checkbox"]):not([type="hidden"])');
  const modelLabel = modelInput && (main.querySelector(`label[for="${modelInput.id}"]`) || modelInput.previousElementSibling);
  const inputs = wrap.querySelectorAll("input");
  inputs.forEach(input => {
    if (modelInput) {
      input.className = modelInput.className;
      input.style.cssText = modelInput.style.cssText;
    }
  });
  wrap.querySelectorAll("label").forEach(label => {
    if (modelLabel && modelLabel.tagName === "LABEL") {
      label.className = modelLabel.className;
      label.style.cssText = modelLabel.style.cssText;
    }
  });
  wrap.querySelectorAll("input").forEach(input => input.addEventListener("change", () => {
    const active = state.adherents.find(a => a.id === editingAdherentId);
    if (!active) return;
    active.phone = wrap.querySelector("#adherentTelephone").value.trim();
    active.email = wrap.querySelector("#adherentEmail").value.trim();
    saveModule("adherents");
  }));
  const member = state.adherents.find(a => a.id === editingAdherentId);
  if (member) {
    wrap.querySelector("#adherentTelephone").value = member.phone || "";
    wrap.querySelector("#adherentEmail").value = member.email || "";
  }
}
// Intercepter l'enregistrement du formulaire afin de conserver les deux champs.
document.addEventListener("click", function(event) {
  const button = event.target.closest && event.target.closest("button");
  const wrap = document.getElementById("coordonneesAdherentForm");
  if (!button || !wrap || !state || state.activeTab !== "adherents") return;
  if (!/enregistrer|ajouter|modifier|valider/i.test(button.textContent || "")) return;
  const phone = wrap.querySelector("#adherentTelephone").value.trim();
  const emailEl = wrap.querySelector("#adherentEmail");
  if (emailEl.value && !emailEl.checkValidity()) return;
  const email = emailEl.value.trim();
  const editingId = editingAdherentId;
  const existingIds = new Set(state.adherents.map(a => a.id));
  setTimeout(function() {
    const member = state.adherents.find(a => a.id === editingId) ||
      state.adherents.find(a => !existingIds.has(a.id));
    if (!member) return;
    member.phone = phone;
    member.email = email;
    saveModule("adherents");
  }, 0);
}, true);
const _renderAvantChampsAdherents = render;
render = function() {
  _renderAvantChampsAdherents();
  integrerCoordonneesAdherent();
};

// Fiche complète consultable en cliquant sur le nom d'un adhérent dans la liste.
function ouvrirFicheAdherent(id) {
  if (!state || !state.isAuthenticated || !canAccessTab("adherents")) return;
  const a = (state.adherents || []).find(item => String(item.id) === String(id));
  if (!a) return;
  const row = (label, value) => `<p style="margin:8px 0;"><strong>${esc(label)} :</strong> ${esc(value || "Non renseigné")}</p>`;
  const html = row("Nom", a.name) + row("Fonction", a.role) +
    row("Adresse", a.address) + row("Profession", a.job) +
    row("Téléphone", a.phone || a.telephone) + row("E-mail", a.email || a.mail) +
    row("Date de paiement de cotisation", a.paidDate) +
    row("Mode de paiement", a.paidMode) +
    row("Compétences", Array.isArray(a.competences) ? a.competences.join(", ") : a.competences);
  openModal("Fiche adhérent : " + (a.name || "Sans nom"), html);
}
function rendreNomsAdherentsCliquables() {
  if (!state || !state.isAuthenticated || state.activeTab !== "adherents") return;
  const main = document.getElementById("mainContent");
  if (!main) return;
  const members = (state.adherents || []).filter(a => a.name && a.id);
  if (!members.length) return;
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  const matches = [];
  let node;
  while ((node = walker.nextNode())) {
    const text = (node.nodeValue || "").trim();
    const member = members.find(a => a.name.trim() === text);
    if (!member || !node.parentElement) continue;
    if (node.parentElement.closest("button, a, label, option, input, textarea, #coordonneesAdherentForm, form")) continue;
    matches.push({node, member});
  }
  matches.forEach(({node, member}) => {
    const el = node.parentElement;
    if (el.dataset.adherentFicheBound === "1") return;
    el.dataset.adherentFicheBound = "1";
    el.style.cursor = "pointer";
    el.style.textDecoration = "underline";
    el.setAttribute("title", "Afficher la fiche complète");
    el.addEventListener("click", function(e) {
      if (e.target.closest("button, a, input")) return;
      ouvrirFicheAdherent(member.id);
    });
  });
}
const _renderAvantFicheAdherent = render;
render = function() {
  _renderAvantFicheAdherent();
  rendreNomsAdherentsCliquables();
};
