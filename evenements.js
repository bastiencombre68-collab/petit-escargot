function renderEvenements() {
      return `<div class="panel">
        <div class="panel-header"><h2>🎉 Événements de l'association</h2></div>
        <div class="form-grid">
          <div class="field"><label>Titre de l'événement</label><input type="text" id="evTitle" placeholder="Ex. Fête de fin d'année"></div>
          <div class="field"><label>Date</label><input type="date" id="evDate"></div>
          <div class="field"><label>Lieu</label><input type="text" id="evPlace" placeholder="Locaux / Parc..."></div>
          <div class="field"><label>Notes</label><input type="text" id="evNote" placeholder="Organisation, horaires..."></div>
        </div>
        <button type="button" onclick="addEvent()">Ajouter l'événement</button>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Événement</th><th>Lieu</th><th>Notes</th><th>Actions</th></tr></thead>
            <tbody>
              ${state.events.length ? state.events.map(e => `<tr>
                <td>${esc(e.date || "À définir")}</td>
                <td><strong>${esc(e.title)}</strong></td>
                <td>${esc(e.place || "—")}</td>
                <td>${esc(e.note || "")}</td>
                <td><button type="button" class="danger small" onclick="deleteItem('events','${e.id}')">Suppr.</button></td>
              </tr>`).join("") : `<tr><td colspan="5">Aucun événement enregistré pour le moment.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>`;
    }

    function addEvent() {
      const title = document.getElementById("evTitle").value.trim();
      if (!title) return alert("Veuillez saisir un titre d'événement.");
      state.events.unshift({
        id: "ev_" + Date.now(),
        title,
        date: document.getElementById("evDate").value,
        place: document.getElementById("evPlace").value.trim(),
        note: document.getElementById("evNote").value.trim()
      });
      saveState();
      render();
    }
