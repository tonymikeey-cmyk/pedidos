// =====================================================================
//  comun.js — HERRAMIENTAS QUE USAN LAS DOS PÁGINAS (menú y panel)
// =====================================================================

// Versión del código: cámbiala en cada actualización (y el ?v= en los .html) para saber cuál está en línea
const VERSION = "30 nov 2026 · 21:00";

const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const DIAS_CORTOS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

// ---------- Fechas (como texto "2026-12-05", para no pelear con zonas horarias) ----------
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const aISO = (t) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
const hoyISO = () => aISO(new Date());
const deISO = (iso) => { const [y, m, d] = String(iso).split("-").map(Number); return new Date(y, m - 1, d); };
const fechaValida = (iso) => /^\d{4}-\d{2}-\d{2}$/.test(String(iso)) && aISO(deISO(iso)) === iso;
function sumarMeses(iso, n) {        // 31 ene + 1 mes = 28 feb (no se brinca al 3 de marzo)
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(y, m - 1 + n, 1);
  const ultimo = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  return aISO(new Date(t.getFullYear(), t.getMonth(), Math.min(d, ultimo)));
}
const sumarDias = (iso, n) => { const t = deISO(iso); t.setDate(t.getDate() + n); return aISO(t); };
const diasEntre = (a, b) => Math.round((Date.UTC(...b.split("-").map((x, i) => Number(x) - (i === 1 ? 1 : 0))) - Date.UTC(...a.split("-").map((x, i) => Number(x) - (i === 1 ? 1 : 0)))) / 864e5);
const fechaBonita = (iso) => { if (!fechaValida(iso)) return "—"; const [y, m, d] = iso.split("-").map(Number); return `${d} ${MESES[m - 1]} ${y}`; };

// ¿El menú está apagado? (pausado a mano por ti, o se pasó la fecha de pago + días de gracia)
const suspendido = (d) => !!(d && (d.pausado || (fechaValida(d.activoHasta) && hoyISO() > d.activoHasta)));

// ---------- Promociones del día ----------
// p.dias = [] → todos los días.  p.dias = [1] → solo lunes.  (0 = domingo ... 6 = sábado)
const esDelDia = (p) => Array.isArray(p.dias) && p.dias.length > 0 && p.dias.length < 7;
const disponibleHoy = (p, fecha = new Date()) => !esDelDia(p) || p.dias.includes(fecha.getDay());
const diaPlural = (d) => (d === 6 ? "sábados" : d === 0 ? "domingos" : DIAS[d].toLowerCase());
function textoDias(p) {
  const d = [1, 2, 3, 4, 5, 6, 0].filter((x) => (p.dias || []).includes(x)); // de lunes a domingo
  if (d.length === 1) return "Solo los " + diaPlural(d[0]);
  const cortos = d.map((x) => DIAS_CORTOS[x]);
  return "Solo " + cortos.slice(0, -1).join(", ") + " y " + cortos[cortos.length - 1];
}

// ---------- Texto y dinero ----------
const dinero = (n) => "$" + Number(n || 0).toLocaleString("es-MX");

