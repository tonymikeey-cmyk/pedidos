// =====================================================================
//  RECORTAR FOTOS DE PLATILLOS
//  Subes una o varias imágenes (por ejemplo, un menú con fotos de la comida),
//  marcas con el dedo o el mouse cada foto y eliges de qué platillo es.
//  abrirRecortador({ archivos, platillos:[{id,nombre,cat}], conFoto:Set(ids), alTerminar(mapa {id: dataURL}) })
// =====================================================================

function abrirRecortador({ archivos, platillos, conFoto, alTerminar }) {
  const fotos = [...archivos].filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|gif)$/i.test(f.name));
  if (!fotos.length) return;
  conFoto = conFoto || new Set();
  const cajas = [];            // { img, x, y, w, h, id }  (en pixeles de la imagen original)
  let actual = 0, sel = null;  // sel = caja que se está asignando
  const imgs = [];

  const raiz = document.createElement("div");
  raiz.className = "rc";
  raiz.setAttribute("role", "dialog");
  raiz.setAttribute("aria-modal", "true");
  raiz.setAttribute("aria-label", "Recortar fotos de platillos");
  raiz.innerHTML = `
    <div class="rc-top">
      <div><h2>Recortar fotos de platillos</h2>
        <p class="rc-ayuda">Arrastra sobre la foto de un platillo para marcarla y luego toca de qué platillo es.</p></div>
      <div class="rc-acc"><button class="ghost" type="button" data-rc="cancelar">Cancelar</button>
        <button class="primary" type="button" data-rc="listo">Listo</button></div>
    </div>
    <div class="rc-cuerpo">
      <div class="rc-izq">
        <div class="rc-miniaturas"></div>
        <div class="rc-escenario"><img alt="Imagen para recortar"><div class="rc-capa"></div></div>
      </div>
      <div class="rc-der">
        <div class="rc-elegir" hidden>
          <canvas class="rc-vista"></canvas>
          <b>¿De qué platillo es?</b>
          <input type="search" class="rc-busca" placeholder="Buscar platillo…" autocomplete="off">
          <div class="rc-platos"></div>
          <button class="clear" type="button" data-rc="borrar">Quitar este recorte</button>
        </div>
        <p class="rc-vacio">Marca una foto a la izquierda para empezar.</p>
        <div class="rc-listas-t"></div>
        <div class="rc-listas"></div>
      </div>
    </div>`;
  document.body.appendChild(raiz);
  document.body.classList.add("rc-abierto");
  const q = (s) => raiz.querySelector(s);
  const escenario = q(".rc-escenario"), imgEl = q(".rc-escenario img"), capa = q(".rc-capa");

  // ---------- Cargar imágenes ----------
  const cargar = (f) => new Promise((ok) => {
    const url = URL.createObjectURL(f), im = new Image();
    im.onload = () => ok({ im, url });
    im.onerror = () => { URL.revokeObjectURL(url); ok(null); };
    im.src = url;
  });
  Promise.all(fotos.map(cargar)).then((rs) => {
    for (const r of rs) if (r) imgs.push(r);
    if (!imgs.length) { cerrar(); return; }
    q(".rc-miniaturas").hidden = imgs.length < 2;
    q(".rc-miniaturas").innerHTML = imgs.map((r, k) => `<button type="button" data-img="${k}"><img src="${r.url}" alt="Imagen ${k + 1}"></button>`).join("");
    mostrar(0);
  });

  function mostrar(k) {
    actual = k;
    imgEl.src = imgs[k].url;
    for (const b of q(".rc-miniaturas").children) b.classList.toggle("on", Number(b.dataset.img) === k);
    sel = null;
    requestAnimationFrame(pintarCajas);
  }
  const escala = () => imgEl.clientWidth / imgs[actual].im.naturalWidth || 1;

  // ---------- Dibujar las cajas ----------
  const nombreDe = (id) => (platillos.find((p) => p.id === id) || {}).nombre || "";
  function pintarCajas() {
    if (!imgs.length) return;
    const e = escala();
    capa.style.width = imgEl.clientWidth + "px";
    capa.style.height = imgEl.clientHeight + "px";
    capa.innerHTML = cajas.map((c, k) => c.img !== actual ? "" : `
      <div class="rc-caja${c === sel ? " sel" : ""}${c.id ? " lista" : ""}" data-caja="${k}"
        style="left:${c.x * e}px;top:${c.y * e}px;width:${c.w * e}px;height:${c.h * e}px">
        ${c.id ? `<span>${esc(nombreDe(c.id))}</span>` : ""}</div>`).join("");
    pintarPanel();
  }
  addEventListener("resize", pintarCajas);

  // ---------- Marcar con el dedo o el mouse ----------
  let inicio = null, nueva = null;
  const punto = (ev) => {
    const r = imgEl.getBoundingClientRect(), e = escala();
    return { x: Math.max(0, Math.min(r.width, ev.clientX - r.left)) / e, y: Math.max(0, Math.min(r.height, ev.clientY - r.top)) / e };
  };
  escenario.addEventListener("pointerdown", (ev) => {
    if (ev.button > 0 || !imgs.length) return;
    const tocada = ev.target.closest("[data-caja]");
    if (tocada) { sel = cajas[Number(tocada.dataset.caja)]; pintarCajas(); return; }
    ev.preventDefault();
    escenario.setPointerCapture(ev.pointerId);
    inicio = punto(ev);
    nueva = { img: actual, x: inicio.x, y: inicio.y, w: 0, h: 0, id: "" };
    cajas.push(nueva); sel = nueva;
  });
  escenario.addEventListener("pointermove", (ev) => {
    if (!inicio) return;
    const p = punto(ev);
    Object.assign(nueva, { x: Math.min(p.x, inicio.x), y: Math.min(p.y, inicio.y), w: Math.abs(p.x - inicio.x), h: Math.abs(p.y - inicio.y) });
    pintarCajas();
  });
  const soltar = () => {
    if (!inicio) return;
    inicio = null;
    const minimo = 14 / escala();
    if (nueva.w < minimo || nueva.h < minimo) { cajas.splice(cajas.indexOf(nueva), 1); sel = null; }
    nueva = null;
    pintarCajas();
    if (sel) setTimeout(() => q(".rc-busca").focus({ preventScroll: true }), 50);
  };
  escenario.addEventListener("pointerup", soltar);
  escenario.addEventListener("pointercancel", soltar);

  // ---------- Recortar ----------
  function recorte(c, max = 720) {
    const im = imgs[c.img].im, k = Math.min(1, max / Math.max(c.w, c.h));
    const cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(c.w * k)); cv.height = Math.max(1, Math.round(c.h * k));
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(im, c.x, c.y, c.w, c.h, 0, 0, cv.width, cv.height);
    return cv;
  }
  function aDataURL(c) {
    const cv = recorte(c);
    let calidad = 0.75, url = cv.toDataURL("image/jpeg", calidad);
    while (url.length > 450000 && calidad > 0.35) { calidad -= 0.1; url = cv.toDataURL("image/jpeg", calidad); }
    return url;
  }

  // ---------- Panel: elegir platillo y lista de fotos listas ----------
  function pintarPanel() {
    const elegir = q(".rc-elegir");
    elegir.hidden = !sel;
    q(".rc-vacio").hidden = !!sel || cajas.some((c) => c.id);
    if (sel && sel.w > 0) {
      const v = q(".rc-vista"), cv = recorte(sel, 360);
      v.width = cv.width; v.height = cv.height;
      v.getContext("2d").drawImage(cv, 0, 0);
      pintarPlatos();
    }
    const listas = cajas.filter((c) => c.id);
    q(".rc-listas-t").textContent = listas.length ? `Fotos listas (${listas.length})` : "";
    q(".rc-listas").innerHTML = listas.map((c) => `<button type="button" class="rc-lista" data-ver="${cajas.indexOf(c)}">
      <img src="${aMini(c)}" alt=""><span>${esc(nombreDe(c.id))}</span></button>`).join("");
    q('[data-rc="listo"]').textContent = listas.length ? `Listo (${listas.length} foto${listas.length === 1 ? "" : "s"})` : "Listo";
  }
  const minis = new WeakMap();
  function aMini(c) {
    const llave = `${c.img}|${c.x}|${c.y}|${c.w}|${c.h}`;
    if (minis.get(c)?.llave !== llave) minis.set(c, { llave, url: recorte(c, 120).toDataURL("image/jpeg", 0.7) });
    return minis.get(c).url;
  }
  function pintarPlatos() {
    const b = q(".rc-busca").value.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const usados = new Set(cajas.filter((c) => c.id && c !== sel).map((c) => c.id));
    const lista = platillos.filter((p) => !b || (p.nombre + " " + (p.cat || "")).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").includes(b));
    q(".rc-platos").innerHTML = lista.map((p) => `<button type="button" data-plato="${esc(p.id)}" class="${sel && sel.id === p.id ? "on" : ""}">
      <span>${esc(p.nombre)}</span><small>${usados.has(p.id) ? "ya tiene foto nueva" : conFoto.has(p.id) ? "cambia su foto" : esc(p.cat || "")}</small></button>`).join("")
      || `<p class="muted">Ningún platillo con ese nombre.</p>`;
  }
  q(".rc-busca").addEventListener("input", pintarPlatos);

  raiz.addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.dataset.img !== undefined) { mostrar(Number(b.dataset.img)); return; }
    if (b.dataset.plato !== undefined && sel) {
      // un platillo solo puede tener un recorte: el anterior se suelta
      for (const c of cajas) if (c !== sel && c.id === b.dataset.plato) c.id = "";
      sel.id = b.dataset.plato;
      sel = null;
      q(".rc-busca").value = "";
      pintarCajas();
      return;
    }
    if (b.dataset.ver !== undefined) {
      const c = cajas[Number(b.dataset.ver)];
      if (c.img !== actual) mostrar(c.img);
      sel = c; pintarCajas(); return;
    }
    if (b.dataset.rc === "borrar" && sel) { cajas.splice(cajas.indexOf(sel), 1); sel = null; pintarCajas(); return; }
    if (b.dataset.rc === "cancelar") { cerrar(); return; }
    if (b.dataset.rc === "listo") {
      const mapa = {};
      for (const c of cajas) if (c.id) mapa[c.id] = aDataURL(c);
      cerrar();
      if (Object.keys(mapa).length) alTerminar(mapa);
    }
  });
  const teclas = (ev) => {
    if (ev.key === "Escape") { if (sel) { if (!sel.id) cajas.splice(cajas.indexOf(sel), 1); sel = null; pintarCajas(); } else cerrar(); }
  };
  addEventListener("keydown", teclas);

  function cerrar() {
    removeEventListener("resize", pintarCajas);
    removeEventListener("keydown", teclas);
    for (const r of imgs) URL.revokeObjectURL(r.url);
    raiz.remove();
    document.body.classList.remove("rc-abierto");
  }
  imgEl.addEventListener("load", () => requestAnimationFrame(pintarCajas));
}

