// Portada: últimos torneos guardados. No se muestra si aún no hay ninguno.
(() => {
  const { html, listHistory, useAsync, Card, mount } = NAFFUI;

  function Champions() {
    const { data } = useAsync(listHistory);
    if (!data || !data.length) return null;
    return html`
      <section className="block" id="campeones">
        <div className="container">
          <div className="section-head"><div><span className="eyebrow">Historial</span><h2>Salón de campeones</h2></div></div>
          <div className="h-grid">${data.slice(0, 3).map((item, i) => html`<${Card} key=${item.slug} item=${item} index=${i} />`)}</div>
          <div className="h-actions"><a className="btn ghost" href="historial.html">Ver todos los torneos</a></div>
        </div>
      </section>`;
  }

  mount("champions-root", Champions);
})();
