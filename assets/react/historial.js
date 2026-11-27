// historial.html: todos los torneos guardados, con buscador.
(() => {
  const { html, listHistory, useAsync, Card, Skeleton, mount } = NAFFUI;
  const norm = (x) => (x || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

  function Historial() {
    const { loading, data, error, reload } = useAsync(listHistory);
    const [query, setQuery] = React.useState("");
    if (loading) return html`<${Skeleton} label="Cargando historial" />`;
    if (error) return html`
      <div className="panel empty"><p>${error.message}</p><button className="btn sm" onClick=${reload}>Reintentar</button></div>`;
    if (!data.length) return html`<div className="panel empty">Todavía no hay torneos guardados.</div>`;

    const hits = data.filter((h) => norm(`${h.title} ${h.champion}`).includes(norm(query.trim())));
    return html`
      <div>
        <div className="field h-search">
          <input type="search" aria-label="Buscar torneo o campeón" placeholder="Busca por torneo o campeón…"
            value=${query} onChange=${(e) => setQuery(e.target.value)} />
        </div>
        ${hits.length
          ? html`<div className="h-grid">${hits.map((item, i) => html`<${Card} key=${item.slug} item=${item} index=${i} />`)}</div>`
          : html`<div className="panel empty">Sin coincidencias.</div>`}
      </div>`;
  }

  mount("historial-root", Historial);
})();
