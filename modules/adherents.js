function formatFullAddress(a) {
  if (!a) return "";
  const street = (a.street || a.address || "").trim();
  const cp = (a.postalCode || "").trim();
  const city = (a.city || "").trim();
  const cpCity = [cp, city].filter(Boolean).join(" ");
  if (street && cpCity) return street + ", " + cpCity;
  return street || cpCity || "";
}

function renderAdherents() {
  const editing = editingAdherentId ? state.adherents.find(a => a.id === editingAdherentId) : null;
  const comps = editing ? editing.competences : ["Membre usager"];
  const streetVal = editing ? (editing.street !== undefined ? editing.street : (editing.address || "")) : "";
  const postalVal = editing ? (editing.postalCode || "") : "";
  const cityVal = editing ? (editing.city || "") : "";

  return `<div class="panel">
    <div class="panel-header">
      <h2>🐌 Adhérents, Compétences & Cotisations</h2>
      <button type="button" class="secondary small" onclick="exportAdherentsCsv()">Exporter CSV</button>
    </div>
    <div class="form-grid">
      <div class="field"><label>Nom et prénom</label><input type="text" id="adhName" value="${esc(editing ? editing.name : "")}" placeholder="Nom Prénom"></div>
      <div class="field"><label>Fonction / Rôle</label><input type="text" id="adhRole" value="${esc(editing ? editing.role : "")}" placeholder="Ex. Parent, Trésorière..."></div>
      <div class="field"><label>N° et rue (Adresse postale)</label><input type="text" id="adhStreet" value="${esc(streetVal)}" placeholder="Ex. 12 rue des Lilas"></div>
      <div class="field"><label>Code postal</label><input type="text" id="adhPostalCode" inputmode="numeric" maxlength="10" value="${esc(postalVal)}" placeholder="Ex. 68920"></div>
      <div class="field"><label>Ville / Commune</label><input type="text" id="adhCity" value="${esc(cityVal)}" placeholder="Ex. Wintzenheim"></div>
      <div class="field"><label>Profession</label><input type="text" id="adhJob" value="${esc(editing ? editing.job : "")}" placeholder="Profession"></div>
      <div class="field"><label>Date de paiement cotisation</label><input type="date" id="adhPaidDate" value="${esc(editing ? editing.paidDate : "")}"></div>
      <div class="field"><label>Mode de paiement</label>
        <select id="adhPaidMode">
          <option value="" ${!editing || !editing.paidMode ? "selected" : ""}>Non renseigné</option>
          <option ${editing && editing.paidMode === "Chèque" ? "selected" : ""}>Chèque</option>
          <option ${editing && editing.paidMode === "Espèces" ? "selected" : ""}>Espèces</option>
          <option ${editing && editing.paidMode === "Virement" ? "selected" : ""}>Virement</option>
          <option ${editing && editing.paidMode === "Carte bancaire" ? "selected" : ""}>Carte bancaire</option>
        </select>
      </div>
    </div>
    <div class="field" style="margin-bottom:10px">
      <label>Compétences de base (choix multiple)</label>
      <div class="checkbox-group">
        ${["Membre usager", "Membre du CA", "Membre du bureau"].map(c => `<label><input type="checkbox" class="adh-comp" value="${c}" ${comps.includes(c) ? "checked" : ""}> ${c}</label>`).join("")}
      </div>
    </div>
    <button type="button" onclick="saveAdherent()">${editing ? "Mettre à jour l'adhérent" : "Ajouter l'adhérent"}</button>
    ${editing ? `<button type="button" class="secondary" onclick="cancelEditAdherent()">Annuler</button>` : ""}

    <div class="table-wrap">
      <table>
        <thead><tr><th>Nom & Rôle</th><th>Compétences</th><th>Adresse postale & Métier</th><th>Cotisation</th><th>Actions</th></tr></thead>
        <tbody>
          ${state.adherents.map(a => {
            const fullAddr = formatFullAddress(a);
            return `<tr>
              <td><strong>${esc(a.name)}</strong><br><small style="color:var(--muted)">${esc(a.role || "")}</small></td>
              <td>${(a.competences || []).map(c => `<span class="pill" style="margin:2px">${esc(c)}</span>`).join("")}</td>
              <td>${esc(fullAddr || "—")}<br><small style="color:var(--muted)">${esc(a.job || "")}</small></td>
              <td>${a.paidDate ? `${esc(a.paidDate)} (${esc(a.paidMode || "—")})` : "<span class='pill warn'>En attente</span>"}</td>
              <td>
                <button type="button" class="secondary small" onclick="editAdherent('${a.id}')">Modifier</button>
                ${(a.id !== "a1" && a.id !== "a2") ? `<button type="button" class="danger small" onclick="deleteItem('adherents','${a.id}')">Suppr.</button>` : ""}
              </td>
            </tr>`;
          }).join("")}
        </tbody>
      </table>
    </div>
  </div>`;
}

function saveAdherent() {
  const name = document.getElementById("adhName").value.trim();
  if (!name) return alert("Veuillez saisir le nom de l'adhérent.");
  const street = document.getElementById("adhStreet").value.trim();
  const postalCode = document.getElementById("adhPostalCode").value.trim();
  const city = document.getElementById("adhCity").value.trim();
  const competences = Array.from(document.querySelectorAll(".adh-comp:checked")).map(el => el.value);
  const fullAddr = formatFullAddress({ street, postalCode, city });

  const item = {
    id: editingAdherentId || ("a_" + Date.now()),
    name,
    role: document.getElementById("adhRole").value.trim(),
    street,
    postalCode,
    city,
    address: fullAddr,
    job: document.getElementById("adhJob").value.trim(),
    paidDate: document.getElementById("adhPaidDate").value,
    paidMode: document.getElementById("adhPaidMode").value,
    competences
  };
  if (editingAdherentId) {
    state.adherents = state.adherents.map(a => a.id === editingAdherentId ? item : a);
    editingAdherentId = null;
  } else {
    state.adherents.push(item);
  }
  saveState();
  render();
}

function editAdherent(id) { editingAdherentId = id; render(); }
function cancelEditAdherent() { editingAdherentId = null; render(); }

function exportAdherentsCsv() {
  const rows = [["Nom", "Rôle", "Compétences", "N° et rue", "Code postal", "Ville", "Profession", "Date cotisation", "Mode paiement"]];
  state.adherents.forEach(a => {
    const street = a.street !== undefined ? a.street : (a.address || "");
    rows.push([a.name, a.role, (a.competences || []).join(" / "), street, a.postalCode || "", a.city || "", a.job, a.paidDate, a.paidMode]);
  });
  downloadCsv("adherents_petit_escargot.csv", rows);
}
