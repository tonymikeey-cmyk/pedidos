// =====================================================================
//  tiendas.js — DIRECTORIO DE NEGOCIOS
//  Muestra los negocios que eligieron "Aparecer en el directorio".
// =====================================================================
(async () => {
  const $ = (id) => document.getElementById(id);
  let negocios = [];
  let tipoActivo = "";

  try {
    negocios = await cargarDirectorio();
  } catch (e) {
    console.error(e);
    $("cuenta").textContent = "No se pudieron cargar los negocios. Revisa tu internet.";
    return;
  }

  // Abiertos primero, luego por nombre
  for (const n of negocios) n.estado = estadoHorario(n.negocio);
  negocios.sort((a, b) => (b.estado.abierto - a.estado.abierto) || a.negocio.nombre.localeCompare(b.negocio.nombre, "es"));

  // Filtros: zonas y tipos de comida que existen
  const unicos = (k) => [...new Set(negocios.map((n) => String(n.negocio[k] || "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
  $("zona").innerHTML += unicos("zona").map((z) => `<option>${esc(z)}</option>`).join("");
  const tipos = unicos("tipoComida");
  $("tipos").innerHTML = tipos.length ? [`<button type="button" class="on" data-tipo="">Todo</button>`,
    ...tipos.map((t) => `<button type="button" data-tipo="${esc(t)}">${esc(t)}</button>`)].join("") : "";

  // Cargar la letra de cada negocio para su título
  for (const n of negocios) cargarFuente(FUENTES[n.negocio.marca.fuente] ? n.negocio.marca.fuente : "baloo");

  function tarjeta(n) {
    const m = n.negocio.marca;
    const banda = m.porDefecto ? "#cdb26c" : colorSeguro(m.principal, "#cdb26c");
    const tinta = tintaSobre(banda);
    const fuente = FUENTES[m.fuente] ? FUENTES[m.fuente].familia : "Baloo 2";
    const logo = imgSegura(m.logo);
    const inicial = esc((n.negocio.nombre || "?").trim().charAt(0).toUpperCase());
    const detalle = [n.negocio.tipoComida, n.negocio.zona].map((x) => String(x || "").trim()).filter(Boolean);
    return `<a class="dir-card" href="index.html?n=${encodeURIComponent(n.slug)}">
      <div class="dir-band" style="background:${banda};color:${tinta}">
        ${logo ? `<img src="${esc(logo)}" alt="">` : `<span class="dir-ini" style="border-color:${tinta}">${inicial}</span>`}
        <strong style="font-family:'${fuente}','Baloo 2',sans-serif">${esc(n.negocio.nombre)}</strong>
      </div>
      <div class="dir-body-c">
        ${detalle.length ? `<span class="dir-det">${esc(detalle.join(" · "))}</span>` : ""}
        ${n.negocio.descripcion ? `<p>${esc(n.negocio.descripcion)}</p>` : ""}
        <span class="dir-estado"><span class="dot${n.estado.abierto ? "" : " closed"}"></span>${esc(n.estado.texto)}</span>
        <span class="dir-ver">Ver menú →</span>
      </div>
    </a>`;
  }

  const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

  function pintar() {
    const q = norm($("buscar").value.trim()), zona = $("zona").value;
    const vis = negocios.filter((n) => {
      const g = n.negocio;
      if (zona && String(g.zona || "").trim() !== zona) return false;
      if (tipoActivo && String(g.tipoComida || "").trim() !== tipoActivo) return false;
      if (!q) return true;
      // busca en nombre, tipo, zona, descripción y nombres de platillos
      const texto = norm([g.nombre, g.tipoComida, g.zona, g.descripcion, ...n.menu.map((p) => p.nombre)].join(" "));
      return q.split(/\s+/).every((w) => texto.includes(w));
    });
    $("lista").innerHTML = vis.map(tarjeta).join("");
    $("cuenta").textContent = !negocios.length ? "Todavía no hay negocios en el directorio."
      : !vis.length ? "No encontramos negocios con esa búsqueda."
      : `${vis.length} negocio${vis.length === 1 ? "" : "s"}${vis.some((n) => n.estado.abierto) ? ` · ${vis.filter((n) => n.estado.abierto).length} abierto${vis.filter((n) => n.estado.abierto).length === 1 ? "" : "s"} ahora` : ""}`;
  }

  $("buscar").addEventListener("input", pintar);
  $("zona").addEventListener("change", pintar);
  $("tipos").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tipo]");
    if (!b) return;
    tipoActivo = b.dataset.tipo;
    for (const x of $("tipos").children) x.classList.toggle("on", x === b);
    pintar();
  });

  pintar();
})();