// ---------- Soltar fotos arrastrándolas ----------
// Marca un elemento como zona donde se pueden soltar fotos. alSoltar(archivos de imagen)
function zonaParaSoltar(el, alSoltar) {
  let dentro = 0;
  const esArchivos = (ev) => [...(ev.dataTransfer?.types || [])].includes("Files");
  el.addEventListener("dragenter", (ev) => { if (!esArchivos(ev)) return; ev.preventDefault(); dentro++; el.classList.add("soltando"); });
  el.addEventListener("dragover", (ev) => { if (!esArchivos(ev)) return; ev.preventDefault(); ev.dataTransfer.dropEffect = "copy"; });
  el.addEventListener("dragleave", () => { dentro = Math.max(0, dentro - 1); if (!dentro) el.classList.remove("soltando"); });
  el.addEventListener("drop", (ev) => {
    if (!esArchivos(ev)) return;
    ev.preventDefault(); dentro = 0; el.classList.remove("soltando");
    const fotos = [...ev.dataTransfer.files].filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|gif)$/i.test(f.name));
    if (fotos.length) alSoltar(fotos);
  });
}

// Pregunta qué hacer con las fotos que soltaron: leer el texto del menú o recortar fotos de platillos
function preguntarFotos(contenedor, fotos, { leer, recortar }) {
  contenedor.querySelector(".que-fotos")?.remove();
  const d = document.createElement("div");
  d.className = "que-fotos";
  d.innerHTML = `<b>Soltaste ${fotos.length} foto${fotos.length === 1 ? "" : "s"}. ¿Qué hago?</b>
    <div><button class="primary" type="button" data-q="leer">Leer el texto del menú</button>
    <button class="ghost" type="button" data-q="recortar">Recortar fotos de platillos</button>
    <button class="clear" type="button" data-q="no">Cancelar</button></div>`;
  contenedor.prepend(d);
  d.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-q]");
    if (!b) return;
    d.remove();
    if (b.dataset.q === "leer") leer(fotos);
    if (b.dataset.q === "recortar") recortar(fotos);
  });
}
