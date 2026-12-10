function renderFamilles() {
      const eff = effectiveProfile();
      const canEdit = ["presidente", "admin", "coordinateur"].includes(eff);
      return `<div class="panel">
        <div class="panel-header">
          <h2>👨‍👩‍👧 Espace Familles / Membres usagers</h2>
          <span class="pill">${canEdit ? "Gestion Coordinateur / Présidente" : "Espace consultation familles"}</span>
        </div>

        <h3>🔔 Alertes & Informations importantes</h3>
        ${state.familyAlerts.map(a => `<div class="alert-banner">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
            <strong>${esc(a.title)}</strong>
            <div>
              ${a.deadline ? `<span class="pill warn">Date limite : ${esc(a.deadline)}</span>` : ""}
              ${canEdit ? `<button type="button" class="danger small" onclick="deleteItem('familyAlerts','${a.id}')">Suppr.</button>` : ""}
            </div>
          </div>
          <p style="margin:6px 0 0">${esc(a.message)}</p>
        </div>`).join("")}

        ${canEdit ? `
          <div class="form-grid" style="margin-top:12px">
            <div class="field"><label>Titre de l'alerte</label><input type="text" id="faTitle" placeholder="Ex. Renouvellement de contrat"></div>
            <div class="field"><label>Date limite de remise</label><input type="date" id="faDeadline"></div>
            <div class="field"><label>Message aux parents</label><input type="text" id="faMsg" placeholder="Consignes aux familles"></div>
          </div>
          <button type="button" class="accent" onclick="addFamilyAlert()">Publier l'alerte prioritaire</button>
          <hr style="border:none;border-top:1px solid var(--border);margin:18px 0">
          <h3>📄 Ajouter un document familles</h3>
          <div class="form-grid">
            <div class="field"><label>Rubrique</label>
              <select id="fdGroup"><option>Documents généraux</option><option>Action requise des parents</option></select>
            </div>
            <div class="field"><label>Titre du document</label><input type="text" id="fdTitle" placeholder="Ex. Dossier de renouvellement"></div>
            <div class="field"><label>Droits parents</label>
              <select id="fdMode">
                <option value="readonly">Lecture seule (visualisation uniquement)</option>
                <option value="download">Téléchargement autorisé</option>
              </select>
            </div>
          </div>
          <div class="field" style="margin-bottom:10px"><label>Contenu / Résumé</label><textarea id="fdContent" rows="2" placeholder="Texte du document ou consignes de signature..."></textarea></div>
          <button type="button" onclick="addFamilyDoc()">Ajouter le document</button>
        ` : ""}

        <div class="table-wrap" style="margin-top:14px">
          <table>
            <thead><tr><th>Rubrique</th><th>Document</th><th>Accès parents</th><th>Actions</th></tr></thead>
            <tbody>
              ${state.familyDocs.map(d => `<tr>
                <td><span class="pill">${esc(d.group)}</span></td>
                <td><strong>${esc(d.title)}</strong></td>
                <td><span class="pill ${d.mode === "download" ? "ok" : "warn"}">${d.mode === "download" ? "Téléchargement autorisé" : "Lecture seule"}</span></td>
                <td>
                  <button type="button" class="secondary small" onclick="viewFamilyDoc('${d.id}')">Visualiser</button>
                  ${(d.mode === "download" || canEdit) ? `<button type="button" class="small" onclick="downloadFamilyDoc('${d.id}')">Télécharger</button>` : ""}
                  ${canEdit ? `<button type="button" class="danger small" onclick="deleteItem('familyDocs','${d.id}')">Suppr.</button>` : ""}
                </td>
              </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>`;
    }

    function addFamilyAlert() {
      const title = document.getElementById("faTitle").value.trim();
      if (!title) return alert("Veuillez saisir un titre d'alerte.");
      state.familyAlerts.unshift({
        id: "fa_" + Date.now(),
        title,
        deadline: document.getElementById("faDeadline").value,
        message: document.getElementById("faMsg").value.trim()
      });
      saveState();
      render();
    }

    function addFamilyDoc() {
      const title = document.getElementById("fdTitle").value.trim();
      if (!title) return alert("Veuillez saisir un titre de document.");
      state.familyDocs.unshift({
        id: "fd_" + Date.now(),
        group: document.getElementById("fdGroup").value,
        title,
        mode: document.getElementById("fdMode").value,
        content: document.getElementById("fdContent").value.trim()
      });
      saveState();
      render();
    }

    function viewFamilyDoc(id) {
      const d = state.familyDocs.find(x => x.id === id);
      if (!d) return;
      openModal(d.title, `<p><span class="pill">${esc(d.group)}</span> <span class="pill">${d.mode === "download" ? "Téléchargement autorisé" : "Lecture seule"}</span></p><p style="white-space:pre-wrap">${esc(d.content)}</p>`);
    }

    function downloadFamilyDoc(id) {
      const d = state.familyDocs.find(x => x.id === id);
      if (!d) return;
      const blob = new Blob([d.group + "\n" + d.title + "\n\n" + d.content], { type: "text/plain;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = d.title.toLowerCase().replace(/[^a-z0-9]+/g, "_") + ".txt";
      a.click();
    }
