function renderMatrice() {
      const roles = ["tresorier", "bureau", "ca", "coordinateur", "secretaire", "salarie", "famille"];
      return `<div class="panel">
        <div class="panel-header">
          <h2>🔐 Matrice des droits d'accès par onglet</h2>
          <span class="pill ok">Validation Céline Combre & Administrateur</span>
        </div>
        <p style="color:var(--muted);margin-top:0">Céline Combre (Présidente) et l'Administrateur conservent toujours un accès complet. Cochez les onglets autorisés pour chaque profil :</p>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Onglet</th>
                <th>Présidente & Admin</th>
                <th>Trésorier</th>
                <th>Membre du bureau</th>
                <th>Membre du CA</th>
                <th>Coordinateur</th>
                <th>Secrétaire</th>
                <th>Salarié</th>
                <th>Parent / Membre usager</th>
              </tr>
            </thead>
            <tbody>
              ${TABS.map(t => `<tr>
                <td><strong>${t.icon} ${esc(t.title)}</strong></td>
                <td><span class="pill ok">Toujours actif</span></td>
                ${roles.map(r => `<td><input type="checkbox" ${state.permissions[t.id] && state.permissions[t.id][r] ? "checked" : ""} onchange="togglePerm('${t.id}','${r}',this.checked)"></td>`).join("")}
              </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>`;
    }

    function togglePerm(tabId, role, checked) {
      if (!state.permissions[tabId]) state.permissions[tabId] = {};
      state.permissions[tabId][role] = checked;
      saveState();
    }

    function saveSupaSettings() {
      const url = (document.getElementById("supaUrlInput").value || "").trim();
      const key = (document.getElementById("supaKeyInput").value || "").trim();
      const recordId = (document.getElementById("supaRecordIdInput").value || "petit_escargot_main").trim() || "petit_escargot_main";
      const autoSync = document.getElementById("supaAutoSyncInput").checked;
      supaConfig = { url, key, recordId, autoSync };
      localStorage.setItem(SUPA_CFG_KEY, JSON.stringify(supaConfig));
      initSupabaseClient();
      render();
      alert(url && key ? "Paramètres Supabase enregistrés. Vous pouvez maintenant tester la connexion ou envoyer vos données." : "Configuration Supabase effacée (mode local uniquement).");
    }

    async function testAndPushSupabase() {
      const ok = await pushAllModulesToSupabase();
      if (ok) {
        alert("✅ Connexion réussie et données envoyées sur Supabase !");
      } else {
        alert("❌ Échec de l'envoi vers Supabase. Vérifiez l'URL, la clé Publishable et que le script SQL supabase_modules.sql a bien été exécuté.");
      }
    }

    function renderParametres() {
      const isConfigured = !!(supaConfig.url && supaConfig.key);
      return `<div class="panel">
        <div class="panel-header">
          <h2>⚙️ Paramètres & Sauvegarde</h2>
          <span class="pill ok">Réservé Présidente & Administrateur</span>
        </div>

        <h3>☁️ Connexion Base de données Supabase (Multi-appareils)</h3>
        <p style="color:var(--muted);margin-top:0">Collez l'<strong>URL du projet</strong> et la clé publique <strong>Publishable</strong> (<code>sb_publishable_...</code>) de votre projet Supabase après avoir exécuté le fichier <code>supabase_modules.sql</code> dans le SQL Editor.</p>
        <div class="form-grid">
          <div class="field">
            <label>URL du projet Supabase</label>
            <input type="text" id="supaUrlInput" value="${esc(supaConfig.url)}" placeholder="https://xxxxxxxxxxxx.supabase.co">
          </div>
          <div class="field">
            <label>Clé publique (Publishable / anon key)</label>
            <input type="text" id="supaKeyInput" value="${esc(supaConfig.key)}" placeholder="sb_publishable_... ou eyJ...">
          </div>
          <div class="field">
            <label>Identifiant de l'espace (Espace Supabase (association_modules))</label>
            <input type="text" id="supaRecordIdInput" value="${esc(supaConfig.recordId || "petit_escargot_main")}" placeholder="petit_escargot_main">
          </div>
        </div>
        <div style="margin-bottom:10px">
          <label style="display:inline-flex;align-items:center;gap:8px;font-size:0.9rem;cursor:pointer">
            <input type="checkbox" id="supaAutoSyncInput" ${supaConfig.autoSync !== false ? "checked" : ""}>
            Synchroniser automatiquement chaque modification vers Supabase
          </label>
        </div>
        <div class="controls" style="margin-bottom:18px">
          <button type="button" onclick="saveSupaSettings()">Enregistrer la configuration Supabase</button>
          ${isConfigured ? `
            <button type="button" class="accent" onclick="testAndPushSupabase()">⬆️ Envoyer tous les modules locaux vers Supabase</button>
            <button type="button" class="secondary" onclick="pullStateFromSupabase(false)">⬇️ Récupérer depuis Supabase</button>
          ` : ""}
        </div>

        <hr style="border:none;border-top:1px solid var(--border);margin:18px 0">

        <h3>🔑 Mots de passe des profils de connexion</h3>
        <p style="color:var(--muted);margin-top:0">Modifiez les codes d'accès de chaque profil. Ils sont synchronisés automatiquement avec le module Gouvernance sur Supabase.</p>
        <div class="form-grid">
          ${Object.keys(PROFILES).map(roleKey => `
            <div class="field">
              <label>${esc(PROFILES[roleKey].label)}</label>
              <input type="text" id="pwdRole_${roleKey}" value="${esc(getProfilePassword(roleKey))}" placeholder="Mot de passe">
            </div>
          `).join("")}
        </div>
        <div class="controls" style="margin-bottom:18px">
          <button type="button" onclick="saveProfilePasswords()">Enregistrer les mots de passe</button>
        </div>

        <hr style="border:none;border-top:1px solid var(--border);margin:18px 0">

        <h3>Logo de l'association</h3>
        <div class="controls" style="margin-bottom:16px">
          <input type="file" accept="image/*" onchange="uploadLogo(this.files[0])">
          <button type="button" class="secondary small" onclick="state.customLogo='';saveState();render()">Restaurer le logo par défaut</button>
        </div>

        <h3>Sauvegarde et transfert des données (JSON)</h3>
        <p style="color:var(--muted)">Exportez vos données pour les sauvegarder ou les transférer vers un autre appareil.</p>
        <div class="controls" style="margin-bottom:16px">
          <button type="button" onclick="exportJson()">⬇️ Exporter sauvegarde JSON</button>
          <label class="button secondary" style="padding:8px 14px;border-radius:9px;border:1px solid var(--border);background:var(--surface-alt);cursor:pointer;font-weight:600">
            ⬆️ Importer JSON <input type="file" accept=".json,application/json" style="display:none" onchange="importJson(this.files[0])">
          </label>
        </div>

        <h3>Zone de réinitialisation</h3>
        <button type="button" class="danger" onclick="handleReset()">${resetArmed ? "⚠️ Confirmer la réinitialisation complète" : "Réinitialiser les données par défaut"}</button>
      </div>`;
    }

    function uploadLogo(file) {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => { state.customLogo = reader.result; saveState(); render(); };
      reader.readAsDataURL(file);
    }

    function exportJson() {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "sauvegarde_petit_escargot_" + new Date().toISOString().slice(0, 10) + ".json";
      a.click();
    }

    function importJson(file) {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const imported = JSON.parse(reader.result);
          state = Object.assign({}, JSON.parse(JSON.stringify(defaultState)), imported);
          saveState();
          render();
          alert("Sauvegarde importée avec succès.");
        } catch (e) {
          alert("Fichier JSON invalide.");
        }
      };
      reader.readAsText(file);
    }

    function handleReset() {
      if (!resetArmed) {
        resetArmed = true;
        render();
        setTimeout(() => { resetArmed = false; }, 5000);
        return;
      }
      resetArmed = false;
      state = JSON.parse(JSON.stringify(defaultState));
      saveState();
      render();
    }

    function saveProfilePasswords() {
      if (!state.profilePasswords) state.profilePasswords = {};
      Object.keys(PROFILES).forEach(roleKey => {
        const inp = document.getElementById("pwdRole_" + roleKey);
        if (inp && inp.value.trim()) {
          state.profilePasswords[roleKey] = inp.value.trim();
        }
      });
      saveModule("gouvernance");
      alert("✅ Mots de passe des profils enregistrés.");
    }
