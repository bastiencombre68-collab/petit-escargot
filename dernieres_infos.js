function canWriteLastMinuteInfo() {
      const eff = effectiveProfile();
      return ["presidente", "admin", "bureau", "ca"].includes(eff);
    }

    function formatDurationLabel(minutes) {
      const m = parseInt(minutes, 10) || 0;
      if (m <= 0) return "Masqué immédiatement";
      if (m < 60) return m + " min";
      if (m % 1440 === 0) return (m / 1440) + " j";
      if (m % 60 === 0) return (m / 60) + " h";
      const h = Math.floor(m / 60);
      const rem = m % 60;
      return h + " h " + rem + " min";
    }

    function getCommentExpiryInfo(comment) {
      const created = new Date(comment.createdAt || Date.now()).getTime();
      const durationMs = (parseFloat(comment.displayDurationMinutes) || 0) * 60 * 1000;
      const expiresAt = created + durationMs;
      const remainingMs = expiresAt - Date.now();
      return {
        expired: remainingMs <= 0,
        expiresAt,
        remainingMs
      };
    }

    function formatRemainingTime(remainingMs) {
      if (remainingMs <= 0) return "Expiré";
      const totalSec = Math.floor(remainingMs / 1000);
      const days = Math.floor(totalSec / 86400);
      const hours = Math.floor((totalSec % 86400) / 3600);
      const mins = Math.floor((totalSec % 3600) / 60);
      if (days > 0) return days + "j " + hours + "h restantes";
      if (hours > 0) return hours + "h " + mins + "min restantes";
      return Math.max(1, mins) + " min restantes";
    }

    function addLastMinuteInfo() {
      if (!canWriteLastMinuteInfo()) {
        return alert("Seules la Présidente, les membres du bureau et les membres du CA peuvent publier une dernière info.");
      }
      const title = document.getElementById("infoTitle").value.trim();
      const initialComment = document.getElementById("infoInitialComment").value.trim();
      const durationSelect = document.getElementById("infoCommentDuration").value;
      const customMin = parseFloat(document.getElementById("infoCustomMinutes").value);
      const durationMinutes = durationSelect === "custom" ? (isNaN(customMin) ? 60 : Math.max(1, customMin)) : parseFloat(durationSelect);

      if (!title) return alert("Veuillez saisir l'info de dernière minute.");
      const eff = effectiveProfile();
      const authorLabel = PROFILES[eff] ? PROFILES[eff].label : eff;
      const nowIso = new Date().toISOString();

      const comments = [];
      if (initialComment) {
        comments.push({
          id: "c_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
          author: authorLabel,
          text: initialComment,
          createdAt: nowIso,
          displayDurationMinutes: durationMinutes
        });
      }

      state.lastMinuteInfos.unshift({
        id: "info_" + Date.now(),
        title,
        author: authorLabel,
        authorRole: eff,
        createdAt: nowIso,
        commentDurationMinutes: durationMinutes,
        comments
      });
      saveState();
      render();
    }

    function addInfoComment(infoId) {
      if (!canWriteLastMinuteInfo()) {
        return alert("Seules la Présidente, les membres du bureau et les membres du CA peuvent ajouter un commentaire.");
      }
      const input = document.getElementById("commentText_" + infoId);
      const durSel = document.getElementById("commentDur_" + infoId);
      const customInput = document.getElementById("commentCustom_" + infoId);
      if (!input) return;
      const text = input.value.trim();
      if (!text) return alert("Veuillez saisir un commentaire.");

      const selectedVal = durSel ? durSel.value : "1440";
      const customVal = customInput ? parseFloat(customInput.value) : 60;
      const durationMinutes = selectedVal === "custom" ? (isNaN(customVal) ? 60 : Math.max(1, customVal)) : parseFloat(selectedVal);

      const eff = effectiveProfile();
      const authorLabel = PROFILES[eff] ? PROFILES[eff].label : eff;

      state.lastMinuteInfos = state.lastMinuteInfos.map(info => {
        if (info.id !== infoId) return info;
        const nextComments = Array.isArray(info.comments) ? info.comments.slice() : [];
        nextComments.push({
          id: "c_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
          author: authorLabel,
          text,
          createdAt: new Date().toISOString(),
          displayDurationMinutes: durationMinutes
        });
        return Object.assign({}, info, { comments: nextComments });
      });

      saveState();
      render();
    }

    function deleteInfoComment(infoId, commentId) {
      if (!canWriteLastMinuteInfo()) return;
      state.lastMinuteInfos = state.lastMinuteInfos.map(info => {
        if (info.id !== infoId) return info;
        return Object.assign({}, info, {
          comments: (info.comments || []).filter(c => c.id !== commentId)
        });
      });
      saveState();
      render();
    }

    function toggleDurationCustomField(selectId, customId) {
      const sel = document.getElementById(selectId);
      const wrap = document.getElementById(customId);
      if (!sel || !wrap) return;
      wrap.style.display = sel.value === "custom" ? "flex" : "none";
    }

    function renderDernieresInfos() {
      const writer = canWriteLastMinuteInfo();
      const infos = Array.isArray(state.lastMinuteInfos) ? state.lastMinuteInfos : [];
      const showExpired = state.expiredCommentMode !== "hide";

      return `<div class="panel">
        <div class="panel-header">
          <h2>📣 Dernières infos</h2>
          <span class="pill ${writer ? "ok" : "warn"}">${writer ? "Rédaction autorisée (Présidente / Bureau / CA)" : "Lecture seule (réservé Présidente / Bureau / CA pour écrire)"}</span>
        </div>

        ${writer ? `
          <div class="alert-banner" style="background:#f5f9f7;border-color:#c7dcd2;border-left-color:var(--primary)">
            <h3 style="margin:0 0 10px;color:var(--primary-dark)">✍️ Publier une info de dernière minute</h3>
            <div class="form-grid">
              <div class="field" style="grid-column: span 2;">
                <label>Info de dernière minute</label>
                <input type="text" id="infoTitle" placeholder="Ex. Changement d'horaire, sortie annulée, information urgente...">
              </div>
              <div class="field">
                <label>Durée d'affichage des commentaires (définie à la rédaction)</label>
                <select id="infoCommentDuration" onchange="toggleDurationCustomField('infoCommentDuration', 'infoCustomWrap')">
                  <option value="15">15 minutes</option>
                  <option value="60">1 heure</option>
                  <option value="240">4 heures</option>
                  <option value="1440" selected>24 heures (1 jour)</option>
                  <option value="4320">3 jours</option>
                  <option value="10080">7 jours (1 semaine)</option>
                  <option value="custom">Durée personnalisée (en minutes)</option>
                </select>
              </div>
              <div class="field" id="infoCustomWrap" style="display:none">
                <label>Durée personnalisée (minutes)</label>
                <input type="number" min="1" step="1" id="infoCustomMinutes" value="120" placeholder="Ex. 120">
              </div>
            </div>
            <div class="field" style="margin-bottom:10px">
              <label>Premier commentaire associé (optionnel — même durée d'affichage)</label>
              <textarea id="infoInitialComment" rows="2" placeholder="Précision ou commentaire lié à cette dernière info..."></textarea>
            </div>
            <button type="button" onclick="addLastMinuteInfo()">Publier la dernière info</button>
          </div>
        ` : `
          <div class="alert-banner">
            <strong>Information :</strong> La rédaction des infos de dernière minute et de leurs commentaires est réservée à la <strong>Présidente</strong>, aux <strong>membres du bureau</strong> et aux <strong>membres du CA</strong>.
          </div>
        `}

        <div class="dashboard-stack" style="margin-top:16px">
          ${infos.length ? infos.map(info => {
            const rawComments = Array.isArray(info.comments) ? info.comments : [];
            const visibleComments = rawComments
              .map(c => Object.assign({}, c, { _exp: getCommentExpiryInfo(c) }))
              .filter(c => showExpired || !c._exp.expired);

            return `<div class="panel" style="margin-bottom:0;border:1px solid var(--border);box-shadow:none">
              <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:10px">
                <div>
                  <span class="pill ok">Publié par ${esc(info.author || "Direction")}</span>
                  <span class="pill warn">Durée commentaires : ${esc(formatDurationLabel(info.commentDurationMinutes))}</span>
                  <h3 style="margin:8px 0 4px;color:var(--primary-dark);font-size:1.12rem">${esc(info.title)}</h3>
                  <small style="color:var(--muted)">Publié le ${esc(new Date(info.createdAt || Date.now()).toLocaleString("fr-FR"))}</small>
                </div>
                ${writer ? `<button type="button" class="danger small" onclick="deleteItem('lastMinuteInfos','${info.id}')">Suppr. l'info</button>` : ""}
              </div>

              <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border)">
                <strong style="font-size:0.92rem;color:var(--slate)">💬 Commentaires (${visibleComments.filter(c => !c._exp.expired).length} actif(s))</strong>

                <div style="margin-top:8px;display:flex;flex-direction:column;gap:8px">
                  ${visibleComments.length ? visibleComments.map(c => `
                    <div style="padding:10px 12px;border-radius:10px;background:${c._exp.expired ? "#f9f1f1" : "var(--surface-alt)"};border:1px solid ${c._exp.expired ? "#e7c9c9" : "var(--border)"}">
                      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px">
                        <div>
                          <strong style="font-size:0.88rem">${esc(c.author || "Membre")}</strong>
                          <small style="color:var(--muted);margin-left:6px">${esc(new Date(c.createdAt || Date.now()).toLocaleString("fr-FR"))}</small>
                        </div>
                        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                          <span class="pill ${c._exp.expired ? "locked" : "ok"}">${c._exp.expired ? "Affichage expiré" : esc(formatRemainingTime(c._exp.remainingMs))}</span>
                          <span class="pill">Durée : ${esc(formatDurationLabel(c.displayDurationMinutes))}</span>
                          ${writer ? `<button type="button" class="danger small" onclick="deleteInfoComment('${info.id}','${c.id}')">Suppr.</button>` : ""}
                        </div>
                      </div>
                      <p style="margin:6px 0 0;font-size:0.9rem;${c._exp.expired ? "color:var(--muted);font-style:italic" : ""}">${esc(c.text)}</p>
                    </div>
                  `).join("") : `<p style="color:var(--muted);font-size:0.88rem;margin:6px 0">Aucun commentaire visible pour le moment.</p>`}
                </div>

                ${writer ? `
                  <div style="margin-top:12px;padding:10px 12px;border-radius:10px;background:#fafcfb;border:1px dashed var(--border)">
                    <div class="form-grid" style="margin-bottom:8px">
                      <div class="field" style="grid-column: span 2;">
                        <label>Nouveau commentaire</label>
                        <input type="text" id="commentText_${info.id}" placeholder="Ajouter un commentaire sur cette info...">
                      </div>
                      <div class="field">
                        <label>Durée d'affichage du commentaire</label>
                        <select id="commentDur_${info.id}" onchange="toggleDurationCustomField('commentDur_${info.id}', 'commentCustomWrap_${info.id}')">
                          <option value="15">15 minutes</option>
                          <option value="60">1 heure</option>
                          <option value="240">4 heures</option>
                          <option value="1440" ${String(info.commentDurationMinutes) === "1440" ? "selected" : ""}>24 heures (1 jour)</option>
                          <option value="4320">3 jours</option>
                          <option value="10080">7 jours (1 semaine)</option>
                          <option value="custom">Personnalisée (minutes)</option>
                        </select>
                      </div>
                      <div class="field" id="commentCustomWrap_${info.id}" style="display:none">
                        <label>Minutes</label>
                        <input type="number" min="1" step="1" id="commentCustom_${info.id}" value="${esc(info.commentDurationMinutes || 60)}">
                      </div>
                    </div>
                    <button type="button" class="small" onclick="addInfoComment('${info.id}')">Ajouter le commentaire</button>
                  </div>
                ` : ""}
              </div>
            </div>`;
          }).join("") : `<p style="color:var(--muted)">Aucune dernière info publiée pour le moment.</p>`}
        </div>
      </div>`;
    }
