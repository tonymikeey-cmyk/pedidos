// =====================================================================
//  control.js — PANEL DE CONTROL (solo administradores)
//
//  La seguridad NO depende de esta página: aunque alguien la abra,
//  Firebase (firestore.rules) solo deja leer cobros/pagos y pausar
//  negocios a las cuentas que estén en la colección "admins".
//
//  Cómo se calcula el cobro de cada negocio:
//    - cuota: lo que paga al mes
//    - primerPago: la fecha del primer cobro; después, cada mes el mismo día
//    - gracia: días extra después de la fecha de pago
//    - Si se pasa de la fecha + gracia sin pagar, el menú se apaga solo
//      (se guarda "activoHasta" en el negocio y el menú lo revisa).
// =====================================================================
(async () => {
  const $ = (id) => document.getElementById(id);
  const MINUTOS_INACTIVO = 20;

  let negocios = [];   // { slug, nombre, publico, pausado, vence, activoHasta }
  let cuentas = {};    // slug → { cuota, primerPago, gracia, autoPausa, contacto, nota }
  let pagos = [];      // { id, negocio, monto, fecha, metodo, nota }
  let reportes = [];
  let filtro = "todos", elegido = null;

  $("version").textContent = "Versión " + VERSION;

  // =================================================================
  //  ACCESO
  // =================================================================
  const pantalla = (cual) => { for (const id of ["login", "denegado", "panel"]) $(id).hidden = id !== cual; };

  async function iniciar() {
    if (!(await estaDentro())) { pantalla("login"); $("correo").focus(); return; }
    if (!(await esAdministrador())) { pantalla("denegado"); return; }
    pantalla("panel");
    await cargarTodo();
  }

  $("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("loginBtn").disabled = true;
    const r = await entrar($("correo").value.trim(), $("clave").value);
    $("loginBtn").disabled = false;
    $("clave").value = "";
    if (!r.ok) { $("loginErr").textContent = r.error; return; }
    $("loginErr").textContent = "";
    iniciar();
  });

  async function cerrar(mensaje) {
    await salir();
    negocios = []; cuentas = {}; pagos = []; reportes = []; elegido = null;
    $("lista").innerHTML = ""; $("detalle").innerHTML = ""; $("tiles").innerHTML = "";
    pantalla("login");
    $("loginErr").textContent = mensaje || "";
  }
  $("salir").addEventListener("click", () => cerrar());
  $("denegadoSalir").addEventListener("click", () => cerrar());
  $("recargar").addEventListener("click", () => cargarTodo().then(() => aviso("Actualizado")));

  // Cerrar sesión sola si nadie la usa
  let ultimoMovimiento = Date.now();
  for (const ev of ["pointerdown", "keydown", "scroll", "touchstart"])
    window.addEventListener(ev, () => { ultimoMovimiento = Date.now(); }, { passive: true });
  setInterval(() => {
    if (!$("panel").hidden && Date.now() - ultimoMovimiento > MINUTOS_INACTIVO * 60000)
      cerrar(`La sesión se cerró por seguridad después de ${MINUTOS_INACTIVO} minutos sin uso.`);
  }, 30000);

  // =================================================================
  //  DATOS
  // =================================================================
  async function cargarTodo() {
    try {
      const [sn, sc, sp] = await Promise.all([
        db.collection("negocios").get(), db.collection("cuentas").get(), db.collection("pagos").get(),
      ]);
      negocios = sn.docs.map((d) => {
        const x = d.data();
        return { slug: d.id, nombre: (x.negocio && x.negocio.nombre) || d.id, publico: !!(x.negocio && x.negocio.publico), ...estadoPago(x) };
      }).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
      cuentas = {};
      sc.forEach((d) => { cuentas[d.id] = d.data(); });
      pagos = sp.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
    } catch (e) {
      console.error(e);
      aviso(e.code === "permission-denied" ? "Sin permiso: revisa que tu cuenta esté en admins y que publicaste las reglas." : "No se pudo cargar. Revisa tu internet.");
      return;
    }
    // Que la fecha de pausa automática de cada negocio esté al día
    for (const n of negocios) await sincronizar(n.slug, true);
    pintar();
    cargarReportes();
  }

  // ---------- El cálculo del cobro ----------
  function estadoCuenta(slug) {
    const c = cuentas[slug];
    const n = negocios.find((x) => x.slug === slug);
    const ps = pagos.filter((p) => p.negocio === slug);
    const pagado = ps.reduce((s, p) => s + (Number(p.monto) || 0), 0);
    if (!c || !(Number(c.cuota) > 0) || !fechaValida(c.primerPago))
      return { sinConfig: true, pagado, ps, estado: n && n.pausado ? "pausado" : "sin" };

    const hoy = hoyISO(), cuota = Number(c.cuota), gracia = Math.max(0, Number(c.gracia) || 0);
    let cargos = 0;                                   // cuántas mensualidades ya tocaba pagar
    while (cargos < 600 && sumarMeses(c.primerPago, cargos) <= hoy) cargos++;
    const debido = cargos * cuota;
    const saldo = debido - pagado;                    // > 0 debe, < 0 a favor
    const cubiertos = Math.floor(pagado / cuota);     // meses pagados completos
    const resto = pagado - cubiertos * cuota;         // abono parcial hacia el siguiente
    const vence = sumarMeses(c.primerPago, cubiertos);
    const activoHasta = c.autoPausa === false ? "" : sumarDias(vence, gracia);
    const dias = diasEntre(hoy, vence);               // > 0 faltan días, < 0 ya venció

    let estado = "corriente";
    if (n && n.pausado) estado = "pausado";
    else if (activoHasta && hoy > activoHasta) estado = "suspendido";
    else if (dias < 0) estado = "gracia";
    else if (dias <= 5) estado = "pronto";
    return { sinConfig: false, cuota, gracia, cargos, debido, pagado, saldo, cubiertos, resto, vence, activoHasta, dias, estado, ps };
  }

  const ESTADOS = {
    corriente:  ["Al corriente", "ok"],
    pronto:     ["Vence pronto", "warn"],
    gracia:     ["En días de gracia", "warn2"],
    suspendido: ["Suspendido por falta de pago", "bad"],
    pausado:    ["Pausado a mano", "bad"],
    sin:        ["Sin cobro configurado", "muted"],
  };
  const etiqueta = (e) => `<span class="badge-e ${ESTADOS[e][1]}">${ESTADOS[e][0]}</span>`;

  // Guarda en el negocio la fecha de vencimiento y la de pausa automática
  async function sincronizar(slug, silencioso) {
    const n = negocios.find((x) => x.slug === slug);
    if (!n) return;
    const e = estadoCuenta(slug);
    const quiere = e.sinConfig ? { vence: "", activoHasta: "" } : { vence: e.vence, activoHasta: e.activoHasta };
    if (n.vence === quiere.vence && n.activoHasta === quiere.activoHasta) return;
    try {
      await db.collection("negocios").doc(slug).set(quiere, { merge: true });
      Object.assign(n, quiere);
    } catch (err) {
      console.error(err);
      if (!silencioso) aviso("No se pudo actualizar la fecha de pausa del negocio.");
    }
  }

  // =================================================================
  //  PINTAR
  // =================================================================
  function pintar() { pintarTiles(); pintarLista(); pintarDetalle(); }

  function pintarTiles() {
    const est = negocios.map((n) => ({ n, e: estadoCuenta(n.slug) }));
    const cuenta = (...xs) => est.filter((x) => xs.includes(x.e.estado)).length;
    const mes = hoyISO().slice(0, 7);
    const cobradoMes = pagos.filter((p) => String(p.fecha).startsWith(mes)).reduce((s, p) => s + (Number(p.monto) || 0), 0);
    const porCobrar = est.reduce((s, x) => s + (!x.e.sinConfig && x.e.saldo > 0 ? x.e.saldo : 0), 0);
    const esperadoMes = est.reduce((s, x) => s + (!x.e.sinConfig && x.e.estado !== "pausado" ? x.e.cuota : 0), 0);
    const tiles = [
      ["Negocios", negocios.length, ""],
      ["Al corriente", cuenta("corriente", "pronto"), "ok"],
      ["Por vencer (5 días)", cuenta("pronto"), "warn"],
      ["Atrasados", cuenta("gracia", "suspendido"), "bad"],
      ["Pausados a mano", cuenta("pausado"), ""],
      ["Cobrado este mes", dinero(cobradoMes), "ok"],
      ["Por cobrar", dinero(porCobrar), porCobrar ? "bad" : ""],
      ["Ingreso mensual esperado", dinero(esperadoMes), ""],
    ];
    $("tiles").innerHTML = tiles.map(([t, v, c]) => `<div class="tile ${c}"><span>${esc(t)}</span><b>${esc(v)}</b></div>`).join("");
  }

  function pasaFiltro(e) {
    if (filtro === "atrasados") return e.estado === "gracia" || e.estado === "suspendido";
    if (filtro === "pronto") return e.estado === "pronto";
    if (filtro === "pausados") return e.estado === "pausado";
    if (filtro === "sin") return e.sinConfig;
    return true;
  }

  function pintarLista() {
    const q = $("buscar").value.trim().toLowerCase();
    const filas = negocios
      .map((n) => ({ n, e: estadoCuenta(n.slug) }))
      .filter(({ n, e }) => pasaFiltro(e) && (!q || (n.nombre + " " + n.slug).toLowerCase().includes(q)));
    $("lista").innerHTML = filas.length ? filas.map(({ n, e }) => {
      const ultimo = e.ps.length ? e.ps[e.ps.length - 1] : null;
      const saldoTxt = e.sinConfig ? "—" : e.saldo > 0 ? `Debe ${dinero(e.saldo)}` : e.saldo < 0 ? `A favor ${dinero(-e.saldo)}` : "Sin deuda";
      return `<button type="button" class="ctl-fila${elegido === n.slug ? " on" : ""}" data-slug="${esc(n.slug)}">
        <span class="nm">${esc(n.nombre)}</span>
        ${etiqueta(e.estado === "sin" && n.pausado ? "pausado" : e.estado)}
        <span class="ctl-datos">
          <span>${e.sinConfig ? "Sin cuota" : `${dinero(e.cuota)}/mes`}</span>
          <span>${e.sinConfig ? "" : `Vence ${fechaBonita(e.vence)}`}</span>
          <span class="${!e.sinConfig && e.saldo > 0 ? "rojo" : ""}">${saldoTxt}</span>
          <span>${ultimo ? `Último pago ${fechaBonita(ultimo.fecha)}` : "Sin pagos"}</span>
        </span>
      </button>`;
    }).join("") : `<p class="muted">No hay negocios con ese filtro.</p>`;
  }

  // Historial de pagos con lo que cubrió cada uno
  function historial(slug, e) {
    if (!e.ps.length) return `<p class="muted">Todavía no hay pagos registrados.</p>`;
    let acum = 0;
    const filas = e.ps.map((p) => {
      acum += Number(p.monto) || 0;
      let cobertura = "";
      if (!e.sinConfig) {
        const c = cuentas[slug];
        const cubre = sumarMeses(c.primerPago, Math.floor(acum / e.cuota));
        const resto = acum % e.cuota;
        let tocaba = 0; while (tocaba < 600 && sumarMeses(c.primerPago, tocaba) <= p.fecha) tocaba++;
        const debiaDespues = tocaba * e.cuota - acum;
        cobertura = `Cubre hasta ${fechaBonita(cubre)}${resto ? ` · abono parcial, faltan ${dinero(e.cuota - resto)}` : ""}
          <span class="${debiaDespues > 0 ? "rojo" : "verde"}">${debiaDespues > 0 ? `Aún debía ${dinero(debiaDespues)}` : "Quedó al corriente"}</span>`;
      }
      return `<tr>
        <td data-l="Fecha">${esc(fechaBonita(p.fecha))}</td>
        <td data-l="Monto" class="num">${esc(dinero(p.monto))}</td>
        <td data-l="Método">${esc(p.metodo || "")}${p.nota ? `<small>${esc(p.nota)}</small>` : ""}</td>
        <td data-l="Cobertura">${cobertura}</td>
        <td><button type="button" class="del" data-borrar-pago="${esc(p.id)}">Borrar</button></td>
      </tr>`;
    }).reverse().join("");
    return `<div class="scroll"><table class="ctl-tabla stack"><thead><tr><th>Fecha</th><th>Monto</th><th>Método</th><th>Cobertura</th><th></th></tr></thead><tbody>${filas}</tbody></table></div>`;
  }

  function pintarDetalle() {
    const n = negocios.find((x) => x.slug === elegido);
    if (!n) { $("detalle").innerHTML = `<p class="muted">Elige un negocio de la lista para ver sus pagos.</p>`; return; }
    const e = estadoCuenta(n.slug);
    const c = cuentas[n.slug] || {};
    const hoy = hoyISO();
    const menuUrl = new URL("index.html?n=" + encodeURIComponent(n.slug), location.href).href;

    const resumen = e.sinConfig ? `<p class="aviso">Configura la cuota y el primer pago (abajo) para empezar a llevar sus cobros.</p>` : `
      <div class="ctl-res">
        <div><span>Cuota</span><b>${dinero(e.cuota)}/mes</b></div>
        <div><span>Pagado en total</span><b>${dinero(e.pagado)}</b></div>
        <div><span>Le tocaba pagar a hoy</span><b>${dinero(e.debido)}</b></div>
        <div class="${e.saldo > 0 ? "rojo" : "verde"}"><span>Saldo</span><b>${e.saldo > 0 ? `Debe ${dinero(e.saldo)}` : e.saldo < 0 ? `A favor ${dinero(-e.saldo)}` : "Al corriente"}</b></div>
        <div><span>Próximo vencimiento</span><b>${fechaBonita(e.vence)}</b><small>${e.dias > 0 ? `en ${e.dias} día${e.dias === 1 ? "" : "s"}` : e.dias === 0 ? "hoy" : `hace ${-e.dias} día${e.dias === -1 ? "" : "s"}`}</small></div>
        <div><span>Se pausa solo el</span><b>${e.activoHasta ? fechaBonita(sumarDias(e.activoHasta, 1)) : "Nunca (pausa automática apagada)"}</b></div>
      </div>`;

    $("detalle").innerHTML = `
      <div class="card-head">
        <div><h2>${esc(n.nombre)}</h2><a class="muted" href="${esc(menuUrl)}" target="_blank" rel="noopener">Ver su menú ↗</a></div>
        ${etiqueta(e.estado === "sin" && n.pausado ? "pausado" : e.estado)}
      </div>
      ${c.contacto ? `<p class="muted">Contacto: ${esc(c.contacto)}</p>` : ""}
      ${resumen}

      <div class="ctl-pausa">
        <div>
          <strong>${suspendido(n) ? "Su menú está APAGADO" : "Su menú está visible"}</strong>
          <span class="muted">${n.pausado ? "Lo pausaste a mano." : suspendido(n) ? "Se apagó solo por falta de pago. Se prende al registrar el pago." : "Los clientes pueden pedir."}</span>
        </div>
        <button type="button" class="${n.pausado ? "primary" : "ghost"}" id="btnPausa">${n.pausado ? "Reactivar" : "Pausar a mano"}</button>
      </div>

      <h3>Registrar pago</h3>
      <form id="formPago" class="ctl-form" novalidate>
        <label class="field">Monto ($) <input id="pMonto" type="number" min="1" step="1" inputmode="numeric" value="${esc(e.sinConfig ? "" : e.cuota)}"></label>
        <label class="field">Fecha <input id="pFecha" type="date" value="${hoy}" max="${hoy}"></label>
        <label class="field">Método <select id="pMetodo"><option>Transferencia</option><option>Efectivo</option><option>Otro</option></select></label>
        <label class="field ctl-ancho">Nota (opcional) <input id="pNota" type="text" maxlength="200" placeholder="Ej. pagó diciembre, mandó comprobante"></label>
        <p class="err ctl-ancho" id="pErr" role="alert"></p>
        <button class="primary acc" type="submit" id="pBtn">Registrar pago</button>
      </form>

      <h3>Historial de pagos</h3>
      ${historial(n.slug, e)}

      <h3>Configurar cobro</h3>
      <form id="formCuenta" class="ctl-form" novalidate>
        <label class="field">Cuota mensual ($) <input id="cCuota" type="number" min="1" step="1" inputmode="numeric" value="${esc(c.cuota ?? SERVICIO.plan.mensual ?? "")}"></label>
        <label class="field">Primer pago <input id="cPrimer" type="date" value="${esc(c.primerPago || hoy)}"></label>
        <label class="field">Días de gracia <input id="cGracia" type="number" min="0" max="60" step="1" inputmode="numeric" value="${esc(c.gracia ?? SERVICIO.plan.diasDeGracia ?? 5)}"></label>
        <label class="switch ctl-ancho"><input type="checkbox" id="cAuto" ${c.autoPausa === false ? "" : "checked"}><span class="track"><span class="knob"></span></span> Pausar su menú solo si se pasa de los días de gracia</label>
        <label class="field ctl-ancho">Contacto del dueño <input id="cContacto" type="text" maxlength="120" value="${esc(c.contacto || "")}" placeholder="Ej. Sra. María · 33 1234 5678"></label>
        <label class="field ctl-ancho">Notas <input id="cNota" type="text" maxlength="300" value="${esc(c.nota || "")}" placeholder="Ej. primer mes gratis"></label>
        <p class="err ctl-ancho" id="cErr" role="alert"></p>
        <button class="primary" type="submit">Guardar cobro</button>
      </form>`;
  }

  // =================================================================
  //  ACCIONES
  // =================================================================
  $("filtros").addEventListener("click", (e) => {
    const b = e.target.closest("[data-f]");
    if (!b) return;
    filtro = b.dataset.f;
    for (const x of $("filtros").children) x.classList.toggle("on", x === b);
    pintarLista();
  });
  $("buscar").addEventListener("input", pintarLista);
  $("lista").addEventListener("click", (e) => {
    const b = e.target.closest("[data-slug]");
    if (!b) return;
    elegido = b.dataset.slug;
    pintarLista(); pintarDetalle();
    if (innerWidth < 1000) $("detalle").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  // Borrar algo pide tocar dos veces
  const confirmar = new Map();
  function dobleToque(boton, clave) {
    if (confirmar.get(clave) > Date.now()) { confirmar.delete(clave); return true; }
    confirmar.set(clave, Date.now() + 4000);
    boton.textContent = "¿Seguro? Toca otra vez";
    setTimeout(() => { if (boton.isConnected) boton.textContent = boton.dataset.texto || "Borrar"; }, 4000);
    return false;
  }

  $("detalle").addEventListener("click", async (e) => {
    const n = negocios.find((x) => x.slug === elegido);
    if (!n) return;

    if (e.target.id === "btnPausa") {
      const nuevo = !n.pausado;
      try {
        await db.collection("negocios").doc(n.slug).set({ pausado: nuevo }, { merge: true });
        n.pausado = nuevo;
        pintar();
        aviso(nuevo ? `${n.nombre}: menú pausado` : `${n.nombre}: menú reactivado`);
      } catch (err) { console.error(err); aviso("No se pudo cambiar. Revisa las reglas y tu acceso."); }
    }

    const borrar = e.target.closest("[data-borrar-pago]");
    if (borrar) {
      if (!dobleToque(borrar, "pago-" + borrar.dataset.borrarPago)) return;
      try {
        await db.collection("pagos").doc(borrar.dataset.borrarPago).delete();
        pagos = pagos.filter((p) => p.id !== borrar.dataset.borrarPago);
        await sincronizar(n.slug);
        pintar();
        aviso("Pago borrado");
      } catch (err) { console.error(err); aviso("No se pudo borrar el pago."); }
    }
  });

  $("detalle").addEventListener("submit", async (e) => {
    e.preventDefault();
    const n = negocios.find((x) => x.slug === elegido);
    if (!n) return;

    if (e.target.id === "formPago") {
      const monto = Number($("pMonto").value), fecha = $("pFecha").value;
      if (!(monto > 0)) { $("pErr").textContent = "Escribe el monto."; return; }
      if (!fechaValida(fecha) || fecha > hoyISO()) { $("pErr").textContent = "La fecha no es válida (no puede ser futura)."; return; }
      $("pBtn").disabled = true;
      try {
        const pago = { negocio: n.slug, monto, fecha, metodo: $("pMetodo").value, nota: $("pNota").value.trim().slice(0, 200),
          registrado: firebase.firestore.FieldValue.serverTimestamp(), por: auth.currentUser.uid };
        const ref = await db.collection("pagos").add(pago);
        pagos.push({ id: ref && ref.id ? ref.id : "nuevo-" + Date.now(), ...pago });
        pagos.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
        await sincronizar(n.slug);
        pintar();
        const est = estadoCuenta(n.slug);
        aviso(est.sinConfig ? `Pago de ${dinero(monto)} registrado` : `Pago registrado. Cubre hasta ${fechaBonita(est.vence)}.`);
      } catch (err) {
        console.error(err);
        $("pErr").textContent = "No se pudo registrar. Revisa tu internet y tu acceso.";
        $("pBtn").disabled = false;
      }
    }

    if (e.target.id === "formCuenta") {
      const cuota = Number($("cCuota").value), primerPago = $("cPrimer").value, gracia = Number($("cGracia").value);
      if (!(cuota > 0)) { $("cErr").textContent = "La cuota debe ser mayor a 0."; return; }
      if (!fechaValida(primerPago)) { $("cErr").textContent = "Elige la fecha del primer pago."; return; }
      if (!(gracia >= 0 && gracia <= 60)) { $("cErr").textContent = "Los días de gracia van de 0 a 60."; return; }
      const cuenta = { cuota, primerPago, gracia, autoPausa: $("cAuto").checked,
        contacto: $("cContacto").value.trim().slice(0, 120), nota: $("cNota").value.trim().slice(0, 300) };
      try {
        await db.collection("cuentas").doc(n.slug).set(cuenta);
        cuentas[n.slug] = cuenta;
        await sincronizar(n.slug);
        pintar();
        aviso("Cobro guardado");
      } catch (err) { console.error(err); $("cErr").textContent = "No se pudo guardar. Revisa tu acceso."; }
    }
  });

  // =================================================================
  //  REPORTES DE ERRORES
  // =================================================================
  async function cargarReportes() {
    try {
      const snap = await db.collection("reportes").get();
      reportes = snap.docs.map((d) => {
        const x = d.data();
        const f = x.fecha && x.fecha.toDate ? x.fecha.toDate() : null;
        return { id: d.id, ...x, cuando: f };
      }).sort((a, b) => (b.cuando || 0) - (a.cuando || 0));
    } catch (e) { console.error(e); reportes = null; }
    pintarReportes();
  }

  function pintarReportes() {
    if (reportes === null) { $("reportes").innerHTML = `<p class="muted">No se pudieron cargar los reportes.</p>`; return; }
    $("reportes").innerHTML = reportes.length ? reportes.map((r) => `
      <div class="ctl-rep">
        <div class="card-head">
          <strong>${esc(r.negocio || "Sin negocio")} · ${esc(r.donde || "")}</strong>
          <span class="muted">${r.cuando ? esc(fechaBonita(aISO(r.cuando))) : ""}</span>
        </div>
        <p>${esc(r.texto)}</p>
        ${r.pasos ? `<p class="muted">Estaba haciendo: ${esc(r.pasos)}</p>` : ""}
        <p class="muted">${esc(r.correo || "")} · ${esc(r.pantalla || "")}</p>
        <button type="button" class="small-btn" data-resuelto="${esc(r.id)}" data-texto="Marcar como resuelto">Marcar como resuelto</button>
      </div>`).join("") : `<p class="muted">No hay reportes. Todo en orden.</p>`;
  }

  $("reportes").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-resuelto]");
    if (!b || !dobleToque(b, "rep-" + b.dataset.resuelto)) return;
    try {
      await db.collection("reportes").doc(b.dataset.resuelto).delete();
      reportes = reportes.filter((r) => r.id !== b.dataset.resuelto);
      pintarReportes();
      aviso("Reporte resuelto");
    } catch (err) { console.error(err); aviso("No se pudo borrar el reporte."); }
  });

  // ---------- Avisos ----------
  let reloj = null;
  function aviso(t) {
    $("toast").textContent = t;
    $("toast").classList.add("show");
    clearTimeout(reloj);
    reloj = setTimeout(() => $("toast").classList.remove("show"), 2600);
  }

  iniciar();
})();