// Evita que un texto se interprete como HTML
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Solo aceptamos imágenes guardadas como "data:image/..." (las que sube el dueño)
const imgSegura = (s) => (typeof s === "string" && s.startsWith("data:image/") ? s : "");
const colorSeguro = (c, otro) => (/^#[0-9a-f]{6}$/i.test(c) ? c : otro);

// ---------- Completar datos (por si vienen de una versión anterior) ----------
function normalizar(d) {
  const base = structuredClone({ negocio: NEGOCIO, menu: MENU });
  const viejo = (d && d.negocio) || {};
  const n = { ...base.negocio, ...viejo };
  n.marca = { ...base.negocio.marca, ...(viejo.marca || {}) };
  if (!Array.isArray(n.horas) || n.horas.length !== 7) n.horas = base.negocio.horas;
  if (!["auto", "abierto", "cerrado"].includes(n.modo)) n.modo = viejo.abierto === false ? "cerrado" : "abierto";
  delete n.abierto; delete n.horario;

  const menu = (Array.isArray(d && d.menu) ? d.menu : base.menu).map((p) => ({
    desc: "", tipo: "auto", color: "#c0603a", agotado: false, foto: "", opciones: [], dias: [], ...p,
  }));
  const usadas = [...new Set(menu.map((p) => p.cat))];
  const orden = Array.isArray(n.categorias) ? n.categorias : [];
  n.categorias = [...orden.filter((c) => usadas.includes(c)), ...usadas.filter((c) => !orden.includes(c))];
  return { negocio: n, menu };
}

// ---------- Precios con opciones ----------
// sel es una lista por grupo con los números de opción elegidos. Ej. [[1]] = grupo 0, opción 1
const minGrupo = (g) => (g.valores.length ? Math.min(...g.valores.map((v) => Number(v.p) || 0)) : 0);

function precioUnidad(p, sel) {
  let total = Number(p.precio) || 0;
  (p.opciones || []).forEach((g, gi) => {
    for (const vi of sel[gi] || []) total += Number(g.valores[vi]?.p) || 0;
  });
  return total;
}

function nombreSel(p, sel) {
  const partes = [];
  (p.opciones || []).forEach((g, gi) => {
    for (const vi of sel[gi] || []) if (g.valores[vi]) partes.push(g.valores[vi].n);
  });
  return partes.join(", ");
}

// ¿Cuántas opciones hay que elegir en un grupo de "Elige varias"? null = las que quiera.
//   g.limite = "libre"  → las que quiera
//   g.limite = "fijo"   → exactamente g.cuantos (ej. "Elige 2 salsas")
//   g.limite = "segun"  → depende de lo que eligió en el grupo g.ref (cada opción de ese grupo trae v.cant)
//                         ej. "2 ingredientes" (cant: 2) → elige 2 ingredientes
function limiteGrupo(p, gi, sel) {
  const g = (p.opciones || [])[gi];
  if (!g || g.tipo !== "varias") return null;
  let n = null;
  if (g.limite === "fijo") n = Math.max(0, Number(g.cuantos) || 0);
  if (g.limite === "segun") {
    const c = p.opciones[g.ref];
    if (!c || c.tipo !== "una") return null;
    const vi = (sel[g.ref] || [])[0];
    n = vi === undefined ? 0 : Math.max(0, Number(c.valores[vi] && c.valores[vi].cant) || 0);
  }
  return n === null ? null : Math.min(n, g.valores.length); // nunca más de las que existen
}

// ¿Lo elegido es válido? (el dueño pudo cambiar las opciones, o faltan por elegir)
function selValida(p, sel) {
  const ops = p.opciones || [];
  return ops.every((g, gi) => {
    const s = sel[gi] || [];
    if (!s.every((vi) => vi < g.valores.length)) return false;
    if (g.tipo === "una") return s.length === 1 || g.valores.length === 0;
    const n = limiteGrupo(p, gi, sel);
    return n === null || s.length === n;
  });
}

function precioDesde(p) {
  const ops = p.opciones || [];
  const minimo = (Number(p.precio) || 0) + ops.reduce((s, g) => s + (g.tipo === "una" ? minGrupo(g) : 0), 0);
  const varia = ops.some((g) => g.valores.some((v) => (Number(v.p) || 0) > (g.tipo === "una" ? minGrupo(g) : 0)));
  return (varia ? "Desde " : "") + dinero(minimo);
}

// ---------- Horario: ¿está abierto ahorita? ----------
const aMin = (t) => {
  const [h, m] = String(t || "").split(":").map(Number);
  return Number.isFinite(h) ? h * 60 + (m || 0) : null;
};
const hora = (t) => { const [h, m] = String(t).split(":"); return `${Number(h)}:${m}`; };

function rango(hd) {
  if (!hd || !hd.abre || !hd.cierra) return null;
  const a = aMin(hd.abre), c = aMin(hd.cierra);
  return a === null || c === null || a === c ? null : { a, c, hd };
}

function estadoHorario(n, ahora = new Date()) {
  if (n.modo === "cerrado") return { abierto: false, texto: "Cerrado por ahora", abre: "" };
  if (n.modo === "abierto") return { abierto: true, texto: "Abierto ahora", abre: "" };

  const d = ahora.getDay(), m = ahora.getHours() * 60 + ahora.getMinutes();
  const hoy = rango(n.horas[d]), ayer = rango(n.horas[(d + 6) % 7]);

  // Turno que empezó ayer y termina después de medianoche
  if (ayer && ayer.a > ayer.c && m < ayer.c)
    return { abierto: true, texto: `Abierto · cierra a las ${hora(ayer.hd.cierra)}`, abre: "" };
  if (hoy && (hoy.a < hoy.c ? m >= hoy.a && m < hoy.c : m >= hoy.a))
    return { abierto: true, texto: `Abierto · cierra a las ${hora(hoy.hd.cierra)}`, abre: "" };
  if (hoy && m < hoy.a)
    return { abierto: false, texto: `Cerrado · abre hoy a las ${hora(hoy.hd.abre)}`, abre: `Abrimos hoy a las ${hora(hoy.hd.abre)}` };
  for (let i = 1; i <= 7; i++) {
    const r = rango(n.horas[(d + i) % 7]);
    if (r) {
      const cuando = i === 1 ? "mañana" : "el " + DIAS[(d + i) % 7].toLowerCase();
      return { abierto: false, texto: `Cerrado · abre ${cuando} a las ${hora(r.hd.abre)}`, abre: `Abrimos ${cuando} a las ${hora(r.hd.abre)}` };
    }
  }
  return { abierto: false, texto: "Cerrado", abre: "" };
}

// ---------- Colores de la marca ----------
function lum(hex) {
  const h = String(hex).replace("#", "");
  if (!/^[0-9a-f]{6}$/i.test(h)) return 1;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contraste = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const OSCURO = "#1f1a14", CLARO = "#fffaf2";
const tintaSobre = (c) => (contraste(c, OSCURO) >= contraste(c, CLARO) ? OSCURO : CLARO);

const VARS_MARCA = ["--bg", "--ink", "--soft", "--masa", "--band-ink", "--husk", "--chile", "--on-acc", "--line", "--card"];

// Pinta los colores y el patrón de la marca sobre un elemento (la página o la vista previa)
function aplicarMarca(el, m) {
  for (const v of VARS_MARCA) el.style.removeProperty(v);
  el.style.removeProperty("color-scheme");
  if (!m.porDefecto) {
    const fondo = colorSeguro(m.fondo, "#ffffff");
    const principal = colorSeguro(m.principal, "#f4c542");
    const acento = colorSeguro(m.acento, "#b82d17");
    const ink = tintaSobre(fondo), oscuro = ink === CLARO;
    const s = (k, v) => el.style.setProperty(k, v);
    // Fondos muy claros se ven deslumbrantes: los oscurecemos un poco
    s("--bg", oscuro ? fondo : `color-mix(in srgb, ${fondo} 91%, #3a2e22)`);
    s("--ink", ink);
    s("--soft", `color-mix(in srgb, ${ink} 64%, ${fondo})`);
    s("--masa", principal);
    s("--band-ink", tintaSobre(principal));
    s("--chile", acento);
    s("--on-acc", tintaSobre(acento));
    s("--card", oscuro ? `color-mix(in srgb, ${fondo} 90%, #ffffff)` : `color-mix(in srgb, ${fondo} 97%, #3a2e22)`);
    s("--line", `color-mix(in srgb, ${ink} 14%, ${fondo})`);
    s("--husk", `color-mix(in srgb, ${principal} 30%, ${fondo})`);
    el.style.colorScheme = oscuro ? "dark" : "light";
  }
  const pat = imgSegura(m.patron);
  const fuente = FUENTES[m.fuente] ? m.fuente : "baloo";
  cargarFuente(fuente);
  el.style.setProperty("--display", `"${FUENTES[fuente].familia}"`);
  el.dataset.fuente = fuente;

  if (pat) {
    el.style.setProperty("--patron", `url("${pat}")`);
    el.style.setProperty("--patron-tam", (Number(m.patronTam) || 120) + "px");
    el.style.setProperty("--patron-op", String(m.patronOpacidad ?? 0.15));
  } else {
    for (const v of ["--patron", "--patron-tam", "--patron-op"]) el.style.removeProperty(v);
  }
}

// ---------- Dibujos para platillos sin foto ----------
// tipo "auto" = el dibujo se elige solo leyendo el nombre del platillo.
const TIPOS_DIBUJO = [
  ["auto", "Automático (según el nombre)"], ["plato", "Plato"], ["taco", "Taco"], ["hamburguesa", "Hamburguesa"],
  ["pizza", "Pizza"], ["torta", "Torta"], ["tazon", "Tazón / sopa"], ["ensalada", "Ensalada"], ["papas", "Papas"],
  ["elote", "Elote"], ["chips", "Totopos / chips"], ["vaso", "Bebida fría"], ["cafe", "Café / bebida caliente"],
  ["pastel", "Pastel"], ["postre", "Postre"], ["caja", "Para llevar / combo"],
];

// Palabras → dibujo. El orden importa: "Tamal de elote" es tamal, "Taco de papa" es taco.
const PALABRAS_DIBUJO = [
  ["tamal", ["tamal", "tamales"]],
  ["pizza", ["pizza"]],
  ["hamburguesa", ["hamburguesa", "burger"]],
  ["torta", ["torta", "sandwich", "sandwitch", "baguette", "lonche", "guajolota", "hot dog", "hotdog", "jocho"]],
  ["taco", ["taco", "pastor", "suadero", "birria", "barbacoa", "carnitas", "gringa", "quesadilla", "flauta", "burrito", "burro"]],
  ["pastel", ["pastel", "cheesecake", "rebanada", "pay de", "tarta"]],
  ["postre", ["cupcake", "panque", "postre", "dona", "galleta", "helado", "flan", "gelatina", "churro", "brownie", "crepa", "nieve", "paleta"]],
  ["cafe", ["cafe", "capuchino", "cappuccino", "latte", "espresso", "americano", "chocolate caliente", "te", "atole", "champurrado"]],
  ["vaso", ["agua", "refresco", "jugo", "horchata", "jamaica", "limonada", "naranjada", "licuado", "malteada", "smoothie", "frappe", "cerveza", "michelada", "soda", "coca", "bebida"]],
  ["papas", ["papas", "fries", "salchipapa", "papa frita", "papas a la francesa"]],
  ["chips", ["nachos", "totopos", "chips", "doritos", "tostitos", "botana", "frituras", "palomitas"]],
  ["elote", ["elote", "esquite", "maiz", "corn"]],
  ["ensalada", ["ensalada", "salad", "verduras"]],
  ["tazon", ["pozole", "sopa", "caldo", "menudo", "ramen", "consome", "crema de", "frijoles charros", "bowl", "tazon", "birria en caldo", "cereal", "chili"]],
  ["caja", ["combo", "paquete", "charola", "docena", "para llevar", "kit"]],
];

function tipoDesdeNombre(texto) {
  // Comparamos palabras completas (o su inicio, para plurales): "elote" no debe confundirse con "té"
  const limpio = String(texto || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const palabras = limpio.split(" ");
  const t = " " + limpio + " ";
  const coincide = (w) => {
    w = w.trim();
    if (w.includes(" ")) return t.includes(" " + w);                 // frase: "pay de", "hot dog"
    if (w.length <= 3) return palabras.includes(w);                  // cortas: "te"
    return palabras.some((x) => x.startsWith(w));                    // "taco" encuentra "tacos"
  };
  for (const [tipo, lista] of PALABRAS_DIBUJO) if (lista.some(coincide)) return tipo;
  return "plato";
}

const tipoDibujo = (p) => (!p.tipo || p.tipo === "auto" ? tipoDesdeNombre(p.nombre + " " + (p.cat || "")) : p.tipo);

function dibujo(p, cls = "thumb") {
  const c = esc(colorSeguro(p.color, "#c0603a"));
  const abre = `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true">`;
  const D = {
    tamal: `
      <path d="M6 38 C16 16 48 14 58 24 C50 44 22 50 6 38Z" fill="#d6b277"/>
      <path d="M6 38 C22 46 48 40 58 24 C50 44 22 50 6 38Z" fill="#b48a4e"/>
      <path d="M15 35 C23 24 44 22 50 27 C44 37 26 40 15 35Z" fill="#f6dc8a"/>
      <ellipse cx="33" cy="31" rx="9" ry="3.5" fill="${c}" transform="rotate(-10 33 31)"/>`,
    taco: `
      <path d="M6 44 C6 18 58 18 58 44 Z" fill="#efcd7a"/>
      <path d="M11 42 C13 27 51 27 53 42 Z" fill="#8a4a24"/>
      <path d="M13 35 q4 -6 8 -1 q4 -6 8 0 q4 -6 8 0 q4 -6 8 0 q3 -5 6 1" stroke="#5f9e3a" stroke-width="4.5" fill="none" stroke-linecap="round"/>
      <circle cx="22" cy="36" r="2" fill="#fff8ec"/><circle cx="34" cy="34" r="2" fill="#fff8ec"/><circle cx="44" cy="37" r="2" fill="#fff8ec"/>
      <circle cx="28" cy="38" r="1.8" fill="#d9472b"/><circle cx="40" cy="39" r="1.8" fill="#d9472b"/>
      <path d="M6 44 C6 55 58 55 58 44 C52 50 12 50 6 44Z" fill="#dcae55"/>`,
    hamburguesa: `
      <path d="M10 30 C10 13 54 13 54 30 Z" fill="#d99a4e"/>
      <ellipse cx="24" cy="21" rx="1.6" ry="1" fill="#f6e3b8"/><ellipse cx="33" cy="18" rx="1.6" ry="1" fill="#f6e3b8"/><ellipse cx="42" cy="22" rx="1.6" ry="1" fill="#f6e3b8"/><ellipse cx="30" cy="25" rx="1.6" ry="1" fill="#f6e3b8"/>
      <path d="M8 32 q4 3 8 0 q4 3 8 0 q4 3 8 0 q4 3 8 0 q4 3 8 0 q4 3 8 0" stroke="#5f9e3a" stroke-width="4" fill="none" stroke-linecap="round"/>
      <path d="M12 34 h40 l-6 6 h-28z" fill="#f2c230"/>
      <rect x="9" y="36" width="46" height="8" rx="4" fill="#6b3b22"/>
      <path d="M10 46 h44 v2 a6 6 0 0 1 -6 6 h-32 a6 6 0 0 1 -6 -6z" fill="#cf8d43"/>`,
    pizza: `
      <path d="M32 58 L9 15 Q32 4 55 15 Z" fill="#f3c05a"/>
      <path d="M9 15 Q32 4 55 15 L52 21 Q32 11 12 21 Z" fill="#c98a3e"/>
      <circle cx="26" cy="26" r="4.5" fill="#b8321e"/><circle cx="38" cy="28" r="4.5" fill="#b8321e"/><circle cx="32" cy="41" r="4" fill="#b8321e"/>
      <circle cx="30" cy="33" r="1.6" fill="#5f9e3a"/><circle cx="40" cy="20" r="1.6" fill="#5f9e3a"/><circle cx="24" cy="19" r="1.4" fill="#5f9e3a"/>`,
    torta: `
      <path d="M8 33 C8 18 56 18 56 33 Z" fill="#dba25a"/>
      <path d="M20 22 l4 6 M32 20 l2 7 M44 22 l-2 6" stroke="#b97d3a" stroke-width="2" stroke-linecap="round"/>
      <path d="M8 35 q4 3 8 0 q4 3 8 0 q4 3 8 0 q4 3 8 0 q4 3 8 0 q4 3 8 0" stroke="#5f9e3a" stroke-width="4" fill="none" stroke-linecap="round"/>
      <rect x="9" y="37" width="46" height="4" rx="2" fill="#d9472b"/>
      <rect x="9" y="41" width="46" height="4" rx="2" fill="${c}"/>
      <path d="M8 46 h48 v2 a6 6 0 0 1 -6 6 h-36 a6 6 0 0 1 -6 -6z" fill="#cf9550"/>`,
    tazon: `
      <path d="M22 16 q-3 -4 0 -8 M32 16 q-3 -4 0 -8 M42 16 q-3 -4 0 -8" stroke="#d8cfc2" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      <path d="M7 30 h50 a25 22 0 0 1 -50 0z" fill="#e9e2d6"/>
      <path d="M7 30 h50 a25 22 0 0 1 -2 8 h-46 a25 22 0 0 1 -2 -8z" fill="#d8cfc2"/>
      <ellipse cx="32" cy="30" rx="25" ry="6" fill="${c}"/>
      <circle cx="24" cy="29" r="2.4" fill="#fff8ec"/><circle cx="38" cy="31" r="2" fill="#5f9e3a"/><circle cx="31" cy="28" r="1.8" fill="#f2c230"/>`,
    ensalada: `
      <path d="M7 34 h50 a25 20 0 0 1 -50 0z" fill="#f4efe6"/>
      <ellipse cx="20" cy="30" rx="10" ry="6" fill="#5f9e3a" transform="rotate(-20 20 30)"/>
      <ellipse cx="42" cy="29" rx="11" ry="6" fill="#7bb84a" transform="rotate(18 42 29)"/>
      <ellipse cx="31" cy="25" rx="10" ry="6" fill="#4f8a2f"/>
      <circle cx="27" cy="32" r="4" fill="#d9472b"/><circle cx="38" cy="33" r="3.5" fill="#d9472b"/>
      <circle cx="33" cy="30" r="2.2" fill="#f2c230"/>`,
    papas: `
      <rect x="20" y="10" width="5" height="26" rx="2" fill="#f2c230" transform="rotate(-10 22 23)"/>
      <rect x="27" y="7" width="5" height="28" rx="2" fill="#f5cf45"/>
      <rect x="34" y="9" width="5" height="27" rx="2" fill="#f2c230" transform="rotate(8 36 22)"/>
      <rect x="41" y="13" width="5" height="23" rx="2" fill="#f5cf45" transform="rotate(14 43 24)"/>
      <rect x="23" y="14" width="5" height="22" rx="2" fill="#e8b520" transform="rotate(4 25 25)"/>
      <path d="M16 28 h32 l-4 28 h-24z" fill="${c}"/>
      <path d="M16 28 q16 8 32 0" stroke="#ffffff" stroke-opacity=".5" stroke-width="2" fill="none"/>`,
    elote: `
      <path d="M14 58 C10 40 20 30 30 28 C26 38 24 48 24 58Z" fill="#6f9e34"/>
      <path d="M50 58 C54 40 44 30 34 28 C38 38 40 48 40 58Z" fill="#5f8a2c"/>
      <rect x="23" y="6" width="18" height="44" rx="9" fill="#f2c230"/>
      <path d="M26 14 h12 M25 20 h14 M25 26 h14 M25 32 h14 M25 38 h14 M26 44 h12 M29 8 v40 M35 8 v40" stroke="#d99a1a" stroke-width="1.6"/>
      <rect x="29" y="50" width="6" height="10" rx="3" fill="#c9a26a"/>`,
    chips: `
      <ellipse cx="32" cy="48" rx="26" ry="8" fill="#e9e2d6"/>
      <path d="M8 46 L22 16 L32 44Z" fill="#e9b44c"/><path d="M22 16 L32 44 L26 45Z" fill="#d59a2e"/>
      <path d="M28 44 L40 12 L52 42Z" fill="#f0c25a"/><path d="M40 12 L52 42 L46 43Z" fill="#d9a43a"/>
      <path d="M18 46 L36 24 L44 46Z" fill="#efbd52"/>
      <ellipse cx="48" cy="48" rx="9" ry="5" fill="${c}"/>
      <circle cx="17" cy="30" r="1.2" fill="#c98a3e"/><circle cx="41" cy="26" r="1.2" fill="#c98a3e"/>`,
    cafe: `
      <path d="M22 16 q-3 -4 0 -8 M30 16 q-3 -4 0 -8 M38 16 q-3 -4 0 -8" stroke="#d8cfc2" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      <ellipse cx="30" cy="54" rx="24" ry="5" fill="#d8cfc2"/>
      <path d="M44 28 a9 9 0 0 1 0 18" stroke="#fbf7ee" stroke-width="5" fill="none"/>
      <path d="M12 22 h36 v20 a12 12 0 0 1 -12 12 h-12 a12 12 0 0 1 -12 -12z" fill="#fbf7ee"/>
      <ellipse cx="30" cy="22" rx="18" ry="4" fill="#6b3b22"/>
      <path d="M17 30 v10" stroke="#e9e2d6" stroke-width="3" stroke-linecap="round"/>`,
    vaso: `
      <path d="M37 6 l-3 14" stroke="#e9e2d6" stroke-width="3" stroke-linecap="round"/>
      <path d="M19 22 h26 l-3.5 30 a4 4 0 0 1 -4 3.5 h-11 a4 4 0 0 1 -4 -3.5z" fill="#fbf7ee"/>
      <path d="M20.2 32 h23.6 l-2.3 20 a4 4 0 0 1 -4 3.5 h-11 a4 4 0 0 1 -4 -3.5z" fill="${c}"/>
      <rect x="16" y="17" width="32" height="6" rx="3" fill="#e9e2d6"/>
      <path d="M24 37 v12" stroke="#ffffff" stroke-opacity=".35" stroke-width="3" stroke-linecap="round"/>`,
    pastel: `
      <path d="M8 28 L44 16 L56 28 Z" fill="#fbe7ef"/>
      <path d="M8 28 H56 V50 H8Z" fill="#f3d9b0"/>
      <rect x="8" y="35" width="48" height="4" fill="${c}"/><rect x="8" y="44" width="48" height="3" fill="${c}"/>
      <path d="M8 28 H56 v3 q-4 4 -8 0 q-4 4 -8 0 q-4 4 -8 0 q-4 4 -8 0 q-4 4 -8 0 q-4 4 -8 0z" fill="#fff4f8"/>
      <circle cx="42" cy="20" r="4" fill="#c8102e"/>`,
    postre: `
      <path d="M17 34 h30 l-4 20 h-22z" fill="#f3e3c8"/>
      <path d="M22 34 l2 20 M30 34 l.6 20 M38 34 l-1 20" stroke="#dcc6a2" stroke-width="2"/>
      <path d="M14 35 C12 26 20 22 24 22 C24 14 40 14 41 21 C47 21 52 27 50 35Z" fill="${c}"/>
      <path d="M20 30 C24 27 28 31 32 28 C36 25 40 30 45 28" stroke="#ffffff" stroke-opacity=".45" stroke-width="2.5" fill="none" stroke-linecap="round"/>
      <circle cx="33" cy="14" r="4" fill="#c8102e"/>`,
    caja: `
      <path d="M14 24 h36 l-3 30 a3 3 0 0 1 -3 2.6 h-24 a3 3 0 0 1 -3 -2.6z" fill="#e7d3b0"/>
      <path d="M14 24 l6 -8 h24 l6 8z" fill="#d4b98c"/>
      <path d="M26 16 C26 8 38 8 38 16" stroke="#a8824c" stroke-width="2.5" fill="none"/>
      <circle cx="32" cy="39" r="7" fill="${c}"/><path d="M29 39 l2 2 l4 -4" stroke="#ffffff" stroke-width="2" fill="none" stroke-linecap="round"/>`,
    plato: `
      <ellipse cx="32" cy="41" rx="27" ry="12" fill="#f4efe6"/><ellipse cx="32" cy="39" rx="19" ry="7.5" fill="#e3dccf"/>
      <path d="M17 38 C18 26 46 24 47 37 C41 42 23 43 17 38Z" fill="${c}"/>
      <circle cx="26" cy="32" r="2.6" fill="#fbf7ee" fill-opacity=".85"/><circle cx="35" cy="30" r="2" fill="#fbf7ee" fill-opacity=".85"/>
      <path d="M38 34 q3 -3 6 -1" stroke="#6f9e34" stroke-width="2.4" fill="none" stroke-linecap="round"/>`,
  };
  return abre + (D[tipoDibujo(p)] || D.plato) + `</svg>`;
}

// ---------- Estilos listos (los usan el panel y la página demo) ----------
const ESTILOS_LISTOS = [
  { nombre: "Maíz",       porDefecto: true,  principal: "#cdb26c", acento: "#8f3f2b", fondo: "#e8e2d7", fuente: "baloo",    tira: true },
  { nombre: "Taquería",   porDefecto: false, principal: "#1b4332", acento: "#d62828", fondo: "#f1ede4", fuente: "bebas",    tira: false },
  { nombre: "Mariscos",   porDefecto: false, principal: "#0b3c5d", acento: "#d9480f", fondo: "#e9eef0", fuente: "poppins",  tira: false },
  { nombre: "Pastelería", porDefecto: false, principal: "#f9d5dd", acento: "#9d174d", fondo: "#f3eaec", fuente: "pacifico", tira: false },
  { nombre: "Cafetería",  porDefecto: false, principal: "#2c1810", acento: "#9c5f2a", fondo: "#ece4d9", fuente: "playfair", tira: false },
  { nombre: "Noche",      porDefecto: false, principal: "#111111", acento: "#ffc53d", fondo: "#18181b", fuente: "bebas",    tira: false },
  { nombre: "Huerta",     porDefecto: false, principal: "#d6e2cf", acento: "#2f6b3a", fondo: "#eef0ea", fuente: "poppins",  tira: false },
  { nombre: "Sencillo",   porDefecto: false, principal: "#f4f3f0", acento: "#111111", fondo: "#e6e5e1", fuente: "poppins",  tira: false },
];

// Fondos con patrón ya hechos (dibujos SVG pequeñitos que se repiten)
const svgFondo = (cuerpo, t) => "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${t}' height='${t}' viewBox='0 0 ${t} ${t}'>${cuerpo}</svg>`);
const PATRONES_LISTOS = [
  { nombre: "Sin patrón", patron: "" },
  { nombre: "Puntos", patron: svgFondo("<circle cx='6' cy='6' r='2.2' fill='#000'/><circle cx='18' cy='18' r='2.2' fill='#000'/>", 24), tam: 26 },
  { nombre: "Rayas", patron: svgFondo("<path d='M-4 4 L4 -4 M0 24 L24 0 M20 28 L28 20' stroke='#000' stroke-width='3'/>", 24), tam: 22 },
  { nombre: "Chiles", patron: svgFondo("<path d='M14 30 C10 20 18 10 30 8 C24 14 20 22 22 32 Z' fill='#b8321e'/><path d='M30 8 q4 -4 2 -7' stroke='#4f7a2a' stroke-width='2.5' fill='none'/><circle cx='44' cy='40' r='3' fill='#4f7a2a'/>", 56), tam: 70 },
  { nombre: "Cuadros", patron: svgFondo("<rect width='16' height='16' fill='#000'/><rect x='16' y='16' width='16' height='16' fill='#000'/>", 32), tam: 28 },
];

// ---------- Letra de los títulos ----------
const FUENTES = {
  baloo:    { nombre: "Divertida", familia: "Baloo 2",          url: "Baloo+2:wght@800" },
  bebas:    { nombre: "Rótulo",    familia: "Bebas Neue",       url: "Bebas+Neue" },
  playfair: { nombre: "Elegante",  familia: "Playfair Display", url: "Playfair+Display:wght@700;800" },
  poppins:  { nombre: "Moderna",   familia: "Poppins",          url: "Poppins:wght@700;800" },
  pacifico: { nombre: "A mano",    familia: "Pacifico",         url: "Pacifico" },
};

function cargarFuente(clave) {
  const f = FUENTES[clave];
  if (!f || document.querySelector(`link[data-fuente="${clave}"]`)) return;
  const l = document.createElement("link");
  l.rel = "stylesheet";
  l.href = `https://fonts.googleapis.com/css2?family=${f.url}&display=swap`;
  l.dataset.fuente = clave;
  document.head.appendChild(l);
}

// Foto si la hay; si no, el dibujo
function miniatura(p, cls = "thumb") {
  const f = imgSegura(p.foto);
  return f ? `<img class="${cls}" src="${esc(f)}" alt="">` : dibujo(p, cls);
}

// ---------- Fotos: hacerlas chiquitas antes de guardarlas ----------
// Un celular toma fotos de 3–5 MB. Las reducimos a ~50 KB para que carguen rápido.
function comprimirImagen(file, max, formato = "image/jpeg", calidad = 0.75) {
  return new Promise((ok, mal) => {
    const lector = new FileReader();
    lector.onerror = () => mal(new Error("No se pudo leer el archivo."));
    lector.onload = () => {
      const img = new Image();
      img.onerror = () => mal(new Error("Ese archivo no es una imagen."));
      img.onload = () => {
        const r = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * r));
        c.height = Math.max(1, Math.round(img.height * r));
        const ctx = c.getContext("2d");
        if (formato === "image/jpeg") { ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, c.width, c.height); }
        ctx.drawImage(img, 0, 0, c.width, c.height);
        ok(c.toDataURL(formato, calidad));
      };
      img.src = lector.result;
    };
    lector.readAsDataURL(file);
  });
}

