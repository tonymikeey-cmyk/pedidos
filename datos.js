// =====================================================================
//  datos.js — VERSIÓN REAL CON FIREBASE
//
//  Dónde vive cada cosa en la base de datos (Firestore):
//    negocios/{enlace}          → un documento por negocio: datos, menú, colores, dueños
//    fotos/{enlace}__{platillo} → un documento por foto (así no pagamos Cloud Storage)
//
//  PAUSAR UN NEGOCIO (si no ha pagado): en la consola de Firebase abre
//  negocios/{enlace} y agrega el campo  pausado  tipo boolean = true.
//  Solo tú puedes hacerlo desde la consola; el dueño no puede quitarlo.
//  Para reactivarlo, cámbialo a false.
//
//  El "enlace" es el nombre corto del negocio en la URL:
//    index.html?n=tamales-lupe  → abre negocios/tamales-lupe
//
//  Las funciones se llaman igual que en datos-demo.js, por eso
//  app.js y admin.js funcionan con cualquiera de los dos.
// =====================================================================

// Con "?ejemplo" en el enlace se muestra el menú de ejemplo (menu.js) sin tocar la base de datos.
// Es el que usa la página demo.html para enseñárselo a tus clientes.
const MODO_EJEMPLO = new URLSearchParams(location.search).has("ejemplo");
const MODO_DEMO = MODO_EJEMPLO;

firebase.initializeApp(FIREBASE_CONFIG);
const db = firebase.firestore();
const auth = firebase.auth ? firebase.auth() : null; // la página del cliente no carga el login

let negocioSlug = "";      // el negocio abierto ahora
let fotosCache = {};       // { idPlatillo: foto } tal como están guardadas
let ultimoErrorDatos = ""; // por qué falló lo último (para mostrárselo al dueño)

const limpiarSlug = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9-]/g, "");
const slugDeURL = () => limpiarSlug(new URLSearchParams(location.search).get("n")) || NEGOCIO_PRINCIPAL;
const refNegocio = (slug) => db.collection("negocios").doc(slug);
const refFoto = (slug, id) => db.collection("fotos").doc(`${slug}__${id}`);

// ---------- Leer ----------
async function cargarFotos(slug) {
  const snap = await db.collection("fotos").where("negocio", "==", slug).get();
  const fotos = {};
  snap.forEach((d) => { const x = d.data(); if (x.item) fotos[x.item] = x.data; });
  return fotos;
}

// Los campos que solo tú (administrador) puedes cambiar
const estadoPago = (x) => ({ pausado: !!x.pausado, vence: x.vence || "", activoHasta: x.activoHasta || "" });

function unir(doc, fotos) {
  const d = normalizar(doc);
  for (const p of d.menu) p.foto = fotos[p.id] || "";
  return d;
}

// Regresa { negocio, menu }. Si el negocio no existe, regresa uno vacío con noExiste: true
async function cargarDatos(slug) {
  if (MODO_EJEMPLO) { negocioSlug = "ejemplo"; return normalizar(); }
  negocioSlug = limpiarSlug(slug) || negocioSlug || slugDeURL();
  try {
    const snap = await refNegocio(negocioSlug).get();
    if (!snap.exists) return { ...normalizar({ menu: [] }), noExiste: true };
    fotosCache = await cargarFotos(negocioSlug);
    return { ...unir(snap.data(), fotosCache), ...estadoPago(snap.data()) };
  } catch (e) {
    console.error(e);
    return { ...normalizar({ menu: [] }), error: true };
  }
}

// Avisa cuando el dueño guarda cambios (para que el menú del cliente se actualice solo)
function escucharCambios(alCambiar) {
  if (MODO_EJEMPLO) return;
  let primera = true;
  return refNegocio(negocioSlug).onSnapshot(async (snap) => {
    if (primera) { primera = false; return; }        // la primera vez ya la cargamos
    if (!snap.exists || snap.metadata.hasPendingWrites) return;
    fotosCache = await cargarFotos(negocioSlug);
    alCambiar({ ...unir(snap.data(), fotosCache), ...estadoPago(snap.data()) });
  }, (e) => console.error(e));
}

