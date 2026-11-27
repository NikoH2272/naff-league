// Interacciones táctiles: barra inferior, deslizar entre pestañas, onda al tocar,
// vibración ligera y cerrar el reglamento arrastrando hacia abajo.
(() => {
  const { html } = NAFFUI;
  const { useEffect, useState } = React;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const touch = matchMedia("(pointer: coarse)").matches;

  // ── Onda + vibración ────────────────────────────────────────────
  document.addEventListener("click", (e) => {
    const el = e.target.closest?.(".btn, .tab, .dock-item");
    if (!el || el.disabled) return;
    if (touch && e.isTrusted) navigator.vibrate?.(8);
    if (reduce) return;
    const r = el.getBoundingClientRect();
    const dot = document.createElement("span");
    dot.className = "ripple";
    // Con teclado no hay coordenadas: la onda sale del centro.
    dot.style.left = `${e.clientX ? e.clientX - r.left : r.width / 2}px`;
    dot.style.top = `${e.clientY ? e.clientY - r.top : r.height / 2}px`;
    el.appendChild(dot);
    setTimeout(() => dot.remove(), 600);
  });

  // ── La pestaña activa queda centrada en su tira ─────────────────
  document.addEventListener("click", (e) => {
    const tab = e.target.closest?.(".tabs .tab");
    const strip = tab?.parentElement;
    if (!strip) return;
    const t = tab.getBoundingClientRect(), s = strip.getBoundingClientRect();
    strip.scrollBy({ left: t.left + t.width / 2 - s.left - s.width / 2, behavior: reduce ? "auto" : "smooth" });
  });

  // ── Deslizar: [data-swipe="id-de-las-pestañas"] ─────────────────
  const scrollsSideways = (el, stop) => {
    for (; el && el !== stop; el = el.parentElement) {
      if (el.scrollWidth > el.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true;
    }
    return false;
  };
  let start = null;
  document.addEventListener("touchstart", (e) => {
    const area = e.touches.length === 1 && e.target.closest?.("[data-swipe]");
    start = area && !scrollsSideways(e.target, area)
      ? { area, x: e.touches[0].clientX, y: e.touches[0].clientY, at: Date.now() } : null;
  }, { passive: true });
  document.addEventListener("touchcancel", () => { start = null; }, { passive: true });
  document.addEventListener("touchend", (e) => {
    if (!start) return;
    const { area, x, y, at } = start;
    start = null;
    const dx = e.changedTouches[0].clientX - x, dy = e.changedTouches[0].clientY - y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.8 || Date.now() - at > 600) return;
    const tabs = [...(document.getElementById(area.dataset.swipe)?.querySelectorAll(".tab") || [])];
    const now = tabs.findIndex((t) => t.classList.contains("active"));
    const next = tabs[now + (dx < 0 ? 1 : -1)];
    if (now < 0 || !next) return;
    next.click();
    navigator.vibrate?.(8);
    if (reduce) return;
    area.animate(
      [{ opacity: 0, transform: `translateX(${dx < 0 ? 48 : -48}px)` }, { opacity: 1, transform: "none" }],
      { duration: 320, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
  }, { passive: true });

  // ── Reglamento: arrastrar la cabecera hacia abajo lo cierra ─────
  const dlg = document.getElementById("rules-dialog");
  if (dlg) {
    const head = dlg.querySelector(".rules-head"), sheet = dlg.querySelector(".rules-sheet");
    let from = null;
    const release = (e) => {
      if (from === null) return;
      const dy = e.type === "pointerup" ? e.clientY - from : 0;
      from = null;
      sheet.style.transition = "transform .25s cubic-bezier(0.32, 0.72, 0, 1)";
      sheet.style.transform = "";
      if (dy > 110) dlg.close();
    };
    head.addEventListener("pointerdown", (e) => {
      if (!matchMedia("(max-width: 640px)").matches || e.target.closest("button")) return;
      from = e.clientY;
      sheet.style.transition = "none";
      head.setPointerCapture(e.pointerId);
    });
    head.addEventListener("pointermove", (e) => {
      if (from !== null) sheet.style.transform = `translateY(${Math.max(0, e.clientY - from)}px)`;
    });
    head.addEventListener("pointerup", release);
    head.addEventListener("pointercancel", release);
  }

  // ── Barra inferior (móvil) ──────────────────────────────────────
  const home = !!document.getElementById("inicio");
  const icon = (d) => html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d=${d} /></svg>`;
  const ITEMS = [
    { id: "inicio", label: "Inicio", d: "M3 11 12 3l9 8M5 10v10h14V10", href: home ? "#inicio" : "index.html" },
    { id: "calendario", label: "Fechas", d: "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5", href: home ? "#calendario" : "index.html#calendario" },
    { id: "resultados", label: "Tabla", d: "M5 20v-7M12 20V4M19 20v-11", href: home ? "#resultados" : "index.html#resultados" },
    home
      ? { id: "bienvenida", label: "Tu logo", d: "M4 4h16v16H4zM4 16l5-5 4 4 3-3 4 4M15 8.5h.01", href: "#bienvenida" }
      : { id: "reglamento", label: "Reglas", d: "M6 3h9l3 3v15H6zM9 9h6M9 13h6M9 17h4", href: "index.html#reglamento" },
    { id: "historial", label: "Historial", d: "M8 4h8v5a4 4 0 0 1-8 0zM8 6H4a3 3 0 0 0 4 4M16 6h4a3 3 0 0 1-4 4M12 13v4M8 20h8", href: "historial.html" },
  ];

  function Dock() {
    const [active, setActive] = useState(home ? "inicio" : "historial");
    const [off, setOff] = useState(() => window.NAFF_DATA?.tournament?.sections || {});
    useEffect(() => {
      const ready = (e) => setOff(e.detail.tournament?.sections || {});
      addEventListener("naff:ready", ready);
      return () => removeEventListener("naff:ready", ready);
    }, []);
    const items = ITEMS.filter((i) => off[i.id] !== false);
    useEffect(() => {
      if (!home) return;
      let frame = 0;
      const spy = () => {
        frame = 0;
        // Gana la última sección cuyo borde superior ya pasó el 45 % de la pantalla.
        let current = "inicio";
        ITEMS.forEach(({ id }) => {
          const el = document.getElementById(id);
          if (el && el.getBoundingClientRect().top < innerHeight * .45) current = id;
        });
        setActive(current);
      };
      const onScroll = () => { frame ||= requestAnimationFrame(spy); };
      addEventListener("scroll", onScroll, { passive: true });
      spy();
      return () => { removeEventListener("scroll", onScroll); cancelAnimationFrame(frame); };
    }, []);
    const index = items.findIndex((i) => i.id === active);
    return html`
      <nav className="dock" aria-label="Accesos rápidos">
        <span className="dock-pill" style=${{ width: `calc((100% - 12px) / ${items.length})`, transform: `translateX(${Math.max(0, index) * 100}%)`, opacity: index < 0 ? 0 : 1 }} aria-hidden="true"></span>
        ${items.map((i) => html`
          <a key=${i.id} className=${`dock-item ${i.id === active ? "on" : ""}`} href=${i.href} aria-current=${i.id === active ? "true" : undefined}>
            ${icon(i.d)}<span>${i.label}</span>
          </a>`)}
      </nav>`;
  }

  const slot = document.body.appendChild(document.createElement("div"));
  ReactDOM.createRoot(slot).render(React.createElement(Dock));
})();
