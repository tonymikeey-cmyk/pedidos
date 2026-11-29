// =====================================================================
//  comun.js — HERRAMIENTAS QUE USAN LAS DOS PÁGINAS (menú y panel)
// =====================================================================

// Versión del código: cámbiala en cada actualización (y el ?v= en los .html) para saber cuál está en línea
const VERSION = "29 nov 2026 · 16:00";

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
    desc: "", tipo: "plato", color: "#c0603a", agotado: false, foto: "", opciones: [], dias: [], ...p,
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
// Tipos para cualquier negocio: plato, vaso (bebida), postre, caja (para llevar).
// "tamal" sigue existiendo solo para el menú de ejemplo.
const TIPOS_DIBUJO = [["plato", "Plato"], ["vaso", "Bebida"], ["postre", "Postre"], ["caja", "Para llevar"]];

function dibujo(p, cls = "thumb") {
  const c = esc(colorSeguro(p.color, "#c0603a"));
  const abre = `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true">`;
  if (p.tipo === "tamal") return abre + `
    <path d="M6 38 C16 16 48 14 58 24 C50 44 22 50 6 38Z" fill="#d6b277"/>
    <path d="M6 38 C22 46 48 40 58 24 C50 44 22 50 6 38Z" fill="#b48a4e"/>
    <path d="M15 35 C23 24 44 22 50 27 C44 37 26 40 15 35Z" fill="#f6dc8a"/>
    <ellipse cx="33" cy="31" rx="9" ry="3.5" fill="${c}" transform="rotate(-10 33 31)"/></svg>`;
  if (p.tipo === "vaso") return abre + `
    <path d="M37 6 l-3 14" stroke="#e9e2d6" stroke-width="3" stroke-linecap="round"/>
    <path d="M19 22 h26 l-3.5 30 a4 4 0 0 1 -4 3.5 h-11 a4 4 0 0 1 -4 -3.5z" fill="#fbf7ee"/>
    <path d="M20.2 32 h23.6 l-2.3 20 a4 4 0 0 1 -4 3.5 h-11 a4 4 0 0 1 -4 -3.5z" fill="${c}"/>
    <rect x="16" y="17" width="32" height="6" rx="3" fill="#e9e2d6"/>
    <path d="M24 37 v12" stroke="#ffffff" stroke-opacity=".35" stroke-width="3" stroke-linecap="round"/></svg>`;
  if (p.tipo === "postre") return abre + `
    <path d="M17 34 h30 l-4 20 h-22z" fill="#f3e3c8"/>
    <path d="M22 34 l2 20 M30 34 l.6 20 M38 34 l-1 20" stroke="#dcc6a2" stroke-width="2"/>
    <path d="M14 35 C12 26 20 22 24 22 C24 14 40 14 41 21 C47 21 52 27 50 35Z" fill="${c}"/>
    <path d="M20 30 C24 27 28 31 32 28 C36 25 40 30 45 28" stroke="#ffffff" stroke-opacity=".45" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <circle cx="33" cy="14" r="4" fill="#c8102e"/><path d="M33 10 q2 -5 6 -6" stroke="#4a7a2a" stroke-width="1.6" fill="none"/></svg>`;
  if (p.tipo === "caja") return abre + `
    <path d="M14 24 h36 l-3 30 a3 3 0 0 1 -3 2.6 h-24 a3 3 0 0 1 -3 -2.6z" fill="#e7d3b0"/>
    <path d="M14 24 l6 -8 h24 l6 8z" fill="#d4b98c"/>
    <path d="M26 16 C26 8 38 8 38 16" stroke="#a8824c" stroke-width="2.5" fill="none"/>
    <circle cx="32" cy="39" r="7" fill="${c}"/><path d="M29 39 l2 2 l4 -4" stroke="#ffffff" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`;
  // plato (el que se usa si no se eligió ninguno)
  return abre + `
    <ellipse cx="32" cy="41" rx="27" ry="12" fill="#f4efe6"/><ellipse cx="32" cy="39" rx="19" ry="7.5" fill="#e3dccf"/>
    <path d="M17 38 C18 26 46 24 47 37 C41 42 23 43 17 38Z" fill="${c}"/>
    <circle cx="26" cy="32" r="2.6" fill="#fbf7ee" fill-opacity=".85"/><circle cx="35" cy="30" r="2" fill="#fbf7ee" fill-opacity=".85"/>
    <path d="M38 34 q3 -3 6 -1" stroke="#6f9e34" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>`;
}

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
