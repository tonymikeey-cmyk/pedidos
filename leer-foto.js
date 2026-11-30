// =====================================================================
//  LEER LA FOTO DE UN MENÚ (gratis, en el navegador, con Tesseract)
//  1) Limpia la foto: blanco y negro, fondo claro, sin líneas de puntitos
//  2) La lee con Tesseract (se descarga solo la primera vez, ~4 MB)
//  3) Corrige errores típicos ("S20" → "$20") y devuelve el texto
// =====================================================================

// ---------- 1) Limpiar la imagen (funciona con {data,width,height} como ImageData) ----------
function prepararFoto(img) {
  const { width: W, height: H, data } = img;
  const g = new Uint8Array(W * H);
  for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114) / 1000;

  // Umbral por zonas (aguanta sombras y fotos con poca luz): compara cada pixel con el promedio de su alrededor
  const S = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) { let fila = 0; for (let x = 0; x < W; x++) { fila += g[y * W + x]; S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + fila; } }
  const r = Math.max(8, Math.round(Math.min(W, H) / 40));
  const tinta = new Uint8Array(W * H);          // 1 = trazo de letra
  // ¿Fondo oscuro (pizarrón, letrero)? Entonces las letras son lo claro
  let suma = 0; for (let j = 0; j < g.length; j += 7) suma += g[j];
  const oscuro = suma / Math.ceil(g.length / 7) < 110;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
    const prom = (S[y1 * (W + 1) + x1] - S[y0 * (W + 1) + x1] - S[y1 * (W + 1) + x0] + S[y0 * (W + 1) + x0]) / ((x1 - x0) * (y1 - y0));
    const v = g[y * W + x];
    tinta[y * W + x] = oscuro ? (v > prom + 18 ? 1 : 0) : (v < prom - 12 ? 1 : 0);
  }

  // Manchitas: buscar cada trazo suelto (componentes conectados)
  const etiqueta = new Int32Array(W * H).fill(-1), comps = [], pila = [];
  for (let s = 0; s < W * H; s++) {
    if (!tinta[s] || etiqueta[s] >= 0) continue;
    const c = { x0: W, y0: H, x1: 0, y1: 0, n: 0, id: comps.length };
    etiqueta[s] = c.id; pila.push(s);
    while (pila.length) {
      const p = pila.pop(), x = p % W, y = (p - x) / W;
      c.n++; if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
      for (const q of [p - 1, p + 1, p - W, p + W]) {
        if (q < 0 || q >= W * H || (q === p - 1 && x === 0) || (q === p + 1 && x === W - 1)) continue;
        if (tinta[q] && etiqueta[q] < 0) { etiqueta[q] = c.id; pila.push(q); }
      }
    }
    comps.push(c);
  }
  // Altura típica de una letra
  const altos = comps.map((c) => c.y1 - c.y0 + 1).filter((h) => h > 4).sort((a, b) => a - b);
  const hLetra = altos.length ? altos[Math.floor(altos.length * 0.6)] : 20;
  const borrar = new Uint8Array(comps.length);
  for (const c of comps) {
    const w = c.x1 - c.x0 + 1, h = c.y1 - c.y0 + 1;
    if (c.n < 4) borrar[c.id] = 1;                                         // polvito
    if (w > W * 0.5 && h < hLetra * 0.6) borrar[c.id] = 1;                 // líneas largas de adorno
    if (h > hLetra * 6 || w > W * 0.9) borrar[c.id] = 1;                   // marcos, dibujos grandes
  }
  // Líneas de puntitos "Sope ........ $30": 3 o más puntos alineados y seguidos
  const puntos = comps.filter((c) => { const w = c.x1 - c.x0 + 1, h = c.y1 - c.y0 + 1; return w < hLetra * 0.4 && h < hLetra * 0.4 && w > 1; })
    .sort((a, b) => (a.y0 + a.y1) - (b.y0 + b.y1) || a.x0 - b.x0);
  const usados = new Set();
  for (let i = 0; i < puntos.length; i++) {
    if (usados.has(i)) continue;
    const fila = [i], yc = (puntos[i].y0 + puntos[i].y1) / 2;
    for (let k = i + 1; k < puntos.length; k++) {
      const yk = (puntos[k].y0 + puntos[k].y1) / 2;
      if (Math.abs(yk - yc) <= hLetra * 0.25 && !usados.has(k)) fila.push(k);
    }
    fila.sort((a, b) => puntos[a].x0 - puntos[b].x0);
    // separar en tramos con huecos chicos entre puntos
    let tramo = [fila[0]];
    const cerrar = () => { if (tramo.length >= 3) for (const t of tramo) { borrar[puntos[t].id] = 1; usados.add(t); } };
    for (let k = 1; k < fila.length; k++) {
      if (puntos[fila[k]].x0 - puntos[tramo[tramo.length - 1]].x1 < hLetra * 1.2) tramo.push(fila[k]);
      else { cerrar(); tramo = [fila[k]]; }
    }
    cerrar();
  }
  // Imagen final: letras negras sobre blanco
  const out = new Uint8ClampedArray(W * H * 4);
  for (let j = 0, i = 0; j < W * H; j++, i += 4) {
    const negro = tinta[j] && !borrar[etiqueta[j]];
    out[i] = out[i + 1] = out[i + 2] = negro ? 0 : 255; out[i + 3] = 255;
  }
  return { data: out, width: W, height: H, hLetra, oscuro };
}

