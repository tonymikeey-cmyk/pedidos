// =====================================================================
//  app.js — LA PÁGINA DEL CLIENTE
//  Carga los datos (datos.js), dibuja el menú, maneja el carrito
//  y arma el mensaje de WhatsApp. Las herramientas están en comun.js.
// =====================================================================
(async () => {
  const $ = (id) => document.getElementById(id);

  // ---------- 1. Datos del negocio (los controla el dueño) ----------
  const datos = await cargarDatos();
  let { negocio, menu } = datos;
  const buscar = (id) => menu.find((p) => p.id === id);

  // Enlace equivocado, sin internet o menú pausado: mostramos un aviso y no seguimos
  const apagado = suspendido(datos);
  if (datos.noExiste || datos.error || apagado) {
    if (apagado) aplicarMarca(document.documentElement, negocio.marca);
    $("bizName").textContent = apagado ? negocio.nombre : datos.noExiste ? "No encontramos este negocio" : "No se pudo cargar el menú";
    $("bizDesc").textContent = apagado ? "Este menú no está disponible por ahora."
      : datos.noExiste ? "Revisa que el enlace esté completo." : "Revisa tu internet y vuelve a intentar.";
    for (const id of ["openLine", "chips", "strip", "cats", "sheet", "bar"]) { const el = $(id); if (el) el.hidden = true; }
    $("menu").innerHTML = "";
    return;
  }
  $("sample").hidden = !MODO_DEMO;
  // Enlace de regreso al directorio, solo si el negocio aparece en él
  $("volver").hidden = !negocio.publico || MODO_DEMO;

  // ---------- 2. El pedido del cliente ----------
  // carrito = lista de líneas: { k: clave única, id, cant, sel: opciones elegidas }
  // Dos atoles grandes y uno chico son DOS líneas distintas (distinta clave).
  const claveDe = (id, sel) => (sel.some((g) => g.length) ? id + "|" + JSON.stringify(sel) : id);

  const LLAVE = "pedido-" + negocioSlug; // cada negocio guarda su propio pedido
  const inicial = {
    carrito: MODO_DEMO ? [ // en el demo, un pedido de ejemplo para que se vea funcionando
      { k: "verde", id: "verde", cant: 5, sel: [] },
      { k: "dulce", id: "dulce", cant: 4, sel: [] },
      { k: claveDe("atole", [[1]]), id: "atole", cant: 1, sel: [[1]] },
    ] : [],
    entrega: "domicilio", nombre: MODO_DEMO ? "Carlos" : "", dir: MODO_DEMO ? "Calle Pino 14, Col. Centro" : "", pago: "Efectivo", notas: "",
  };
  let estado = structuredClone(inicial);
  try {
    const g = JSON.parse(localStorage.getItem(LLAVE) || "null");
    if (g && Array.isArray(g.carrito)) estado = { ...inicial, ...g };
  } catch (e) {}
  const guardar = () => { try { localStorage.setItem(LLAVE, JSON.stringify(estado)); } catch (e) {} };

  // ---------- 3. Encabezado: marca, horario, datos ----------
  let tira = "";
  for (let i = 0; i < 11; i++) {
    const x = i * 112 - 10, giro = (i % 3 - 1) * 6, tam = 0.85 + (i % 4) * 0.08;
    tira += `<use href="#hoja" width="140" height="60" transform="translate(${x} ${44 - tam * 6}) rotate(${giro} 70 30) scale(${tam})"/>`;
  }
  $("stripRow").innerHTML = tira;

  function pintarEncabezado() {
    const m = negocio.marca, st = estadoHorario(negocio);
    aplicarMarca(document.documentElement, m);
    $("bizName").textContent = negocio.nombre;
    $("bizDesc").textContent = negocio.descripcion;
    $("bizInfo").textContent = st.texto;
    $("dot").classList.toggle("closed", !st.abierto);
    const logo = imgSegura(m.logo);
    $("logo").hidden = !logo;
    if (logo) $("logo").src = logo;
    $("strip").style.display = m.tira ? "" : "none";

    const chips = negocio.domicilio === false ? ["Solo para recoger en el local"]
      : [negocio.envio ? `Envío ${dinero(negocio.envio)}` : "Envío gratis", ...(negocio.recoger === false ? ["Solo a domicilio"] : [])];
    chips.push(negocio.tarjeta ? "Aceptamos tarjeta" : negocio.transferencia ? "Efectivo o transferencia" : "Solo efectivo");
    if (negocio.minimo && negocio.domicilio !== false) chips.push(`Mínimo ${dinero(negocio.minimo)} a domicilio`);
    if (negocio.tiempo && negocio.domicilio !== false) chips.push(`Entrega en ${negocio.tiempo}`);
    $("chips").innerHTML = chips.map((c) => `<span>${esc(c)}</span>`).join("");
    $("dudas").hidden = !/^\d{12}$/.test(negocio.whatsapp || "");
    if (!$("dudas").hidden) $("dudas").href = `https://wa.me/${negocio.whatsapp}?text=${encodeURIComponent("Hola, tengo una pregunta sobre su menú:")}`;
    document.title = "Pedidos " + negocio.nombre;
  }

  // ---------- 4. El menú ----------
  const MAX = 999; // tope por platillo, por si alguien deja el dedo puesto demasiado tiempo
  const cuantos = (id) => estado.carrito.filter((l) => l.id === id).reduce((s, l) => s + l.cant, 0);

  const stepper = (l) => `<div class="step">
      <button type="button" data-act="menos" data-k="${esc(l.k)}" aria-label="Quitar uno">−</button>
      <input class="qty" type="number" inputmode="numeric" min="0" max="${MAX}" value="${l.cant}" data-k="${esc(l.k)}" aria-label="Cantidad">
      <button type="button" data-act="mas" data-k="${esc(l.k)}" data-id="${esc(l.id)}" aria-label="Agregar uno">+</button>
    </div>`;

  function control(p) {
    if (p.agotado) return `<span class="agotado">Agotado</span>`;
    if (p.opciones.length) {
      const n = cuantos(p.id);
      return `<button class="add" type="button" data-act="ver" data-id="${esc(p.id)}">${n ? "Agregar otro" : "Elegir"}</button>
        ${n ? `<span class="badge">${n} en tu pedido</span>` : ""}`;
    }
    const linea = estado.carrito.find((l) => l.k === p.id);
    return linea ? stepper(linea)
      : `<button class="add" type="button" data-act="mas" data-k="${esc(p.id)}" data-id="${esc(p.id)}">Agregar</button>`;
  }

  const tarjeta = (p) => `
    <article class="item${p.agotado ? " sold" : ""}">
      <button class="ver" type="button" data-act="ver" data-id="${esc(p.id)}">
        ${miniatura(p)}
        <span class="txt">
          <span class="nm">${esc(p.nombre)}</span>
          ${esDelDia(p) ? `<span class="dia">${esc(textoDias(p))}</span>` : ""}
          <span class="ds">${esc(p.desc)}</span>
          <span class="price">${esc(precioDesde(p))}</span>
        </span>
      </button>
      <div class="ctrl">${control(p)}</div>
    </article>`;

  const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  let observador = null, diaPintado = -1;
  function pintarMenu() {
    // Los platillos de "solo ciertos días" van arriba, en "Hoy"; los de otros días no se muestran
    diaPintado = new Date().getDay();
    const visibles = menu.filter((p) => disponibleHoy(p));
    $("buscador").hidden = visibles.length < 8;   // la búsqueda solo aparece en menús largos
    const st = estadoHorario(negocio);
    const avisoCerrado = st.abierto ? "" : `<div class="cerrado-banner"><strong>Cerrado ahora.</strong> ${esc(st.abre || "")}${st.abre ? "." : ""} Puedes ver el menú y armar tu pedido para cuando abramos.</div>`;

    // Buscando: una sola lista con lo que coincide
    const q = norm($("buscarPlato").value.trim());
    if (q) {
      const hay = visibles.filter((p) => q.split(/\s+/).every((w) => norm(p.nombre + " " + p.desc + " " + p.cat).includes(w)));
      $("cats").innerHTML = "";
      $("menu").innerHTML = avisoCerrado + `<section id="cat-res"><h2>Resultados <small class="res-n">${hay.length}</small></h2>
        <div class="items">${hay.map(tarjeta).join("") || `<p class="empty">No encontramos "${esc($("buscarPlato").value.trim())}" en el menú.</p>`}</div></section>`;
      return;
    }
    const deHoy = visibles.filter(esDelDia);
    const normales = visibles.filter((p) => !esDelDia(p));
    const cats = negocio.categorias.filter((c) => normales.some((p) => p.cat === c));

    $("cats").innerHTML = (deHoy.length ? `<button type="button" data-cat="cat-hoy">Hoy</button>` : "")
      + cats.map((c, i) => `<button type="button" data-cat="cat-${i}">${esc(c)}</button>`).join("");
    $("menu").innerHTML = avisoCerrado + (((deHoy.length ? `
      <section id="cat-hoy" class="hoy">
        <h2>Hoy <small>Especial del ${esc(DIAS[diaPintado].toLowerCase())}</small></h2>
        <div class="items">${deHoy.map(tarjeta).join("")}</div>
      </section>` : "")
      + cats.map((c, i) => `
      <section id="cat-${i}">
        <h2>${esc(c)}</h2>
        <div class="items">${normales.filter((p) => p.cat === c).map(tarjeta).join("")}</div>
      </section>`).join("")) || `<p class="empty">Este negocio todavía no tiene platillos.</p>`);

    // Ilumina la categoría que estás viendo
    if (observador) observador.disconnect();
    if ("IntersectionObserver" in window) {
      observador = new IntersectionObserver((entradas) => {
        for (const e of entradas) if (e.isIntersecting)
          for (const b of $("cats").children) b.classList.toggle("on", b.dataset.cat === e.target.id);
      }, { rootMargin: "-30% 0px -60% 0px" });
      document.querySelectorAll("#menu section").forEach((s) => observador.observe(s));
    }
  }

  // ---------- 5. Cálculos ----------
  function calcular() {
    const lineas = estado.carrito
      .map((l) => ({ ...l, p: buscar(l.id) }))
      .filter((l) => l.p && !l.p.agotado && disponibleHoy(l.p) && l.cant > 0 && selValida(l.p, l.sel))
      .map((l) => ({ ...l, unit: precioUnidad(l.p, l.sel), extras: nombreSel(l.p, l.sel) }));
    const articulos = lineas.reduce((s, l) => s + l.cant, 0);
    const subtotal = lineas.reduce((s, l) => s + l.unit * l.cant, 0);
    const domicilio = estado.entrega === "domicilio";
    const envio = domicilio && subtotal > 0 ? Number(negocio.envio) || 0 : 0;
    const falta = domicilio && negocio.minimo && subtotal > 0 ? Math.max(0, negocio.minimo - subtotal) : 0;
    return { lineas, articulos, subtotal, envio, falta, total: subtotal + envio };
  }

  // ---------- 6. EL CORAZÓN: el mensaje de WhatsApp ----------
  function armarMensaje() {
    const { lineas, subtotal, envio, total } = calcular();
    let m = `*Nuevo pedido — ${negocio.nombre}*\n\n`;
    for (const l of lineas)
      m += `${l.cant}x ${l.p.nombre}${l.extras ? ` (${l.extras})` : ""} — ${dinero(l.unit * l.cant)}\n`;
    m += `\nSubtotal: ${dinero(subtotal)}\n`;
    if (envio) m += `Envío: ${dinero(envio)}\n`;
    m += `*Total: ${dinero(total)}*\n\n`;
    m += `Nombre: ${estado.nombre.trim()}\n`;
    m += estado.entrega === "domicilio" ? `Entrega a: ${estado.dir.trim()}\n` : `Paso a recoger\n`;
    m += `Pago: ${estado.pago}\n`;
    if (estado.notas.trim()) m += `Notas: ${estado.notas.trim()}\n`;
    return m;
  }

  const enlaceWhatsApp = () =>
    (negocio.whatsapp ? `https://wa.me/${negocio.whatsapp}` : "https://wa.me/") + "?text=" + encodeURIComponent(armarMensaje());

  function validar() {
    const st = estadoHorario(negocio);
    if (!st.abierto) return `Por ahora estamos cerrados.${st.abre ? " " + st.abre + "." : ""}`;
    const c = calcular();
    if (c.articulos === 0) return "Agrega al menos un platillo.";
    if (c.falta > 0) return `El pedido mínimo a domicilio es ${dinero(negocio.minimo)}. Te faltan ${dinero(c.falta)}.`;
    if (!estado.nombre.trim()) return "Escribe tu nombre.";
    if (estado.entrega === "domicilio" && !estado.dir.trim()) return "Escribe la dirección de entrega.";
    return "";
  }

  // ---------- 7. Dibujar el pedido ----------
  function pintarPedido() {
    const { lineas, articulos, subtotal, envio, falta, total } = calcular();
    const abierto = estadoHorario(negocio).abierto;

    $("lines").innerHTML = lineas.length
      ? lineas.map((l) => `
        <div class="line">
          <span class="n">${esc(l.p.nombre)}${l.extras ? `<small>${esc(l.extras)}</small>` : ""}</span>
          ${stepper(l)}
          <span class="t">${dinero(l.unit * l.cant)}</span>
        </div>`).join("")
      : `<p class="empty">Todavía no agregas nada. Toca "Agregar" en el menú.</p>`;

    $("totals").innerHTML = `
      <div><span>Subtotal</span><span>${dinero(subtotal)}</span></div>
      ${envio ? `<div><span>Envío</span><span>${dinero(envio)}</span></div>` : ""}
      <div class="big"><span>Total</span><span>${dinero(total)}</span></div>
      ${falta ? `<p class="falta">Te faltan ${dinero(falta)} para el mínimo a domicilio (${dinero(negocio.minimo)}).</p>` : ""}`;

    $("dirWrap").style.display = estado.entrega === "domicilio" ? "" : "none";
    // Mientras falte algo, el botón NO lleva el enlace de WhatsApp (así no hay forma de saltarse la revisión)
    const falla = validar();
    $("send").href = falla ? "#" : enlaceWhatsApp();
    $("send").classList.toggle("off", falla !== "");
    $("send").setAttribute("aria-disabled", falla ? "true" : "false");
    $("send").textContent = abierto ? "Enviar pedido por WhatsApp" : "Cerrado por ahora";

    $("barCount").textContent = `Ver pedido · ${articulos} ${articulos === 1 ? "artículo" : "artículos"}`;
    $("barTotal").textContent = dinero(total);
    $("bar").classList.toggle("hide", articulos === 0);
  }

  // Formas de pago que acepta el negocio (el efectivo siempre)
  function pintarPagos() {
    const formas = ["Efectivo", ...(negocio.tarjeta ? ["Tarjeta"] : []), ...(negocio.transferencia ? ["Transferencia"] : [])];
    if (!formas.includes(estado.pago)) estado.pago = "Efectivo";
    const etiquetas = { Efectivo: "Efectivo", Tarjeta: "Tarjeta (terminal al entregar o en el local)", Transferencia: "Transferencia" };
    $("pago").innerHTML = formas.map((f) => `<option value="${f}">${etiquetas[f]}</option>`).join("");
    $("pago").value = estado.pago;
    const solo = formas.length === 1;
    $("pagoWrap").hidden = solo;
    $("soloEfectivo").hidden = !solo;
  }

  // Formas de entrega que ofrece el negocio
  function pintarEntrega() {
    const dom = negocio.domicilio !== false, rec = negocio.recoger !== false || !dom; // al menos una
    if (estado.entrega === "domicilio" && !dom) estado.entrega = "recoger";
    if (estado.entrega === "recoger" && !rec) estado.entrega = "domicilio";
    $("optDomicilio").hidden = !dom;
    $("optRecoger").hidden = !rec;
    $("entregaSeg").hidden = !(dom && rec);
    $("soloEntrega").hidden = dom && rec;
    $("soloEntrega").innerHTML = dom ? "Este negocio solo hace <b>entregas a domicilio</b>." : "Este negocio es <b>solo para recoger en el local</b>.";
    document.querySelector(`input[name="entrega"][value="${estado.entrega}"]`).checked = true;
  }

  // ---------- "¿Lo mismo que la última vez?" ----------
  const LLAVE_ULTIMO = "ultimo-pedido-" + negocioSlug;
  let repetirCerrado = false;
  function lineasDelUltimo() {
    let u = null;
    try { u = JSON.parse(localStorage.getItem(LLAVE_ULTIMO) || "null"); } catch (e) {}
    if (!u || !Array.isArray(u.carrito)) return [];
    return u.carrito.filter((l) => { const p = buscar(l.id); return p && !p.agotado && disponibleHoy(p) && l.cant > 0 && selValida(p, l.sel); });
  }
  function pintarRepetir() {
    const lineas = lineasDelUltimo();
    const ver = !repetirCerrado && !MODO_DEMO && lineas.length > 0 && estado.carrito.length === 0;
    $("repetir").hidden = !ver;
    if (!ver) return;
    const txt = lineas.map((l) => `${l.cant}x ${buscar(l.id).nombre}${nombreSel(buscar(l.id), l.sel) ? ` (${nombreSel(buscar(l.id), l.sel)})` : ""}`);
    $("repetirTxt").textContent = txt.slice(0, 3).join(", ") + (txt.length > 3 ? ` y ${txt.length - 3} más` : "");
  }
  $("repetirSi").addEventListener("click", () => {
    estado.carrito = structuredClone(lineasDelUltimo());
    pintarTodo();
    aviso("Listo: agregamos tu pedido de la última vez");
    if (innerWidth < 900) abrirPedido();
  });
  $("repetirNo").addEventListener("click", () => { repetirCerrado = true; pintarRepetir(); });

  // ---------- Animación al agregar al pedido ----------
  function saltito() {
    for (const el of [$("openCart"), document.querySelector("#totals .big")]) {
      if (!el) continue;
      el.classList.remove("bump"); void el.offsetWidth; el.classList.add("bump");
    }
  }

  // ---------- Buscar y compartir ----------
  $("buscarPlato").addEventListener("input", () => pintarMenu());
  $("compartir").addEventListener("click", async () => {
    const r = await compartirEnlace(negocio.nombre, location.href);
    if (r === "copiado") aviso("Enlace copiado. Pégalo donde quieras compartirlo.");
    else if (r === "error") aviso("No se pudo compartir. Copia la dirección de arriba.");
  });

  function pintarTodo() { pintarEncabezado(); pintarPagos(); pintarEntrega(); pintarMenu(); pintarPedido(); pintarRepetir(); guardar(); }

  // ---------- 8. Aviso pequeño ("Agregado: ...") ----------
  let reloj = null;
  function aviso(texto) {
    $("toast").textContent = texto;
    $("toast").classList.add("show");
    clearTimeout(reloj);
    reloj = setTimeout(() => $("toast").classList.remove("show"), 2400);
  }

  // ---------- 9. Ventana de detalle (foto grande + opciones) ----------
  let detalle = null; // { p, sel, cant }

  function abrirDetalle(id) {
    const p = buscar(id);
    if (!p) return;
    detalle = { p, sel: p.opciones.map((g) => (g.tipo === "una" && g.valores.length ? [0] : [])), cant: 1 };
    $("itemBody").innerHTML = `
      <div class="det-foto">${miniatura(p, "det-img")}</div>
      <div class="det-txt">
        <h2>${esc(p.nombre)}</h2>
        ${p.desc ? `<p>${esc(p.desc)}</p>` : ""}
        <p class="price">${dinero(p.precio)}</p>
      </div>
      ${p.opciones.map((g, gi) => `
        <fieldset class="og" data-gi="${gi}">
          <legend>${esc(g.nombre)} <small data-lim="${gi}">${g.tipo === "una" ? "Elige una" : "Opcional"}</small></legend>
          ${g.valores.map((v, vi) => `
            <label class="ov">
              <input type="${g.tipo === "una" ? "radio" : "checkbox"}" name="g${gi}" data-g="${gi}" data-v="${vi}" ${detalle.sel[gi].includes(vi) ? "checked" : ""}>
              <span>${esc(v.n)}</span>
              <span class="ovp">${Number(v.p) ? "+" + dinero(v.p) : ""}</span>
            </label>`).join("")}
        </fieldset>`).join("")}`;
    actualizarDetalle();
    $("itemModal").hidden = false;
    $("itemClose").focus();
  }

  // Aplica los límites de "elige N" (que pueden depender de otro grupo) y regresa lo que falta
  function aplicarLimites() {
    const { p, sel } = detalle;
    let falta = "";
    p.opciones.forEach((g, gi) => {
      const n = limiteGrupo(p, gi, sel);
      if (n === null) return;
      const caja = document.querySelector(`#itemBody .og[data-gi="${gi}"]`);
      if (sel[gi].length > n) sel[gi] = sel[gi].slice(0, n);          // si bajó el límite, quitamos las de más
      caja.hidden = n === 0;                                            // ej. "Sencillo" = 0 ingredientes
      caja.querySelector(`[data-lim="${gi}"]`).textContent = `Elige ${n} · ${sel[gi].length} de ${n}`;
      for (const inp of caja.querySelectorAll("input")) {
        inp.checked = sel[gi].includes(Number(inp.dataset.v));
        inp.disabled = !inp.checked && sel[gi].length >= n;             // ya llegó al límite
      }
      if (!falta && sel[gi].length < n) falta = `Elige ${n - sel[gi].length} más en "${g.nombre}"`;
    });
    return falta;
  }

  function actualizarDetalle() {
    const { p, sel, cant } = detalle;
    const falta = aplicarLimites();
    $("itemQty").value = cant;
    $("itemAdd").disabled = !!p.agotado || !!falta;
    $("itemAdd").textContent = p.agotado ? "Agotado" : falta || `Agregar · ${dinero(precioUnidad(p, sel) * cant)}`;
  }

  $("itemBody").addEventListener("change", (e) => {
    const el = e.target;
    if (!el.dataset.g) return;
    const g = Number(el.dataset.g), v = Number(el.dataset.v);
    if (el.type === "radio") detalle.sel[g] = [v];
    else detalle.sel[g] = el.checked ? [...detalle.sel[g], v].sort((a, b) => a - b) : detalle.sel[g].filter((x) => x !== v);
    actualizarDetalle();
  });
  function cambiarDetalle(delta) {
    detalle.cant = Math.min(MAX, Math.max(1, detalle.cant + delta));
    actualizarDetalle();
  }
  $("itemMenos").addEventListener("click", () => { if (!fueRepeticion()) cambiarDetalle(-1); });
  $("itemMas").addEventListener("click", () => { if (!fueRepeticion()) cambiarDetalle(1); });
  // Escribir la cantidad a mano en la ventana del platillo
  $("itemQty").addEventListener("change", () => {
    const n = parseInt($("itemQty").value, 10);
    detalle.cant = Number.isFinite(n) ? Math.min(MAX, Math.max(1, n)) : 1;
    actualizarDetalle();
  });
  $("itemAdd").addEventListener("click", () => {
    const { p, sel, cant } = detalle;
    const k = claveDe(p.id, sel);
    const l = estado.carrito.find((x) => x.k === k);
    if (l) l.cant += cant; else estado.carrito.push({ k, id: p.id, cant, sel: structuredClone(sel) });
    cerrarModales();
    pintarTodo();
    saltito();
    const extras = nombreSel(p, sel);
    aviso(`Agregado: ${cant}x ${p.nombre}${extras ? ` (${extras})` : ""}`);
  });

  // ---------- 10. Eventos ----------

  // Cambia la cantidad de una línea del pedido. a = "mas" o "menos"
  function cambiarCantidad(a, k, id) {
    const l = estado.carrito.find((x) => x.k === k);
    if (a === "mas") {
      if (l) l.cant = Math.min(MAX, l.cant + 1);
      else {
        const p = buscar(id);
        if (!p || p.agotado) return;
        estado.carrito.push({ k, id: p.id, cant: 1, sel: [] });
      }
    } else if (a === "menos" && l) {
      l.cant--;
      if (l.cant <= 0) estado.carrito = estado.carrito.filter((x) => x !== l);
    }
    $("err").textContent = "";
    pintarMenu(); pintarPedido(); pintarRepetir(); guardar();
    if (a === "mas") saltito();
  }

  // Mantener presionado + o −: después de un momento, sigue sumando solo
  let repetir = null, finRepeticion = 0;
  const fueRepeticion = () => Date.now() - finRepeticion < 450; // ignora el "click" que llega al soltar
  function pararRepetir() {
    if (!repetir) return;
    clearTimeout(repetir.espera); clearInterval(repetir.intervalo);
    if (repetir.repitio) finRepeticion = Date.now();
    repetir = null;
  }
  document.addEventListener("pointerdown", (e) => {
    const b = e.target.closest('[data-act="mas"],[data-act="menos"],#itemMas,#itemMenos');
    if (!b || e.button > 0) return;
    pararRepetir();
    // Guardamos qué hacer (no el botón: el botón se vuelve a dibujar en cada suma)
    const paso = b.id === "itemMas" ? () => cambiarDetalle(1)
      : b.id === "itemMenos" ? () => cambiarDetalle(-1)
      : () => cambiarCantidad(b.dataset.act, b.dataset.k, b.dataset.id);
    const r = { repitio: false };
    r.espera = setTimeout(() => {
      r.repitio = true; paso();
      r.intervalo = setInterval(paso, 110);
    }, 420);
    repetir = r;
  });
  for (const t of ["pointerup", "pointercancel", "blur"]) window.addEventListener(t, pararRepetir);
  document.addEventListener("contextmenu", (e) => {
    if (e.target.closest(".step, .item-foot")) e.preventDefault(); // que no salga el menú del celular al dejar el dedo
  });

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    if (b.dataset.act === "ver") return abrirDetalle(b.dataset.id);
    if (fueRepeticion()) return;
    cambiarCantidad(b.dataset.act, b.dataset.k, b.dataset.id);
  });

  // Escribir la cantidad a mano (en el menú o en el pedido)
  document.addEventListener("change", (e) => {
    const el = e.target;
    if (!el.classList || !el.classList.contains("qty") || !el.dataset.k) return;
    const l = estado.carrito.find((x) => x.k === el.dataset.k);
    if (!l) return;
    const n = parseInt(el.value, 10);
    l.cant = Number.isFinite(n) ? Math.min(MAX, Math.max(0, n)) : l.cant;
    if (l.cant <= 0) estado.carrito = estado.carrito.filter((x) => x !== l);
    pintarMenu(); pintarPedido(); guardar();
  });
  // Al tocar el número, se selecciona para escribir encima
  document.addEventListener("focusin", (e) => { if (e.target.classList && e.target.classList.contains("qty")) e.target.select(); });

  $("cats").addEventListener("click", (e) => {
    const b = e.target.closest("[data-cat]");
    if (b) $(b.dataset.cat).scrollIntoView({ behavior: "smooth", block: "start" });
  });

  $("nombre").value = estado.nombre;
  $("dir").value = estado.dir;
  pintarPagos();
  pintarEntrega();
  $("notas").value = estado.notas;
  document.querySelector(`input[name="entrega"][value="${estado.entrega === "recoger" ? "recoger" : "domicilio"}"]`).checked = true;

  $("form").addEventListener("input", () => {
    estado.nombre = $("nombre").value;
    estado.dir = $("dir").value;
    estado.pago = $("pago").value;
    estado.notas = $("notas").value;
    estado.entrega = document.querySelector('input[name="entrega"]:checked').value;
    $("err").textContent = "";
    for (const id of ["nombre", "dir"]) $(id).parentElement.classList.remove("bad");
    pintarPedido();
    guardar();
  });
  $("form").addEventListener("submit", (e) => e.preventDefault());

  // Enviar: revisamos que no falte nada; si todo está bien, se abre WhatsApp
  $("send").addEventListener("click", (e) => {
    const error = validar();
    if (error) {
      e.preventDefault();
      $("err").textContent = error;
      if (!estado.nombre.trim()) $("nombre").parentElement.classList.add("bad");
      if (estado.entrega === "domicilio" && !estado.dir.trim()) $("dir").parentElement.classList.add("bad");
      return;
    }
    // Menú de ejemplo: en vez de abrir WhatsApp, enseña cómo le llegaría el mensaje al negocio
    if (MODO_DEMO) {
      e.preventDefault();
      const texto = armarMensaje();
      const ahora = new Date(), hh = `${ahora.getHours()}:${String(ahora.getMinutes()).padStart(2, "0")}`;
      $("waNom").textContent = negocio.nombre;
      $("waAv").textContent = (negocio.nombre.trim()[0] || "T").toUpperCase();
      $("waMsg").innerHTML = textoWhatsApp(texto) + `<span class="wa-hora">${hh} <span class="wa-vistos">✓✓</span></span>`;
      $("waMsg").classList.remove("entra"); void $("waMsg").offsetWidth; $("waMsg").classList.add("entra");
      cerrarModales();
      $("waModal").hidden = false;
      $("waCerrar").focus();
      // Si estamos dentro de la página de ventas, también le avisa para que lo muestre al lado
      if (window.parent !== window) try { window.parent.postMessage({ tipo: "pedido-demo", texto }, location.origin); } catch (err) {}
      return;
    }
    const enlace = enlaceWhatsApp();
    $("send").href = enlace;
    try { localStorage.setItem(LLAVE_ULTIMO, JSON.stringify({ carrito: calcular().lineas.map(({ k, id, cant, sel }) => ({ k, id, cant, sel })), fecha: hoyISO() })); } catch (err) {}
    const { total } = calcular();
    $("okBiz").textContent = negocio.nombre;
    $("okSum").textContent = `Total: ${dinero(total)}` +
      (estado.entrega === "domicilio" && negocio.tiempo ? ` · Llega en ${negocio.tiempo}` : " · Para recoger");
    $("okAgain").href = enlace;
    setTimeout(() => { cerrarModales(); $("okModal").hidden = false; $("okNew").focus(); }, 400);
  });

  $("clear").addEventListener("click", () => { estado.carrito = []; pintarTodo(); });
  $("okNew").addEventListener("click", () => { estado.carrito = []; estado.notas = ""; $("notas").value = ""; cerrarModales(); pintarTodo(); });
  $("okClose").addEventListener("click", cerrarModales);
  $("waCerrar").addEventListener("click", cerrarModales);
  $("waOtro").addEventListener("click", () => { estado.carrito = []; cerrarModales(); pintarTodo(); });

  // Abrir / cerrar ventanas
  const abrirPedido = () => { $("sheet").classList.add("open"); $("backdrop").classList.add("show"); };
  function cerrarModales() {
    for (const id of ["itemModal", "okModal", "ownerModal", "waModal"]) $(id).hidden = true;
    $("sheet").classList.remove("open"); $("backdrop").classList.remove("show");
  }
  $("openCart").addEventListener("click", abrirPedido);
  $("closeCart").addEventListener("click", cerrarModales);
  $("backdrop").addEventListener("click", cerrarModales);
  $("itemClose").addEventListener("click", () => { $("itemModal").hidden = true; });
  $("ownerBtn").addEventListener("click", () => { $("ownerModal").hidden = false; $("ownerNo").focus(); });
  $("ownerNo").addEventListener("click", () => { $("ownerModal").hidden = true; });
  for (const id of ["itemModal", "okModal", "ownerModal", "waModal"])
    $(id).addEventListener("click", (e) => { if (e.target === $(id)) $(id).hidden = true; });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") cerrarModales(); });

  // Menú de ejemplo abierto en su propia página: un recorrido corto cada vez que se abre (se puede saltar)
  if (MODO_DEMO && window.parent === window && !new URLSearchParams(location.search).has("prueba")) {
    setTimeout(() => iniciarTour({
      clave: "tour-ejemplo",
      pasos: [
        { el: null, titulo: "Este es un menú de ejemplo", texto: "Así lo ven tus clientes cuando abren tu enlace. Te enseño cómo piden, en un minuto." },
        { el: "#bizName", titulo: "Tu negocio", texto: "Tu nombre, tu horario y si estás abierto ahora. Los colores, el logo y el fondo los eliges tú." },
        { el: "#cats", titulo: "Tus categorías", texto: "Tus clientes brincan directo a lo que buscan: tamales, bebidas, postres…" },
        { el: "#menu .item", titulo: "Tus platillos", texto: "Con foto o dibujo, precio, tamaños y extras. Tocan «+» para agregar." },
        { el: innerWidth < 900 ? "#bar" : "#sheet", titulo: "Su pedido, ya sumado", texto: "Ven el total con el envío, escriben su nombre y dirección, y eligen cómo pagan." },
        { el: null, titulo: "Te llega por WhatsApp", texto: "Al tocar «Enviar pedido», te llega un mensaje ordenado a tu WhatsApp. ¡Pruébalo: agrega algo y toca Enviar!" },
      ],
    }), 900);
  }

  // Modo "prueba" (dentro de demo.html): la página demo le manda nombre, colores y precios en vivo
  if (MODO_DEMO && new URLSearchParams(location.search).has("prueba")) {
    $("ownerBtn").hidden = true;
    $("compartir").hidden = true;
    window.addEventListener("message", (e) => {
      if (e.source !== window.parent || e.origin !== location.origin || !e.data || e.data.tipo !== "prueba") return;
      ({ negocio, menu } = normalizar(e.data.datos));
      pintarTodo();
    });
    window.parent.postMessage({ tipo: "prueba-lista" }, location.origin);
  }

  // Cuando el dueño guarda cambios, el menú del cliente se actualiza solo
  escucharCambios((nuevos) => {
    if (suspendido(nuevos)) { location.reload(); return; } // lo acaban de pausar
    ({ negocio, menu } = nuevos);
    pintarTodo();
    aviso("El menú se acaba de actualizar");
  });

  // Cada minuto revisamos si ya abrió o cerró
  setInterval(() => {
    if (new Date().getDay() !== diaPintado) pintarMenu(); // cambió el día: cambian las promociones
    pintarEncabezado(); pintarPedido();
  }, 60000);

  pintarTodo();
})();
