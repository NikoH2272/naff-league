// 404.html: buscador de destinos (secciones y torneos guardados).
(() => {
  const { html, listHistory, useAsync, mount } = NAFFUI;
  const PAGES = [
    ["Inicio", "index.html"],
    ["Calendario", "index.html#calendario"],
    ["Resultados", "index.html#resultados"],
    ["Historial de torneos", "historial.html"],
    ["Reglamento", "index.html#reglamento"],
  ];
  const norm = (x) => x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

  function NotFound() {
    const history = useAsync(() => listHistory().catch(() => []));
    const [query, setQuery] = React.useState("");
    const all = [
      ...PAGES,
      ...(history.data || []).map((h) => [`🏆 ${h.title}`, `torneo.html?id=${encodeURIComponent(h.slug)}`]),
    ];
    const hits = all.filter(([label]) => norm(label).includes(norm(query.trim()))).slice(0, 6);
    return html`
      <div className="panel">
        <p className="nf-code title-teal">404</p>
        <h1>Zona fuera del mapa</h1>
        <p className="h-sub">La página <code>${location.pathname}</code> no existe o cambió de lugar.</p>
        <div className="field">
          <input type="search" aria-label="¿A dónde quieres ir?" placeholder="¿A dónde quieres ir?" value=${query}
            onChange=${(e) => setQuery(e.target.value)} />
        </div>
        <ul className="nf-links">
          ${hits.map(([label, href], i) => html`<li key=${href} style=${{ "--i": i }}><a href=${href}>${label}</a></li>`)}
          ${!hits.length && html`<li className="h-sub">Nada con ese nombre.</li>`}
        </ul>
      </div>`;
  }

  mount("nf-root", NotFound);
})();
