// =====================================================================
//  ayuda.js — PÁGINA "PAGOS Y AYUDA" (para los dueños)
//  Todo lo que muestra sale de servicio.js.
// =====================================================================
(async () => {
  const $ = (id) => document.getElementById(id);
  const plan = SERVICIO.plan;

  // ---------- Plan y precio ----------
  $("servicioNombre").textContent = SERVICIO.nombre;
  if (Number.isFinite(plan.mensual)) {
    $("precioNum").innerHTML = `${esc(dinero(plan.mensual))}<small> al mes</small>`;
  } else {
    $("precioNum").innerHTML = `<small>El precio de tu plan te lo confirmo por WhatsApp.</small>`;
  }
  $("precioExtra").textContent = plan.instalacion === 0 ? "Sin costo de instalación."
    : Number.isFinite(plan.instalacion) ? `Instalación (una sola vez): ${dinero(plan.instalacion)}` : "";
  $("incluye").innerHTML = SERVICIO.incluye.map((t) => `<li>${esc(t)}</li>`).join("");

  // ---------- Cómo pagar ----------
  $("formas").innerHTML = plan.formas.map((f) => `<span>${esc(f)}</span>`).join("");
  $("datosPago").textContent = plan.datosPago || "Te mando los datos para pagar por WhatsApp.";

  // ---------- Cuándo pagar: una línea de tiempo ----------
  const d = plan.diaDePago, g = plan.diasDeGracia;
  $("linea").innerHTML = `
    <li><b>Día ${d}</b><span>Se paga el mes.</span></li>
    <li><b>Del ${d + 1} al ${d + g}</b><span>Días de gracia. Tu menú sigue funcionando normal.</span></li>
    <li class="alerta"><b>Día ${d + g + 1}</b><span>Si no ha llegado el pago, te aviso por WhatsApp y tu menú puede pausarse.</span></li>
    <li class="ok"><b>Al pagar</b><span>Tu menú se reactiva el mismo día.</span></li>`;
  $("politica").textContent = "Si un mes vas a pagar tarde, avísame antes y lo vemos sin problema.";

  // ---------- Saber de qué negocio es (si ya entró) ----------
  let negocio = "";
  let dentro = false;
  try {
    dentro = await estaDentro();
    if (dentro) negocio = await miNegocio();
  } catch (e) {}
  const deQuien = negocio ? ` (negocio: ${negocio})` : "";

  const pague = whatsappServicio(`Hola, ya hice el pago de mi menú${deQuien}. Te mando el comprobante.`);
  $("yaPague").hidden = !pague;
  if (pague) $("yaPague").href = pague;

  // ---------- Contacto ----------
  const hola = whatsappServicio(`Hola, tengo una pregunta sobre mi menú${deQuien}:`);
  $("contactoFila").innerHTML = hola
    ? `<a class="primary acc wa-btn" href="${esc(hola)}" target="_blank" rel="noopener">Escríbeme por WhatsApp</a>
       <span class="tel">${esc(numeroBonito(SERVICIO.whatsapp))}</span>
       ${SERVICIO.correo ? `<span class="tel">${esc(SERVICIO.correo)}</span>` : ""}`
    : `<p class="muted">El número de contacto todavía no está disponible.</p>`;

  // ---------- Reportar error ----------
  if (!dentro) $("rNota").textContent = "Para mandar el reporte desde aquí, primero entra a tu panel. También puedes mandarlo por WhatsApp.";
  $("rEnviar").disabled = !dentro;

  function textoReporte() {
    return `Reporte de error${deQuien}\nDónde: ${$("rDonde").value}\nQué pasó: ${$("rTexto").value.trim()}`
      + ($("rPasos").value.trim() ? `\nQué estaba haciendo: ${$("rPasos").value.trim()}` : "");
  }
  function actualizarWhats() {
    const url = $("rTexto").value.trim() ? whatsappServicio(textoReporte()) : "";
    $("rWhats").hidden = !url;
    if (url) $("rWhats").href = url;
  }
  $("reporteForm").addEventListener("input", () => { $("rMsg").textContent = ""; actualizarWhats(); });

  $("reporteForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const texto = $("rTexto").value.trim();
    if (!texto) { $("rMsg").className = "err"; $("rMsg").textContent = "Cuéntame qué pasó."; return; }
    $("rEnviar").disabled = true;
    $("rEnviar").textContent = "Enviando…";
    const r = await reportarError({ donde: $("rDonde").value, texto, pasos: $("rPasos").value.trim() });
    $("rEnviar").disabled = false;
    $("rEnviar").textContent = "Enviar reporte";
    if (!r.ok) { $("rMsg").className = "err"; $("rMsg").textContent = r.error; return; }
    $("rMsg").className = "ok-msg";
    $("rMsg").textContent = "¡Gracias! Ya me llegó tu reporte. Lo reviso pronto.";
    $("rTexto").value = ""; $("rPasos").value = "";
    actualizarWhats();
  });
})();
