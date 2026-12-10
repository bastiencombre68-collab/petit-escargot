function renderRH() {
      const eff = effectiveProfile();
      const canEdit = ["presidente", "admin", "coordinateur"].includes(eff);
      return `<div class="panel">
        <div class="panel-header">
          <h2>📋 Ressources Humaines / Vie du salarié</h2>
          <span class="pill">${canEdit ? "Édition direction (Présidente / Coordinateur)" : "Consultation & téléchargement salariés"}</span>
        </div>
        ${canEdit ? `
          <div class="form-grid">
            <div class="field"><label>Catégorie RH</label>
              <select id="rhCat">
                <option>Règlement intérieur</option>
                <option>Dispense mutuelle</option>
                <option>Fiches de poste</option>
                <option>Grilles de compétences</option>
              </select>
            </div>
            <div class="field"><label>Titre du document</label><input type="text" id="rhTitle" placeholder="Ex. Fiche de poste Éducateur"></div>
            <div class="field"><label>Description / consignes</label><input type="text" id="rhNote" placeholder="Informations complémentaires"></div>
          </div>
          <div class="dropzone" id="rhDropzone" onclick="document.getElementById('rhFileInput').click()">
            <input type="file" id="rhFileInput" style="display:none" onchange="handleRhFile(this.files[0])">
            <div id="rhFileStatus">📎 Cliquez ici ou glissez-déposez un document à importer (PDF, image, texte...)</div>
          </div>
          <button type="button" onclick="addRhDoc()">Ajouter le document RH</button>
        ` : ""}
        <div class="table-wrap">
          <table>
            <thead><tr><th>Catégorie</th><th>Document</th><th>Fichier joint</th><th>Actions</th></tr></thead>
            <tbody>
              ${state.rhDocs.map(d => `<tr>
                <td><span class="pill">${esc(d.category)}</span></td>
                <td><strong>${esc(d.title)}</strong><br><small style="color:var(--muted)">${esc(d.note)}</small></td>
                <td>${d.fileName ? esc(d.fileName) : "<small>Fiche texte</small>"}</td>
                <td>
                  <button type="button" class="secondary small" onclick="viewRhDoc('${d.id}')">Consulter</button>
                  <button type="button" class="small" onclick="downloadRhDoc('${d.id}')">Télécharger</button>
                  ${canEdit ? `<button type="button" class="danger small" onclick="deleteItem('rhDocs','${d.id}')">Suppr.</button>` : ""}
                </td>
              </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>`;
    }

    let pendingRhFile = { name: "", data: "" };
    function handleRhFile(file) {
      if (!file) return;
      const status = document.getElementById("rhFileStatus");
      if (file.size > 1500000) {
        pendingRhFile = { name: file.name + " (référence seule > 1,5 Mo)", data: "" };
        if (status) status.textContent = "⚠️ Fichier volumineux : référence enregistrée sans contenu lourd (" + file.name + ")";
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        pendingRhFile = { name: file.name, data: reader.result };
        if (status) status.textContent = "✅ Fichier prêt à importer : " + file.name;
      };
      reader.readAsDataURL(file);
    }

    function addRhDoc() {
      const title = document.getElementById("rhTitle").value.trim();
      if (!title) return alert("Veuillez saisir un titre de document.");
      state.rhDocs.unshift({
        id: "rh_" + Date.now(),
        category: document.getElementById("rhCat").value,
        title,
        note: document.getElementById("rhNote").value.trim(),
        fileName: pendingRhFile.name,
        fileData: pendingRhFile.data,
        date: new Date().toISOString().slice(0, 10)
      });
      pendingRhFile = { name: "", data: "" };
      saveState();
      render();
    }

    function viewRhDoc(id) {
      const d = state.rhDocs.find(x => x.id === id);
      if (!d) return;
      let extra = d.fileData && d.fileData.startsWith("data:image/") ? `<img src="${d.fileData}" style="max-width:100%;border-radius:8px;margin-top:10px">` : "";
      openModal(d.title, `<p><strong>Catégorie :</strong> ${esc(d.category)}</p><p>${esc(d.note || "Aucune note complémentaire.")}</p>${d.fileName ? `<p><strong>Fichier :</strong> ${esc(d.fileName)}</p>` : ""}${extra}`);
    }

    function downloadRhDoc(id) {
      const d = state.rhDocs.find(x => x.id === id);
      if (!d) return;
      const a = document.createElement("a");
      if (d.fileData) {
        a.href = d.fileData;
        a.download = d.fileName || (d.title + ".bin");
      } else {
        const blob = new Blob([d.category + "\n" + d.title + "\n\n" + d.note], { type: "text/plain;charset=utf-8" });
        a.href = URL.createObjectURL(blob);
        a.download = d.title.toLowerCase().replace(/[^a-z0-9]+/g, "_") + ".txt";
      }
      a.click();
    }