// ---------- Guardar ----------
async function guardarDatos(datos) {
  ultimoErrorDatos = "";
  if (!negocioSlug || !auth || !auth.currentUser) {
    ultimoErrorDatos = "Tu sesión se cerró. Sal y vuelve a entrar.";
    return false;
  }
  // Las fotos van aparte; en el documento principal no
  const menu = datos.menu.map(({ foto, ...resto }) => resto);
  const principal = { negocio: datos.negocio, menu };
  if (JSON.stringify(principal).length > 900000) {
    ultimoErrorDatos = "Tu logo o tu patrón pesan demasiado. Usa imágenes más chicas.";
    return false;
  }

  const lote = db.batch(); // todo se guarda junto, o nada
  lote.set(refNegocio(negocioSlug), { ...principal, actualizado: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });

  const nuevas = {};
  for (const p of datos.menu) if (imgSegura(p.foto)) nuevas[p.id] = p.foto;
  for (const [id, foto] of Object.entries(nuevas))
    if (fotosCache[id] !== foto) lote.set(refFoto(negocioSlug, id), { negocio: negocioSlug, item: id, data: foto });
  for (const id of Object.keys(fotosCache))
    if (!nuevas[id]) lote.delete(refFoto(negocioSlug, id));

  try {
    await lote.commit();
    fotosCache = nuevas;
    return true;
  } catch (e) {
    console.error(e);
    ultimoErrorDatos = e.code === "permission-denied"
      ? "No tienes permiso para cambiar este negocio."
      : "No se pudo guardar. Revisa tu internet e intenta otra vez.";
    return false;
  }
}

async function borrarDatos() {} // en la versión real no se borra nada desde el panel

// ---------- Acceso del dueño ----------
// ---------- Usuarios sin correo ----------
// Los dueños entran con un nombre de usuario. Por dentro, Firebase necesita algo con forma de correo,
// así que "donpepe" se guarda como "donpepe@usuarios.pedidos.invalid". El dominio .invalid está
// reservado: nadie lo puede registrar, así que nunca llega (ni se puede robar) un correo a esas cuentas.
const DOMINIO_USUARIOS = "usuarios.pedidos.invalid";
const limpiarUsuario = (t) => String(t || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/\s+/g, "").replace(/[^a-z0-9._-]/g, "");
const usuarioValido = (u) => /^[a-z0-9][a-z0-9._-]{2,29}$/.test(u);
const aCorreo = (t) => (String(t || "").includes("@") ? String(t).trim().toLowerCase() : limpiarUsuario(t) + "@" + DOMINIO_USUARIOS);
const esCuentaDeUsuario = (correo) => String(correo || "").toLowerCase().endsWith("@" + DOMINIO_USUARIOS);
// Lo que se muestra: "donpepe" o el correo, si es una cuenta vieja con correo
function nombreDeCuenta() {
  const c = (auth && auth.currentUser && auth.currentUser.email) || "";
  return esCuentaDeUsuario(c) ? c.split("@")[0] : c;
}

function mensajeAuth(e) {
  const c = e && e.code;
  if (["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found", "auth/invalid-login-credentials"].includes(c))
    return "Usuario o contraseña incorrectos.";
  if (c === "auth/invalid-email") return "Ese usuario no es válido. Usa solo letras, números, punto o guion.";
  if (c === "auth/email-already-in-use") return "Ese usuario ya existe. Elige otro.";
  if (c === "auth/weak-password") return "La contraseña debe tener al menos 6 caracteres.";
  if (c === "auth/requires-recent-login") return "Por seguridad, sal y vuelve a entrar antes de cambiar la contraseña.";
  if (c === "auth/popup-closed-by-user" || c === "auth/cancelled-popup-request") return "Cerraste la ventana de Google antes de terminar.";
  if (c === "auth/popup-blocked") return "El navegador bloqueó la ventana de Google. Permite ventanas emergentes e intenta otra vez.";
  if (c === "auth/unauthorized-domain") return "Esta página no está autorizada en Firebase (Authentication → Settings → Authorized domains).";
  if (c === "auth/admin-restricted-operation") return "Firebase no deja crear cuentas nuevas. Actívalo en Authentication → Settings → User actions → «Enable create (sign-up)».";
  if (c === "auth/operation-not-allowed") return "Ese tipo de acceso no está activado en Firebase (Authentication → Sign-in method).";
  if (c === "auth/too-many-requests") return "Demasiados intentos. Espera unos minutos.";
  if (c === "auth/network-request-failed") return "No hay internet. Revisa tu conexión.";
  return "No se pudo entrar. Intenta otra vez.";
}

// Firebase tarda un momento en saber si ya habías entrado antes
const authListo = auth
  ? new Promise((listo) => { const quitar = auth.onAuthStateChanged((u) => { quitar(); listo(u); }); })
  : Promise.resolve(null);

async function entrar(usuario, clave) {
  const correo = aCorreo(usuario);
  if (!correo.includes("@") || correo.startsWith("@")) return { ok: false, error: "Escribe tu usuario." };
  try { await auth.signInWithEmailAndPassword(correo, clave); return { ok: true }; }
  catch (e) { return { ok: false, error: mensajeAuth(e) }; }
}