// ---------- Menús en columnas: leer cada columna completa, no renglón por renglón ----------
// "lineas" = [{ y, palabras: [{ t, x0, x1 }] }] de arriba a abajo
function textoPorColumnas(lineas, ancho) {
  lineas = lineas.filter((l) => l.palabras.length);
  if (lineas.length < 4) return lineas.map((l) => l.palabras.map((p) => p.t).join(" ")).join("\n");
  // Tamaño típico de las letras (alto de las palabras, no del renglón)
  const hs = lineas.flatMap((l) => l.palabras.map((p) => p.h || 20)).sort((a, b) => a - b);
  const alto = Math.max(4, hs[Math.floor(hs.length / 2)]);
  // ¿Cuántos renglones tienen tinta en cada x? (contando el espacio entre palabras cercanas como ocupado)
  const usa = new Uint16Array(ancho + 1);
  for (const l of lineas) {
    const tramos = [];
    for (const p of [...l.palabras].sort((a, b) => a.x0 - b.x0)) {
      const u = tramos[tramos.length - 1];
      if (u && p.x0 - u[1] < alto * 0.8) u[1] = Math.max(u[1], p.x1); else tramos.push([p.x0, p.x1]);
    }
    for (const [a, b] of tramos) for (let x = Math.max(0, a); x <= Math.min(ancho, b); x++) usa[x]++;
  }
  // Huecos verticales en la parte de en medio (no en las orillas)
  const xs = lineas.flatMap((l) => l.palabras.flatMap((p) => [p.x0, p.x1]));
  const izq = Math.min(...xs), der = Math.max(...xs), maxUso = Math.max(1, Math.floor(lineas.length * 0.2));
  const cortes = [];
  let ini = -1;
  for (let x = izq; x <= der; x++) {
    const libre = usa[x] <= maxUso;
    if (libre && ini < 0) ini = x;
    if ((!libre || x === der) && ini >= 0) {
      const fin = x - 1;
      if (fin - ini >= alto * 1.0 && ini > izq + (der - izq) * 0.15 && fin < der - (der - izq) * 0.15) cortes.push((ini + fin) / 2);
      ini = -1;
    }
  }
  // Una "columna" que casi solo tiene precios es la de precios alineados a la derecha: va con los nombres
  const esPrecio = (t) => /^[$S]?\s?\d{1,4}([.,]\d{2})?$/.test(t.trim());
  for (let k = cortes.length - 1; k >= 0; k--) {
    const ini2 = cortes[k], fin2 = k + 1 < cortes.length ? cortes[k + 1] : Infinity;
    const ws = lineas.flatMap((l) => l.palabras).filter((p) => (p.x0 + p.x1) / 2 > ini2 && (p.x0 + p.x1) / 2 < fin2);
    if (ws.length && ws.filter((p) => esPrecio(p.t)).length >= ws.length * 0.6) cortes.splice(k, 1);
  }
  if (!cortes.length) return lineas.map((l) => l.palabras.map((p) => p.t).join(" ")).join("\n");
  // Repartir: un renglón que cruza un corte (un título) va completo; lo demás, a su columna
  const columnaDe = (x) => cortes.filter((c) => x > c).length;
  const salida = [], cols = cortes.map(() => []).concat([[]]);
  const vaciar = () => { for (const c of cols) { salida.push(...c); c.length = 0; } };
  for (const l of lineas) {
    const cruza = l.palabras.some((p) => cortes.some((c) => p.x0 < c && p.x1 > c));
    if (cruza) { vaciar(); salida.push(l.palabras.map((p) => p.t).join(" ")); continue; }
    const porCol = new Map();
    for (const p of l.palabras) { const k = columnaDe((p.x0 + p.x1) / 2); if (!porCol.has(k)) porCol.set(k, []); porCol.get(k).push(p.t); }
    for (const [k, ps] of porCol) cols[k].push(ps.join(" "));
  }
  vaciar();
  return salida.join("\n");
}

