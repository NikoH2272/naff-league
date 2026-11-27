// Panel admin → "Finalizar e historial".
(() => {
  const { html, listHistory, explain, useAsync, date, podiumOf, mount } = NAFFUI;
  const { useState } = React;

  const rpc = async (fn, args) => {
    let token = null;
    try { token = localStorage.getItem("naff_staff_token"); } catch (_) {}
    const { data, error } = await NAFF.sb.rpc(fn, { p_token: token, ...args });
    if (error) throw explain(error);
    return data;
  };

  function Archive() {
    const list = useAsync(listHistory);
    const [title, setTitle] = useState("");
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState(null);

    const save = async (e) => {
      e.preventDefault();
      if (window.NAFF_ADMIN?.isDirty()) return setMsg({ err: true, text: "Primero pulsa «Guardar cambios»: hay cambios sin publicar." });
      setBusy(true); setMsg(null);
      try {
        const current = await NAFF.fetchFromSupabase();
        const champion = podiumOf(current.results).rows[0]?.team || "";
        const question = champion
          ? `¿Finalizar y guardar «${title.trim()}»?\nCampeón: ${champion}`
          : `«${title.trim()}» no tiene puntos cargados, se guardará sin campeón. ¿Continuar?`;
        if (!confirm(question)) return;
        const slug = await rpc("naff_staff_archive", { p_title: title.trim(), p_champion: champion });
        setTitle("");
        setMsg({ text: "Torneo guardado ✓", slug });
        list.reload();
        await window.NAFF_ADMIN?.reload();
      } catch (err) {
        setMsg({ err: true, text: err.message });
      } finally {
        setBusy(false);
      }
    };

    const remove = async (item) => {
      if (!confirm(`¿Eliminar «${item.title}» del historial? No se puede deshacer.`)) return;
      try { await rpc("naff_staff_delete_history", { p_id: item.id }); list.reload(); }
      catch (err) { setMsg({ err: true, text: err.message }); }
    };

    return html`
      <div>
        <form className="row-card" onSubmit=${save}>
          <div className="field">
            <label htmlFor="h-title">Nombre con el que quedará en el historial</label>
            <input id="h-title" required minLength="3" maxLength="80" value=${title} placeholder="NAFF CUP"
              onChange=${(e) => setTitle(e.target.value)} />
          </div>
          <button className="btn" type="submit" disabled=${busy}>${busy ? "Guardando…" : "Finalizar y guardar torneo"}</button>
          <p className="hint">Marca el torneo como «Finalizado» y no borra ninguna tabla.</p>
          ${msg && html`<p className="hint" role="status" style=${{ color: msg.err ? "#ff8b96" : "var(--lav)" }}>
            ${msg.text} ${msg.slug && html`<a href=${`torneo.html?id=${msg.slug}`} target="_blank">Ver su página →</a>`}</p>`}
        </form>
        ${list.loading && html`<p className="hint">Cargando…</p>`}
        ${list.error && html`<p className="hint" style=${{ color: "#ff8b96" }}>${list.error.message}</p>`}
        ${list.data && list.data.map((item) => html`
          <div className="row-card h-item" key=${item.id}>
            <span><b>${item.title}</b><br /><small className="h-sub">${date(item.finished_at)} · 🏆 ${item.champion || "—"}</small></span>
            <span className="toolbar">
              <a className="btn ghost sm" href=${`torneo.html?id=${encodeURIComponent(item.slug)}`} target="_blank">Ver</a>
              <button type="button" className="btn danger sm" onClick=${() => remove(item)}>Eliminar</button>
            </span>
          </div>`)}
      </div>`;
  }

  // Se monta al abrir la pestaña, cuando ya hay sesión.
  const button = document.querySelector('#menu [data-p="history"]');
  button?.addEventListener("click", () => mount("history-root", Archive), { once: true });
})();