// Cambiar la contraseña (pide la actual para confirmar que eres tú)
async function cambiarClave(actual, nueva) {
  const u = auth && auth.currentUser;
  if (!u) return { ok: false, error: "Entra a tu panel primero." };
  if (String(nueva).length < 6) return { ok: false, error: "La contraseña nueva debe tener al menos 6 caracteres." };
  try {
    await u.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(u.email, actual));
    await u.updatePassword(nueva);
    return { ok: true };
  } catch (e) {
    if (["auth/invalid-credential", "auth/wrong-password", "auth/invalid-login-credentials"].includes(e && e.code))
      return { ok: false, error: "Tu contraseña actual no es correcta." };
    return { ok: false, error: mensajeAuth(e) };
  }
}

// ---------- Solo para el administrador ----------
// Entrar con Google (así tu cuenta queda protegida por la verificación en 2 pasos de Google)
async function entrarConGoogle() {
  try {
    const prov = new firebase.auth.GoogleAuthProvider();
    prov.setCustomParameters({ prompt: "select_account" });
    await auth.signInWithPopup(prov);
    return { ok: true };
  } catch (e) { return { ok: false, error: mensajeAuth(e) }; }
}
async function entroConGoogle() {
  if (!auth || !auth.currentUser) return false;
  try { return (await auth.currentUser.getIdTokenResult()).signInProvider === "google.com"; } catch (e) { return false; }
}
const miCodigo = () => (auth && auth.currentUser ? auth.currentUser.uid : "");

// Crea la cuenta (usuario + contraseña) y el negocio de un cliente, sin sacarte de tu sesión.
// Usa una segunda conexión a Firebase que entra como el cliente solo para crear su negocio.
async function crearClienteNuevo({ usuario, clave, slug, nombre, menuTexto, fotos }) {
  usuario = limpiarUsuario(usuario); slug = limpiarSlug(slug);
  if (!usuarioValido(usuario)) return { ok: false, error: "El usuario debe tener de 3 a 30 letras o números (sin espacios)." };
  if (String(clave).length < 6) return { ok: false, error: "La contraseña debe tener al menos 6 caracteres." };
  if (!/^[a-z0-9-]{3,40}$/.test(slug)) return { ok: false, error: "El enlace debe tener de 3 a 40 letras, números o guiones." };
  if (!String(nombre || "").trim()) return { ok: false, error: "Escribe el nombre del negocio." };
  if ((await refNegocio(slug).get()).exists) return { ok: false, error: "Ese enlace ya lo usa otro negocio. Prueba otro." };
  const otra = firebase.initializeApp(firebase.app().options, "alta-" + Date.now());
  try {
    const cred = await otra.auth().createUserWithEmailAndPassword(aCorreo(usuario), clave);
    const base = normalizar({ menu: [] });
    base.negocio.nombre = String(nombre).trim();
    base.negocio.descripcion = "";
    base.negocio.marca.tira = false;
    // Si traía menú (de una foto o texto), ya se crea con sus platillos
    const leido = menuTexto ? leerMenuDeTexto(menuTexto) : null;
    if (leido && leido.platillos.length) {
      base.menu = armarPlatillos(leido.platillos);
      base.negocio.categorias = [...new Set(base.menu.map((p) => p.cat))];
      if (leido.whatsapp) base.negocio.whatsapp = "52" + leido.whatsapp;
      if (leido.envio !== null) base.negocio.envio = leido.envio;
      if (leido.minimo !== null) base.negocio.minimo = leido.minimo;
    }
    base.menu = base.menu.map(({ foto, ...resto }) => resto);      // las fotos van aparte
    const fs2 = otra.firestore();
    await fs2.collection("negocios").doc(slug)
      .set({ ...base, duenos: [cred.user.uid], creado: firebase.firestore.FieldValue.serverTimestamp() });
    // Fotos recortadas de los platillos (una por documento, como las sube el dueño)
    const ids = new Set(base.menu.map((p) => p.id));
    for (const [id, data] of Object.entries(fotos || {}))
      if (ids.has(id) && imgSegura(data) && data.length < 500000)
        await fs2.collection("fotos").doc(`${slug}__${id}`).set({ negocio: slug, item: id, data });
    await otra.auth().signOut();
    return { ok: true, uid: cred.user.uid, usuario, slug, platillos: base.menu.length };
  } catch (e) {
    console.error(e);
    let error = e && e.code && e.code.startsWith("auth/") ? mensajeAuth(e) : "No se pudo crear el negocio. Revisa tu internet e intenta otra vez.";
    if (error === "No se pudo entrar. Intenta otra vez.") error = "No se pudo crear la cuenta del cliente.";
    return { ok: false, error: error + (e && e.code ? ` (código: ${e.code})` : "") };
  } finally {
    try { await otra.delete(); } catch (e) {}
  }
}

