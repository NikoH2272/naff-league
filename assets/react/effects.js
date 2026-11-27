// Efectos visuales en React: brasas moradas, luz que sigue el cursor e inclinación 3D.
(() => {
  const { html } = NAFFUI;
  const { useEffect, useRef } = React;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const COLORS = ["139,44,245", "217,70,239", "196,181,253", "34,211,238"];

  function Embers() {
    const ref = useRef(null);
    useEffect(() => {
      const canvas = ref.current, ctx = canvas.getContext("2d");
      let w, h, frame;
      const resize = () => { w = canvas.width = innerWidth; h = canvas.height = innerHeight; };
      resize();
      const spawn = (y) => ({
        x: Math.random() * w, y, r: Math.random() * 2.2 + .6, vy: Math.random() * .55 + .2,
        sway: Math.random() * 6.28, color: COLORS[Math.floor(Math.random() * COLORS.length)],
      });
      const embers = Array.from({ length: innerWidth < 700 ? 28 : 70 }, () => spawn(Math.random() * h));
      const tick = () => {
        ctx.clearRect(0, 0, w, h);
        embers.forEach((p, i) => {
          p.y -= p.vy; p.sway += .012; p.x += Math.sin(p.sway) * .35;
          if (p.y < -10) embers[i] = spawn(h + 10);
          const alpha = Math.max(0, Math.min(.85, p.y / h));
          ctx.fillStyle = `rgba(${p.color},${alpha})`;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fill();
          ctx.fillStyle = `rgba(${p.color},${alpha * .15})`;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 4, 0, 6.29); ctx.fill();
        });
        frame = requestAnimationFrame(tick);
      };
      tick();
      addEventListener("resize", resize);
      return () => { cancelAnimationFrame(frame); removeEventListener("resize", resize); };
    }, []);
    return html`<canvas ref=${ref} className="fx-embers" aria-hidden="true"></canvas>`;
  }

  // Luz bajo el cursor + inclinación de las tarjetas (también las que se pintan después).
  function Pointer() {
    const ref = useRef(null);
    useEffect(() => {
      let tilted = null;
      const flat = () => { if (tilted) tilted.style.transform = ""; tilted = null; };
      const move = (e) => {
        ref.current.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
        const card = e.target.closest?.(".fx-tilt, .social-card, .stat");
        if (card !== tilted) flat();
        if (!card) return;
        tilted = card;
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
        card.style.transform = `perspective(800px) rotateX(${-y * 8}deg) rotateY(${x * 10}deg) translateY(-3px)`;
      };
      addEventListener("pointermove", move, { passive: true });
      document.documentElement.addEventListener("pointerleave", flat);
      return () => { removeEventListener("pointermove", move); document.documentElement.removeEventListener("pointerleave", flat); };
    }, []);
    return html`<div ref=${ref} className="fx-glow" aria-hidden="true"></div>`;
  }

  if (reduce) return;
  const root = document.body.appendChild(document.createElement("div"));
  ReactDOM.createRoot(root).render(html`<${React.Fragment}><${Embers} />${finePointer && html`<${Pointer} />`}<//>`);
})();
