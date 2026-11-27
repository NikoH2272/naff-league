// Base común de los módulos React (sin compilación: React UMD + htm).
const NAFFUI = (() => {
  const html = htm.bind(React.createElement);
  const { useState, useEffect } = React;
  const MISSING = "El historial aún no está activado (falta ejecutar supabase/historial.sql).";

  const explain = (error) =>
    new Error(/naff_history|naff_staff_archive|naff_staff_delete_history|schema cache/i.test(error.message) ? MISSING : error.message);

  // Sin Supabase configurado se lee data.json → "history": [] (solo para pruebas locales).
  const localHistory = async () => (await NAFF.loadData()).history || [];

  const listHistory = async () => {
    if (!NAFF.sb) return localHistory();
    const { data, error } = await NAFF.sb.from("naff_history")
      .select("id,slug,title,champion,finished_at").order("finished_at", { ascending: false });
    if (error) throw explain(error);
    return data;
  };

  const getHistory = async (slug) => {
    if (!NAFF.sb) return (await localHistory()).find((h) => h.slug === slug) || null;
    // saved_by no es de lectura pública: se piden las columnas una por una.
    const { data, error } = await NAFF.sb.from("naff_history")
      .select("id,slug,title,champion,finished_at,snapshot").eq("slug", slug).maybeSingle();
    if (error) throw explain(error);
    return data;
  };

  // { loading, data, error, reload }
  const useAsync = (fn, deps = []) => {
    const [state, setState] = useState({ loading: true });
    const [tick, setTick] = useState(0);
    useEffect(() => {
      let alive = true;
      fn().then(
        (data) => alive && setState({ loading: false, data }),
        (error) => alive && setState({ loading: false, error }),
      );
      return () => { alive = false; };
    }, [...deps, tick]);
    return { ...state, reload: () => setTick((n) => n + 1) };
  };

  const date = (iso) => {
    const d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleDateString("es", { dateStyle: "long" });
  };

  const scored = (r) => (Number(r.kills) || 0) + (Number(r.placement) || 0) > 0;
  const rankOf = (results, table) =>
    table.kind === "general"
      ? NAFF.generalRows(results, table.phase)
      : NAFF.sortRows(table.rows.filter(NAFF.hasTeam));

  // Podio: la fase más avanzada con puntos (la Final si ya se jugó).
  const podiumOf = (results = []) => {
    const known = [...NAFF.PHASES];
    const used = [...new Set(results.map((g) => g.phase))];
    // Las fases fuera de la lista oficial van antes, para que no le ganen a la Final.
    const phases = [...used.filter((p) => !known.includes(p)), ...known.filter((p) => used.includes(p))];
    for (const phase of phases.reverse()) {
      const rows = NAFF.generalRows(results, phase).filter(scored);
      if (rows.length) return { phase, rows: rows.slice(0, 3) };
    }
    return { phase: "", rows: [] };
  };

  // Siluetas mientras llegan los datos.
  const Skeleton = ({ label, count = 3 }) => html`
    <div className="skeletons" role="status" aria-label=${label}>
      ${Array.from({ length: count }, (_, i) => html`<div key=${i} className="skeleton"></div>`)}
    </div>`;

  // Número que sube desde 0 hasta su valor.
  const CountUp = ({ to }) => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const [n, setN] = useState(still ? to : 0);
    useEffect(() => {
      if (still) return setN(to);
      let frame, from;
      const step = (now) => {
        from ??= now;
        const p = Math.min(1, (now - from) / 1100);
        setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
        if (p < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
      return () => cancelAnimationFrame(frame);
    }, [to]);
    return n;
  };

  const Card = ({ item, index = 0 }) => html`
    <a style=${{ "--i": index }} className="panel h-card fx-tilt" href=${`torneo.html?id=${encodeURIComponent(item.slug)}`}>
      <time dateTime=${item.finished_at}>${date(item.finished_at)}</time>
      <h3>${item.title}</h3>
      <span className="h-champ">🏆 ${item.champion || "Sin campeón registrado"}</span>
      <span className="h-sub">Ver resultados →</span>
    </a>`;

  const mount = (id, component) => {
    const el = document.getElementById(id);
    if (el) ReactDOM.createRoot(el).render(React.createElement(component));
  };

  return { html, listHistory, getHistory, explain, useAsync, date, rankOf, podiumOf, scored, Card, Skeleton, CountUp, mount };
})();
