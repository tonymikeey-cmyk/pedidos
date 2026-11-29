// =====================================================================
//  servicio.js — TUS DATOS (los del que vende el servicio, o sea tú)
//  Aparecen en "Pagos y ayuda" del panel y en la página demo para clientes.
//
//  ✏️ LLENA ESTO con tu papá. Lo que dejes en null o vacío no se muestra:
//     la página dice "te lo confirmo por WhatsApp" en vez de inventar algo.
// =====================================================================

const SERVICIO = {
  nombre: "Menú por WhatsApp",   // el nombre de tu servicio (cámbialo cuando lo decidas)
  whatsapp: "523347812318",      // TU número: 52 + 10 dígitos, ej. "523312345678"
  correo: "",                    // opcional

  plan: {
    mensual: 150,                // precio al mes en pesos, ej. 199. null = "te lo confirmo"
    instalacion: null,           // pago único al empezar, ej. 300. 0 = gratis. null = no se muestra
    diaDePago: 5,                // qué día de cada mes se paga
    diasDeGracia: 5,             // días extra antes de pausar el menú
    formas: ["Transferencia", "Efectivo"],
    datosPago: "",               // instrucciones para pagar (ej. datos de transferencia). Vacío = "te los mando por WhatsApp"
  },

  // Lo que incluye el plan (se muestra en las dos páginas)
  incluye: [
    "Tu menú en línea con fotos, precios y opciones",
    "Pedidos completos y ya sumados directo a tu WhatsApp",
    "Panel para cambiar precios, agotados y horarios cuando quieras",
    "Tus colores, tu logo y tu código QR para imprimir",
    "Sin comisión por pedido",
    "Ayuda por WhatsApp si algo no funciona",
  ],
};

// Enlace de WhatsApp a TU número con un mensaje ya escrito ("" si no has puesto tu número)
function whatsappServicio(texto) {
  if (!/^\d{12}$/.test(SERVICIO.whatsapp)) return "";
  return `https://wa.me/${SERVICIO.whatsapp}?text=${encodeURIComponent(texto)}`;
}

// "523312345678" → "33 1234 5678"
function numeroBonito(n) {
  const d = String(n).replace(/^52/, "");
  return d.length === 10 ? `${d.slice(0, 2)} ${d.slice(2, 6)} ${d.slice(6)}` : n;
}
