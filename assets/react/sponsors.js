// Pasarela de sponsors: gira sola, se arrastra con el dedo o el mouse
// y el logo que pasa por el centro crece y se enciende. Igual en PC y móvil.
(() => {
  const { html } = NAFFUI;
  const { useEffect, useRef, useState } = React;
  const { safeImg, safeUrl } = NAFF;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const Item = ({ s, index, dup }) => {
    const img = safeImg(s.logo), url = safeUrl(s.url);
    const props = {
      className: "sp-item", title: s.name, style: { "--i": index % 12 }, draggable: false,
      "aria-hidden": dup ? "true" : undefined, tabIndex: dup ? -1 : undefined,
    };
    const face = html`<span className="sp-face">
      ${img ? html`<img src=${img} alt=${s.name} loading="lazy" draggable=${false} />` : s.name}
    </span>`;
    return url ? html`<a ...${props} href=${url} target="_blank" rel="noopener">${face}</a>` : html`<div ...${props}>${face}</div>`;
  };

  function Row({ list, direction }) {
    const view = useRef(null), track = useRef(null);
    const [copies, setCopies] = useState(2);
    const motion = useRef({ x: 0, speed: 0, fling: 0, drag: null, moved: false, hover: false, focus: false });

    useEffect(() => {
      const box = view.current, strip = track.current, m = motion.current;
      let set = 0, width = 0, cells = [], frame = 0, last = 0;

      const paint = () => {
        if (!set) return;
        m.x = ((m.x % set) + set) % set;
        strip.style.transform = `translate3d(${-m.x}px,0,0)`;
        cells.forEach(({ el, center }) => {
          // -1 borde izquierdo, 0 centro, 1 borde derecho
          const d = Math.max(-1.2, Math.min(1.2, (center - m.x - width / 2) / (width / 2)));
          el.style.setProperty("--d", d.toFixed(3));
          el.style.setProperty("--f", Math.max(0, 1 - Math.abs(d) * 1.8).toFixed(3));
        });
      };
      const measure = () => {
        const items = [...strip.children];
        if (items.length <= list.length) return;
        set = items[list.length].offsetLeft - items[0].offsetLeft;
        width = box.clientWidth;
        cells = items.map((el) => ({ el, center: el.offsetLeft + el.offsetWidth / 2 }));
        if (set) setCopies(Math.max(2, Math.ceil(width / set) + 1));
        paint();
      };
      const tick = (now) => {
        const dt = Math.min(50, now - (last || now)) / 1000;
        last = now;
        if (!m.drag && !m.focus) {
          m.speed += ((m.hover ? 0 : 38 * direction) - m.speed) * Math.min(1, dt * 4);
          m.fling *= Math.exp(-dt * 3);
          m.x += (m.speed + m.fling) * dt;
          paint();
        }
        frame = requestAnimationFrame(tick);
      };

      // Con el teclado: el logo enfocado se coloca en el centro.
      const focusIn = (e) => {
        const cell = e.target.matches(":focus-visible") && cells.find((c) => c.el === e.target);
        if (!cell) return;
        m.focus = true;
        m.x = cell.center - width / 2;
        paint();
      };
      const focusOut = () => { m.focus = false; };

      const down = (e) => {
        if (e.button) return;
        m.drag = { id: e.pointerId, from: e.clientX, x: e.clientX, at: e.timeStamp };
        m.moved = false;
        m.fling = 0;
      };
      const move = (e) => {
        const g = m.drag;
        if (!g || g.id !== e.pointerId) return;
        if (!m.moved) {
          if (Math.abs(e.clientX - g.from) < 6) return;
          m.moved = true;
          box.setPointerCapture(e.pointerId);
          box.classList.add("dragging");
        }
        const dx = e.clientX - g.x;
        m.fling = Math.max(-1800, Math.min(1800, (-dx / Math.max(8, e.timeStamp - g.at)) * 1000));
        m.x -= dx;
        g.x = e.clientX;
        g.at = e.timeStamp;
        paint();
      };
      const up = (e) => {
        const g = m.drag;
        if (!g || g.id !== e.pointerId) return;
        // Si el dedo se quedó quieto antes de soltar, no hay impulso.
        if (!m.moved || e.type !== "pointerup" || e.timeStamp - g.at > 90) m.fling = 0;
        m.speed = 0;
        m.drag = null;
        box.classList.remove("dragging");
      };
      const enter = (e) => { if (e.pointerType === "mouse") m.hover = true; };
      const leave = (e) => { m.hover = false; if (!m.moved) up(e); };
      const events = {
        pointerdown: down, pointermove: move, pointerup: up, pointercancel: up,
        pointerenter: enter, pointerleave: leave, focusin: focusIn, focusout: focusOut,
      };
      Object.entries(events).forEach(([k, fn]) => box.addEventListener(k, fn));

      const resize = new ResizeObserver(measure);
      resize.observe(box);
      resize.observe(strip);
      // Solo se anima mientras se ve en pantalla.
      const watch = new IntersectionObserver((entries) => {
        cancelAnimationFrame(frame);
        last = 0;
        if (entries.at(-1).isIntersecting) { box.classList.add("seen"); frame = requestAnimationFrame(tick); }
      });
      watch.observe(box);
      measure();

      return () => {
        cancelAnimationFrame(frame);
        resize.disconnect();
        watch.disconnect();
        Object.entries(events).forEach(([k, fn]) => box.removeEventListener(k, fn));
      };
    }, [list, direction, copies]);

    // Arrastrar no debe abrir el enlace del sponsor.
    const click = (e) => { if (motion.current.moved && e.detail) e.preventDefault(); };

    // className fijo: "seen" y "dragging" se ponen a mano y React no debe pisarlos.
    return html`
      <div className="sp-view" ref=${view} onClickCapture=${click} onDragStart=${(e) => e.preventDefault()}>
        <div className="sp-row" ref=${track}>
          ${Array.from({ length: copies }, (_, c) => list.map((s, i) =>
            html`<${Item} key=${`${c}-${i}`} s=${s} index=${i} dup=${c > 0} />`))}
        </div>
      </div>`;
  }

  // Sin animación (un solo sponsor o "reducir movimiento") queda la cuadrícula de app.js.
  const start = (data) => {
    const panel = document.querySelector(".panel.sponsors");
    const list = (data.sponsors || []).filter((s) => s.name || s.logo);
    if (reduce || !panel || list.length < 2) return;
    // Con muchos sponsors se reparten en dos filas que giran en sentidos opuestos.
    const rows = list.length < 8 ? [list] : [list.filter((_, i) => i % 2 === 0), list.filter((_, i) => i % 2 === 1)];
    panel.classList.add("runway");
    ReactDOM.createRoot(panel).render(rows.map((r, i) => html`<${Row} key=${i} list=${r} direction=${i % 2 ? -1 : 1} />`));
  };
  // El setTimeout deja que app.js termine de pintar antes de reemplazar su contenido.
  const later = (data) => setTimeout(() => start(data));
  if (window.NAFF_DATA) later(window.NAFF_DATA);
  else addEventListener("naff:ready", (e) => later(e.detail), { once: true });
})();
