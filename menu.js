// =====================================================================
//  menu.js — LOS DATOS INICIALES DEL NEGOCIO (el "ejemplo")
//  El dueño los cambia desde su panel (admin.html). Esos cambios se
//  guardan con datos.js. Este archivo solo es el punto de partida.
// =====================================================================

const NEGOCIO = {
  nombre: "Tamales Doña Lupe",
  descripcion: "Tamales hechos en casa, calientitos",
  envio: 20,               // costo de envío a domicilio ($). 0 = envío gratis
  minimo: 100,             // pedido mínimo a domicilio ($). 0 = sin mínimo
  tiempo: "30 a 45 min",   // tiempo de entrega aproximado
  tipoComida: "Tamales",   // para el directorio de negocios
  zona: "",                // colonia o zona, para el directorio
  publico: false,          // true = aparece en el directorio de negocios (tiendas.html)
  domicilio: true,         // ¿hace envíos a domicilio?
  recoger: true,           // ¿se puede pasar a recoger al local?
  tarjeta: false,          // ¿acepta tarjeta? (terminal al entregar o en el local)
  transferencia: true,     // ¿acepta transferencia? (el efectivo siempre se acepta)
  whatsapp: "",            // 52 + 10 dígitos, ej. "523312345678". Vacío = eliges el contacto al enviar

  // "auto" = abre y cierra solo según el horario de abajo
  // "abierto" o "cerrado" = el dueño lo fuerza, sin importar la hora
  modo: "abierto",

  // Horario por día. 0 = domingo, 1 = lunes ... 6 = sábado. Vacío = cerrado ese día.
  horas: [
    { abre: "08:00", cierra: "13:00" }, // domingo
    { abre: "07:00", cierra: "12:00" }, // lunes
    { abre: "07:00", cierra: "12:00" }, // martes
    { abre: "07:00", cierra: "12:00" }, // miércoles
    { abre: "07:00", cierra: "12:00" }, // jueves
    { abre: "07:00", cierra: "12:00" }, // viernes
    { abre: "07:00", cierra: "13:00" }, // sábado
  ],

  categorias: ["Tamales", "Bebidas", "Paquetes"], // el orden en que aparecen

  // Cómo se ve la página
  marca: {
    porDefecto: true,       // true = colores originales (y modo oscuro automático)
    principal: "#cdb26c",   // la franja de arriba
    acento: "#8f3f2b",      // precios y botones
    fondo: "#e8e2d7",       // fondo de la página
    logo: "",               // imagen (la sube el dueño)
    patron: "",             // imagen que se repite en el fondo
    patronTam: 120,         // tamaño del patrón en px
    patronOpacidad: 0.15,   // qué tan visible es el patrón (0 a 1)
    tira: true,             // mostrar la tira de tamales dibujada arriba
    fuente: "baloo",        // letra de los títulos: baloo, bebas, playfair, poppins o pacifico
  },
};

// Cada platillo es un objeto. "id" debe ser único y sin espacios.
// tipo: el dibujo cuando no hay foto ("tamal", "vaso", "caja" o "plato").
// opciones: grupos para elegir. tipo "una" = elige una (ej. tamaño);
//           tipo "varias" = elige las que quieras (ej. extras). p = cuánto cuesta de más.
const MENU = [
  { id: "verde",  cat: "Tamales", nombre: "Tamal verde",     desc: "Pollo deshebrado en salsa verde", precio: 20, tipo: "tamal", color: "#6f9e34" },
  { id: "rojo",   cat: "Tamales", nombre: "Tamal rojo",      desc: "Cerdo en chile guajillo",         precio: 20, tipo: "tamal", color: "#b8321e" },
  { id: "rajas",  cat: "Tamales", nombre: "Rajas con queso", desc: "Chile poblano y queso Oaxaca",    precio: 22, tipo: "tamal", color: "#4f7a2a" },
  { id: "dulce",  cat: "Tamales", nombre: "Tamal dulce",     desc: "Rosa, con pasas",                 precio: 20, tipo: "tamal", color: "#e8839f" },
  { id: "elote",  cat: "Tamales", nombre: "Tamal de elote",  desc: "Elote tierno",                    precio: 22, tipo: "tamal", color: "#f2c230",
    opciones: [{ nombre: "Extras", tipo: "varias", valores: [{ n: "Crema", p: 5 }, { n: "Queso fresco", p: 6 }] }] },

  { id: "atole", cat: "Bebidas", nombre: "Atole de arroz", desc: "Calientito, con canela", precio: 20, tipo: "vaso", color: "#efe4cc",
    opciones: [{ nombre: "Tamaño", tipo: "una", valores: [{ n: "Chico 350 ml", p: 0 }, { n: "Grande 500 ml", p: 8 }] }] },
  { id: "champurrado", cat: "Bebidas", nombre: "Champurrado",  desc: "Chocolate de mesa, 500 ml",   precio: 28, tipo: "vaso", color: "#6b3b22", agotado: true },
  { id: "cafe",        cat: "Bebidas", nombre: "Café de olla", desc: "Canela y piloncillo, 350 ml", precio: 22, tipo: "vaso", color: "#3f2414" },

  { id: "guajolota", cat: "Paquetes", nombre: "Guajolota", desc: "Tamal dentro de un bolillo", precio: 30, tipo: "caja", color: "#6f9e34",
    opciones: [{ nombre: "Tamal", tipo: "una", valores: [{ n: "Verde", p: 0 }, { n: "Rojo", p: 0 }, { n: "Rajas con queso", p: 2 }] }] },
  { id: "docena",   cat: "Paquetes", nombre: "Docena surtida",   desc: "12 tamales; escribe los sabores en notas", precio: 230, tipo: "caja", color: "#b8321e" },
  { id: "familiar", cat: "Paquetes", nombre: "Paquete familiar", desc: "12 tamales surtidos y 4 atoles",           precio: 299, tipo: "caja", color: "#f2c230" },
];