// ---------- Botón "← Volver" ----------
// Cualquier enlace con data-volver regresa a la página anterior del sitio;
// si llegaste directo (sin página anterior), va a la página que diga data-volver.
document.addEventListener("click", (e) => {
  const a = e.target.closest && e.target.closest("[data-volver]");
  if (!a) return;
  let delSitio = false;
  try { delSitio = !!document.referrer && new URL(document.referrer).origin === location.origin; } catch (err) {}
  if (delSitio && history.length > 1) { e.preventDefault(); history.back(); }
});

// =====================================================================
//  TUTORIAL GUIADO (lo usan el panel del dueño y el panel de control)
//  pasos: [{ el: "#selector" (o null = centro), titulo, texto, antes: () => {} }]
//  Ilumina cada parte de la página y explica qué hace.
// =====================================================================
function iniciarTour({ pasos, clave, textos = {}, alTerminar } = {}) {
  const T = { atras: "Atrás", siguiente: "Siguiente", terminar: "¡Listo!", saltar: "Saltar tutorial", de: "de", ...textos };
  if (document.querySelector(".tour")) return;   // ya hay uno abierto
  const visibles = (p) => !p.el || (document.querySelector(p.el) && document.querySelector(p.el).offsetParent !== null);
  let lista = pasos.filter(visibles);
  if (!lista.length) return;
  let i = 0;

  const capa = document.createElement("div");
  capa.className = "tour";
  capa.innerHTML = `<div class="tour-bloqueo"></div><div class="tour-foco" hidden></div>
    <div class="tour-caja" role="dialog" aria-modal="true" aria-live="polite">
      <div class="tour-cuenta"></div><h3 class="tour-titulo"></h3><p class="tour-texto"></p>
      <div class="tour-btns"><button type="button" class="tour-saltar"></button>
        <span><button type="button" class="tour-atras"></button><button type="button" class="tour-sig"></button></span></div>
      <div class="tour-puntos"></div>
    </div>`;
  document.body.appendChild(capa);
  const q = (s) => capa.querySelector(s);
  q(".tour-saltar").textContent = T.saltar;
  q(".tour-atras").textContent = T.atras;

  function colocar() {
    const p = lista[i], foco = q(".tour-foco"), caja = q(".tour-caja");
    const el = p.el && document.querySelector(p.el);
    const movil = innerWidth < 640;
    caja.classList.toggle("abajo", movil);
    if (!el) {                                   // paso sin elemento: caja al centro
      foco.hidden = true;
      caja.classList.add("centro");
      caja.style.left = caja.style.top = "";
      return;
    }
    caja.classList.remove("centro");
    const r = el.getBoundingClientRect(), m = 8;
    foco.hidden = false;
    Object.assign(foco.style, { left: r.left - m + "px", top: r.top - m + "px", width: r.width + m * 2 + "px", height: r.height + m * 2 + "px" });
    if (movil) { caja.style.left = caja.style.top = ""; return; }
    const cw = caja.offsetWidth, ch = caja.offsetHeight;
    let top = r.bottom + 16;
    if (top + ch > innerHeight - 12) top = r.top - ch - 16;           // no cabe abajo: arriba
    if (top < 12) top = Math.min(innerHeight - ch - 12, Math.max(12, r.top + 12)); // tampoco: encima del elemento
    const left = Math.min(innerWidth - cw - 12, Math.max(12, r.left + r.width / 2 - cw / 2));
    caja.style.left = left + "px";
    caja.style.top = top + "px";
  }

  function mostrar() {
    const p = lista[i];
    if (p.antes) try { p.antes(); } catch (e) {}
    q(".tour-cuenta").textContent = `${i + 1} ${T.de} ${lista.length}`;
    q(".tour-titulo").textContent = p.titulo;
    q(".tour-texto").textContent = p.texto;
    q(".tour-atras").hidden = i === 0;
    q(".tour-sig").textContent = i === lista.length - 1 ? T.terminar : T.siguiente;
    q(".tour-puntos").innerHTML = lista.map((_, k) => `<i class="${k === i ? "on" : ""}"></i>`).join("");
    const el = p.el && document.querySelector(p.el);
    if (el) {
      // Desplaza para que el elemento y la caja quepan juntos en la pantalla (caja abajo en celular)
      const suave = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
      const r = el.getBoundingClientRect(), ch = q(".tour-caja").offsetHeight || 220;
      const arriba = 72;                                        // espacio para la barra pegada de arriba
      const libre = innerHeight - arriba - ch - 40;
      let destino;
      if (r.height <= libre) destino = innerWidth < 640 ? arriba : arriba + (libre - r.height) / 2;
      else destino = (innerHeight - r.height) / 2;              // muy alto: centrado
      scrollTo({ top: Math.max(0, scrollY + r.top - destino), behavior: suave });
    }
    colocar();
    setTimeout(colocar, 380);                    // otra vez cuando termina de desplazarse
    q(".tour-sig").focus();
  }

  let cuadro = 0;
  const reacomodar = () => { cancelAnimationFrame(cuadro); cuadro = requestAnimationFrame(colocar); };
  addEventListener("resize", reacomodar);
  addEventListener("scroll", reacomodar, true);

  function terminar() {
    removeEventListener("resize", reacomodar);
    removeEventListener("scroll", reacomodar, true);
    removeEventListener("keydown", teclas, true);
    capa.remove();
    if (clave) try { localStorage.setItem(clave, "1"); } catch (e) {}
    if (alTerminar) alTerminar();
  }
  function teclas(e) {
    if (e.key === "Escape") { e.preventDefault(); terminar(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); q(".tour-sig").click(); }
    else if (e.key === "ArrowLeft" && i > 0) { e.preventDefault(); q(".tour-atras").click(); }
  }
  addEventListener("keydown", teclas, true);
  q(".tour-sig").addEventListener("click", () => { if (i < lista.length - 1) { i++; mostrar(); } else terminar(); });
  q(".tour-atras").addEventListener("click", () => { if (i > 0) { i--; mostrar(); } });
  q(".tour-saltar").addEventListener("click", terminar);
  mostrar();
}
const tourVisto = (clave) => { try { return localStorage.getItem(clave) === "1"; } catch (e) { return true; } };

