// =====================================================================
//  demo-prueba.js — "ARMA TU MENÚ EN VIVO" en la página demo
//  El visitante cambia nombre, estilo, fondo y precios, y el menú real
//  (index.html?ejemplo&prueba, dentro del celular) se actualiza al momento.
//  No se guarda nada: todo vive en esta pestaña.
// =====================================================================
{
  const $ = (id) => document.getElementById(id);
  const SEGUNDOS = 15, SCROLL = 0.33;   // la invitación sale tras 15 s y 1/3 de la página

  let datos = null;     // { negocio, menu } que estamos probando
  let listo = false;    // el menú dentro del celular ya puede recibir cambios
  let nuevos = 0;

  // ---------- Datos iniciales: el menú de ejemplo, con dibujos automáticos ----------
  function inicial() {
    const d = normalizar();
    d.negocio.nombre = "Tu negocio";
    d.negocio.descripcion = "Lo más rico de la colonia";
    d.negocio.modo = "abierto";
    for (const p of d.menu) { p.tipo = "auto"; p.agotado = false; }  // al renombrar, el dibujo cambia solo
    return d;
  }

  // ---------- Mandar los cambios al menú del celular ----------
  function enviar() {
    const w = $("pFrame").contentWindow;
    if (listo && w) w.postMessage({ tipo: "prueba", datos }, location.origin);
  }
  let reloj = null;
  const enviarPronto = () => { clearTimeout(reloj); reloj = setTimeout(enviar, 120); };

  window.addEventListener("message", (e) => {
    if (e.origin !== location.origin || !e.data || e.source !== $("pFrame").contentWindow) return;
    if (e.data.tipo === "prueba-lista") { listo = true; enviar(); }
  });

  // ---------- Controles ----------
  for (const e of ESTILOS_LISTOS) cargarFuente(e.fuente);
  $("pEstilos").innerHTML = ESTILOS_LISTOS.map((s, i) => `
    <button type="button" class="p-estilo" data-estilo="${i}"
      style="--p-band:${s.principal};--p-ink:${tintaSobre(s.principal)};--p-acc:${s.acento};--p-bg:${s.fondo};--p-font:'${FUENTES[s.fuente].familia}'">
      <b>${esc(s.nombre)}</b><i></i>
    </button>`).join("");

  $("pFondos").innerHTML = PATRONES_LISTOS.map((f, i) => `
    <button type="button" class="p-fondo" data-fondo="${i}">
      <span style="${f.patron ? `background-image:url(&quot;${esc(f.patron)}&quot;);background-size:${Math.round((f.tam || 24) / 2)}px` : ""}"></span>${esc(f.nombre)}
    </button>`).join("");

  function pintarPlatos() {
    let cat = "";
    $("pPlatos").innerHTML = datos.menu.map((p, i) => {
      const titulo = p.cat !== cat ? `<div class="p-cat">${esc(p.cat)}</div>` : "";
      cat = p.cat;
      return `${titulo}<div class="p-plato">
        <input data-i="${i}" data-c="nombre" value="${esc(p.nombre)}" maxlength="40" aria-label="Nombre del platillo">
        <label class="precio"><input data-i="${i}" data-c="precio" type="number" min="0" step="1" inputmode="numeric" value="${p.precio}" aria-label="Precio de ${esc(p.nombre)}"></label>
        <button type="button" class="p-quita" data-quita="${i}" aria-label="Quitar ${esc(p.nombre)}">✕</button>
      </div>`;
    }).join("");
  }

  function marcarElegidos() {
    const m = datos.negocio.marca;
    for (const b of $("pEstilos").children) {
      const s = ESTILOS_LISTOS[Number(b.dataset.estilo)];
      b.classList.toggle("on", s.principal === m.principal && s.fondo === m.fondo && s.acento === m.acento);
    }
    for (const b of $("pFondos").children) b.classList.toggle("on", PATRONES_LISTOS[Number(b.dataset.fondo)].patron === (m.patron || ""));
  }

  function pintarControles() {
    $("pNombre").value = datos.negocio.nombre;
    $("pDesc").value = datos.negocio.descripcion;
    pintarPlatos();
    marcarElegidos();
    actualizarLoQuiero();
  }

  function actualizarLoQuiero() {
    const nombre = datos.negocio.nombre.trim();
    const url = whatsappServicio(`Hola, probé el menú en tu página${nombre && nombre !== "Tu negocio" ? ` con mi negocio "${nombre}"` : ""} y me interesa para mi negocio.`);
    $("pLoQuiero").href = url || "#contacto";
    $("pLoQuiero").target = url ? "_blank" : "";
    $("pLoQuiero").rel = url ? "noopener" : "";
  }

  $("pNombre").addEventListener("input", (e) => { datos.negocio.nombre = e.target.value || " "; actualizarLoQuiero(); enviarPronto(); });
  $("pDesc").addEventListener("input", (e) => { datos.negocio.descripcion = e.target.value; enviarPronto(); });

  $("pEstilos").addEventListener("click", (e) => {
    const b = e.target.closest("[data-estilo]");
    if (!b) return;
    const { nombre, ...estilo } = ESTILOS_LISTOS[Number(b.dataset.estilo)];
    Object.assign(datos.negocio.marca, estilo);
    marcarElegidos(); enviar();
  });

  $("pFondos").addEventListener("click", (e) => {
    const b = e.target.closest("[data-fondo]");
    if (!b) return;
    const f = PATRONES_LISTOS[Number(b.dataset.fondo)];
    Object.assign(datos.negocio.marca, { patron: f.patron, patronTam: f.tam || 24, patronOpacidad: 0.12 });
    marcarElegidos(); enviar();
  });

  $("pPlatos").addEventListener("input", (e) => {
    const el = e.target, p = datos.menu[Number(el.dataset.i)];
    if (!p) return;
    if (el.dataset.c === "nombre") p.nombre = el.value || " ";
    if (el.dataset.c === "precio") p.precio = Math.max(0, Number(el.value) || 0);
    enviarPronto();
  });

  $("pPlatos").addEventListener("click", (e) => {
    const b = e.target.closest("[data-quita]");
    if (!b || datos.menu.length <= 1) return;   // que siempre quede al menos uno
    datos.menu.splice(Number(b.dataset.quita), 1);
    pintarPlatos(); enviar();
  });

  $("pAgregar").addEventListener("click", () => {
    nuevos++;
    const cat = datos.menu.length ? datos.menu[datos.menu.length - 1].cat : "Platillos";
    datos.menu.push({ id: "nuevo-" + nuevos, cat, nombre: "Nuevo platillo", desc: "", precio: 50, tipo: "auto", color: "#c0603a", opciones: [], dias: [] });
    pintarPlatos(); enviar();
    const campos = $("pPlatos").querySelectorAll('[data-c="nombre"]');
    const ultimo = campos[campos.length - 1];
    if (ultimo) { ultimo.focus(); ultimo.select(); }
  });

  $("pReset").addEventListener("click", () => { datos = inicial(); pintarControles(); enviar(); });

  // ---------- Abrir y cerrar el editor ----------
  function abrir() {
    cerrarInvitacion();
    if (!datos) datos = inicial();
    pintarControles();
    $("prueba").hidden = false;
    document.body.style.overflow = "hidden";
    if (!$("pFrame").getAttribute("src")) $("pFrame").src = "index.html?ejemplo&prueba";
    else enviar();
    setTimeout(() => { $("pNombre").focus(); $("pNombre").select(); }, 50);
  }
  function cerrar() {
    $("prueba").hidden = true;
    document.body.style.overflow = "";
  }
  $("pruebaCerrar").addEventListener("click", cerrar);
  $("pLoQuiero").addEventListener("click", () => { if ($("pLoQuiero").getAttribute("href") === "#contacto") cerrar(); });
  document.addEventListener("click", (e) => { if (e.target.closest("[data-probar]")) abrir(); });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!$("prueba").hidden) cerrar(); else cerrarInvitacion();
  });

  // ---------- La invitación: después de un rato y de bajar un poco ----------
  const inicio = Date.now();
  let invitado = false;
  try { invitado = sessionStorage.getItem("invitado-prueba") === "1"; } catch (e) {}

  function cerrarInvitacion() {
    $("invita").hidden = true;
    invitado = true;
    try { sessionStorage.setItem("invitado-prueba", "1"); } catch (e) {}
  }
  function revisarInvitacion() {
    if (invitado || !$("prueba").hidden) return;
    const alto = document.documentElement.scrollHeight - innerHeight;
    const bajado = alto > 0 ? scrollY / alto : 1;
    if (bajado >= SCROLL && Date.now() - inicio >= SEGUNDOS * 1000) {
      invitado = true;
      $("invita").hidden = false;
    }
  }
  addEventListener("scroll", revisarInvitacion, { passive: true });
  setInterval(revisarInvitacion, 2000);
  $("invitaSi").addEventListener("click", abrir);
  $("invitaNo").addEventListener("click", cerrarInvitacion);
  $("invitaX").addEventListener("click", cerrarInvitacion);
}
