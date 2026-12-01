// =====================================================================
//  admin.js — EL PANEL DEL DUEÑO
//  Idea clave: trabajamos sobre un "borrador" (una copia de los datos).
//  Nada llega a los clientes hasta que el dueño toca "Guardar cambios".
// =====================================================================
(async () => {
  const $ = (id) => document.getElementById(id);

  const COLORES = ["#6f9e34", "#b8321e", "#e8839f", "#f2c230", "#5a2a1a", "#4f7a2a"];
  // Cada estilo cambia colores Y la letra de los títulos, para que se sientan distintos
  const ESTILOS = ESTILOS_LISTOS;

  let guardado = null;        // lo último que se guardó
  let borrador = null;        // lo que el dueño está editando
  let hayCambios = false;
  const abiertos = new Set(); // platillos con "Opciones" desplegado
  const ultimas = {};         // última hora usada por día, para cuando apagan y prenden un día
  let fotoPara = null;        // a qué platillo le estamos poniendo foto
  let qrHecho = false;        // el QR ya se dibujó

  const negocio = () => borrador.negocio;

  // Un id único para un platillo: "tamal-de-mole-lq3x9k"
  let contadorId = 0;
  const nuevoId = (nombre) => nombre.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) + "-" + Date.now().toString(36) + (contadorId++).toString(36);
  const marca = () => borrador.negocio.marca;

  // ---------- Entrar / salir ----------
  $("version").textContent = "Versión " + VERSION;
  $("demoHint").hidden = !MODO_DEMO;
  $("demoNote").hidden = !MODO_DEMO;
  $("reset").hidden = !MODO_DEMO;

  // Muestra solo una pantalla: "login", "crear" o "panel"
  function pantalla(cual) {
    for (const id of ["cargando", "login", "crear", "panel"]) $(id).hidden = id !== cual;
  }

  async function mostrar() {
    if (!(await estaDentro())) { pantalla("login"); $("correo").focus(); return; }
    const slug = await miNegocio();
    if (!slug) {
      pantalla("crear");
      $("crearCodigo").textContent = `¿Ya tenías un negocio y perdiste tu acceso? No crees otro: mándanos este código por WhatsApp y te lo pasamos a esta cuenta: ${miCodigo()}`;
      $("crearNombre").focus();
      return;
    }
    pantalla("panel");
    await arrancarPanel();
  }

  $("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("loginBtn").disabled = true;
    $("loginBtn").textContent = "Entrando…";
    const r = await entrar($("correo").value.trim(), $("clave").value);
    $("loginBtn").disabled = false;
    $("loginBtn").textContent = "Entrar";
    if (!r.ok) { $("loginErr").textContent = r.error; return; }
    $("loginErr").textContent = "";
    $("clave").value = "";
    mostrar();
  });

  $("olvide").addEventListener("click", async () => {
    const usuario = $("correo").value.trim();
    const ayuda = () => {
      const el = $("loginErr");
      el.textContent = "Escríbenos por WhatsApp y te ayudamos a recuperar tu acceso: ";
      if (typeof SERVICIO !== "undefined" && SERVICIO.whatsapp) {
        const a = document.createElement("a");
        a.href = `https://wa.me/${SERVICIO.whatsapp}?text=${encodeURIComponent("Hola, olvidé la contraseña de mi panel." + (usuario ? " Mi usuario es: " + usuario : ""))}`;
        a.target = "_blank"; a.rel = "noopener"; a.textContent = "abrir WhatsApp";
        el.appendChild(a);
      }
    };
    if (!usuario || !usuario.includes("@")) { ayuda(); return; }      // cuentas de usuario: no tienen correo
    const r = await recuperarClave(usuario);
    if (r.sinCorreo) { ayuda(); return; }
    $("loginErr").textContent = r.ok ? `Te mandamos un correo a ${usuario} para cambiar tu contraseña.` : r.error;
  });

  // Mi cuenta: cambiar contraseña
  $("claveForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = $("claveMsg");
    msg.className = "err";
    if ($("claveNueva").value !== $("claveNueva2").value) { msg.textContent = "Las dos contraseñas nuevas no son iguales."; return; }
    $("claveBtn").disabled = true;
    const r = await cambiarClave($("claveActual").value, $("claveNueva").value);
    $("claveBtn").disabled = false;
    if (!r.ok) { msg.textContent = r.error; return; }
    for (const id of ["claveActual", "claveNueva", "claveNueva2"]) $(id).value = "";
    msg.className = "ok-msg";
    msg.textContent = "Listo, tu contraseña cambió. Úsala la próxima vez que entres.";
  });

  const cerrarSesion = async () => { await salir(); guardado = borrador = null; marcarSinCambios(); mostrar(); };
  $("logout").addEventListener("click", cerrarSesion);
  $("crearSalir").addEventListener("click", cerrarSesion);

  // Crear negocio: el enlace se sugiere solo a partir del nombre
  const aSlug = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  let slugTocado = false;
  const vistaEnlace = () => { $("crearVista").textContent = "Tu menú quedará en: …/index.html?n=" + (aSlug($("crearSlug").value) || "…"); };
  $("crearNombre").addEventListener("input", () => {
    if (!slugTocado) $("crearSlug").value = aSlug($("crearNombre").value);
    vistaEnlace();
  });
  $("crearSlug").addEventListener("input", () => { slugTocado = true; vistaEnlace(); });

  $("crearForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const nombre = $("crearNombre").value.trim();
    if (!nombre) { $("crearErr").textContent = "Escribe el nombre de tu negocio."; return; }
    $("crearBtn").disabled = true;
    const r = await crearNegocio(aSlug($("crearSlug").value), nombre);
    $("crearBtn").disabled = false;
    if (!r.ok) { $("crearErr").textContent = r.error; return; }
    $("crearErr").textContent = "";
    mostrar();
  });

  async function arrancarPanel() {
    guardado = await cargarDatos(negocioSlug);
    borrador = structuredClone(guardado);
    $("verMenu").href = enlaceDelMenu();
    $("verMenu").dataset.volver = enlaceDelMenu();
    $("pausa").hidden = !suspendido(guardado);
    // Aviso de pago próximo (lo llena el administrador desde el panel de control)
    const v = guardado.vence, dias = fechaValida(v) ? diasEntre(hoyISO(), v) : null;
    $("avisoPago").hidden = suspendido(guardado) || dias === null || dias > 5;
    if (dias !== null) $("avisoPago").textContent = dias >= 0
      ? `Tu próximo pago vence el ${fechaBonita(v)}${dias === 0 ? " (hoy)" : ` (en ${dias} día${dias === 1 ? "" : "s"})`}.`
      : `Tu pago venció el ${fechaBonita(v)}. Tu menú se pausará el ${fechaBonita(sumarDias(guardado.activoHasta, 1))} si no se registra el pago.`;
    qrHecho = false;
    $("buscaPlato").value = "";
    $("cuentaNombre").textContent = nombreDeCuenta();
    pintarTodo();
    marcar(false, undefined, true);
    revisarBorradorLocal();
    // Tutorial: la primera vez, o si llegaste con #tutorial desde "Pagos y ayuda"
    if (MODO_DEMO || location.hash === "#tutorial" || !tourVisto("tour-panel")) {   // en el demo, siempre
      if (location.hash === "#tutorial") history.replaceState(null, "", location.pathname + location.search);
      setTimeout(tutorial, 700);
    }
  }

  function marcarSinCambios() { hayCambios = false; }

  function marcar(cambio, mensaje, sinBorradorLocal) {
    hayCambios = cambio;
    if (!sinBorradorLocal) { if (cambio) guardarBorradorLocal(); else borrarBorradorLocal(); }
    pintarPasos();
    $("saveBar").classList.toggle("dirty", cambio);
    $("saveMsg").textContent = mensaje || (cambio ? "Tienes cambios sin guardar" : "Todo guardado");
    $("save").disabled = !cambio;
    $("discard").disabled = !cambio;
    $("espacio").textContent = (JSON.stringify(borrador).length / 1e6).toFixed(2) + " MB";
  }

  // =================================================================
  //  CAMBIOS SIN GUARDAR: se respaldan en este navegador por si se cierra la página
  // =================================================================
  const llaveBorrador = () => "borrador-" + negocioSlug;
  function guardarBorradorLocal() {
    try { localStorage.setItem(llaveBorrador(), JSON.stringify({ negocio: borrador.negocio, menu: borrador.menu })); } catch (e) {}
  }
  function borrarBorradorLocal() { try { localStorage.removeItem(llaveBorrador()); } catch (e) {} }
  let borradorLocal = null;
  function revisarBorradorLocal() {
    borradorLocal = null;
    try { borradorLocal = JSON.parse(localStorage.getItem(llaveBorrador()) || "null"); } catch (e) {}
    const distinto = borradorLocal && JSON.stringify({ negocio: borradorLocal.negocio, menu: borradorLocal.menu })
      !== JSON.stringify({ negocio: guardado.negocio, menu: guardado.menu });
    $("recupera").hidden = !distinto;
    if (!distinto) borrarBorradorLocal();
  }
  $("recuperaSi").addEventListener("click", () => {
    if (!borradorLocal) return;
    borrador = { ...structuredClone(guardado), ...normalizar(borradorLocal) };
    $("recupera").hidden = true;
    pintarTodo();
    marcar(true, "Recuperaste tus cambios. Revísalos y toca Guardar.");
  });
  $("recuperaNo").addEventListener("click", () => { borrarBorradorLocal(); $("recupera").hidden = true; });

  // =================================================================
  //  HOY: abrir/cerrar y agotados, con guardado al instante
  // =================================================================
  async function cambioInmediato(aplicar, mensaje) {
    if (!guardado) return;
    const respaldo = structuredClone(guardado);
    aplicar(guardado);
    aplicar(borrador);
    pintarHoy(); pintarEstado(); pintarMenu(); pintarVistaPrevia();
    const ok = await guardarDatos(guardado);
    if (!ok) {
      guardado = respaldo;                       // no se pudo: queda como cambio pendiente
      marcar(true, ultimoErrorDatos || "No se pudo guardar. Toca Guardar cambios para intentar otra vez.");
      pintarHoy();
      return;
    }
    marcar(hayCambios, hayCambios ? undefined : "Todo guardado", true);
    if (hayCambios) guardarBorradorLocal();
    avisoConBoton(mensaje, null, null, 2600);
  }

  function pintarHoy() {
    if (!guardado) return;
    const n = guardado.negocio, st = estadoHorario(n);
    $("hoyTxt").textContent = st.texto;
    $("hoyDot").classList.toggle("closed", !st.abierto);
    for (const b of $("hoyModos").children) b.classList.toggle("on", b.dataset.modo === n.modo);
    const orden = n.categorias || [];
    const lista = [...guardado.menu].sort((a, b) => orden.indexOf(a.cat) - orden.indexOf(b.cat));
    $("hoyChips").innerHTML = lista.length
      ? lista.map((p) => `<button type="button" class="hoy-chip${p.agotado ? " agot" : ""}" data-agota="${esc(p.id)}" aria-pressed="${!!p.agotado}">${esc(p.nombre)}</button>`).join("")
      : `<p class="muted">Cuando agregues platillos, aparecerán aquí.</p>`;
  }

  $("hoyModos").addEventListener("click", (e) => {
    const b = e.target.closest("[data-modo]");
    if (!b || !guardado || guardado.negocio.modo === b.dataset.modo) return;
    const modo = b.dataset.modo;
    cambioInmediato((d) => { d.negocio.modo = modo; },
      modo === "cerrado" ? "Listo: cerraste los pedidos" : modo === "abierto" ? "Listo: tus pedidos están abiertos" : "Listo: abre y cierra según tu horario");
  });

  $("hoyChips").addEventListener("click", (e) => {
    const b = e.target.closest("[data-agota]");
    if (!b || !guardado) return;
    const id = b.dataset.agota;
    const p = guardado.menu.find((x) => x.id === id);
    if (!p) return;
    const nuevo = !p.agotado;
    cambioInmediato((d) => { const x = d.menu.find((y) => y.id === id); if (x) x.agotado = nuevo; },
      nuevo ? `"${p.nombre}" está agotado` : `"${p.nombre}" ya se puede pedir`);
  });

  // =================================================================
  //  PRIMEROS PASOS
  // =================================================================
  const llaveVisto = (k) => `visto-${k}-${negocioSlug}`;
  const visto = (k) => { try { return localStorage.getItem(llaveVisto(k)) === "1"; } catch (e) { return false; } };
  const marcarVisto = (k) => { try { localStorage.setItem(llaveVisto(k), "1"); } catch (e) {} };
  const PASOS_INICIO = [
    { id: "nombre", texto: "Ponle nombre a tu negocio", ir: "#n-nombre",
      hecho: (n) => !!n.nombre.trim() && !["mi negocio", "tu negocio"].includes(n.nombre.trim().toLowerCase()) },
    { id: "whats", texto: "Agrega tu WhatsApp para recibir pedidos", ir: "#n-whatsapp", hecho: (n) => /^\d{12}$/.test(n.whatsapp || "") },
    { id: "platos", texto: "Agrega al menos 3 platillos", ir: "#a-cat", hecho: (n, m) => m.length >= 3 },
    { id: "foto", texto: "Sube una foto de tu comida", ir: "#platillos [data-act=foto]", hecho: (n, m) => m.some((p) => p.foto) },
    { id: "estilo", texto: "Elige un estilo o sube tu logo", ir: "#apariencia-card", hecho: (n) => !n.marca.porDefecto || !!n.marca.logo },
    { id: "pagos", texto: "Revisa cómo te pagan y cómo entregas", ir: "#datos-card .importante", hecho: () => visto("pagos") },
    { id: "compartir", texto: "Comparte tu menú: copia tu enlace o imprime tu QR", ir: "#qr-card", hecho: () => visto("compartir") },
  ];
  function pintarPasos() {
    if (!borrador) return;
    let oculto = false;
    try { oculto = localStorage.getItem("pasos-ocultos-" + negocioSlug) === "1"; } catch (e) {}
    const hechos = PASOS_INICIO.map((p) => p.hecho(borrador.negocio, borrador.menu));
    const total = hechos.filter(Boolean).length;
    $("pasos-card").hidden = oculto;
    $("pasosBarra").style.width = Math.round((total / PASOS_INICIO.length) * 100) + "%";
    $("pasosTxt").textContent = total === PASOS_INICIO.length
      ? "¡Tu menú está completo! Ya puedes ocultar esta lista."
      : `Llevas ${total} de ${PASOS_INICIO.length}.${hayCambios ? " Recuerda guardar tus cambios." : ""}`;
    $("pasosLista").innerHTML = PASOS_INICIO.map((p, k) => `<li class="${hechos[k] ? "hecho" : ""}">
      <button type="button" data-paso="${p.id}"><span class="ck">${hechos[k] ? "✓" : ""}</span><span>${esc(p.texto)}</span><span class="ir">${hechos[k] ? "" : "Ir →"}</span></button></li>`).join("");
  }
  // Llevar a la parte de la página donde se hace cada paso
  function irA(selector) {
    const el = document.querySelector(selector);
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.classList.remove("resaltar"); void el.offsetWidth; el.classList.add("resaltar");
    if (el.matches("input, select, textarea")) setTimeout(() => el.focus({ preventScroll: true }), 400);
  }
  $("pasosLista").addEventListener("click", (e) => {
    const b = e.target.closest("[data-paso]");
    if (!b) return;
    const p = PASOS_INICIO.find((x) => x.id === b.dataset.paso);
    if (p.id === "pagos") { marcarVisto("pagos"); pintarPasos(); }
    irA(p.ir);
  });
  $("pasosOcultar").addEventListener("click", () => {
    try { localStorage.setItem("pasos-ocultos-" + negocioSlug, "1"); } catch (e) {}
    pintarPasos();
  });

  // =================================================================
  //  TUTORIAL
  // =================================================================
  function tutorial() {
    if (!$("panel") || $("panel").hidden) return;
    iniciarTour({
      clave: "tour-panel",
      pasos: [
        { el: null, titulo: "¡Bienvenido a tu panel!", texto: "Aquí controlas todo tu menú, desde tu celular o tu computadora. Te enseño lo básico en un minuto." },
        { el: "#hoy-card", titulo: "Lo de todos los días", texto: "Abre o cierra tus pedidos y marca lo que se te acabó con un solo toque. Esto se guarda solo, al instante." },
        { el: "#pasos-card", titulo: "Tu lista para empezar", texto: "Sigue estos pasos para dejar tu menú completo. Toca cualquiera y te llevo a donde se hace." },
        { el: "#estado-card", titulo: "Tu horario", texto: "Pon a qué hora abres y cierras cada día. Con «Según mi horario», tu menú abre y cierra solo." },
        { el: "#datos-card .importante", titulo: "Cómo te pagan y cómo entregas", texto: "Muy importante: di si aceptas tarjeta o transferencia, y si haces envíos o solo para recoger. Tus clientes lo ven antes de pedir." },
        { el: "#n-whatsapp", titulo: "Tu WhatsApp", texto: "Aquí te llegan los pedidos. Escribe tus 10 dígitos, como normalmente das tu número." },
        { el: "#apariencia-card", titulo: "Cómo se ve tu menú", texto: "Elige un estilo listo o tus propios colores, tu logo y un fondo. Ves cómo queda en la vista previa." },
        { el: "#addForm", titulo: "Agregar platillos", texto: "Escribe la categoría, el nombre y el precio. El dibujo se elige solo según el nombre, y después puedes subir una foto real." },
        { el: "#platillos .arow", titulo: "Cada platillo", texto: "Cambia nombre, precio y foto aquí mismo. «Agotado» lo pone en gris, los días sirven para promociones y «Duplicar» copia todo." },
        { el: "#platillos .opts summary", titulo: "Tamaños y extras", texto: "Agrega opciones como chico o grande, o «elige 2 ingredientes». Cada opción puede costar de más." },
        { el: "#saveBar", titulo: "No olvides guardar", texto: "Lo que cambias no llega a tus clientes hasta que tocas «Guardar cambios» (en computadora también sirve Ctrl+S)." },
        { el: "#qr-card", titulo: "Comparte tu menú", texto: "Copia tu enlace para tus estados de WhatsApp e imprime tu código QR para el mostrador o las bolsas." },
        { el: "#ayudaLink", titulo: "¿Dudas?", texto: "En «Pagos y ayuda» hay guías rápidas, la información de tu plan y un botón para reportar errores." },
        { el: "#tourBtn", titulo: "¡Eso es todo!", texto: "Puedes volver a ver este tutorial cuando quieras con este botón." },
      ],
    });
  }
  $("tourBtn").addEventListener("click", tutorial);

  // Ctrl+S (o Cmd+S) guarda
  addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && !$("panel").hidden) {
      e.preventDefault();
      if (!$("save").disabled) $("save").click();
    }
  });

  // =================================================================
  //  PEGAR UN MENÚ COMPLETO
  // =================================================================
  let leido = null;
  function abrirImportar(si) {
    $("importar").hidden = !si;
    $("abrirImportar").hidden = si;
    if (si) { $("impReemWrap").hidden = !borrador.menu.length; $("impTexto").focus(); vistaImportar(); }
  }
  $("abrirImportar").addEventListener("click", () => abrirImportar(true));
  $("abrirFoto").addEventListener("click", () => { abrirImportar(true); $("impFoto").click(); });
  $("impFotoBtn").addEventListener("click", () => $("impFoto").click());

  // Leer fotos del menú
  let leyendo = false;
  function estadoFoto(texto, tipo) {
    $("impEstado").hidden = !texto;
    $("impEstado").textContent = texto || "";
    $("impEstado").className = "imp-estado" + (tipo ? " " + tipo : "");
  }
  $("impFoto").addEventListener("change", (e) => {
    const fotos = [...e.target.files].filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic)$/i.test(f.name));
    e.target.value = "";
    leerFotosDeMenu(fotos);
  });
  async function leerFotosDeMenu(fotos) {
    if (!fotos.length || leyendo) return;
    if ($("importar").hidden) abrirImportar(true);
    leyendo = true;
    $("impFotoBtn").disabled = true;
    let bajas = 0, alguna = false;
    try {
      for (let k = 0; k < fotos.length; k++) {
        const de = fotos.length > 1 ? ` ${k + 1} de ${fotos.length}` : "";
        estadoFoto(`Preparando la foto${de}…`);
        const r = await leerFotoMenu(fotos[k], (m) => {
          if (m.status === "limpiando") estadoFoto(`Limpiando la foto${de}…`);
          else if (/loading|initializ/.test(m.status || "")) estadoFoto("Preparando el lector de fotos (solo tarda la primera vez)…");
          else if (m.status === "recognizing text") estadoFoto(`Leyendo la foto${de}… ${Math.round((m.progress || 0) * 100)}%`);
        });
        if (r.confianza < 60) bajas++;
        if (r.texto.trim()) {
          alguna = true;
          const ta = $("impTexto");
          ta.value = (ta.value.trim() ? ta.value.trim() + "\n\n" : "") + r.texto;
        }
      }
      vistaImportar();
      if (!alguna) estadoFoto("No pude leer texto en la foto. Intenta con otra foto más de cerca y con más luz.", "mal");
      else if (bajas) estadoFoto("Listo, pero la foto se ve algo borrosa: revisa el texto de la izquierda y corrige lo que esté mal.", "aviso");
      else estadoFoto(`Listo: encontré ${leido.platillos.length} platillos. Revisa que los nombres y precios estén bien.`, "ok");
    } catch (err) {
      console.error(err);
      estadoFoto(err.message === "no-imagen" ? "Ese archivo no es una foto que se pueda abrir. Prueba con una foto JPG o PNG." : "No se pudo cargar el lector de fotos. Revisa tu internet e intenta otra vez.", "mal");
    } finally {
      leyendo = false;
      $("impFotoBtn").disabled = false;
    }
  }

  // Recortar fotos de platillos de una o varias imágenes
  function recortarFotos(fotos) {
    if (!borrador.menu.length) { avisoConBoton("Primero agrega tus platillos (o lee tu menú). Luego recorta sus fotos.", null, null, 4000); return; }
    abrirRecortador({
      archivos: fotos,
      platillos: borrador.menu.map((p) => ({ id: p.id, nombre: p.nombre, cat: p.cat })),
      conFoto: new Set(borrador.menu.filter((p) => p.foto).map((p) => p.id)),
      alTerminar: (mapa) => {
        let n = 0;
        for (const p of borrador.menu) if (mapa[p.id]) { p.foto = mapa[p.id]; n++; }
        pintarMenu(); pintarVistaPrevia();
        marcar(true, `Pusiste ${n} foto${n === 1 ? "" : "s"}. No olvides guardar.`);
        irA("#platillos");
      },
    });
  }
  $("abrirRecorte").addEventListener("click", () => $("recorteFoto").click());
  $("recorteFoto").addEventListener("change", (e) => { const f = [...e.target.files]; e.target.value = ""; if (f.length) recortarFotos(f); });

  // Arrastrar fotos: al cuadro de "Subir foto del menú" o al panel de pegar
  for (const zona of [document.querySelector(".imp-abre"), $("importar")])
    zonaParaSoltar(zona, (fotos) => preguntarFotos(zona, fotos, { leer: leerFotosDeMenu, recortar: recortarFotos }));
  $("impCancelar").addEventListener("click", () => { abrirImportar(false); estadoFoto(""); });
  let esperaImp = 0;
  $("impTexto").addEventListener("input", () => { clearTimeout(esperaImp); esperaImp = setTimeout(vistaImportar, 150); });
  function vistaImportar() {
    leido = leerMenuDeTexto($("impTexto").value);
    const ps = leido.platillos;
    $("impAgregar").disabled = !ps.length;
    $("impAgregar").textContent = ps.length ? `Agregar ${ps.length} platillo${ps.length === 1 ? "" : "s"}` : "Agregar platillos";
    if (!$("impTexto").value.trim()) { $("impPrev").innerHTML = `<p class="muted">Aquí aparece tu menú.</p>`; return; }
    const cats = [...new Set(ps.map((p) => p.cat))];
    let html = cats.map((c) => `<h4>${esc(c)}</h4><ul>${ps.filter((p) => p.cat === c).map((p) => `<li>
        <span class="imp-dib">${dibujo({ ...p, tipo: "auto", color: COLORES[(p.nombre.length) % COLORES.length] }, "imp-svg")}</span>
        <span><b>${esc(p.nombre)}</b>${p.desc ? `<small>${esc(p.desc)}</small>` : ""}${p.opciones.length ? `<small class="imp-tam">${p.opciones[0].valores.map((v) => `${esc(v.n)} ${dinero(p.precio + v.p)}`).join(" · ")}</small>` : ""}</span>
        <span class="imp-precio">${p.opciones.length ? "desde " : ""}${dinero(p.precio)}</span></li>`).join("")}</ul>`).join("");
    const extra = [];
    if (leido.whatsapp) extra.push(`WhatsApp ${leido.whatsapp.replace(/(\d{2})(\d{4})(\d{4})/, "$1 $2 $3")}`);
    if (leido.envio !== null) extra.push(leido.envio ? `Envío ${dinero(leido.envio)}` : "Envío gratis");
    if (leido.minimo !== null) extra.push(`Mínimo ${dinero(leido.minimo)}`);
    if (extra.length) html += `<p class="imp-extra">También encontré: ${esc(extra.join(" · "))}. Lo pongo en tus datos.</p>`;
    if (leido.sinPrecio.length) html += `<p class="imp-aviso">No encontré precio en: ${leido.sinPrecio.slice(0, 4).map((x) => `«${esc(x.slice(0, 50))}»`).join(", ")}${leido.sinPrecio.length > 4 ? "…" : ""}. Agrégalos a mano si son platillos.</p>`;
    if (!ps.length) html = `<p class="imp-aviso">Todavía no encuentro platillos. Escribe cada uno con su precio, por ejemplo «Pastor $18».</p>` + html;
    $("impPrev").innerHTML = html;
  }
  $("impAgregar").addEventListener("click", () => {
    if (!leido || !leido.platillos.length) return;
    const antes = structuredClone({ menu: borrador.menu, negocio: borrador.negocio });
    if ($("impReemplazar").checked && !$("impReemWrap").hidden) borrador.menu = [];
    for (const p of leido.platillos)
      borrador.menu.push({ id: nuevoId(p.nombre), cat: p.cat, nombre: p.nombre, desc: p.desc, precio: p.precio, tipo: "auto",
        color: COLORES[borrador.menu.length % COLORES.length], agotado: false, foto: "", opciones: p.opciones, dias: [] });
    const n = negocio();
    if (leido.whatsapp && !/^52\d{10}$/.test(n.whatsapp || "")) n.whatsapp = "52" + leido.whatsapp;
    if (leido.envio !== null) n.envio = leido.envio;
    if (leido.minimo !== null) n.minimo = leido.minimo;
    const cuantos = leido.platillos.length;
    $("impTexto").value = ""; $("impReemplazar").checked = false;
    abrirImportar(false);
    pintarTodo();
    marcar(true, `Agregaste ${cuantos} platillos. Revísalos y toca Guardar.`);
    avisoConBoton(`Agregaste ${cuantos} platillos`, "Deshacer", () => {
      borrador.menu = antes.menu; borrador.negocio = antes.negocio;
      pintarTodo();
      marcar(true, "Deshiciste el menú pegado.");
    }, 8000);
    irA("#platillos");
  });

  // Buscar platillos en la lista
  function filtrarPlatillos() {
    const q = $("buscaPlato").value.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    let alguno = false;
    for (const cat of $("platillos").querySelectorAll(".acat")) {
      let enCat = 0;
      for (const fila of cat.querySelectorAll(".arow")) {
        const nombre = (fila.querySelector('[data-f="nombre"]')?.value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        const ve = !q || nombre.includes(q);
        fila.hidden = !ve;
        if (ve) enCat++;
      }
      cat.hidden = !enCat;
      if (enCat) alguno = true;
    }
    $("buscaVacio").hidden = !q || alguno;
  }
  $("buscaPlato").addEventListener("input", filtrarPlatillos);

  vigilarConexion();

  function pintarTodo() {
    $("panelTitle").textContent = negocio().nombre || "Mi negocio";
    pintarEstado(); pintarHorario(); pintarDatos(); pintarApariencia(); pintarMenu(); pintarQR(); pintarHoy(); pintarPasos();
  }

  // =================================================================
  //  ABIERTO Y HORARIO
  // =================================================================
  const AYUDA = {
    auto: "El menú abre y cierra solo, con el horario de abajo.",
    abierto: "Abierto aunque esté fuera de tu horario. Cámbialo a \"Según mi horario\" cuando quieras.",
    cerrado: "Nadie puede enviar pedidos hasta que lo vuelvas a abrir. Úsalo si se te acabó todo o no vas a trabajar.",
  };

  function pintarEstado() {
    const st = estadoHorario(negocio());
    $("estadoTxt").textContent = st.texto;
    $("estadoDot").classList.toggle("closed", !st.abierto);
    document.querySelector(`input[name="modo"][value="${negocio().modo}"]`).checked = true;
    $("modoAyuda").textContent = AYUDA[negocio().modo];
  }

  document.querySelectorAll('input[name="modo"]').forEach((r) =>
    r.addEventListener("change", () => { negocio().modo = r.value; pintarEstado(); marcar(true); }));

  function pintarHorario() {
    $("horas").innerHTML = [1, 2, 3, 4, 5, 6, 0].map((d) => {
      const h = negocio().horas[d], on = !!(h.abre && h.cierra);
      return `<div class="hrow${on ? "" : " off"}">
        <label class="switch green"><input type="checkbox" data-d="${d}" data-h="on" ${on ? "checked" : ""}>
          <span class="track"><span class="knob"></span></span> ${DIAS[d]}</label>
        <input type="time" data-d="${d}" data-h="abre" value="${esc(h.abre)}" ${on ? "" : "disabled"} aria-label="${DIAS[d]}: abre">
        <span class="a">a</span>
        <input type="time" data-d="${d}" data-h="cierra" value="${esc(h.cierra)}" ${on ? "" : "disabled"} aria-label="${DIAS[d]}: cierra">
      </div>`;
    }).join("");
  }

  $("horas").addEventListener("change", (e) => {
    const el = e.target, d = Number(el.dataset.d);
    if (!el.dataset.h) return;
    const h = negocio().horas[d];
    if (el.dataset.h === "on") {
      if (el.checked) { const u = ultimas[d] || { abre: "09:00", cierra: "18:00" }; h.abre = u.abre; h.cierra = u.cierra; }
      else { ultimas[d] = { abre: h.abre, cierra: h.cierra }; h.abre = ""; h.cierra = ""; }
      pintarHorario();
    } else {
      h[el.dataset.h] = el.value;
    }
    pintarEstado();
    marcar(true);
  });

  $("copiarLunes").addEventListener("click", () => {
    const l = negocio().horas[1];
    for (const d of [2, 3, 4, 5, 6, 0]) negocio().horas[d] = { ...l };
    pintarHorario(); pintarEstado();
    marcar(true, "Copiaste el horario del lunes a toda la semana.");
  });

  // =================================================================
  //  DATOS DEL NEGOCIO
  // =================================================================
  // Mensaje debajo del WhatsApp: ¿está bien escrito?
  function pintarWa(w) {
    const h = $("waHint");
    if (!w) { h.textContent = "Escribe tus 10 dígitos."; h.className = "hint"; return; }
    if (/^52\d{10}$/.test(w)) { h.textContent = "✓ Los pedidos llegarán al " + w.slice(2).replace(/(\d{2})(\d{4})(\d{4})/, "$1 $2 $3"); h.className = "hint ok"; return; }
    const d = w.length > 10 && w.startsWith("52") ? w.slice(2) : w;
    const faltan = 10 - d.length;
    h.textContent = faltan > 0 ? `Faltan ${faltan} dígito${faltan === 1 ? "" : "s"}.` : "Sobran dígitos: escribe solo tus 10 números.";
    h.className = "hint mal";
  }
  const CAMPOS = ["nombre", "descripcion", "envio", "minimo", "tiempo", "whatsapp", "tipoComida", "zona"];
  function pintarDatos() {
    for (const f of CAMPOS) $("n-" + f).value = negocio()[f] ?? "";
    const w = String(negocio().whatsapp || "");
    $("n-whatsapp").value = /^52\d{10}$/.test(w) ? w.slice(2).replace(/(\d{2})(\d{4})(\d{4})/, "$1 $2 $3") : w;
    pintarWa(w);
    $("publico").checked = !!negocio().publico;
    $("aceptaTarjeta").checked = !!negocio().tarjeta;
    $("aceptaTransferencia").checked = !!negocio().transferencia;
    $("haceDomicilio").checked = negocio().domicilio !== false;
    $("haceRecoger").checked = negocio().recoger !== false;
    resumenPagos();
    resumenEntrega();
  }
  function resumenEntrega() {
    const n = negocio(), dom = n.domicilio !== false, rec = n.recoger !== false;
    $("entregaResumen").textContent = "Tus clientes verán: " + (dom && rec ? "A domicilio o para recoger" : dom ? "SOLO A DOMICILIO" : "SOLO PARA RECOGER");
  }
  for (const [id, campo, otro] of [["haceDomicilio", "domicilio", "haceRecoger"], ["haceRecoger", "recoger", "haceDomicilio"]])
    $(id).addEventListener("change", (e) => {
      if (!e.target.checked && !$(otro).checked) { // no se pueden apagar las dos
        e.target.checked = true;
        marcar(hayCambios, "Necesitas al menos una forma de entrega: a domicilio o para recoger.");
        return;
      }
      negocio()[campo] = e.target.checked;
      resumenEntrega();
      marcar(true);
    });
  function resumenPagos() {
    const n = negocio();
    $("pagoResumen").textContent = "Tus clientes verán: " + (n.tarjeta && n.transferencia ? "Efectivo, tarjeta o transferencia"
      : n.tarjeta ? "Efectivo o tarjeta" : n.transferencia ? "Efectivo o transferencia" : "SOLO EFECTIVO");
  }
  for (const [id, campo] of [["aceptaTarjeta", "tarjeta"], ["aceptaTransferencia", "transferencia"]])
    $(id).addEventListener("change", (e) => { negocio()[campo] = e.target.checked; marcarVisto("pagos"); resumenPagos(); marcar(true); });
  $("publico").addEventListener("change", (e) => {
    negocio().publico = e.target.checked;
    marcar(true, e.target.checked ? "Tu negocio aparecerá en el directorio al guardar." : "Tu negocio ya no aparecerá en el directorio al guardar.");
  });
  // Los campos del directorio también están fuera del formulario principal
  for (const f of ["tipoComida", "zona"]) $("n-" + f).addEventListener("input", (e) => { negocio()[f] = e.target.value; marcar(true); });

  $("negocioForm").addEventListener("input", (e) => {
    const campo = e.target.id.replace("n-", "");
    let valor = e.target.value;
    if (campo === "envio" || campo === "minimo") valor = valor === "" ? 0 : Number(valor);
    if (campo === "whatsapp") {
      const d = valor.replace(/\D/g, "");
      valor = d.length === 10 ? "52" + d : d.length === 12 && d.startsWith("52") ? d : d;
      pintarWa(valor);
    }
    negocio()[campo] = valor;
    if (campo === "nombre" || campo === "descripcion") {
      $("panelTitle").textContent = negocio().nombre || "Mi negocio";
      pintarVistaPrevia(); pintarQR();
    }
    marcar(true);
  });

  // =================================================================
  //  APARIENCIA
  // =================================================================
  // Botones de estilos: cada uno se ve con sus colores y su letra
  for (const e of ESTILOS) cargarFuente(e.fuente);
  $("presets").innerHTML = ESTILOS.map((s, i) => `
    <button class="preset" type="button" data-estilo="${i}"
      style="--p-band:${s.principal};--p-ink:${tintaSobre(s.principal)};--p-acc:${s.acento};--p-bg:${s.fondo};--p-font:'${FUENTES[s.fuente].familia}'">
      <span class="preset-band">${esc(s.nombre)}</span>
      <span class="preset-body"><i></i><b></b></span>
    </button>`).join("");

  $("presets").addEventListener("click", (e) => {
    const b = e.target.closest("[data-estilo]");
    if (!b) return;
    const { nombre, ...estilo } = ESTILOS[Number(b.dataset.estilo)];
    Object.assign(marca(), estilo);
    pintarApariencia();
    marcar(true, `Estilo "${nombre}" aplicado. No olvides guardar.`);
  });

  // Letra de los títulos
  for (const k of Object.keys(FUENTES)) cargarFuente(k);
  $("fuentes").innerHTML = Object.entries(FUENTES).map(([k, f]) => `
    <button class="fuente-btn" type="button" data-elige="${k}" style="font-family:'${f.familia}',sans-serif">${esc(f.nombre)}</button>`).join("");
  $("fuentes").addEventListener("click", (e) => {
    const b = e.target.closest("[data-elige]");
    if (!b) return;
    marca().fuente = b.dataset.elige;
    pintarApariencia();
    marcar(true);
  });

  for (const k of ["principal", "acento", "fondo"]) {
    $("c-" + k).addEventListener("input", (e) => {
      marca()[k] = e.target.value;
      marca().porDefecto = false;
      pintarApariencia();
      marcar(true);
    });
  }

  function pintarApariencia() {
    const m = marca();
    for (const k of ["principal", "acento", "fondo"]) $("c-" + k).value = m[k];

    // Aviso si los precios no se van a leer bien sobre el fondo
    $("colorAviso").textContent = !m.porDefecto && contraste(m.acento, m.fondo) < 3
      ? "Ojo: el color de precios y botones se lee poco sobre tu fondo. Prueba uno más oscuro o más claro."
      : "";

    const logo = imgSegura(m.logo);
    $("logoPrev").hidden = !logo; if (logo) $("logoPrev").src = logo;
    $("logoQuitar").hidden = !logo;
    $("logoBtn").textContent = logo ? "Cambiar logo" : "Subir logo";

    const pat = imgSegura(m.patron);
    $("patPrev").hidden = !pat; $("patPrev").style.backgroundImage = pat ? `url("${pat}")` : "";
    $("patQuitar").hidden = !pat;
    $("patBtn").textContent = pat ? "Cambiar patrón" : "Subir patrón";
    $("patRangos").hidden = !pat;
    $("patTam").value = m.patronTam; $("patTamTxt").textContent = `(${m.patronTam} px)`;
    $("patOp").value = Math.round(m.patronOpacidad * 100); $("patOpTxt").textContent = `(${Math.round(m.patronOpacidad * 100)}%)`;
    $("tira").checked = !!m.tira;
    for (const b of $("fuentes").children) b.classList.toggle("on", b.dataset.elige === (m.fuente || "baloo"));

    pintarVistaPrevia();
  }

  function pintarVistaPrevia() {
    const m = marca();
    aplicarMarca($("preview"), m);
    const logo = imgSegura(m.logo);
    $("pvLogo").hidden = !logo; if (logo) $("pvLogo").src = logo;
    $("pvName").textContent = negocio().nombre || "Mi negocio";
    $("pvDesc").textContent = negocio().descripcion || "";
    const primeros = borrador.menu.filter((p) => !p.agotado).slice(0, 2);
    const cat = primeros[0]?.cat || "Menú";
    $("pvBody").innerHTML = `<span class="pv-cat">${esc(cat)}</span>` + primeros.map((p) => `
      <div class="pv-item">${miniatura(p)}<span><b>${esc(p.nombre)}</b><span class="price">${esc(precioDesde(p))}</span></span><span class="pv-add">Agregar</span></div>`).join("")
      + `<div class="pv-send">Enviar pedido por WhatsApp</div>`;
  }

  $("patTam").addEventListener("input", (e) => { marca().patronTam = Number(e.target.value); pintarApariencia(); marcar(true); });
  $("patOp").addEventListener("input", (e) => { marca().patronOpacidad = Number(e.target.value) / 100; pintarApariencia(); marcar(true); });
  $("tira").addEventListener("change", (e) => { marca().tira = e.target.checked; pintarVistaPrevia(); marcar(true); });

  // Subir imágenes (logo y patrón)
  $("logoBtn").addEventListener("click", () => $("fileLogo").click());
  $("patBtn").addEventListener("click", () => $("filePat").click());
  $("logoQuitar").addEventListener("click", () => { marca().logo = ""; pintarApariencia(); marcar(true); });
  $("patQuitar").addEventListener("click", () => { marca().patron = ""; pintarApariencia(); marcar(true); });

  async function leerImagen(input, max, formato, calidad) {
    const file = input.files[0];
    input.value = "";
    if (!file) return "";
    if (!file.type.startsWith("image/")) { marcar(hayCambios, "Ese archivo no es una imagen."); return ""; }
    try { return await comprimirImagen(file, max, formato, calidad); }
    catch (err) { marcar(hayCambios, err.message); return ""; }
  }

  $("fileLogo").addEventListener("change", async (e) => {
    const url = await leerImagen(e.target, 320, "image/png");
    if (!url) return;
    marca().logo = url; pintarApariencia(); marcar(true, "Logo listo. No olvides guardar.");
  });
  $("filePat").addEventListener("change", async (e) => {
    const url = await leerImagen(e.target, 260, "image/png");
    if (!url) return;
    marca().patron = url; pintarApariencia(); marcar(true, "Patrón listo. Ajusta el tamaño y qué tanto se ve.");
  });

  // =================================================================
  //  MENÚ
  // =================================================================
  function ordenarCategorias() {
    const usadas = [...new Set(borrador.menu.map((p) => p.cat))];
    const n = negocio();
    n.categorias = [...n.categorias.filter((c) => usadas.includes(c)), ...usadas.filter((c) => !n.categorias.includes(c))];
  }

  // Dibujos para cualquier negocio (el tamal solo aparece si el platillo ya lo usa)
  const tiposPara = (p) => (p.tipo === "tamal" ? [["tamal", "Tamal"], ...TIPOS_DIBUJO] : TIPOS_DIBUJO);
  // Opciones del dibujo en "Agregar platillo" (Automático primero)
  $("a-tipo").innerHTML = TIPOS_DIBUJO.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join("");

  // ¿Algún grupo de este platillo depende de lo que se elija en el grupo gi?
  const controla = (p, gi) => p.opciones.some((g) => g.tipo === "varias" && g.limite === "segun" && g.ref === gi);

  // "¿Cuántas puede elegir?" para los grupos de "Elige varias"
  function controlLimite(p, i, g, gi) {
    const previos = p.opciones.map((x, xi) => ({ x, xi })).filter(({ x, xi }) => xi < gi && x.tipo === "una");
    const actual = g.limite === "segun" ? `segun:${g.ref}` : g.limite || "libre";
    return `<div class="glim">
      <label class="field">¿Cuántas puede elegir?
        <select data-i="${i}" data-g="${gi}" data-of="limite">
          <option value="libre" ${actual === "libre" ? "selected" : ""}>Las que quiera</option>
          <option value="fijo" ${actual === "fijo" ? "selected" : ""}>Un número fijo</option>
          ${previos.map(({ x, xi }) => `<option value="segun:${xi}" ${actual === `segun:${xi}` ? "selected" : ""}>Depende de "${esc(x.nombre || "grupo " + (xi + 1))}"</option>`).join("")}
        </select>
      </label>
      ${g.limite === "fijo" ? `<label class="field">Cuántas <input type="number" min="1" step="1" inputmode="numeric" data-i="${i}" data-g="${gi}" data-of="cuantos" value="${Number(g.cuantos) || 1}"></label>` : ""}
      ${g.limite === "segun" ? `<p class="muted glim-ayuda">Escribe en "${esc(p.opciones[g.ref]?.nombre || "")}" cuántas deja elegir cada opción.</p>` : ""}
      ${!previos.length ? `<p class="muted glim-ayuda">Para que dependa de otro grupo, arriba de este agrega uno de "Elige una" (ej. 1, 2 o 3 ingredientes).</p>` : ""}
    </div>`;
  }

  function editorOpciones(p, i) {
    return `<details class="opts" data-id="${esc(p.id)}" ${abiertos.has(p.id) ? "open" : ""}>
      <summary>Opciones y extras${p.opciones.length ? ` (${p.opciones.length})` : ""}</summary>
      ${p.opciones.map((g, gi) => `
        <div class="ogroup">
          <div class="ghead">
            <label class="field">Nombre del grupo <input data-i="${i}" data-g="${gi}" data-of="nombre" value="${esc(g.nombre)}" placeholder="Ej. Tamaño"></label>
            <label class="field">El cliente
              <select data-i="${i}" data-g="${gi}" data-of="tipo">
                <option value="una" ${g.tipo === "una" ? "selected" : ""}>Elige una</option>
                <option value="varias" ${g.tipo === "varias" ? "selected" : ""}>Elige varias</option>
              </select>
            </label>
            <button class="del" type="button" data-act="delgrupo" data-i="${i}" data-g="${gi}">Quitar grupo</button>
          </div>
          ${g.tipo === "varias" ? controlLimite(p, i, g, gi) : ""}
          ${g.valores.map((v, vi) => `
            <div class="oval${controla(p, gi) ? " con-cant" : ""}">
              <label class="field">Opción <input data-i="${i}" data-g="${gi}" data-v="${vi}" data-of="n" value="${esc(v.n)}" placeholder="Ej. Grande"></label>
              <label class="field">Cuesta de más ($) <input type="number" min="0" step="1" inputmode="numeric" data-i="${i}" data-g="${gi}" data-v="${vi}" data-of="p" value="${Number(v.p) || 0}"></label>
              ${controla(p, gi) ? `<label class="field">Deja elegir <input type="number" min="0" step="1" inputmode="numeric" data-i="${i}" data-g="${gi}" data-v="${vi}" data-of="cant" value="${Number(v.cant) || 0}"></label>` : ""}
              <button class="del" type="button" data-act="delval" data-i="${i}" data-g="${gi}" data-v="${vi}" aria-label="Quitar opción">Quitar</button>
            </div>`).join("")}
          <button class="small-btn" type="button" data-act="addval" data-i="${i}" data-g="${gi}" style="justify-self:start">+ Agregar opción</button>
        </div>`).join("")}
      <button class="small-btn" type="button" data-act="addgrupo" data-i="${i}" style="margin-top:8px">+ Agregar grupo (tamaño, extras, salsa…)</button>
    </details>`;
  }

  function fila(p, i, primero, ultimo) {
    return `<div class="arow${p.agotado ? " sold" : ""}">
      <div class="afoto">
        ${miniatura(p, "athumb")}
        <div class="afoto-btns">
          <button class="small-btn" type="button" data-act="foto" data-i="${i}">${p.foto ? "Cambiar foto" : "Subir foto"}</button>
          ${p.foto ? `<button class="small-btn" type="button" data-act="sinfoto" data-i="${i}">Quitar</button>` : ""}
        </div>
      </div>
      <div class="acampos">
        <label class="field">Nombre <input data-i="${i}" data-f="nombre" value="${esc(p.nombre)}"></label>
        <label class="field">Precio ($) <input data-i="${i}" data-f="precio" type="number" min="0" step="1" inputmode="numeric" value="${Number.isFinite(p.precio) ? p.precio : ""}"></label>
        <label class="field desc">Descripción <input data-i="${i}" data-f="desc" value="${esc(p.desc)}"></label>
        <div class="dias">
          <span>Disponible:</span>
          ${[1, 2, 3, 4, 5, 6, 0].map((d) => `<button type="button" class="dia-btn${(p.dias || []).includes(d) ? " on" : ""}" data-act="dia" data-i="${i}" data-d="${d}" aria-pressed="${(p.dias || []).includes(d)}">${DIAS_CORTOS[d]}</button>`).join("")}
          <small>${esDelDia(p) ? esc(textoDias(p)) + " (promoción del día)" : "Todos los días"}</small>
        </div>
        ${p.foto ? "" : `<label class="field">Dibujo (si no hay foto)
          <select data-i="${i}" data-f="tipo">${tiposPara(p).map(([v, t]) => `<option value="${v}" ${p.tipo === v ? "selected" : ""}>${t}</option>`).join("")}</select>
        </label>`}
      </div>
      <div class="aacc">
        <label class="switch"><input data-i="${i}" data-f="agotado" type="checkbox" ${p.agotado ? "checked" : ""}>
          <span class="track"><span class="knob"></span></span> Agotado</label>
        <div class="mv">
          <button type="button" data-act="up" data-i="${i}" ${primero ? "disabled" : ""} aria-label="Subir ${esc(p.nombre)}">↑</button>
          <button type="button" data-act="down" data-i="${i}" ${ultimo ? "disabled" : ""} aria-label="Bajar ${esc(p.nombre)}">↓</button>
        </div>
        <button class="small-btn" type="button" data-act="dup" data-i="${i}">Duplicar</button>
        <button class="del" type="button" data-act="del" data-i="${i}">Eliminar</button>
      </div>
      ${editorOpciones(p, i)}
    </div>`;
  }

  function pintarMenu() {
    pintarMenuBase();
    filtrarPlatillos();
  }
  function pintarMenuBase() {
    ordenarCategorias();
    const cats = negocio().categorias;
    $("platillos").innerHTML = cats.length ? cats.map((c, ci) => {
      const deCat = borrador.menu.map((p, i) => ({ p, i })).filter((x) => x.p.cat === c);
      return `<div class="acat">
        <div class="acat-head">
          <label class="field">Categoría <input data-cat="${ci}" value="${esc(c)}"></label>
          <div class="mv">
            <button type="button" data-act="catup" data-c="${ci}" ${ci === 0 ? "disabled" : ""} aria-label="Subir categoría">↑</button>
            <button type="button" data-act="catdown" data-c="${ci}" ${ci === cats.length - 1 ? "disabled" : ""} aria-label="Bajar categoría">↓</button>
          </div>
        </div>
        ${deCat.map((x, k) => fila(x.p, x.i, k === 0, k === deCat.length - 1)).join("")}
      </div>`;
    }).join("") : `<p class="empty">Tu menú está vacío. Agrega tu primer platillo abajo.</p>`;
    $("catList").innerHTML = cats.map((c) => `<option value="${esc(c)}"></option>`).join("");
  }

  // Escribir en un campo (no redibujamos para no perder el cursor)
  $("platillos").addEventListener("input", (e) => {
    const el = e.target;
    const p = borrador.menu[Number(el.dataset.i)];
    if (!p) return;
    if (el.dataset.of) {               // un campo de opciones
      const g = p.opciones[Number(el.dataset.g)];
      const of = el.dataset.of;
      if (of === "nombre") g.nombre = el.value;
      else if (of === "tipo") { g.tipo = el.value; pintarMenu(); }
      else if (of === "limite") {
        if (el.value.startsWith("segun:")) { g.limite = "segun"; g.ref = Number(el.value.split(":")[1]); }
        else { g.limite = el.value; delete g.ref; if (g.limite === "fijo" && !g.cuantos) g.cuantos = 1; }
        // las opciones del grupo que controla empiezan dejando elegir 1, 2, 3…
        if (g.limite === "segun") p.opciones[g.ref].valores.forEach((v, k) => { if (v.cant === undefined) v.cant = k + 1; });
        pintarMenu();
      }
      else if (of === "cuantos") g.cuantos = Math.max(1, Number(el.value) || 1);
      else g.valores[Number(el.dataset.v)][of] = of === "p" || of === "cant" ? (Number(el.value) || 0) : el.value;
    } else if (el.dataset.f === "agotado") {
      p.agotado = el.checked;
      el.closest(".arow").classList.toggle("sold", el.checked);
    } else if (el.dataset.f === "precio") {
      p.precio = el.value === "" ? NaN : Number(el.value);
    } else if (el.dataset.f) {
      p[el.dataset.f] = el.value;
      // Si el dibujo es automático, cambia en vivo mientras escribes el nombre
      if (el.dataset.f === "nombre" && !p.foto && (!p.tipo || p.tipo === "auto")) {
        const fila = el.closest(".arow"), vieja = fila && fila.querySelector(".athumb");
        if (vieja) vieja.outerHTML = miniatura(p, "athumb");
      }
      if (el.dataset.f === "tipo") { pintarMenu(); }
    } else return;
    marcar(true);
  });

  // Cambiar el nombre de una categoría (al salir del campo)
  $("platillos").addEventListener("change", (e) => {
    const el = e.target;
    if (el.dataset.cat === undefined) return;
    const viejo = negocio().categorias[Number(el.dataset.cat)];
    const nuevo = el.value.trim();
    if (!nuevo || nuevo === viejo) { el.value = viejo; return; }
    for (const p of borrador.menu) if (p.cat === viejo) p.cat = nuevo;
    negocio().categorias[Number(el.dataset.cat)] = nuevo;
    negocio().categorias = [...new Set(negocio().categorias)];
    pintarMenu();
    marcar(true, `La categoría ahora se llama "${nuevo}".`);
  });

  // Recordar qué "Opciones" están abiertas
  $("platillos").addEventListener("toggle", (e) => {
    const d = e.target;
    if (!d.matches || !d.matches("details.opts")) return;
    if (d.open) abiertos.add(d.dataset.id); else abiertos.delete(d.dataset.id);
  }, true);

  // Botones del menú
  $("platillos").addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const i = Number(b.dataset.i), p = borrador.menu[i], act = b.dataset.act;
    let mensaje;

    if (act === "foto") { fotoPara = i; $("fileFoto").click(); return; }

    if (act === "dia") {
      const d = Number(b.dataset.d);
      p.dias = p.dias || [];
      p.dias = p.dias.includes(d) ? p.dias.filter((x) => x !== d) : [...p.dias, d];
      if (p.dias.length === 7) p.dias = []; // los 7 días = todos los días
      mensaje = esDelDia(p) ? `"${p.nombre}": ${textoDias(p).toLowerCase()}.` : `"${p.nombre}" aparece todos los días.`;
    }
    if (act === "sinfoto") { p.foto = ""; mensaje = "Quitaste la foto."; }

    if (act === "up" || act === "down") {
      // Buscar el platillo vecino de la misma categoría y cambiarlos de lugar
      const mismos = borrador.menu.map((x, k) => k).filter((k) => borrador.menu[k].cat === p.cat);
      const pos = mismos.indexOf(i), otro = mismos[act === "up" ? pos - 1 : pos + 1];
      if (otro === undefined) return;
      [borrador.menu[i], borrador.menu[otro]] = [borrador.menu[otro], borrador.menu[i]];
    }

    if (act === "catup" || act === "catdown") {
      const cats = negocio().categorias, c = Number(b.dataset.c), o = act === "catup" ? c - 1 : c + 1;
      if (o < 0 || o >= cats.length) return;
      [cats[c], cats[o]] = [cats[o], cats[c]];
    }

    if (act === "del") {
      const [quitado] = borrador.menu.splice(i, 1);
      mensaje = `Eliminaste "${p.nombre}".`;
      avisoConBoton(`Eliminaste "${p.nombre}"`, "Deshacer", () => {
        borrador.menu.splice(Math.min(i, borrador.menu.length), 0, quitado);
        pintarMenu(); pintarVistaPrevia();
        marcar(true, `Recuperaste "${quitado.nombre}".`);
      });
    }

    if (act === "addgrupo") {
      p.opciones.push({ nombre: "Tamaño", tipo: "una", valores: [{ n: "Chico", p: 0 }, { n: "Grande", p: 5 }] });
      abiertos.add(p.id);
      mensaje = "Agregaste un grupo de ejemplo. Cambia los nombres y precios.";
    }
    if (act === "delgrupo") {
      const gq = Number(b.dataset.g);
      const antes = structuredClone(p.opciones), platoId = p.id, nombreG = p.opciones[gq].nombre || "el grupo";
      p.opciones.splice(gq, 1);
      avisoConBoton(`Quitaste "${nombreG}"`, "Deshacer", () => {
        const x = borrador.menu.find((y) => y.id === platoId);
        if (!x) return;
        x.opciones = antes;
        pintarMenu(); pintarVistaPrevia();
        marcar(true, `Recuperaste "${nombreG}".`);
      });
      // arreglar los grupos que dependían de él (o de uno que se recorrió)
      for (const g of p.opciones) if (g.limite === "segun") {
        if (g.ref === gq) { g.limite = "libre"; delete g.ref; }
        else if (g.ref > gq) g.ref--;
      }
    }
    if (act === "addval") p.opciones[Number(b.dataset.g)].valores.push({ n: "", p: 0 });
    if (act === "delval") p.opciones[Number(b.dataset.g)].valores.splice(Number(b.dataset.v), 1);

    // Duplicar: copia todo (precio, opciones, extras, días, foto) y la pone justo debajo
    if (act === "dup") {
      const copia = structuredClone(p);
      copia.nombre = p.nombre + " (copia)";
      copia.id = nuevoId(copia.nombre);
      borrador.menu.splice(i + 1, 0, copia);
      if (abiertos.has(p.id)) abiertos.add(copia.id);
      mensaje = `Copiaste "${p.nombre}". Cámbiale el nombre a la copia y guarda.`;
    }

    pintarMenu();
    pintarVistaPrevia();
    marcar(true, mensaje);

    if (act === "dup") { // listo para escribir el nombre nuevo
      const campo = document.querySelector(`#platillos input[data-i="${i + 1}"][data-f="nombre"]`);
      if (campo) { campo.scrollIntoView({ block: "center", behavior: "smooth" }); campo.focus(); campo.select(); }
    }
  });

  // Foto de un platillo
  $("fileFoto").addEventListener("change", async (e) => {
    const url = await leerImagen(e.target, 720, "image/jpeg", 0.72);
    if (!url || fotoPara === null) return;
    borrador.menu[fotoPara].foto = url;
    fotoPara = null;
    pintarMenu(); pintarVistaPrevia();
    marcar(true, "Foto lista. No olvides guardar.");
  });

  // Agregar platillo
  $("addForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const cat = $("a-cat").value.trim();
    const nombre = $("a-nombre").value.trim();
    const precio = Number($("a-precio").value);
    if (!cat) return ($("addErr").textContent = "Escribe la categoría (por ejemplo, Tamales).");
    if (!nombre) return ($("addErr").textContent = "Escribe el nombre del platillo.");
    if ($("a-precio").value === "" || !Number.isFinite(precio) || precio < 0)
      return ($("addErr").textContent = "Escribe un precio válido.");

    const id = nuevoId(nombre);
    borrador.menu.push({
      id, cat, nombre, desc: $("a-desc").value.trim(), precio,
      tipo: $("a-tipo").value, color: COLORES[borrador.menu.length % COLORES.length],
      agotado: false, foto: "", opciones: [], dias: [],
    });
    $("addErr").textContent = "";
    for (const f of ["a-nombre", "a-desc", "a-precio"]) $(f).value = ""; // la categoría se queda
    pintarMenu();
    marcar(true, `Agregaste "${nombre}". Puedes subirle foto arriba. No olvides guardar.`);
    $("a-nombre").focus();
  });

  // =================================================================
  //  CÓDIGO QR
  // =================================================================
  const enlaceMenu = () => enlaceDelMenu();

  function pintarQR() {
    $("qrName").textContent = negocio().nombre || "Mi negocio";
    const url = enlaceMenu();
    $("qrLink").textContent = url;
    $("qrLink").href = url;
    if (qrHecho) return;
    if (window.QRCode) {
      $("qr").innerHTML = "";
      new QRCode($("qr"), { text: url, width: 200, height: 200, colorDark: "#000000", colorLight: "#ffffff", correctLevel: QRCode.CorrectLevel.M });
      qrHecho = true;
    } else {
      $("qr").textContent = "No se pudo cargar el generador de QR. Revisa tu internet.";
    }
  }

  for (const id of ["qrCopy", "qrPrint"]) $(id).addEventListener("click", () => { marcarVisto("compartir"); pintarPasos(); });
  $("qrCopy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(enlaceMenu()); $("qrMsg").textContent = "Enlace copiado."; }
    catch (e) { $("qrMsg").textContent = "No se pudo copiar. Selecciona el enlace y cópialo a mano."; }
  });
  $("qrPrint").addEventListener("click", () => {
    try { window.print(); $("qrMsg").textContent = ""; }
    catch (e) { $("qrMsg").textContent = "Este navegador no deja imprimir desde aquí."; }
  });

  // =================================================================
  //  GUARDAR / DESCARTAR
  // =================================================================
  function revisar() {
    const n = negocio();
    if (!String(n.nombre).trim()) return "El negocio necesita un nombre.";
    if (n.whatsapp && !/^52\d{10}$/.test(n.whatsapp)) return "Tu WhatsApp debe tener 10 dígitos, por ejemplo 33 1234 5678.";
    if (!Number.isFinite(n.envio) || n.envio < 0) return "El costo de envío no es válido.";
    if (!Number.isFinite(n.minimo) || n.minimo < 0) return "El pedido mínimo no es válido.";
    if (n.modo === "auto" && !n.horas.some((h) => h.abre && h.cierra)) return "Tu horario no tiene ningún día abierto.";
    for (const p of borrador.menu) {
      if (!String(p.nombre).trim()) return "Hay un platillo sin nombre.";
      if (!Number.isFinite(p.precio) || p.precio < 0) return `"${p.nombre}" no tiene un precio válido.`;
      for (const g of p.opciones) {
        if (!String(g.nombre).trim()) return `"${p.nombre}" tiene un grupo de opciones sin nombre.`;
        if (!g.valores.length) return `El grupo "${g.nombre}" de "${p.nombre}" no tiene opciones.`;
        if (g.valores.some((v) => !String(v.n).trim())) return `"${p.nombre}" tiene una opción sin nombre.`;
        if (g.limite === "segun" && !(p.opciones[g.ref] && p.opciones[g.ref].tipo === "una"))
          return `En "${p.nombre}", el grupo "${g.nombre}" depende de un grupo que ya no es de "Elige una".`;
      }
    }
    return "";
  }

  $("save").addEventListener("click", async () => {
    const problema = revisar();
    if (problema) return marcar(true, problema);
    $("save").disabled = true;
    $("saveMsg").textContent = "Guardando…";
    const ok = await guardarDatos(borrador);
    if (!ok) return marcar(true, ultimoErrorDatos || "No se pudo guardar. Intenta otra vez.");
    guardado = structuredClone(borrador);
    marcar(false, MODO_DEMO ? "Guardado. Tu menú ya está actualizado." : "Guardado. Tus clientes ya ven los cambios.");
  });

  $("discard").addEventListener("click", () => {
    borrador = structuredClone(guardado);
    pintarTodo();
    marcar(false, "Cambios descartados.");
  });

  $("reset").addEventListener("click", async () => {
    await borrarDatos();
    await arrancarPanel();
    marcar(false, "Listo: volviste al menú de ejemplo.");
  });

  // Que el estado "abierto/cerrado" se actualice solo con la hora
  setInterval(() => { if (borrador) pintarEstado(); }, 60000);

  window.addEventListener("beforeunload", (e) => {
    if (hayCambios) { e.preventDefault(); e.returnValue = ""; }
  });

  mostrar();
})();