// Pasar un negocio a otra cuenta (por ejemplo, si el dueño perdió su contraseña y se hizo una nueva)
async function darAccesoA(slug, uid) {
  uid = String(uid || "").trim();
  if (!/^[A-Za-z0-9]{20,40}$/.test(uid)) return { ok: false, error: "Ese código no parece válido. Debe ser el que aparece en el panel del dueño." };
  try { await refNegocio(slug).update({ duenos: [uid] }); return { ok: true }; }
  catch (e) { console.error(e); return { ok: false, error: "No se pudo cambiar. Revisa que hayas publicado las reglas nuevas." }; }
}

async function estaDentro() {
  await authListo;
  return !!(auth && auth.currentUser);
}

async function salir() {
  negocioSlug = "";
  if (auth) await auth.signOut();
}

async function recuperarClave(usuario) {
  const correo = aCorreo(usuario);
  if (esCuentaDeUsuario(correo)) return { ok: false, sinCorreo: true };    // las cuentas de usuario no tienen correo
  try { await auth.sendPasswordResetEmail(correo); return { ok: true }; }
  catch (e) { return { ok: false, error: mensajeAuth(e) }; }
}

// ¿Qué negocio es de este dueño? Regresa su enlace, o "" si todavía no tiene
async function miNegocio() {
  const uid = auth.currentUser.uid;
  const snap = await db.collection("negocios").where("duenos", "array-contains", uid).limit(1).get();
  negocioSlug = snap.empty ? "" : snap.docs[0].id;
  return negocioSlug;
}

// Crea un negocio nuevo, vacío, a nombre de quien está dentro
async function crearNegocio(slug, nombre) {
  slug = limpiarSlug(slug);
  if (!/^[a-z0-9-]{3,40}$/.test(slug)) return { ok: false, error: "El enlace debe tener de 3 a 40 letras, números o guiones." };
  try {
    const ref = refNegocio(slug);
    if ((await ref.get()).exists) return { ok: false, error: "Ese enlace ya lo usa otro negocio. Prueba otro." };
    const base = normalizar({ menu: [] });
    base.negocio.nombre = nombre;
    base.negocio.descripcion = "";
    base.negocio.marca.tira = false;
    await ref.set({ ...base, duenos: [auth.currentUser.uid], creado: firebase.firestore.FieldValue.serverTimestamp() });
    negocioSlug = slug;
    return { ok: true };
  } catch (e) {
    console.error(e);
    return { ok: false, error: "No se pudo crear. Revisa tu internet e intenta otra vez." };
  }
}

// El enlace que los clientes abren
const enlaceDelMenu = () => new URL("index.html?n=" + negocioSlug, location.href).href;

// ---------- Directorio de negocios (tiendas.html) ----------
// Solo los que el dueño marcó como "Aparecer en el directorio" y que no estén suspendidos
async function cargarDirectorio() {
  const snap = await db.collection("negocios").where("negocio.publico", "==", true).get();
  const lista = [];
  snap.forEach((d) => {
    const x = d.data();
    const n = { slug: d.id, ...normalizar(x), ...estadoPago(x) };
    if (!suspendido(n)) lista.push(n);
  });
  return lista;
}

// ---------- ¿Esta cuenta es administrador? (para control.html) ----------
// Se vuelve administrador quien tenga un documento en admins/{su uid}. Eso solo se crea a mano en la consola.
async function esAdministrador() {
  if (!auth || !auth.currentUser) return false;
  if (!(await entroConGoogle())) return false;      // el administrador solo entra con Google (las reglas también lo exigen)
  try { return (await db.collection("admins").doc(auth.currentUser.uid).get()).exists; }
  catch (e) { return false; }
}

// ---------- Reportes de errores ----------
// Se guardan en la colección "reportes". Los lees en la consola de Firebase.
async function reportarError({ donde, texto, pasos }) {
  if (!auth || !auth.currentUser) return { ok: false, error: "Entra a tu panel primero para poder mandar el reporte." };
  try {
    await db.collection("reportes").add({
      donde: String(donde).slice(0, 60),
      texto: String(texto).slice(0, 2000),
      pasos: String(pasos || "").slice(0, 2000),
      negocio: negocioSlug || "",
      correo: auth.currentUser.email || "",
      uid: auth.currentUser.uid,
      navegador: navigator.userAgent.slice(0, 300),
      pantalla: `${innerWidth}x${innerHeight}`,
      fecha: firebase.firestore.FieldValue.serverTimestamp(),
    });
    return { ok: true };
  } catch (e) {
    console.error(e);
    return { ok: false, error: "No se pudo mandar. Revisa tu internet o mándalo por WhatsApp." };
  }
}