// ---------- Aviso cuando no hay internet ----------
function vigilarConexion(texto = "Sin internet: tus cambios no se pueden guardar hasta que vuelva la conexión.") {
  const b = document.createElement("div");
  b.className = "sin-red";
  b.setAttribute("role", "status");
  b.hidden = navigator.onLine !== false;
  b.textContent = texto;
  document.body.appendChild(b);
  addEventListener("offline", () => { b.hidden = false; });
  addEventListener("online", () => { b.hidden = true; });
  return b;
}

// ---------- Compartir un enlace (o copiarlo si el navegador no deja) ----------
async function compartirEnlace(titulo, url) {
  try {
    if (navigator.share) { await navigator.share({ title: titulo, url }); return "compartido"; }
  } catch (e) { if (e && e.name === "AbortError") return "cancelado"; }
  try { await navigator.clipboard.writeText(url); return "copiado"; } catch (e) { return "error"; }
}

// ---------- Aviso pequeño, con botón opcional ("Deshacer") ----------
function avisoConBoton(texto, boton, alTocar, ms = 6000) {
  let t = document.getElementById("toastBtn");
  if (!t) {
    t = document.createElement("div");
    t.id = "toastBtn";
    t.className = "toast-btn";
    t.setAttribute("role", "status");
    document.body.appendChild(t);
  }
  t.innerHTML = `<span></span>${boton ? `<button type="button"></button>` : ""}`;
  t.querySelector("span").textContent = texto;
  if (boton) {
    const b = t.querySelector("button");
    b.textContent = boton;
    b.addEventListener("click", () => { t.classList.remove("show"); alTocar && alTocar(); }, { once: true });
  }
  t.classList.add("show");
  clearTimeout(t._reloj);
  t._reloj = setTimeout(() => t.classList.remove("show"), ms);
}

