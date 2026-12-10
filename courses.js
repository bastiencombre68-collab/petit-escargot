function renderCourses() {
      return `<div class="panel">
        <div class="panel-header">
          <h2>🛒 Liste de courses</h2>
          <div class="controls no-print">
            <button type="button" class="secondary small" onclick="window.print()">🖨️ Imprimer la liste</button>
          </div>
        </div>
        <div class="form-grid">
          <div class="field">
            <label>Date des prochaines courses (actuelle : ${state.shoppingDate ? esc(state.shoppingDate) : "Non définie"})</label>
            <input type="date" id="shopDateInput" value="${esc(state.shoppingDate)}" onchange="updateShopDate(this.value)">
          </div>
          <div class="field"><label>Article</label><input type="text" id="shopItemName" placeholder="Ex. Couches, goûter, papier..."></div>
          <div class="field"><label>Quantité</label><input type="text" id="shopItemQty" placeholder="Ex. 2 paquets"></div>
          <div class="field"><label>Rayon / Catégorie</label><input type="text" id="shopItemCat" placeholder="Ex. Hygiène, Alimentation"></div>
        </div>
        <button type="button" class="no-print" onclick="addShopItem()">Ajouter à la liste</button>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Fait</th><th>Article</th><th>Quantité</th><th>Catégorie</th><th class="no-print">Actions</th></tr></thead>
            <tbody>
              ${state.shoppingItems.length ? state.shoppingItems.map(i => `<tr>
                <td><input type="checkbox" ${i.done ? "checked" : ""} onchange="toggleShopItem('${i.id}')"></td>
                <td style="${i.done ? "text-decoration:line-through;color:var(--muted)" : ""}"><strong>${esc(i.name)}</strong></td>
                <td>${esc(i.qty || "1")}</td>
                <td>${esc(i.cat || "Général")}</td>
                <td class="no-print"><button type="button" class="danger small" onclick="deleteItem('shoppingItems','${i.id}')">Suppr.</button></td>
              </tr>`).join("") : `<tr><td colspan="5">Aucun article dans la liste de courses.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>`;
    }

    function updateShopDate(val) { state.shoppingDate = val; saveState(); render(); }
    function addShopItem() {
      const name = document.getElementById("shopItemName").value.trim();
      if (!name) return alert("Veuillez indiquer le nom de l'article.");
      state.shoppingItems.push({
        id: "sh_" + Date.now(),
        name,
        qty: document.getElementById("shopItemQty").value.trim() || "1",
        cat: document.getElementById("shopItemCat").value.trim() || "Général",
        done: false
      });
      saveState();
      render();
    }
    function toggleShopItem(id) {
      state.shoppingItems = state.shoppingItems.map(i => i.id === id ? { ...i, done: !i.done } : i);
      saveState();
      render();
    }
