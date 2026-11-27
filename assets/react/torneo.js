// torneo.html?id=…: resultados fijos de un torneo guardado.
(() => {
  const { html, getHistory, useAsync, date, rankOf, podiumOf, Skeleton, CountUp, mount } = NAFFUI;
  const { total } = NAFF;
  const id = new URLSearchParams(location.search).get("id") || "";

  const Table = ({ results, table }) => {
    const rows = rankOf(results, table);
    const q = Number(table.qualify) || 0;
    if (!rows.length) return html`<p className="empty">Sin equipos en esta tabla.</p>`;
    return html`
      <div className="table-wrap"><table className="standings">
        <thead><tr><th>#</th><th>Equipo</th><th className="num" title="Booyahs">BY</th><th className="num">Kills</th><th className="num">P.P</th><th className="num">Sanc.</th><th className="num">Total</th></tr></thead>
        <tbody>${rows.map((r, k) => html`
          <tr key=${k} style=${{ "--i": k }} className=${`${k < q ? "qualified" : ""} ${k === q - 1 ? "cutline" : ""}`}>
            <td><span className="pos-badge">${k + 1}</span></td>
            <td>${r.team}</td>
            <td className="num">${Number(r.booyahs) || 0}</td>
            <td className="num">${Number(r.kills) || 0}</td>
            <td className="num">${Number(r.placement) || 0}</td>
            <td className=${`num ${r.penalty ? "pen" : ""}`}>${r.penalty ? `-${r.penalty}` : 0}</td>
            <td className="num total">${total(r)}</td>
          </tr>`)}
        </tbody>
      </table></div>`;
  };

  function Results({ results }) {
    const phases = [...new Set(results.map((g) => g.phase))];
    const [phase, setPhase] = React.useState(podiumOf(results).phase || phases[phases.length - 1]);
    const [pick, setPick] = React.useState(0);
    const tables = results.filter((g) => g.phase === phase)
      .sort((a, b) => (b.kind === "general") - (a.kind === "general"));
    const table = tables[pick] || tables[0];
    if (!table) return html`<div className="panel empty">Este torneo se guardó sin tablas.</div>`;
    return html`
      <div className="h-results">
        <div className="h-toolbar">${phases.map((p) => html`
          <button key=${p} className=${`tab ${p === phase ? "active" : ""}`} onClick=${() => { setPhase(p); setPick(0); }}>${p}</button>`)}
        </div>
        <div className="h-toolbar" id="t-tables">${tables.map((t, i) => html`
          <button key=${i} className=${`tab ${t === table ? "active" : ""}`} onClick=${() => setPick(i)}>${t.kind === "general" ? "Tabla general" : t.title}</button>`)}
        </div>
        <div key=${`${phase}-${tables.indexOf(table)}`} className="panel h-swap" data-swipe="t-tables"><${Table} results=${results} table=${table} /></div>
        <p className="swipe-hint">Desliza la tabla para cambiar de grupo</p>
      </div>`;
  }

  function Torneo() {
    const { loading, data, error, reload } = useAsync(() => getHistory(id));
    const [copied, setCopied] = React.useState(false);
    React.useEffect(() => { if (data) document.title = `${data.title} · Resultados`; }, [data]);

    if (loading) return html`<${Skeleton} label="Cargando resultados" />`;
    if (error) return html`
      <div className="panel empty"><p>${error.message}</p><button className="btn sm" onClick=${reload}>Reintentar</button></div>`;
    if (!data) return html`
      <div className="panel empty"><p>Ese torneo no existe o fue eliminado.</p><a className="btn sm" href="historial.html">Ver historial</a></div>`;

    const snap = data.snapshot || {};
    const results = snap.results || [];
    const podium = podiumOf(results);
    const share = async () => {
      // En celular se abre el menú nativo (WhatsApp, Instagram…).
      if (navigator.share) {
        try { return await navigator.share({ title: data.title, url: location.href }); }
        catch (err) { if (err.name === "AbortError") return; }
      }
      try { await navigator.clipboard.writeText(location.href); setCopied(true); }
      catch (_) { prompt("Copia el enlace:", location.href); }
    };

    return html`
      <div>
        <div className="section-head"><div>
          <span className="eyebrow">Finalizado · ${date(data.finished_at)}</span>
          <h2>${data.title}</h2>
        </div></div>
        ${podium.rows.length > 0 && html`
          <div className="podium">${podium.rows.map((r, k) => html`
            <div key=${k} className=${`panel fx-tilt p${k + 1}`}>
              <span>${["🥇 Campeón", "🥈 Segundo", "🥉 Tercero"][k]}</span>
              <b>${r.team}</b>
              <span><${CountUp} to=${total(r)} /> pts · ${r.kills} kills</span>
            </div>`)}
          </div>`}
        ${(snap.prizes || []).length > 0 && html`
          <div className="h-toolbar">${snap.prizes.map((p, i) => html`<span key=${i} className="chip">${p.place}: ${p.amount}</span>`)}</div>`}
        <${Results} results=${results} />
        <div className="h-actions">
          <button className="btn" onClick=${share}>${copied ? "Enlace copiado ✓" : "Compartir enlace"}</button>
          <a className="btn ghost" href="historial.html">Todos los torneos</a>
        </div>
      </div>`;
  }

  mount("torneo-root", Torneo);
})();