// Texto con formato de WhatsApp (*negritas*, _cursivas_) a HTML seguro
function textoWhatsApp(t) {
  return esc(String(t || ""))
    .replace(/\*([^*\n]+)\*/g, "<b>$1</b>")
    .replace(/(^|\s)_([^_\n]+)_(?=\s|$)/g, "$1<i>$2</i>")
    .replace(/\n/g, "<br>");
}

// =====================================================================
//  LEER UN MENÚ PEGADO COMO TEXTO (de Facebook, WhatsApp, una foto…)
//  Devuelve { platillos:[{cat,nombre,desc,precio,opciones}], whatsapp, envio, sinPrecio:[] }
// =====================================================================
const PALABRAS_TAMANO = ["chico", "chica", "ch", "mediano", "mediana", "med", "grande", "gde", "gr", "jumbo", "familiar", "individual",
  "sencillo", "sencilla", "doble", "triple", "orden", "media orden", "1/2 orden", "medio", "media", "1/2", "litro", "medio litro", "1/2 litro",
  "kilo", "medio kilo", "1/2 kilo", "1/2 kg", "1 kg", "kg", "pieza", "pza", "docena", "media docena", "vaso", "botella", "lata", "rebanada", "entero", "entera", "mini", "normal", "especial", "con todo"];
