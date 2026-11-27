// Panel admin → "Resumen": estado del torneo de un vistazo y atajo a cada sección.
(() => {
  const { html, listHistory, useAsync, mount } = NAFFUI;
  const { useState, useEffect } = React;
  const { PHASES, STATES, hasTeam, safeUrl } = NAFF;

  const go = (pane) => document.querySelector(`#menu [data-p="${pane}"]`)?.click();

  // Se repinta cada vez que admin.js carga o modifica los datos.
  const useAdminData = () => {
    const [, setTick] = useState(0);
    useEffect(() => {
      const update = () => setTick((n) => n + 1);
      addEventListener("naff:data", update);
      return () => removeEventListener("naff:data", update);
    }, []);
    return window.NAFF_ADMIN?.data();
  };

  function Dashboard() {
    const data = useAdminData();
    const history = useAsync(() => listHistory().catch(() => null));
    if (!data) return html`<p className="hint">Cargando…</p>`;

    const t = data.tournament, links = data.links;
    const groups = data.results.filter((g) => g.kind !== "general");
    const teams = groups.reduce((n, g) => n + g.rows.filter(hasTeam).length, 0);
    const active = data.schedule.filter((m) => m.visible).length;
    const sponsors = data.sponsors.filter((s) => s.name || s.logo).length;
    const size = Number(t.teamsPerGroup) || 12;

    const phases = [...PHASES, ...groups.map((g) => g.phase)]
      .filter((p, i, a) => a.indexOf(p) === i && groups.some((g) => g.phase === p))
      .map((phase) => {
        const list = groups.filter((g) => g.phase === phase);
        const loaded = list.reduce((n, g) => n + g.rows.filter(hasTeam).length, 0);
        const scored = list.filter((g) => g.rows.some((r) => Number(r.kills) + Number(r.placement) > 0)).length;
        return { phase, loaded, scored, groups: list.length, pct: Math.min(100, Math.round((loaded / (list.length * size)) * 100)) };
      });

    const checks = [
      ["general", Boolean(t.name && t.prizePool), "Nombre y prize pool"],
      ["links", Boolean(safeUrl(links.instagram)), "Enlace de Instagram"],
      ["links", Boolean(safeUrl(links.infoGroup)), "Grupo de información"],
      ["prizes", data.prizes.length > 0 && data.prizes.every((p) => p.amount && p.amount !== "TBD"), "Premios definidos"],
      ["schedule", active > 0, "Fechas visibles en la web"],
      ["results", teams > 0, "Equipos cargados"],
      ["sponsors", sponsors > 0, "Sponsors"],
    ];

    const tiles = [
      ["general", STATES[t.state], "Estado"],
      ["results", teams, "Equipos cargados"],
      ["results", groups.length, "Grupos"],
      ["schedule", `${active}/${data.schedule.length}`, "Fechas activas"],
      ["sponsors", sponsors, "Sponsors"],
      ["history", history.data ? history.data.length : "—", "Torneos guardados"],
    ];

    return html`
      <div>
        <div className="dash-tiles">${tiles.map(([pane, value, label]) => html`
          <button type="button" key=${label} className="stat" onClick=${() => go(pane)}>
            <b style=${typeof value === "string" && value.length > 6 ? { fontSize: "19px" } : null}>${value}</b><span>${label}</span>
          </button>`)}
        </div>
        <div className="dash-cols">
          <div className="row-card">
            <div className="row-head"><b>Avance por fase</b></div>
            ${phases.map((p) => html`
              <div key=${p.phase}>
                <div className="dash-line"><span>${p.phase}</span><span className="h-sub">${p.loaded} equipos · ${p.scored}/${p.groups} grupos con puntos</span></div>
                <div className="dash-bar" role="progressbar" aria-label=${p.phase} aria-valuenow=${p.pct} aria-valuemin="0" aria-valuemax="100"><i style=${{ width: `${p.pct}%` }}></i></div>
              </div>`)}
            ${!phases.length && html`<p className="hint">Aún no hay grupos creados.</p>`}
          </div>
          <div className="row-card">
            <div className="row-head"><b>Pendientes</b><span className="h-sub">${checks.filter((c) => c[1]).length}/${checks.length} listo</span></div>
            <ul className="dash-check">${checks.map(([pane, ok, label]) => html`
              <li key=${label}><button type="button" onClick=${() => go(pane)}>
                <span className=${ok ? "ok" : "todo"} aria-label=${ok ? "Listo" : "Pendiente"}>${ok ? "✔" : "●"}</span>${label}
              </button></li>`)}
            </ul>
          </div>
        </div>
        <div className="toolbar" style=${{ marginTop: "8px" }}>
          <button type="button" className="btn sm" onClick=${() => go("results")}>Cargar resultados</button>
          <button type="button" className="btn ghost sm" onClick=${() => go("history")}>Finalizar torneo</button>
          <a className="btn ghost sm" href="index.html" target="_blank">Ver la web</a>
        </div>
      </div>`;
  }

  mount("dash-root", Dashboard);

  addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      const save = document.querySelector("#save");
      if (!document.querySelector("#savebar").hidden && !save.disabled) save.click();
    }
  });
})();
