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

  // Enlace equivocado o sin internet: mostramos un aviso y no seguimos
  if (datos.noExiste || datos.error) {
    $("bizName").textContent = datos.noExiste ? "No encontramos este negocio" : "No se pudo cargar el menú";
    $("bizDesc").textContent = datos.noExiste ? "Revisa que el enlace esté completo." : "Revisa tu internet y vuelve a intentar.";
    for (const id of ["openLine", "chips", "strip", "cats", "sheet", "bar"]) { const el = $(id); if (el) el.hidden = true; }
    $("menu").innerHTML = "";
    return;
  }
  $("sample").hidden = !MODO_DEMO;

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
    entrega: "domicilio", nombre: "", dir: "", pago: "Efectivo", notas: "",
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

    const chips = [negocio.envio ? `Envío ${dinero(negocio.envio)}` : "Envío gratis"];
    if (negocio.minimo) chips.push(`Mínimo ${dinero(negocio.minimo)} a domicilio`);
    if (negocio.tiempo) chips.push(`Entrega en ${negocio.tiempo}`);
    $("chips").innerHTML = chips.map((c) => `<span>${esc(c)}</span>`).join("");
    document.title = "Pedidos " + negocio.nombre;
  }

  // ---------- 4. El menú ----------
  const cuantos = (id) => estado.carrito.filter((l) => l.id === id).reduce((s, l) => s + l.cant, 0);

  const stepper = (l) => `<div class="step">
      <button type="button" data-act="menos" data-k="${esc(l.k)}" aria-label="Quitar uno">−</button>
      <span>${l.cant}</span>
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
          <span class="ds">${esc(p.desc)}</span>
          <span class="price">${esc(precioDesde(p))}</span>
        </span>
      </button>
      <div class="ctrl">${control(p)}</div>
    </article>`;

  let observador = null;
  function pintarMenu() {
    const cats = negocio.categorias.filter((c) => menu.some((p) => p.cat === c));
    $("cats").innerHTML = cats.map((c, i) => `<button type="button" data-cat="cat-${i}">${esc(c)}</button>`).join("");
    $("menu").innerHTML = cats.map((c, i) => `
      <section id="cat-${i}">
        <h2>${esc(c)}</h2>
        <div class="items">${menu.filter((p) => p.cat === c).map(tarjeta).join("")}</div>
      </section>`).join("") || `<p class="empty">Este negocio todavía no tiene platillos.</p>`;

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
      .filter((l) => l.p && !l.p.agotado && l.cant > 0 && selValida(l.p, l.sel))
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
    $("send").href = enlaceWhatsApp();
    $("send").classList.toggle("off", validar() !== "");
    $("send").textContent = abierto ? "Enviar pedido por WhatsApp" : "Cerrado por ahora";

    $("barCount").textContent = `Ver pedido · ${articulos} ${articulos === 1 ? "artículo" : "artículos"}`;
    $("barTotal").textContent = dinero(total);
    $("bar").classList.toggle("hide", articulos === 0);
  }

  function pintarTodo() { pintarEncabezado(); pintarMenu(); pintarPedido(); guardar(); }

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
        <fieldset class="og">
          <legend>${esc(g.nombre)} <small>${g.tipo === "una" ? "Elige una" : "Opcional"}</small></legend>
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

  function actualizarDetalle() {
    const { p, sel, cant } = detalle;
    $("itemQty").textContent = cant;
    $("itemAdd").disabled = !!p.agotado;
    $("itemAdd").textContent = p.agotado ? "Agotado" : `Agregar · ${dinero(precioUnidad(p, sel) * cant)}`;
  }

  $("itemBody").addEventListener("change", (e) => {
    const el = e.target;
    if (!el.dataset.g) return;
    const g = Number(el.dataset.g), v = Number(el.dataset.v);
    if (el.type === "radio") detalle.sel[g] = [v];
    else detalle.sel[g] = el.checked ? [...detalle.sel[g], v].sort((a, b) => a - b) : detalle.sel[g].filter((x) => x !== v);
    actualizarDetalle();
  });
  $("itemMenos").addEventListener("click", () => { if (detalle.cant > 1) { detalle.cant--; actualizarDetalle(); } });
  $("itemMas").addEventListener("click", () => { detalle.cant++; actualizarDetalle(); });
  $("itemAdd").addEventListener("click", () => {
    const { p, sel, cant } = detalle;
    const k = claveDe(p.id, sel);
    const l = estado.carrito.find((x) => x.k === k);
    if (l) l.cant += cant; else estado.carrito.push({ k, id: p.id, cant, sel: structuredClone(sel) });
    cerrarModales();
    pintarTodo();
    const extras = nombreSel(p, sel);
    aviso(`Agregado: ${cant}x ${p.nombre}${extras ? ` (${extras})` : ""}`);
  });

  // ---------- 10. Eventos ----------
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    if (b.dataset.act === "ver") return abrirDetalle(b.dataset.id);
    const k = b.dataset.k;
    const l = estado.carrito.find((x) => x.k === k);
    if (b.dataset.act === "mas") {
      if (l) l.cant++;
      else {
        const p = buscar(b.dataset.id);
        if (!p || p.agotado) return;
        estado.carrito.push({ k, id: p.id, cant: 1, sel: [] });
      }
    } else if (b.dataset.act === "menos" && l) {
      l.cant--;
      if (l.cant <= 0) estado.carrito = estado.carrito.filter((x) => x !== l);
    }
    $("err").textContent = "";
    pintarMenu(); pintarPedido(); guardar();
  });

  $("cats").addEventListener("click", (e) => {
    const b = e.target.closest("[data-cat]");
    if (b) $(b.dataset.cat).scrollIntoView({ behavior: "smooth", block: "start" });
  });

  $("nombre").value = estado.nombre;
  $("dir").value = estado.dir;
  $("pago").value = estado.pago;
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
    const enlace = enlaceWhatsApp();
    $("send").href = enlace;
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

  // Abrir / cerrar ventanas
  const abrirPedido = () => { $("sheet").classList.add("open"); $("backdrop").classList.add("show"); };
  function cerrarModales() {
    for (const id of ["itemModal", "okModal", "ownerModal"]) $(id).hidden = true;
    $("sheet").classList.remove("open"); $("backdrop").classList.remove("show");
  }
  $("openCart").addEventListener("click", abrirPedido);
  $("closeCart").addEventListener("click", cerrarModales);
  $("backdrop").addEventListener("click", cerrarModales);
  $("itemClose").addEventListener("click", () => { $("itemModal").hidden = true; });
  $("ownerBtn").addEventListener("click", () => { $("ownerModal").hidden = false; $("ownerNo").focus(); });
  $("ownerNo").addEventListener("click", () => { $("ownerModal").hidden = true; });
  for (const id of ["itemModal", "okModal", "ownerModal"])
    $(id).addEventListener("click", (e) => { if (e.target === $(id)) $(id).hidden = true; });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") cerrarModales(); });

  // Cuando el dueño guarda cambios, el menú del cliente se actualiza solo
  escucharCambios((nuevos) => {
    ({ negocio, menu } = nuevos);
    pintarTodo();
    aviso("El menú se acaba de actualizar");
  });

  // Cada minuto revisamos si ya abrió o cerró
  setInterval(() => { pintarEncabezado(); pintarPedido(); }, 60000);

  pintarTodo();
})();
