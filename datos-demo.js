// =====================================================================
//  datos-demo.js — VERSIÓN DE PRUEBA (sin internet, sin Firebase)
//  Guarda en el navegador. Sirve para probar sin tocar la base de datos real.
//  Para usarla: en index.html y admin.html, en la línea del script
//  que carga "datos.js", cámbialo por "datos-demo.js".
//
//  ⚠️ Los cambios solo se ven en ESE navegador, y la contraseña está aquí escrita.
// =====================================================================

const MODO_DEMO = true;
const LLAVE_DATOS = "datos-negocio";
const CLAVE_DEMO = "1234";
let negocioSlug = "demo";
let ultimoErrorDatos = "";

async function cargarDatos() {
  try {
    const s = localStorage.getItem(LLAVE_DATOS);
    if (s) return normalizar(JSON.parse(s));
  } catch (e) {}
  return normalizar();
}

async function guardarDatos(datos) {
  ultimoErrorDatos = "";
  try { localStorage.setItem(LLAVE_DATOS, JSON.stringify(datos)); return true; }
  catch (e) { ultimoErrorDatos = "Ya no cabe en el modo demo. Quita algunas fotos o usa imágenes más chicas."; return false; }
}

async function borrarDatos() {
  try { localStorage.removeItem(LLAVE_DATOS); } catch (e) {}
}

// Si el dueño guarda en otra pestaña, esta se entera
function escucharCambios(alCambiar) {
  window.addEventListener("storage", async (e) => {
    if (e.key === LLAVE_DATOS) alCambiar(await cargarDatos());
  });
}

// ---------- Acceso (demo: cualquier correo, contraseña 1234) ----------
async function entrar(correo, clave) {
  if (clave !== CLAVE_DEMO) return { ok: false, error: "Contraseña incorrecta. En el demo es 1234." };
  try { sessionStorage.setItem("admin", "1"); } catch (e) {}
  return { ok: true };
}
async function estaDentro() {
  try { return sessionStorage.getItem("admin") === "1"; } catch (e) { return false; }
}
async function salir() {
  try { sessionStorage.removeItem("admin"); } catch (e) {}
}
async function recuperarClave() {
  return { ok: false, error: "En el demo no se mandan correos. La contraseña es 1234." };
}
async function reportarError(reporte) {
  try {
    const lista = JSON.parse(localStorage.getItem("reportes-demo") || "[]");
    lista.push({ ...reporte, fecha: new Date().toISOString() });
    localStorage.setItem("reportes-demo", JSON.stringify(lista));
  } catch (e) {}
  return { ok: true };
}
async function miNegocio() { return "demo"; }
async function cargarDirectorio() { return [{ slug: "demo", ...(await cargarDatos()) }]; }
async function esAdministrador() { return false; }
async function crearNegocio() { return { ok: true }; }
const enlaceDelMenu = () => new URL("index.html", location.href).href;

// ---------- Cuentas (en el modo demo no hacen nada de verdad) ----------
const limpiarUsuario = (t) => String(t || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
const usuarioValido = (u) => /^[a-z0-9][a-z0-9._-]{2,29}$/.test(u);
const nombreDeCuenta = () => "demo";
const miCodigo = () => "codigo-demo";
async function cambiarClave() { return { ok: false, error: "En el modo demo no se cambian contraseñas." }; }
async function entrarConGoogle() { return { ok: false, error: "El panel de control no funciona en el modo demo." }; }
async function entroConGoogle() { return false; }
async function crearClienteNuevo() { return { ok: false, error: "No disponible en el modo demo." }; }
async function darAccesoA() { return { ok: false, error: "No disponible en el modo demo." }; }
