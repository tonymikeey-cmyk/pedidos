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

  // =================================================================
  //  IDIOMA (solo este panel): español / inglés
  // =================================================================
  const TXT = {
    es: {
      titulo: "Panel de control", soloAdmins: "Acceso solo para administradores.", correo: "Correo", clave: "Contraseña",
      entrarGoogle: "Entrar con Google", porque2fa: "Solo con Google: así tu cuenta queda protegida con la verificación en 2 pasos.",
      noGoogle: "El panel de control solo se abre con «Entrar con Google». Sal y vuelve a entrar con Google.",
      codigoAdmin: (c) => `Para hacer administradora a esta cuenta de Google, en Firebase crea un documento en la colección «admins» con este ID: ${c}`,
      nuevoCliente: "+ Nuevo cliente", nuevoCliente2: "Nuevo cliente", cerrar: "Cerrar",
      nuevoExplica: "Crea el usuario y el negocio de tu cliente. Luego entra a su panel con ese usuario para armar el menú, y pásale su usuario y contraseña.",
      nombreNegocio: "Nombre del negocio", enlaceMenu: "Enlace del menú", usuario: "Usuario", contrasena: "Contraseña", otra: "Otra",
      crearCliente: "Crear cliente", creando: "Creando…",
      clienteListo: (n) => `Listo: se creó «${n}».`, datosAcceso: "Datos para entrar (cópialos antes de cerrar, la contraseña no se vuelve a mostrar):",
      panelDueno: "Panel del dueño", menuCliente: "Su menú", copiarDatos: "Copiar datos", copiados: "Datos copiados",
      abrirPanel: "Abrir su panel para armar el menú",
      msgDatos: (n, u, c, panel, menu) => `${n}\nPanel: ${panel}\nUsuario: ${u}\nContraseña: ${c}\nMenú: ${menu}`,
      accesoTitulo: "Acceso del dueño", accesoTexto: "Si el dueño perdió su contraseña: pídele que entre al panel con una cuenta nueva; le aparecerá un código. Pégalo aquí y el negocio pasa a esa cuenta (la cuenta vieja deja de tener acceso).",
      codigoDueno: "Código de la cuenta nueva", darAcceso: "Pasar el negocio a esa cuenta", accesoListo: "Listo: el negocio ya es de la cuenta nueva.",
      recortarFotos: "Recortar fotos de platillos", soltarTip: "También puedes arrastrar fotos a este cuadro.",
      fotosListas: (n) => `${n} foto${n === 1 ? "" : "s"} de platillos lista${n === 1 ? "" : "s"}.`,
      primeroMenu: "Primero sube o pega el menú (para saber qué platillos hay). Luego recorta sus fotos.",
      menuOpcional: "Su menú (opcional)", leerFoto: "Subir foto del menú", fotoTip: "O pega el texto del menú abajo.",
      leyendoFoto: (de, pct) => `Leyendo la foto${de}… ${pct}%`, preparandoLector: "Preparando el lector (solo tarda la primera vez)…",
      fotoLista: "Listo. Revisa el texto y corrige lo que esté mal.", fotoBorrosa: "Listo, pero la foto se ve borrosa: revisa bien el texto.",
      fotoNada: "No pude leer texto en esa foto. Prueba otra más de cerca y con más luz.", fotoError: "No se pudo leer la foto. Revisa tu internet.",
      resumenMenu: (n, cats) => `Se agregarán ${n} platillo${n === 1 ? "" : "s"}: ${cats}.`, sinPlatillos: "Todavía no encuentro platillos. Cada uno con su precio, por ejemplo «Pastor $18».",
      tambien: "También: ", conPlatillos: (n) => `Ya tiene ${n} platillos en su menú.`,
      volverMenu: "← Volver al menú", directorio: "Directorio", tuId: "El ID de esta cuenta:", copiarId: "Copiar ID", idCopiado: "ID copiado",
      entrarGoogleOtra: "Entrar con Google",
      quien: (c, g) => `Entraste como ${c} (${g ? "con Google" : "con usuario y contraseña"}).`,
      pasosAdmin: "Esta cuenta de Google todavía no es administradora. En Firebase → Firestore → colección «admins» → «Agregar documento», pega este ID como «ID del documento» y guarda. Luego toca Entrar con Google otra vez.",
      sinPermisoReglas: "Firebase no dejó leer los datos. Revisa: 1) que entraste con Google, 2) que el documento con tu ID está en «admins», y 3) que publicaste las reglas nuevas (firestore.rules).",
      otraCuenta: "Entraste con otra cuenta en otra pestaña (por ejemplo, el panel de un cliente). Vuelve a entrar con Google para seguir.",
      notaPestana: "Ojo: si entras al panel del cliente en este mismo navegador, aquí se cierra tu sesión y tendrás que volver a entrar con Google. Puedes usar una ventana de incógnito para su panel.",
      entrar: "Entrar", sinAcceso: "Sin acceso", noEsAdmin: "Esta cuenta no es de administrador.", salir: "Salir",
      volver: "← Volver", actualizar: "Actualizar", negocios: "Negocios", buscarNegocio: "Buscar negocio…",
      fTodos: "Todos", fAtrasados: "Atrasados", fPronto: "Por vencer", fPausados: "Pausados", fSin: "Sin cobro",
      reportes: "Reportes de errores", cargando: "Cargando…", version: "Versión", otroIdioma: "English",
      inactivo: (m) => `La sesión se cerró por seguridad después de ${m} minutos sin uso.`,
      actualizado: "Actualizado", sinPermiso: "Sin permiso: revisa que tu cuenta esté en admins y que publicaste las reglas.",
      noCargo: "No se pudo cargar. Revisa tu internet.", errPausa: "No se pudo actualizar la fecha de pausa del negocio.",
      eCorriente: "Al corriente", ePronto: "Vence pronto", eGracia: "En días de gracia", eSuspendido: "Suspendido por falta de pago",
      ePausado: "Pausado a mano", eSin: "Sin cobro configurado",
      tNegocios: "Negocios", tCorriente: "Al corriente", tPronto: "Por vencer (5 días)", tAtrasados: "Atrasados",
      tPausados: "Pausados a mano", tCobrado: "Cobrado este mes", tPorCobrar: "Por cobrar", tEsperado: "Ingreso mensual esperado",
      sinCuota: "Sin cuota", alMes: "/mes", vence: "Vence", debe: "Debe", aFavor: "A favor", sinDeuda: "Sin deuda",
      ultimoPago: "Último pago", sinPagos: "Sin pagos", nadaFiltro: "No hay negocios con ese filtro.",
      sinPagosReg: "Todavía no hay pagos registrados.", cubreHasta: "Cubre hasta", abonoParcial: "abono parcial, faltan",
      aunDebia: "Aún debía", quedoCorriente: "Quedó al corriente",
      hFecha: "Fecha", hMonto: "Monto", hMetodo: "Método", hCobertura: "Cobertura", borrar: "Borrar",
      elige: "Elige un negocio de la lista para ver sus pagos.",
      configuraPrimero: "Configura la cuota y el primer pago (abajo) para empezar a llevar sus cobros.",
      rCuota: "Cuota", rPagado: "Pagado en total", rTocaba: "Le tocaba pagar a hoy", rSaldo: "Saldo", alCorriente: "Al corriente",
      rProximo: "Próximo vencimiento", enDias: (d) => `en ${d} día${d === 1 ? "" : "s"}`, hoy: "hoy",
      haceDias: (d) => `hace ${d} día${d === 1 ? "" : "s"}`, rPausaSola: "Se pausa solo el", nunca: "Nunca (pausa automática apagada)",
      verMenu: "Ver su menú ↗", contacto: "Contacto", menuApagado: "Su menú está APAGADO", menuVisible: "Su menú está visible",
      pausadoTu: "Lo pausaste a mano.", pausadoSolo: "Se apagó solo por falta de pago. Se prende al registrar el pago.",
      puedenPedir: "Los clientes pueden pedir.", reactivar: "Reactivar", pausarMano: "Pausar a mano",
      registrarPago: "Registrar pago", monto: "Monto ($)", fecha: "Fecha", metodo: "Método",
      mTransferencia: "Transferencia", mEfectivo: "Efectivo", mOtro: "Otro",
      notaOpc: "Nota (opcional)", notaPh: "Ej. pagó diciembre, mandó comprobante", historial: "Historial de pagos",
      configurarCobro: "Configurar cobro", cuotaMensual: "Cuota mensual ($)", primerPago: "Primer pago", diasGracia: "Días de gracia",
      autoPausa: "Pausar su menú solo si se pasa de los días de gracia", contactoDueno: "Contacto del dueño",
      contactoPh: "Ej. Sra. María · 33 1234 5678", notas: "Notas", notasPh: "Ej. primer mes gratis", guardarCobro: "Guardar cobro",
      eliminarTitulo: "Eliminar este negocio",
      eliminarTexto: "Borra para siempre su menú, sus fotos, su cobro y sus pagos registrados. No se puede deshacer. Para confirmar, escribe su enlace:",
      enlaceNegocio: "Enlace del negocio", eliminarBtn: "Eliminar para siempre", eliminando: "Eliminando…",
      escribeExacto: (x) => `Escribe exactamente: ${x}`, eliminado: (x) => `${x} fue eliminado`,
      noElimino: "No se pudo eliminar. Revisa que publicaste las reglas nuevas.",
      seguro: "¿Seguro? Toca otra vez", pausadoMsg: (x) => `${x}: menú pausado`, reactivadoMsg: (x) => `${x}: menú reactivado`,
      noCambio: "No se pudo cambiar. Revisa las reglas y tu acceso.", pagoBorrado: "Pago borrado", noBorroPago: "No se pudo borrar el pago.",
      escribeMonto: "Escribe el monto.", fechaMala: "La fecha no es válida (no puede ser futura).",
      pagoReg: (m) => `Pago de ${m} registrado`, pagoCubre: (f) => `Pago registrado. Cubre hasta ${f}.`,
      noRegistro: "No se pudo registrar. Revisa tu internet y tu acceso.",
      cuotaMal: "La cuota debe ser mayor a 0.", primerMal: "Elige la fecha del primer pago.", graciaMal: "Los días de gracia van de 0 a 60.",
      cobroGuardado: "Cobro guardado", noGuardo: "No se pudo guardar. Revisa tu acceso.",
      noReportes: "No se pudieron cargar los reportes.", sinReportes: "No hay reportes. Todo en orden.", sinNegocio: "Sin negocio",
      estabaHaciendo: "Estaba haciendo", resuelto: "Marcar como resuelto", reporteResuelto: "Reporte resuelto", noBorroRep: "No se pudo borrar el reporte.",
      exportar: "Descargar pagos", tutorial: "Tutorial", sinPagos: "Todavía no hay pagos para descargar.", descargado: "Listo: se descargó el archivo de pagos",
      recordar: "Recordar pago por WhatsApp", sinRed: "Sin internet: los cambios no se guardan hasta que vuelva la conexión.",
      msgRecordar: (nombre, monto, f) => `Hola, le escribo de Pedidos por WhatsApp. Le recuerdo que el pago de ${monto} de ${nombre} ${f}. Cualquier duda, aquí estoy. ¡Gracias!`,
      vencePasado: (f) => `venció el ${f}`, venceFuturo: (f) => `vence el ${f}`,
      csvCols: ["Negocio", "Fecha", "Monto", "Método", "Nota"],
      tour: [
        ["Tu panel de control", "Desde aquí ves todos los negocios, quién te ha pagado y quién va atrasado. Solo los administradores pueden entrar."],
        ["El resumen", "Cuántos negocios tienes, cuánto has cobrado este mes y cuántos van atrasados o por vencer."],
        ["Los negocios", "Busca o filtra (Atrasados, Por vencer…) y toca uno para ver sus detalles."],
        ["El detalle", "Aquí registras pagos, ves el historial, pausas un menú y configuras la cuota. Si el contacto tiene teléfono, aparece un botón para recordarle el pago por WhatsApp."],
        ["Reportes de errores", "Lo que te reportan los dueños desde «Reportar un error» llega aquí."],
        ["Descargar pagos", "Baja todos los pagos en un archivo que abre en Excel o Google Sheets."],
        ["Idioma", "Cambia el panel entre español e inglés cuando quieras."],
      ],
      tourBotones: { atras: "Atrás", siguiente: "Siguiente", terminar: "¡Listo!", saltar: "Saltar tutorial", de: "de" },
    },
    en: {
      titulo: "Control panel", soloAdmins: "Administrators only.", correo: "Email", clave: "Password",
      entrarGoogle: "Sign in with Google", porque2fa: "Google only: that way your account is protected by 2-Step Verification.",
      noGoogle: "The control panel only opens with “Sign in with Google”. Log out and sign in with Google.",
      codigoAdmin: (c) => `To make this Google account an admin, in Firebase create a document in the “admins” collection with this ID: ${c}`,
      nuevoCliente: "+ New client", nuevoCliente2: "New client", cerrar: "Close",
      nuevoExplica: "Creates your client's username and business. Then log in to their panel with that username to build the menu, and give them their username and password.",
      nombreNegocio: "Business name", enlaceMenu: "Menu link", usuario: "Username", contrasena: "Password", otra: "New one",
      crearCliente: "Create client", creando: "Creating…",
      clienteListo: (n) => `Done: “${n}” was created.`, datosAcceso: "Login details (copy them before closing, the password won't be shown again):",
      panelDueno: "Owner panel", menuCliente: "Their menu", copiarDatos: "Copy details", copiados: "Details copied",
      abrirPanel: "Open their panel to build the menu",
      accesoTitulo: "Owner access", accesoTexto: "If the owner lost their password: ask them to log in to the panel with a new account; they'll see a code. Paste it here and the business moves to that account (the old account loses access).",
      codigoDueno: "New account's code", darAcceso: "Move the business to that account", accesoListo: "Done: the business now belongs to the new account.",
      recortarFotos: "Crop dish photos", soltarTip: "You can also drag photos into this box.",
      fotosListas: (n) => `${n} dish photo${n === 1 ? "" : "s"} ready.`,
      primeroMenu: "First upload or paste the menu (so we know the dishes). Then crop their photos.",
      menuOpcional: "Their menu (optional)", leerFoto: "Upload menu photo", fotoTip: "Or paste the menu text below.",
      leyendoFoto: (de, pct) => `Reading photo${de}… ${pct}%`, preparandoLector: "Getting the reader ready (only slow the first time)…",
      fotoLista: "Done. Check the text and fix anything wrong.", fotoBorrosa: "Done, but the photo looks blurry: check the text carefully.",
      fotoNada: "Couldn't read any text in that photo. Try a closer one with more light.", fotoError: "Couldn't read the photo. Check your internet.",
      resumenMenu: (n, cats) => `${n} dish${n === 1 ? "" : "es"} will be added: ${cats}.`, sinPlatillos: "No dishes found yet. Each one with its price, e.g. “Pastor $18”.",
      tambien: "Also: ", conPlatillos: (n) => `Their menu already has ${n} dishes.`,
      volverMenu: "← Back to the menu", directorio: "Directory", tuId: "This account's ID:", copiarId: "Copy ID", idCopiado: "ID copied",
      entrarGoogleOtra: "Sign in with Google",
      quien: (c, g) => `You're signed in as ${c} (${g ? "with Google" : "with username and password"}).`,
      pasosAdmin: "This Google account isn't an admin yet. In Firebase → Firestore → “admins” collection → “Add document”, paste this ID as the “Document ID” and save. Then tap Sign in with Google again.",
      sinPermisoReglas: "Firebase didn't allow reading the data. Check: 1) you signed in with Google, 2) the document with your ID is in “admins”, and 3) you published the new rules (firestore.rules).",
      otraCuenta: "You logged in with another account in another tab (for example, a client's panel). Sign in with Google again to continue.",
      notaPestana: "Heads up: if you log in to the client's panel in this same browser, your session here ends and you'll need to sign in with Google again. You can use an incognito window for their panel.",
      entrar: "Log in", sinAcceso: "No access", noEsAdmin: "This account is not an administrator.", salir: "Log out",
      volver: "← Back", actualizar: "Refresh", negocios: "Businesses", buscarNegocio: "Search business…",
      fTodos: "All", fAtrasados: "Overdue", fPronto: "Due soon", fPausados: "Paused", fSin: "No billing",
      reportes: "Bug reports", cargando: "Loading…", version: "Version", otroIdioma: "Español",
      inactivo: (m) => `You were logged out for security after ${m} minutes of inactivity.`,
      actualizado: "Refreshed", sinPermiso: "No permission: check that your account is in admins and that you published the rules.",
      noCargo: "Couldn't load. Check your internet.", errPausa: "Couldn't update the business's pause date.",
      eCorriente: "Up to date", ePronto: "Due soon", eGracia: "In grace period", eSuspendido: "Suspended for non-payment",
      ePausado: "Paused manually", eSin: "No billing set up",
      tNegocios: "Businesses", tCorriente: "Up to date", tPronto: "Due soon (5 days)", tAtrasados: "Overdue",
      tPausados: "Paused manually", tCobrado: "Collected this month", tPorCobrar: "Outstanding", tEsperado: "Expected monthly income",
      sinCuota: "No fee", alMes: "/mo", vence: "Due", debe: "Owes", aFavor: "Credit", sinDeuda: "No debt",
      ultimoPago: "Last payment", sinPagos: "No payments", nadaFiltro: "No businesses match that filter.",
      sinPagosReg: "No payments recorded yet.", cubreHasta: "Covers until", abonoParcial: "partial payment,",
      aunDebia: "Still owed", quedoCorriente: "Brought up to date",
      hFecha: "Date", hMonto: "Amount", hMetodo: "Method", hCobertura: "Coverage", borrar: "Delete",
      elige: "Pick a business from the list to see its payments.",
      configuraPrimero: "Set the fee and first payment date (below) to start tracking its payments.",
      rCuota: "Fee", rPagado: "Paid in total", rTocaba: "Owed up to today", rSaldo: "Balance", alCorriente: "Up to date",
      rProximo: "Next due date", enDias: (d) => `in ${d} day${d === 1 ? "" : "s"}`, hoy: "today",
      haceDias: (d) => `${d} day${d === 1 ? "" : "s"} ago`, rPausaSola: "Pauses automatically on", nunca: "Never (auto-pause off)",
      verMenu: "See their menu ↗", contacto: "Contact", menuApagado: "Their menu is OFF", menuVisible: "Their menu is visible",
      pausadoTu: "You paused it manually.", pausadoSolo: "It turned off automatically for non-payment. It turns back on when you record the payment.",
      puedenPedir: "Customers can order.", reactivar: "Reactivate", pausarMano: "Pause manually",
      registrarPago: "Record payment", monto: "Amount ($)", fecha: "Date", metodo: "Method",
      mTransferencia: "Bank transfer", mEfectivo: "Cash", mOtro: "Other",
      notaOpc: "Note (optional)", notaPh: "E.g. paid December, sent receipt", historial: "Payment history",
      configurarCobro: "Billing setup", cuotaMensual: "Monthly fee ($)", primerPago: "First payment", diasGracia: "Grace days",
      autoPausa: "Pause their menu automatically after the grace days", contactoDueno: "Owner contact",
      contactoPh: "E.g. Mrs. María · 33 1234 5678", notas: "Notes", notasPh: "E.g. first month free", guardarCobro: "Save billing",
      eliminarTitulo: "Delete this business",
      eliminarTexto: "Permanently deletes its menu, photos, billing and recorded payments. This can't be undone. To confirm, type its link:",
      enlaceNegocio: "Business link", eliminarBtn: "Delete permanently", eliminando: "Deleting…",
      escribeExacto: (x) => `Type exactly: ${x}`, eliminado: (x) => `${x} was deleted`,
      noElimino: "Couldn't delete. Check that you published the new rules.",
      seguro: "Sure? Tap again", pausadoMsg: (x) => `${x}: menu paused`, reactivadoMsg: (x) => `${x}: menu reactivated`,
      noCambio: "Couldn't change it. Check the rules and your access.", pagoBorrado: "Payment deleted", noBorroPago: "Couldn't delete the payment.",
      escribeMonto: "Enter the amount.", fechaMala: "Invalid date (it can't be in the future).",
      pagoReg: (m) => `Payment of ${m} recorded`, pagoCubre: (f) => `Payment recorded. Covers until ${f}.`,
      noRegistro: "Couldn't record it. Check your internet and your access.",
      cuotaMal: "The fee must be greater than 0.", primerMal: "Pick the first payment date.", graciaMal: "Grace days go from 0 to 60.",
      cobroGuardado: "Billing saved", noGuardo: "Couldn't save. Check your access.",
      noReportes: "Couldn't load the reports.", sinReportes: "No reports. All good.", sinNegocio: "No business",
      estabaHaciendo: "Was doing", resuelto: "Mark as resolved", reporteResuelto: "Report resolved", noBorroRep: "Couldn't delete the report.",
      exportar: "Download payments", tutorial: "Tutorial", sinPagos: "There are no payments to download yet.", descargado: "Done: the payments file was downloaded",
      recordar: "Send a WhatsApp reminder", sinRed: "No internet: changes won't save until the connection comes back.",
      csvCols: ["Business", "Date", "Amount", "Method", "Note"],
      tour: [
        ["Your control panel", "Here you see every business, who has paid you and who is behind. Only admins can get in."],
        ["The summary", "How many businesses you have, how much you collected this month, and how many are late or due soon."],
        ["The businesses", "Search or filter (Late, Due soon…) and tap one to see its details."],
        ["The details", "Record payments, see the history, pause a menu and set the fee here. If the contact has a phone number, a button appears to send a payment reminder on WhatsApp (the message goes out in Spanish)."],
        ["Bug reports", "What owners send from “Report a bug” shows up here."],
        ["Download payments", "Get every payment in a file that opens in Excel or Google Sheets."],
        ["Language", "Switch the panel between Spanish and English any time."],
      ],
      tourBotones: { atras: "Back", siguiente: "Next", terminar: "Done!", saltar: "Skip tutorial", de: "of" },
    },
  };
  // Errores de inicio de sesión (vienen en español desde datos.js)
  const AUTH_EN = {
    "Correo o contraseña incorrectos.": "Wrong email or password.", "Ese correo no es válido.": "That email isn't valid.",
    "Demasiados intentos. Espera unos minutos.": "Too many attempts. Wait a few minutes.",
    "No hay internet. Revisa tu conexión.": "No internet. Check your connection.", "No se pudo entrar. Intenta otra vez.": "Couldn't log in. Try again.",
  };
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  let idioma = "es", bannerRed = null;
  try { if (localStorage.getItem("idioma-control") === "en") idioma = "en"; } catch (e) {}
  const t = (k, ...x) => { const v = TXT[idioma][k] ?? TXT.es[k] ?? k; return typeof v === "function" ? v(...x) : v; };
  const fecha = (iso) => {
    if (idioma === "es" || !fechaValida(iso)) return fechaBonita(iso);
    const [y, m, d] = iso.split("-").map(Number);
    return `${MONTHS[m - 1]} ${d}, ${y}`;
  };
  const metodoTxt = (m) => (m === "Transferencia" ? t("mTransferencia") : m === "Efectivo" ? t("mEfectivo") : m === "Otro" ? t("mOtro") : m || "");
  const authMsg = (m) => (idioma === "en" ? AUTH_EN[m] || m : m);

  function aplicarIdioma() {
    document.documentElement.lang = idioma;
    document.title = t("titulo");
    for (const el of document.querySelectorAll("[data-t]")) el.textContent = t(el.dataset.t);
    for (const el of document.querySelectorAll("[data-t-ph]")) { el.placeholder = t(el.dataset.tPh); el.setAttribute("aria-label", t(el.dataset.tPh)); }
    $("idioma").textContent = t("otroIdioma");
    $("version").textContent = t("version") + " " + VERSION;
    if (bannerRed) bannerRed.textContent = t("sinRed");
  }
  $("idioma").addEventListener("click", () => {
    idioma = idioma === "es" ? "en" : "es";
    try { localStorage.setItem("idioma-control", idioma); } catch (e) {}
    aplicarIdioma();
    if (!$("panel").hidden) { pintar(); pintarReportes(); }
  });
  aplicarIdioma();

  // =================================================================
  //  ACCESO
  // =================================================================
  const pantalla = (cual) => { for (const id of ["login", "denegado", "panel"]) $(id).hidden = id !== cual; };

  async function iniciar() {
    if (!(await estaDentro())) { pantalla("login"); $("loginBtn").focus(); return; }
    if (!(await esAdministrador())) { await mostrarDenegado(); return; }
    pantalla("panel");
    vigilarSesion();
    await cargarTodo();
    if (!tourVisto("tour-control")) setTimeout(tutorial, 600);
  }

  // =================================================================
  //  TUTORIAL, DESCARGAR PAGOS, SIN INTERNET
  // =================================================================
  function tutorial() {
    if ($("panel").hidden) return;
    const pasosEl = [null, "#tiles", "#lista", "#detalle", "#reportes-card", "#exportar", "#idioma"];
    iniciarTour({
      clave: "tour-control",
      textos: t("tourBotones"),
      pasos: t("tour").map(([titulo, texto], k) => ({ el: pasosEl[k], titulo, texto })),
    });
  }
  $("tourBtn").addEventListener("click", tutorial);

  $("exportar").addEventListener("click", () => {
    if (!pagos.length) { aviso(t("sinPagos")); return; }
    const celda = (v) => {
      let s = String(v ?? "");
      if (/^[=+\-@]/.test(s)) s = "'" + s;                 // que Excel no lo tome como fórmula
      return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const nombreDe = (slug) => (negocios.find((n) => n.slug === slug) || {}).nombre || slug;
    const filas = [...pagos].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))
      .map((p) => [nombreDe(p.negocio), p.fecha, Number(p.monto) || 0, metodoTxt(p.metodo), p.nota || ""].map(celda).join(","));
    const csv = "\uFEFF" + [t("csvCols").map(celda).join(","), ...filas].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `pagos-${hoyISO()}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    aviso(t("descargado"));
  });

  bannerRed = vigilarConexion(t("sinRed"));

  // Si en otra pestaña alguien entra con otra cuenta, aquí se pierde la sesión de administrador
  let vigilando = false, uidAdmin = "";
  function vigilarSesion() {
    uidAdmin = miCodigo();
    if (vigilando || !auth) return;
    vigilando = true;
    auth.onAuthStateChanged((u) => {
      if ($("panel").hidden || !uidAdmin) return;
      if (!u || u.uid !== uidAdmin) {
        uidAdmin = "";
        negocios = []; cuentas = {}; pagos = []; reportes = []; elegido = null;
        $("lista").innerHTML = ""; $("detalle").innerHTML = ""; $("tiles").innerHTML = "";
        pantalla("login");
        $("loginErr").textContent = t("otraCuenta");
      }
    });
  }

  $("loginBtn").addEventListener("click", async () => {
    $("loginBtn").disabled = true;
    const r = await entrarConGoogle();
    $("loginBtn").disabled = false;
    if (!r.ok) { $("loginErr").textContent = authMsg(r.error); return; }
    $("loginErr").textContent = "";
    iniciar();
  });

  // =================================================================
  //  NUEVO CLIENTE (usuario + negocio en un paso)
  // =================================================================
  const aSlugC = (x) => String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  const PALABRAS_CLAVE = ["taco", "salsa", "tamal", "elote", "nopal", "limon", "mango", "frijol", "chile", "queso", "tortilla", "pozole"];
  const claveNueva = () => {
    const r = crypto.getRandomValues(new Uint32Array(2));
    return PALABRAS_CLAVE[r[0] % PALABRAS_CLAVE.length] + "-" + String(1000 + (r[1] % 9000));
  };
  let tocadoSlug = false, tocadoUsuario = false;
  function abrirNuevo(si) {
    $("nuevo").hidden = !si;
    if (si) {
      $("nuevoForm").hidden = false; $("nuevoListo").hidden = true; $("nErr").textContent = "";
      for (const id of ["nNombre", "nSlug", "nUsuario", "nMenuTexto"]) $(id).value = "";
      fotosNuevas = {}; pintarFotosNuevas();
      resumenMenuNuevo(); $("nFotoEstado").textContent = t("fotoTip");
      $("nClave").value = claveNueva(); tocadoSlug = tocadoUsuario = false;
      $("nuevo").scrollIntoView({ block: "start", behavior: "smooth" });
      setTimeout(() => $("nNombre").focus(), 300);
    }
  }
  // Menú del cliente nuevo: de una foto o pegado
  function resumenMenuNuevo() {
    const txt = $("nMenuTexto").value.trim();
    if (!txt) { $("nMenuResumen").innerHTML = ""; return; }
    const l = leerMenuDeTexto(txt);
    if (!l.platillos.length) { $("nMenuResumen").innerHTML = `<p class="err">${esc(t("sinPlatillos"))}</p>`; return; }
    const cats = [...new Set(l.platillos.map((p) => p.cat))].map((c) => `${c} (${l.platillos.filter((p) => p.cat === c).length})`).join(", ");
    const extra = [];
    if (l.whatsapp) extra.push("WhatsApp " + l.whatsapp);
    if (l.envio !== null) extra.push((idioma === "en" ? "delivery " : "envío ") + dinero(l.envio));
    if (l.minimo !== null) extra.push((idioma === "en" ? "minimum " : "mínimo ") + dinero(l.minimo));
    $("nMenuResumen").innerHTML = `<p class="ok-msg">${esc(t("resumenMenu", l.platillos.length, cats))}</p>`
      + `<ul class="nuevo-lista">${l.platillos.slice(0, 40).map((p) => `<li><span>${esc(p.nombre)}</span><b>${dinero(p.precio)}${p.opciones.length ? "+" : ""}</b></li>`).join("")}</ul>`
      + (extra.length ? `<p class="muted">${esc(t("tambien") + extra.join(" · "))}</p>` : "");
  }
  let esperaMenu = 0;
  $("nMenuTexto").addEventListener("input", () => { clearTimeout(esperaMenu); esperaMenu = setTimeout(() => { resumenMenuNuevo(); pintarFotosNuevas(); }, 150); });
  // Fotos de platillos recortadas (se guardan al crear el cliente)
  let fotosNuevas = {};
  const platillosNuevos = () => armarPlatillos(leerMenuDeTexto($("nMenuTexto").value).platillos);
  function pintarFotosNuevas() {
    const ids = new Set(platillosNuevos().map((p) => p.id));
    const n = Object.keys(fotosNuevas).filter((id) => ids.has(id)).length;
    $("nFotosListas").textContent = n ? t("fotosListas", n) : "";
  }
  function recortarNuevo(fotos) {
    const ps = platillosNuevos();
    if (!ps.length) { $("nFotoEstado").textContent = t("primeroMenu"); return; }
    abrirRecortador({
      archivos: fotos, platillos: ps, conFoto: new Set(Object.keys(fotosNuevas)),
      alTerminar: (mapa) => { Object.assign(fotosNuevas, mapa); pintarFotosNuevas(); },
    });
  }
  $("nRecorteBtn").addEventListener("click", () => $("nRecorte").click());
  $("nRecorte").addEventListener("change", (e) => { const f = [...e.target.files]; e.target.value = ""; if (f.length) recortarNuevo(f); });
  zonaParaSoltar(document.querySelector(".nuevo-menu"), (fotos) =>
    preguntarFotos(document.querySelector(".nuevo-menu"), fotos, { leer: leerFotosNuevo, recortar: recortarNuevo }));

  $("nFotoBtn").addEventListener("click", () => $("nFoto").click());
  $("nFoto").addEventListener("change", (e) => {
    const fotos = [...e.target.files];
    e.target.value = "";
    leerFotosNuevo(fotos);
  });
  async function leerFotosNuevo(fotos) {
    if (!fotos.length) return;
    $("nFotoBtn").disabled = true;
    let alguna = false, borrosa = false;
    try {
      for (let k = 0; k < fotos.length; k++) {
        const de = fotos.length > 1 ? ` ${k + 1}/${fotos.length}` : "";
        const r = await leerFotoMenu(fotos[k], (m) => {
          if (/loading|initializ/.test(m.status || "")) $("nFotoEstado").textContent = t("preparandoLector");
          else if (m.status === "recognizing text") $("nFotoEstado").textContent = t("leyendoFoto", de, Math.round((m.progress || 0) * 100));
        });
        if (r.confianza < 60) borrosa = true;
        if (r.texto.trim()) { alguna = true; const ta = $("nMenuTexto"); ta.value = (ta.value.trim() ? ta.value.trim() + "\n\n" : "") + r.texto; }
      }
      $("nFotoEstado").textContent = !alguna ? t("fotoNada") : borrosa ? t("fotoBorrosa") : t("fotoLista");
      resumenMenuNuevo();
    } catch (err) {
      console.error(err);
      $("nFotoEstado").textContent = t("fotoError");
    } finally { $("nFotoBtn").disabled = false; }
  }

  $("nuevoBtn").addEventListener("click", () => abrirNuevo(true));
  $("nuevoCerrar").addEventListener("click", () => abrirNuevo(false));
  $("nGenerar").addEventListener("click", () => { $("nClave").value = claveNueva(); });
  $("nNombre").addEventListener("input", () => {
    const base = aSlugC($("nNombre").value);
    if (!tocadoSlug) $("nSlug").value = base;
    if (!tocadoUsuario) $("nUsuario").value = base.replace(/^(taqueria|tacos|tamales|antojitos|cocina|fonda|restaurante|cafeteria|cafe|los|las|el|la|don|dona)-/g, "").replace(/-/g, "").slice(0, 20);
  });
  $("nSlug").addEventListener("input", () => { tocadoSlug = true; });
  $("nUsuario").addEventListener("input", () => { tocadoUsuario = true; });
  $("nuevoForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("nBtn").disabled = true; $("nBtn").textContent = t("creando");
    const datos = { nombre: $("nNombre").value, slug: $("nSlug").value, usuario: $("nUsuario").value, clave: $("nClave").value, menuTexto: $("nMenuTexto").value, fotos: fotosNuevas };
    const r = await crearClienteNuevo(datos);
    $("nBtn").disabled = false; $("nBtn").textContent = t("crearCliente");
    if (!r.ok) { $("nErr").textContent = authMsg(r.error); return; }
    const panel = new URL("admin.html", location.href).href, menu = new URL("index.html?n=" + r.slug, location.href).href;
    const texto = TXT.es.msgDatos(datos.nombre.trim(), r.usuario, datos.clave, panel, menu);
    $("nuevoForm").hidden = true;
    $("nuevoListo").hidden = false;
    $("nuevoListo").innerHTML = `<p class="ok-msg">${esc(t("clienteListo", datos.nombre.trim()))}${r.platillos ? " " + esc(t("conPlatillos", r.platillos)) : ""}</p>
      <p class="muted">${esc(t("datosAcceso"))}</p>
      <pre class="datos-acceso">${esc(texto)}</pre>
      <div class="nuevo-acc"><button class="primary" type="button" id="nCopiar">${esc(t("copiarDatos"))}</button>
      <a class="ghost btn-link" href="${esc(panel)}" target="_blank" rel="noopener">${esc(t("abrirPanel"))}</a></div>
      <p class="muted">${esc(t("notaPestana"))}</p>`;
    $("nCopiar").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(texto); aviso(t("copiados")); } catch (err) { aviso(texto); }
    });
    await cargarTodo();
    elegido = r.slug; pintar();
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

  // Pantalla "Sin acceso": siempre dice con qué cuenta entraste y su ID, para hacerla administradora
  async function mostrarDenegado(motivo) {
    const google = await entroConGoogle();
    const u = auth && auth.currentUser;
    $("denegadoTxt").textContent = motivo ? t(motivo) : google ? t("pasosAdmin") : t("noGoogle");
    $("denegadoQuien").textContent = u ? t("quien", u.email || u.displayName || "—", google) : "";
    $("denegadoId").textContent = miCodigo();
    pantalla("denegado");
  }
  $("copiarId").addEventListener("click", async () => {
    const id = $("denegadoId").textContent;
    try { await navigator.clipboard.writeText(id); aviso(t("idCopiado")); }
    catch (e) { const r = document.createRange(); r.selectNodeContents($("denegadoId")); getSelection().removeAllRanges(); getSelection().addRange(r); }
  });
  $("denegadoGoogle").addEventListener("click", async () => {
    await salir();
    const r = await entrarConGoogle();
    if (!r.ok) { pantalla("login"); $("loginErr").textContent = authMsg(r.error); return; }
    iniciar();
  });
  $("recargar").addEventListener("click", () => cargarTodo().then(() => aviso(t("actualizado"))));

  // Cerrar sesión sola si nadie la usa
  let ultimoMovimiento = Date.now();
  for (const ev of ["pointerdown", "keydown", "scroll", "touchstart"])
    window.addEventListener(ev, () => { ultimoMovimiento = Date.now(); }, { passive: true });
  setInterval(() => {
    if (!$("panel").hidden && Date.now() - ultimoMovimiento > MINUTOS_INACTIVO * 60000)
      cerrar(t("inactivo", MINUTOS_INACTIVO));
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
      if (e.code === "permission-denied") { await mostrarDenegado("sinPermisoReglas"); return; }
      aviso(t("noCargo"));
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
    corriente:  ["eCorriente", "ok"],
    pronto:     ["ePronto", "warn"],
    gracia:     ["eGracia", "warn2"],
    suspendido: ["eSuspendido", "bad"],
    pausado:    ["ePausado", "bad"],
    sin:        ["eSin", "muted"],
  };
  const etiqueta = (e) => `<span class="badge-e ${ESTADOS[e][1]}">${esc(t(ESTADOS[e][0]))}</span>`;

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
      if (!silencioso) aviso(t("errPausa"));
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
      [t("tNegocios"), negocios.length, ""],
      [t("tCorriente"), cuenta("corriente", "pronto"), "ok"],
      [t("tPronto"), cuenta("pronto"), "warn"],
      [t("tAtrasados"), cuenta("gracia", "suspendido"), "bad"],
      [t("tPausados"), cuenta("pausado"), ""],
      [t("tCobrado"), dinero(cobradoMes), "ok"],
      [t("tPorCobrar"), dinero(porCobrar), porCobrar ? "bad" : ""],
      [t("tEsperado"), dinero(esperadoMes), ""],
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
      const saldoTxt = e.sinConfig ? "—" : e.saldo > 0 ? `${t("debe")} ${dinero(e.saldo)}` : e.saldo < 0 ? `${t("aFavor")} ${dinero(-e.saldo)}` : t("sinDeuda");
      return `<button type="button" class="ctl-fila${elegido === n.slug ? " on" : ""}" data-slug="${esc(n.slug)}">
        <span class="nm">${esc(n.nombre)}</span>
        ${etiqueta(e.estado === "sin" && n.pausado ? "pausado" : e.estado)}
        <span class="ctl-datos">
          <span>${e.sinConfig ? t("sinCuota") : `${dinero(e.cuota)}${t("alMes")}`}</span>
          <span>${e.sinConfig ? "" : `${t("vence")} ${fecha(e.vence)}`}</span>
          <span class="${!e.sinConfig && e.saldo > 0 ? "rojo" : ""}">${saldoTxt}</span>
          <span>${ultimo ? `${t("ultimoPago")} ${fecha(ultimo.fecha)}` : t("sinPagos")}</span>
        </span>
      </button>`;
    }).join("") : `<p class="muted">${t("nadaFiltro")}</p>`;
  }

  // Historial de pagos con lo que cubrió cada uno
  function historial(slug, e) {
    if (!e.ps.length) return `<p class="muted">${t("sinPagosReg")}</p>`;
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
        cobertura = `${t("cubreHasta")} ${fecha(cubre)}${resto ? ` · ${t("abonoParcial")} ${idioma === "en" ? `${dinero(e.cuota - resto)} to go` : dinero(e.cuota - resto)}` : ""}
          <span class="${debiaDespues > 0 ? "rojo" : "verde"}">${debiaDespues > 0 ? `${t("aunDebia")} ${dinero(debiaDespues)}` : t("quedoCorriente")}</span>`;
      }
      return `<tr>
        <td data-l="${t("hFecha")}">${esc(fecha(p.fecha))}</td>
        <td data-l="${t("hMonto")}" class="num">${esc(dinero(p.monto))}</td>
        <td data-l="${t("hMetodo")}">${esc(metodoTxt(p.metodo))}${p.nota ? `<small>${esc(p.nota)}</small>` : ""}</td>
        <td data-l="${t("hCobertura")}">${cobertura}</td>
        <td><button type="button" class="del" data-borrar-pago="${esc(p.id)}" data-texto="${t("borrar")}">${t("borrar")}</button></td>
      </tr>`;
    }).reverse().join("");
    return `<div class="scroll"><table class="ctl-tabla stack"><thead><tr><th>${t("hFecha")}</th><th>${t("hMonto")}</th><th>${t("hMetodo")}</th><th>${t("hCobertura")}</th><th></th></tr></thead><tbody>${filas}</tbody></table></div>`;
  }

  // Botón de WhatsApp para recordar el pago (si el contacto trae un teléfono de 10 dígitos)
  function enlaceRecordar(n, c, e) {
    const d = String(c.contacto || "").replace(/\D/g, "");
    const tel = d.length === 10 ? "52" + d : d.length === 12 && d.startsWith("52") ? d : d.length === 13 && d.startsWith("521") ? "52" + d.slice(3) : "";
    if (!tel || e.sinConfig || !fechaValida(e.vence)) return "";
    if (!(e.saldo > 0 || e.dias <= 5)) return "";
    const monto = dinero(e.saldo > 0 ? e.saldo : e.cuota);
    const cuando = e.dias < 0 ? TXT.es.vencePasado(fechaBonita(e.vence)) : TXT.es.venceFuturo(fechaBonita(e.vence));
    const texto = TXT.es.msgRecordar(n.nombre, monto, cuando);   // el mensaje siempre va en español
    return `<a class="ctl-recordar" href="https://wa.me/${tel}?text=${encodeURIComponent(texto)}" target="_blank" rel="noopener">${t("recordar")}</a>`;
  }

  function pintarDetalle() {
    const n = negocios.find((x) => x.slug === elegido);
    if (!n) { $("detalle").innerHTML = `<p class="muted">${t("elige")}</p>`; return; }
    const e = estadoCuenta(n.slug);
    const c = cuentas[n.slug] || {};
    const hoy = hoyISO();
    const menuUrl = new URL("index.html?n=" + encodeURIComponent(n.slug), location.href).href;

    const resumen = e.sinConfig ? `<p class="aviso">${t("configuraPrimero")}</p>` : `
      <div class="ctl-res">
        <div><span>${t("rCuota")}</span><b>${dinero(e.cuota)}${t("alMes")}</b></div>
        <div><span>${t("rPagado")}</span><b>${dinero(e.pagado)}</b></div>
        <div><span>${t("rTocaba")}</span><b>${dinero(e.debido)}</b></div>
        <div class="${e.saldo > 0 ? "rojo" : "verde"}"><span>${t("rSaldo")}</span><b>${e.saldo > 0 ? `${t("debe")} ${dinero(e.saldo)}` : e.saldo < 0 ? `${t("aFavor")} ${dinero(-e.saldo)}` : t("alCorriente")}</b></div>
        <div><span>${t("rProximo")}</span><b>${fecha(e.vence)}</b><small>${e.dias > 0 ? t("enDias", e.dias) : e.dias === 0 ? t("hoy") : t("haceDias", -e.dias)}</small></div>
        <div><span>${t("rPausaSola")}</span><b>${e.activoHasta ? fecha(sumarDias(e.activoHasta, 1)) : t("nunca")}</b></div>
      </div>`;

    $("detalle").innerHTML = `
      <div class="card-head">
        <div><h2>${esc(n.nombre)}</h2><a class="muted" href="${esc(menuUrl)}" target="_blank" rel="noopener">${t("verMenu")}</a></div>
        ${etiqueta(e.estado === "sin" && n.pausado ? "pausado" : e.estado)}
      </div>
      ${c.contacto ? `<p class="muted">${t("contacto")}: ${esc(c.contacto)}</p>` : ""}
      ${enlaceRecordar(n, c, e)}
      ${resumen}

      <div class="ctl-pausa">
        <div>
          <strong>${suspendido(n) ? t("menuApagado") : t("menuVisible")}</strong>
          <span class="muted">${n.pausado ? t("pausadoTu") : suspendido(n) ? t("pausadoSolo") : t("puedenPedir")}</span>
        </div>
        <button type="button" class="${n.pausado ? "primary" : "ghost"}" id="btnPausa">${n.pausado ? t("reactivar") : t("pausarMano")}</button>
      </div>

      <h3>${t("registrarPago")}</h3>
      <form id="formPago" class="ctl-form" novalidate>
        <label class="field">${t("monto")} <input id="pMonto" type="number" min="1" step="1" inputmode="numeric" value="${esc(e.sinConfig ? "" : e.cuota)}"></label>
        <label class="field">${t("fecha")} <input id="pFecha" type="date" value="${hoy}" max="${hoy}"></label>
        <label class="field">${t("metodo")} <select id="pMetodo"><option value="Transferencia">${t("mTransferencia")}</option><option value="Efectivo">${t("mEfectivo")}</option><option value="Otro">${t("mOtro")}</option></select></label>
        <label class="field ctl-ancho">${t("notaOpc")} <input id="pNota" type="text" maxlength="200" placeholder="${t("notaPh")}"></label>
        <p class="err ctl-ancho" id="pErr" role="alert"></p>
        <button class="primary acc" type="submit" id="pBtn">${t("registrarPago")}</button>
      </form>

      <h3>${t("historial")}</h3>
      ${historial(n.slug, e)}

      <h3>${t("configurarCobro")}</h3>
      <form id="formCuenta" class="ctl-form" novalidate>
        <label class="field">${t("cuotaMensual")} <input id="cCuota" type="number" min="1" step="1" inputmode="numeric" value="${esc(c.cuota ?? SERVICIO.plan.mensual ?? "")}"></label>
        <label class="field">${t("primerPago")} <input id="cPrimer" type="date" value="${esc(c.primerPago || hoy)}"></label>
        <label class="field">${t("diasGracia")} <input id="cGracia" type="number" min="0" max="60" step="1" inputmode="numeric" value="${esc(c.gracia ?? SERVICIO.plan.diasDeGracia ?? 5)}"></label>
        <label class="switch ctl-ancho"><input type="checkbox" id="cAuto" ${c.autoPausa === false ? "" : "checked"}><span class="track"><span class="knob"></span></span> ${t("autoPausa")}</label>
        <label class="field ctl-ancho">${t("contactoDueno")} <input id="cContacto" type="text" maxlength="120" value="${esc(c.contacto || "")}" placeholder="${t("contactoPh")}"></label>
        <label class="field ctl-ancho">${t("notas")} <input id="cNota" type="text" maxlength="300" value="${esc(c.nota || "")}" placeholder="${t("notasPh")}"></label>
        <p class="err ctl-ancho" id="cErr" role="alert"></p>
        <button class="primary" type="submit">${t("guardarCobro")}</button>
      </form>

      <h3>${t("accesoTitulo")}</h3>
      <p class="muted">${t("accesoTexto")}</p>
      <form id="formAcceso" class="ctl-form" novalidate>
        <label class="field ctl-ancho">${t("codigoDueno")} <input id="aCodigo" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
        <p class="err ctl-ancho" id="aErr" role="alert"></p>
        <button class="ghost ctl-ancho" type="submit" id="aBtn">${t("darAcceso")}</button>
      </form>

      <div class="peligro">
        <h3>${t("eliminarTitulo")}</h3>
        <p class="muted">${t("eliminarTexto")} <b>${esc(n.slug)}</b></p>
        <form id="formBorrar" class="ctl-form" novalidate>
          <label class="field ctl-ancho">${t("enlaceNegocio")} <input id="bConfirma" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
          <p class="err ctl-ancho" id="bErr" role="alert"></p>
          <button class="primary peligro-btn" type="submit" id="bBtn">${t("eliminarBtn")}</button>
        </form>
      </div>`;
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
    boton.textContent = t("seguro");
    setTimeout(() => { if (boton.isConnected) boton.textContent = boton.dataset.texto || t("borrar"); }, 4000);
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
        aviso(nuevo ? t("pausadoMsg", n.nombre) : t("reactivadoMsg", n.nombre));
      } catch (err) { console.error(err); aviso(t("noCambio")); }
    }

    const borrar = e.target.closest("[data-borrar-pago]");
    if (borrar) {
      if (!dobleToque(borrar, "pago-" + borrar.dataset.borrarPago)) return;
      try {
        await db.collection("pagos").doc(borrar.dataset.borrarPago).delete();
        pagos = pagos.filter((p) => p.id !== borrar.dataset.borrarPago);
        await sincronizar(n.slug);
        pintar();
        aviso(t("pagoBorrado"));
      } catch (err) { console.error(err); aviso(t("noBorroPago")); }
    }
  });

  $("detalle").addEventListener("submit", async (e) => {
    e.preventDefault();
    const n = negocios.find((x) => x.slug === elegido);
    if (!n) return;

    if (e.target.id === "formAcceso") {
      const b = $("aBtn");
      if (!b.dataset.seguro) { b.dataset.seguro = "1"; b.textContent = t("seguro"); setTimeout(() => { if (b.isConnected) { delete b.dataset.seguro; b.textContent = t("darAcceso"); } }, 4000); return; }
      b.disabled = true;
      const r = await darAccesoA(n.slug, $("aCodigo").value);
      b.disabled = false; delete b.dataset.seguro; b.textContent = t("darAcceso");
      if (!r.ok) { $("aErr").textContent = r.error; return; }
      $("aCodigo").value = ""; $("aErr").textContent = "";
      aviso(t("accesoListo"));
      return;
    }

    if (e.target.id === "formPago") {
      const monto = Number($("pMonto").value), fechaPago = $("pFecha").value;
      if (!(monto > 0)) { $("pErr").textContent = t("escribeMonto"); return; }
      if (!fechaValida(fechaPago) || fechaPago > hoyISO()) { $("pErr").textContent = t("fechaMala"); return; }
      $("pBtn").disabled = true;
      try {
        const pago = { negocio: n.slug, monto, fecha: fechaPago, metodo: $("pMetodo").value, nota: $("pNota").value.trim().slice(0, 200),
          registrado: firebase.firestore.FieldValue.serverTimestamp(), por: auth.currentUser.uid };
        const ref = await db.collection("pagos").add(pago);
        pagos.push({ id: ref && ref.id ? ref.id : "nuevo-" + Date.now(), ...pago });
        pagos.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
        await sincronizar(n.slug);
        pintar();
        const est = estadoCuenta(n.slug);
        aviso(est.sinConfig ? t("pagoReg", dinero(monto)) : t("pagoCubre", fecha(est.vence)));
      } catch (err) {
        console.error(err);
        $("pErr").textContent = t("noRegistro");
        $("pBtn").disabled = false;
      }
    }

    if (e.target.id === "formBorrar") {
      if ($("bConfirma").value.trim() !== n.slug) { $("bErr").textContent = t("escribeExacto", n.slug); return; }
      $("bBtn").disabled = true;
      $("bBtn").textContent = t("eliminando");
      try {
        const lote = db.batch();
        const [fotos, susPagos] = await Promise.all([
          db.collection("fotos").where("negocio", "==", n.slug).get(),
          db.collection("pagos").where("negocio", "==", n.slug).get(),
        ]);
        fotos.forEach((d) => lote.delete(d.ref || db.collection("fotos").doc(d.id)));
        susPagos.forEach((d) => lote.delete(d.ref || db.collection("pagos").doc(d.id)));
        lote.delete(db.collection("cuentas").doc(n.slug));
        lote.delete(db.collection("negocios").doc(n.slug));
        await lote.commit();
        negocios = negocios.filter((x) => x.slug !== n.slug);
        pagos = pagos.filter((p) => p.negocio !== n.slug);
        delete cuentas[n.slug];
        elegido = null;
        pintar();
        aviso(t("eliminado", n.nombre));
      } catch (err) {
        console.error(err);
        $("bErr").textContent = t("noElimino");
        $("bBtn").disabled = false;
        $("bBtn").textContent = t("eliminarBtn");
      }
      return;
    }

    if (e.target.id === "formCuenta") {
      const cuota = Number($("cCuota").value), primerPago = $("cPrimer").value, gracia = Number($("cGracia").value);
      if (!(cuota > 0)) { $("cErr").textContent = t("cuotaMal"); return; }
      if (!fechaValida(primerPago)) { $("cErr").textContent = t("primerMal"); return; }
      if (!(gracia >= 0 && gracia <= 60)) { $("cErr").textContent = t("graciaMal"); return; }
      const cuenta = { cuota, primerPago, gracia, autoPausa: $("cAuto").checked,
        contacto: $("cContacto").value.trim().slice(0, 120), nota: $("cNota").value.trim().slice(0, 300) };
      try {
        await db.collection("cuentas").doc(n.slug).set(cuenta);
        cuentas[n.slug] = cuenta;
        await sincronizar(n.slug);
        pintar();
        aviso(t("cobroGuardado"));
      } catch (err) { console.error(err); $("cErr").textContent = t("noGuardo"); }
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
    if (reportes === null) { $("reportes").innerHTML = `<p class="muted">${t("noReportes")}</p>`; return; }
    $("reportes").innerHTML = reportes.length ? reportes.map((r) => `
      <div class="ctl-rep">
        <div class="card-head">
          <strong>${esc(r.negocio || t("sinNegocio"))} · ${esc(r.donde || "")}</strong>
          <span class="muted">${r.cuando ? esc(fecha(aISO(r.cuando))) : ""}</span>
        </div>
        <p>${esc(r.texto)}</p>
        ${r.pasos ? `<p class="muted">${t("estabaHaciendo")}: ${esc(r.pasos)}</p>` : ""}
        <p class="muted">${esc(r.correo || "")} · ${esc(r.pantalla || "")}</p>
        <button type="button" class="small-btn" data-resuelto="${esc(r.id)}" data-texto="${t("resuelto")}">${t("resuelto")}</button>
      </div>`).join("") : `<p class="muted">${t("sinReportes")}</p>`;
  }

  $("reportes").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-resuelto]");
    if (!b || !dobleToque(b, "rep-" + b.dataset.resuelto)) return;
    try {
      await db.collection("reportes").doc(b.dataset.resuelto).delete();
      reportes = reportes.filter((r) => r.id !== b.dataset.resuelto);
      pintarReportes();
      aviso(t("reporteResuelto"));
    } catch (err) { console.error(err); aviso(t("noBorroRep")); }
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
