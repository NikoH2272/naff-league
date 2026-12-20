/* Resultados con IA: capturas → naff-resultados-ia (transcribe) → ia/calculator.js (cruza y suma).
   Nada se publica solo: se revisa, se aplica a la tabla del grupo y luego "Guardar cambios". */
(() => {
  const { esc, total, placementPoints } = PYROCORE;
  const SLOTS = 12, MAX_ROOMS = 6;

  const dlg = document.createElement("dialog");
  dlg.className = "ia-dlg";
  document.body.appendChild(dlg);
  const $ = (s) => dlg.querySelector(s);

  let groupId = "", result = [], captureNotes = [], run = 0;

  const key = (s) => String(s || "").trim().toLowerCase();
  const rosterKey = () => `naff_casillas_${groupId}`;
  const status = (t, err) => { const el = $("#ia-status"); el.textContent = t; el.classList.toggle("err", !!err); };

  // Reduce cada captura antes de enviarla (la función tiene memoria y tiempo limitados).
  async function compress(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("No se pudo abrir una captura. Guárdala como PNG o JPG."));
        el.src = url;
      });
      const k = Math.min(1280 / img.naturalWidth, 1);
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      return { media_type: "image/jpeg", data: c.toDataURL("image/jpeg", .85).split(",")[1] };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function renderUploads() {
    const n = Number($("#ia-rooms").value);
    $("#ia-files").innerHTML = Array.from({ length: n }, (_, i) =>
      `<div class="field"><label>Sala ${i + 1} · 2 capturas de resultados</label><input type="file" accept="image/*" multiple data-room></div>`).join("");
  }

  function open(id) {
    const group = NAFF_ADMIN.group(id);
    if (!group) return;
    groupId = id; result = []; run++;
    const names = group.rows.map((r) => r.team.trim());
    while (names.length && !names[names.length - 1]) names.pop();
    let saved = null;
    try { saved = localStorage.getItem(rosterKey()); } catch (_) {}
    const hasPoints = group.rows.some((r) => total(r) !== 0);
    dlg.innerHTML = `
      <div class="ia-head"><h3>Resultados con IA · ${esc(group.title)}</h3><button type="button" class="x" id="ia-close" title="Cerrar">✕</button></div>
      <div class="field"><label>Casillas del lobby (la línea N es la casilla N)</label><textarea id="ia-roster" rows="8">${esc(saved ?? names.join("\n"))}</textarea></div>
      <div class="grid-2">
        <div class="field"><label>Capturas del lobby (1 a 3)</label><input type="file" id="ia-lobby" accept="image/*" multiple></div>
        <div class="field"><label>Salas</label><select id="ia-rooms">${Array.from({ length: MAX_ROOMS }, (_, i) => `<option ${i === 1 ? "selected" : ""}>${i + 1}</option>`).join("")}</select></div>
      </div>
      <div id="ia-files" class="grid-2"></div>
      <div class="toolbar"><button type="button" class="btn sm" id="ia-read">Leer capturas</button><span class="hint" id="ia-status" role="status"></span></div>
      <div id="ia-review" hidden>
        <ul id="ia-notes" class="ia-notes"></ul>
        <div class="table-wrap"><table class="edit-table" id="ia-table"></table></div>
        <div class="toolbar">
          <select id="ia-mode">
            <option value="add" ${hasPoints ? "selected" : ""}>Sumar a los puntos ya cargados</option>
            <option value="replace" ${hasPoints ? "" : "selected"}>Reemplazar los puntos del grupo</option>
          </select>
          <button type="button" class="btn sm" id="ia-apply">Aplicar a la tabla</button>
        </div>
      </div>`;
    renderUploads();
    dlg.showModal();
  }

  // Casillas escritas → filas del grupo (por nombre, para que "Ordenar por total" no las desordene).
  function readRoster() {
    const group = NAFF_ADMIN.group(groupId);
    const lines = $("#ia-roster").value.split(/\r?\n/).map((l) => l.replace(/^\s*\d{1,2}\s*[.)\-:]\s+/, "").trim()).slice(0, SLOTS);
    const used = new Set();
    const roster = lines.map((name, i) => {
      if (!name) return { slot: i + 1, id: `empty-${i + 1}`, team: "" };
      const row = group.rows.find((r) => !used.has(r.id) && key(r.team) === key(name));
      if (!row) throw new Error(`"${name}" (casilla ${i + 1}) no está en la tabla de este grupo.`);
      used.add(row.id);
      return { slot: i + 1, id: row.id, team: row.team.trim() };
    });
    if (!used.size) throw new Error("Escribe los equipos de las casillas.");
    return roster;
  }

  async function read() {
    const btn = $("#ia-read"), mine = ++run;
    try {
      const roster = readRoster();
      const lobbyFiles = [...$("#ia-lobby").files];
      const roomFiles = [...dlg.querySelectorAll("[data-room]")].map((i) => [...i.files]);
      if (lobbyFiles.length < 1 || lobbyFiles.length > 3) throw new Error("Sube de 1 a 3 capturas del lobby.");
      const bad = roomFiles.findIndex((f) => f.length !== 2);
      if (bad >= 0) throw new Error(`Sube exactamente 2 capturas de la sala ${bad + 1}.`);
      try { localStorage.setItem(rosterKey(), $("#ia-roster").value); } catch (_) {}
      btn.disabled = true;
      $("#ia-review").hidden = true;
      status("Preparando capturas…");
      const lobby = await Promise.all(lobbyFiles.map(compress));
      const salas = await Promise.all(roomFiles.map((f) => Promise.all(f.map(compress))));
      status(`La IA está leyendo ${salas.length} sala(s)…`);
      const { data, error } = await NAFF.sb.functions.invoke("naff-resultados-ia", { body: { token: NAFF_ADMIN.token(), lobby, salas } });
      if (error) {
        let msg = error.message;
        try { msg = (await error.context.json()).error || msg; } catch (_) {}
        throw new Error(msg);
      }
      if (mine !== run) return;
      const reading = data.lectura;
      if (!reading.lobby.some((e) => e.players.length)) throw new Error("No se pudieron leer las casillas del lobby.");
      captureNotes = reading.salas.flatMap((caps, i) => caps.map((blocks, c) =>
        blocks.length ? "" : `Sala ${i + 1}: la captura ${c + 1} no devolvió ninguna fila`)).filter(Boolean);
      result = FFCalculator.calculate(roster, reading.lobby, reading.salas.map((caps) =>
        caps.flatMap((blocks, capture) => blocks.map((b) => ({ ...b, capture })))));
      result.forEach((r) => { r.match = r.rooms.every((x) => x.absent) ? "" : r.rowId; });
      renderReview(roster);
      status("Revisa antes de aplicar.");
    } catch (err) {
      if (mine === run) status(err.message, true);
    } finally {
      btn.disabled = false;
    }
  }

  const roomCount = () => Math.max(0, ...result.flatMap((r) => r.rooms.map((x) => x.room)));

  function renderReview(roster) {
    const teams = roster.filter((t) => t.team);
    const rooms = roomCount();
    $("#ia-table").innerHTML = `<thead><tr><th>Leído</th><th>Equipo real</th>${Array.from({ length: rooms }, (_, i) => `<th>Puesto S${i + 1}</th><th>Kills S${i + 1}</th>`).join("")}<th>Total</th></tr></thead>
      <tbody>${result.map((r, i) => `<tr>
        <td>${r.slot ? `Casilla ${r.slot} · ` : "Por identificar · "}${esc(r.team)}</td>
        <td><select data-match="${i}"><option value="">— omitir —</option>${teams.map((t) => `<option value="${esc(t.id)}" ${t.id === r.match ? "selected" : ""}>${t.slot} · ${esc(t.team)}</option>`).join("")}</select></td>
        ${Array.from({ length: rooms }, (_, n) => {
          const j = r.rooms.findIndex((x) => x.room === n + 1), x = r.rooms[j];
          if (!x) return "<td>—</td><td>—</td>";
          return `<td><select data-pos="${i}:${j}">${["X", ...Array.from({ length: 12 }, (_, n) => n + 1)].map((p) => `<option ${p === x.position ? "selected" : ""}>${p}</option>`).join("")}</select></td>
          <td><input type="number" min="0" step="1" value="${x.kills}" data-kills="${i}:${j}">${x.reviewFields?.length ? `<button type="button" class="btn ghost sm" data-confirm="${i}:${j}" title="El puesto y las kills mostrados son correctos">Confirmar</button>` : ""}</td>`;
        }).join("")}
        <td class="total" data-sum="${i}">${total(r)}</td>
      </tr>`).join("")}</tbody>`;
    renderNotes();
    $("#ia-review").hidden = false;
  }

  function renderNotes() {
    const notes = [...captureNotes];
    Array.from({ length: roomCount() }, (_, j) => {
      const at = (r) => r.rooms.find((x) => x.room === j + 1);
      const present = result.filter((r) => at(r) && !at(r).absent);
      const byPos = new Map();
      present.forEach((r) => { const p = at(r).position; if (p !== "X") byPos.set(p, [...(byPos.get(p) || []), r.team]); });
      byPos.forEach((t, p) => { if (t.length > 1) notes.push(`Sala ${j + 1}: puesto ${p} repetido (${t.join(", ")})`); });
      const missing = present.map((_, n) => n + 1).filter((p) => !byPos.has(p));
      if (missing.length) notes.push(`Sala ${j + 1}: nadie quedó con el puesto ${missing.join(", ")}`);
      result.forEach((r) => { if (at(r)?.review) notes.push(`Sala ${j + 1} · ${r.team}: ${at(r).review}`); });
    });
    $("#ia-notes").innerHTML = notes.length ? notes.map((n) => `<li>${esc(n)}</li>`).join("") : "<li>Sin anotaciones: todo coincidió.</li>";
  }

  function recalc(i) {
    const r = result[i];
    r.kills = r.rooms.reduce((s, x) => s + x.kills, 0);
    r.placement = r.rooms.reduce((s, x) => s + x.placement, 0);
    dlg.querySelector(`[data-sum="${i}"]`).textContent = total(r);
    renderNotes();
  }

  function edit(el) {
    const d = el.dataset;
    if (d.match !== undefined) { result[d.match].match = el.value; return; }
    const ref = d.pos ?? d.kills;
    if (ref === undefined) return;
    const [i, j] = ref.split(":").map(Number);
    const room = result[i].rooms[j];
    const field = d.pos !== undefined ? "position" : "kills";
    if (field === "position") {
      room.position = el.value === "X" ? "X" : Number(el.value);
      room.placement = room.position === "X" ? 0 : placementPoints(room.position);
    } else {
      const n = Number(el.value);
      if (!Number.isSafeInteger(n) || n < 0) return;
      room.kills = n;
    }
    room.absent = false;
    room.reviewFields = (room.reviewFields || []).filter((f) => f !== field);
    if (!room.reviewFields.length) room.review = "";
    // Al corregir a mano una fila sin equipo, sigue en "omitir" hasta que se elija.
    recalc(i);
  }

  function apply() {
    const chosen = result.filter((r) => r.match);
    if (!chosen.length) return status("Ningún equipo emparejado.", true);
    const pending = chosen.find((r) => r.rooms.some((x) => x.reviewFields?.length));
    if (pending) return status(`${pending.team}: corrige o confirma las celdas marcadas antes de aplicar.`, true);
    // Varias filas pueden ser el mismo equipo (una sala sin reconocer): se unen si no repiten sala.
    const teams = new Map();
    for (const r of chosen) {
      const rooms = teams.get(r.match) || new Map();
      for (const x of r.rooms.filter((x) => !x.absent)) {
        if (rooms.has(x.room)) return status(`${r.team}: ese equipo ya tiene datos en la sala ${x.room}.`, true);
        rooms.set(x.room, x);
      }
      teams.set(r.match, rooms);
    }
    const count = roomCount();
    NAFF_ADMIN.apply(groupId, [...teams].map(([id, rooms]) => {
      const list = [...rooms.values()], last = rooms.get(count)?.position;
      return { id, kills: list.reduce((n, x) => n + x.kills, 0), placement: list.reduce((n, x) => n + x.placement, 0),
        booyahs: list.filter((x) => x.position === 1).length, lastPos: Number.isInteger(last) ? last : 0 };
    }), $("#ia-mode").value === "replace");
    dlg.close();
  }

  document.addEventListener("click", (e) => {
    const ai = e.target.closest("[data-ai]");
    if (ai) open(ai.dataset.ai);
  });
  dlg.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.id === "ia-close") { run++; dlg.close(); }
    else if (b.id === "ia-read") read();
    else if (b.id === "ia-apply") apply();
    else if (b.dataset.confirm) {
      const [i, j] = b.dataset.confirm.split(":").map(Number);
      Object.assign(result[i].rooms[j], { reviewFields: [], review: "" });
      b.remove();
      renderNotes();
    }
  });
  // Estos controles no llevan data-bind: el panel no los toma como cambios del torneo.
  dlg.addEventListener("input", (e) => edit(e.target));
  dlg.addEventListener("change", (e) => { if (e.target.id === "ia-rooms") renderUploads(); });
})();
