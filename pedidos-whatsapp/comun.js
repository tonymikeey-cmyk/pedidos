// =====================================================================
//  comun.js — HERRAMIENTAS QUE USAN LAS DOS PÁGINAS (menú y panel)
// =====================================================================

const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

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
    desc: "", tipo: "tamal", color: "#b48a4e", agotado: false, foto: "", opciones: [], ...p,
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

// ¿Lo elegido todavía existe? (el dueño pudo cambiar las opciones)
function selValida(p, sel) {
  const ops = p.opciones || [];
  return ops.every((g, gi) => {
    const s = sel[gi] || [];
    if (!s.every((vi) => vi < g.valores.length)) return false;
    return g.tipo === "una" ? s.length === 1 || g.valores.length === 0 : true;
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
    s("--bg", fondo);
    s("--ink", ink);
    s("--soft", `color-mix(in srgb, ${ink} 64%, ${fondo})`);
    s("--masa", principal);
    s("--band-ink", tintaSobre(principal));
    s("--chile", acento);
    s("--on-acc", tintaSobre(acento));
    s("--card", oscuro ? `color-mix(in srgb, ${fondo} 90%, #ffffff)` : `color-mix(in srgb, ${fondo} 55%, #ffffff)`);
    s("--line", `color-mix(in srgb, ${ink} 14%, ${fondo})`);
    s("--husk", `color-mix(in srgb, ${principal} 30%, ${fondo})`);
    el.style.colorScheme = oscuro ? "dark" : "light";
  }
  const pat = imgSegura(m.patron);
  if (pat) {
    el.style.setProperty("--patron", `url("${pat}")`);
    el.style.setProperty("--patron-tam", (Number(m.patronTam) || 120) + "px");
    el.style.setProperty("--patron-op", String(m.patronOpacidad ?? 0.15));
  } else {
    for (const v of ["--patron", "--patron-tam", "--patron-op"]) el.style.removeProperty(v);
  }
}

// ---------- Dibujos para platillos sin foto ----------
function dibujo(p, cls = "thumb") {
  const c = esc(colorSeguro(p.color, "#b48a4e"));
  const abre = `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true">`;
  if (p.tipo === "vaso") return abre + `
    <path d="M20 20 h24 l-3 32 a4 4 0 0 1 -4 3 h-10 a4 4 0 0 1 -4 -3z" fill="#fbf7ee"/>
    <path d="M20 20 h24 l-1 8 h-22z" fill="${c}"/><ellipse cx="32" cy="20" rx="12" ry="3" fill="${c}"/>
    <path d="M27 14 q-3 -4 0 -8 M35 14 q-3 -4 0 -8" stroke="#fbf7ee" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`;
  if (p.tipo === "caja") return abre + `
    <path d="M10 30 h44 v20 a4 4 0 0 1 -4 4 h-36 a4 4 0 0 1 -4 -4z" fill="#c9a26a"/>
    <path d="M14 30 C22 16 42 14 52 22 C46 30 26 34 14 30Z" fill="#e6cf9c"/>
    <path d="M22 28 C28 20 42 20 46 23 C40 28 30 30 22 28Z" fill="${c}"/><path d="M8 28 h48 v6 h-48z" fill="#a8824c"/></svg>`;
  if (p.tipo === "plato") return abre + `
    <ellipse cx="32" cy="40" rx="26" ry="12" fill="#f4efe6"/><ellipse cx="32" cy="38" rx="18" ry="7" fill="#e3dccf"/>
    <path d="M18 37 C20 26 44 24 46 36 C40 41 24 42 18 37Z" fill="${c}"/>
    <circle cx="27" cy="31" r="2.5" fill="#fbf7ee"/><circle cx="36" cy="30" r="2" fill="#fbf7ee"/></svg>`;
  return abre + `
    <path d="M6 38 C16 16 48 14 58 24 C50 44 22 50 6 38Z" fill="#d6b277"/>
    <path d="M6 38 C22 46 48 40 58 24 C50 44 22 50 6 38Z" fill="#b48a4e"/>
    <path d="M15 35 C23 24 44 22 50 27 C44 37 26 40 15 35Z" fill="#f6dc8a"/>
    <ellipse cx="33" cy="31" rx="9" ry="3.5" fill="${c}" transform="rotate(-10 33 31)"/></svg>`;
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
