function renderTravaux() {
      const editing = editingWorkId ? state.works.find(w => w.id === editingWorkId) : null;
      let estTotal = 0, realTotal = 0;
      state.works.forEach(w => { estTotal += parseFloat(w.est) || 0; realTotal += parseFloat(w.real) || 0; });
      return `<div class="panel">
        <div class="panel-header">
          <h2>🛠️ Travaux & Entretien des locaux</h2>
          <div class="controls no-print">
            <button type="button" class="secondary small" onclick="exportWorksCsv()">Exporter CSV</button>
            <button type="button" class="secondary small" onclick="window.print()">🖨️ Imprimer</button>
          </div>
        </div>
        <div class="kpi-row">
          <div class="kpi"><span>Chantiers suivis</span><strong>${state.works.length}</strong></div>
          <div class="kpi"><span>Budget estimé</span><strong>${estTotal.toFixed(2)} €</strong></div>
          <div class="kpi"><span>Coût réel</span><strong>${realTotal.toFixed(2)} €</strong></div>
        </div>
        <div class="form-grid no-print">
          <div class="field"><label>Intitulé des travaux</label><input type="text" id="wkTitle" value="${esc(editing ? editing.title : "")}" placeholder="Ex. Peinture salle d'accueil"></div>
          <div class="field"><label>Priorité</label>
            <select id="wkPrio">
              <option ${!editing || editing.prio === "Normale" ? "selected" : ""}>Normale</option>
              <option ${editing && editing.prio === "Urgente" ? "selected" : ""}>Urgente</option>
              <option ${editing && editing.prio === "Planifiée" ? "selected" : ""}>Planifiée</option>
            </select>
          </div>
          <div class="field"><label>Statut</label>
            <select id="wkStatus">
              <option ${!editing || editing.status === "À faire" ? "selected" : ""}>À faire</option>
              <option ${editing && editing.status === "En cours" ? "selected" : ""}>En cours</option>
              <option ${editing && editing.status === "Terminé" ? "selected" : ""}>Terminé</option>
            </select>
          </div>
          <div class="field"><label>Responsable / Intervenant</label><input type="text" id="wkOwner" value="${esc(editing ? editing.owner : "")}" placeholder="Nom / Artisan"></div>
          <div class="field"><label>Budget estimé (€)</label><input type="number" step="0.01" id="wkEst" value="${esc(editing ? editing.est : "")}" placeholder="0.00"></div>
          <div class="field"><label>Coût réel (€)</label><input type="number" step="0.01" id="wkReal" value="${esc(editing ? editing.real : "")}" placeholder="0.00"></div>
        </div>
        <div class="no-print">
          <button type="button" onclick="saveWork()">${editing ? "Mettre à jour" : "Ajouter le chantier"}</button>
          ${editing ? `<button type="button" class="secondary" onclick="editingWorkId=null;render()">Annuler</button>` : ""}
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Travaux</th><th>Priorité</th><th>Statut</th><th>Intervenant</th><th>Estimé / Réel</th><th class="no-print">Actions</th></tr></thead>
            <tbody>
              ${state.works.length ? state.works.map(w => `<tr>
                <td><strong>${esc(w.title)}</strong></td>
                <td><span class="pill ${w.prio === "Urgente" ? "locked" : "warn"}">${esc(w.prio)}</span></td>
                <td><span class="pill ${w.status === "Terminé" ? "ok" : ""}">${esc(w.status)}</span></td>
                <td>${esc(w.owner || "—")}</td>
                <td>${(parseFloat(w.est)||0).toFixed(2)} € / ${(parseFloat(w.real)||0).toFixed(2)} €</td>
                <td class="no-print">
                  <button type="button" class="secondary small" onclick="editingWorkId='${w.id}';render()">Modifier</button>
                  <button type="button" class="danger small" onclick="deleteItem('works','${w.id}')">Suppr.</button>
                </td>
              </tr>`).join("") : `<tr><td colspan="6">Aucun chantier enregistré.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>`;
    }

    function saveWork() {
      const title = document.getElementById("wkTitle").value.trim();
      if (!title) return alert("Veuillez saisir l'intitulé des travaux.");
      const item = {
        id: editingWorkId || ("wk_" + Date.now()),
        title,
        prio: document.getElementById("wkPrio").value,
        status: document.getElementById("wkStatus").value,
        owner: document.getElementById("wkOwner").value.trim(),
        est: document.getElementById("wkEst").value || "0",
        real: document.getElementById("wkReal").value || "0"
      };
      if (editingWorkId) {
        state.works = state.works.map(w => w.id === editingWorkId ? item : w);
        editingWorkId = null;
      } else {
        state.works.unshift(item);
      }
      saveState();
      render();
    }

    function exportWorksCsv() {
      const rows = [["Travaux", "Priorité", "Statut", "Intervenant", "Budget estimé", "Coût réel"]];
      state.works.forEach(w => rows.push([w.title, w.prio, w.status, w.owner, w.est, w.real]));
      downloadCsv("travaux_petit_escargot.csv", rows);
    }
