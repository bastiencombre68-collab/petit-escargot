let pendingTreasuryFile = { name: "", data: "" };

    function handleTreasuryFile(file) {
      if (!file) return;
      const status = document.getElementById("trFileStatus");
      if (file.size > 1500000) {
        pendingTreasuryFile = { name: file.name + " (référence seule > 1,5 Mo)", data: "" };
        if (status) status.textContent = "⚠️ Facture volumineuse : référence enregistrée sans contenu lourd (" + file.name + ")";
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        pendingTreasuryFile = { name: file.name, data: reader.result };
        if (status) status.textContent = "✅ Facture prête à être jointe : " + file.name;
      };
      reader.readAsDataURL(file);
    }

    function viewTreasuryInvoice(id) {
      const t = state.treasury.find(x => x.id === id);
      if (!t || !t.invoiceName) return;
      let previewHtml = "";
      if (t.invoiceData && t.invoiceData.startsWith("data:image/")) {
        previewHtml = `<img src="${t.invoiceData}" alt="${esc(t.invoiceName)}" style="max-width:100%;border-radius:8px;margin-top:10px">`;
      } else if (t.invoiceData && t.invoiceData.startsWith("data:application/pdf")) {
        previewHtml = `<iframe src="${t.invoiceData}" style="width:100%;height:420px;border:1px solid var(--border);border-radius:8px;margin-top:10px"></iframe>`;
      } else {
        previewHtml = `<p style="color:var(--muted);margin-top:8px">Aperçu intégré non disponible pour ce format. Utilisez le bouton Télécharger pour ouvrir la facture.</p>`;
      }
      openModal(
        "Facture — " + (t.invoiceName || "Pièce jointe"),
        `<p><strong>Écriture :</strong> ${esc(t.label)} (${esc(t.type)} — ${(parseFloat(t.amount) || 0).toFixed(2)} €)</p>
         <p><strong>Date :</strong> ${esc(t.date || "—")}</p>
         <p><strong>Fichier :</strong> ${esc(t.invoiceName)}</p>
         ${previewHtml}`
      );
    }

    function downloadTreasuryInvoice(id) {
      const t = state.treasury.find(x => x.id === id);
      if (!t || !t.invoiceName) return;
      const a = document.createElement("a");
      if (t.invoiceData) {
        a.href = t.invoiceData;
        a.download = t.invoiceName;
      } else {
        const blob = new Blob(["Facture référencée : " + t.invoiceName + "\\nLibellé : " + t.label + "\\nMontant : " + t.amount + " €"], { type: "text/plain;charset=utf-8" });
        a.href = URL.createObjectURL(blob);
        a.download = t.invoiceName.replace(/[^a-zA-Z0-9._-]+/g, "_") + ".txt";
      }
      a.click();
    }

    function renderTresorerie() {
      let recettes = 0, depenses = 0;
      state.treasury.forEach(t => {
        const val = parseFloat(t.amount) || 0;
        if (t.type === "Recette") recettes += val; else depenses += val;
      });
      const solde = recettes - depenses;
      return `<div class="panel">
        <div class="panel-header">
          <h2>💶 Trésorerie</h2>
          <button type="button" class="secondary small" onclick="exportTreasuryCsv()">Exporter CSV</button>
        </div>
        <div class="kpi-row">
          <div class="kpi"><span>Recettes</span><strong>+${recettes.toFixed(2)} €</strong></div>
          <div class="kpi"><span>Dépenses</span><strong>-${depenses.toFixed(2)} €</strong></div>
          <div class="kpi"><span>Solde actuel</span><strong>${solde.toFixed(2)} €</strong></div>
        </div>
        <div class="form-grid">
          <div class="field"><label>Type</label><select id="trType"><option>Recette</option><option>Dépense</option></select></div>
          <div class="field"><label>Date</label><input type="date" id="trDate"></div>
          <div class="field"><label>Libellé</label><input type="text" id="trLabel" placeholder="Ex. Cotisation, matériel..."></div>
          <div class="field"><label>Montant (€)</label><input type="number" step="0.01" id="trAmount" placeholder="0.00"></div>
        </div>
        <div class="dropzone" id="trDropzone" onclick="document.getElementById('trFileInput').click()">
          <input type="file" id="trFileInput" accept=".pdf,image/*,.txt,.csv,.doc,.docx" style="display:none" onchange="handleTreasuryFile(this.files[0])">
          <div id="trFileStatus">🧾 Déposer ou cliquer pour joindre une facture (PDF, photo, scan...)</div>
        </div>
        <button type="button" onclick="addTreasury()">Ajouter l'écriture</button>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Type</th><th>Libellé</th><th>Montant</th><th>Facture</th><th>Actions</th></tr></thead>
            <tbody>
              ${state.treasury.length ? state.treasury.map(t => `<tr>
                <td>${esc(t.date || "—")}</td>
                <td><span class="pill ${t.type === "Recette" ? "ok" : "warn"}">${esc(t.type)}</span></td>
                <td>${esc(t.label)}</td>
                <td><strong>${(parseFloat(t.amount) || 0).toFixed(2)} €</strong></td>
                <td>${t.invoiceName ? `
                  <div><small><strong>${esc(t.invoiceName)}</strong></small></div>
                  <div style="margin-top:4px;display:flex;gap:4px;flex-wrap:wrap">
                    <button type="button" class="secondary small" onclick="viewTreasuryInvoice('${t.id}')">Voir</button>
                    <button type="button" class="small" onclick="downloadTreasuryInvoice('${t.id}')">Télécharger</button>
                  </div>
                ` : `<small style="color:var(--muted)">Aucune facture</small>`}</td>
                <td><button type="button" class="danger small" onclick="deleteItem('treasury','${t.id}')">Suppr.</button></td>
              </tr>`).join("") : `<tr><td colspan="6">Aucune écriture comptable enregistrée.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>`;
    }

    function addTreasury() {
      const label = document.getElementById("trLabel").value.trim();
      const amount = parseFloat(document.getElementById("trAmount").value);
      if (!label || isNaN(amount)) return alert("Veuillez saisir un libellé et un montant valide.");
      state.treasury.unshift({
        id: "tr_" + Date.now(),
        type: document.getElementById("trType").value,
        date: document.getElementById("trDate").value,
        label,
        amount,
        invoiceName: pendingTreasuryFile.name || "",
        invoiceData: pendingTreasuryFile.data || ""
      });
      pendingTreasuryFile = { name: "", data: "" };
      saveState();
      render();
    }

    function exportTreasuryCsv() {
      const rows = [["Date", "Type", "Libellé", "Montant", "Facture"]];
      state.treasury.forEach(t => rows.push([t.date, t.type, t.label, t.amount, t.invoiceName || ""]));
      downloadCsv("tresorerie_petit_escargot.csv", rows);
    }