// Convierte el resultado de Tesseract en renglones con posiciones
function renglonesDeTesseract(data) {
  const out = [];
  for (const b of data.blocks || []) for (const par of b.paragraphs || []) for (const ln of par.lines || [])
    out.push({ y: ln.bbox.y0, alto: ln.bbox.y1 - ln.bbox.y0, palabras: (ln.words || []).filter((w) => w.text.trim()).map((w) => ({ t: w.text, x0: w.bbox.x0, x1: w.bbox.x1, h: w.bbox.y1 - w.bbox.y0 })) });
  return out.sort((a, b) => a.y - b.y);
}

// ---------- 3) Corregir errores típicos de lectura ----------
function corregirLectura(t) {
  return String(t || "")
    .replace(/(^|[\s(])[S§](?=\s?\d)/g, "$1$")                // S20 → $20
    .replace(/\$\s?([\dOoIlB]{1,4})\b/g, (m, n) => "$" + n.replace(/[Oo]/g, "0").replace(/[Il]/g, "1").replace(/B/g, "8"))
    .replace(/(\d)[Oo](?=\d|\b)/g, "$10")                     // 2O → 20
    .replace(/[|¦]/g, " ")
    // Títulos en MAYÚSCULAS partidos: "QU ESADILLAS" → "QUESADILLAS"
    .replace(/^[A-ZÁÉÍÓÚÑÜ ]{4,40}$/gm, (l) => l.replace(/\b([A-ZÁÉÍÓÚÑ]{1,2}) (?=[A-ZÁÉÍÓÚÑ]{3,})/g, (m, a) => /^(Y|E|O|U|A|DE|LA|EL|EN|AL|LO|MI|SU|TU)$/.test(a) ? m : a))
    .replace(/[ \t]{2,}/g, " ")
    .split("\n").map((l) => l.trim()).filter((l) => l && !/^[\W_\d]{1,3}$/.test(l)).join("\n");
}

if (typeof module !== "undefined") module.exports = { prepararFoto, corregirLectura, textoPorColumnas, renglonesDeTesseract };

// ---------- 2) Leer con Tesseract (solo en el navegador) ----------
// Se carga la primera vez que alguien sube una foto. RUTAS_LECTOR solo sirve para pruebas locales.
const LECTOR_CDN = { script: "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js",
  integridad: "sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F" };
let lectorListo = null, avisoLector = null;
function cargarLector(alAvance) {
  if (lectorListo) return lectorListo;
  lectorListo = (async () => {
    const R = window.RUTAS_LECTOR || {};
    if (!window.Tesseract) await new Promise((ok, mal) => {
      const s = document.createElement("script");
      s.src = R.script || LECTOR_CDN.script;
      if (!R.script) { s.integrity = LECTOR_CDN.integridad; s.crossOrigin = "anonymous"; }
      s.onload = ok; s.onerror = () => mal(new Error("no-cargo"));
      document.head.appendChild(s);
    });
    const op = { logger: (m) => avisoLector && avisoLector(m) };
    if (R.worker) Object.assign(op, { workerPath: R.worker, corePath: R.core, langPath: R.lang });
    return Tesseract.createWorker("spa", 1, op);
  })();
  lectorListo.catch(() => { lectorListo = null; });   // si falla, se puede intentar otra vez
  return lectorListo;
}

// Foto (File) → lienzo del tamaño ideal para leer
function fotoALienzo(archivo) {
  return new Promise((ok, mal) => {
    const url = URL.createObjectURL(archivo), img = new Image();
    img.onload = () => {
      const largo = Math.max(img.naturalWidth, img.naturalHeight);
      const k = Math.min(2, Math.max(1600 / largo, Math.min(1, 2000 / largo)));   // ni muy chica ni enorme
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      const ctx = c.getContext("2d", { willReadFrequently: true });
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      ok(c);
    };
    img.onerror = () => { URL.revokeObjectURL(url); mal(new Error("no-imagen")); };
    img.src = url;
  });
}

// Todo junto: devuelve { texto, confianza }
async function leerFotoMenu(archivo, alAvance) {
  avisoLector = alAvance;
  const lienzo = await fotoALienzo(archivo);
  alAvance && alAvance({ status: "limpiando" });
  await new Promise((r) => setTimeout(r, 30));          // deja que se pinte el mensaje
  const ctx = lienzo.getContext("2d");
  const limpia = prepararFoto(ctx.getImageData(0, 0, lienzo.width, lienzo.height));
  ctx.putImageData(new ImageData(limpia.data, limpia.width, limpia.height), 0, 0);
  const lector = await cargarLector(alAvance);
  const r = await lector.recognize(lienzo, {}, { blocks: true, text: true });
  const texto = corregirLectura(textoPorColumnas(renglonesDeTesseract(r.data), lienzo.width));
  return { texto, confianza: r.data.confidence };
}