const ABREVIA_TAMANO = { ch: "Chico", chic: "Chico", med: "Mediano", gde: "Grande", gr: "Grande", grand: "Grande", pza: "Pieza", jbo: "Jumbo" };

function leerMenuDeTexto(texto) {
  const res = { platillos: [], whatsapp: "", envio: null, minimo: null, sinPrecio: [] };
  const sinAcentos = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const bonito = (t) => {
    t = t.replace(/\s+/g, " ").trim();
    const letras = t.replace(/[^A-Za-zÁÉÍÓÚÑÜáéíóúñü]/g, "");
    if (letras.length > 2 && letras === letras.toUpperCase()) t = t.toLowerCase();   // TODO EN MAYÚSCULAS → normal
    return t.charAt(0).toUpperCase() + t.slice(1);
  };
  const limpiarBordes = (t) => t.replace(/^[\s.:\-–—=|/,*·•>_~]+|[\s.:\-–—=|/,*·•>_~]+$/g, "").replace(/\.{2,}|…+|_{2,}/g, " ").trim();
  // Precios: "$25", "$ 25.50", "25 pesos", "25 mxn", o un número suelto al final
  const RE_PRECIO = /\$\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?|(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?\s*(?:pesos|mxn|mn|varos|pesitos)\b/gi;
  const aNumero = (entero, dec) => Number(String(entero).replace(/,/g, "") + (dec ? "." + dec : ""));

  let cat = "", ultimo = null, catAntes = "", catRecien = false;
  const lineas = String(texto || "").replace(/\r/g, "").split("\n");
  for (let raw of lineas) {
    // Quitar emojis, viñetas y números de lista ("1.", "2)")
    let l = raw.replace(/[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}️‍⃣]/gu, " ")
      .replace(/^\s*(?:\d{1,2}[.)]\s+|[-•*·>✓✔]+\s*)/, "").replace(/\s+/g, " ").trim();
    if (!l || /^[\W_]+$/.test(l)) continue;
    const n = sinAcentos(l);

    // Teléfono → WhatsApp (10 dígitos, o 52 + 10)
    const tel = (l.match(/(?:\+?52\s*1?\s*)?(?:\d[\s.-]?){10}/) || [""])[0].replace(/\D/g, "");
    const esTel = tel.length >= 10 && /(whats|wa\b|tel|cel|llam|pedid|informes|contacto|numero|número)/.test(n);
    if (tel.length >= 10 && (esTel || l.replace(/[\d\s+().-]/g, "").length < 3)) {
      if (!res.whatsapp) res.whatsapp = tel.slice(-10);
      continue;
    }
    // Envío y mínimo: van a los datos del negocio, no al menú
    if (/(envio|domicilio|entrega)/.test(n) && !/(tacos?|orden|tamal|torta|burger|pizza)/.test(n)) {
      if (/gratis|sin costo/.test(n)) res.envio = 0;
      else { RE_PRECIO.lastIndex = 0; const m = RE_PRECIO.exec(l) || l.match(/(\d+)\s*$/); if (m) res.envio = aNumero(m[1] || m[3] || m[1], m[2] || m[4]); }
      if (/minimo/.test(n)) { const m = l.match(/minimo[^\d$]*\$?\s*(\d+)/i) || n.match(/minimo[^\d$]*\$?\s*(\d+)/); if (m) res.minimo = Number(m[1]); }
      continue;
    }
    if (/^(pedido )?minimo/.test(n)) { const m = n.match(/(\d+)/); if (m) res.minimo = Number(m[1]); continue; }
    // Información que no es comida
    if (/(hoy tenemos|ya tenemos|les ofrecemos|aprovech|pide ya|pidan ya|haz tu pedido|haga su pedido)/.test(n) || (/!$/.test(l) && l.split(" ").length >= 3)) continue;
    if (/(horario|abierto|cerrado|lunes a|de lunes|ubicacion|direccion|calle |col\. |colonia|facebook|instagram|http|www\.|\.com|siguenos|pregunta por|aceptamos|pago con|transferencia|tarjeta|efectivo|gracias|bienvenid)/.test(n) || /^#/.test(l)) continue;

    // Buscar precios en la línea
    const precios = [];
    RE_PRECIO.lastIndex = 0;
    let m;
    while ((m = RE_PRECIO.exec(l))) precios.push({ i: m.index, fin: m.index + m[0].length, v: aNumero(m[1] || m[3], m[2] || m[4]) });
    if (!precios.length) {
      // Varios números sueltos con tamaños: "Pozole chico 70 mediano 85 grande 100"
      const RE_SUELTO = /(?<=[A-Za-zÁÉÍÓÚÑáéíóúñ.)]\s*)(\d{1,4})(?:\.(\d{1,2}))?(?!\s*(?:(?:ml|gr|g|grs|kg|pzas?|piezas?|litros?|lts?|oz|cm|x)\b|\/))(?=\s|$|,|;)/gi;
      const sueltos = [...l.matchAll(RE_SUELTO)];
      if (sueltos.length >= 2) for (const x of sueltos) precios.push({ i: x.index, fin: x.index + x[0].length, v: aNumero(x[1], x[2]) });
    }
    if (!precios.length) {
      // Número suelto al final: "Tamal verde 20", "Orden de tacos ..... 60"
      const f = l.match(/^(.*[A-Za-zÁÉÍÓÚÑáéíóúñ].*?)[\s.:\-–=]+(\d{1,4})(?:\.(\d{1,2}))?\s*$/);
      if (f && !/(ml|gr|g|kg|pzas?|piezas?|litros?|lt|oz|cm)\s*$/i.test(f[1])) precios.push({ i: f[1].length, fin: l.length, v: aNumero(f[2], f[3]) });
    }

    if (!precios.length) {
      // Sin precio: ¿categoría o descripción del platillo anterior?
      const palabras = l.split(" ").length;
      const pareceTitulo = /:$/.test(l) || l === l.toUpperCase() || palabras <= 4;
      if (ultimo && !ultimo.desc && !pareceTitulo && /^[a-záéíóúñ(]/.test(l)) { ultimo.desc = limpiarBordes(l.replace(/^\(|\)$/g, "")); continue; }
      if (palabras <= 6 && l.length <= 40) { if (!catRecien) catAntes = cat; cat = bonito(limpiarBordes(l)); catRecien = true; ultimo = null; continue; }
      if (ultimo && !ultimo.desc) { ultimo.desc = limpiarBordes(l); continue; }
      res.sinPrecio.push(l);
      continue;
    }

    // Nombre (y descripción) = lo que está antes del primer precio
    let antes = l.slice(0, precios[0].i), despues = precios.length === 1 ? l.slice(precios[0].fin) : "";
    let etiquetas = [];
    if (precios.length > 1) {
      // Varios precios = tamaños. "Agua: chica $15 / grande $25", "Pozole ch $70 gde $90"
      for (let k = 1; k < precios.length; k++) etiquetas[k] = limpiarBordes(l.slice(precios[k - 1].fin, precios[k].i).replace(/^\s*(?:\/|\||y|o|,)\s*/i, ""));
      let primera = "";
      const corte = antes.search(/[:\-–(](?=[^:\-–(]*$)/);
      if (corte > 0 && limpiarBordes(antes.slice(corte + 1))) { primera = limpiarBordes(antes.slice(corte + 1)); antes = antes.slice(0, corte); }
      else {
        const na = sinAcentos(antes.trim());
        const t = [...PALABRAS_TAMANO].sort((a, b) => b.length - a.length).find((w) => na.endsWith(" " + w) || na === w);
        if (t) { primera = antes.trim().slice(-t.length); antes = antes.trim().slice(0, -t.length); }
      }
      etiquetas[0] = primera;
      const genericas = precios.length === 2 ? ["Chico", "Grande"] : precios.length === 3 ? ["Chico", "Mediano", "Grande"] : precios.map((_, k) => "Opción " + (k + 1));
      etiquetas = precios.map((_, k) => { const e = (etiquetas[k] || "").replace(/\.$/, ""); return ABREVIA_TAMANO[sinAcentos(e)] || bonito(e || genericas[k]); });
    }
    // Una lista de sabores con el mismo precio: "Verde, rojo y rajas a $20 c/u"
    const lista = limpiarBordes(antes).replace(/\s+(a|por|en|de)$/i, "");
    if (precios.length === 1 && /,/.test(lista) && /\s(y|e|o)\s/.test(lista) && lista.split(/,|\s(?:y|e|o)\s/).every((x) => x.trim() && x.trim().split(" ").length <= 3)) {
      for (const sabor of lista.split(/,|\s(?:y|e|o)\s/)) {
        const nom = bonito(sabor.trim());
        res.platillos.push(ultimo = { cat: cat || "Menú", nombre: nom, desc: "", precio: precios[0].v, opciones: [] });
      }
      catRecien = false;
      continue;
    }
    let nombre = limpiarBordes(antes).replace(/\s+(a|por)$/i, ""), desc = limpiarBordes(despues.replace(/^\s*(c\/u|cada uno|c\/una|la pieza|pza)\b/i, ""));
    const par = nombre.match(/^(.*?)\s*\((.+)\)\s*$/);
    if (par && par[1]) { nombre = par[1]; desc = desc || par[2]; }
    const guion = nombre.match(/^(.+?)\s+[-–—]\s+(.+)$/);
    if (guion) { nombre = guion[1]; desc = desc || guion[2]; }
    nombre = bonito(limpiarBordes(nombre));
    // Sin nombre en esta línea: el nombre estaba en la línea de arriba ("Champurrado" ↵ "1/2 litro $30 1 litro $50")
    if (!nombre && catRecien) { nombre = cat; cat = catAntes; }
    if (!nombre) { if (ultimo) continue; nombre = "Platillo"; }
    catRecien = false;
    const valores = precios.map((p) => p.v);
    const base = Math.min(...valores);
    const p = { cat: cat || "Menú", nombre, desc: desc ? bonito(desc) : "", precio: base, opciones: [] };
    if (precios.length > 1)
      p.opciones.push({ nombre: "Tamaño", tipo: "una", valores: etiquetas.map((n, k) => ({ n, p: valores[k] - base })) });
    res.platillos.push(p);
    ultimo = p;
  }
  return res;
}

// Platillos leídos de un texto/foto → platillos listos para el menú
const COLORES_MENU = ["#6f9e34", "#b8321e", "#e8839f", "#f2c230", "#5a2a1a", "#4f7a2a"];
function armarPlatillos(lista) {
  const usados = new Set();
  return (lista || []).map((p, k) => {
    let id = String(p.nombre).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "platillo";
    while (usados.has(id)) id += "-" + k;
    usados.add(id);
    return { id, cat: p.cat, nombre: p.nombre, desc: p.desc || "", precio: p.precio, tipo: "auto",
      color: COLORES_MENU[k % COLORES_MENU.length], agotado: false, foto: "", opciones: p.opciones || [], dias: [] };
  });
}
