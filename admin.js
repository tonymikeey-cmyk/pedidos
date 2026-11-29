// =====================================================================
//  admin.js — EL PANEL DEL DUEÑO
//  Idea clave: trabajamos sobre un "borrador" (una copia de los datos).
//  Nada llega a los clientes hasta que el dueño toca "Guardar cambios".
// =====================================================================
(async () => {
  const $ = (id) => document.getElementById(id);

  const COLORES = ["#6f9e34", "#b8321e", "#e8839f", "#f2c230", "#5a2a1a", "#4f7a2a"];
  // Cada estilo cambia colores Y la letra de los títulos, para que se sientan distintos
  const ESTILOS = [
    { nombre: "Maíz",       porDefecto: true,  principal: "#cdb26c", acento: "#8f3f2b", fondo: "#e8e2d7", fuente: "baloo",    tira: true },
    { nombre: "Taquería",   porDefecto: false, principal: "#1b4332", acento: "#d62828", fondo: "#f1ede4", fuente: "bebas",    tira: false },
    { nombre: "Mariscos",   porDefecto: false, principal: "#0b3c5d", acento: "#d9480f", fondo: "#e9eef0", fuente: "poppins",  tira: false },
    { nombre: "Pastelería", porDefecto: false, principal: "#f9d5dd", acento: "#9d174d", fondo: "#f3eaec", fuente: "pacifico", tira: false },
    { nombre: "Cafetería",  porDefecto: false, principal: "#2c1810", acento: "#9c5f2a", fondo: "#ece4d9", fuente: "playfair", tira: false },
    { nombre: "Noche",      porDefecto: false, principal: "#111111", acento: "#ffc53d", fondo: "#18181b", fuente: "bebas",    tira: false },
    { nombre: "Huerta",     porDefecto: false, principal: "#d6e2cf", acento: "#2f6b3a", fondo: "#eef0ea", fuente: "poppins",  tira: false },
    { nombre: "Sencillo",   porDefecto: false, principal: "#f4f3f0", acento: "#111111", fondo: "#e6e5e1", fuente: "poppins",  tira: false },
  ];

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
    for (const id of ["login", "crear", "panel"]) $(id).hidden = id !== cual;
  }

  async function mostrar() {
    if (!(await estaDentro())) { pantalla("login"); $("correo").focus(); return; }
    const slug = await miNegocio();
    if (!slug) { pantalla("crear"); $("crearNombre").focus(); return; }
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
    const correo = $("correo").value.trim();
    if (!correo) { $("loginErr").textContent = "Escribe tu correo arriba y vuelve a tocar \"Olvidé mi contraseña\"."; return; }
    const r = await recuperarClave(correo);
    $("loginErr").textContent = r.ok ? `Te mandamos un correo a ${correo} para cambiar tu contraseña.` : r.error;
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
    pintarTodo();
    marcar(false);
  }

  function marcarSinCambios() { hayCambios = false; }

  function marcar(cambio, mensaje) {
    hayCambios = cambio;
    $("saveBar").classList.toggle("dirty", cambio);
    $("saveMsg").textContent = mensaje || (cambio ? "Tienes cambios sin guardar" : "Todo guardado");
    $("save").disabled = !cambio;
    $("discard").disabled = !cambio;
    $("espacio").textContent = (JSON.stringify(borrador).length / 1e6).toFixed(2) + " MB";
  }

  function pintarTodo() {
    $("panelTitle").textContent = negocio().nombre || "Mi negocio";
    pintarEstado(); pintarHorario(); pintarDatos(); pintarApariencia(); pintarMenu(); pintarQR();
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
  const CAMPOS = ["nombre", "descripcion", "envio", "minimo", "tiempo", "whatsapp", "tipoComida", "zona"];
  function pintarDatos() {
    for (const f of CAMPOS) $("n-" + f).value = negocio()[f] ?? "";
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
    $(id).addEventListener("change", (e) => { negocio()[campo] = e.target.checked; resumenPagos(); marcar(true); });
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
    if (campo === "whatsapp") { valor = valor.replace(/\D/g, ""); e.target.value = valor; }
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
      borrador.menu.splice(i, 1);
      mensaje = `Eliminaste "${p.nombre}". Toca Descartar si fue un error.`;
    }

    if (act === "addgrupo") {
      p.opciones.push({ nombre: "Tamaño", tipo: "una", valores: [{ n: "Chico", p: 0 }, { n: "Grande", p: 5 }] });
      abiertos.add(p.id);
      mensaje = "Agregaste un grupo de ejemplo. Cambia los nombres y precios.";
    }
    if (act === "delgrupo") {
      const gq = Number(b.dataset.g);
      p.opciones.splice(gq, 1);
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
    if (n.whatsapp && n.whatsapp.length !== 12) return "El WhatsApp debe tener 12 dígitos: 52 y luego 10 números.";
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
