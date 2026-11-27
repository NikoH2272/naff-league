// Generador de bienvenida: el equipo sube/pega su logo y se dibuja dentro del
// marco del póster (assets/bienvenida.jpg, 1080×1350). Todo ocurre en el
// navegador: el logo nunca se sube a ningún servidor.
(() => {
  const root = document.getElementById("bienvenida");
  if (!root) return;
  const $ = (s) => root.querySelector(s);
  const W = 1080, H = 1350;
  // Marco del póster (borde interior, en px de la imagen original)
  const FRAME = { x: 223, y: 428, w: 634, h: 635 };
  const PAD = 46, NAME_H = 92;

  const cv = $("#wb-canvas");
  const ctx = cv.getContext("2d");
  cv.width = W; cv.height = H;

  let poster = null, logo = null, logoUrl = null;

  const load = (src) => new Promise((res, rej) => {
    const img = new Image();
    if (/^https?:/i.test(src)) img.crossOrigin = "anonymous";
    img.onload = () => res(img);
    img.onerror = () => rej(new Error("No se pudo leer la imagen"));
    img.src = src;
  });

  const fit = (text, maxW, size) => {
    let s = size;
    do { ctx.font = `700 ${s}px "Chakra Petch", Impact, sans-serif`; s -= 2; } while (ctx.measureText(text).width > maxW && s > 24);
  };

  function draw() {
    ctx.clearRect(0, 0, W, H);
    if (poster) ctx.drawImage(poster, 0, 0, W, H);
    else {
      // Fondo NAFF automático cuando no hay imagen subida.
      ctx.fillStyle = "#07050d"; ctx.fillRect(0, 0, W, H);
      const glow = ctx.createLinearGradient(0, H, W, 0);
      glow.addColorStop(0, "rgba(124,45,200,.75)"); glow.addColorStop(.45, "rgba(20,8,34,0)"); glow.addColorStop(1, "rgba(139,44,245,.65)");
      ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "rgba(196,181,253,.22)"; ctx.lineWidth = 2;
      [[0, 110, W, 110], [0, 1230, W, 1230], [70, 0, 70, H], [W - 70, 0, W - 70, H]].forEach(([a, b, c, d]) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); });
      ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
      const silver = ctx.createLinearGradient(160, 0, W - 160, 0);
      silver.addColorStop(0, "#8b2cf5"); silver.addColorStop(1, "#ffffff");
      ctx.fillStyle = silver; ctx.font = '400 190px "Anton", Impact, sans-serif';
      ctx.fillText("BIENVENIDOS", W / 2, 330, W - 160);
      ctx.fillStyle = "#ffffff"; ctx.font = '600 52px "Teko", Impact, sans-serif';
      ctx.fillText("NAFF EVENTS  |  SEASON 1", W / 2, 1180);
      ctx.fillText("#GONAFF   #SOMOSNAFFEVENTS", W / 2, 1300);
      ctx.strokeStyle = "#a855f7"; ctx.lineWidth = 5; ctx.strokeRect(FRAME.x, FRAME.y, FRAME.w, FRAME.h);
    }

    const name = $("#wb-name").value.trim().toUpperCase();
    const scale = Number($("#wb-size").value) / 100;
    const boxX = FRAME.x + PAD, boxY = FRAME.y + PAD;
    const boxW = FRAME.w - PAD * 2, boxH = FRAME.h - PAD * 2 - (name ? NAME_H : 0);

    if (logo) {
      const k = Math.min(boxW / logo.width, boxH / logo.height) * scale;
      const w = logo.width * k, h = logo.height * k;
      ctx.save();
      ctx.shadowColor = "rgba(168,85,247,.35)"; ctx.shadowBlur = 48;
      ctx.drawImage(logo, boxX + (boxW - w) / 2, boxY + (boxH - h) / 2, w, h);
      ctx.restore();
    } else {
      ctx.fillStyle = "rgba(167,154,196,.55)"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = `700 46px "Chakra Petch", Impact, sans-serif`;
      ctx.fillText("TU LOGO AQUÍ", FRAME.x + FRAME.w / 2, boxY + boxH / 2);
    }

    if (name) {
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      fit(name, FRAME.w - 60, 72);
      ctx.save();
      ctx.shadowColor = "rgba(168,85,247,.55)"; ctx.shadowBlur = 24;
      ctx.fillStyle = "#a855f7";
      ctx.fillText(name, FRAME.x + FRAME.w / 2, FRAME.y + FRAME.h - PAD - NAME_H / 2 + 6);
      ctx.restore();
    }
    $("#wb-download").disabled = !logo;
    $("#wb-share").disabled = !logo;
  }

  async function useFile(file) {
    if (!file || !file.type.startsWith("image/")) return status("Ese archivo no es una imagen.", true);
    if (file.size > 15 * 1024 * 1024) return status("La imagen pesa demasiado (máx. 15 MB).", true);
    try {
      if (logoUrl) URL.revokeObjectURL(logoUrl);
      logoUrl = URL.createObjectURL(file);
      logo = await load(logoUrl);
      status("Logo listo. Ajusta el tamaño y descarga tu imagen.");
      draw();
    } catch (err) { status(err.message, true); }
  }

  const status = (msg, err = false) => {
    const el = $("#wb-status");
    el.textContent = msg;
    el.classList.toggle("err", err);
  };

  const fileName = () => {
    const n = $("#wb-name").value.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return `naff-bienvenida${n ? "-" + n : ""}.png`;
  };
  const toBlob = () => new Promise((res) => cv.toBlob(res, "image/png"));

  // Subir, arrastrar o pegar
  const drop = $("#wb-drop");
  $("#wb-file").addEventListener("change", (e) => useFile(e.target.files[0]));
  ["dragenter", "dragover"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", (e) => useFile(e.dataTransfer.files[0]));
  addEventListener("paste", (e) => {
    const r = root.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return; // solo si la sección está en pantalla
    const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith("image/"));
    if (item) { e.preventDefault(); useFile(item.getAsFile()); }
  });

  $("#wb-name").addEventListener("input", draw);
  $("#wb-size").addEventListener("input", draw);

  $("#wb-download").addEventListener("click", async () => {
    const blob = await toBlob();
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: fileName() });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  });

  // Compartir directo (móvil: Instagram, WhatsApp…)
  const shareBtn = $("#wb-share");
  if (!(navigator.canShare && navigator.canShare({ files: [new File([""], "x.png", { type: "image/png" })] }))) shareBtn.hidden = true;
  shareBtn.addEventListener("click", async () => {
    const file = new File([await toBlob()], fileName(), { type: "image/png" });
    try { await navigator.share({ files: [file], title: "NAFF CUP" }); } catch (_) {}
  });

  // El fondo se sube desde el panel; si no hay, se prueba assets/bienvenida.jpg.
  // crossOrigin es necesario para poder descargar el lienzo con imágenes de Storage.
  const setPoster = async (data) => {
    const custom = NAFF.safeImg(data?.tournament?.welcomeImage);
    try { poster = await load(custom || "assets/bienvenida.jpg"); }
    catch (_) { poster = null; }
    draw();
  };
  if (window.NAFF_DATA) setPoster(window.NAFF_DATA);
  else addEventListener("naff:ready", (e) => setPoster(e.detail), { once: true });
  Promise.all(['700 46px "Chakra Petch"', '400 100px "Anton"', '600 50px "Teko"'].map((x) => document.fonts?.load(x).catch(() => {}))).then(draw);
  draw();
})();
