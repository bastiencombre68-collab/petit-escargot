function renderReunions() {
      const eff = effectiveProfile();
      const canEdit = ["presidente", "admin", "secretaire"].includes(eff);
      return `<div class="panel">
        <div class="panel-header">
          <h2>🗓️ Vie de l'association / Réunions</h2>
          <span class="pill">${canEdit ? "Édition Secrétaire / Présidente" : "Consultation tous membres"}</span>
        </div>
        ${canEdit ? `
          <div class="form-grid">
            <div class="field"><label>Instance</label>
              <select id="mType"><option>Réunion d'équipe</option><option>Conseil d'Administration</option><option>Bureau</option><option>Assemblée Générale (AG)</option></select>
            </div>
            <div class="field"><label>Date</label><input type="date" id="mDate"></div>
            <div class="field"><label>Objet de la réunion</label><input type="text" id="mTitle" placeholder="Ex. AG annuelle"></div>
          </div>
          <div class="field" style="margin-bottom:10px"><label>Ordre du jour / Compte rendu</label><textarea id="mSummary" rows="3" placeholder="Points abordés et décisions..."></textarea></div>
          <button type="button" onclick="addMeeting()">Enregistrer la réunion / le CR</button>
        ` : ""}
        <div class="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Instance</th><th>Objet</th><th>Actions</th></tr></thead>
            <tbody>
              ${state.meetings.map(m => `<tr>
                <td>${esc(m.date || "À planifier")}</td>
                <td><span class="pill">${esc(m.type)}</span></td>
                <td><strong>${esc(m.title)}</strong><br><small style="color:var(--muted)">${esc(m.summary)}</small></td>
                <td>
                  <button type="button" class="secondary small" onclick="viewMeeting('${m.id}')">Lire le CR</button>
                  <button type="button" class="small" onclick="downloadMeeting('${m.id}')">Télécharger</button>
                  ${canEdit ? `<button type="button" class="danger small" onclick="deleteItem('meetings','${m.id}')">Suppr.</button>` : ""}
                </td>
              </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>`;
    }

    function addMeeting() {
      const title = document.getElementById("mTitle").value.trim();
      if (!title) return alert("Veuillez indiquer l'objet de la réunion.");
      state.meetings.unshift({
        id: "m_" + Date.now(),
        type: document.getElementById("mType").value,
        date: document.getElementById("mDate").value,
        title,
        summary: document.getElementById("mSummary").value.trim()
      });
      saveState();
      render();
    }

    function viewMeeting(id) {
      const m = state.meetings.find(x => x.id === id);
      if (!m) return;
      openModal(m.title, `<p><strong>Instance :</strong> ${esc(m.type)} — <strong>Date :</strong> ${esc(m.date || "Non définie")}</p><p style="white-space:pre-wrap">${esc(m.summary || "Aucun compte rendu rédigé.")}</p>`);
    }

    function downloadMeeting(id) {
      const m = state.meetings.find(x => x.id === id);
      if (!m) return;
      const blob = new Blob([m.type + " (" + (m.date || "Date à définir") + ")\n" + m.title + "\n\n" + m.summary], { type: "text/plain;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "compte_rendu_" + (m.date || "reunion") + ".txt";
      a.click();
    }
