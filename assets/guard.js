// Respaldo: si una parte de la página no llega a cargar, se avisa y se ofrece reintentar.
// No depende de ninguna librería, para que funcione aunque fallen todas.
(() => {
  const warn = (box) => {
    if (!box || box.querySelector(".load-fail")) return;
    box.insertAdjacentHTML("afterbegin", `
      <div class="panel empty load-fail" role="alert">
        <p>No se pudo cargar esta parte de la página. Revisa tu conexión e inténtalo de nuevo.</p>
        <p><button class="btn sm" type="button">Reintentar</button> <a class="btn ghost sm" href="index.html">Ir al inicio</a></p>
      </div>`);
    box.querySelector(".load-fail button").addEventListener("click", () => location.reload());
  };
  const reactRoot = () => document.querySelector("#torneo-root, #historial-root");

  // Torneo e historial se dibujan con React: sin la librería quedarían en blanco.
  addEventListener("load", () => {
    if (!window.ReactDOM) warn(reactRoot());
  });

  // Margen amplio para conexiones lentas; si los datos llegan después, el aviso se quita.
  setTimeout(() => {
    const root = reactRoot();
    if (root) { if (!root.children.length) warn(root); return; }
    const stats = document.getElementById("stats");
    if (!stats || stats.children.length) return;
    const main = document.querySelector("main");
    warn(main);
    new MutationObserver((_, observer) => {
      if (!stats.children.length) return;
      main.querySelector(".load-fail")?.remove();
      observer.disconnect();
    }).observe(stats, { childList: true });
  }, 15000);
})();
